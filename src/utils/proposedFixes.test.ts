import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAuditReport } from './auditEngine';
import {
  buildProposedFixes,
  buildProposedFixesReportText,
} from './proposedFixes';
import type { GscLiveAnalytics } from '../types/audit';

test('buildProposedFixes generates title (<=60), meta (<=155), alt, speed, and zero-click fixes without API calls', () => {
  const report = generateAuditReport('https://www.maison-atelier.com');
  report.seoChecks = [
    {
      id: 'missing-title',
      title: 'Balise <title> manquante ou trop longue',
      category: 'Balises & Catalogue',
      severity: 'critique',
      impact: 'Élevé',
      summary: 'Le titre dépasse 68 caractères.',
      recommendation: 'Raccourcir le titre.',
      affectedPages: 1,
    },
    {
      id: 'missing-meta',
      title: 'Meta description manquante',
      category: 'Balises & Catalogue',
      severity: 'critique',
      impact: 'Élevé',
      summary: 'Aucune balise meta description détectée.',
      recommendation: 'Ajouter une meta description.',
      affectedPages: 1,
    },
    {
      id: 'image-alt-products',
      title: 'Images sans attribut alt',
      category: 'Balises & Catalogue',
      severity: 'ameliorer',
      impact: 'Moyen',
      summary: '12 images sans alt.',
      recommendation: 'Ajouter des attributs alt.',
      affectedPages: 12,
    },
    {
      id: 'https-ok',
      title: 'HTTPS valide',
      category: 'Sécurité',
      severity: 'conforme',
      impact: 'Faible',
      summary: 'Certificat SSL actif.',
      recommendation: 'RAS.',
      affectedPages: 0,
    },
  ];

  const liveGsc: GscLiveAnalytics = {
    siteUrl: 'https://www.maison-atelier.com/',
    startDate: '2026-11-01',
    endDate: '2026-11-28',
    totalClicks: 100,
    totalImpressions: 5000,
    averageCtr: 2.0,
    averagePosition: 9.4,
    topQueries: [],
    topPages: [],
    queryPageRows: [],
    issues: [
      {
        id: 'issue-zero-1',
        type: 'zero_clicks',
        severity: 'critique',
        target: 'tapis laine naturel',
        clicks: 0,
        impressions: 420,
        ctr: 0,
        position: 8.2,
      },
    ],
  };

  const fixes = buildProposedFixes(report, liveGsc, 'fr');

  // Conforme check must not generate a fix
  assert.equal(fixes.some((f) => f.id.includes('https-ok')), false);

  // Title fix <= 60 chars inside <title>...</title>
  const titleFix = fixes.find((f) => f.category === 'title');
  assert.ok(titleFix);
  const titleInner = titleFix.correctionText.replace(/^<title>|<\/title>$/g, '');
  assert.ok(titleInner.length > 0 && titleInner.length <= 60);

  // Meta description fix <= 155 chars inside content="..."
  const metaFix = fixes.find((f) => f.category === 'meta');
  assert.ok(metaFix);
  const matchDesc = metaFix.correctionText.match(/content="([^"]+)"/);
  assert.ok(matchDesc && matchDesc[1].length > 0 && matchDesc[1].length <= 155);

  // Image alt fix
  const altFix = fixes.find((f) => f.category === 'alt');
  assert.ok(altFix);
  assert.ok(altFix.correctionText.includes('alt="'));

  // Slow page fix includes exact required action list
  const speedFix = fixes.find((f) => f.category === 'speed');
  assert.ok(speedFix);
  assert.ok(
    speedFix.correctionText.includes(
      'Compresse les images > 500KB, active le cache, réduit le JS',
    ),
  );

  // Zero-click GSC fix proposes new title + new meta description
  const zeroClickFix = fixes.find((f) => f.category === 'zero_clicks');
  assert.ok(zeroClickFix);
  assert.ok(zeroClickFix.correctionText.includes('Nouveau titre'));
  assert.ok(zeroClickFix.correctionText.includes('Nouvelle meta description'));
});

test('buildProposedFixesReportText includes all problems, corrections, and the 3-step action plan', () => {
  const report = generateAuditReport('https://www.maison-atelier.com');
  const fixes = buildProposedFixes(report, null, 'fr');
  const text = buildProposedFixesReportText(report, fixes, 'fr');

  assert.ok(text.includes('Maison Atelier'));
  assert.ok(text.includes('CORRECTIONS PROPOSÉES'));
  assert.ok(text.includes('Étape 1 : Copie les nouveaux titres'));
  assert.ok(text.includes('Étape 2 : Copie les nouvelles descriptions'));
  assert.ok(text.includes('Étape 3 : Applique les corrections sur ton site toi-même'));
  assert.ok(
    text.includes(
      "L'application ne modifie pas ton site. C'est toi qui appliques les corrections.",
    ),
  );
  for (const fix of fixes) {
    assert.ok(text.includes(fix.problemText));
    assert.ok(text.includes(fix.correctionText));
  }
});
