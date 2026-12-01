import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const GSC_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/webmasters.readonly';
const GOOGLE_OAUTH_AUTH_ENDPOINT =
  'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_OAUTH_TOKEN_ENDPOINT =
  'https://oauth2.googleapis.com/token';
const GOOGLE_OAUTH_REVOKE_ENDPOINT =
  'https://oauth2.googleapis.com/revoke';
const GSC_WEBMASTERS_SITES_ENDPOINT =
  'https://www.googleapis.com/webmasters/v3/sites';
const GSC_SEARCHCONSOLE_SITES_ENDPOINT =
  'https://searchconsole.googleapis.com/webmasters/v3/sites';

const GSC_SESSION_COOKIE_NAME = 'marocseo_gsc_session';
const GSC_STATE_COOKIE_NAME = 'marocseo_gsc_oauth_state';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
const STATE_MAX_AGE_SECONDS = 10 * 60;
const TOKEN_REFRESH_SKEW_MS = 60 * 1000;
const GOOGLE_API_TIMEOUT_MS = 20_000;

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status?: (code: number) => VercelResponse;
  json?: (body: unknown) => void;
  send?: (body: string) => void;
}

interface GscStoredSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
}

function sendJson(res: VercelResponse, statusCode: number, body: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const chained = res.status(statusCode);
    if (typeof chained.json === 'function') {
      chained.json(body);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

function sendHtml(res: VercelResponse, statusCode: number, html: string): void {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = statusCode;
  res.end(html);
}

function appendSetCookie(res: VercelResponse, cookieValue: string): void {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', [cookieValue]);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieValue]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieValue]);
  }
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeHeader(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return (value ?? '').trim();
}

function normalizeHost(rawHost: string): string {
  const lower = rawHost.trim().toLowerCase();
  if (lower.endsWith(':443')) return lower.slice(0, -4);
  if (lower.endsWith(':80')) return lower.slice(0, -3);
  return lower;
}

function isSameOrigin(headers: IncomingMessage['headers']): boolean {
  const secFetchSite = normalizeHeader(headers['sec-fetch-site']).toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const origin = normalizeHeader(headers.origin);
  if (!origin) return true;

  const forwardedHost = normalizeHeader(headers['x-forwarded-host']).split(',')[0]?.trim();
  const expectedHost = normalizeHost(forwardedHost || normalizeHeader(headers.host));
  if (!expectedHost) return true;

  try {
    return normalizeHost(new URL(origin).host) === expectedHost;
  } catch {
    return false;
  }
}

function getConfig() {
  const clientId = stripQuotes(
    process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '',
  );
  const clientSecret = stripQuotes(process.env.GOOGLE_CLIENT_SECRET || '');
  const redirectUri = stripQuotes(process.env.GOOGLE_REDIRECT_URI || '');
  return {
    clientId,
    clientSecret,
    redirectUri,
    oauthCodeFlowConfigured: clientId.length > 0 && clientSecret.length > 0,
  };
}

function resolveOrigin(headers: IncomingMessage['headers']): string {
  const forwardedProto = normalizeHeader(headers['x-forwarded-proto'])
    .split(',')[0]
    ?.trim();
  const forwardedHost = normalizeHeader(headers['x-forwarded-host'])
    .split(',')[0]
    ?.trim();
  const host = forwardedHost || normalizeHeader(headers.host);
  if (host) {
    const isLocal = host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const proto = forwardedProto || (isLocal ? 'http' : 'https');
    return `${proto}://${host}`;
  }
  const appUrl = stripQuotes(process.env.APP_URL || '');
  if (appUrl && /^https?:\/\//i.test(appUrl)) return appUrl.replace(/\/+$/, '');
  return 'http://localhost:3000';
}

function resolveRedirectUri(headers: IncomingMessage['headers']): string {
  const configured = stripQuotes(process.env.GOOGLE_REDIRECT_URI || '');
  if (configured && /^https?:\/\//i.test(configured)) return configured;
  return `${resolveOrigin(headers)}/api/gsc/callback`;
}

function deriveKey(): Buffer {
  const seed = stripQuotes(
    process.env.SESSION_SECRET ||
      process.env.GOOGLE_CLIENT_SECRET ||
      process.env.PAYHIP_PRODUCT_SECRET ||
      '',
  );
  if (!seed) return EPHEMERAL_FALLBACK_KEY;
  return crypto.createHash('sha256').update(`marocseo-gsc-v1:${seed}`).digest();
}

function encryptSession(session: GscStoredSession): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(session), 'utf8')),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return [
    iv.toString('base64url'),
    authTag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

function decryptSession(raw: string | undefined): GscStoredSession | null {
  if (!raw) return null;
  const parts = raw.trim().split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const authTag = Buffer.from(parts[1], 'base64url');
    const encrypted = Buffer.from(parts[2], 'base64url');
    if (
      iv.length !== 12 ||
      authTag.length !== 16 ||
      encrypted.length === 0 ||
      iv.toString('base64url') !== parts[0] ||
      authTag.toString('base64url') !== parts[1] ||
      encrypted.toString('base64url') !== parts[2]
    ) {
      return null;
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(), iv);
    decipher.setAuthTag(authTag);
    const json = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(json) as Partial<GscStoredSession>;
    if (typeof parsed.accessToken !== 'string' || !parsed.accessToken || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    return {
      accessToken: parsed.accessToken,
      refreshToken:
        typeof parsed.refreshToken === 'string' && parsed.refreshToken.trim()
          ? parsed.refreshToken.trim()
          : undefined,
      expiresAt: parsed.expiresAt,
      scope: typeof parsed.scope === 'string' ? parsed.scope : GSC_OAUTH_SCOPE,
    };
  } catch {
    return null;
  }
}

function parseCookies(header: string | string[] | undefined): Record<string, string> {
  const raw = Array.isArray(header) ? header.join('; ') : (header ?? '');
  const out: Record<string, string> = {};
  for (const seg of raw.split(';')) {
    const idx = seg.indexOf('=');
    if (idx <= 0) continue;
    const k = seg.slice(0, idx).trim();
    const v = seg.slice(idx + 1).trim();
    if (!k) continue;
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function makeCookie(name: string, value: string, maxAge: number): string {
  return [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(maxAge))}`,
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
}

function extractBearer(headers: IncomingMessage['headers']): string | null {
  const raw = normalizeHeader(headers.authorization);
  const m = raw.match(/^Bearer\s+(.+)$/i);
  return m?.[1]?.trim() || null;
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      const parsed = JSON.parse(req.body) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buf.length;
      if (bytes <= 32 * 1024) chunks.push(buf);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return resolve(parsed as Record<string, unknown>);
        }
      } catch {
        // ignore
      }
      resolve({});
    });
    req.on('error', () => resolve({}));
  });
}

function getQueryParam(req: VercelRequest, key: string): string {
  if (req.query && key in req.query) {
    const val = req.query[key];
    return Array.isArray(val) ? (val[0] ?? '') : (val ?? '');
  }
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    return url.searchParams.get(key) ?? '';
  } catch {
    return '';
  }
}

function resolveAction(req: VercelRequest): string {
  const qAction = getQueryParam(req, 'action');
  if (qAction) return qAction.toLowerCase();
  try {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
    const parts = pathname.split('/').filter(Boolean);
    return (parts[parts.length - 1] ?? '').toLowerCase();
  } catch {
    return '';
  }
}

function verifyState(queryState: string, cookieState: string | undefined): boolean {
  if (!queryState || !cookieState) return false;
  const a = Buffer.from(queryState, 'utf8');
  const b = Buffer.from(cookieState, 'utf8');
  if (a.length !== b.length || a.length < 16) return false;
  return crypto.timingSafeEqual(a, b);
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function renderCallbackHtml(ok: boolean, errorMessage?: string): string {
  const payload = ok
    ? { type: 'GSC_OAUTH_SUCCESS' }
    : { type: 'GSC_OAUTH_ERROR', error: errorMessage || 'Échec de la connexion Google Search Console.' };
  const fallback = ok
    ? '/?gsc_connected=1'
    : `/?gsc_error=${encodeURIComponent(errorMessage || 'Échec de la connexion Google Search Console.')}`;
  const heading = ok
    ? 'Connexion Google Search Console réussie'
    : 'Erreur de connexion Google Search Console';
  const detail = ok
    ? 'Cette fenêtre va se fermer automatiquement et charger vos propriétés.'
    : escapeHtml(errorMessage || 'Veuillez fermer cette fenêtre et réessayer.');

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8" /><title>${heading}</title></head><body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;color:#0f172a;margin:0;padding:24px;"><div style="max-width:420px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;text-align:center;"><h1 style="font-size:16px;margin:0 0 8px;">${heading}</h1><p style="font-size:13px;color:#475569;margin:0;">${detail}</p></div><script>(function(){var msg=${safeJsonScript(payload)};if(window.opener&&!window.opener.closed){try{window.opener.postMessage(msg,window.location.origin);}catch(e){}window.close();}else{window.location.replace(${safeJsonScript(fallback)});}})();</script></body></html>`;
}

async function refreshSessionToken(
  refreshToken: string,
  clientId: string,
  clientSecret: string,
): Promise<{ ok: true; session: GscStoredSession } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GOOGLE_API_TIMEOUT_MS);
  try {
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
    });
    const res = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: body.toString(),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      error?: string;
      error_description?: string;
    };
    if (!res.ok || data.error || !data.access_token) {
      return {
        ok: false,
        error: data.error_description || data.error || 'Session Google expirée. Veuillez reconnecter Google.',
      };
    }
    return {
      ok: true,
      session: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token?.trim() || refreshToken,
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
        scope: data.scope || GSC_OAUTH_SCOPE,
      },
    };
  } catch {
    return { ok: false, error: 'Impossible de renouveler le jeton Google Search Console.' };
  } finally {
    clearTimeout(timer);
  }
}

function formatSiteLabel(siteUrl: string): string {
  if (siteUrl.startsWith('sc-domain:')) {
    return `${siteUrl.slice('sc-domain:'.length)} (Propriété de domaine)`;
  }
  return siteUrl.replace(/\/+$/, '');
}

function isValidSiteUrl(siteUrl: string): boolean {
  const trimmed = siteUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (trimmed.startsWith('sc-domain:')) {
    return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed.slice('sc-domain:'.length).trim());
  }
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractNormalizedHostname(siteUrl: string): string {
  const trimmed = siteUrl.trim();
  if (trimmed.toLowerCase().startsWith('sc-domain:')) {
    return trimmed
      .slice('sc-domain:'.length)
      .replace(/^www\./i, '')
      .replace(/\/.*$/, '')
      .toLowerCase();
  }
  try {
    return new URL(trimmed).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split('/')[0]
      .toLowerCase();
  }
}

function findMatchingVerifiedSiteUrl(
  sites: Array<{ siteUrl: string; permissionLevel: string; displayLabel: string }>,
  requestedSiteUrl: string,
): string | null {
  const exact = sites.find((s) => s.siteUrl === requestedSiteUrl.trim());
  if (exact) return exact.siteUrl;

  const targetHost = extractNormalizedHostname(requestedSiteUrl);
  if (!targetHost) return null;

  const matches = sites.filter(
    (s) => extractNormalizedHostname(s.siteUrl) === targetHost,
  );
  if (matches.length === 0) return null;

  return (
    matches.find((s) => s.siteUrl.startsWith('sc-domain:'))?.siteUrl ??
    matches.find((s) => s.siteUrl.startsWith('https://'))?.siteUrl ??
    matches[0].siteUrl
  );
}

function isMissingScope403(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('insufficient authentication scopes') ||
    lowerMsg.includes('access_token_scope_insufficient') ||
    lowerMsg.includes('insufficient_scope')
  );
}

function isSitePermission403(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('does not have sufficient permission for site') ||
    lowerMsg.includes('sufficient permission for site') ||
    lowerMsg.includes('forbidden for site')
  );
}

function classifyGoogleError(
  status: number,
  apiMessage?: string,
  requestedSiteUrl?: string,
) {
  const msg = (apiMessage ?? '').trim();
  const lower = msg.toLowerCase();
  if (status === 401) {
    return {
      status: 401,
      code: 'TOKEN_EXPIRED',
      error: msg
        ? `Erreur 401 (Jeton invalide ou expiré) : ${msg}`
        : 'Votre session Google Search Console a expiré (HTTP 401). Cliquez sur « Reconnecter Google ».',
      needsReconnect: true,
    };
  }
  if (
    status === 403 &&
    (lower.includes('has not been used') ||
      lower.includes('is disabled') ||
      lower.includes('not been enabled') ||
      lower.includes('accessnotconfigured'))
  ) {
    return {
      status: 403,
      code: 'API_DISABLED',
      error:
        "Erreur 403 : L'API Google Search Console n'est pas activée dans votre projet Google Cloud. Activez « Google Search Console API » puis reconnectez-vous.",
      needsReconnect: true,
    };
  }
  if (status === 403 && isMissingScope403(lower)) {
    return {
      status: 403,
      code: 'MISSING_SCOPE',
      error:
        "Erreur 403 : autorisation Google Search Console (webmasters.readonly) manquante sur cette session. Cliquez sur « Reconnecter Google » et cochez bien la case d'accès Search Console sur l'écran Google.",
      needsReconnect: true,
    };
  }
  if (status === 403 && isSitePermission403(lower)) {
    const label = requestedSiteUrl ? ` « ${requestedSiteUrl} »` : '';
    return {
      status: 403,
      code: 'SITE_NOT_VERIFIED',
      error: `Ce compte Google n'a pas accès à la propriété${label} dans Google Search Console. Sélectionnez un domaine vérifié dans la liste, validez ce domaine sur search.google.com/search-console ou cliquez sur « Changer de compte Google ».`,
      needsReconnect: true,
    };
  }
  if (status === 403) {
    return {
      status: 403,
      code: 'INSUFFICIENT_PERMISSION',
      error: msg
        ? `Erreur 403 (Accès refusé) : ${msg}. Cliquez sur « Reconnecter Google » en cochant l'accès Search Console ou vérifiez vos droits sur cette propriété.`
        : 'Erreur 403 : Accès refusé par Google Search Console. Cliquez sur « Reconnecter Google » et cochez la permission Search Console.',
      needsReconnect: true,
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    code: 'UPSTREAM_ERROR',
    error: msg || `Erreur HTTP ${status} renvoyée par Google Search Console.`,
    needsReconnect: false,
  };
}

async function resolveActiveToken(
  req: VercelRequest,
  res: VercelResponse,
): Promise<
  | { ok: true; token: string; session: GscStoredSession | null }
  | { ok: false; status: number; code: string; error: string; needsReconnect: boolean }
> {
  const bearer = extractBearer(req.headers);
  if (bearer) return { ok: true, token: bearer, session: null };

  const cookies = parseCookies(req.headers.cookie);
  const session = decryptSession(cookies[GSC_SESSION_COOKIE_NAME]);
  if (!session) {
    return {
      ok: false,
      status: 401,
      code: 'NOT_CONNECTED',
      error: 'Aucune session Google Search Console active. Cliquez sur « Reconnecter Google ».',
      needsReconnect: true,
    };
  }

  if (session.expiresAt > Date.now() + TOKEN_REFRESH_SKEW_MS) {
    return { ok: true, token: session.accessToken, session };
  }

  const config = getConfig();
  if (session.refreshToken && config.clientId && config.clientSecret) {
    const refreshed = await refreshSessionToken(
      session.refreshToken,
      config.clientId,
      config.clientSecret,
    );
    if (refreshed.ok) {
      appendSetCookie(
        res,
        makeCookie(GSC_SESSION_COOKIE_NAME, encryptSession(refreshed.session), SESSION_MAX_AGE_SECONDS),
      );
      return { ok: true, token: refreshed.session.accessToken, session: refreshed.session };
    }
    appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
    return {
      ok: false,
      status: 401,
      code: 'REFRESH_FAILED',
      error: refreshed.error,
      needsReconnect: true,
    };
  }

  appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
  return {
    ok: false,
    status: 401,
    code: 'TOKEN_EXPIRED',
    error: 'Votre jeton Google Search Console a expiré. Cliquez sur « Reconnecter Google ».',
    needsReconnect: true,
  };
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  const action = resolveAction(req);
  const config = getConfig();

  // 1. GET /api/gsc/auth-url
  if (action === 'auth-url') {
    if (req.method && req.method !== 'GET') {
      sendJson(res, 405, { error: 'Méthode non autorisée.' });
      return;
    }
    if (!config.oauthCodeFlowConfigured) {
      sendJson(res, 503, {
        code: 'OAUTH_NOT_CONFIGURED',
        error:
          'Variables GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET requises côté serveur pour le flux OAuth 2.0 complet.',
      });
      return;
    }
    const state = crypto.randomBytes(24).toString('base64url');
    const redirectUri = resolveRedirectUri(req.headers);
    const selectAccount = getQueryParam(req, 'select_account') === '1';
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: GSC_OAUTH_SCOPE,
      access_type: 'offline',
      prompt: selectAccount ? 'select_account consent' : 'consent',
      include_granted_scopes: 'true',
      state,
    });
    appendSetCookie(res, makeCookie(GSC_STATE_COOKIE_NAME, state, STATE_MAX_AGE_SECONDS));
    sendJson(res, 200, {
      url: `${GOOGLE_OAUTH_AUTH_ENDPOINT}?${params.toString()}`,
      redirectUri,
    });
    return;
  }

  // 2. GET /api/gsc/callback
  if (action === 'callback') {
    const errorParam = getQueryParam(req, 'error');
    const code = getQueryParam(req, 'code');
    const state = getQueryParam(req, 'state');
    const cookies = parseCookies(req.headers.cookie);

    appendSetCookie(res, makeCookie(GSC_STATE_COOKIE_NAME, '', 0));

    if (errorParam) {
      const msg =
        errorParam === 'access_denied'
          ? 'Accès refusé sur Google (access_denied). Vérifiez les permissions ou la liste des Utilisateurs test dans Google Cloud Console.'
          : `Autorisation Google refusée (${errorParam}).`;
      sendHtml(res, 200, renderCallbackHtml(false, msg));
      return;
    }

    if (!code || !verifyState(state, cookies[GSC_STATE_COOKIE_NAME])) {
      sendHtml(
        res,
        400,
        renderCallbackHtml(
          false,
          "État OAuth invalide ou expiré. Cliquez à nouveau sur « Connecter Google Search Console ».",
        ),
      );
      return;
    }

    if (!config.oauthCodeFlowConfigured) {
      sendHtml(
        res,
        500,
        renderCallbackHtml(
          false,
          'GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET manquant côté serveur.',
        ),
      );
      return;
    }

    const redirectUri = resolveRedirectUri(req.headers);
    const tokenBody = new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    try {
      const tokenRes = await fetch(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: tokenBody.toString(),
      });
      const tokenPayload = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        scope?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenRes.ok || tokenPayload.error || !tokenPayload.access_token) {
        const detail =
          tokenPayload.error_description ||
          tokenPayload.error ||
          `HTTP ${tokenRes.status}`;
        sendHtml(
          res,
          200,
          renderCallbackHtml(
            false,
            `Impossible de récupérer le token Google (${detail}). Vérifiez GOOGLE_REDIRECT_URI dans Google Cloud Console.`,
          ),
        );
        return;
      }

      const grantedScope = (tokenPayload.scope ?? '').trim();
      if (
        grantedScope &&
        !grantedScope.includes('webmasters.readonly') &&
        !grantedScope.includes('webmasters')
      ) {
        sendHtml(
          res,
          200,
          renderCallbackHtml(
            false,
            "Le scope Google Search Console (webmasters.readonly) n'a pas été accordé. Reconnectez-vous en cochant l'accès Search Console.",
          ),
        );
        return;
      }

      const existingSession = decryptSession(cookies[GSC_SESSION_COOKIE_NAME]);
      const session: GscStoredSession = {
        accessToken: tokenPayload.access_token,
        refreshToken:
          tokenPayload.refresh_token?.trim() ||
          (existingSession?.scope?.includes('webmasters')
            ? existingSession.refreshToken
            : undefined),
        expiresAt: Date.now() + (Number(tokenPayload.expires_in) || 3600) * 1000,
        scope: grantedScope || GSC_OAUTH_SCOPE,
      };

      appendSetCookie(
        res,
        makeCookie(
          GSC_SESSION_COOKIE_NAME,
          encryptSession(session),
          SESSION_MAX_AGE_SECONDS,
        ),
      );
      sendHtml(res, 200, renderCallbackHtml(true));
    } catch {
      sendHtml(
        res,
        200,
        renderCallbackHtml(
          false,
          "Erreur réseau lors de l'échange du code OAuth avec Google.",
        ),
      );
    }
    return;
  }

  // 3. GET /api/gsc/session
  if (action === 'session') {
    const cookies = parseCookies(req.headers.cookie);
    const session = decryptSession(cookies[GSC_SESSION_COOKIE_NAME]);
    if (!session) {
      sendJson(res, 200, { connected: false, hasRefreshToken: false });
      return;
    }
    const hasValidScope = !session.scope || session.scope.includes('webmasters');
    if (!hasValidScope) {
      appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
    }
    const isUsable =
      hasValidScope &&
      (session.expiresAt > Date.now() + TOKEN_REFRESH_SKEW_MS ||
        Boolean(session.refreshToken && config.oauthCodeFlowConfigured));
    sendJson(res, 200, {
      connected: isUsable,
      hasRefreshToken: Boolean(session.refreshToken),
      expiresAt: session.expiresAt,
      scope: session.scope,
    });
    return;
  }

  // 4. GET /api/gsc/sites
  if (action === 'sites') {
    if (req.method && req.method !== 'GET') {
      sendJson(res, 405, { error: 'Méthode non autorisée.' });
      return;
    }
    const auth = await resolveActiveToken(req, res);
    if (!auth.ok) {
      sendJson(res, auth.status, {
        code: auth.code,
        error: auth.error,
        needsReconnect: auth.needsReconnect,
      });
      return;
    }

    const fetchSites = async (
      token: string,
      endpointUrl: string = GSC_WEBMASTERS_SITES_ENDPOINT,
    ) => {
      const response = await fetch(endpointUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });
      const payload = (await response.json().catch(() => ({}))) as {
        siteEntry?: Array<{ siteUrl?: string; permissionLevel?: string }>;
        error?: { code?: number; message?: string };
      };
      return { response, payload };
    };

    try {
      let currentToken = auth.token;
      let { response, payload } = await fetchSites(currentToken);

      if (
        response.status === 401 &&
        auth.session?.refreshToken &&
        config.oauthCodeFlowConfigured
      ) {
        const refreshed = await refreshSessionToken(
          auth.session.refreshToken,
          config.clientId,
          config.clientSecret,
        );
        if (refreshed.ok) {
          currentToken = refreshed.session.accessToken;
          appendSetCookie(
            res,
            makeCookie(
              GSC_SESSION_COOKIE_NAME,
              encryptSession(refreshed.session),
              SESSION_MAX_AGE_SECONDS,
            ),
          );
          ({ response, payload } = await fetchSites(currentToken));
        } else {
          appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
          sendJson(res, 401, {
            code: 'REFRESH_FAILED',
            error: refreshed.error,
            needsReconnect: true,
          });
          return;
        }
      }

      if (
        response.status === 403 &&
        !isMissingScope403((payload.error?.message ?? '').toLowerCase())
      ) {
        const fallback = await fetchSites(
          currentToken,
          GSC_SEARCHCONSOLE_SITES_ENDPOINT,
        );
        if (fallback.response.ok && !fallback.payload.error) {
          response = fallback.response;
          payload = fallback.payload;
        }
      }

      if (!response.ok || payload.error) {
        const err = classifyGoogleError(response.status, payload.error?.message);
        if (response.status === 401 || err.code === 'MISSING_SCOPE') {
          appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
        }
        sendJson(res, err.status, err);
        return;
      }

      const rawEntries = Array.isArray(payload.siteEntry) ? payload.siteEntry : [];
      const normalized = rawEntries
        .filter(
          (item): item is { siteUrl: string; permissionLevel: string } =>
            typeof item.siteUrl === 'string' && item.siteUrl.trim().length > 0,
        )
        .map((item) => ({
          siteUrl: item.siteUrl.trim(),
          permissionLevel: item.permissionLevel ?? 'siteOwner',
        }));

      const sites = normalized
        .filter((item) => item.permissionLevel !== 'siteUnverifiedUser')
        .map((item) => ({
          siteUrl: item.siteUrl,
          permissionLevel: item.permissionLevel,
          displayLabel: formatSiteLabel(item.siteUrl),
        }))
        .sort((a, b) => a.displayLabel.localeCompare(b.displayLabel, 'fr'));

      sendJson(res, 200, {
        sites,
        siteEntry: normalized,
      });
    } catch {
      sendJson(res, 502, {
        code: 'NETWORK_ERROR',
        error: "Impossible de joindre l'API Google Search Console.",
        needsReconnect: false,
      });
    }
    return;
  }

  // 5. POST /api/gsc/analytics
  if (action === 'analytics') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Méthode non autorisée. Utilisez POST.' });
      return;
    }
    if (!isSameOrigin(req.headers)) {
      sendJson(res, 403, { error: 'Requête cross-origin refusée.' });
      return;
    }

    const body = await readJsonBody(req);
    const siteUrl = typeof body.siteUrl === 'string' ? body.siteUrl.trim() : '';
    const startDate = typeof body.startDate === 'string' ? body.startDate.trim() : '';
    const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : '';

    if (!isValidSiteUrl(siteUrl)) {
      sendJson(res, 400, {
        code: 'INVALID_SITE_URL',
        error: 'Propriété Search Console invalide.',
        needsReconnect: false,
      });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      sendJson(res, 400, {
        code: 'INVALID_DATE_RANGE',
        error: 'Plage de dates invalide (format YYYY-MM-DD requis).',
        needsReconnect: false,
      });
      return;
    }

    const auth = await resolveActiveToken(req, res);
    if (!auth.ok) {
      sendJson(res, auth.status, {
        code: auth.code,
        error: auth.error,
        needsReconnect: auth.needsReconnect,
      });
      return;
    }

    let effectiveSiteUrl = siteUrl;
    let effectiveHost: 'webmasters' | 'searchconsole' = 'webmasters';

    const buildAnalyticsEndpoint = (
      targetSiteUrl: string,
      host: 'webmasters' | 'searchconsole',
    ) =>
      `${
        host === 'searchconsole'
          ? 'https://searchconsole.googleapis.com/webmasters/v3/sites'
          : 'https://www.googleapis.com/webmasters/v3/sites'
      }/${encodeURIComponent(targetSiteUrl)}/searchAnalytics/query`;

    const postQuery = async (
      token: string,
      queryBody: Record<string, unknown>,
      targetSiteUrl: string = effectiveSiteUrl,
      host: 'webmasters' | 'searchconsole' = effectiveHost,
    ) => {
      const response = await fetch(buildAnalyticsEndpoint(targetSiteUrl, host), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(queryBody),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        rows?: Array<{
          keys?: string[];
          clicks?: number;
          impressions?: number;
          ctr?: number;
          position?: number;
        }>;
        error?: { code?: number; message?: string };
      };
      return { response, payload };
    };

    try {
      let currentToken = auth.token;
      let mainCall = await postQuery(currentToken, {
        startDate,
        endDate,
        dimensions: ['query', 'page'],
        rowLimit: 50,
      });

      if (
        mainCall.response.status === 401 &&
        auth.session?.refreshToken &&
        config.oauthCodeFlowConfigured
      ) {
        const refreshed = await refreshSessionToken(
          auth.session.refreshToken,
          config.clientId,
          config.clientSecret,
        );
        if (refreshed.ok) {
          currentToken = refreshed.session.accessToken;
          appendSetCookie(
            res,
            makeCookie(
              GSC_SESSION_COOKIE_NAME,
              encryptSession(refreshed.session),
              SESSION_MAX_AGE_SECONDS,
            ),
          );
          mainCall = await postQuery(currentToken, {
            startDate,
            endDate,
            dimensions: ['query', 'page'],
            rowLimit: 50,
          });
        } else {
          appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
          sendJson(res, 401, {
            code: 'REFRESH_FAILED',
            error: refreshed.error,
            needsReconnect: true,
          });
          return;
        }
      }

      // Smart 403 recovery: auto-match verified property variant or try searchconsole.googleapis.com
      if (mainCall.response.status === 403) {
        const rawMsgLower = (mainCall.payload.error?.message ?? '').toLowerCase();
        if (!isMissingScope403(rawMsgLower)) {
          try {
            let probeRes = await fetch(GSC_WEBMASTERS_SITES_ENDPOINT, {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${currentToken}`,
                Accept: 'application/json',
              },
            });
            if (probeRes.status === 403) {
              const altProbe = await fetch(GSC_SEARCHCONSOLE_SITES_ENDPOINT, {
                method: 'GET',
                headers: {
                  Authorization: `Bearer ${currentToken}`,
                  Accept: 'application/json',
                },
              });
              if (altProbe.ok) probeRes = altProbe;
            }
            if (probeRes.ok) {
              const probePayload = (await probeRes.json().catch(() => ({}))) as {
                siteEntry?: Array<{ siteUrl?: string; permissionLevel?: string }>;
              };
              const verifiedSites = (probePayload.siteEntry ?? [])
                .filter(
                  (item): item is { siteUrl: string; permissionLevel: string } =>
                    typeof item.siteUrl === 'string' &&
                    item.siteUrl.trim().length > 0 &&
                    item.permissionLevel !== 'siteUnverifiedUser',
                )
                .map((item) => ({
                  siteUrl: item.siteUrl.trim(),
                  permissionLevel: item.permissionLevel ?? 'siteOwner',
                  displayLabel: formatSiteLabel(item.siteUrl.trim()),
                }));

              const matchedUrl = findMatchingVerifiedSiteUrl(
                verifiedSites,
                effectiveSiteUrl,
              );
              if (matchedUrl && matchedUrl !== effectiveSiteUrl) {
                const retried = await postQuery(
                  currentToken,
                  {
                    startDate,
                    endDate,
                    dimensions: ['query', 'page'],
                    rowLimit: 50,
                  },
                  matchedUrl,
                  'webmasters',
                );
                if (retried.response.ok && !retried.payload.error) {
                  effectiveSiteUrl = matchedUrl;
                  mainCall = retried;
                }
              } else if (!matchedUrl) {
                const availablePreview = verifiedSites
                  .slice(0, 3)
                  .map((s) => s.siteUrl)
                  .join(', ');
                const availableHint = availablePreview
                  ? ` Propriétés disponibles sur ce compte : ${availablePreview}.`
                  : '';
                sendJson(res, 403, {
                  status: 403,
                  code: 'SITE_NOT_VERIFIED',
                  error: `Ce compte Google n'a pas accès à la propriété « ${effectiveSiteUrl} » dans Google Search Console.${availableHint} Sélectionnez un domaine vérifié dans la liste ou cliquez sur « Changer de compte Google ».`,
                  needsReconnect: false,
                });
                return;
              }
            }
          } catch {
            // fall through to host fallback
          }

          if (mainCall.response.status === 403) {
            const hostFallback = await postQuery(
              currentToken,
              {
                startDate,
                endDate,
                dimensions: ['query', 'page'],
                rowLimit: 50,
              },
              effectiveSiteUrl,
              'searchconsole',
            );
            if (hostFallback.response.ok && !hostFallback.payload.error) {
              effectiveHost = 'searchconsole';
              mainCall = hostFallback;
            }
          }
        }
      }

      if (!mainCall.response.ok || mainCall.payload.error) {
        const err = classifyGoogleError(
          mainCall.response.status,
          mainCall.payload.error?.message,
          effectiveSiteUrl,
        );
        if (mainCall.response.status === 401 || err.code === 'MISSING_SCOPE') {
          appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
        }
        sendJson(res, err.status, err);
        return;
      }

      let summaryRow:
        | { clicks?: number; impressions?: number; ctr?: number; position?: number }
        | undefined;
      try {
        const totalsCall = await postQuery(currentToken, { startDate, endDate });
        if (
          totalsCall.response.ok &&
          Array.isArray(totalsCall.payload.rows) &&
          totalsCall.payload.rows.length > 0
        ) {
          summaryRow = totalsCall.payload.rows[0];
        }
      } catch {
        // fallback to row aggregation
      }

      const rawRows = Array.isArray(mainCall.payload.rows)
        ? mainCall.payload.rows
        : [];
      const queryPageRows = rawRows.slice(0, 50).map((row) => ({
        query: row.keys?.[0] ?? '(sans requête)',
        page: row.keys?.[1] ?? '/',
        clicks: Math.round(Number(row.clicks ?? 0)),
        impressions: Math.round(Number(row.impressions ?? 0)),
        ctr: Number((Number(row.ctr ?? 0) * 100).toFixed(2)),
        position: Number(Number(row.position ?? 0).toFixed(1)),
      }));

      const queryMap = new Map<
        string,
        { clicks: number; impressions: number; weightedPos: number; count: number; rawPos: number }
      >();
      const pageMap = new Map<
        string,
        { clicks: number; impressions: number; weightedPos: number; count: number; rawPos: number }
      >();

      for (const r of queryPageRows) {
        const q = queryMap.get(r.query) ?? {
          clicks: 0,
          impressions: 0,
          weightedPos: 0,
          count: 0,
          rawPos: 0,
        };
        q.clicks += r.clicks;
        q.impressions += r.impressions;
        q.weightedPos += r.position * r.impressions;
        q.rawPos += r.position;
        q.count += 1;
        queryMap.set(r.query, q);

        const p = pageMap.get(r.page) ?? {
          clicks: 0,
          impressions: 0,
          weightedPos: 0,
          count: 0,
          rawPos: 0,
        };
        p.clicks += r.clicks;
        p.impressions += r.impressions;
        p.weightedPos += r.position * r.impressions;
        p.rawPos += r.position;
        p.count += 1;
        pageMap.set(r.page, p);
      }

      const topQueries = Array.from(queryMap.entries())
        .map(([query, acc]) => ({
          query,
          clicks: acc.clicks,
          impressions: acc.impressions,
          ctr:
            acc.impressions > 0
              ? Number(((acc.clicks / acc.impressions) * 100).toFixed(2))
              : 0,
          position:
            acc.impressions > 0
              ? Number((acc.weightedPos / acc.impressions).toFixed(1))
              : Number((acc.rawPos / Math.max(acc.count, 1)).toFixed(1)),
        }))
        .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

      const topPages = Array.from(pageMap.entries())
        .map(([page, acc]) => ({
          page,
          clicks: acc.clicks,
          impressions: acc.impressions,
          ctr:
            acc.impressions > 0
              ? Number(((acc.clicks / acc.impressions) * 100).toFixed(2))
              : 0,
          position:
            acc.impressions > 0
              ? Number((acc.weightedPos / acc.impressions).toFixed(1))
              : Number((acc.rawPos / Math.max(acc.count, 1)).toFixed(1)),
        }))
        .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

      let totalClicks: number;
      let totalImpressions: number;
      let averageCtr: number;
      let averagePosition: number;

      if (summaryRow) {
        totalClicks = Math.round(Number(summaryRow.clicks ?? 0));
        totalImpressions = Math.round(Number(summaryRow.impressions ?? 0));
        averageCtr = Number((Number(summaryRow.ctr ?? 0) * 100).toFixed(2));
        averagePosition = Number(Number(summaryRow.position ?? 0).toFixed(1));
      } else {
        totalClicks = queryPageRows.reduce((acc, r) => acc + r.clicks, 0);
        totalImpressions = queryPageRows.reduce((acc, r) => acc + r.impressions, 0);
        averageCtr =
          totalImpressions > 0
            ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
            : 0;
        if (queryPageRows.length > 0) {
          averagePosition =
            totalImpressions > 0
              ? Number(
                  (
                    queryPageRows.reduce((acc, r) => acc + r.position * r.impressions, 0) /
                    totalImpressions
                  ).toFixed(1),
                )
              : Number(
                  (
                    queryPageRows.reduce((acc, r) => acc + r.position, 0) /
                    queryPageRows.length
                  ).toFixed(1),
                );
        } else {
          averagePosition = 0;
        }
      }

      const issues: Array<{
        id: string;
        type: 'low_ctr' | 'page_two' | 'zero_clicks';
        severity: 'critique' | 'ameliorer';
        target: string;
        clicks: number;
        impressions: number;
        ctr: number;
        position: number;
      }> = [];

      for (const row of topQueries) {
        if (issues.length >= 6) break;
        if (row.impressions >= 50 && row.clicks === 0) {
          issues.push({
            id: `zero-clicks-${row.query}`,
            type: 'zero_clicks',
            severity: 'critique',
            target: row.query,
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: row.ctr,
            position: row.position,
          });
        } else if (row.impressions >= 100 && row.ctr < 2 && row.position <= 10) {
          issues.push({
            id: `low-ctr-${row.query}`,
            type: 'low_ctr',
            severity: 'ameliorer',
            target: row.query,
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: row.ctr,
            position: row.position,
          });
        } else if (row.impressions >= 50 && row.position > 10 && row.position <= 20) {
          issues.push({
            id: `page-two-${row.query}`,
            type: 'page_two',
            severity: 'ameliorer',
            target: row.query,
            clicks: row.clicks,
            impressions: row.impressions,
            ctr: row.ctr,
            position: row.position,
          });
        }
      }

      sendJson(res, 200, {
        siteUrl: effectiveSiteUrl,
        startDate,
        endDate,
        totalClicks,
        totalImpressions,
        averageCtr,
        averagePosition,
        topQueries,
        topPages,
        queryPageRows,
        issues,
      });
    } catch {
      sendJson(res, 502, {
        code: 'NETWORK_ERROR',
        error: 'Erreur réseau lors de la récupération des statistiques Search Console.',
        needsReconnect: false,
      });
    }
    return;
  }

  // 6. POST /api/gsc/disconnect
  if (action === 'disconnect') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Méthode non autorisée.' });
      return;
    }
    if (!isSameOrigin(req.headers)) {
      sendJson(res, 403, { error: 'Requête cross-origin refusée.' });
      return;
    }
    const cookies = parseCookies(req.headers.cookie);
    const session = decryptSession(cookies[GSC_SESSION_COOKIE_NAME]);
    const tokenToRevoke = session?.refreshToken || session?.accessToken;
    if (tokenToRevoke) {
      fetch(`${GOOGLE_OAUTH_REVOKE_ENDPOINT}?token=${encodeURIComponent(tokenToRevoke)}`, {
        method: 'POST',
      }).catch(() => {});
    }
    appendSetCookie(res, makeCookie(GSC_SESSION_COOKIE_NAME, '', 0));
    appendSetCookie(res, makeCookie(GSC_STATE_COOKIE_NAME, '', 0));
    sendJson(res, 200, { disconnected: true });
    return;
  }

  sendJson(res, 404, { error: 'Endpoint Google Search Console inconnu.' });
}
