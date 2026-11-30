import type {
  AuditReport,
  CheckSeverity,
  SeoCheckItem,
  SeoCrawlStatus,
  SeoPillar,
  SeoProxySource,
} from '../types/audit';

export const PROXY_TIMEOUT_MS = 10000;

export interface ProxyFetchSuccess {
  ok: true;
  html: string;
  proxyUsed: SeoProxySource;
}

export interface ProxyFetchFailure {
  ok: false;
  blocked: true;
  reason: string;
}

export type ProxyFetchResult = ProxyFetchSuccess | ProxyFetchFailure;

export interface LiveSeoAnalysisResult {
  seoCrawlStatus: SeoCrawlStatus;
  seoProxyUsed: SeoProxySource | null;
  seoBlockedReason: string | null;
  seoScore: number;
  seoPillars: SeoPillar[];
  seoChecks: SeoCheckItem[];
  detectedPlatform: AuditReport['platform'];
  detectedStoreName: string | null;
}

interface FetchProxyOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  includeServerProxy?: boolean;
}

const ISO_CURRENCY_REGEX = /^[A-Z]{3}$/;

function isLikelyBlockedHtml(html: string): boolean {
  const sample = html.slice(0, 4000).toLowerCase();
  return (
    sample.includes('just a moment...') &&
    (sample.includes('cf-browser-verification') || sample.includes('cloudflare'))
  );
}

async function fetchWithTimeout(
  url: string,
  fetcher: typeof fetch,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher(url, {
      method: 'GET',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHtmlViaCorsProxies(
  targetUrl: string,
  options?: FetchProxyOptions,
): Promise<ProxyFetchResult> {
  const fetcher = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  const timeoutMs = options?.timeoutMs ?? PROXY_TIMEOUT_MS;
  const shouldTryServerProxy =
    options?.includeServerProxy ??
    (typeof window !== 'undefined' &&
      typeof window.location?.origin === 'string' &&
      window.location.origin.startsWith('http'));

  if (!fetcher) {
    return {
      ok: false,
      blocked: true,
      reason: 'Client HTTP indisponible pour interroger les relais HTML.',
    };
  }

  const encoded = encodeURIComponent(targetUrl);
  const failures: string[] = [];

  // 1. Same-origin server/serverless proxy (/api/fetch-html) — fastest and immune to third-party CORS 403 blocks
  if (shouldTryServerProxy) {
    try {
      const serverRes = await fetchWithTimeout(
        `/api/fetch-html?url=${encoded}`,
        fetcher,
        timeoutMs,
      );
      const contentType = (serverRes.headers?.get?.('content-type') || '').toLowerCase();
      if (serverRes.ok && (!contentType || contentType.includes('application/json'))) {
        const payload = (await serverRes.json()) as {
          contents?: unknown;
          error?: unknown;
        };
        const contents = typeof payload.contents === 'string' ? payload.contents.trim() : '';
        if (contents.length > 0 && !isLikelyBlockedHtml(contents)) {
          return {
            ok: true,
            html: contents,
            proxyUsed: 'server',
          };
        }
        failures.push('Le relais serveur a reçu une page vide ou protégée anti-bot.');
      } else if (serverRes.status !== 404) {
        const errPayload = (await serverRes.json().catch(() => ({}))) as { error?: string };
        failures.push(
          errPayload.error
            ? `Relais serveur : ${errPayload.error}`
            : `Le relais serveur a répondu HTTP ${serverRes.status}.`,
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        failures.push('Le relais serveur a expiré après 10 secondes.');
      }
    }
  }

  // 2. Public CORS proxy: api.allorigins.win/get?url=... (.contents)
  try {
    const res = await fetchWithTimeout(
      `https://api.allorigins.win/get?url=${encoded}`,
      fetcher,
      timeoutMs,
    );
    if (res.ok) {
      const payload = (await res.json()) as {
        contents?: unknown;
        status?: { http_code?: number };
      };
      const upstreamCode = payload.status?.http_code;
      const contents = typeof payload.contents === 'string' ? payload.contents.trim() : '';

      if (upstreamCode && upstreamCode >= 400) {
        failures.push(`AllOrigins : code HTTP ${upstreamCode}.`);
      } else if (contents.length > 0 && !isLikelyBlockedHtml(contents)) {
        return {
          ok: true,
          html: contents,
          proxyUsed: 'allorigins',
        };
      } else {
        failures.push('AllOrigins a reçu une réponse vide ou protégée.');
      }
    } else {
      failures.push(`AllOrigins a répondu HTTP ${res.status}.`);
    }
  } catch (err) {
    failures.push(
      err instanceof Error && err.name === 'AbortError'
        ? 'AllOrigins a expiré.'
        : 'AllOrigins est inaccessible.',
    );
  }

  // 3. Fallback CORS proxy: api.codetabs.com/v1/proxy?quest=...
  try {
    const codetabsRes = await fetchWithTimeout(
      `https://api.codetabs.com/v1/proxy?quest=${encoded}`,
      fetcher,
      timeoutMs,
    );
    if (codetabsRes.ok) {
      const html = (await codetabsRes.text()).trim();
      if (html.length > 0 && !isLikelyBlockedHtml(html)) {
        return {
          ok: true,
          html,
          proxyUsed: 'codetabs',
        };
      }
      failures.push('CodeTabs a reçu une page vide ou un défi anti-bot.');
    } else {
      failures.push(`CodeTabs a répondu HTTP ${codetabsRes.status}.`);
    }
  } catch (err) {
    failures.push(
      err instanceof Error && err.name === 'AbortError'
        ? 'CodeTabs a expiré.'
        : 'CodeTabs est inaccessible.',
    );
  }

  // 4. Final fallback CORS proxy: corsproxy.io/?url=...
  try {
    const fallbackRes = await fetchWithTimeout(
      `https://corsproxy.io/?url=${encoded}`,
      fetcher,
      timeoutMs,
    );
    if (fallbackRes.ok) {
      const html = (await fallbackRes.text()).trim();
      if (html.length > 0 && !isLikelyBlockedHtml(html)) {
        return {
          ok: true,
          html,
          proxyUsed: 'corsproxy',
        };
      }
      failures.push('corsproxy.io a reçu une page vide ou un défi anti-bot.');
    } else {
      failures.push(`corsproxy.io a répondu HTTP ${fallbackRes.status}.`);
    }
  } catch (err) {
    failures.push(
      err instanceof Error && err.name === 'AbortError'
        ? 'corsproxy.io a expiré.'
        : 'corsproxy.io est inaccessible.',
    );
  }

  return {
    ok: false,
    blocked: true,
    reason:
      failures.length > 0
        ? `Le site cible n’a pas pu être lu automatiquement (${failures.slice(0, 2).join(' ')}).`
        : 'Le site cible bloque la lecture automatique du code HTML (pare-feu ou protection anti-bot).',
  };
}

interface ProductSchemaSignals {
  hasProductSchema: boolean;
  hasValidCurrency: boolean;
  hasAvailability: boolean;
  detectedCurrencies: string[];
  detectedAvailabilities: string[];
}

function collectProductSchemaSignals(doc: Document): ProductSchemaSignals {
  const scripts = Array.from(
    doc.querySelectorAll('script[type="application/ld+json"]'),
  );

  let hasProductSchema = false;
  let hasValidCurrency = false;
  let hasAvailability = false;
  const currencies = new Set<string>();
  const availabilities = new Set<string>();

  const inspectOffers = (offersNode: unknown) => {
    if (!offersNode) return;
    if (Array.isArray(offersNode)) {
      offersNode.forEach(inspectOffers);
      return;
    }
    if (typeof offersNode === 'object') {
      const record = offersNode as Record<string, unknown>;
      if (typeof record.priceCurrency === 'string' && record.priceCurrency.trim()) {
        const cur = record.priceCurrency.trim().toUpperCase();
        currencies.add(cur);
        if (ISO_CURRENCY_REGEX.test(cur)) {
          hasValidCurrency = true;
        }
      }
      if (typeof record.availability === 'string' && record.availability.trim()) {
        hasAvailability = true;
        availabilities.add(record.availability.trim());
      }
      if (record.offers) {
        inspectOffers(record.offers);
      }
    }
  };

  const visitNode = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(visitNode);
      return;
    }
    if (typeof node !== 'object') return;

    const record = node as Record<string, unknown>;
    const rawType = record['@type'];
    const types = Array.isArray(rawType)
      ? rawType.map((t) => String(t).toLowerCase())
      : typeof rawType === 'string'
        ? [rawType.toLowerCase()]
        : [];

    if (types.some((t) => t === 'product' || t.endsWith('/product'))) {
      hasProductSchema = true;
      if (record.offers) {
        inspectOffers(record.offers);
      }
      if (typeof record.priceCurrency === 'string') {
        inspectOffers(record);
      }
    }

    if (record['@graph']) {
      visitNode(record['@graph']);
    }

    for (const value of Object.values(record)) {
      if (value && typeof value === 'object') {
        visitNode(value);
      }
    }
  };

  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      visitNode(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks without crashing the audit
    }
  }

  return {
    hasProductSchema,
    hasValidCurrency,
    hasAvailability,
    detectedCurrencies: Array.from(currencies),
    detectedAvailabilities: Array.from(availabilities),
  };
}

function detectPlatformFromHtml(html: string): AuditReport['platform'] {
  const lower = html.toLowerCase();
  if (lower.includes('cdn.shopify.com') || lower.includes('shopify.theme')) {
    return 'Shopify';
  }
  if (lower.includes('youcan.shop') || lower.includes('youcan-store') || lower.includes('youcan.store')) {
    return 'YouCan';
  }
  if (lower.includes('woocommerce') || lower.includes('wp-content/plugins/woocommerce')) {
    return 'WooCommerce';
  }
  if (lower.includes('prestashop')) {
    return 'PrestaShop';
  }
  return 'Site E-commerce';
}

function extractCleanStoreName(titleText: string): string | null {
  if (!titleText) return null;
  const firstSegment = titleText.split(/\s*[|–—-]\s*/)[0]?.trim() ?? '';
  if (firstSegment.length >= 2 && firstSegment.length <= 48) {
    return firstSegment;
  }
  return titleText.slice(0, 48).trim() || null;
}

export function analyzeEcommerceHtml(
  html: string,
  targetUrl: string,
  proxyUsed: SeoProxySource = 'server',
): LiveSeoAnalysisResult {
  const doc = new DOMParser().parseFromString(html, 'text/html');

  // 1. Balise <title> optimisée (15 pts)
  const titleText = doc.querySelector('title')?.textContent?.trim() ?? '';
  const titleLen = titleText.length;
  let titlePoints = 0;
  let titleSeverity: CheckSeverity = 'critique';
  let titleSummary = 'Aucune balise <title> détectée dans le code HTML.';
  let titleRec =
    'Ajoutez une balise <title> unique entre 30 et 65 caractères incluant votre produit principal, votre marque et votre proposition de valeur.';

  if (titleLen >= 30 && titleLen <= 65) {
    titlePoints = 15;
    titleSeverity = 'conforme';
    titleSummary = `Balise Title détectée (${titleLen} caractères) : « ${titleText} ».`;
    titleRec =
      'Longueur optimale pour Google. Vérifiez que vos mots-clés commerciaux principaux figurent au début du titre.';
  } else if (titleLen > 0) {
    titlePoints = 8;
    titleSeverity = 'ameliorer';
    titleSummary = `Balise Title présente mais longueur non optimale (${titleLen} caractères) : « ${titleText.slice(0, 80)}${titleLen > 80 ? '…' : ''} ».`;
    titleRec =
      titleLen < 30
        ? 'Enrichissez la balise <title> (30 à 65 caractères) en ajoutant la catégorie produit, la marque ou un bénéfice client.'
        : 'Raccourcissez la balise <title> sous 65 caractères pour éviter qu’elle soit tronquée dans les résultats Google mobile.';
  }

  const titleCheck: SeoCheckItem = {
    id: 'live-title',
    title: 'Balise Title optimisée (30 à 65 caractères)',
    category: 'Balises & Catalogue',
    severity: titleSeverity,
    impact: 'Élevé',
    summary: titleSummary,
    recommendation: titleRec,
    affectedPages: titleSeverity === 'conforme' ? 0 : 1,
    pointsEarned: titlePoints,
    pointsMax: 15,
    snippet: titleLen === 0 ? '<title>Nom du Produit — Boutique Officielle (Livraison Express)</title>' : undefined,
  };

  // 2. Meta Description optimisée (15 pts)
  const metaDescEl =
    doc.querySelector('meta[name="description"]') ??
    Array.from(doc.querySelectorAll('meta')).find(
      (m) => m.getAttribute('name')?.toLowerCase() === 'description',
    );
  const metaDesc = metaDescEl?.getAttribute('content')?.trim() ?? '';
  const metaLen = metaDesc.length;

  let metaPoints = 0;
  let metaSeverity: CheckSeverity = 'critique';
  let metaSummary = 'Aucune balise <meta name="description"> détectée.';
  let metaRec =
    'Rédigez une méta-description engageante de 70 à 165 caractères mentionnant vos points forts (livraison rapide, retours faciles, paiement sécurisé).';

  if (metaLen >= 70 && metaLen <= 165) {
    metaPoints = 15;
    metaSeverity = 'conforme';
    metaSummary = `Meta Description optimisée (${metaLen} caractères) détectée.`;
    metaRec =
      'Longueur idéale pour maximiser le taux de clic (CTR) sur Google. Veillez à ce qu’elle reste unique par fiche produit.';
  } else if (metaLen > 0) {
    metaPoints = 8;
    metaSeverity = 'ameliorer';
    metaSummary = `Meta Description présente mais longueur à ajuster (${metaLen} caractères).`;
    metaRec =
      metaLen < 70
        ? 'Développez votre méta-description entre 70 et 165 caractères avec un appel à l’action clair (expédition rapide, paiement sécurisé).'
        : 'Condensez votre méta-description sous 165 caractères afin que votre promesse commerciale reste entièrement visible sur mobile.';
  }

  const metaCheck: SeoCheckItem = {
    id: 'live-meta-description',
    title: 'Balise Meta Description optimisée (70 à 165 caractères)',
    category: 'Balises & Catalogue',
    severity: metaSeverity,
    impact: 'Élevé',
    summary: metaSummary,
    recommendation: metaRec,
    affectedPages: metaSeverity === 'conforme' ? 0 : 1,
    pointsEarned: metaPoints,
    pointsMax: 15,
    snippet:
      metaLen === 0
        ? '<meta name="description" content="Découvrez notre collection en ligne. Paiement sécurisé, expédition internationale rapide et retours sous 30 jours." />'
        : undefined,
  };

  // 3. Schema.org/Product JSON-LD (devise ISO 4217 + disponibilité) (25 pts)
  const schema = collectProductSchemaSignals(doc);
  let schemaPoints = 0;
  if (schema.hasProductSchema) schemaPoints += 10;
  if (schema.hasValidCurrency) schemaPoints += 8;
  if (schema.hasAvailability) schemaPoints += 7;

  const schemaSeverity: CheckSeverity =
    schemaPoints === 25 ? 'conforme' : schemaPoints >= 10 ? 'ameliorer' : 'critique';

  let schemaSummary: string;
  let schemaRec: string;
  if (!schema.hasProductSchema) {
    schemaSummary =
      'Aucun bloc JSON-LD Schema.org/Product détecté dans script[type="application/ld+json"].';
    schemaRec =
      'Intégrez un script JSON-LD @type="Product" contenant un objet offers avec priceCurrency (code ISO 4217, ex. "EUR" ou "USD"), price et availability (https://schema.org/InStock) pour activer les résultats enrichis Google Shopping.';
  } else if (schemaPoints === 25) {
    schemaSummary = `Schema.org/Product valide détecté avec devise ${schema.detectedCurrencies.join(', ')} et disponibilité (${schema.detectedAvailabilities[0] ?? 'InStock'}).`;
    schemaRec =
      'Balisage e-commerce conforme. Ajoutez AggregateRating et shippingDetails pour enrichir encore vos résultats Google Shopping.';
  } else {
    const missingParts: string[] = [];
    if (!schema.hasValidCurrency) {
      const found =
        schema.detectedCurrencies.length > 0
          ? `valeur détectée invalide : ${schema.detectedCurrencies.join(', ')}`
          : 'priceCurrency absent';
      missingParts.push(`devise ISO 4217 manquante (${found})`);
    }
    if (!schema.hasAvailability) {
      missingParts.push('propriété availability (stock) manquante');
    }
    schemaSummary = `Schema.org/Product détecté, mais incomplet : ${missingParts.join(' et ')}.`;
    schemaRec =
      'Complétez le nœud "offers" du JSON-LD Product avec "priceCurrency" au format ISO 4217 (ex. "EUR", "USD", "GBP") et "availability": "https://schema.org/InStock".';
  }

  const schemaCheck: SeoCheckItem = {
    id: 'live-schema-product',
    title: 'Données structurées Schema.org/Product (prix, devise ISO et stock)',
    category: 'Données structurées',
    severity: schemaSeverity,
    impact: 'Élevé',
    summary: schemaSummary,
    recommendation: schemaRec,
    affectedPages: schemaSeverity === 'conforme' ? 0 : 1,
    pointsEarned: schemaPoints,
    pointsMax: 25,
    snippet:
      schemaPoints < 25
        ? '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Produit","offers":{"@type":"Offer","priceCurrency":"EUR","price":"49.00","availability":"https://schema.org/InStock"}}</script>'
        : undefined,
  };

  // 4. Ciblage linguistique & international (lang + hreflang) (20 pts)
  const htmlLang = (doc.documentElement?.getAttribute('lang') ?? '').trim();
  const hasHtmlLang = htmlLang.length >= 2;
  const hreflangLinks = Array.from(doc.querySelectorAll('link[hreflang]'));
  const hreflangs = Array.from(
    new Set(
      hreflangLinks
        .map((el) => el.getAttribute('hreflang')?.trim().toLowerCase() ?? '')
        .filter(Boolean),
    ),
  );

  const hasHreflang = hreflangs.length > 0;
  const hasInternationalCoverage =
    hreflangs.includes('x-default') ||
    hreflangs.length >= 2 ||
    Boolean(doc.documentElement?.getAttribute('dir'));

  let multiPoints = 0;
  if (hasHtmlLang) multiPoints += 8;
  if (hasHreflang) multiPoints += 8;
  if (hasInternationalCoverage) multiPoints += 4;

  const multiSeverity: CheckSeverity =
    multiPoints >= 16 ? 'conforme' : multiPoints >= 8 ? 'ameliorer' : 'critique';

  const multiDetails: string[] = [];
  multiDetails.push(hasHtmlLang ? `lang="${htmlLang}" détecté` : 'attribut <html lang> absent');
  multiDetails.push(
    hasHreflang ? `${hreflangs.length} balise(s) hreflang présente(s)` : 'balises hreflang absentes',
  );
  if (hreflangs.includes('x-default')) {
    multiDetails.push('x-default configuré');
  }

  const multiCheck: SeoCheckItem = {
    id: 'live-international-hreflang',
    title: 'Ciblage linguistique & SEO international (lang et hreflang)',
    category: 'SEO International',
    severity: multiSeverity,
    impact: 'Élevé',
    summary: `Signaux détectés : ${multiDetails.join(' · ')}.${hreflangs.length > 0 ? ` (${hreflangs.slice(0, 6).join(', ')})` : ''}`,
    recommendation:
      multiPoints >= 16
        ? 'Bonne configuration linguistique et internationale pour guider l’indexation Google par langue et pays.'
        : 'Déclarez l’attribut <html lang="..."> et ajoutez des balises <link rel="alternate" hreflang="..."> réciproques (incluant x-default) pour vos marchés cibles.',
    affectedPages: multiSeverity === 'conforme' ? 0 : 1,
    pointsEarned: multiPoints,
    pointsMax: 20,
    snippet:
      multiPoints < 20
        ? '<link rel="alternate" hreflang="fr" href="https://www.votre-boutique.com/fr/" />\n<link rel="alternate" hreflang="en" href="https://www.votre-boutique.com/en/" />\n<link rel="alternate" hreflang="x-default" href="https://www.votre-boutique.com/" />'
        : undefined,
  };

  // 5. Certificat SSL / HTTPS (10 pts)
  const isHttps = targetUrl.toLowerCase().startsWith('https://');
  const httpsPoints = isHttps ? 10 : 0;
  const httpsCheck: SeoCheckItem = {
    id: 'live-ssl-https',
    title: 'Sécurité SSL / Protocole HTTPS actif',
    category: 'Sécurité & Confiance',
    severity: isHttps ? 'conforme' : 'critique',
    impact: 'Élevé',
    summary: isHttps
      ? `La boutique est servie via HTTPS (${targetUrl}).`
      : `Protocole non sécurisé détecté (${targetUrl}) : absence de chiffrement HTTPS.`,
    recommendation: isHttps
      ? 'Maintenez la redirection permanente 301 de HTTP vers HTTPS et l’en-tête HSTS pour sécuriser les paiements en ligne.'
      : 'Activez immédiatement un certificat SSL (HTTPS) et redirigez tout le trafic HTTP en 301 vers HTTPS. Indispensable pour le SEO et le paiement sécurisé.',
    affectedPages: isHttps ? 0 : 1,
    pointsEarned: httpsPoints,
    pointsMax: 10,
  };

  // 6. Attributs alt sur les images produits <img> (15 pts)
  const images = Array.from(doc.querySelectorAll('img'));
  const totalImages = images.length;
  const imagesWithAlt = images.filter(
    (img) => (img.getAttribute('alt') ?? '').trim().length > 0,
  ).length;
  const missingAltCount = totalImages - imagesWithAlt;
  const altRatio = totalImages > 0 ? imagesWithAlt / totalImages : 0;

  let altPoints = 0;
  let altSeverity: CheckSeverity = 'critique';
  let altSummary = '';
  let altRec = '';

  if (totalImages === 0) {
    altPoints = 8;
    altSeverity = 'ameliorer';
    altSummary =
      'Aucune balise <img> détectée dans le HTML initial (les visuels produits sont peut-être injectés uniquement via JavaScript).';
    altRec =
      'Rendez vos images produits principales en HTML côté serveur (SSR) avec un attribut alt descriptif contenant le nom du produit.';
  } else if (altRatio >= 0.9) {
    altPoints = 15;
    altSeverity = 'conforme';
    altSummary = `${imagesWithAlt} images sur ${totalImages} (${Math.round(altRatio * 100)} %) possèdent un attribut alt renseigné.`;
    altRec =
      missingAltCount === 0
        ? 'Toutes les images analysées disposent d’un texte alternatif. Conservez cette discipline sur vos nouveaux arrivages.'
        : `Complétez les ${missingAltCount} dernière(s) image(s) sans texte alternatif pour atteindre 100 % de conformité.`;
  } else if (altRatio >= 0.6) {
    altPoints = 9;
    altSeverity = 'ameliorer';
    altSummary = `${missingAltCount} image(s) sur ${totalImages} n’ont pas d’attribut alt (${Math.round(altRatio * 100)} % couvertes).`;
    altRec =
      'Ajoutez un attribut alt descriptif sur chaque photo produit (ex. "Lampe de table en céramique artisanale beige") pour capter du trafic sur Google Images.';
  } else {
    altPoints = 3;
    altSeverity = 'critique';
    altSummary = `Seules ${imagesWithAlt} image(s) sur ${totalImages} (${Math.round(altRatio * 100)} %) possèdent un attribut alt (${missingAltCount} manquants).`;
    altRec =
      'Automatisez le remplissage de l’attribut alt depuis le nom de la fiche produit et sa catégorie sur toutes les galeries e-commerce.';
  }

  const altCheck: SeoCheckItem = {
    id: 'live-img-alt',
    title: 'Attributs ALT sur les images produits (<img>)',
    category: 'Balises & Catalogue',
    severity: altSeverity,
    impact: 'Moyen',
    summary: altSummary,
    recommendation: altRec,
    affectedPages: missingAltCount,
    pointsEarned: altPoints,
    pointsMax: 15,
  };

  const checks: SeoCheckItem[] = [
    titleCheck,
    metaCheck,
    schemaCheck,
    multiCheck,
    httpsCheck,
    altCheck,
  ];

  const seoScore = Math.max(
    0,
    Math.min(100, titlePoints + metaPoints + schemaPoints + multiPoints + httpsPoints + altPoints),
  );

  const balisesScore = Math.round(((titlePoints + metaPoints + altPoints) / 45) * 100);
  const schemaScore = Math.round((schemaPoints / 25) * 100);
  const multiScore = Math.round((multiPoints / 20) * 100);
  const httpsScore = Math.round((httpsPoints / 10) * 100);

  const pillars: SeoPillar[] = [
    {
      id: 'balises-images',
      label: 'Balises & Images ALT',
      score: balisesScore,
      passed: [titleCheck, metaCheck, altCheck].filter((c) => c.severity === 'conforme').length,
      total: 3,
    },
    {
      id: 'schema-product',
      label: 'Données structurées Product',
      score: schemaScore,
      passed: [schema.hasProductSchema, schema.hasValidCurrency, schema.hasAvailability].filter(Boolean).length,
      total: 3,
    },
    {
      id: 'seo-international',
      label: 'SEO International & Langues',
      score: multiScore,
      passed: [hasHtmlLang, hasHreflang, hasInternationalCoverage].filter(Boolean).length,
      total: 3,
    },
    {
      id: 'securite-https',
      label: 'Sécurité SSL (HTTPS)',
      score: httpsScore,
      passed: isHttps ? 1 : 0,
      total: 1,
    },
  ];

  return {
    seoCrawlStatus: 'live',
    seoProxyUsed: proxyUsed,
    seoBlockedReason: null,
    seoScore,
    seoPillars: pillars,
    seoChecks: checks,
    detectedPlatform: detectPlatformFromHtml(html),
    detectedStoreName: extractCleanStoreName(titleText),
  };
}

export function buildBlockedSeoAnalysis(
  targetUrl: string,
  reason: string,
): LiveSeoAnalysisResult {
  const isHttps = targetUrl.toLowerCase().startsWith('https://');
  const httpsPoints = isHttps ? 10 : 0;

  const blockedChecks: SeoCheckItem[] = [
    {
      id: 'blocked-ssl-https',
      title: 'Sécurité SSL / Protocole HTTPS actif',
      category: 'Sécurité & Confiance',
      severity: isHttps ? 'conforme' : 'critique',
      impact: 'Élevé',
      summary: isHttps
        ? `L’URL soumise utilise le protocole sécurisé HTTPS (${targetUrl}).`
        : `L’URL soumise n’utilise pas HTTPS (${targetUrl}).`,
      recommendation: isHttps
        ? 'Protocole HTTPS validé au niveau de l’URL.'
        : 'Migrez votre boutique vers HTTPS avec redirection 301 permanente.',
      affectedPages: isHttps ? 0 : 1,
      pointsEarned: httpsPoints,
      pointsMax: 10,
    },
    {
      id: 'blocked-title-meta',
      title: 'Balises Title & Meta Description (non vérifiables — accès HTML bloqué)',
      category: 'Balises & Catalogue',
      severity: 'critique',
      impact: 'Élevé',
      summary:
        'Impossible de lire le DOM HTML : le serveur cible bloque les requêtes des proxys CORS publics.',
      recommendation:
        'Vérifiez que votre pare-feu (Cloudflare, Sucuri ou règle anti-bot) ne bloque pas les robots d’audit, ou testez une page produit sans défi JS.',
      affectedPages: 1,
      pointsEarned: 0,
      pointsMax: 30,
    },
    {
      id: 'blocked-schema-product',
      title: 'Données structurées Schema.org/Product (non vérifiables)',
      category: 'Données structurées',
      severity: 'critique',
      impact: 'Élevé',
      summary:
        'L’analyse des scripts JSON-LD nécessite l’accès au code source HTML de la boutique.',
      recommendation:
        'Testez manuellement votre fiche produit dans l’outil Google Rich Results Test en vérifiant priceCurrency (code ISO 4217) et availability.',
      affectedPages: 1,
      pointsEarned: 0,
      pointsMax: 25,
    },
    {
      id: 'blocked-international',
      title: 'Ciblage linguistique & hreflang (non vérifiable)',
      category: 'SEO International',
      severity: 'critique',
      impact: 'Élevé',
      summary:
        'Impossible d’inspecter les balises <html lang> et link[hreflang] tant que le HTML reste inaccessible.',
      recommendation:
        'Assurez-vous que vos balises hreflang sont rendues directement dans le <head> HTML côté serveur.',
      affectedPages: 1,
      pointsEarned: 0,
      pointsMax: 20,
    },
    {
      id: 'blocked-img-alt',
      title: 'Attributs ALT sur les images produits (non vérifiables)',
      category: 'Balises & Catalogue',
      severity: 'critique',
      impact: 'Moyen',
      summary:
        'Les balises <img> n’ont pas pu être extraites en raison du blocage CORS/WAF du site cible.',
      recommendation:
        'Consultez les résultats PageSpeed Insights (onglet Vitesse) qui restent disponibles grâce aux serveurs Google.',
      affectedPages: 1,
      pointsEarned: 0,
      pointsMax: 15,
    },
  ];

  return {
    seoCrawlStatus: 'blocked',
    seoProxyUsed: null,
    seoBlockedReason: reason,
    seoScore: httpsPoints,
    seoPillars: [
      { id: 'balises-images', label: 'Balises & Images ALT', score: 0, passed: 0, total: 3 },
      { id: 'schema-product', label: 'Données structurées Product', score: 0, passed: 0, total: 3 },
      { id: 'seo-international', label: 'SEO International & Langues', score: 0, passed: 0, total: 3 },
      { id: 'securite-https', label: 'Sécurité SSL (HTTPS)', score: isHttps ? 100 : 0, passed: isHttps ? 1 : 0, total: 1 },
    ],
    seoChecks: blockedChecks,
    detectedPlatform: 'Site E-commerce',
    detectedStoreName: null,
  };
}

export async function runSeoHtmlAudit(
  targetUrl: string,
  options?: FetchProxyOptions,
): Promise<LiveSeoAnalysisResult> {
  const fetchResult = await fetchHtmlViaCorsProxies(targetUrl, options);
  if (!fetchResult.ok) {
    return buildBlockedSeoAnalysis(targetUrl, fetchResult.reason);
  }
  return analyzeEcommerceHtml(fetchResult.html, targetUrl, fetchResult.proxyUsed);
}
