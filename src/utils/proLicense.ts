// ============================================================================
// Configuration Payhip & Essai Gratuit — MarocSEO Audit Pro
// ============================================================================

/** Lien de paiement Payhip */
export const PAYHIP_CHECKOUT_URL = 'https://payhip.com/b/iaFEd';

/** Nombre d'audits complets offerts gratuitement avant le passage en Version Pro */
export const FREE_AUDIT_LIMIT = 1;

export const LICENSE_STORAGE_KEYS = {
  freeAuditsUsed: 'marocseo_free_audits_used',
  licenceValide: 'licence_valide',
  licenceKey: 'licence_key',
  // Legacy keys kept in sync for existing unlocked sessions
  proStatus: 'marocseo_pro_status',
  proLicenseKey: 'marocseo_pro_license_key',
} as const;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface ProLicenseState {
  isPro: boolean;
  licenseKey: string;
  auditsUsed: number;
  auditsRemaining: number;
  isLimitReached: boolean;
}

export interface LicenseVerificationResult {
  valid: boolean;
  licenseKey?: string;
  buyerEmail?: string;
  data?: Record<string, unknown>;
  errorTitle?: string;
  error?: string;
}

/**
 * Cleans surrounding spaces and invisible characters copied from emails
 * without truncating or validating the key locally (Payhip API is the sole source of truth).
 */
export function normalizeLicenseKeyInput(rawKey: string): string {
  return rawKey
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .trim()
    .toUpperCase();
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable (private mode or restricted iframe)
  }
  return null;
}

export function getSafePayhipCheckoutUrl(url: string = PAYHIP_CHECKOUT_URL): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Fallback below
  }
  return 'https://payhip.com';
}

export function loadProLicenseState(storage?: StorageLike | null): ProLicenseState {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) {
    return {
      isPro: false,
      licenseKey: '',
      auditsUsed: 0,
      auditsRemaining: FREE_AUDIT_LIMIT,
      isLimitReached: false,
    };
  }

  try {
    const licenceValide = store.getItem(LICENSE_STORAGE_KEYS.licenceValide);
    const savedLicenceKey = (
      store.getItem(LICENSE_STORAGE_KEYS.licenceKey) ?? ''
    ).trim();

    const legacyPro = store.getItem(LICENSE_STORAGE_KEYS.proStatus);
    const legacyKey = (
      store.getItem(LICENSE_STORAGE_KEYS.proLicenseKey) ?? ''
    ).trim();

    const isPro =
      (licenceValide === 'oui' && savedLicenceKey.length > 0) ||
      (legacyPro === 'active' && legacyKey.length > 0);
    const activeKey = savedLicenceKey || legacyKey;

    const parsedUsed = Number.parseInt(
      store.getItem(LICENSE_STORAGE_KEYS.freeAuditsUsed) ?? '0',
      10,
    );
    const auditsUsed = Number.isFinite(parsedUsed)
      ? Math.max(0, Math.min(FREE_AUDIT_LIMIT, parsedUsed))
      : 0;
    const auditsRemaining = Math.max(0, FREE_AUDIT_LIMIT - auditsUsed);

    return {
      isPro,
      licenseKey: isPro ? activeKey : '',
      auditsUsed,
      auditsRemaining,
      isLimitReached: !isPro && auditsRemaining === 0,
    };
  } catch {
    return {
      isPro: false,
      licenseKey: '',
      auditsUsed: 0,
      auditsRemaining: FREE_AUDIT_LIMIT,
      isLimitReached: false,
    };
  }
}

export function canRunAudit(state: ProLicenseState): boolean {
  return state.isPro || state.auditsRemaining > 0;
}

export function recordFreeAuditUsage(
  currentState: ProLicenseState,
  storage?: StorageLike | null,
): ProLicenseState {
  if (currentState.isPro) {
    return currentState;
  }

  const nextUsed = Math.min(FREE_AUDIT_LIMIT, currentState.auditsUsed + 1);
  const store = storage === undefined ? getDefaultStorage() : storage;
  try {
    store?.setItem(LICENSE_STORAGE_KEYS.freeAuditsUsed, String(nextUsed));
  } catch {
    // Ignore storage quota errors
  }

  const auditsRemaining = Math.max(0, FREE_AUDIT_LIMIT - nextUsed);
  return {
    ...currentState,
    auditsUsed: nextUsed,
    auditsRemaining,
    isLimitReached: auditsRemaining === 0,
  };
}

export function saveActivatedProLicense(
  licenseKey: string,
  currentState: ProLicenseState,
  storage?: StorageLike | null,
): ProLicenseState {
  const cleanedKey = normalizeLicenseKeyInput(licenseKey);
  const store = storage === undefined ? getDefaultStorage() : storage;
  try {
    store?.setItem(LICENSE_STORAGE_KEYS.licenceValide, 'oui');
    store?.setItem(LICENSE_STORAGE_KEYS.licenceKey, cleanedKey);
    store?.setItem(LICENSE_STORAGE_KEYS.proStatus, 'active');
    store?.setItem(LICENSE_STORAGE_KEYS.proLicenseKey, cleanedKey);
  } catch {
    // Ignore storage quota errors
  }

  return {
    ...currentState,
    isPro: true,
    licenseKey: cleanedKey,
    isLimitReached: false,
  };
}

export function formatFreeTrialLabel(auditsRemaining: number): string {
  const safe = Math.max(0, Math.min(FREE_AUDIT_LIMIT, auditsRemaining));
  const unit = safe > 1 ? 'audits restants' : 'audit restant';
  return `Essai gratuit : ${safe}/${FREE_AUDIT_LIMIT} ${unit}`;
}

/**
 * Verifies a user-submitted Payhip license key strictly via POST /api/verify-license.
 * No local hardcoded key check and no local length check — Payhip API v2 is the sole source of truth.
 */
export async function verifyPayhipLicenseKey(
  rawKey: string,
  options?: {
    fetchImpl?: typeof fetch;
  },
): Promise<LicenseVerificationResult> {
  const cleanedKey = normalizeLicenseKeyInput(rawKey);
  if (!cleanedKey) {
    return {
      valid: false,
      errorTitle: 'Clé invalide',
      error: 'Clé invalide, vérifie ta clé ou contacte le support',
    };
  }

  const fetcher =
    options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);

  if (!fetcher) {
    return {
      valid: false,
      errorTitle: 'Erreur de vérification',
      error: 'Erreur de vérification',
    };
  }

  try {
    const res = await fetcher('/api/verify-license', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ license_key: cleanedKey }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      valid?: boolean;
      licenseKey?: string;
      buyerEmail?: string;
      data?: Record<string, unknown>;
      code?: string;
      message?: string;
      error?: string;
    };

    if (res.ok && payload.valid === true) {
      const verifiedKey =
        typeof payload.licenseKey === 'string' && payload.licenseKey.trim()
          ? payload.licenseKey.trim()
          : typeof payload.data?.license_key === 'string' &&
              payload.data.license_key.trim()
            ? payload.data.license_key.trim()
            : cleanedKey;

      return {
        valid: true,
        licenseKey: verifiedKey,
        buyerEmail: payload.buyerEmail,
        data: payload.data,
      };
    }

    if (payload.code === 'RATE_LIMITED' && (payload.message || payload.error)) {
      return {
        valid: false,
        errorTitle: 'Trop de tentatives',
        error: payload.message ?? payload.error,
      };
    }

    if (
      res.status >= 500 ||
      payload.code === 'UPSTREAM_ERROR' ||
      payload.code === 'SERVER_KEY_MISSING' ||
      payload.code === 'FORBIDDEN_ORIGIN'
    ) {
      return {
        valid: false,
        errorTitle: 'Erreur de vérification',
        error: 'Erreur de vérification',
      };
    }

    return {
      valid: false,
      errorTitle: 'Clé invalide',
      error: 'Clé invalide, vérifie ta clé ou contacte le support',
    };
  } catch {
    return {
      valid: false,
      errorTitle: 'Erreur de vérification',
      error: 'Erreur de vérification',
    };
  }
}
