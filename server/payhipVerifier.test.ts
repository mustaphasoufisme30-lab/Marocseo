import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkLicenseVerifyRateLimit,
  isValidLicenseKeyFormat,
  PAYHIP_VERIFY_ENDPOINT,
  resetLicenseVerifyRateLimitForTests,
  verifyPayhipLicenseServerSide,
} from './payhipVerifier';

test('isValidLicenseKeyFormat accepts standard Payhip keys and rejects empty or malformed input', () => {
  assert.equal(isValidLicenseKeyFormat('HIBA-2026'), true);
  assert.equal(isValidLicenseKeyFormat('ABCD-1234-EFGH-5678'), true);
  assert.equal(isValidLicenseKeyFormat(''), false);
  assert.equal(isValidLicenseKeyFormat('ab'), false);
  assert.equal(isValidLicenseKeyFormat('key with spaces'), false);
  assert.equal(isValidLicenseKeyFormat('key\nheader-inject'), false);
});

test('verifyPayhipLicenseServerSide returns 503 when PAYHIP_PRODUCT_SECRET_KEY is missing', async () => {
  const res = await verifyPayhipLicenseServerSide({
    rawKey: 'ABCD-1234-EFGH',
    secretKey: '',
  });
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 503);
    assert.equal(res.code, 'SERVER_KEY_MISSING');
  }
});

test('verifyPayhipLicenseServerSide calls official Payhip v2 endpoint with payhip-api-key header and parses valid license', async () => {
  let capturedUrl = '';
  let capturedApiKey = '';

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedApiKey = headers['payhip-api-key'];
    return {
      ok: true,
      status: 200,
      json: async () => ({
        data: {
          enabled: true,
          product_link: 'https://payhip.com/b/demo',
          license_key: 'PRO-9999-MAROC',
          buyer_email: 'client@boutique.ma',
          uses: 1,
        },
      }),
    } as Response;
  }) as typeof fetch;

  const res = await verifyPayhipLicenseServerSide({
    rawKey: 'PRO-9999-MAROC',
    secretKey: 'prod_sk_test_secret_123',
    fetchImpl: mockFetch,
  });

  assert.equal(
    capturedUrl,
    `${PAYHIP_VERIFY_ENDPOINT}?license_key=PRO-9999-MAROC`,
  );
  assert.equal(capturedApiKey, 'prod_sk_test_secret_123');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.licenseKey, 'PRO-9999-MAROC');
    assert.equal(res.buyerEmail, 'client@boutique.ma');
  }
});

test('verifyPayhipLicenseServerSide handles disabled license, empty Payhip data array, and redacts secret on error', async () => {
  const emptyDataFetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({ data: [] }),
    }) as Response) as typeof fetch;

  const notFound = await verifyPayhipLicenseServerSide({
    rawKey: 'UNKNOWN-KEY',
    secretKey: 'prod_sk_secret_xyz',
    fetchImpl: emptyDataFetch,
  });
  assert.equal(notFound.ok, false);
  if (!notFound.ok) {
    assert.equal(notFound.code, 'KEY_NOT_FOUND');
  }

  const disabledFetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({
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
      json: async () => ({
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
