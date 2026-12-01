import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDocumentLanguage,
  getDirectionForLanguage,
  LANGUAGE_STORAGE_KEY,
  loadStoredLanguage,
  saveStoredLanguage,
  type StorageLike,
  translateOpportunity,
  translatePillarLabel,
  translateSeoCheck,
  translateVital,
  translations,
} from './translations';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('language storage defaults to fr and persists ar/fr safely', () => {
  const storage = createMemoryStorage();
  assert.equal(loadStoredLanguage(storage), 'fr');

  saveStoredLanguage('ar', storage);
  assert.equal(storage.getItem(LANGUAGE_STORAGE_KEY), 'ar');
  assert.equal(loadStoredLanguage(storage), 'ar');

  storage.setItem(LANGUAGE_STORAGE_KEY, 'invalid-locale');
  assert.equal(loadStoredLanguage(storage), 'fr');
});

test('applyDocumentLanguage updates dir and lang attributes for RTL/LTR', () => {
  const fakeDoc = { documentElement: { dir: 'ltr', lang: 'fr' } };

  applyDocumentLanguage('ar', fakeDoc);
  assert.equal(fakeDoc.documentElement.dir, 'rtl');
  assert.equal(fakeDoc.documentElement.lang, 'ar');
  assert.equal(getDirectionForLanguage('ar'), 'rtl');

  applyDocumentLanguage('fr', fakeDoc);
  assert.equal(fakeDoc.documentElement.dir, 'ltr');
  assert.equal(fakeDoc.documentElement.lang, 'fr');
  assert.equal(getDirectionForLanguage('fr'), 'ltr');
});

test('translations dictionary contains complete fr and ar sections without Maroc branding', () => {
  assert.ok(translations.fr.hero.submitButton.length > 0);
  assert.ok(translations.ar.hero.submitButton.length > 0);
  assert.ok(translations.fr.hero.proLockedHint.length > 0);
  assert.ok(translations.ar.hero.proLockedHint.length > 0);
  assert.ok(translations.fr.hero.proUnlockCta.length > 0);
  assert.ok(translations.ar.hero.proUnlockCta.length > 0);
  assert.ok(translations.fr.paywall.verifyButton.length > 0);
  assert.ok(translations.ar.paywall.verifyButton.length > 0);
  assert.equal(translations.fr.paywall.benefits.length, 3);
  assert.equal(translations.ar.paywall.benefits.length, 3);
  assert.equal(translations.fr.hero.progressSteps.length, 3);
  assert.equal(translations.ar.hero.progressSteps.length, 3);

  const collectStrings = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(collectStrings);
    if (value && typeof value === 'object') {
      return Object.values(value).flatMap(collectStrings);
    }
    return [];
  };

  const allUiStrings = [
    ...collectStrings(translations.fr),
    ...collectStrings(translations.ar),
  ].join('\n');

  assert.equal(/maroc|المغرب/i.test(allUiStrings), false);
});

test('dynamic translators map SEO checks, pillars, vitals, and opportunities to Arabic while keeping technical tokens', () => {
  const check = translateSeoCheck(
    {
      id: 'schema-product-iso',
      title: 'Données structurées Product',
      category: 'Données structurées',
      severity: 'critique',
      impact: 'Élevé',
      summary: 'Summary FR',
      recommendation: 'Rec FR',
      affectedPages: 10,
    },
    'ar',
  );
  assert.ok(check.title.includes('Schema.org/Product'));
  assert.ok(check.title.includes('MAD'));
  assert.equal(check.category, 'البيانات المهيكلة');

  const pillarAr = translatePillarLabel(
    { id: 'securite-https', label: 'Sécurité SSL (HTTPS)', score: 100, passed: 1, total: 1 },
    'ar',
  );
  assert.ok(pillarAr.includes('SSL'));
  assert.ok(pillarAr.includes('HTTPS'));

  const vitalAr = translateVital(
    {
      id: 'LCP',
      name: 'Largest Contentful Paint',
      valueDisplay: '2.1 s',
      numericValue: 2.1,
      thresholdLabel: 'Objectif ≤ 2,5 s',
      status: 'conforme',
      description: 'FR desc',
    },
    'ar',
  );
  assert.ok(vitalAr.thresholdLabel.includes('2.5'));

  const oppAr = translateOpportunity(
    {
      id: 'webp-hero',
      title: 'Convertir en WebP',
      detail: 'FR detail',
      priority: 'Haute',
      savingsMs: 800,
      savingsDisplay: '-0.8 s',
    },
    'ar',
  );
  assert.ok(oppAr.title.includes('WebP'));
});
