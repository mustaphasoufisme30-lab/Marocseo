import type { IncomingMessage, ServerResponse } from 'node:http';

const PAYHIP_VERIFY_V2_ENDPOINT = 'https://payhip.com/api/v2/license/verify';
const PAYHIP_TIMEOUT_MS = 10_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 15;

const rateLimitMap = new Map<string, number[]>();

interface VercelRequest extends IncomingMessage {
  body?: unknown;
}

interface VercelResponse extends ServerResponse {
  status?: (code: number) => VercelResponse;
  json?: (body: unknown) => void;
}

interface PayhipLicenseData {
  enabled?: boolean | number | string;
  product_link?: string;
  license_key?: string;
  buyer_email?: string;
  uses?: number;
  product_name?: string;
  variant_name?: string | null;
  date?: string;
}

interface PayhipVerifyResponse {
  data?: PayhipLicenseData | unknown[];
  error?: string;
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

function getClientIp(req: IncomingMessage): string {
  const forwarded = normalizeHeader(req.headers['x-forwarded-for']).split(',')[0]?.trim();
  if (forwarded) return forwarded;
  const realIp = normalizeHeader(req.headers['x-real-ip']);
  if (realIp) return realIp;
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(clientIp: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_WINDOW_MS;
  const timestamps = (rateLimitMap.get(clientIp) ?? []).filter((t) => t > windowStart);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateLimitMap.set(clientIp, timestamps);
    return true;
  }
  timestamps.push(now);
  rateLimitMap.set(clientIp, timestamps);
  return false;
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

function getPayhipProductSecrets(): string[] {
  const rawList = [
    process.env.PAYHIP_PRODUCT_SECRET,
    process.env.PAYHIP_PRODUCT_SECRET_KEY,
  ];
  const seen = new Set<string>();
  const secrets: string[] = [];

  for (const raw of rawList) {
    if (!raw) continue;
    for (const part of raw.split(/[\n,;]+/)) {
      const cleaned = stripQuotes(part);
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        secrets.push(cleaned);
      }
    }
  }
  return secrets;
}

function cleanLicenseKey(rawKey: string): string {
  return rawKey
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .trim()
    .toUpperCase();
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
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes <= 16 * 1024) {
        chunks.push(buf);
      }
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          resolve(parsed as Record<string, unknown>);
          return;
        }
      } catch {
        // Invalid JSON body
      }
      resolve({});
    });

    req.on('error', () => resolve({}));
  });
}

function isLicenseDisabled(enabled: PayhipLicenseData['enabled']): boolean {
  if (enabled === false || enabled === 0) return true;
  if (typeof enabled === 'string' && enabled.trim().toLowerCase() === 'false') {
    return true;
  }
  return false;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, {
      valid: false,
      message: 'Méthode non autorisée. Utilisez POST.',
    });
    return;
  }

  if (!isSameOrigin(req.headers)) {
    sendJson(res, 403, {
      valid: false,
      code: 'FORBIDDEN_ORIGIN',
      message: 'Erreur de vérification',
    });
    return;
  }

  if (isRateLimited(getClientIp(req))) {
    sendJson(res, 429, {
      valid: false,
      code: 'RATE_LIMITED',
      message: 'Trop de tentatives. Réessayez dans une minute.',
    });
    return;
  }

  const body = await readJsonBody(req);
  const rawKey = typeof body.license_key === 'string' ? body.license_key : '';
  const cleanedKey = cleanLicenseKey(rawKey);

  if (!cleanedKey) {
    sendJson(res, 400, {
      valid: false,
      code: 'INVALID_KEY',
      message: 'Clé invalide',
    });
    return;
  }

  const secrets = getPayhipProductSecrets();
  if (secrets.length === 0) {
    sendJson(res, 503, {
      valid: false,
      code: 'SERVER_KEY_MISSING',
      message: 'Erreur de vérification',
    });
    return;
  }

  let sawNetworkOrUpstreamError = false;

  for (const productSecret of secrets) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PAYHIP_TIMEOUT_MS);

    try {
      const url = `${PAYHIP_VERIFY_V2_ENDPOINT}?license_key=${encodeURIComponent(cleanedKey)}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'product-secret-key': productSecret,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403 || response.status >= 500) {
        sawNetworkOrUpstreamError = true;
        continue;
      }

      const rawText = (await response.text().catch(() => '')).trim();
      let payload: PayhipVerifyResponse = {};
      if (rawText) {
        try {
          payload = JSON.parse(rawText) as PayhipVerifyResponse;
        } catch {
          payload = {};
        }
      }

      const data = payload.data;
      if (
        response.ok &&
        data &&
        !Array.isArray(data) &&
        typeof data === 'object' &&
        typeof data.license_key === 'string' &&
        data.license_key.trim().length > 0
      ) {
        if (isLicenseDisabled(data.enabled)) {
          sendJson(res, 403, {
            valid: false,
            code: 'KEY_DISABLED',
            message: 'Clé invalide',
          });
          return;
        }

        sendJson(res, 200, {
          valid: true,
          licenseKey: data.license_key,
          buyerEmail: data.buyer_email,
          data,
        });
        return;
      }
    } catch {
      sawNetworkOrUpstreamError = true;
    } finally {
      clearTimeout(timer);
    }
  }

  if (sawNetworkOrUpstreamError) {
    sendJson(res, 502, {
      valid: false,
      code: 'UPSTREAM_ERROR',
      message: 'Erreur de vérification',
    });
    return;
  }

  sendJson(res, 404, {
    valid: false,
    code: 'KEY_NOT_FOUND',
    message: 'Clé invalide',
  });
}
