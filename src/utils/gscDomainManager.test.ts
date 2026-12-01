import assert from 'node:assert/strict';
import test from 'node:test';
import type { GscVerifiedSite } from '../types/audit';
import {
  addCustomGscSiteToList,
  findMatchingVerifiedSite,
  normalizeGscPropertyInput,
  reconcileRefreshedGscSites,
} from './gscDomainManager';

test('normalizeGscPropertyInput handles URL-prefix, sc-domain, bare domains, and invalid inputs', () => {
  const urlRes = normalizeGscPropertyInput('https://www.boutique-nord.com');
  assert.equal(urlRes.valid, true);
  if (urlRes.valid) {
    assert.equal(urlRes.siteUrl, 'https://www.boutique-nord.com/');
  }

  const scDomainRes = normalizeGscPropertyInput('sc-domain:Maison-Atelier.com/');
  assert.equal(scDomainRes.valid, true);
  if (scDomainRes.valid) {
    assert.equal(scDomainRes.siteUrl, 'sc-domain:maison-atelier.com');
    assert.match(scDomainRes.displayLabel, /maison-atelier\.com/i);
  }

  const bareUrlPrefix = normalizeGscPropertyInput('nouveau-shop.com', 'url_prefix');
  assert.equal(bareUrlPrefix.valid, true);
  if (bareUrlPrefix.valid) {
    assert.equal(bareUrlPrefix.siteUrl, 'https://nouveau-shop.com/');
  }

  const bareDomainProp = normalizeGscPropertyInput('www.nouveau-shop.com', 'domain');
  assert.equal(bareDomainProp.valid, true);
  if (bareDomainProp.valid) {
    assert.equal(bareDomainProp.siteUrl, 'sc-domain:nouveau-shop.com');
  }

  const emptyRes = normalizeGscPropertyInput('   ');
  assert.equal(emptyRes.valid, false);
  if (!emptyRes.valid) {
    assert.equal(emptyRes.errorCode, 'empty');
  }

  const invalidRes = normalizeGscPropertyInput('not a domain');
  assert.equal(invalidRes.valid, false);
  if (!invalidRes.valid) {
    assert.equal(invalidRes.errorCode, 'invalid_format');
  }

  const ftpRes = normalizeGscPropertyInput('ftp://example.com');
  assert.equal(ftpRes.valid, false);
});

test('reconcileRefreshedGscSites detects newly added domains and preserves active selection', () => {
  const previousSites: GscVerifiedSite[] = [
    {
      siteUrl: 'https://www.alpha-store.com/',
      permissionLevel: 'siteOwner',
      displayLabel: 'https://www.alpha-store.com',
    },
    {
      siteUrl: 'sc-domain:beta-shop.com',
      permissionLevel: 'siteFullUser',
      displayLabel: 'beta-shop.com (Propriété de domaine)',
    },
  ];

  const fetchedSites: GscVerifiedSite[] = [
    ...previousSites,
    {
      siteUrl: 'https://www.nouveau-domaine.com/',
      permissionLevel: 'siteOwner',
      displayLabel: 'https://www.nouveau-domaine.com',
    },
  ];

  const result = reconcileRefreshedGscSites({
    previousSites,
    fetchedSites,
    currentSelectedSiteUrl: 'sc-domain:beta-shop.com',
    preferredDomain: 'alpha-store.com',
    preserveCurrentSelection: true,
  });

  assert.equal(result.sites.length, 3);
  assert.deepEqual(result.addedSiteUrls, ['https://www.nouveau-domaine.com/']);
  // Preserves user's chosen domain rather than snapping back to report.domain
  assert.equal(result.nextSelectedSiteUrl, 'sc-domain:beta-shop.com');
});

test('reconcileRefreshedGscSites does not flag initial login sites as newly added', () => {
  const fetchedSites: GscVerifiedSite[] = [
    {
      siteUrl: 'https://www.maison-atelier.com/',
      permissionLevel: 'siteOwner',
      displayLabel: 'https://www.maison-atelier.com',
    },
  ];

  const result = reconcileRefreshedGscSites({
    previousSites: [],
    fetchedSites,
    currentSelectedSiteUrl: '',
    preferredDomain: 'maison-atelier.com',
    preserveCurrentSelection: false,
  });

  assert.deepEqual(result.addedSiteUrls, []);
  assert.equal(result.nextSelectedSiteUrl, 'https://www.maison-atelier.com/');
});

test('addCustomGscSiteToList inserts unique property and deduplicates existing ones', () => {
  const initial: GscVerifiedSite[] = [
    {
      siteUrl: 'https://www.alpha-store.com/',
      permissionLevel: 'siteOwner',
      displayLabel: 'https://www.alpha-store.com',
    },
  ];

  const added = addCustomGscSiteToList(initial, 'sc-domain:nouveau-shop.com');
  assert.equal(added.length, 2);
  assert.ok(added.some((s) => s.siteUrl === 'sc-domain:nouveau-shop.com'));

  const deduped = addCustomGscSiteToList(added, 'sc-domain:nouveau-shop.com');
  assert.equal(deduped.length, 2);
});

test('findMatchingVerifiedSite resolves alternate property formats to the real verified Search Console site', () => {
  const verified: GscVerifiedSite[] = [
    {
      siteUrl: 'sc-domain:maison-atelier.com',
      permissionLevel: 'siteOwner',
      displayLabel: 'maison-atelier.com (Propriété de domaine)',
    },
    {
      siteUrl: 'https://www.boutique-nord.com/',
      permissionLevel: 'siteFullUser',
      displayLabel: 'https://www.boutique-nord.com',
    },
  ];

  const match1 = findMatchingVerifiedSite(verified, 'https://maison-atelier.com/');
  assert.equal(match1?.siteUrl, 'sc-domain:maison-atelier.com');

  const match2 = findMatchingVerifiedSite(verified, 'https://boutique-nord.com/');
  assert.equal(match2?.siteUrl, 'https://www.boutique-nord.com/');

  const noMatch = findMatchingVerifiedSite(verified, 'https://autre-inconnu.com/');
  assert.equal(noMatch, null);
});

