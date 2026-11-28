import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAuditReport, PRESET_STORES } from './auditEngine';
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
  buildPageSpeedApiUrl,
  fetchPageSpeedInsights,
  fetchPageSpeedStrategy,
  initiateGoogleSearchConsoleAuth,
  parsePageSpeedResponse,
} from './googleApiServices';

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

test('fetchPageSpeedInsights defaults to strategy=mobile, reads localStorage key, and parses CrUX + Lighthouse CWV', async () => {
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
      status: 200,
      json: async () => ({
        loadingExperience: {
          metrics: {
            LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2200, category: 'FAST' },
            INTERACTION_TO_NEXT_PAINT: { percentile: 260, category: 'AVERAGE' },
            CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 31, category: 'SLOW' },
          },
        },
        lighthouseResult: {
          categories: {
            performance: { score: 0.78 },
            accessibility: { score: 0.95 },
            'best-practices': { score: 0.97 },
            seo: { score: 0.93 },
          },
          audits: {
            'largest-contentful-paint': { numericValue: 2400 },
            'cumulative-layout-shift': { numericValue: 0.08 },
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
    assert.equal(liveRes.pageSpeed.mobile.performanceScore, 78);
    assert.equal(liveRes.pageSpeed.mobile.vitalsOrigin, 'crux');
    // LCP = 2.2 s (Bon/conforme), INP = 260 ms (À améliorer/ameliorer), CLS = 0.31 (Lent/critique)
    assert.equal(liveRes.pageSpeed.mobile.vitals[0].valueDisplay, '2,2 s');
    assert.equal(liveRes.pageSpeed.mobile.vitals[0].status, 'conforme');
    assert.equal(liveRes.pageSpeed.mobile.vitals[1].valueDisplay, '260 ms');
    assert.equal(liveRes.pageSpeed.mobile.vitals[1].status, 'ameliorer');
    assert.equal(liveRes.pageSpeed.mobile.vitals[2].valueDisplay, '0,31');
    assert.equal(liveRes.pageSpeed.mobile.vitals[2].status, 'critique');
  }

  // Must call ONLY strategy=mobile by default
  assert.equal(requestedUrls.length, 1);
  assert.ok(requestedUrls[0].includes('strategy=mobile'));
  assert.ok(requestedUrls[0].includes('key=AIzaSyLiveKey'));
});

test('fetchPageSpeedStrategy supports on-demand desktop strategy and surfaces API errors clearly', async () => {
  const storage = createMemoryStorage();
  saveGoogleApiCredentials(
    { pageSpeedApiKey: 'AIzaSyBadKey', gscOAuthClientId: '' },
    storage,
  );

  const url = buildPageSpeedApiUrl('https://boutique.ma', 'AIzaSyBadKey', 'desktop');
  assert.ok(url.includes('strategy=desktop'));

  const errorRes = await fetchPageSpeedStrategy('https://boutique.ma', 'desktop', {
    storage,
    fetchImpl: (async () =>
      ({
        ok: false,
        status: 400,
        json: async () => ({ error: { code: 400, message: 'API key not valid.' } }),
      }) as Response) as typeof fetch,
  });

  assert.equal(errorRes.ok, true);
  if (errorRes.ok) {
    assert.equal(errorRes.source, 'error');
    assert.equal(errorRes.profile.apiError, 'API key not valid.');
  }
});

test('parsePageSpeedResponse falls back to originLoadingExperience when page-level CrUX is absent', () => {
  const base = generateAuditReport('https://www.atlasartisanat.ma').pageSpeed.mobile;
  const parsedEmpty = parsePageSpeedResponse({}, base);
  assert.equal(parsedEmpty.performanceScore, base.performanceScore);

  const parsedOrigin = parsePageSpeedResponse(
    {
      loadingExperience: {},
      originLoadingExperience: {
        metrics: {
          LARGEST_CONTENTFUL_PAINT_MS: { percentile: 3100, category: 'AVERAGE' },
          INTERACTION_TO_NEXT_PAINT: { percentile: 175, category: 'FAST' },
          CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 9, category: 'FAST' },
        },
      },
      lighthouseResult: {
        categories: { performance: { score: 0.69 } },
      },
    },
    base,
  );
  assert.equal(parsedOrigin.vitalsOrigin, 'crux');
  assert.equal(parsedOrigin.performanceScore, 69);
  assert.equal(parsedOrigin.vitals[0].valueDisplay, '3,1 s');
  assert.equal(parsedOrigin.vitals[0].status, 'ameliorer');
  assert.equal(parsedOrigin.vitals[1].valueDisplay, '175 ms');
  assert.equal(parsedOrigin.vitals[1].status, 'conforme');
  assert.equal(parsedOrigin.vitals[2].valueDisplay, '0,09');
  assert.equal(parsedOrigin.vitals[2].status, 'conforme');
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
