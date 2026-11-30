import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearDomainSeoHistory,
  computeSeoHistorySummary,
  getDomainSeoHistory,
  MAX_HISTORY_ENTRIES_PER_DOMAIN,
  normalizeHistoryDomain,
  recordDomainSeoScore,
  SEO_HISTORY_STORAGE_KEY,
  type StorageLike,
} from './seoHistory';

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

test('normalizeHistoryDomain canonicalizes URLs with protocol, www, path, and case', () => {
  assert.equal(
    normalizeHistoryDomain('https://www.AtlasArtisanat.ma/collections/tapis'),
    'atlasartisanat.ma',
  );
  assert.equal(normalizeHistoryDomain('http://marocstore.ma:443/'), 'marocstore.ma');
  assert.equal(normalizeHistoryDomain('WWW.BOUTIQUE.MA'), 'boutique.ma');
  assert.equal(normalizeHistoryDomain(''), '');
});

test('recordDomainSeoScore persists chronological history per domain in localStorage and computes delta', () => {
  const storage = createMemoryStorage();

  const after1 = recordDomainSeoScore(
    {
      domainOrUrl: 'https://www.atlasartisanat.ma',
      score: 64,
      timestampIso: '2026-11-27T10:00:00.000Z',
      crawlStatus: 'live',
    },
    storage,
  );
  assert.equal(after1.length, 1);
  assert.equal(after1[0].score, 64);

  // Second audit using bare domain without www shares the same timeline
  const after2 = recordDomainSeoScore(
    {
      domainOrUrl: 'atlasartisanat.ma',
      score: 78,
      timestampIso: '2026-11-28T14:30:00.000Z',
      crawlStatus: 'live',
    },
    storage,
  );
  assert.equal(after2.length, 2);
  assert.equal(after2[1].score, 78);

  // Another domain stays isolated
  recordDomainSeoScore(
    {
      domainOrUrl: 'https://autre-boutique.ma',
      score: 52,
      timestampIso: '2026-11-28T15:00:00.000Z',
    },
    storage,
  );

  const reloaded = getDomainSeoHistory('https://atlasartisanat.ma/produits', storage);
  assert.equal(reloaded.length, 2);
  assert.equal(reloaded[0].score, 64);
  assert.equal(reloaded[1].score, 78);

  const summary = computeSeoHistorySummary(reloaded);
  assert.equal(summary.count, 2);
  assert.equal(summary.firstScore, 64);
  assert.equal(summary.latestScore, 78);
  assert.equal(summary.delta, 14);
  assert.equal(summary.bestScore, 78);
  assert.equal(summary.averageScore, 71);

  clearDomainSeoHistory('atlasartisanat.ma', storage);
  assert.equal(getDomainSeoHistory('atlasartisanat.ma', storage).length, 0);
  assert.equal(getDomainSeoHistory('autre-boutique.ma', storage).length, 1);
});

test('recordDomainSeoScore caps history length and recovers gracefully from corrupted localStorage', () => {
  const storage = createMemoryStorage();
  storage.setItem(SEO_HISTORY_STORAGE_KEY, '{broken-json');
  assert.deepEqual(getDomainSeoHistory('atlasartisanat.ma', storage), []);

  for (let i = 0; i < MAX_HISTORY_ENTRIES_PER_DOMAIN + 5; i += 1) {
    const day = String((i % 28) + 1).padStart(2, '0');
    const hour = String(i % 24).padStart(2, '0');
    recordDomainSeoScore(
      {
        domainOrUrl: 'https://cap-test.ma',
        score: 50 + (i % 50),
        timestampIso: `2026-11-${day}T${hour}:00:00.000Z`,
      },
      storage,
    );
  }

  const entries = getDomainSeoHistory('cap-test.ma', storage);
  assert.equal(entries.length, MAX_HISTORY_ENTRIES_PER_DOMAIN);
});
