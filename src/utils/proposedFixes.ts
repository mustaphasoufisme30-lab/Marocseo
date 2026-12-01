import type { Language } from '../i18n/translations';
import { translateSeoCheck } from '../i18n/translations';
import type { AuditReport, GscLiveAnalytics, SeoCheckItem } from '../types/audit';

export type ProposedFixCategory =
  | 'title'
  | 'meta'
  | 'alt'
  | 'speed'
  | 'zero_clicks'
  | 'schema'
  | 'hreflang'
  | 'canonical'
  | 'https'
  | 'general';

export interface ProposedFixItem {
  id: string;
  category: ProposedFixCategory;
  sourceLabel: string;
  severity: 'critique' | 'ameliorer';
  problemText: string;
  correctionText: string;
  lengthBadge?: string;
}

const MAX_TITLE_LENGTH = 60;
const MAX_META_LENGTH = 155;

function clampText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const base = lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${base.replace(/[,;:\-–—\s]+$/, '')}…`;
}

function buildOptimizedTitle(storeName: string, keyword: string | undefined, lang: Language): string {
  const brand = storeName.trim() || 'Votre Boutique';
  if (lang === 'ar') {
    const candidate = keyword
      ? `${keyword} | ${brand} — تسوق الآن بأفضل سعر`
      : `${brand} | متجر إلكتروني رسمي وتوصيل سريع`;
    return clampText(candidate, MAX_TITLE_LENGTH);
  }
  const candidate = keyword
    ? `${keyword} | ${brand} — Boutique Officielle`
    : `${brand} | Boutique Officielle & Livraison Rapide`;
  return clampText(candidate, MAX_TITLE_LENGTH);
}

function buildOptimizedMetaDescription(
  storeName: string,
  keyword: string | undefined,
  lang: Language,
): string {
  const brand = storeName.trim() || 'Votre Boutique';
  if (lang === 'ar') {
    const candidate = keyword
      ? `اكتشف أفضل عروض ${keyword} لدى ${brand}. جودة عالية، دفع آمن وتوصيل سريع لجميع الطلبات. اطلب الآن!`
      : `تسوّق من ${brand}: منتجات مختارة بجودة عالية، أسعار تنافسية، دفع آمن وتوصيل سريع. اكتشف التشكيلة الجديدة الآن!`;
    return clampText(candidate, MAX_META_LENGTH);
  }
  const candidate = keyword
    ? `Découvrez ${keyword} sur ${brand} : qualité vérifiée, stock disponible, paiement sécurisé et livraison rapide. Commandez dès aujourd'hui !`
    : `Découvrez la boutique ${brand} : sélection qualité, paiement sécurisé, retours simples et livraison rapide. Profitez de nos offres dès maintenant !`;
  return clampText(candidate, MAX_META_LENGTH);
}

function buildDescriptiveAltText(storeName: string, lang: Language): string {
  const brand = storeName.trim() || 'Votre Boutique';
  if (lang === 'ar') {
    return `alt="منتج ${brand} - صورة عالية الجودة تعرض التفاصيل واللون والمادة"`;
  }
  return `alt="Produit phare ${brand} - vue détaillée haute qualité, matière et finition"`;
}

function buildZeroClicksCorrection(
  storeName: string,
  target: string,
  lang: Language,
): string {
  const cleanTarget = target
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/[-_/]+/g, ' ')
    .trim();
  const keyword = cleanTarget.length >= 2 ? cleanTarget : storeName;
  const title = buildOptimizedTitle(storeName, keyword, lang);
  const desc = buildOptimizedMetaDescription(storeName, keyword, lang);

  if (lang === 'ar') {
    return `العنوان الجديد (${title.length}/60 حرف):\n${title}\n\nالوصف التعريفي الجديد (${desc.length}/155 حرف):\n${desc}`;
  }
  return `Nouveau titre (${title.length}/60 car.) :\n${title}\n\nNouvelle meta description (${desc.length}/155 car.) :\n${desc}`;
}

function buildFixForSeoCheck(
  check: SeoCheckItem,
  report: AuditReport,
  lang: Language,
): ProposedFixItem {
  const localized = translateSeoCheck(check, lang);
  const haystack = `${check.id} ${check.title} ${check.summary}`.toLowerCase();
  const problemText = localized.summary
    ? `${localized.title} — ${localized.summary}`
    : localized.title;
  const severity = check.severity === 'critique' ? 'critique' : 'ameliorer';

  // 1. Missing or too long/short <title>
  if (
    haystack.includes('balise <title>') ||
    haystack.includes('meta-title') ||
    haystack.includes('title-tag') ||
    /\btitre\b/.test(haystack) ||
    /\btitle\b/.test(haystack)
  ) {
    const newTitle = buildOptimizedTitle(report.storeName, undefined, lang);
    return {
      id: `fix-seo-${check.id}`,
      category: 'title',
      sourceLabel: lang === 'ar' ? 'وسم العنوان Title' : 'Balise Title',
      severity,
      problemText,
      correctionText: `<title>${newTitle}</title>`,
      lengthBadge:
        lang === 'ar'
          ? `${newTitle.length}/60 حرف`
          : `${newTitle.length}/60 car.`,
    };
  }

  // 2. Missing or unoptimized meta description
  if (haystack.includes('meta description') || haystack.includes('meta-desc')) {
    const newDesc = buildOptimizedMetaDescription(report.storeName, undefined, lang);
    return {
      id: `fix-seo-${check.id}`,
      category: 'meta',
      sourceLabel: lang === 'ar' ? 'الوصف التعريفي Meta' : 'Meta Description',
      severity,
      problemText,
      correctionText: `<meta name="description" content="${newDesc}" />`,
      lengthBadge:
        lang === 'ar'
          ? `${newDesc.length}/155 حرف`
          : `${newDesc.length}/155 car.`,
    };
  }

  // 3. Images missing ALT
  if (haystack.includes('alt') || haystack.includes('image')) {
    return {
      id: `fix-seo-${check.id}`,
      category: 'alt',
      sourceLabel: lang === 'ar' ? 'صور بدون ALT' : 'Images & ALT',
      severity,
      problemText,
      correctionText: buildDescriptiveAltText(report.storeName, lang),
    };
  }

  // 4. Schema.org Product
  if (haystack.includes('schema') || haystack.includes('json-ld') || haystack.includes('product')) {
    const snippet =
      check.snippet ??
      `<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Product",\n  "name": "${report.storeName}",\n  "offers": {\n    "@type": "Offer",\n    "priceCurrency": "EUR",\n    "price": "49.00",\n    "availability": "https://schema.org/InStock"\n  }\n}\n</script>`;
    return {
      id: `fix-seo-${check.id}`,
      category: 'schema',
      sourceLabel: 'Schema.org Product',
      severity,
      problemText,
      correctionText: snippet,
    };
  }

  // 5. Hreflang / multilingual
  if (haystack.includes('hreflang') || haystack.includes('lang=')) {
    const baseUrl = report.url.replace(/\/+$/, '');
    return {
      id: `fix-seo-${check.id}`,
      category: 'hreflang',
      sourceLabel: 'Hreflang',
      severity,
      problemText,
      correctionText: `<link rel="alternate" hreflang="fr" href="${baseUrl}/fr/" />\n<link rel="alternate" hreflang="ar" href="${baseUrl}/ar/" />\n<link rel="alternate" hreflang="x-default" href="${baseUrl}/" />`,
    };
  }

  // 6. Canonical / faceted filters
  if (haystack.includes('canonical') || haystack.includes('filtre')) {
    return {
      id: `fix-seo-${check.id}`,
      category: 'canonical',
      sourceLabel: 'Canonical',
      severity,
      problemText,
      correctionText: `<link rel="canonical" href="${report.url}" />`,
    };
  }

  // 7. HTTPS / SSL
  if (haystack.includes('https') || haystack.includes('ssl')) {
    const httpsUrl = report.url.replace(/^http:\/\//i, 'https://');
    return {
      id: `fix-seo-${check.id}`,
      category: 'https',
      sourceLabel: 'HTTPS / SSL',
      severity,
      problemText,
      correctionText: `Redirection 301 permanente vers ${httpsUrl}`,
    };
  }

  // 8. General SEO check fallback
  const fallbackText = check.snippet
    ? `${localized.recommendation}\n\n${check.snippet}`
    : localized.recommendation;

  return {
    id: `fix-seo-${check.id}`,
    category: 'general',
    sourceLabel: localized.category,
    severity,
    problemText,
    correctionText: fallbackText,
  };
}

/**
 * Pure display-layer generator: derives ready-to-use proposed fixes solely from
 * the already-fetched AuditReport and optional GscLiveAnalytics without calling any API.
 */
export function buildProposedFixes(
  report: AuditReport,
  gscLiveAnalytics: GscLiveAnalytics | null,
  lang: Language = 'fr',
): ProposedFixItem[] {
  const fixes: ProposedFixItem[] = [];

  // 1. All non-conforming SEO checks already detected in the audit
  const seoProblems = report.seoChecks.filter((item) => item.severity !== 'conforme');
  for (const check of seoProblems) {
    fixes.push(buildFixForSeoCheck(check, report, lang));
  }

  // 2. Slow page / PageSpeed Mobile issues already detected in the audit
  const mobile = report.pageSpeed.mobile;
  const slowVitals = mobile.vitals.filter((v) => v.status !== 'conforme');
  if (mobile.performanceScore < 85 || slowVitals.length > 0) {
    const vitalSummary = slowVitals
      .slice(0, 3)
      .map((v) => `${v.id} ${v.valueDisplay}`)
      .join(', ');
    const problemText =
      lang === 'ar'
        ? `صفحة بطيئة على الهاتف (${mobile.performanceScore}/100)${vitalSummary ? ` — ${vitalSummary}` : ''}`
        : `Page lente sur mobile (${mobile.performanceScore}/100)${vitalSummary ? ` — ${vitalSummary}` : ''}`;

    const topOpportunityNote =
      mobile.opportunities[0]
        ? lang === 'ar'
          ? `\nالأولوية القصوى: ${mobile.opportunities[0].title} (${mobile.opportunities[0].savingsDisplay})`
          : `\nPriorité détectée : ${mobile.opportunities[0].title} (${mobile.opportunities[0].savingsDisplay})`
        : '';

    const correctionText =
      lang === 'ar'
        ? `اضغط الصور الأكبر من 500KB، فعّل التخزين المؤقت (Cache)، وقلّل حجم ملفات JS.${topOpportunityNote}`
        : `Compresse les images > 500KB, active le cache, réduit le JS.${topOpportunityNote}`;

    fixes.push({
      id: 'fix-pagespeed-slow',
      category: 'speed',
      sourceLabel: lang === 'ar' ? 'السرعة (PageSpeed)' : 'Vitesse (PageSpeed)',
      severity: mobile.performanceScore < 50 ? 'critique' : 'ameliorer',
      problemText,
      correctionText,
    });
  }

  // 3. Pages / queries with 0 clicks (or low CTR) from connected GSC analytics
  const liveIssues = gscLiveAnalytics?.issues ?? [];
  const clickIssues = liveIssues.filter(
    (issue) => issue.type === 'zero_clicks' || issue.type === 'low_ctr',
  );
  for (const issue of clickIssues.slice(0, 4)) {
    const problemText =
      lang === 'ar'
        ? `${issue.type === 'zero_clicks' ? 'صفحة/استعلام بدون نقرات' : 'نسبة نقر منخفضة'} : ${issue.target} (${issue.impressions} ظهور، ${issue.clicks} نقرة)`
        : `${issue.type === 'zero_clicks' ? 'Page / requête sans clics' : 'CTR faible'} : ${issue.target} (${issue.impressions} impressions, ${issue.clicks} clics)`;

    fixes.push({
      id: `fix-gsc-${issue.id}`,
      category: 'zero_clicks',
      sourceLabel: 'Search Console',
      severity: issue.severity,
      problemText,
      correctionText: buildZeroClicksCorrection(report.storeName, issue.target, lang),
    });
  }

  return fixes;
}

/**
 * Generates a plain-text downloadable audit + proposed fixes report strictly in the browser.
 */
export function buildProposedFixesReportText(
  report: AuditReport,
  fixes: ProposedFixItem[],
  lang: Language = 'fr',
): string {
  const lines: string[] = [];

  if (lang === 'ar') {
    lines.push('============================================================');
    lines.push(`SEO Audit Pro — تقرير المشاكل والتصحيحات المقترحة`);
    lines.push('============================================================');
    lines.push(`المتجر: ${report.storeName}`);
    lines.push(`الرابط: ${report.url}`);
    lines.push(`تاريخ الفحص: ${report.auditedAtLabel}`);
    lines.push(`تقييم SEO: ${report.seoScore}/100 | سرعة الهاتف: ${report.pageSpeed.mobile.performanceScore}/100`);
    lines.push('');
    lines.push(`--- التصحيحات المقترحة (${fixes.length}) ---`);
    lines.push('');
    fixes.forEach((fix, idx) => {
      lines.push(`${idx + 1}. [${fix.sourceLabel}]`);
      lines.push(`المشكلة: ${fix.problemText}`);
      lines.push(`التصحيح المقترح:`);
      lines.push(fix.correctionText);
      lines.push('');
    });
    lines.push('--- خطة العمل ---');
    lines.push('الخطوة 1: انسخ العناوين الجديدة');
    lines.push('الخطوة 2: انسخ الأوصاف التعريفية الجديدة');
    lines.push('الخطوة 3: طبّق التصحيحات على موقعك بنفسك');
    lines.push('ملاحظة: التطبيق لا يعدّل موقعك تلقائياً. أنت من يطبّق التصحيحات.');
    return lines.join('\n');
  }

  lines.push('============================================================');
  lines.push('SEO Audit Pro — Rapport des problèmes et corrections proposées');
  lines.push('============================================================');
  lines.push(`Boutique : ${report.storeName}`);
  lines.push(`URL      : ${report.url}`);
  lines.push(`Date     : ${report.auditedAtLabel}`);
  lines.push(`Score SEO : ${report.seoScore}/100 | PageSpeed Mobile : ${report.pageSpeed.mobile.performanceScore}/100`);
  lines.push('');
  lines.push(`--- CORRECTIONS PROPOSÉES (${fixes.length}) ---`);
  lines.push('');

  fixes.forEach((fix, idx) => {
    lines.push(`${idx + 1}. [${fix.sourceLabel}]`);
    lines.push(`Problème : ${fix.problemText}`);
    lines.push('Correction :');
    lines.push(fix.correctionText);
    lines.push('');
  });

  lines.push("--- PLAN D'ACTION ---");
  lines.push('Étape 1 : Copie les nouveaux titres');
  lines.push('Étape 2 : Copie les nouvelles descriptions');
  lines.push('Étape 3 : Applique les corrections sur ton site toi-même');
  lines.push('');
  lines.push("Rappel : L'application ne modifie pas ton site. C'est toi qui appliques les corrections.");

  return lines.join('\n');
}

export function downloadProposedFixesReport(
  report: AuditReport,
  fixes: ProposedFixItem[],
  lang: Language = 'fr',
): string {
  const safeDomain = report.domain.replace(/[^a-z0-9.-]/gi, '-').toLowerCase();
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `corrections-seo-${safeDomain}-${dateStamp}.txt`;
  const content = buildProposedFixesReportText(report, fixes, lang);

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

  return fileName;
}
