export const PAYHIP_VERIFY_V2_ENDPOINT =
  'https://payhip.com/api/v2/license/verify';
export const PAYHIP_VERIFY_V1_ENDPOINT =
  'https://payhip.com/api/v1/license/verify';
export const PAYHIP_VERIFY_ENDPOINT = PAYHIP_VERIFY_V2_ENDPOINT;
export const PAYHIP_TIMEOUT_MS = 10000;

const LICENSE_RATE_WINDOW_MS = 60_000;
const LICENSE_RATE_MAX_REQUESTS = 15;
const LICENSE_RATE_MAX_CLIENTS = 2000;

const licenseRateMap = new Map<string, number[]>();

export interface PayhipVerifySuccess {
  ok: true;
  valid: true;
  licenseKey: string;
  buyerEmail?: string;
  uses?: number;
  productLink?: string;
}

export interface PayhipVerifyFailure {
  ok: false;
  status: number;
  code:
    | 'INVALID_KEY'
    | 'KEY_NOT_FOUND'
    | 'KEY_DISABLED'
    | 'SERVER_KEY_MISSING'
    | 'UPSTREAM_ERROR'
    | 'RATE_LIMITED';
  error: string;
}

export type PayhipVerifyResult = PayhipVerifySuccess | PayhipVerifyFailure;

export function resolvePayhipProductSecretKey(
  env: Record<string, string | undefined> = process.env,
): string {
  return (env.PAYHIP_PRODUCT_SECRET_KEY ?? env.PAYHIP_API_KEY ?? '').trim();
}

export function isValidLicenseKeyFormat(rawKey: string): boolean {
  const trimmed = rawKey.trim();
  if (trimmed.length < 3 || trimmed.length > 128) return false;
  // Allow alphanumeric, hyphens, underscores, dots, and standard license characters; reject whitespace/control chars
  return /^[A-Za-z0-9._-]+$/.test(trimmed);
}

export function checkLicenseVerifyRateLimit(
  clientId: string,
  nowMs: number = Date.now(),
): { allowed: boolean; retryAfterSec: number } {
  const key = clientId || 'unknown';
  const windowStart = nowMs - LICENSE_RATE_WINDOW_MS;

  if (licenseRateMap.size > LICENSE_RATE_MAX_CLIENTS) {
    for (const [entryKey, timestamps] of licenseRateMap.entries()) {
      const recent = timestamps.filter((t) => t > windowStart);
      if (recent.length === 0) {
        licenseRateMap.delete(entryKey);
      } else {
        licenseRateMap.set(entryKey, recent);
      }
    }
  }

  const existing = (licenseRateMap.get(key) ?? []).filter((t) => t > windowStart);
  if (existing.length >= LICENSE_RATE_MAX_REQUESTS) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + LICENSE_RATE_WINDOW_MS - nowMs) / 1000),
    );
    licenseRateMap.set(key, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(nowMs);
  licenseRateMap.set(key, existing);
  return { allowed: true, retryAfterSec: 0 };
}

export function resetLicenseVerifyRateLimitForTests(): void {
  licenseRateMap.clear();
}

function redactSecret(message: string, secretKey: string): string {
  if (!secretKey) return message;
  return message.split(secretKey).join('[REDACTÉ]');
}

interface RawPayhipLicenseData {
  enabled?: boolean;
  product_link?: string;
  license_key?: string;
  buyer_email?: string;
  uses?: number;
}

interface RawPayhipVerifyResponse {
  data?: RawPayhipLicenseData | unknown[];
  error?: string;
}

interface PayhipAttemptSpec {
  endpoint: string;
  headerName: 'product-secret-key' | 'payhip-api-key';
}

export function buildPayhipAttemptPlan(secretKey: string): PayhipAttemptSpec[] {
  if (secretKey.startsWith('prod_sk_')) {
    return [
      { endpoint: PAYHIP_VERIFY_V2_ENDPOINT, headerName: 'product-secret-key' },
    ];
  }
  if (secretKey.startsWith('payhip_sk_')) {
    return [
      { endpoint: PAYHIP_VERIFY_V1_ENDPOINT, headerName: 'payhip-api-key' },
      { endpoint: PAYHIP_VERIFY_V2_ENDPOINT, headerName: 'product-secret-key' },
    ];
  }
  // Unknown prefix: try Payhip API v2 (product-secret-key) first, then v1 (payhip-api-key) on 401
  return [
    { endpoint: PAYHIP_VERIFY_V2_ENDPOINT, headerName: 'product-secret-key' },
    { endpoint: PAYHIP_VERIFY_V1_ENDPOINT, headerName: 'payhip-api-key' },
  ];
}

async function queryPayhipOnce(options: {
  trimmedKey: string;
  secretKey: string;
  spec: PayhipAttemptSpec;
  fetcher: typeof fetch;
  timeoutMs: number;
}): Promise<
  | { kind: 'auth_rejected' }
  | { kind: 'done'; result: PayhipVerifyResult }
> {
  const { trimmedKey, secretKey, spec, fetcher, timeoutMs } = options;
  const url = `${spec.endpoint}?license_key=${encodeURIComponent(trimmedKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetcher(url, {
      method: 'GET',
      headers: {
        [spec.headerName]: secretKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (response.status === 401 || response.status === 403) {
      return { kind: 'auth_rejected' };
    }

    const rawText =
      typeof response.text === 'function'
        ? (await response.text().catch(() => '')).trim()
        : '';

    let payload: RawPayhipVerifyResponse = {};
    if (rawText) {
      try {
        payload = JSON.parse(rawText) as RawPayhipVerifyResponse;
      } catch {
        payload = {};
      }
    } else if (typeof response.json === 'function') {
      payload = (await response
        .json()
        .catch(() => ({}))) as RawPayhipVerifyResponse;
    }

    if (!response.ok) {
      if (response.status === 400 || response.status === 404) {
        return {
          kind: 'done',
          result: {
            ok: false,
            status: 404,
            code: 'KEY_NOT_FOUND',
            error:
              'Clé de licence introuvable. Vérifiez la saisie ou contactez le support.',
          },
        };
      }
      const rawErr =
        typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : `Erreur Payhip (HTTP ${response.status}).`;
      return {
        kind: 'done',
        result: {
          ok: false,
          status: response.status >= 500 ? 502 : response.status,
          code: 'UPSTREAM_ERROR',
          error: redactSecret(rawErr, secretKey),
        },
      };
    }

    // Payhip returns an empty body or { data: [] } when the license key does not exist.
    const data = payload.data;
    if (!data || Array.isArray(data) || typeof data !== 'object') {
      return {
        kind: 'done',
        result: {
          ok: false,
          status: 404,
          code: 'KEY_NOT_FOUND',
          error:
            'Clé de licence introuvable ou invalide. Vérifiez l’e-mail de confirmation Payhip.',
        },
      };
    }

    const licenseData = data as RawPayhipLicenseData;
    if (!licenseData.license_key) {
      return {
        kind: 'done',
        result: {
          ok: false,
          status: 404,
          code: 'KEY_NOT_FOUND',
          error: 'Clé de licence introuvable sur Payhip.',
        },
      };
    }

    if (licenseData.enabled === false) {
      return {
        kind: 'done',
        result: {
          ok: false,
          status: 403,
          code: 'KEY_DISABLED',
          error: 'Cette clé de licence Payhip a été désactivée ou révoquée.',
        },
      };
    }

    return {
      kind: 'done',
      result: {
        ok: true,
        valid: true,
        licenseKey: licenseData.license_key,
        buyerEmail: licenseData.buyer_email,
        uses: typeof licenseData.uses === 'number' ? licenseData.uses : undefined,
        productLink: licenseData.product_link,
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      kind: 'done',
      result: {
        ok: false,
        status: isAbort ? 504 : 502,
        code: 'UPSTREAM_ERROR',
        error: isAbort
          ? 'Le serveur de vérification Payhip a mis trop de temps à répondre. Veuillez réessayer.'
          : 'Impossible de joindre le serveur Payhip pour vérifier la licence.',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verifies a Payhip license key server-side using the official Payhip API v2
 * (header `product-secret-key` on /api/v2/license/verify), with automatic
 * support for legacy API v1 (`payhip-api-key` on /api/v1/license/verify).
 */
export async function verifyPayhipLicenseServerSide(options: {
  rawKey: string;
  secretKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<PayhipVerifyResult> {
  const trimmedKey = options.rawKey.trim();
  if (!isValidLicenseKeyFormat(trimmedKey)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_KEY',
      error:
        'Format de clé de licence invalide. Vérifiez la clé reçue par e-mail après votre commande Payhip.',
    };
  }

  const secretKey =
    options.secretKey !== undefined
      ? options.secretKey.trim()
      : resolvePayhipProductSecretKey();

  if (!secretKey) {
    return {
      ok: false,
      status: 503,
      code: 'SERVER_KEY_MISSING',
      error:
        'La clé secrète Payhip (PAYHIP_PRODUCT_SECRET_KEY) n’est pas encore configurée sur le serveur.',
    };
  }

  const fetcher = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? PAYHIP_TIMEOUT_MS;
  const plan = buildPayhipAttemptPlan(secretKey);

  for (const spec of plan) {
    const outcome = await queryPayhipOnce({
      trimmedKey,
      secretKey,
      spec,
      fetcher,
      timeoutMs,
    });
    if (outcome.kind === 'done') {
      return outcome.result;
    }
  }

  return {
    ok: false,
    status: 502,
    code: 'UPSTREAM_ERROR',
    error:
      'Authentification refusée par Payhip (HTTP 401). Vérifiez la valeur de PAYHIP_PRODUCT_SECRET_KEY dans les paramètres serveur.',
  };
}
