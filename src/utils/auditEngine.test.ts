import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPdfReportModel,
  classifyVitalStatus,
  filterSeoChecks,
  generateAuditReport,
  getSearchConsoleSnapshot,
  SIMULATED_GSC_PROPERTIES,
  validateAndNormalizeUrl,
} from './auditEngine';

test('validateAndNormalizeUrl normalizes valid domains and rejects empty or invalid URLs', () => {
  const empty = validateAndNormalizeUrl('   ');
  assert.equal(empty.valid, false);
  assert.ok(empty.error && empty.error.length > 10);

  const invalid = validateAndNormalizeUrl('pas-un-domaine');
  assert.equal(invalid.valid, false);

  const badProtocol = validateAndNormalizeUrl('ftp://boutique.com');
  assert.equal(badProtocol.valid, false);

  const bareDomain = validateAndNormalizeUrl('maison-atelier.com');
  assert.equal(bareDomain.valid, true);
  assert.equal(bareDomain.domain, 'maison-atelier.com');
  assert.equal(bareDomain.normalizedUrl, 'https://maison-atelier.com');

  const fullUrl = validateAndNormalizeUrl('https://www.boutique-design.com/collections/');
  assert.equal(fullUrl.valid, true);
  assert.equal(fullUrl.domain, 'boutique-design.com');
  assert.equal(fullUrl.normalizedUrl, 'https://www.boutique-design.com/collections');
});

test('generateAuditReport is deterministic for both preset and custom international domains', () => {
  const preset = generateAuditReport('https://www.maison-atelier.com');
  assert.equal(preset.domain, 'maison-atelier.com');
  assert.equal(preset.seoScore, 76);
  assert.equal(preset.pageSpeed.mobile.vitals.length, 5);
  assert.equal(preset.pageSpeed.desktop.vitals.length, 5);

  const customA = generateAuditReport('https://nordic-living.com');
  const customB = generateAuditReport('nordic-living.com');
  assert.equal(customA.domain, 'nordic-living.com');
  assert.equal(customA.seoScore, customB.seoScore);
  assert.equal(customA.pageSpeed.mobile.performanceScore, customB.pageSpeed.mobile.performanceScore);
  assert.ok(customA.seoScore >= 0 && customA.seoScore <= 100);
  assert.ok(customA.pageSpeed.desktop.performanceScore >= customA.pageSpeed.mobile.performanceScore);
});

test('classifyVitalStatus matches Core Web Vitals thresholds', () => {
  assert.equal(classifyVitalStatus('LCP', 2.2), 'conforme');
  assert.equal(classifyVitalStatus('LCP', 3.4), 'ameliorer');
  assert.equal(classifyVitalStatus('LCP', 4.3), 'critique');

  assert.equal(classifyVitalStatus('CLS', 0.08), 'conforme');
  assert.equal(classifyVitalStatus('CLS', 0.18), 'ameliorer');
  assert.equal(classifyVitalStatus('CLS', 0.32), 'critique');
});

test('filterSeoChecks filters accurately by severity and search query', () => {
  const report = generateAuditReport('https://www.maison-atelier.com');
  const criticalOnly = filterSeoChecks(report.seoChecks, 'critique', '');
  assert.ok(criticalOnly.length >= 1);
  assert.ok(criticalOnly.every((item) => item.severity === 'critique'));

  const hreflangMatches = filterSeoChecks(report.seoChecks, 'tous', 'hreflang');
  assert.equal(hreflangMatches.length, 1);
  assert.equal(hreflangMatches[0].id, 'hreflang-international');
});

test('getSearchConsoleSnapshot scales series length and computes exact CTR', () => {
  const report = generateAuditReport('https://www.maison-atelier.com');
  const snap7 = getSearchConsoleSnapshot(report.searchConsole, '7d');
  const snap28 = getSearchConsoleSnapshot(report.searchConsole, '28d');
  const snap90 = getSearchConsoleSnapshot(report.searchConsole, '90d');

  assert.equal(snap7.dailySeries.length, 7);
  assert.equal(snap28.dailySeries.length, 28);
  assert.equal(snap90.dailySeries.length, 12);

  assert.ok(snap7.totalClicks < snap28.totalClicks);
  assert.ok(snap28.totalClicks < snap90.totalClicks);

  const expectedCtr28 = Number(((snap28.totalClicks / snap28.totalImpressions) * 100).toFixed(2));
  assert.equal(snap28.averageCtr, expectedCtr28);
});

test('buildPdfReportModel produces structured filename and sections', () => {
  const report = generateAuditReport('https://www.botanica-skin.com');
  const modelDisconnected = buildPdfReportModel(report, null);
  assert.equal(modelDisconnected.fileName, 'rapport-seo-botanica-skin.com.pdf');
  assert.match(modelDisconnected.gscStatusLine, /non connecté/i);
  assert.equal(modelDisconnected.overallMetrics.length, 6);
  assert.equal(modelDisconnected.vitalsSummary.length, 5);

  const modelConnected = buildPdfReportModel(report, SIMULATED_GSC_PROPERTIES[2]);
  assert.match(modelConnected.gscStatusLine, /sc-domain:botanica-skin\.com/);
});
