import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRunAudit,
  formatFreeTrialLabel,
  FREE_AUDIT_LIMIT,
  LICENSE_STORAGE_KEYS,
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
  assert.equal(PAYHIP_CHECKOUT_URL, 'https://payhip.com/b/iaFEd');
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

  const reloaded = loadProLicenseState(storage);
  assert.equal(reloaded.auditsUsed, 1);
  assert.equal(reloaded.isLimitReached, true);
  assert.equal(canRunAudit(reloaded), false);
});

test('saveActivatedProLicense persists licence_valide="oui" and licence_key across reload', () => {
  const storage = createMemoryStorage();
  let state = loadProLicenseState(storage);
  state = recordFreeAuditUsage(state, storage);
  assert.equal(canRunAudit(state), false);

  const proState = saveActivatedProLicense('9vn2p-hxqx5-tzpnd-hes4j', state, storage);
  assert.equal(proState.isPro, true);
  assert.equal(proState.licenseKey, '9VN2P-HXQX5-TZPND-HES4J');
  assert.equal(storage.getItem(LICENSE_STORAGE_KEYS.licenceValide), 'oui');
  assert.equal(storage.getItem(LICENSE_STORAGE_KEYS.licenceKey), '9VN2P-HXQX5-TZPND-HES4J');
  assert.equal(canRunAudit(proState), true);

  const reloaded = loadProLicenseState(storage);
  assert.equal(reloaded.isPro, true);
  assert.equal(reloaded.licenseKey, '9VN2P-HXQX5-TZPND-HES4J');
  assert.equal(canRunAudit(reloaded), true);
});

test('verifyPayhipLicenseKey sends POST /api/verify-license with no hardcoded bypass and handles valid/invalid/network responses', async () => {
  let capturedUrl = '';
  let capturedMethod = '';
  let capturedBody = '';

  const mockOkFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capturedUrl = String(input);
    capturedMethod = init?.method ?? '';
    capturedBody = String(init?.body ?? '');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        valid: true,
        licenseKey: '9VN2P-HXQX5-TZPND-HES4J',
        data: { license_key: '9VN2P-HXQX5-TZPND-HES4J', enabled: true },
      }),
    } as Response;
  }) as typeof fetch;

  const okRes = await verifyPayhipLicenseKey('  9vn2p-hxqx5-tzpnd-hes4j  ', {
    fetchImpl: mockOkFetch,
  });
  assert.equal(capturedUrl, '/api/verify-license');
  assert.equal(capturedMethod, 'POST');
  assert.deepEqual(JSON.parse(capturedBody), {
    license_key: '9VN2P-HXQX5-TZPND-HES4J',
  });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.licenseKey, '9VN2P-HXQX5-TZPND-HES4J');

  const mockFailFetch = (async () =>
    ({
      ok: false,
      status: 404,
      json: async () => ({
        valid: false,
        code: 'KEY_NOT_FOUND',
        message: 'Clé invalide',
      }),
    }) as Response) as typeof fetch;

  // Even previously-used test key must go through Payhip API (no hardcoded bypass)
  const failRes = await verifyPayhipLicenseKey('HIBA-2026', {
    fetchImpl: mockFailFetch,
  });
  assert.equal(failRes.valid, false);
  assert.equal(failRes.error, 'Clé invalide, vérifie ta clé ou contacte le support');

  const mockNetworkErrFetch = (async () => {
    throw new Error('Network down');
  }) as unknown as typeof fetch;

  const netRes = await verifyPayhipLicenseKey('ANY-KEY', {
    fetchImpl: mockNetworkErrFetch,
  });
  assert.equal(netRes.valid, false);
  assert.equal(netRes.error, 'Erreur de vérification');
});
