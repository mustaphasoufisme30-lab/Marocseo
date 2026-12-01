import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const GSC_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/webmasters.readonly';
export const GOOGLE_OAUTH_AUTH_ENDPOINT =
  'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_OAUTH_TOKEN_ENDPOINT =
  'https://oauth2.googleapis.com/token';
export const GOOGLE_OAUTH_REVOKE_ENDPOINT =
  'https://oauth2.googleapis.com/revoke';
export const GSC_WEBMASTERS_SITES_ENDPOINT =
  'https://www.googleapis.com/webmasters/v3/sites';
export const GSC_SEARCHCONSOLE_SITES_ENDPOINT =
  'https://searchconsole.googleapis.com/webmasters/v3/sites';

export const GSC_SESSION_COOKIE_NAME = 'marocseo_gsc_session';
export const GSC_STATE_COOKIE_NAME = 'marocseo_gsc_oauth_state';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days (holds refresh_token securely in HttpOnly cookie)
const STATE_MAX_AGE_SECONDS = 10 * 60; // 10 minutes
const TOKEN_REFRESH_SKEW_MS = 60 * 1000; // Refresh if < 60s remaining
const GOOGLE_API_TIMEOUT_MS = 20_000;

// In-memory fallback signing secret if neither SESSION_SECRET nor GOOGLE_CLIENT_SECRET is set
const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

export interface GscServerConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  oauthCodeFlowConfigured: boolean;
}

export interface GscStoredSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  scope: string;
}

export interface GscSiteEntry {
  siteUrl: string;
  permissionLevel: string;
  displayLabel: string;
}

export interface GscQueryRowItem {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscPageRowItem {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscQueryPageRowItem {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscDiagnosticIssue {
  id: string;
  type: 'low_ctr' | 'page_two' | 'zero_clicks';
  severity: 'critique' | 'ameliorer';
  target: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscAnalyticsPayload {
  siteUrl: string;
  startDate: string;
  endDate: string;
  totalClicks: number;
  totalImpressions: number;
  averageCtr: number;
  averagePosition: number;
  topQueries: GscQueryRowItem[];
  topPages: GscPageRowItem[];
  queryPageRows: GscQueryPageRowItem[];
  issues: GscDiagnosticIssue[];
}

export type GscSitesServiceResult =
  | {
      ok: true;
      status: 200;
      sites: GscSiteEntry[];
      rawData: { siteEntry: Array<{ siteUrl: string; permissionLevel: string }> };
      refreshedSession?: GscStoredSession;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      needsReconnect: boolean;
      clearCookie?: boolean;
    };

export type GscAnalyticsServiceResult =
  | {
      ok: true;
      status: 200;
      analytics: GscAnalyticsPayload;
      refreshedSession?: GscStoredSession;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      needsReconnect: boolean;
      clearCookie?: boolean;
    };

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

export function getGscServerConfig(
  env: Record<string, string | undefined> = process.env,
): GscServerConfig {
  const clientId = stripQuotes(
    env.GOOGLE_CLIENT_ID || env.GOOGLE_OAUTH_CLIENT_ID || '',
  );
  const clientSecret = stripQuotes(env.GOOGLE_CLIENT_SECRET || '');
  const redirectUri = stripQuotes(env.GOOGLE_REDIRECT_URI || '');
  return {
    clientId,
    clientSecret,
    redirectUri,
    oauthCodeFlowConfigured: clientId.length > 0 && clientSecret.length > 0,
  };
}

export function resolveRequestOrigin(
  headers: IncomingMessage['headers'],
  env: Record<string, string | undefined> = process.env,
): string {
  const forwardedProto = normalizeHeader(headers['x-forwarded-proto'])
    .split(',')[0]
    ?.trim();
  const forwardedHost = normalizeHeader(headers['x-forwarded-host'])
    .split(',')[0]
    ?.trim();
  const host = forwardedHost || normalizeHeader(headers.host);

  if (host) {
    const isLocal =
      host.startsWith('localhost') || host.startsWith('127.0.0.1');
    const proto = forwardedProto || (isLocal ? 'http' : 'https');
    return `${proto}://${host}`;
  }

  const appUrl = stripQuotes(env.APP_URL || '');
  if (appUrl && /^https?:\/\//i.test(appUrl)) {
    return appUrl.replace(/\/+$/, '');
  }

  return 'http://localhost:3000';
}

export function resolveGscRedirectUri(
  headers: IncomingMessage['headers'],
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = stripQuotes(env.GOOGLE_REDIRECT_URI || '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return `${resolveRequestOrigin(headers, env)}/api/gsc/callback`;
}

function deriveEncryptionKey(
  env: Record<string, string | undefined> = process.env,
): Buffer {
  const seed = stripQuotes(
    env.SESSION_SECRET ||
      env.GOOGLE_CLIENT_SECRET ||
      env.PAYHIP_PRODUCT_SECRET ||
      '',
  );
  if (!seed) {
    return EPHEMERAL_FALLBACK_KEY;
  }
  return crypto.createHash('sha256').update(`marocseo-gsc-v1:${seed}`).digest();
}

export function encryptGscSession(
  session: GscStoredSession,
  env: Record<string, string | undefined> = process.env,
): string {
  const key = deriveEncryptionKey(env);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(session), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    iv.toString('base64url'),
    authTag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.');
}

export function decryptGscSession(
  rawCookieValue: string | undefined,
  env: Record<string, string | undefined> = process.env,
): GscStoredSession | null {
  if (!rawCookieValue || typeof rawCookieValue !== 'string') return null;
  const parts = rawCookieValue.trim().split('.');
  if (parts.length !== 3) return null;

  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const encrypted = Buffer.from(dataB64, 'base64url');
    if (
      iv.length !== 12 ||
      authTag.length !== 16 ||
      encrypted.length === 0 ||
      iv.toString('base64url') !== ivB64 ||
      authTag.toString('base64url') !== tagB64 ||
      encrypted.toString('base64url') !== dataB64
    ) {
      return null;
    }

    const key = deriveEncryptionKey(env);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');

    const parsed = JSON.parse(decrypted) as Partial<GscStoredSession>;
    if (
      typeof parsed.accessToken !== 'string' ||
      parsed.accessToken.trim().length === 0 ||
      typeof parsed.expiresAt !== 'number'
    ) {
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

export function parseCookieHeader(
  cookieHeader: string | string[] | undefined,
): Record<string, string> {
  const raw = Array.isArray(cookieHeader)
    ? cookieHeader.join('; ')
    : (cookieHeader ?? '');
  const result: Record<string, string> = {};
  if (!raw) return result;

  for (const segment of raw.split(';')) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    const val = segment.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function isHttpsOrLocalhost(headers: IncomingMessage['headers']): boolean {
  const proto = normalizeHeader(headers['x-forwarded-proto']).toLowerCase();
  if (proto.includes('https')) return true;
  const host = (
    normalizeHeader(headers['x-forwarded-host']) ||
    normalizeHeader(headers.host)
  ).toLowerCase();
  if (host.startsWith('localhost') || host.startsWith('127.0.0.1')) {
    return true;
  }
  return true; // Vercel / Cloud Run / AI Studio always serve HTTPS
}

export function buildSetCookieHeader(
  name: string,
  value: string,
  options: { maxAge: number; secure: boolean },
): string {
  const encodedVal = encodeURIComponent(value);
  const parts = [
    `${name}=${encodedVal}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(options.maxAge))}`,
  ];
  if (options.secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

export function buildSessionCookieHeader(
  session: GscStoredSession,
  headers: IncomingMessage['headers'],
  env: Record<string, string | undefined> = process.env,
): string {
  const sealed = encryptGscSession(session, env);
  return buildSetCookieHeader(GSC_SESSION_COOKIE_NAME, sealed, {
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isHttpsOrLocalhost(headers),
  });
}

export function buildClearSessionCookieHeader(
  headers: IncomingMessage['headers'],
): string {
  return buildSetCookieHeader(GSC_SESSION_COOKIE_NAME, '', {
    maxAge: 0,
    secure: isHttpsOrLocalhost(headers),
  });
}

export function buildOAuthStateCookieHeader(
  state: string,
  headers: IncomingMessage['headers'],
): string {
  return buildSetCookieHeader(GSC_STATE_COOKIE_NAME, state, {
    maxAge: STATE_MAX_AGE_SECONDS,
    secure: isHttpsOrLocalhost(headers),
  });
}

export function buildClearOAuthStateCookieHeader(
  headers: IncomingMessage['headers'],
): string {
  return buildSetCookieHeader(GSC_STATE_COOKIE_NAME, '', {
    maxAge: 0,
    secure: isHttpsOrLocalhost(headers),
  });
}

export function generateOAuthState(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function verifyOAuthState(
  queryState: string | undefined,
  cookieState: string | undefined,
): boolean {
  if (!queryState || !cookieState) return false;
  const a = Buffer.from(queryState, 'utf8');
  const b = Buffer.from(cookieState, 'utf8');
  if (a.length !== b.length || a.length < 16) return false;
  return crypto.timingSafeEqual(a, b);
}

export function extractBearerToken(
  headers: IncomingMessage['headers'],
): string | null {
  const raw = normalizeHeader(headers.authorization);
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() ?? '';
  return token.length > 0 ? token : null;
}

export function buildGoogleOAuthAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  selectAccount?: boolean;
}): string {
  const search = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: GSC_OAUTH_SCOPE,
    access_type: 'offline',
    prompt: params.selectAccount ? 'select_account consent' : 'consent',
    include_granted_scopes: 'true',
    state: params.state,
  });
  return `${GOOGLE_OAUTH_AUTH_ENDPOINT}?${search.toString()}`;
}

interface GoogleTokenEndpointPayload {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

export async function exchangeOAuthCodeForTokens(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<
  | { ok: true; session: GscStoredSession }
  | { ok: false; error: string }
> {
  const fetcher = params.fetchImpl ?? fetch;
  const now = params.nowMs ?? Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GOOGLE_API_TIMEOUT_MS);

  try {
    const body = new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
    });

    const response = await fetcher(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    const payload = (await response
      .json()
      .catch(() => ({}))) as GoogleTokenEndpointPayload;

    if (!response.ok || payload.error || !payload.access_token) {
      const detail =
        payload.error_description ||
        payload.error ||
        `HTTP ${response.status} lors de l'échange OAuth Google.`;
      return {
        ok: false,
        error: `Impossible de finaliser la connexion Google : ${detail}`,
      };
    }

    const grantedScope = (payload.scope ?? '').trim();
    if (
      grantedScope &&
      !grantedScope.includes('webmasters.readonly') &&
      !grantedScope.includes('webmasters')
    ) {
      return {
        ok: false,
        error:
          "L'autorisation Google Search Console (webmasters.readonly) n'a pas été cochée. Cliquez sur « Reconnecter Google » et cochez l'accès Search Console.",
      };
    }

    const expiresInSec =
      typeof payload.expires_in === 'number' && payload.expires_in > 0
        ? payload.expires_in
        : 3600;

    return {
      ok: true,
      session: {
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token?.trim() || undefined,
        expiresAt: now + expiresInSec * 1000,
        scope: grantedScope || GSC_OAUTH_SCOPE,
      },
    };
  } catch {
    return {
      ok: false,
      error:
        "Erreur réseau lors de l'échange du code d'autorisation avec Google.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshGscAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<
  | { ok: true; session: GscStoredSession }
  | { ok: false; error: string }
> {
  const fetcher = params.fetchImpl ?? fetch;
  const now = params.nowMs ?? Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GOOGLE_API_TIMEOUT_MS);

  try {
    const body = new URLSearchParams({
      refresh_token: params.refreshToken,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      grant_type: 'refresh_token',
    });

    const response = await fetcher(GOOGLE_OAUTH_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    const payload = (await response
      .json()
      .catch(() => ({}))) as GoogleTokenEndpointPayload;

    if (!response.ok || payload.error || !payload.access_token) {
      return {
        ok: false,
        error:
          payload.error_description ||
          payload.error ||
          'Session Google expirée. Veuillez reconnecter votre compte Google.',
      };
    }

    const expiresInSec =
      typeof payload.expires_in === 'number' && payload.expires_in > 0
        ? payload.expires_in
        : 3600;

    return {
      ok: true,
      session: {
        accessToken: payload.access_token,
        refreshToken: payload.refresh_token?.trim() || params.refreshToken,
        expiresAt: now + expiresInSec * 1000,
        scope: payload.scope || GSC_OAUTH_SCOPE,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Impossible de renouveler le jeton Google Search Console.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function formatGscSiteLabelServer(siteUrl: string): string {
  if (siteUrl.startsWith('sc-domain:')) {
    return `${siteUrl.slice('sc-domain:'.length)} (Propriété de domaine)`;
  }
  return siteUrl.replace(/\/+$/, '');
}

export function isValidGscSiteUrl(siteUrl: string): boolean {
  const trimmed = siteUrl.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (trimmed.startsWith('sc-domain:')) {
    const domain = trimmed.slice('sc-domain:'.length).trim();
    return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export function buildWebmastersAnalyticsEndpoint(
  siteUrl: string,
  host: 'webmasters' | 'searchconsole' = 'webmasters',
): string {
  const base =
    host === 'searchconsole'
      ? 'https://searchconsole.googleapis.com/webmasters/v3/sites'
      : 'https://www.googleapis.com/webmasters/v3/sites';
  return `${base}/${encodeURIComponent(siteUrl.trim())}/searchAnalytics/query`;
}

export function extractNormalizedGscHostname(siteUrl: string): string {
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

export function findVerifiedSiteForHostname(
  sites: GscSiteEntry[],
  requestedSiteUrl: string,
): GscSiteEntry | null {
  const exact = sites.find((s) => s.siteUrl === requestedSiteUrl.trim());
  if (exact) return exact;

  const targetHost = extractNormalizedGscHostname(requestedSiteUrl);
  if (!targetHost) return null;

  const sameHostSites = sites.filter(
    (s) => extractNormalizedGscHostname(s.siteUrl) === targetHost,
  );
  if (sameHostSites.length === 0) return null;

  // Prefer sc-domain: property, then https://, then any matching verified property
  return (
    sameHostSites.find((s) => s.siteUrl.startsWith('sc-domain:')) ??
    sameHostSites.find((s) => s.siteUrl.startsWith('https://')) ??
    sameHostSites[0]
  );
}

function isMissingScope403Message(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('insufficient authentication scopes') ||
    lowerMsg.includes('access_token_scope_insufficient') ||
    lowerMsg.includes('insufficient_scope') ||
    lowerMsg.includes('request had insufficient authentication scopes')
  );
}

function isSitePermission403Message(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('does not have sufficient permission for site') ||
    lowerMsg.includes('sufficient permission for site') ||
    lowerMsg.includes('forbidden for site')
  );
}

function classifyGoogleHttpError(
  status: number,
  apiMessage: string | undefined,
  contextLabel: string,
  requestedSiteUrl?: string,
): { status: number; code: string; error: string; needsReconnect: boolean } {
  const msg = (apiMessage ?? '').trim();
  const lower = msg.toLowerCase();

  if (status === 401) {
    return {
      status: 401,
      code: 'TOKEN_EXPIRED',
      error:
        msg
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
        "Erreur 403 : L'API Google Search Console n'est pas activée dans votre projet Google Cloud. Activez « Google Search Console API » dans APIs & Services > Bibliothèque puis reconnectez-vous.",
      needsReconnect: true,
    };
  }

  if (status === 403 && isMissingScope403Message(lower)) {
    return {
      status: 403,
      code: 'MISSING_SCOPE',
      error:
        "Erreur 403 : autorisation Google Search Console (webmasters.readonly) manquante sur cette session. Cliquez sur « Reconnecter Google » et cochez bien la case d'accès Search Console sur l'écran Google.",
      needsReconnect: true,
    };
  }

  if (status === 403 && isSitePermission403Message(lower)) {
    const label = requestedSiteUrl ? ` « ${requestedSiteUrl} »` : '';
    return {
      status: 403,
      code: 'SITE_NOT_VERIFIED',
      error: `Ce compte Google n'a pas l'autorisation d'accéder à la propriété${label} dans Google Search Console. Sélectionnez un domaine vérifié dans la liste, validez ce domaine sur search.google.com/search-console ou cliquez sur « Changer de compte Google ».`,
      needsReconnect: true,
    };
  }

  if (status === 403) {
    return {
      status: 403,
      code: 'INSUFFICIENT_PERMISSION',
      error: msg
        ? `Erreur 403 (Accès refusé) : ${msg}. Cliquez sur « Reconnecter Google » en cochant l'accès Google Search Console ou vérifiez vos droits sur cette propriété.`
        : 'Erreur 403 : Accès refusé par Google Search Console. Cliquez sur « Reconnecter Google » et cochez la permission Search Console.',
      needsReconnect: true,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 502,
    code: 'UPSTREAM_ERROR',
    error: msg || `Erreur HTTP ${status} ${contextLabel}.`,
    needsReconnect: false,
  };
}

async function resolveUsableToken(params: {
  session: GscStoredSession | null;
  bearerToken: string | null;
  config: GscServerConfig;
  fetchImpl: typeof fetch;
  nowMs: number;
}): Promise<
  | {
      ok: true;
      accessToken: string;
      activeSession: GscStoredSession | null;
      refreshedSession?: GscStoredSession;
    }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      needsReconnect: boolean;
      clearCookie?: boolean;
    }
> {
  if (params.bearerToken) {
    return {
      ok: true,
      accessToken: params.bearerToken,
      activeSession: null,
    };
  }

  if (!params.session) {
    return {
      ok: false,
      status: 401,
      code: 'NOT_CONNECTED',
      error:
        'Aucune session Google Search Console active. Cliquez sur « Reconnecter Google ».',
      needsReconnect: true,
    };
  }

  const isExpiringSoon =
    params.session.expiresAt <= params.nowMs + TOKEN_REFRESH_SKEW_MS;

  if (!isExpiringSoon) {
    return {
      ok: true,
      accessToken: params.session.accessToken,
      activeSession: params.session,
    };
  }

  if (
    params.session.refreshToken &&
    params.config.clientId &&
    params.config.clientSecret
  ) {
    const refreshed = await refreshGscAccessToken({
      refreshToken: params.session.refreshToken,
      clientId: params.config.clientId,
      clientSecret: params.config.clientSecret,
      fetchImpl: params.fetchImpl,
      nowMs: params.nowMs,
    });
    if (refreshed.ok) {
      return {
        ok: true,
        accessToken: refreshed.session.accessToken,
        activeSession: refreshed.session,
        refreshedSession: refreshed.session,
      };
    }
    return {
      ok: false,
      status: 401,
      code: 'REFRESH_FAILED',
      error: refreshed.error,
      needsReconnect: true,
      clearCookie: true,
    };
  }

  return {
    ok: false,
    status: 401,
    code: 'TOKEN_EXPIRED',
    error:
      'Votre jeton Google Search Console a expiré. Cliquez sur « Reconnecter Google ».',
    needsReconnect: true,
    clearCookie: true,
  };
}

interface RawWebmastersSitesResponse {
  siteEntry?: Array<{
    siteUrl?: string;
    permissionLevel?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

export async function fetchGscSitesServerSide(params: {
  session: GscStoredSession | null;
  bearerToken: string | null;
  config?: GscServerConfig;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<GscSitesServiceResult> {
  const fetcher = params.fetchImpl ?? fetch;
  const config = params.config ?? getGscServerConfig();
  const nowMs = params.nowMs ?? Date.now();

  const tokenState = await resolveUsableToken({
    session: params.session,
    bearerToken: params.bearerToken,
    config,
    fetchImpl: fetcher,
    nowMs,
  });
  if (!tokenState.ok) {
    return tokenState;
  }

  let currentToken = tokenState.accessToken;
  let refreshedSession = tokenState.refreshedSession;

  const callSites = async (
    token: string,
    endpointUrl: string = GSC_WEBMASTERS_SITES_ENDPOINT,
  ) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_API_TIMEOUT_MS);
    try {
      const response = await fetcher(endpointUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      const payload = (await response
        .json()
        .catch(() => ({}))) as RawWebmastersSitesResponse;
      return { response, payload };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let { response, payload } = await callSites(currentToken);

    // If Google returns 401 and we have a refresh_token, refresh once and retry
    if (
      response.status === 401 &&
      tokenState.activeSession?.refreshToken &&
      config.clientId &&
      config.clientSecret
    ) {
      const refreshed = await refreshGscAccessToken({
        refreshToken: tokenState.activeSession.refreshToken,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        fetchImpl: fetcher,
        nowMs,
      });
      if (refreshed.ok) {
        currentToken = refreshed.session.accessToken;
        refreshedSession = refreshed.session;
        ({ response, payload } = await callSites(currentToken));
      } else {
        return {
          ok: false,
          status: 401,
          code: 'REFRESH_FAILED',
          error: refreshed.error,
          needsReconnect: true,
          clearCookie: true,
        };
      }
    }

    // Fallback to canonical searchconsole.googleapis.com endpoint if legacy www.googleapis.com returns 403
    if (
      response.status === 403 &&
      !isMissingScope403Message((payload.error?.message ?? '').toLowerCase())
    ) {
      const fallbackRes = await callSites(
        currentToken,
        GSC_SEARCHCONSOLE_SITES_ENDPOINT,
      );
      if (fallbackRes.response.ok && !fallbackRes.payload.error) {
        response = fallbackRes.response;
        payload = fallbackRes.payload;
      }
    }

    if (!response.ok || payload.error) {
      const classified = classifyGoogleHttpError(
        response.status,
        payload.error?.message,
        'lors du chargement des propriétés Search Console',
      );
      return {
        ok: false,
        ...classified,
        clearCookie:
          response.status === 401 || classified.code === 'MISSING_SCOPE',
      };
    }

    const rawEntries = Array.isArray(payload.siteEntry) ? payload.siteEntry : [];
    const normalizedEntries = rawEntries
      .filter(
        (item): item is { siteUrl: string; permissionLevel: string } =>
          typeof item.siteUrl === 'string' && item.siteUrl.trim().length > 0,
      )
      .map((item) => ({
        siteUrl: item.siteUrl.trim(),
        permissionLevel: item.permissionLevel ?? 'siteOwner',
      }));

    const verifiedSites: GscSiteEntry[] = normalizedEntries
      .filter((item) => item.permissionLevel !== 'siteUnverifiedUser')
      .map((item) => ({
        siteUrl: item.siteUrl,
        permissionLevel: item.permissionLevel,
        displayLabel: formatGscSiteLabelServer(item.siteUrl),
      }))
      .sort((a, b) => a.displayLabel.localeCompare(b.displayLabel, 'fr'));

    return {
      ok: true,
      status: 200,
      sites: verifiedSites,
      rawData: { siteEntry: normalizedEntries },
      refreshedSession,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'NETWORK_ERROR',
      error:
        'Impossible de joindre l’API Google Search Console (vérifiez votre connexion réseau).',
      needsReconnect: false,
    };
  }
}

interface RawSearchAnalyticsResponse {
  rows?: Array<{
    keys?: string[];
    clicks?: number;
    impressions?: number;
    ctr?: number;
    position?: number;
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

export function buildGscAnalyticsFromRows(params: {
  siteUrl: string;
  startDate: string;
  endDate: string;
  queryPageRawRows: NonNullable<RawSearchAnalyticsResponse['rows']>;
  summaryRawRow?: NonNullable<RawSearchAnalyticsResponse['rows']>[number];
}): GscAnalyticsPayload {
  const queryPageRows: GscQueryPageRowItem[] = params.queryPageRawRows
    .slice(0, 50)
    .map((row) => {
      const clicks = Math.round(Number(row.clicks ?? 0));
      const impressions = Math.round(Number(row.impressions ?? 0));
      const ctr = Number((Number(row.ctr ?? 0) * 100).toFixed(2));
      const position = Number(Number(row.position ?? 0).toFixed(1));
      return {
        query: row.keys?.[0] ?? '(sans requête)',
        page: row.keys?.[1] ?? '/',
        clicks,
        impressions,
        ctr,
        position,
      };
    });

  // Aggregate unique queries from real rows
  const queryMap = new Map<
    string,
    { clicks: number; impressions: number; weightedPos: number; count: number; rawPosSum: number }
  >();
  // Aggregate unique pages from real rows
  const pageMap = new Map<
    string,
    { clicks: number; impressions: number; weightedPos: number; count: number; rawPosSum: number }
  >();

  for (const row of queryPageRows) {
    const qAcc = queryMap.get(row.query) ?? {
      clicks: 0,
      impressions: 0,
      weightedPos: 0,
      count: 0,
      rawPosSum: 0,
    };
    qAcc.clicks += row.clicks;
    qAcc.impressions += row.impressions;
    qAcc.weightedPos += row.position * row.impressions;
    qAcc.rawPosSum += row.position;
    qAcc.count += 1;
    queryMap.set(row.query, qAcc);

    const pAcc = pageMap.get(row.page) ?? {
      clicks: 0,
      impressions: 0,
      weightedPos: 0,
      count: 0,
      rawPosSum: 0,
    };
    pAcc.clicks += row.clicks;
    pAcc.impressions += row.impressions;
    pAcc.weightedPos += row.position * row.impressions;
    pAcc.rawPosSum += row.position;
    pAcc.count += 1;
    pageMap.set(row.page, pAcc);
  }

  const topQueries: GscQueryRowItem[] = Array.from(queryMap.entries())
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
          : Number((acc.rawPosSum / Math.max(acc.count, 1)).toFixed(1)),
    }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

  const topPages: GscPageRowItem[] = Array.from(pageMap.entries())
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
          : Number((acc.rawPosSum / Math.max(acc.count, 1)).toFixed(1)),
    }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

  // Use exact site-wide totals from Google summary row when available, else aggregate from rows
  let totalClicks: number;
  let totalImpressions: number;
  let averageCtr: number;
  let averagePosition: number;

  if (params.summaryRawRow) {
    totalClicks = Math.round(Number(params.summaryRawRow.clicks ?? 0));
    totalImpressions = Math.round(Number(params.summaryRawRow.impressions ?? 0));
    averageCtr = Number((Number(params.summaryRawRow.ctr ?? 0) * 100).toFixed(2));
    averagePosition = Number(Number(params.summaryRawRow.position ?? 0).toFixed(1));
  } else {
    totalClicks = queryPageRows.reduce((acc, r) => acc + r.clicks, 0);
    totalImpressions = queryPageRows.reduce((acc, r) => acc + r.impressions, 0);
    averageCtr =
      totalImpressions > 0
        ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
        : 0;
    if (queryPageRows.length > 0) {
      if (totalImpressions > 0) {
        const weighted = queryPageRows.reduce(
          (acc, r) => acc + r.position * r.impressions,
          0,
        );
        averagePosition = Number((weighted / totalImpressions).toFixed(1));
      } else {
        const sumPos = queryPageRows.reduce((acc, r) => acc + r.position, 0);
        averagePosition = Number((sumPos / queryPageRows.length).toFixed(1));
      }
    } else {
      averagePosition = 0;
    }
  }

  // Real diagnostic alerts derived exclusively from real returned GSC rows (zero fabricated values)
  const issues: GscDiagnosticIssue[] = [];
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

  return {
    siteUrl: params.siteUrl,
    startDate: params.startDate,
    endDate: params.endDate,
    totalClicks,
    totalImpressions,
    averageCtr,
    averagePosition,
    topQueries,
    topPages,
    queryPageRows,
    issues,
  };
}

export async function fetchGscAnalyticsServerSide(params: {
  siteUrl: string;
  startDate: string;
  endDate: string;
  session: GscStoredSession | null;
  bearerToken: string | null;
  config?: GscServerConfig;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<GscAnalyticsServiceResult> {
  if (!isValidGscSiteUrl(params.siteUrl)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SITE_URL',
      error:
        'Propriété Search Console invalide (doit commencer par https://, http:// ou sc-domain:).',
      needsReconnect: false,
    };
  }

  if (!isValidIsoDate(params.startDate) || !isValidIsoDate(params.endDate)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_DATE_RANGE',
      error: 'Dates invalides (format attendu YYYY-MM-DD).',
      needsReconnect: false,
    };
  }

  const fetcher = params.fetchImpl ?? fetch;
  const config = params.config ?? getGscServerConfig();
  const nowMs = params.nowMs ?? Date.now();

  const tokenState = await resolveUsableToken({
    session: params.session,
    bearerToken: params.bearerToken,
    config,
    fetchImpl: fetcher,
    nowMs,
  });
  if (!tokenState.ok) {
    return tokenState;
  }

  let currentToken = tokenState.accessToken;
  let refreshedSession = tokenState.refreshedSession;
  let effectiveSiteUrl = params.siteUrl.trim();
  let effectiveHost: 'webmasters' | 'searchconsole' = 'webmasters';

  const postAnalytics = async (
    token: string,
    bodyPayload: Record<string, unknown>,
    siteUrlOverride: string = effectiveSiteUrl,
    hostOverride: 'webmasters' | 'searchconsole' = effectiveHost,
  ) => {
    const endpoint = buildWebmastersAnalyticsEndpoint(
      siteUrlOverride,
      hostOverride,
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_API_TIMEOUT_MS);
    try {
      const response = await fetcher(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });
      const payload = (await response
        .json()
        .catch(() => ({}))) as RawSearchAnalyticsResponse;
      return { response, payload };
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let mainCall = await postAnalytics(currentToken, {
      startDate: params.startDate,
      endDate: params.endDate,
      dimensions: ['query', 'page'],
      rowLimit: 50,
    });

    if (
      mainCall.response.status === 401 &&
      tokenState.activeSession?.refreshToken &&
      config.clientId &&
      config.clientSecret
    ) {
      const refreshed = await refreshGscAccessToken({
        refreshToken: tokenState.activeSession.refreshToken,
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        fetchImpl: fetcher,
        nowMs,
      });
      if (refreshed.ok) {
        currentToken = refreshed.session.accessToken;
        refreshedSession = refreshed.session;
        mainCall = await postAnalytics(currentToken, {
          startDate: params.startDate,
          endDate: params.endDate,
          dimensions: ['query', 'page'],
          rowLimit: 50,
        });
      } else {
        return {
          ok: false,
          status: 401,
          code: 'REFRESH_FAILED',
          error: refreshed.error,
          needsReconnect: true,
          clearCookie: true,
        };
      }
    }

    // Smart 403 recovery:
    // 1) If Google says user doesn't have permission for this exact siteUrl format
    //    (e.g. https://site.com/ vs sc-domain:site.com or https://www.site.com/),
    //    fetch the user's verified sites and auto-retry with the matching verified property.
    // 2) Otherwise try the canonical searchconsole.googleapis.com host.
    if (mainCall.response.status === 403) {
      const rawMsgLower = (mainCall.payload.error?.message ?? '').toLowerCase();

      if (!isMissingScope403Message(rawMsgLower)) {
        const sitesProbe = await fetchGscSitesServerSide({
          session: refreshedSession ?? tokenState.activeSession,
          bearerToken: params.bearerToken ?? currentToken,
          config,
          fetchImpl: fetcher,
          nowMs,
        });

        if (sitesProbe.ok) {
          const matchedSite = findVerifiedSiteForHostname(
            sitesProbe.sites,
            effectiveSiteUrl,
          );
          if (matchedSite && matchedSite.siteUrl !== effectiveSiteUrl) {
            const retried = await postAnalytics(
              currentToken,
              {
                startDate: params.startDate,
                endDate: params.endDate,
                dimensions: ['query', 'page'],
                rowLimit: 50,
              },
              matchedSite.siteUrl,
              'webmasters',
            );
            if (retried.response.ok && !retried.payload.error) {
              effectiveSiteUrl = matchedSite.siteUrl;
              mainCall = retried;
            }
          } else if (!matchedSite) {
            const availablePreview = sitesProbe.sites
              .slice(0, 3)
              .map((s) => s.siteUrl)
              .join(', ');
            const availableHint = availablePreview
              ? ` Propriétés disponibles sur ce compte : ${availablePreview}.`
              : '';
            return {
              ok: false,
              status: 403,
              code: 'SITE_NOT_VERIFIED',
              error: `Ce compte Google n'a pas accès à la propriété « ${effectiveSiteUrl} » dans Google Search Console.${availableHint} Sélectionnez un domaine vérifié dans la liste ou cliquez sur « Changer de compte Google ».`,
              needsReconnect: false,
            };
          }
        }

        // Fallback to searchconsole.googleapis.com host if still 403
        if (mainCall.response.status === 403) {
          const hostFallback = await postAnalytics(
            currentToken,
            {
              startDate: params.startDate,
              endDate: params.endDate,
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
      const classified = classifyGoogleHttpError(
        mainCall.response.status,
        mainCall.payload.error?.message,
        'lors du chargement des données Search Console',
        effectiveSiteUrl,
      );
      return {
        ok: false,
        ...classified,
        clearCookie:
          mainCall.response.status === 401 ||
          classified.code === 'MISSING_SCOPE',
      };
    }

    // Optional totals query (no dimensions) so site-wide KPIs stay exact even when low-volume queries are anonymized
    let summaryRow: NonNullable<RawSearchAnalyticsResponse['rows']>[number] | undefined;
    try {
      const summaryCall = await postAnalytics(currentToken, {
        startDate: params.startDate,
        endDate: params.endDate,
      });
      if (
        summaryCall.response.ok &&
        Array.isArray(summaryCall.payload.rows) &&
        summaryCall.payload.rows.length > 0
      ) {
        summaryRow = summaryCall.payload.rows[0];
      }
    } catch {
      // Fall back to row aggregation silently if summary query fails
    }

    const analytics = buildGscAnalyticsFromRows({
      siteUrl: effectiveSiteUrl,
      startDate: params.startDate,
      endDate: params.endDate,
      queryPageRawRows: Array.isArray(mainCall.payload.rows)
        ? mainCall.payload.rows
        : [],
      summaryRawRow: summaryRow,
    });

    return {
      ok: true,
      status: 200,
      analytics,
      refreshedSession,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'NETWORK_ERROR',
      error:
        'Erreur réseau lors de la récupération des performances Google Search Console.',
      needsReconnect: false,
    };
  }
}

export async function revokeTokenAtGoogle(
  token: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!token) return;
  try {
    await fetchImpl(
      `${GOOGLE_OAUTH_REVOKE_ENDPOINT}?token=${encodeURIComponent(token)}`,
      { method: 'POST' },
    );
  } catch {
    // Best-effort revocation on sign-out
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export function renderOAuthCallbackHtml(params: {
  ok: boolean;
  errorMessage?: string;
}): string {
  const payload = params.ok
    ? { type: 'GSC_OAUTH_SUCCESS' }
    : {
        type: 'GSC_OAUTH_ERROR',
        error:
          params.errorMessage ||
          'Échec de la connexion Google Search Console.',
      };

  const fallbackRedirect = params.ok
    ? '/?gsc_connected=1'
    : `/?gsc_error=${encodeURIComponent(
        params.errorMessage || 'Échec de la connexion Google Search Console.',
      )}`;

  const statusHeading = params.ok
    ? 'Connexion Google Search Console réussie'
    : 'Erreur de connexion Google Search Console';
  const statusDetail = params.ok
    ? 'Cette fenêtre va se fermer automatiquement et charger vos propriétés.'
    : escapeHtml(
        params.errorMessage ||
          'Veuillez fermer cette fenêtre et réessayer.',
      );

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${statusHeading}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 4px 16px rgba(15,23,42,0.06); }
      h1 { font-size: 16px; margin: 0 0 8px; }
      p { font-size: 13px; color: #475569; margin: 0; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${statusHeading}</h1>
      <p>${statusDetail}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJsonForScript(payload)};
        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(msg, window.location.origin);
          } catch (e) {}
          window.close();
        } else {
          window.location.replace(${safeJsonForScript(fallbackRedirect)});
        }
      })();
    </script>
  </body>
</html>`;
}
