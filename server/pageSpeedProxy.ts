import {
  type DnsLookupFn,
  validatePublicTargetUrl,
} from './htmlFetcher.ts';

export const PAGESPEED_PROXY_TIMEOUT_MS = 30000;
export const PAGESPEED_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
export const PAGESPEED_RATE_LIMIT_MAX_REQUESTS = 20;
const MAX_TRACKED_CLIENTS = 2000;

export type PageSpeedStrategy = 'mobile' | 'desktop';

export interface ServerConfigStatus {
  pageSpeedServerConfigured: boolean;
  gscServerClientIdConfigured: boolean;
  gscServerClientId: string;
  gscOAuthCodeFlowConfigured: boolean;
}

export interface PageSpeedProxySuccess {
  ok: true;
  status: number;
  payload: unknown;
}

export interface PageSpeedProxyFailure {
  ok: false;
  status: number;
  code:
    | 'SERVER_KEY_NOT_CONFIGURED'
    | 'INVALID_URL'
    | 'INVALID_STRATEGY'
    | 'RATE_LIMITED'
    | 'FORBIDDEN_ORIGIN'
    | 'UPSTREAM_ERROR'
    | 'TIMEOUT';
  error: string;
}

export type PageSpeedProxyResult = PageSpeedProxySuccess | PageSpeedProxyFailure;

interface RateLimitBucket {
  timestamps: number[];
}

const rateLimitStore = new Map<string, RateLimitBucket>();

export function resetPageSpeedRateLimitStore(): void {
  rateLimitStore.clear();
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

export function getServerConfigStatus(
  env: Record<string, string | undefined> = process.env,
): ServerConfigStatus {
  const pageSpeedKey = stripSurroundingQuotes(env.PAGESPEED_API_KEY ?? '');
  const gscClientId = stripSurroundingQuotes(
    env.GOOGLE_CLIENT_ID || env.GOOGLE_OAUTH_CLIENT_ID || '',
  );
  const gscClientSecret = stripSurroundingQuotes(env.GOOGLE_CLIENT_SECRET ?? '');

  return {
    pageSpeedServerConfigured: pageSpeedKey.length > 0,
    gscServerClientIdConfigured: gscClientId.length > 0,
    gscServerClientId: gscClientId,
    gscOAuthCodeFlowConfigured:
      gscClientId.length > 0 && gscClientSecret.length > 0,
  };
}

export function redactApiKeys(input: string, configuredKey?: string): string {
  let sanitized = input;
  const trimmedKey = (configuredKey ?? '').trim();
  if (trimmedKey) {
    sanitized = sanitized.split(trimmedKey).join('[CLÉ MASQUÉE]');
  }
  sanitized = sanitized.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[CLÉ MASQUÉE]');
  sanitized = sanitized.replace(/([?&]key=)[^&\s"']+/gi, '$1[CLÉ MASQUÉE]');
  return sanitized;
}

function normalizeHeaderValue(
  value: string | string[] | undefined,
): string {
  if (Array.isArray(value)) return (value[0] ?? '').trim();
  return (value ?? '').trim();
}

function normalizeHostHeader(rawHost: string): string {
  const lower = rawHost.trim().toLowerCase();
  if (lower.endsWith(':443')) return lower.slice(0, -4);
  if (lower.endsWith(':80')) return lower.slice(0, -3);
  return lower;
}

/**
 * Blocks cross-site browser requests so third-party websites cannot abuse the
 * owner's server-side API quota.
 */
export function isAllowedSameOriginRequest(
  headers: Record<string, string | string[] | undefined>,
): boolean {
  const secFetchSite = normalizeHeaderValue(headers['sec-fetch-site']).toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const origin = normalizeHeaderValue(headers.origin);
  if (!origin) {
    return true;
  }

  const forwardedHost = normalizeHeaderValue(headers['x-forwarded-host'])
    .split(',')[0]
    ?.trim();
  const host = normalizeHeaderValue(headers.host);
  const expectedHost = normalizeHostHeader(forwardedHost || host);

  if (!expectedHost) {
    return true;
  }

  try {
    const parsedOrigin = new URL(origin);
    return normalizeHostHeader(parsedOrigin.host) === expectedHost;
  } catch {
    return false;
  }
}

export function extractClientIp(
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

export function checkPageSpeedRateLimit(
  clientKey: string,
  options?: {
    nowMs?: number;
    maxRequests?: number;
    windowMs?: number;
  },
): { allowed: true; remaining: number } | { allowed: false; retryAfterSec: number } {
  const now = options?.nowMs ?? Date.now();
  const maxRequests = options?.maxRequests ?? PAGESPEED_RATE_LIMIT_MAX_REQUESTS;
  const windowMs = options?.windowMs ?? PAGESPEED_RATE_LIMIT_WINDOW_MS;
  const windowStart = now - windowMs;

  if (rateLimitStore.size >= MAX_TRACKED_CLIENTS && !rateLimitStore.has(clientKey)) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (oldestKey) {
      rateLimitStore.delete(oldestKey);
    }
  }

  const bucket = rateLimitStore.get(clientKey) ?? { timestamps: [] };
  const recent = bucket.timestamps.filter((ts) => ts > windowStart);

  if (recent.length >= maxRequests) {
    const oldestAllowed = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldestAllowed + windowMs - now) / 1000));
    rateLimitStore.set(clientKey, { timestamps: recent });
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  rateLimitStore.set(clientKey, { timestamps: recent });
  return { allowed: true, remaining: Math.max(0, maxRequests - recent.length) };
}

export function isValidStrategy(raw: string): raw is PageSpeedStrategy {
  return raw === 'mobile' || raw === 'desktop';
}

export interface ProxyPageSpeedOptions {
  rawUrl: string;
  strategy?: string;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  lookupFn?: DnsLookupFn;
  timeoutMs?: number;
}

export async function proxyPageSpeedRequest(
  options: ProxyPageSpeedOptions,
): Promise<PageSpeedProxyResult> {
  const env = options.env ?? process.env;
  const apiKey = stripSurroundingQuotes(env.PAGESPEED_API_KEY ?? '');

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'SERVER_KEY_NOT_CONFIGURED',
      error:
        "Clé API PageSpeed Insights non configurée sur le serveur. Ajoutez la variable d'environnement PAGESPEED_API_KEY côté serveur (Vercel ou Secrets) afin de la garder totalement invisible pour les visiteurs.",
    };
  }

  const strategyRaw = (options.strategy ?? 'mobile').trim().toLowerCase();
  if (!isValidStrategy(strategyRaw)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_STRATEGY',
      error: 'Paramètre strategy invalide. Valeurs autorisées : mobile ou desktop.',
    };
  }

  const urlCheck = await validatePublicTargetUrl(options.rawUrl, options.lookupFn);
  if (!urlCheck.valid) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_URL',
      error: urlCheck.error,
    };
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
  const fetcher = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? PAGESPEED_PROXY_TIMEOUT_MS;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetcher(endpoint, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);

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
      return {
        ok: false,
        status: response.status >= 400 && response.status < 600 ? response.status : 502,
        code: 'UPSTREAM_ERROR',
        error: redactApiKeys(upstreamMsg, apiKey),
      };
    }

    return {
      ok: true,
      status: 200,
      payload: {
        loadingExperience: payload.loadingExperience,
        originLoadingExperience: payload.originLoadingExperience,
        lighthouseResult: payload.lighthouseResult,
      },
    };
  } catch (err) {
    clearTimeout(timer);
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        code: 'TIMEOUT',
        error:
          'Délai dépassé (30 s) lors de l’interrogation de Google PageSpeed Insights.',
      };
    }
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      error:
        'Impossible de joindre Google PageSpeed Insights depuis le serveur.',
    };
  }
}
