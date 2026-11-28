export const STORAGE_KEYS = {
  pageSpeedApiKey: 'marocseo_pagespeed_api_key',
  gscOAuthClientId: 'marocseo_gsc_oauth_client_id',
} as const;

export interface GoogleApiCredentials {
  pageSpeedApiKey: string;
  gscOAuthClientId: string;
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

export function loadGoogleApiCredentials(
  storage: StorageLike | null = getDefaultStorage(),
): GoogleApiCredentials {
  if (!storage) {
    return { pageSpeedApiKey: '', gscOAuthClientId: '' };
  }

  try {
    return {
      pageSpeedApiKey: (storage.getItem(STORAGE_KEYS.pageSpeedApiKey) ?? '').trim(),
      gscOAuthClientId: (storage.getItem(STORAGE_KEYS.gscOAuthClientId) ?? '').trim(),
    };
  } catch {
    return { pageSpeedApiKey: '', gscOAuthClientId: '' };
  }
}

export function saveGoogleApiCredentials(
  credentials: GoogleApiCredentials,
  storage: StorageLike | null = getDefaultStorage(),
): GoogleApiCredentials {
  const cleaned: GoogleApiCredentials = {
    pageSpeedApiKey: credentials.pageSpeedApiKey.trim(),
    gscOAuthClientId: credentials.gscOAuthClientId.trim(),
  };

  if (storage) {
    if (cleaned.pageSpeedApiKey) {
      storage.setItem(STORAGE_KEYS.pageSpeedApiKey, cleaned.pageSpeedApiKey);
    } else {
      storage.removeItem(STORAGE_KEYS.pageSpeedApiKey);
    }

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
    storage.removeItem(STORAGE_KEYS.pageSpeedApiKey);
    storage.removeItem(STORAGE_KEYS.gscOAuthClientId);
  }
  return { pageSpeedApiKey: '', gscOAuthClientId: '' };
}

export function hasPageSpeedApiKey(credentials: GoogleApiCredentials): boolean {
  return credentials.pageSpeedApiKey.trim().length > 0;
}

export function hasGscOAuthClientId(credentials: GoogleApiCredentials): boolean {
  return credentials.gscOAuthClientId.trim().length > 0;
}
