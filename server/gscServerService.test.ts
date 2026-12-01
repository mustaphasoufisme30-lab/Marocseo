import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildGoogleOAuthAuthorizationUrl,
  buildWebmastersAnalyticsEndpoint,
  decryptGscSession,
  encryptGscSession,
  exchangeOAuthCodeForTokens,
  fetchGscAnalyticsServerSide,
  fetchGscSitesServerSide,
  generateOAuthState,
  getGscServerConfig,
  GSC_OAUTH_SCOPE,
  GSC_WEBMASTERS_SITES_ENDPOINT,
  verifyOAuthState,
} from './gscServerService.ts';

test('getGscServerConfig supports both GOOGLE_CLIENT_ID and GOOGLE_OAUTH_CLIENT_ID', () => {
  const cfgA = getGscServerConfig({
    GOOGLE_CLIENT_ID: '111.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'secret_abc',
    GOOGLE_REDIRECT_URI: 'https://marocseo.vercel.app/api/gsc/callback',
  });
  assert.equal(cfgA.clientId, '111.apps.googleusercontent.com');
  assert.equal(cfgA.oauthCodeFlowConfigured, true);

  const cfgB = getGscServerConfig({
    GOOGLE_OAUTH_CLIENT_ID: '222.apps.googleusercontent.com',
  });
  assert.equal(cfgB.clientId, '222.apps.googleusercontent.com');
  assert.equal(cfgB.oauthCodeFlowConfigured, false);
});

test('encryptGscSession / decryptGscSession round-trips tokens and rejects tampering', () => {
  const env = { GOOGLE_CLIENT_SECRET: 'unit-test-secret-key' };
  const session = {
    accessToken: 'ya29.access_123',
    refreshToken: '1//0g_refresh_456',
    expiresAt: 1_900_000_000_000,
    scope: GSC_OAUTH_SCOPE,
  };

  const sealed = encryptGscSession(session, env);
  assert.ok(!sealed.includes('ya29.access_123'));
  assert.ok(!sealed.includes('1//0g_refresh_456'));

  const decrypted = decryptGscSession(sealed, env);
  assert.deepEqual(decrypted, session);

  // Tampered cookie must fail authentication tag verification
  assert.equal(decryptGscSession(`${sealed}x`, env), null);
  assert.equal(decryptGscSession(sealed, { GOOGLE_CLIENT_SECRET: 'other-secret' }), null);
});

test('buildGoogleOAuthAuthorizationUrl includes offline access, consent prompt, and webmasters.readonly scope', () => {
  const state = generateOAuthState();
  assert.equal(verifyOAuthState(state, state), true);
  assert.equal(verifyOAuthState(state, 'tampered'), false);

  const url = new URL(
    buildGoogleOAuthAuthorizationUrl({
      clientId: 'client-id.apps.googleusercontent.com',
      redirectUri: 'https://marocseo.vercel.app/api/gsc/callback',
      state,
    }),
  );
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/webmasters.readonly');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('prompt'), 'consent');
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('state'), state);
});

test('exchangeOAuthCodeForTokens exchanges code and rejects missing webmasters.readonly scope', async () => {
  const okFetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'ya29.fresh',
        refresh_token: '1//0g_ref',
        expires_in: 3600,
        scope: GSC_OAUTH_SCOPE,
      }),
    }) as Response) as typeof fetch;

  const okRes = await exchangeOAuthCodeForTokens({
    code: 'auth-code-123',
    clientId: 'cid',
    clientSecret: 'csec',
    redirectUri: 'https://example.com/api/gsc/callback',
    fetchImpl: okFetch,
    nowMs: 1000,
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.session.accessToken, 'ya29.fresh');
    assert.equal(okRes.session.refreshToken, '1//0g_ref');
    assert.equal(okRes.session.expiresAt, 3_601_000);
  }

  const missingScopeFetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'ya29.noscope',
        expires_in: 3600,
        scope: 'openid email',
      }),
    }) as Response) as typeof fetch;

  const badRes = await exchangeOAuthCodeForTokens({
    code: 'auth-code-456',
    clientId: 'cid',
    clientSecret: 'csec',
    redirectUri: 'https://example.com/api/gsc/callback',
    fetchImpl: missingScopeFetch,
  });
  assert.equal(badRes.ok, false);
});

test('fetchGscSitesServerSide automatically refreshes expired access_token via refresh_token and calls webmasters/v3/sites', async () => {
  const calledUrls: string[] = [];
  let capturedAuth = '';

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calledUrls.push(url);
    if (url.includes('oauth2.googleapis.com/token')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: 'ya29.refreshed_token',
          expires_in: 3600,
          scope: GSC_OAUTH_SCOPE,
        }),
      } as Response;
    }

    capturedAuth = (init?.headers as Record<string, string>).Authorization;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        siteEntry: [
          { siteUrl: 'sc-domain:boutique.ma', permissionLevel: 'siteOwner' },
          { siteUrl: 'https://shop.example.com/', permissionLevel: 'siteFullUser' },
          { siteUrl: 'https://unverified.example.com/', permissionLevel: 'siteUnverifiedUser' },
        ],
      }),
    } as Response;
  }) as typeof fetch;

  const result = await fetchGscSitesServerSide({
    session: {
      accessToken: 'ya29.expired_token',
      refreshToken: '1//0g_valid_refresh',
      expiresAt: 1000, // already expired
      scope: GSC_OAUTH_SCOPE,
    },
    bearerToken: null,
    config: {
      clientId: 'cid',
      clientSecret: 'csec',
      redirectUri: '',
      oauthCodeFlowConfigured: true,
    },
    fetchImpl: mockFetch,
    nowMs: 500_000,
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(calledUrls[0], 'https://oauth2.googleapis.com/token');
    assert.equal(calledUrls[1], GSC_WEBMASTERS_SITES_ENDPOINT);
    assert.equal(capturedAuth, 'Bearer ya29.refreshed_token');
    assert.equal(result.refreshedSession?.accessToken, 'ya29.refreshed_token');
    assert.equal(result.sites.length, 2);
  }
});

test('fetchGscAnalyticsServerSide encodes sc-domain:, queries ["query","page"] rowLimit 50, and aggregates topQueries + topPages + issues', async () => {
  const capturedUrls: string[] = [];
  const capturedBodies: Array<Record<string, unknown>> = [];

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrls.push(String(input));
    capturedBodies.push(JSON.parse(String(init?.body ?? '{}')));

    if (capturedBodies.length === 1) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          rows: [
            {
              keys: ['tapis berbere', 'https://boutique.ma/collections/tapis'],
              clicks: 120,
              impressions: 1000,
              ctr: 0.12,
              position: 2.3,
            },
            {
              keys: ['huile argan bio', 'https://boutique.ma/produits/argan'],
              clicks: 10,
              impressions: 800,
              ctr: 0.0125,
              position: 6.4,
            },
            {
              keys: ['caftan moderne', 'https://boutique.ma/collections/tapis'],
              clicks: 0,
              impressions: 90,
              ctr: 0,
              position: 14.2,
            },
          ],
        }),
      } as Response;
    }

    return {
      ok: true,
      status: 200,
      json: async () => ({
        rows: [{ clicks: 250, impressions: 4000, ctr: 0.0625, position: 5.1 }],
      }),
    } as Response;
  }) as typeof fetch;

  const siteUrl = 'sc-domain:boutique.ma';
  const res = await fetchGscAnalyticsServerSide({
    siteUrl,
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    session: null,
    bearerToken: 'ya29.live_token',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(
    capturedUrls[0],
    'https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Aboutique.ma/searchAnalytics/query',
  );
  assert.equal(capturedUrls[0], buildWebmastersAnalyticsEndpoint(siteUrl));
  assert.deepEqual(capturedBodies[0], {
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    dimensions: ['query', 'page'],
    rowLimit: 50,
  });

  if (res.ok) {
    assert.equal(res.analytics.totalClicks, 250);
    assert.equal(res.analytics.totalImpressions, 4000);
    assert.equal(res.analytics.averageCtr, 6.25);
    assert.equal(res.analytics.averagePosition, 5.1);
    assert.equal(res.analytics.queryPageRows.length, 3);
    assert.equal(res.analytics.topQueries.length, 3);
    assert.equal(res.analytics.topPages.length, 2);
    // Low CTR & zero clicks real issues should be flagged
    assert.ok(res.analytics.issues.some((i) => i.type === 'low_ctr'));
    assert.ok(res.analytics.issues.some((i) => i.type === 'zero_clicks'));
  }
});

test('fetchGscSitesServerSide surfaces 403 MISSING_SCOPE with clearCookie=true and needsReconnect=true', async () => {
  const mockFetch = (async () =>
    ({
      ok: false,
      status: 403,
      json: async () => ({
        error: { code: 403, message: 'Request had insufficient authentication scopes.' },
      }),
    }) as Response) as typeof fetch;

  const res = await fetchGscSitesServerSide({
    session: null,
    bearerToken: 'ya29.bad_scope',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 403);
    assert.equal(res.code, 'MISSING_SCOPE');
    assert.equal(res.clearCookie, true);
    assert.equal(res.needsReconnect, true);
    assert.match(res.error, /403/);
  }
});

test('buildGoogleOAuthAuthorizationUrl uses select_account consent when selectAccount=true', () => {
  const url = new URL(
    buildGoogleOAuthAuthorizationUrl({
      clientId: 'client-id.apps.googleusercontent.com',
      redirectUri: 'https://example.com/api/gsc/callback',
      state: 'state_1234567890abcdef',
      selectAccount: true,
    }),
  );
  assert.equal(url.searchParams.get('prompt'), 'select_account consent');
});

test('fetchGscSitesServerSide falls back to searchconsole.googleapis.com when legacy host returns 403', async () => {
  const calledUrls: string[] = [];
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    calledUrls.push(url);
    if (url.startsWith('https://www.googleapis.com/')) {
      return {
        ok: false,
        status: 403,
        json: async () => ({
          error: { code: 403, message: 'Legacy endpoint forbidden.' },
        }),
      } as Response;
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        siteEntry: [
          { siteUrl: 'sc-domain:boutique.com', permissionLevel: 'siteOwner' },
        ],
      }),
    } as Response;
  }) as typeof fetch;

  const res = await fetchGscSitesServerSide({
    session: null,
    bearerToken: 'ya29.valid_token',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(calledUrls[0], 'https://www.googleapis.com/webmasters/v3/sites');
  assert.equal(calledUrls[1], 'https://searchconsole.googleapis.com/webmasters/v3/sites');
  if (res.ok) {
    assert.equal(res.sites.length, 1);
    assert.equal(res.sites[0].siteUrl, 'sc-domain:boutique.com');
  }
});

test('fetchGscAnalyticsServerSide auto-resolves 403 format mismatch (https:// -> sc-domain:) to verified property', async () => {
  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === GSC_WEBMASTERS_SITES_ENDPOINT) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          siteEntry: [
            { siteUrl: 'sc-domain:maison-atelier.com', permissionLevel: 'siteOwner' },
          ],
        }),
      } as Response;
    }
    if (url.includes(encodeURIComponent('https://maison-atelier.com/'))) {
      return {
        ok: false,
        status: 403,
        json: async () => ({
          error: {
            code: 403,
            message: "User does not have sufficient permission for site 'https://maison-atelier.com/'.",
          },
        }),
      } as Response;
    }
    const body = JSON.parse(String(init?.body ?? '{}')) as { dimensions?: string[] };
    if (Array.isArray(body.dimensions)) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          rows: [
            {
              keys: ['tapis laine', 'https://maison-atelier.com/tapis'],
              clicks: 50,
              impressions: 800,
              ctr: 0.0625,
              position: 4.2,
            },
          ],
        }),
      } as Response;
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        rows: [{ clicks: 50, impressions: 800, ctr: 0.0625, position: 4.2 }],
      }),
    } as Response;
  }) as typeof fetch;

  const res = await fetchGscAnalyticsServerSide({
    siteUrl: 'https://maison-atelier.com/',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    session: null,
    bearerToken: 'ya29.valid_token',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.analytics.siteUrl, 'sc-domain:maison-atelier.com');
    assert.equal(res.analytics.totalClicks, 50);
  }
});

test('fetchGscAnalyticsServerSide returns SITE_NOT_VERIFIED instead of false scope error when user does not own domain', async () => {
  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    if (url === GSC_WEBMASTERS_SITES_ENDPOINT) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          siteEntry: [
            { siteUrl: 'sc-domain:autre-site.com', permissionLevel: 'siteOwner' },
          ],
        }),
      } as Response;
    }
    return {
      ok: false,
      status: 403,
      json: async () => ({
        error: {
          code: 403,
          message: "User does not have sufficient permission for site 'https://inconnu.com/'.",
        },
      }),
    } as Response;
  }) as typeof fetch;

  const res = await fetchGscAnalyticsServerSide({
    siteUrl: 'https://inconnu.com/',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    session: null,
    bearerToken: 'ya29.valid_token',
    fetchImpl: mockFetch,
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'SITE_NOT_VERIFIED');
    assert.doesNotMatch(res.error, /scope manquant/i);
    assert.match(res.error, /autre-site\.com/);
  }
});

