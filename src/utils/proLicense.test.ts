import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRunAudit,
  formatFreeTrialLabel,
  FREE_AUDIT_LIMIT,
  LOCAL_TEST_LICENSE_KEY,
  loadProLicenseState,
  PAYHIP_CHECKOUT_URL,
  recordFreeAuditUsage,
  saveActivatedProLicense,
  type StorageLike,
  verifyPayhipLicenseKey,
} from './proLicense';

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

test('new user starts with 1/1 free audit and hits paywall after 1 audit', () => {
  const storage = createMemoryStorage();
  const initial = loadProLicenseState(storage);

  assert.equal(FREE_AUDIT_LIMIT, 1);
  assert.equal(initial.isPro, false);
  assert.equal(initial.auditsUsed, 0);
  assert.equal(initial.auditsRemaining, 1);
  assert.equal(initial.isLimitReached, false);
  assert.equal(canRunAudit(initial), true);
  assert.equal(
    formatFreeTrialLabel(initial.auditsRemaining),
    'Essai gratuit : 1/1 audit restant',
  );

  const after1 = recordFreeAuditUsage(initial, storage);
  assert.equal(after1.auditsUsed, 1);
  assert.equal(after1.auditsRemaining, 0);
  assert.equal(after1.isLimitReached, true);
  assert.equal(canRunAudit(after1), false);
  assert.equal(
    formatFreeTrialLabel(after1.auditsRemaining),
    'Essai gratuit : 0/1 audit restant',
  );

  // Persisted across reload
  const reloaded = loadProLicenseState(storage);
  assert.equal(reloaded.auditsUsed, 1);
  assert.equal(reloaded.isLimitReached, true);
  assert.equal(canRunAudit(reloaded), false);
});

test('local test key HIBA-2026 activates Pro status and unlocks unlimited audits across reload', async () => {
  const storage = createMemoryStorage();
  assert.equal(LOCAL_TEST_LICENSE_KEY, 'HIBA-2026');
  assert.equal(PAYHIP_CHECKOUT_URL, 'https://payhip.com/b/iaFEd');

  const verify = await verifyPayhipLicenseKey('hiba-2026');
  assert.equal(verify.valid, true);
  assert.equal(verify.mode, 'local-test');
  assert.equal(verify.licenseKey, 'HIBA-2026');

  let state = loadProLicenseState(storage);
  state = recordFreeAuditUsage(state, storage);
  assert.equal(canRunAudit(state), false);

  const proState = saveActivatedProLicense(verify.licenseKey!, state, storage);
  assert.equal(proState.isPro, true);
  assert.equal(canRunAudit(proState), true);

  const reloaded = loadProLicenseState(storage);
  assert.equal(reloaded.isPro, true);
  assert.equal(reloaded.licenseKey, 'HIBA-2026');
  assert.equal(canRunAudit(reloaded), true);
});

test('verifyPayhipLicenseKey calls /api/verify-license for real Payhip keys and surfaces invalid errors', async () => {
  let capturedUrl = '';
  const mockOkFetch = (async (input: string | URL | Request) => {
    capturedUrl = String(input);
    return {
      ok: true,
      status: 200,
      json: async () => ({
        valid: true,
        licenseKey: 'REAL-PAYHIP-KEY-2026',
        buyerEmail: 'owner@store.ma',
      }),
    } as Response;
  }) as typeof fetch;

  const okRes = await verifyPayhipLicenseKey(
    'License key: \u200B REAL\u2011PAYHIP - KEY - 2026. ',
    {
      fetchImpl: mockOkFetch,
    },
  );
  assert.equal(capturedUrl, '/api/verify-license?license_key=REAL-PAYHIP-KEY-2026');
  assert.equal(okRes.valid, true);
  assert.equal(okRes.mode, 'payhip');

  const mockFailFetch = (async () =>
    ({
      ok: false,
      status: 404,
      json: async () => ({
        code: 'KEY_NOT_FOUND',
        error: 'Clé de licence introuvable.',
      }),
    }) as Response) as typeof fetch;

  const failRes = await verifyPayhipLicenseKey('WRONG-KEY', {
    fetchImpl: mockFailFetch,
  });
  assert.equal(failRes.valid, false);
  assert.equal(failRes.errorTitle, 'Clé de licence non reconnue');
  assert.match(failRes.error ?? '', /Clé de licence invalide/i);
  assert.equal((failRes.error ?? '').includes('HIBA-2026'), false);

  const mockMissingServerKeyFetch = (async () =>
    ({
      ok: false,
      status: 503,
      json: async () => ({
        code: 'SERVER_KEY_MISSING',
        error: 'PAYHIP_PRODUCT_SECRET_KEY missing',
      }),
    }) as Response) as typeof fetch;

  const missingKeyRes = await verifyPayhipLicenseKey('BAD-KEY-999', {
    fetchImpl: mockMissingServerKeyFetch,
  });
  assert.equal(missingKeyRes.valid, false);
  assert.equal(missingKeyRes.errorTitle, 'Vérification non configurée');
  assert.match(missingKeyRes.error ?? '', /non|pas encore configurée/i);
  assert.equal((missingKeyRes.error ?? '').includes('HIBA-2026'), false);
  assert.equal((missingKeyRes.error ?? '').includes('PAYHIP_PRODUCT_SECRET_KEY'), false);

  const mockUpstreamFetch = (async () =>
    ({
      ok: false,
      status: 502,
      json: async () => ({
        code: 'UPSTREAM_ERROR',
        error: 'HTTP 401',
      }),
    }) as Response) as typeof fetch;

  const upstreamRes = await verifyPayhipLicenseKey('REAL-KEY-2', {
    fetchImpl: mockUpstreamFetch,
  });
  assert.equal(upstreamRes.valid, false);
  assert.equal(upstreamRes.errorTitle, 'Service Payhip indisponible');
  assert.equal((upstreamRes.error ?? '').includes('HIBA-2026'), false);
});
