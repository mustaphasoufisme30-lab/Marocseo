import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESET_STORES } from './auditEngine';
import {
  clearGoogleApiCredentials,
  hasGscOAuthClientId,
  hasPageSpeedApiKey,
  loadGoogleApiCredentials,
  saveGoogleApiCredentials,
  STORAGE_KEYS,
  type StorageLike,
} from './googleApiConfig';
import {
  fetchPageSpeedInsights,
  initiateGoogleSearchConsoleAuth,
  parsePageSpeedResponse,
} from './googleApiServices';
import { generateAuditReport } from './auditEngine';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

test('PRESET_STORES contains only 1 Moroccan test site after removing two', () => {
  assert.equal(PRESET_STORES.length, 1);
  assert.equal(PRESET_STORES[0].domain, 'atlasartisanat.ma');
});

test('localStorage helpers save, load, trim, and clear Google API credentials', () => {
  const storage = createMemoryStorage();

  const initial = loadGoogleApiCredentials(storage);
  assert.equal(hasPageSpeedApiKey(initial), false);
  assert.equal(hasGscOAuthClientId(initial), false);

  saveGoogleApiCredentials(
    {
      pageSpeedApiKey: '  AIzaSyMarocTestKey123  ',
      gscOAuthClientId: '  123456.apps.googleusercontent.com  ',
    },
    storage,
  );

  assert.equal(storage.getItem(STORAGE_KEYS.pageSpeedApiKey), 'AIzaSyMarocTestKey123');
  assert.equal(
    storage.getItem(STORAGE_KEYS.gscOAuthClientId),
    '123456.apps.googleusercontent.com',
  );

  const loaded = loadGoogleApiCredentials(storage);
  assert.equal(hasPageSpeedApiKey(loaded), true);
  assert.equal(hasGscOAuthClientId(loaded), true);

  clearGoogleApiCredentials(storage);
  const afterClear = loadGoogleApiCredentials(storage);
  assert.equal(afterClear.pageSpeedApiKey, '');
  assert.equal(afterClear.gscOAuthClientId, '');
});

test('fetchPageSpeedInsights blocks when API key is missing and reads from localStorage when present', async () => {
  const storage = createMemoryStorage();

  const missing = await fetchPageSpeedInsights('https://www.atlasartisanat.ma', {
    storage,
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.missingCredential, 'pagespeed');
  }

  saveGoogleApiCredentials(
    { pageSpeedApiKey: 'AIzaSyLiveKey', gscOAuthClientId: '' },
    storage,
  );

  const requestedUrls: string[] = [];
  const fakeFetch = (async (input: RequestInfo | URL) => {
    requestedUrls.push(String(input));
    return {
      ok: true,
      json: async () => ({
        lighthouseResult: {
          categories: {
            performance: { score: 0.91 },
            accessibility: { score: 0.95 },
            'best-practices': { score: 0.97 },
            seo: { score: 0.93 },
          },
          audits: {
            'largest-contentful-paint': { numericValue: 1900 },
            'interaction-to-next-paint': { numericValue: 120 },
            'cumulative-layout-shift': { numericValue: 0.04 },
            'first-contentful-paint': { numericValue: 1100 },
            'server-response-time': { numericValue: 420 },
          },
        },
      }),
    } as Response;
  }) as typeof fetch;

  const liveRes = await fetchPageSpeedInsights('https://www.atlasartisanat.ma', {
    storage,
    fetchImpl: fakeFetch,
  });

  assert.equal(liveRes.ok, true);
  if (liveRes.ok) {
    assert.equal(liveRes.source, 'live');
    assert.equal(liveRes.pageSpeed.mobile.performanceScore, 91);
    assert.equal(liveRes.pageSpeed.mobile.vitals[0].valueDisplay, '1.9 s');
  }
  assert.equal(requestedUrls.length, 2);
  assert.ok(requestedUrls.every((u) => u.includes('key=AIzaSyLiveKey')));
});

test('parsePageSpeedResponse falls back cleanly when payload is incomplete', () => {
  const base = generateAuditReport('https://www.atlasartisanat.ma').pageSpeed.mobile;
  const parsed = parsePageSpeedResponse({}, base);
  assert.equal(parsed.performanceScore, base.performanceScore);
});

test('initiateGoogleSearchConsoleAuth requires OAuth Client ID from localStorage', () => {
  const storage = createMemoryStorage();
  const missing = initiateGoogleSearchConsoleAuth(storage);
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.missingCredential, 'gsc');
  }

  saveGoogleApiCredentials(
    {
      pageSpeedApiKey: '',
      gscOAuthClientId: '987654321-abc.apps.googleusercontent.com',
    },
    storage,
  );

  const ready = initiateGoogleSearchConsoleAuth(storage);
  assert.equal(ready.ok, true);
  if (ready.ok) {
    assert.equal(ready.clientId, '987654321-abc.apps.googleusercontent.com');
  }
});
