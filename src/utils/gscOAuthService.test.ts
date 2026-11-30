import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGscSearchAnalyticsUrl,
  extractDomainFromSiteUrl,
  fetchGscAnalyticsFromServer,
  fetchGscSearchAnalytics28d,
  fetchGscSitesFromServer,
  fetchGscVerifiedSites,
  getLast28DaysRange,
  GscApiError,
  GSC_OAUTH_SCOPE,
  GSC_SITES_ENDPOINT,
  requestGscAccessToken,
  type GisOAuth2Namespace,
} from './gscOAuthService';

test('getLast28DaysRange returns exact 28-day ISO date range', () => {
  const range = getLast28DaysRange(new Date('2026-11-28T10:00:00Z'));
  assert.equal(range.endDate, '2026-11-28');
  assert.equal(range.startDate, '2026-10-31');
});

test('requestGscAccessToken initializes GIS tokenClient with webmasters.readonly scope, consent prompt, verifies scope, and returns access_token', async () => {
  let capturedClientId = '';
  let capturedScope = '';
  let capturedPrompt: string | undefined;
  let requestCalled = false;

  const mockOAuth2: GisOAuth2Namespace = {
    initTokenClient: (config) => {
      capturedClientId = config.client_id;
      capturedScope = config.scope;
      return {
        requestAccessToken: (override) => {
          requestCalled = true;
          capturedPrompt = override?.prompt;
          config.callback({
            access_token: 'ya29.test_access_token_123',
            expires_in: 3599,
            scope: GSC_OAUTH_SCOPE,
          });
        },
      };
    },
  };

  const promise = requestGscAccessToken(
    '123456-test.apps.googleusercontent.com',
    { oauth2: mockOAuth2 },
  );

  // Must trigger requestAccessToken synchronously to preserve browser user gesture
  assert.equal(requestCalled, true);
  assert.equal(capturedPrompt, 'consent');

  const result = await promise;
  assert.equal(capturedClientId, '123456-test.apps.googleusercontent.com');
  assert.equal(
    capturedScope,
    'https://www.googleapis.com/auth/webmasters.readonly',
  );
  assert.equal(result.accessToken, 'ya29.test_access_token_123');
});

test('requestGscAccessToken rejects when webmasters.readonly scope was not granted', async () => {
  const missingScopeOAuth2: GisOAuth2Namespace = {
    initTokenClient: (config) => ({
      requestAccessToken: () => {
        config.callback({
          access_token: 'ya29.without_scope',
          scope: 'openid email',
        });
      },
    }),
  };

  await assert.rejects(
    () =>
      requestGscAccessToken('123456-test.apps.googleusercontent.com', {
        oauth2: missingScopeOAuth2,
      }),
    (err: unknown) => err instanceof GscApiError && err.needsReconnect === true,
  );
});

test('requestGscAccessToken recovers cleanly on timeout, AbortSignal, access_denied, and popup_closed', async () => {
  const hangingOAuth2: GisOAuth2Namespace = {
    initTokenClient: () => ({
      requestAccessToken: () => {
        // Simulates a browser popup that closed without invoking GIS callbacks
      },
    }),
  };

  await assert.rejects(
    () =>
      requestGscAccessToken('123456-test.apps.googleusercontent.com', {
        oauth2: hangingOAuth2,
        timeoutMs: 30,
      }),
    /expiré/i,
  );

  const controller = new AbortController();
  const abortedPromise = requestGscAccessToken(
    '123456-test.apps.googleusercontent.com',
    {
      oauth2: hangingOAuth2,
      timeoutMs: 5000,
      signal: controller.signal,
    },
  );
  controller.abort();
  await assert.rejects(() => abortedPromise, /CANCELLED/);

  const deniedOAuth2: GisOAuth2Namespace = {
    initTokenClient: (config) => ({
      requestAccessToken: () => {
        config.callback({ error: 'access_denied' });
      },
    }),
  };

  await assert.rejects(
    () =>
      requestGscAccessToken('123456-test.apps.googleusercontent.com', {
        oauth2: deniedOAuth2,
      }),
    /Utilisateurs test/i,
  );

  const popupClosedOAuth2: GisOAuth2Namespace = {
    initTokenClient: (config) => ({
      requestAccessToken: () => {
        config.error_callback?.({ type: 'popup_closed' });
      },
    }),
  };

  await assert.rejects(
    () =>
      requestGscAccessToken('123456-test.apps.googleusercontent.com', {
        oauth2: popupClosedOAuth2,
      }),
    /fermée/i,
  );
});

test('fetchGscVerifiedSites calls official webmasters/v3/sites endpoint with Bearer token and filters unverified sites', async () => {
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedMethod = '';

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? 'GET';
    const headers = init?.headers as Record<string, string>;
    capturedAuth = headers.Authorization;

    return {
      ok: true,
      status: 200,
      json: async () => ({
        siteEntry: [
          { siteUrl: 'sc-domain:maison-atelier.com', permissionLevel: 'siteOwner' },
          { siteUrl: 'https://www.techstore-hub.com/', permissionLevel: 'siteFullUser' },
          { siteUrl: 'https://unverified.com/', permissionLevel: 'siteUnverifiedUser' },
        ],
      }),
    } as Response;
  }) as typeof fetch;

  const sites = await fetchGscVerifiedSites('ya29.token_abc', mockFetch);

  assert.equal(capturedUrl, GSC_SITES_ENDPOINT);
  assert.equal(capturedUrl, 'https://www.googleapis.com/webmasters/v3/sites');
  assert.equal(capturedMethod, 'GET');
  assert.equal(capturedAuth, 'Bearer ya29.token_abc');
  assert.equal(sites.length, 2);
  assert.equal(sites[0].siteUrl, 'https://www.techstore-hub.com/');
  assert.equal(extractDomainFromSiteUrl(sites[0].siteUrl), 'techstore-hub.com');
  assert.equal(sites[1].siteUrl, 'sc-domain:maison-atelier.com');
  assert.equal(extractDomainFromSiteUrl(sites[1].siteUrl), 'maison-atelier.com');
});

test('fetchGscVerifiedSites surfaces actionable French message with needsReconnect when Search Console API is disabled (HTTP 403)', async () => {
  const mockFetch = (async () =>
    ({
      ok: false,
      status: 403,
      json: async () => ({
        error: {
          code: 403,
          message:
            'Google Search Console API has not been used in project 123456 before or it is disabled.',
        },
      }),
    }) as Response) as typeof fetch;

  await assert.rejects(
    () => fetchGscVerifiedSites('ya29.token_abc', mockFetch),
    (err: unknown) =>
      err instanceof GscApiError &&
      err.status === 403 &&
      err.needsReconnect === true &&
      /Google Search Console API/i.test(err.message),
  );
});

test('fetchGscSearchAnalytics28d posts ["query","page"] rowLimit 50 to webmasters/v3 and aggregates topQueries & topPages', async () => {
  let capturedUrl = '';
  let capturedAuth = '';
  let capturedBody: Record<string, unknown> = {};

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedAuth = headers.Authorization;
    capturedBody = JSON.parse(String(init?.body ?? '{}'));

    return {
      ok: true,
      status: 200,
      json: async () => ({
        rows: [
          {
            keys: ['tapis laine naturelle', 'https://www.maison-atelier.com/tapis'],
            clicks: 300,
            impressions: 3000,
            ctr: 0.1,
            position: 2.0,
          },
          {
            keys: ['lampe céramique artisanale', 'https://www.maison-atelier.com/lampes'],
            clicks: 100,
            impressions: 2000,
            ctr: 0.05,
            position: 4.5,
          },
        ],
      }),
    } as Response;
  }) as typeof fetch;

  const siteUrl = 'sc-domain:maison-atelier.com';
  const analytics = await fetchGscSearchAnalytics28d('ya29.token_xyz', siteUrl, {
    fetchImpl: mockFetch,
    now: new Date('2026-11-28T12:00:00Z'),
  });

  assert.equal(
    capturedUrl,
    buildGscSearchAnalyticsUrl('sc-domain:maison-atelier.com'),
  );
  assert.equal(
    capturedUrl,
    'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Amaison-atelier.com/searchAnalytics/query',
  );
  assert.equal(capturedAuth, 'Bearer ya29.token_xyz');
  assert.deepEqual(capturedBody, {
    startDate: '2026-10-31',
    endDate: '2026-11-28',
    dimensions: ['query', 'page'],
    rowLimit: 50,
  });

  assert.equal(analytics.totalClicks, 400);
  assert.equal(analytics.totalImpressions, 5000);
  assert.equal(analytics.averageCtr, 8.0);
  assert.equal(analytics.averagePosition, 3.0);
  assert.equal(analytics.topQueries.length, 2);
  assert.equal(analytics.topPages?.length, 2);
  assert.equal(analytics.queryPageRows?.length, 2);
  assert.equal(analytics.topQueries[0].query, 'tapis laine naturelle');
  assert.equal(analytics.topQueries[0].ctr, 10);
});

test('fetchGscSitesFromServer and fetchGscAnalyticsFromServer work with HttpOnly cookie or Bearer token', async () => {
  const sitesFetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        sites: [
          {
            siteUrl: 'https://www.boutique.ma/',
            permissionLevel: 'siteOwner',
            displayLabel: 'https://www.boutique.ma',
          },
        ],
        siteEntry: [
          { siteUrl: 'https://www.boutique.ma/', permissionLevel: 'siteOwner' },
        ],
      }),
    }) as Response) as typeof fetch;

  const sites = await fetchGscSitesFromServer({ fetchImpl: sitesFetch });
  assert.equal(sites.length, 1);
  assert.equal(sites[0].siteUrl, 'https://www.boutique.ma/');

  const analyticsFetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        siteUrl: 'https://www.boutique.ma/',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        totalClicks: 42,
        totalImpressions: 1200,
        averageCtr: 3.5,
        averagePosition: 7.2,
        topQueries: [{ query: 'argan', clicks: 42, impressions: 1200, ctr: 3.5, position: 7.2 }],
        topPages: [{ page: 'https://www.boutique.ma/argan', clicks: 42, impressions: 1200, ctr: 3.5, position: 7.2 }],
        queryPageRows: [{ query: 'argan', page: 'https://www.boutique.ma/argan', clicks: 42, impressions: 1200, ctr: 3.5, position: 7.2 }],
        issues: [],
      }),
    }) as Response) as typeof fetch;

  const analytics = await fetchGscAnalyticsFromServer({
    siteUrl: 'https://www.boutique.ma/',
    fetchImpl: analyticsFetch,
    now: new Date('2026-11-30T12:00:00Z'),
  });
  assert.equal(analytics.totalClicks, 42);
  assert.equal(analytics.topPages?.length, 1);
});
