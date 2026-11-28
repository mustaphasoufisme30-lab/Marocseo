import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPageSpeedRateLimit,
  getServerConfigStatus,
  isAllowedSameOriginRequest,
  proxyPageSpeedRequest,
  redactApiKeys,
  resetPageSpeedRateLimitStore,
} from './pageSpeedProxy';

const PUBLIC_LOOKUP = async () => [{ address: '93.184.216.34', family: 4 }];

test('getServerConfigStatus reports booleans only and never returns PAGESPEED_API_KEY', () => {
  const status = getServerConfigStatus({
    PAGESPEED_API_KEY: 'AIzaSyTopSecretServerKey123456',
    GOOGLE_OAUTH_CLIENT_ID: '12345-web.apps.googleusercontent.com',
  });

  assert.equal(status.pageSpeedServerConfigured, true);
  assert.equal(status.gscServerClientIdConfigured, true);
  assert.equal(status.gscServerClientId, '12345-web.apps.googleusercontent.com');
  assert.equal(JSON.stringify(status).includes('AIzaSyTopSecretServerKey123456'), false);

  const emptyStatus = getServerConfigStatus({});
  assert.equal(emptyStatus.pageSpeedServerConfigured, false);
  assert.equal(emptyStatus.gscServerClientIdConfigured, false);
});

test('proxyPageSpeedRequest returns 503 when PAGESPEED_API_KEY is missing on server', async () => {
  const res = await proxyPageSpeedRequest({
    rawUrl: 'https://www.atlasartisanat.ma',
    strategy: 'mobile',
    env: {},
    lookupFn: PUBLIC_LOOKUP,
  });

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.equal(res.code, 'SERVER_KEY_NOT_CONFIGURED');
  }
});

test('proxyPageSpeedRequest blocks private/metadata URLs and invalid strategies', async () => {
  const badStrategy = await proxyPageSpeedRequest({
    rawUrl: 'https://www.atlasartisanat.ma',
    strategy: 'tablet',
    env: { PAGESPEED_API_KEY: 'AIzaSyServerKeyTest1234567890' },
    lookupFn: PUBLIC_LOOKUP,
  });
  assert.equal(badStrategy.ok, false);
  if (!badStrategy.ok) {
    assert.equal(badStrategy.status, 400);
    assert.equal(badStrategy.code, 'INVALID_STRATEGY');
  }

  const ssrfAttempt = await proxyPageSpeedRequest({
    rawUrl: 'http://169.254.169.254/latest/meta-data',
    strategy: 'mobile',
    env: { PAGESPEED_API_KEY: 'AIzaSyServerKeyTest1234567890' },
  });
  assert.equal(ssrfAttempt.ok, false);
  if (!ssrfAttempt.ok) {
    assert.equal(ssrfAttempt.status, 400);
    assert.equal(ssrfAttempt.code, 'INVALID_URL');
  }
});

test('proxyPageSpeedRequest forwards request with server key and redacts key on upstream error', async () => {
  const secretKey = 'AIzaSyRealSecretKey9988776655';
  const calledUrls: string[] = [];

  const okRes = await proxyPageSpeedRequest({
    rawUrl: 'https://www.atlasartisanat.ma',
    strategy: 'mobile',
    env: { PAGESPEED_API_KEY: secretKey },
    lookupFn: PUBLIC_LOOKUP,
    fetchImpl: (async (input: RequestInfo | URL) => {
      calledUrls.push(String(input));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          lighthouseResult: { categories: { performance: { score: 0.84 } } },
        }),
      } as Response;
    }) as typeof fetch,
  });

  assert.equal(okRes.ok, true);
  assert.equal(calledUrls.length, 1);
  assert.ok(calledUrls[0].includes(`key=${secretKey}`));
  assert.equal(JSON.stringify(okRes).includes(secretKey), false);

  const errRes = await proxyPageSpeedRequest({
    rawUrl: 'https://www.atlasartisanat.ma',
    strategy: 'mobile',
    env: { PAGESPEED_API_KEY: secretKey },
    lookupFn: PUBLIC_LOOKUP,
    fetchImpl: (async () =>
      ({
        ok: false,
        status: 400,
        json: async () => ({
          error: {
            code: 400,
            message: `Invalid key ${secretKey} in https://api.test?key=${secretKey}`,
          },
        }),
      }) as Response) as typeof fetch,
  });

  assert.equal(errRes.ok, false);
  if (!errRes.ok) {
    assert.equal(errRes.error.includes(secretKey), false);
    assert.ok(errRes.error.includes('[CLÉ MASQUÉE]'));
  }

  assert.equal(
    redactApiKeys('Leaked AIzaSyAnotherKey1234567890 here').includes('AIzaSy'),
    false,
  );
});

test('isAllowedSameOriginRequest blocks cross-site requests and allows same-origin', () => {
  assert.equal(
    isAllowedSameOriginRequest({
      'sec-fetch-site': 'cross-site',
      origin: 'https://evil.example',
      host: 'marocseo.vercel.app',
    }),
    false,
  );
  assert.equal(
    isAllowedSameOriginRequest({
      origin: 'https://evil.example',
      host: 'marocseo.vercel.app',
    }),
    false,
  );
  assert.equal(
    isAllowedSameOriginRequest({
      'sec-fetch-site': 'same-origin',
      origin: 'https://marocseo.vercel.app',
      'x-forwarded-host': 'marocseo.vercel.app',
    }),
    true,
  );
});

test('checkPageSpeedRateLimit enforces per-client window limit', () => {
  resetPageSpeedRateLimitStore();
  const baseTime = 1_700_000_000_000;

  assert.equal(
    checkPageSpeedRateLimit('203.0.113.10', { nowMs: baseTime, maxRequests: 2, windowMs: 60000 }).allowed,
    true,
  );
  assert.equal(
    checkPageSpeedRateLimit('203.0.113.10', { nowMs: baseTime + 1000, maxRequests: 2, windowMs: 60000 }).allowed,
    true,
  );
  const blocked = checkPageSpeedRateLimit('203.0.113.10', {
    nowMs: baseTime + 2000,
    maxRequests: 2,
    windowMs: 60000,
  });
  assert.equal(blocked.allowed, false);

  // After window expires, requests are allowed again
  assert.equal(
    checkPageSpeedRateLimit('203.0.113.10', {
      nowMs: baseTime + 61000,
      maxRequests: 2,
      windowMs: 60000,
    }).allowed,
    true,
  );
});
