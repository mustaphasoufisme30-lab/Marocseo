import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPayhipAttemptPlan,
  checkLicenseVerifyRateLimit,
  isValidLicenseKeyFormat,
  normalizeLicenseKey,
  PAYHIP_VERIFY_V1_ENDPOINT,
  PAYHIP_VERIFY_V2_ENDPOINT,
  resetLicenseVerifyRateLimitForTests,
  resolvePayhipSecretKeys,
  verifyPayhipLicenseServerSide,
} from './payhipVerifier';

test('normalizeLicenseKey cleans mobile copy-paste artifacts and isValidLicenseKeyFormat validates cleanly', () => {
  assert.equal(normalizeLicenseKey('  \u200B9VN2P\u2011HXQX5\u2013TZPND\u00A0-\u00A0HES4J.\uFEFF '), '9VN2P-HXQX5-TZPND-HES4J');
  assert.equal(normalizeLicenseKey('License key: "AB12C-DE34F-GH56J-KL78M"'), 'AB12C-DE34F-GH56J-KL78M');
  assert.equal(normalizeLicenseKey('Clé de licence : « 9VN2P - HXQX5 - TZPND - HES4J »'), '9VN2P-HXQX5-TZPND-HES4J');
  assert.equal(isValidLicenseKeyFormat('HIBA-2026'), true);
  assert.equal(isValidLicenseKeyFormat('9VN2P\u2011HXQX5\u200B-TZPND-HES4J'), true);
  assert.equal(isValidLicenseKeyFormat(''), false);
  assert.equal(isValidLicenseKeyFormat('ab'), false);
  assert.equal(isValidLicenseKeyFormat('key with spaces'), false);
  assert.equal(isValidLicenseKeyFormat('key\nheader-inject'), false);
});

test('resolvePayhipSecretKeys strips surrounding quotes and collects comma-separated product secrets plus PAYHIP_API_KEY', () => {
  const keys = resolvePayhipSecretKeys({
    PAYHIP_PRODUCT_SECRET_KEY: '"prod_sk_first", prod_sk_second',
    PAYHIP_API_KEY: "'payhip_sk_account'",
  });
  assert.deepEqual(keys, ['prod_sk_first', 'prod_sk_second', 'payhip_sk_account']);
});

test('buildPayhipAttemptPlan chooses v2 product-secret-key for prod_sk_ and v1 payhip-api-key for payhip_sk_', () => {
  const v2Plan = buildPayhipAttemptPlan('prod_sk_abc123');
  assert.equal(v2Plan.length, 1);
  assert.equal(v2Plan[0].endpoint, PAYHIP_VERIFY_V2_ENDPOINT);
  assert.equal(v2Plan[0].headerName, 'product-secret-key');

  const v1Plan = buildPayhipAttemptPlan('payhip_sk_live_xyz');
  assert.equal(v1Plan[0].endpoint, PAYHIP_VERIFY_V1_ENDPOINT);
  assert.equal(v1Plan[0].headerName, 'payhip-api-key');

  const genericPlan = buildPayhipAttemptPlan('custom_key_format');
  assert.equal(genericPlan[0].headerName, 'product-secret-key');
  assert.equal(genericPlan[1].headerName, 'payhip-api-key');
});

test('verifyPayhipLicenseServerSide returns 503 when PAYHIP_PRODUCT_SECRET_KEY is missing', async () => {
  const res = await verifyPayhipLicenseServerSide({
    rawKey: '9VN2P-HXQX5-TZPND-HES4J',
    secretKey: '',
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.equal(res.code, 'SERVER_KEY_MISSING');
  }
});

test('verifyPayhipLicenseServerSide sends official product-secret-key header to Payhip v2 and parses valid license', async () => {
  let capturedUrl = '';
  let capturedProductSecret = '';

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedProductSecret = headers['product-secret-key'];
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: {
            enabled: true,
            product_link: 'iaFEd',
            license_key: '9VN2P-HXQX5-TZPND-HES4J',
            buyer_email: 'client@boutique.ma',
            uses: 1,
          },
        }),
    } as Response;
  }) as typeof fetch;

  const res = await verifyPayhipLicenseServerSide({
    rawKey: '  9VN2P\u2011HXQX5\u200B - TZPND - HES4J ',
    secretKey: '"prod_sk_test_secret_123"',
    fetchImpl: mockFetch,
  });

  assert.equal(
    capturedUrl,
    `${PAYHIP_VERIFY_V2_ENDPOINT}?license_key=9VN2P-HXQX5-TZPND-HES4J`,
  );
  assert.equal(capturedProductSecret, 'prod_sk_test_secret_123');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.licenseKey, '9VN2P-HXQX5-TZPND-HES4J');
    assert.equal(res.buyerEmail, 'client@boutique.ma');
  }
});

test('verifyPayhipLicenseServerSide falls back across multiple product secrets or account PAYHIP_API_KEY when first returns empty', async () => {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, headers });

    if (headers['product-secret-key'] === 'prod_sk_product_one') {
      return { ok: true, status: 200, text: async () => '' } as Response;
    }

    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: {
            enabled: true,
            license_key: 'SECOND-PROD-KEY-2026',
            buyer_email: 'client2@boutique.ma',
          },
        }),
    } as Response;
  }) as typeof fetch;

  const res = await verifyPayhipLicenseServerSide({
    rawKey: 'SECOND-PROD-KEY-2026',
    secretKeys: ['prod_sk_product_one', 'payhip_sk_account_master'],
    fetchImpl: mockFetch,
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['product-secret-key'], 'prod_sk_product_one');
  assert.equal(calls[1].headers['payhip-api-key'], 'payhip_sk_account_master');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.licenseKey, 'SECOND-PROD-KEY-2026');
  }
});

test('verifyPayhipLicenseServerSide falls back to v1 payhip-api-key when v2 returns 401 for non-prefixed account key', async () => {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, headers });

    if (url.includes('/api/v2/')) {
      return { ok: false, status: 401, text: async () => '' } as Response;
    }

    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: {
            enabled: true,
            license_key: '9VN2P-HXQX5-TZPND-HES4J',
          },
        }),
    } as Response;
  }) as typeof fetch;

  const res = await verifyPayhipLicenseServerSide({
    rawKey: '9VN2P-HXQX5-TZPND-HES4J',
    secretKey: 'legacy_account_key_123',
    fetchImpl: mockFetch,
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['product-secret-key'], 'legacy_account_key_123');
  assert.equal(calls[1].headers['payhip-api-key'], 'legacy_account_key_123');
  assert.equal(res.ok, true);
});

test('verifyPayhipLicenseServerSide retries uppercase once when lowercase custom key is not found', async () => {
  const seenUrls: string[] = [];

  const mockFetch = (async (input: string | URL | Request) => {
    const url = String(input);
    seenUrls.push(url);
    if (url.includes('license_key=SECOND-KEY-UPPER')) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            data: { enabled: true, license_key: 'SECOND-KEY-UPPER' },
          }),
      } as Response;
    }
    return { ok: true, status: 200, text: async () => '' } as Response;
  }) as typeof fetch;

  const res = await verifyPayhipLicenseServerSide({
    rawKey: 'second-key-upper',
    secretKey: 'prod_sk_test',
    fetchImpl: mockFetch,
  });

  assert.equal(seenUrls.length, 2);
  assert.equal(res.ok, true);
});

test('verifyPayhipLicenseServerSide handles blank Payhip body, disabled license, and redacts secret on error', async () => {
  const blankBodyFetch = (async () =>
    ({
      ok: true,
      status: 200,
      text: async () => '',
    }) as Response) as typeof fetch;

  const notFound = await verifyPayhipLicenseServerSide({
    rawKey: 'UNKNOWN-KEY',
    secretKey: 'prod_sk_secret_xyz',
    fetchImpl: blankBodyFetch,
  });
  assert.equal(notFound.ok, false);
  if (!notFound.ok) {
    assert.equal(notFound.code, 'KEY_NOT_FOUND');
  }

  const disabledFetch = (async () =>
    ({
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          data: { enabled: false, license_key: 'REVOKED-KEY' },
        }),
    }) as Response) as typeof fetch;

  const disabled = await verifyPayhipLicenseServerSide({
    rawKey: 'REVOKED-KEY',
    secretKey: 'prod_sk_secret_xyz',
    fetchImpl: disabledFetch,
  });
  assert.equal(disabled.ok, false);
  if (!disabled.ok) {
    assert.equal(disabled.code, 'KEY_DISABLED');
  }

  const leakyErrorFetch = (async () =>
    ({
      ok: false,
      status: 500,
      text: async () =>
        JSON.stringify({
          error: 'Auth failed for prod_sk_secret_xyz',
        }),
    }) as Response) as typeof fetch;

  const failed = await verifyPayhipLicenseServerSide({
    rawKey: 'ANY-KEY-123',
    secretKey: 'prod_sk_secret_xyz',
    fetchImpl: leakyErrorFetch,
  });
  assert.equal(failed.ok, false);
  if (!failed.ok) {
    assert.equal(failed.error.includes('prod_sk_secret_xyz'), false);
  }
});

test('checkLicenseVerifyRateLimit caps brute-force attempts per client window', () => {
  resetLicenseVerifyRateLimitForTests();
  const base = 1_700_000_000_000;
  for (let i = 0; i < 15; i += 1) {
    const res = checkLicenseVerifyRateLimit('203.0.113.10', base + i * 100);
    assert.equal(res.allowed, true);
  }
  const blocked = checkLicenseVerifyRateLimit('203.0.113.10', base + 2000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
  resetLicenseVerifyRateLimitForTests();
});
