import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRouteDocumentTitle,
  resolveAppRoute,
  ROUTE_PATHS,
} from './routing';

test('resolveAppRoute maps /privacy and /terms accurately with trailing slash and case normalization', () => {
  assert.equal(resolveAppRoute('/'), 'home');
  assert.equal(resolveAppRoute(''), 'home');
  assert.equal(resolveAppRoute('/privacy'), 'privacy');
  assert.equal(resolveAppRoute('/privacy/'), 'privacy');
  assert.equal(resolveAppRoute('/PRIVACY'), 'privacy');
  assert.equal(resolveAppRoute('/terms'), 'terms');
  assert.equal(resolveAppRoute('/terms/'), 'terms');
  assert.equal(resolveAppRoute('/Terms/'), 'terms');
  assert.equal(resolveAppRoute('/unknown-path'), 'home');
});

test('getRouteDocumentTitle returns distinct French titles for each route', () => {
  assert.match(getRouteDocumentTitle('home'), /MarocSEO Audit/);
  assert.match(getRouteDocumentTitle('privacy'), /Politique de confidentialité/);
  assert.match(getRouteDocumentTitle('terms'), /Conditions d'utilisation/);
  assert.equal(ROUTE_PATHS.privacy, '/privacy');
  assert.equal(ROUTE_PATHS.terms, '/terms');
});
