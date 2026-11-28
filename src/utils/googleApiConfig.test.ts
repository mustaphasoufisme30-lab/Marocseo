import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAuditReport, PRESET_STORES } from './auditEngine';
import {
  hasServerGscClientId,
  LEGACY_STORAGE_KEYS,
  purgeLegacyBrowserApiStorage,
  type StorageLike,
} from './googleApiConfig';
import {
  buildPageSpeedProxyUrl,
  fetchPageSpeedInsights,
  fetchPageSpeedStrategy,
  fetchServerApiConfigStatus,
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

test('purgeLegacyBrowserApiStorage wipes both legacy PageSpeed key and OAuth Client ID from localStorage', () => {
  const storage = createMemoryStorage();
  storage.setItem(LEGACY_STORAGE_KEYS.pageSpeedApiKey, 'AIzaSyOldInsecureKey');
  storage.setItem(
    LEGACY_STORAGE_KEYS.gscOAuthClientId,
    '123456.apps.googleusercontent.com',
  );

  purgeLegacyBrowserApiStorage(storage);

  assert.equal(storage.getItem(LEGACY_STORAGE_KEYS.pageSpeedApiKey), null);
  assert.equal(storage.getItem(LEGACY_STORAGE_KEYS.gscOAuthClientId), null);
});

test('fetchPageSpeedInsights calls same-origin /api/pagespeed without sending any client API key', async () => {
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
    fetchImpl: fakeFetch,
  });

  assert.equal(liveRes.ok, true);
  assert.equal(liveRes.source, 'live');
  assert.equal(liveRes.pageSpeed.mobile.performanceScore, 78);
  assert.equal(liveRes.pageSpeed.mobile.vitalsOrigin, 'crux');
  assert.equal(liveRes.pageSpeed.mobile.vitals[0].valueDisplay, '2,2 s');
  assert.equal(liveRes.pageSpeed.mobile.vitals[0].status, 'conforme');
  assert.equal(liveRes.pageSpeed.mobile.vitals[1].valueDisplay, '260 ms');
  assert.equal(liveRes.pageSpeed.mobile.vitals[1].status, 'ameliorer');
  assert.equal(liveRes.pageSpeed.mobile.vitals[2].valueDisplay, '0,31');
  assert.equal(liveRes.pageSpeed.mobile.vitals[2].status, 'critique');

  assert.equal(requestedUrls.length, 1);
  assert.ok(requestedUrls[0].startsWith('/api/pagespeed?'));
  assert.ok(requestedUrls[0].includes('strategy=mobile'));
  assert.equal(requestedUrls[0].includes('key='), false);
  assert.equal(requestedUrls[0].includes('AIza'), false);
});

test('fetchPageSpeedStrategy supports desktop strategy and handles 503 server key missing cleanly', async () => {
  const url = buildPageSpeedProxyUrl('https://boutique.ma', 'desktop');
  assert.ok(url.startsWith('/api/pagespeed?'));
  assert.ok(url.includes('strategy=desktop'));
  assert.equal(url.includes('key='), false);

  const missingKeyRes = await fetchPageSpeedStrategy('https://boutique.ma', 'desktop', {
    fetchImpl: (async () =>
      ({
        ok: false,
        status: 503,
        json: async () => ({
          code: 'SERVER_KEY_NOT_CONFIGURED',
          error: 'Clé API PageSpeed Insights non configurée sur le serveur.',
        }),
      }) as Response) as typeof fetch,
  });

  assert.equal(missingKeyRes.source, 'error');
  assert.equal(missingKeyRes.serverKeyMissing, true);
  assert.ok(missingKeyRes.profile.apiError?.includes('serveur'));
});

test('fetchServerApiConfigStatus parses server status safely', async () => {
  const status = await fetchServerApiConfigStatus((async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        pageSpeedServerConfigured: true,
        gscServerClientIdConfigured: true,
        gscServerClientId: '12345.apps.googleusercontent.com',
      }),
    }) as Response) as typeof fetch);

  assert.equal(status.pageSpeedServerConfigured, true);
  assert.equal(hasServerGscClientId(status), true);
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

test('initiateGoogleSearchConsoleAuth reads OAuth Client ID exclusively from server config status', () => {
  const missing = initiateGoogleSearchConsoleAuth({
    pageSpeedServerConfigured: true,
    gscServerClientIdConfigured: false,
    gscServerClientId: '',
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.equal(missing.missingCredential, 'gsc');
    assert.ok(missing.error.includes('GOOGLE_OAUTH_CLIENT_ID'));
  }

  const fromServer = initiateGoogleSearchConsoleAuth({
    pageSpeedServerConfigured: true,
    gscServerClientIdConfigured: true,
    gscServerClientId: 'server-client.apps.googleusercontent.com',
  });
  assert.equal(fromServer.ok, true);
  if (fromServer.ok) {
    assert.equal(fromServer.clientId, 'server-client.apps.googleusercontent.com');
  }
});
