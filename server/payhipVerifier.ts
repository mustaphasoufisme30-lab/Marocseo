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

function splitConfiguredSecrets(rawValue: string | undefined): string[] {
  if (!rawValue) return [];
  return rawValue
    .split(/[\n,;]+/)
    .map((part) => stripSurroundingQuotes(part))
    .filter((part) => part.length > 0);
}

/**
 * Resolves all configured Payhip server keys in priority order:
 * 1) One or more product secret keys from PAYHIP_PRODUCT_SECRET_KEY (comma/newline separated)
 * 2) Optional account-level PAYHIP_API_KEY (v1 fallback across all Payhip products)
 */
export function resolvePayhipSecretKeys(
  env: Record<string, string | undefined> = process.env,
): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];

  for (const raw of [
    ...splitConfiguredSecrets(env.PAYHIP_PRODUCT_SECRET_KEY),
    ...splitConfiguredSecrets(env.PAYHIP_API_KEY),
  ]) {
    if (!seen.has(raw)) {
      seen.add(raw);
      keys.push(raw);
    }
  }

  return keys;
}

export function resolvePayhipProductSecretKey(
  env: Record<string, string | undefined> = process.env,
): string {
  return resolvePayhipSecretKeys(env)[0] ?? '';
}

/**
 * Normalizes a license key pasted from an email client (especially mobile Gmail):
 * - Strips invisible zero-width / bidi / soft-hyphen characters
 * - Converts non-breaking hyphens, en-dashes, em-dashes, minus signs to ASCII '-'
 * - Removes optional copied labels ("License key:", "Clé de licence :")
 * - Trims surrounding whitespace, quotes, guillemets, and trailing punctuation
 * - Collapses accidental spaces around hyphens (e.g. "9VN2P - HXQX5" -> "9VN2P-HXQX5")
 */
export function normalizeLicenseKey(rawKey: string): string {
  let cleaned = rawKey
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .trim();

  cleaned = cleaned.replace(
    /^(?:license\s*key|cl[ée]\s*(?:de\s*)?licence)\s*[:#-]\s*/i,
    '',
  );

  cleaned = cleaned
    .replace(/^["'«»`“”‘’([{\s]+/, '')
    .replace(/["'«»`“”‘’)\]}.,;\s]+$/, '')
    .replace(/\s*-\s*/g, '-')
    .trim();

  return cleaned;
}

export function isValidLicenseKeyFormat(rawKey: string): boolean {
  const normalized = normalizeLicenseKey(rawKey);
  if (normalized.length < 3 || normalized.length > 128) return false;
  // Allow standard & custom Payhip license key characters; reject whitespace, quotes, HTML, and control chars
  return /^[A-Za-z0-9._+/=:-]+$/.test(normalized);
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

function redactSecrets(message: string, secretKeys: string[]): string {
  let safe = message;
  for (const key of secretKeys) {
    if (key) {
      safe = safe.split(key).join('[REDACTÉ]');
    }
  }
  return safe;
}

interface RawPayhipLicenseData {
  enabled?: boolean | number | string;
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

function isLicenseDisabledValue(enabled: RawPayhipLicenseData['enabled']): boolean {
  if (enabled === false || enabled === 0) return true;
  if (typeof enabled === 'string' && enabled.trim().toLowerCase() === 'false') {
    return true;
  }
  return false;
}

async function queryPayhipOnce(options: {
  licenseKey: string;
  secretKey: string;
  allSecretKeys: string[];
  spec: PayhipAttemptSpec;
  fetcher: typeof fetch;
  timeoutMs: number;
}): Promise<
  | { kind: 'auth_rejected' }
  | { kind: 'done'; result: PayhipVerifyResult }
> {
  const { licenseKey, secretKey, allSecretKeys, spec, fetcher, timeoutMs } =
    options;
  const url = `${spec.endpoint}?license_key=${encodeURIComponent(licenseKey)}`;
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
          error: redactSecrets(rawErr, allSecretKeys),
        },
      };
    }

    // Payhip returns an empty body or { data: [] } when the license key does not exist
    // (or belongs to a different product secret key).
    const data = payload.data;
    if (!data || Array.isArray(data) || typeof data !== 'object') {
      return {
        kind: 'done',
        result: {
          ok: false,
          status: 404,
          code: 'KEY_NOT_FOUND',
          error:
            'Clé de licence introuvable pour ce produit Payhip. Vérifiez l’e-mail de confirmation.',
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

    if (isLicenseDisabledValue(licenseData.enabled)) {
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

async function verifyAgainstConfiguredSecrets(options: {
  licenseKey: string;
  secretKeys: string[];
  fetcher: typeof fetch;
  timeoutMs: number;
}): Promise<PayhipVerifyResult> {
  const { licenseKey, secretKeys, fetcher, timeoutMs } = options;
  let lastNotFound: PayhipVerifyFailure | null = null;
  let lastUpstreamError: PayhipVerifyFailure | null = null;
  let sawAuthRejected = false;

  for (const secretKey of secretKeys) {
    const plan = buildPayhipAttemptPlan(secretKey);

    for (const spec of plan) {
      const outcome = await queryPayhipOnce({
        licenseKey,
        secretKey,
        allSecretKeys: secretKeys,
        spec,
        fetcher,
        timeoutMs,
      });

      if (outcome.kind === 'auth_rejected') {
        sawAuthRejected = true;
        continue;
      }

      const result = outcome.result;
      if (result.ok) {
        return result;
      }

      if (result.code === 'KEY_DISABLED') {
        return result;
      }

      if (result.code === 'KEY_NOT_FOUND') {
        lastNotFound = result;
        // Stop trying alternate endpoints for the same key if auth succeeded,
        // then move on to the next configured Payhip product/account key (if any).
        break;
      }

      lastUpstreamError = result;
    }
  }

  if (lastNotFound) {
    return lastNotFound;
  }

  if (lastUpstreamError) {
    return lastUpstreamError;
  }

  if (sawAuthRejected) {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      error:
        'Authentification refusée par Payhip (HTTP 401). Vérifiez la clé secrète Payhip configurée sur le serveur.',
    };
  }

  return {
    ok: false,
    status: 404,
    code: 'KEY_NOT_FOUND',
    error: 'Clé de licence introuvable sur Payhip.',
  };
}

/**
 * Verifies a Payhip license key server-side using the official Payhip API v2
 * (header `product-secret-key` on /api/v2/license/verify), with automatic
 * support for multiple product secret keys and legacy API v1 (`payhip-api-key`
 * on /api/v1/license/verify) for account-wide verification.
 */
export async function verifyPayhipLicenseServerSide(options: {
  rawKey: string;
  secretKey?: string;
  secretKeys?: string[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<PayhipVerifyResult> {
  const normalizedKey = normalizeLicenseKey(options.rawKey);
  if (!isValidLicenseKeyFormat(normalizedKey)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_KEY',
      error:
        'Format de clé de licence invalide. Vérifiez la clé reçue par e-mail après votre commande Payhip.',
    };
  }

  const secretKeys =
    options.secretKeys !== undefined
      ? options.secretKeys.flatMap((entry) => splitConfiguredSecrets(entry))
      : options.secretKey !== undefined
        ? splitConfiguredSecrets(options.secretKey)
        : resolvePayhipSecretKeys();

  if (secretKeys.length === 0) {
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

  const firstAttempt = await verifyAgainstConfiguredSecrets({
    licenseKey: normalizedKey,
    secretKeys,
    fetcher,
    timeoutMs,
  });

  if (firstAttempt.ok || firstAttempt.code !== 'KEY_NOT_FOUND') {
    return firstAttempt;
  }

  // If the pasted key contained lowercase characters, retry once in uppercase
  // in case the Payhip product uses case-sensitive uppercase custom keys.
  const upperKey = normalizedKey.toUpperCase();
  if (upperKey !== normalizedKey) {
    return verifyAgainstConfiguredSecrets({
      licenseKey: upperKey,
      secretKeys,
      fetcher,
      timeoutMs,
    });
  }

  return firstAttempt;
}
