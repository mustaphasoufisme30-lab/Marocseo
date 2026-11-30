export const LEGACY_STORAGE_KEYS = {
  pageSpeedApiKey: 'marocseo_pagespeed_api_key',
  gscOAuthClientId: 'marocseo_gsc_oauth_client_id',
} as const;

export interface ServerApiConfigStatus {
  pageSpeedServerConfigured: boolean;
  gscServerClientIdConfigured: boolean;
  gscServerClientId: string;
  gscOAuthCodeFlowConfigured?: boolean;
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
 * Automatically wipes any legacy PageSpeed API key or OAuth Client ID
 * previously stored in browser localStorage so all API configuration lives
 * exclusively on the server.
 */
export function purgeLegacyBrowserApiStorage(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(LEGACY_STORAGE_KEYS.pageSpeedApiKey);
    storage.removeItem(LEGACY_STORAGE_KEYS.gscOAuthClientId);
  } catch {
    // Ignore storage access errors
  }
}

export function hasServerGscClientId(
  serverStatus?: ServerApiConfigStatus | null,
): boolean {
  return Boolean(
    serverStatus?.gscServerClientIdConfigured &&
      serverStatus.gscServerClientId.trim().length > 0,
  );
}
