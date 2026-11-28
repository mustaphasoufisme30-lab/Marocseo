import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchPublicHtmlServerSide,
  isPrivateOrReservedIp,
  validatePublicTargetUrl,
} from './htmlFetcher';

test('isPrivateOrReservedIp blocks loopback, RFC1918, cloud metadata, and private IPv6 ranges', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.4'), true);
  assert.equal(isPrivateOrReservedIp('172.16.5.1'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('fe80::1'), true);
  assert.equal(isPrivateOrReservedIp('fc00::1234'), true);

  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);
  assert.equal(isPrivateOrReservedIp('1.1.1.1'), false);
  assert.equal(isPrivateOrReservedIp('2606:2800:220:1:248:1893:25c8:1946'), false);
});

test('validatePublicTargetUrl rejects non-http protocols, localhost, and DNS resolving to private IPs', async () => {
  const fileRes = await validatePublicTargetUrl('file:///etc/passwd');
  assert.equal(fileRes.valid, false);

  const localRes = await validatePublicTargetUrl('http://localhost:3000/secret');
  assert.equal(localRes.valid, false);

  const metaRes = await validatePublicTargetUrl('http://169.254.169.254/latest/meta-data');
  assert.equal(metaRes.valid, false);

  const dnsRebindRes = await validatePublicTargetUrl('https://evil.example.ma', async () => [
    { address: '127.0.0.1', family: 4 },
  ]);
  assert.equal(dnsRebindRes.valid, false);

  const publicRes = await validatePublicTargetUrl('https://www.atlasartisanat.ma', async () => [
    { address: '23.227.38.65', family: 4 },
  ]);
  assert.equal(publicRes.valid, true);
});

test('fetchPublicHtmlServerSide follows safe redirects and blocks redirects to private hosts', async () => {
  const publicLookup = async () => [{ address: '23.227.38.65', family: 4 }];

  let calls = 0;
  const okResult = await fetchPublicHtmlServerSide('https://atlasartisanat.ma', {
    lookupFn: publicLookup,
    fetchImpl: (async (url: RequestInfo | URL) => {
      calls += 1;
      if (String(url) === 'https://atlasartisanat.ma/') {
        return new Response(null, {
          status: 301,
          headers: { location: 'https://www.atlasartisanat.ma/' },
        });
      }
      return new Response('<html><head><title>Atlas Artisanat</title></head></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    }) as typeof fetch,
  });

  assert.equal(okResult.ok, true);
  assert.equal(calls, 2);
  if (okResult.ok) {
    assert.match(okResult.html, /Atlas Artisanat/);
    assert.equal(okResult.finalUrl, 'https://www.atlasartisanat.ma/');
  }

  // Redirect to internal metadata IP must be blocked
  const blockedRedirect = await fetchPublicHtmlServerSide('https://attacker.ma', {
    lookupFn: publicLookup,
    fetchImpl: (async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      })) as typeof fetch,
  });
  assert.equal(blockedRedirect.ok, false);
  if (!blockedRedirect.ok) {
    assert.equal(blockedRedirect.status, 400);
  }
});
