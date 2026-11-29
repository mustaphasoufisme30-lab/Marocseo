// ============================================================================
// Configuration Payhip & Essai Gratuit — MarocSEO Audit Pro
// ============================================================================

/** Lien de paiement Payhip (remplacez par l'URL de votre produit Payhip) */
export const PAYHIP_CHECKOUT_URL = 'https://payhip.com/b/iaFEd';

/** Nombre d'audits complets offerts gratuitement avant le passage en Version Pro */
export const FREE_AUDIT_LIMIT = 1;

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
  errorTitle?: string;
  error?: string;
}

/**
 * Cleans up keys pasted from Payhip confirmation emails (especially on mobile):
 * strips invisible zero-width chars, converts typographic dashes to '-',
 * removes copied prefixes ("License key:", "Clé de licence :"), and trims quotes/spaces.
 */
export function normalizeLicenseKeyInput(rawKey: string): string {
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
  const cleanedKey = normalizeLicenseKeyInput(licenseKey);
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
 * 1. Normalizes pasted input (invisible email characters, typographic dashes, spaces).
 * 2. Checks the configurable local test key for immediate pre-launch testing.
 * 3. Calls the same-origin server endpoint /api/verify-license, which verifies the key
 *    against Payhip server-side without exposing secret keys in the browser.
 */
export async function verifyPayhipLicenseKey(
  rawKey: string,
  options?: {
    fetchImpl?: typeof fetch;
    testKey?: string;
  },
): Promise<LicenseVerificationResult> {
  const normalizedKey = normalizeLicenseKeyInput(rawKey);
  if (!normalizedKey) {
    return {
      valid: false,
      errorTitle: 'Clé de licence manquante',
      error: 'Veuillez coller votre clé de licence avant de cliquer sur Activer.',
    };
  }

  const configuredTestKey = (
    options?.testKey !== undefined ? options.testKey : LOCAL_TEST_LICENSE_KEY
  ).trim();

  if (
    configuredTestKey.length > 0 &&
    normalizedKey.toUpperCase() === configuredTestKey.toUpperCase()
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
      errorTitle: 'Erreur de connexion',
      error: 'Client HTTP indisponible pour vérifier votre clé de licence.',
    };
  }

  try {
    const res = await fetcher(
      `/api/verify-license?license_key=${encodeURIComponent(normalizedKey)}`,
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
        licenseKey: payload.licenseKey ?? normalizedKey,
        buyerEmail: payload.buyerEmail,
        mode: 'payhip',
      };
    }

    if (payload.code === 'RATE_LIMITED' && payload.error) {
      return {
        valid: false,
        errorTitle: 'Trop de tentatives',
        error: payload.error,
      };
    }

    if (payload.code === 'KEY_DISABLED') {
      return {
        valid: false,
        errorTitle: 'Licence désactivée',
        error:
          'Clé de licence invalide : cette licence Payhip a été désactivée ou remboursée.',
      };
    }

    if (payload.code === 'INVALID_KEY') {
      return {
        valid: false,
        errorTitle: 'Format de clé invalide',
        error:
          'Clé de licence invalide : vérifiez que vous avez collé uniquement la clé reçue par e-mail (sans texte supplémentaire).',
      };
    }

    if (payload.code === 'SERVER_KEY_MISSING') {
      return {
        valid: false,
        errorTitle: 'Vérification non configurée',
        error:
          'La vérification des licences Payhip n’est pas encore configurée sur ce serveur. Ajoutez votre clé secrète produit côté hébergement puis réessayez.',
      };
    }

    if (payload.code === 'UPSTREAM_ERROR') {
      return {
        valid: false,
        errorTitle: 'Service Payhip indisponible',
        error:
          'Payhip a refusé ou n’a pas répondu à la vérification. Vérifiez la clé secrète du produit configurée sur le serveur ou réessayez dans un instant.',
      };
    }

    if (payload.code === 'FORBIDDEN_ORIGIN') {
      return {
        valid: false,
        errorTitle: 'Requête refusée',
        error:
          'La vérification a été refusée par le contrôle d’origine. Rechargez la page puis réessayez.',
      };
    }

    return {
      valid: false,
      errorTitle: 'Clé de licence non reconnue',
      error:
        'Clé de licence invalide ou introuvable pour ce produit Payhip. Vérifiez la clé reçue par e-mail (et assurez-vous qu’elle correspond bien au produit MarocSEO Audit Pro).',
    };
  } catch {
    return {
      valid: false,
      errorTitle: 'Erreur de connexion',
      error:
        'Impossible de vérifier la clé de licence pour le moment. Vérifiez votre connexion puis réessayez.',
    };
  }
}
