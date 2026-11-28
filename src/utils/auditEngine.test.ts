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

  const badProtocol = validateAndNormalizeUrl('ftp://boutique.ma');
  assert.equal(badProtocol.valid, false);

  const bareDomain = validateAndNormalizeUrl('atlasartisanat.ma');
  assert.equal(bareDomain.valid, true);
  assert.equal(bareDomain.domain, 'atlasartisanat.ma');
  assert.equal(bareDomain.normalizedUrl, 'https://atlasartisanat.ma');

  const fullUrl = validateAndNormalizeUrl('https://www.boutique-rabat.ma/collections/');
  assert.equal(fullUrl.valid, true);
  assert.equal(fullUrl.domain, 'boutique-rabat.ma');
  assert.equal(fullUrl.normalizedUrl, 'https://www.boutique-rabat.ma/collections');
});

test('generateAuditReport is deterministic for both preset and custom Moroccan domains', () => {
  const preset = generateAuditReport('https://www.atlasartisanat.ma');
  assert.equal(preset.domain, 'atlasartisanat.ma');
  assert.equal(preset.seoScore, 76);
  assert.equal(preset.pageSpeed.mobile.vitals.length, 5);
  assert.equal(preset.pageSpeed.desktop.vitals.length, 5);

  const customA = generateAuditReport('https://maison-tanger.ma');
  const customB = generateAuditReport('maison-tanger.ma');
  assert.equal(customA.domain, 'maison-tanger.ma');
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
  const report = generateAuditReport('https://www.atlasartisanat.ma');
  const criticalOnly = filterSeoChecks(report.seoChecks, 'critique', '');
  assert.ok(criticalOnly.length >= 1);
  assert.ok(criticalOnly.every((item) => item.severity === 'critique'));

  const hreflangMatches = filterSeoChecks(report.seoChecks, 'tous', 'hreflang');
  assert.equal(hreflangMatches.length, 1);
  assert.equal(hreflangMatches[0].id, 'hreflang-fr-ar');
});

test('getSearchConsoleSnapshot scales series length and computes exact CTR', () => {
  const report = generateAuditReport('https://www.atlasartisanat.ma');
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
  const report = generateAuditReport('https://www.koutoubiabeauty.ma');
  const modelDisconnected = buildPdfReportModel(report, null);
  assert.equal(modelDisconnected.fileName, 'rapport-marocseo-koutoubiabeauty.ma.pdf');
  assert.match(modelDisconnected.gscStatusLine, /non connecté/i);
  assert.equal(modelDisconnected.overallMetrics.length, 6);
  assert.equal(modelDisconnected.vitalsSummary.length, 5);

  const modelConnected = buildPdfReportModel(report, SIMULATED_GSC_PROPERTIES[2]);
  assert.match(modelConnected.gscStatusLine, /sc-domain:koutoubiabeauty\.ma/);
});
