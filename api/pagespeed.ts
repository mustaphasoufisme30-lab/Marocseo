import dns from 'node:dns/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import net from 'node:net';

const PAGESPEED_TIMEOUT_MS = 35_000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_TRACKED_CLIENTS = 2000;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

const rateLimitStore = new Map<string, number[]>();

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status?: (code: number) => VercelResponse;
  json?: (body: unknown) => void;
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

function normalizeHeaderValue(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return (value ?? '').trim();
}

function normalizeHostHeader(rawHost: string): string {
  const lower = rawHost.trim().toLowerCase();
  if (lower.endsWith(':443')) return lower.slice(0, -4);
  if (lower.endsWith(':80')) return lower.slice(0, -3);
  return lower;
}

function isAllowedSameOriginRequest(
  headers: Record<string, string | string[] | undefined>,
): boolean {
  const secFetchSite = normalizeHeaderValue(headers['sec-fetch-site']).toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const origin = normalizeHeaderValue(headers.origin);
  if (!origin) return true;

  const forwardedHost = normalizeHeaderValue(headers['x-forwarded-host'])
    .split(',')[0]
    ?.trim();
  const expectedHost = normalizeHostHeader(
    forwardedHost || normalizeHeaderValue(headers.host),
  );
  if (!expectedHost) return true;

  try {
    return normalizeHostHeader(new URL(origin).host) === expectedHost;
  } catch {
    return false;
  }
}

function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  remoteAddress?: string,
): string {
  const forwardedFor = normalizeHeaderValue(headers['x-forwarded-for']);
  if (forwardedFor) {
    const firstIp = forwardedFor.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = normalizeHeaderValue(headers['x-real-ip']);
  if (realIp) return realIp;
  return (remoteAddress ?? 'unknown').trim() || 'unknown';
}

function checkRateLimit(clientKey: string): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  if (rateLimitStore.size >= MAX_TRACKED_CLIENTS && !rateLimitStore.has(clientKey)) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (oldestKey) rateLimitStore.delete(oldestKey);
  }

  const recent = (rateLimitStore.get(clientKey) ?? []).filter((ts) => ts > windowStart);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000));
    rateLimitStore.set(clientKey, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  rateLimitStore.set(clientKey, recent);
  return { allowed: true };
}

function stripSurroundingQuotes(value: string): string {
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

function redactApiKeys(input: string, configuredKey?: string): string {
  let sanitized = input;
  const trimmedKey = (configuredKey ?? '').trim();
  if (trimmedKey) {
    sanitized = sanitized.split(trimmedKey).join('[CLÉ MASQUÉE]');
  }
  sanitized = sanitized.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[CLÉ MASQUÉE]');
  sanitized = sanitized.replace(/([?&]key=)[^&\s"']+/gi, '$1[CLÉ MASQUÉE]');
  return sanitized;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((octet) => Number.parseInt(octet, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
    return true;
  }

  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) {
    const normalized = ip.split('%')[0];
    if (normalized === '::' || normalized === '::1') return true;
    const firstVal = Number.parseInt(normalized.split(':')[0] || '0', 16);
    if (Number.isNaN(firstVal)) return true;
    if ((firstVal & 0xfe00) === 0xfc00) return true;
    if ((firstVal & 0xffc0) === 0xfe80) return true;
    if ((firstVal & 0xff00) === 0xff00) return true;
    return false;
  }
  return true;
}

async function validatePublicTargetUrl(
  rawUrl: string,
): Promise<{ valid: true; url: URL } | { valid: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'URL invalide.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Seuls les protocoles HTTP et HTTPS sont autorisés.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Les identifiants intégrés dans l’URL ne sont pas autorisés.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return { valid: false, error: 'Accès refusé aux adresses locales ou internes.' };
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      return { valid: false, error: 'Accès refusé aux adresses IP privées ou réservées.' };
    }
    return { valid: true, url: parsed };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return { valid: false, error: `Impossible de résoudre le nom de domaine ${hostname}.` };
    }
    for (const record of records) {
      if (isPrivateOrReservedIp(record.address)) {
        return {
          valid: false,
          error: 'Le domaine cible résout vers une adresse IP privée ou réservée.',
        };
      }
    }
  } catch {
    return { valid: false, error: `Nom de domaine introuvable ou inaccessible (${hostname}).` };
  }

  return { valid: true, url: parsed };
}

function readQueryParam(req: VercelRequest, name: string): string {
  const fromQuery = req.query?.[name];
  if (fromQuery) {
    return Array.isArray(fromQuery) ? (fromQuery[0] ?? '') : fromQuery;
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(name) ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Méthode non autorisée.' });
    return;
  }

  if (!isAllowedSameOriginRequest(req.headers)) {
    sendJson(res, 403, {
      code: 'FORBIDDEN_ORIGIN',
      error: 'Requête cross-origin refusée par le serveur MarocSEO.',
    });
    return;
  }

  const clientIp = extractClientIp(req.headers, req.socket?.remoteAddress);
  const rate = checkRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    sendJson(res, 429, {
      code: 'RATE_LIMITED',
      error: `Trop de requêtes PageSpeed. Veuillez réessayer dans ${rate.retryAfterSec} secondes.`,
    });
    return;
  }

  const apiKey = stripSurroundingQuotes(process.env.PAGESPEED_API_KEY ?? '');
  if (!apiKey) {
    sendJson(res, 503, {
      code: 'SERVER_KEY_NOT_CONFIGURED',
      error:
        "Clé API PageSpeed Insights non configurée sur le serveur. Ajoutez la variable d'environnement PAGESPEED_API_KEY dans Vercel (Settings > Environment Variables) puis redéployez.",
    });
    return;
  }

  const rawUrl = readQueryParam(req, 'url');
  const strategyRaw = (readQueryParam(req, 'strategy') || 'mobile').trim().toLowerCase();

  if (!rawUrl.trim()) {
    sendJson(res, 400, {
      code: 'INVALID_URL',
      error: 'Paramètre "url" requis.',
    });
    return;
  }

  if (strategyRaw !== 'mobile' && strategyRaw !== 'desktop') {
    sendJson(res, 400, {
      code: 'INVALID_STRATEGY',
      error: 'Paramètre strategy invalide. Valeurs autorisées : mobile ou desktop.',
    });
    return;
  }

  const urlCheck = await validatePublicTargetUrl(rawUrl);
  if (!urlCheck.valid) {
    sendJson(res, 400, {
      code: 'INVALID_URL',
      error: urlCheck.error,
    });
    return;
  }

  const params = new URLSearchParams({
    url: urlCheck.url.toString(),
    key: apiKey,
    strategy: strategyRaw,
    locale: 'fr',
  });
  params.append('category', 'performance');
  params.append('category', 'accessibility');
  params.append('category', 'best-practices');
  params.append('category', 'seo');

  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PAGESPEED_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    const payload = (await response.json().catch(() => ({}))) as {
      error?: { code?: number; message?: string };
      loadingExperience?: unknown;
      originLoadingExperience?: unknown;
      lighthouseResult?: unknown;
    };

    if (!response.ok || payload.error) {
      const upstreamMsg =
        payload.error?.message ??
        `Erreur HTTP ${response.status} renvoyée par Google PageSpeed Insights.`;
      sendJson(
        res,
        response.status >= 400 && response.status < 600 ? response.status : 502,
        {
          code: 'UPSTREAM_ERROR',
          error: redactApiKeys(upstreamMsg, apiKey),
        },
      );
      return;
    }

    sendJson(res, 200, {
      loadingExperience: payload.loadingExperience,
      originLoadingExperience: payload.originLoadingExperience,
      lighthouseResult: payload.lighthouseResult,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      sendJson(res, 504, {
        code: 'TIMEOUT',
        error:
          'Délai dépassé lors de l’interrogation de Google PageSpeed Insights.',
      });
      return;
    }
    sendJson(res, 502, {
      code: 'UPSTREAM_ERROR',
      error:
        'Impossible de joindre Google PageSpeed Insights depuis le serveur MarocSEO.',
    });
  } finally {
    clearTimeout(timer);
  }
}
