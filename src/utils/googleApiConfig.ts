export const LEGACY_PAGESPEED_STORAGE_KEY = 'marocseo_pagespeed_api_key';

export const STORAGE_KEYS = {
  gscOAuthClientId: 'marocseo_gsc_oauth_client_id',
} as const;

export interface GoogleApiCredentials {
  /** Public Google OAuth 2.0 Web Client ID (...apps.googleusercontent.com). Never a secret key. */
  gscOAuthClientId: string;
}

export interface ServerApiConfigStatus {
  pageSpeedServerConfigured: boolean;
  gscServerClientIdConfigured: boolean;
  gscServerClientId: string;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Automatically wipes any legacy PageSpeed API key that may have been stored
 * in browser localStorage in an earlier version so no secret ever remains client-side.
 */
export function purgeLegacyPageSpeedKey(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(LEGACY_PAGESPEED_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function loadGoogleApiCredentials(
  storage: StorageLike | null = getDefaultStorage(),
): GoogleApiCredentials {
  if (!storage) {
    return { gscOAuthClientId: '' };
  }

  purgeLegacyPageSpeedKey(storage);

  try {
    return {
      gscOAuthClientId: (storage.getItem(STORAGE_KEYS.gscOAuthClientId) ?? '').trim(),
    };
  } catch {
    return { gscOAuthClientId: '' };
  }
}

export function saveGoogleApiCredentials(
  credentials: GoogleApiCredentials,
  storage: StorageLike | null = getDefaultStorage(),
): GoogleApiCredentials {
  const cleaned: GoogleApiCredentials = {
    gscOAuthClientId: credentials.gscOAuthClientId.trim(),
  };

  if (storage) {
    purgeLegacyPageSpeedKey(storage);
    if (cleaned.gscOAuthClientId) {
      storage.setItem(STORAGE_KEYS.gscOAuthClientId, cleaned.gscOAuthClientId);
    } else {
      storage.removeItem(STORAGE_KEYS.gscOAuthClientId);
    }
  }

  return cleaned;
}

export function clearGoogleApiCredentials(
  storage: StorageLike | null = getDefaultStorage(),
): GoogleApiCredentials {
  if (storage) {
    purgeLegacyPageSpeedKey(storage);
    storage.removeItem(STORAGE_KEYS.gscOAuthClientId);
  }
  return { gscOAuthClientId: '' };
}

export function hasGscOAuthClientId(
  credentials: GoogleApiCredentials,
  serverStatus?: ServerApiConfigStatus | null,
): boolean {
  if (serverStatus?.gscServerClientIdConfigured && serverStatus.gscServerClientId.trim()) {
    return true;
  }
  return credentials.gscOAuthClientId.trim().length > 0;
}
