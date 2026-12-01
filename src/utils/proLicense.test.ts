import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRunAudit,
  LICENSE_STORAGE_KEYS,
  loadProLicenseState,
  PAYHIP_CHECKOUT_URL,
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

test('new user has no free trial and must activate Pro to launch live audits', () => {
  const storage = createMemoryStorage();
  const initial = loadProLicenseState(storage);

  assert.equal(PAYHIP_CHECKOUT_URL, 'https://payhip.com/b/iaFEd');
  assert.equal(initial.isPro, false);
  assert.equal(initial.licenseKey, '');
  assert.equal(canRunAudit(initial), false);
});

test('saveActivatedProLicense persists licence_valide="oui" and licence_key across reload', () => {
  const storage = createMemoryStorage();
  const state = loadProLicenseState(storage);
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

test('local key HIBA-2026 activates Pro locally without calling Payhip API', async () => {
  let fetchCalled = false;
  const unexpectedFetch = (async () => {
    fetchCalled = true;
    throw new Error('Should not call network for local key');
  }) as unknown as typeof fetch;

  const res = await verifyPayhipLicenseKey('  hiba-2026  ', {
    fetchImpl: unexpectedFetch,
  });

  assert.equal(fetchCalled, false);
  assert.equal(res.valid, true);
  assert.equal(res.licenseKey, 'HIBA-2026');
});

test('verifyPayhipLicenseKey sends POST /api/verify-license for Payhip keys and handles valid/invalid/network responses', async () => {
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

  const failRes = await verifyPayhipLicenseKey('UNKNOWN-KEY-999', {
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
