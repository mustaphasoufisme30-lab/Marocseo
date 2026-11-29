// ============================================================================
// Configuration Payhip & Essai Gratuit — MarocSEO Audit Pro
// ============================================================================

/** Lien de paiement Payhip (remplacez par l'URL de votre produit Payhip) */
export const PAYHIP_CHECKOUT_URL = 'https://payhip.com/b/VOTRE_LIEN';

/** Nombre d'audits complets offerts gratuitement avant le passage en Version Pro */
export const FREE_AUDIT_LIMIT = 2;

/**
 * Clé de test locale configurable pour tester le déblocage Pro immédiatement
 * avant la mise en ligne (laissez vide '' pour désactiver en production).
 */
export const LOCAL_TEST_LICENSE_KEY = 'HIBA-2026';

export const LICENSE_STORAGE_KEYS = {
  freeAuditsUsed: 'marocseo_free_audits_used',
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
  mode?: 'payhip' | 'local-test';
  buyerEmail?: string;
  error?: string;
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
    const rawPro = store.getItem(LICENSE_STORAGE_KEYS.proStatus);
    const rawKey = (store.getItem(LICENSE_STORAGE_KEYS.proLicenseKey) ?? '').trim();
    const isPro = rawPro === 'active' && rawKey.length >= 3;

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
      licenseKey: isPro ? rawKey : '',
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
  const cleanedKey = licenseKey.trim();
  const store = storage === undefined ? getDefaultStorage() : storage;
  try {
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
 * Verifies a user-submitted license key:
 * 1. Checks the configurable local test key (e.g. HIBA-2026) for immediate pre-launch testing.
 * 2. Calls the same-origin server endpoint /api/verify-license, which verifies the key
 *    against GET https://payhip.com/api/v2/license/verify using the server-side PAYHIP_PRODUCT_SECRET_KEY.
 */
export async function verifyPayhipLicenseKey(
  rawKey: string,
  options?: {
    fetchImpl?: typeof fetch;
    testKey?: string;
  },
): Promise<LicenseVerificationResult> {
  const trimmedKey = rawKey.trim();
  if (!trimmedKey) {
    return {
      valid: false,
      error: 'Veuillez coller votre clé de licence avant de cliquer sur Activer.',
    };
  }

  const configuredTestKey = (
    options?.testKey !== undefined ? options.testKey : LOCAL_TEST_LICENSE_KEY
  ).trim();

  if (
    configuredTestKey.length > 0 &&
    trimmedKey.toUpperCase() === configuredTestKey.toUpperCase()
  ) {
    return {
      valid: true,
      licenseKey: configuredTestKey,
      mode: 'local-test',
    };
  }

  const fetcher =
    options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);

  if (!fetcher) {
    return {
      valid: false,
      error: 'Client HTTP indisponible pour vérifier votre clé de licence.',
    };
  }

  try {
    const res = await fetcher(
      `/api/verify-license?license_key=${encodeURIComponent(trimmedKey)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      },
    );

    const payload = (await res.json().catch(() => ({}))) as {
      valid?: boolean;
      licenseKey?: string;
      buyerEmail?: string;
      code?: string;
      error?: string;
    };

    if (res.ok && payload.valid) {
      return {
        valid: true,
        licenseKey: payload.licenseKey ?? trimmedKey,
        buyerEmail: payload.buyerEmail,
        mode: 'payhip',
      };
    }

    if (payload.code === 'SERVER_KEY_MISSING') {
      const hint = configuredTestKey
        ? ` Vous pouvez tester immédiatement le déblocage avec la clé de test locale (${configuredTestKey}).`
        : '';
      return {
        valid: false,
        error: `${payload.error ?? 'Clé API Payhip non configurée sur le serveur.'}${hint}`,
      };
    }

    return {
      valid: false,
      error:
        payload.error ||
        'Clé de licence invalide ou introuvable sur Payhip. Vérifiez votre e-mail de commande.',
    };
  } catch {
    return {
      valid: false,
      error:
        'Impossible de contacter le serveur de vérification de licence. Vérifiez votre connexion puis réessayez.',
    };
  }
}
