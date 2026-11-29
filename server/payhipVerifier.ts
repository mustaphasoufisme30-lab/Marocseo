export const PAYHIP_VERIFY_ENDPOINT = 'https://payhip.com/api/v2/license/verify';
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
  return (env.PAYHIP_PRODUCT_SECRET_KEY ?? '').trim();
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

/**
 * Verifies a Payhip license key server-side using the official Payhip v2 endpoint:
 * GET https://payhip.com/api/v2/license/verify?license_key=...
 * with the secret `payhip-api-key` header kept strictly on the server.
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
  const endpoint = `${PAYHIP_VERIFY_ENDPOINT}?license_key=${encodeURIComponent(trimmedKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? PAYHIP_TIMEOUT_MS,
  );

  try {
    const response = await fetcher(endpoint, {
      method: 'GET',
      headers: {
        'payhip-api-key': secretKey,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const payload = (await response
      .json()
      .catch(() => ({}))) as RawPayhipVerifyResponse;

    if (!response.ok) {
      if (response.status === 400 || response.status === 404) {
        return {
          ok: false,
          status: 404,
          code: 'KEY_NOT_FOUND',
          error:
            'Clé de licence introuvable. Vérifiez la saisie ou contactez le support.',
        };
      }
      const rawErr =
        typeof payload.error === 'string' && payload.error.trim()
          ? payload.error.trim()
          : `Erreur Payhip (HTTP ${response.status}).`;
      return {
        ok: false,
        status: response.status >= 500 ? 502 : response.status,
        code: 'UPSTREAM_ERROR',
        error: redactSecret(rawErr, secretKey),
      };
    }

    // Payhip v2 returns { data: { enabled: true, license_key: "...", ... } } on valid key,
    // or { data: [] } when the key does not exist.
    const data = payload.data;
    if (!data || Array.isArray(data) || typeof data !== 'object') {
      return {
        ok: false,
        status: 404,
        code: 'KEY_NOT_FOUND',
        error:
          'Clé de licence introuvable ou invalide. Vérifiez l’e-mail de confirmation Payhip.',
      };
    }

    const licenseData = data as RawPayhipLicenseData;
    if (!licenseData.license_key) {
      return {
        ok: false,
        status: 404,
        code: 'KEY_NOT_FOUND',
        error: 'Clé de licence introuvable sur Payhip.',
      };
    }

    if (licenseData.enabled === false) {
      return {
        ok: false,
        status: 403,
        code: 'KEY_DISABLED',
        error: 'Cette clé de licence Payhip a été désactivée ou révoquée.',
      };
    }

    return {
      ok: true,
      valid: true,
      licenseKey: licenseData.license_key,
      buyerEmail: licenseData.buyer_email,
      uses: typeof licenseData.uses === 'number' ? licenseData.uses : undefined,
      productLink: licenseData.product_link,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: isAbort ? 504 : 502,
      code: 'UPSTREAM_ERROR',
      error: isAbort
        ? 'Le serveur de vérification Payhip a mis trop de temps à répondre. Veuillez réessayer.'
        : 'Impossible de joindre le serveur Payhip pour vérifier la licence.',
    };
  } finally {
    clearTimeout(timer);
  }
}
