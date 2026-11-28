import type {
  AuditReport,
  CheckSeverity,
  GscDailyPoint,
  GscLiveAnalytics,
  GscPageRow,
  GscPeriod,
  GscQueryRow,
  PageSpeedProfile,
  PdfReportModel,
  SearchConsoleData,
  SearchConsoleSnapshot,
  SeoCheckItem,
  SimulatedGscProperty,
  UrlValidationResult,
  WebVitalMetric,
} from '../types/audit';

export interface PresetStore {
  url: string;
  domain: string;
  label: string;
  sector: string;
}

export const PRESET_STORES: PresetStore[] = [
  {
    url: 'https://www.atlasartisanat.ma',
    domain: 'atlasartisanat.ma',
    label: 'atlasartisanat.ma',
    sector: 'Artisanat & Décoration',
  },
];

export const SIMULATED_GSC_PROPERTIES: SimulatedGscProperty[] = [
  {
    id: 'prop-atlas',
    propertyUri: 'sc-domain:atlasartisanat.ma',
    displayDomain: 'atlasartisanat.ma',
    storeName: 'Atlas Artisanat Maroc',
    accountEmail: 'seo@atlasartisanat.ma',
    permissionLevel: 'Propriétaire vérifié',
    countryFocus: 'Maroc (MA) · FR / AR',
  },
  {
    id: 'prop-electro',
    propertyUri: 'https://www.electrocasablanca.ma/',
    displayDomain: 'electrocasablanca.ma',
    storeName: 'Électro Casablanca',
    accountEmail: 'digital@electrocasablanca.ma',
    permissionLevel: 'Propriétaire vérifié',
    countryFocus: 'Maroc (MA) · FR',
  },
  {
    id: 'prop-koutoubia',
    propertyUri: 'sc-domain:koutoubiabeauty.ma',
    displayDomain: 'koutoubiabeauty.ma',
    storeName: 'Koutoubia Beauty Lab',
    accountEmail: 'growth@koutoubiabeauty.ma',
    permissionLevel: 'Accès complet',
    countryFocus: 'Maroc (MA) & Europe · FR / AR',
  },
];

const HOSTNAME_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/i;

export function validateAndNormalizeUrl(rawInput: string): UrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "Veuillez saisir l'URL d'une boutique en ligne (ex. atlasartisanat.ma).",
    };
  }

  if (/\s/.test(trimmed)) {
    return {
      valid: false,
      error: "L'URL ne doit pas contenir d'espaces. Exemple valide : https://www.maboutique.ma",
    };
  }

  const hasExplicitProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  if (hasExplicitProtocol && !/^https?:\/\//i.test(trimmed)) {
    return {
      valid: false,
      error: 'Seuls les protocoles http:// et https:// sont pris en charge.',
    };
  }

  const candidate = hasExplicitProtocol ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    const hostname = parsed.hostname.toLowerCase();

    if (!HOSTNAME_REGEX.test(hostname)) {
      return {
        valid: false,
        error: 'Nom de domaine invalide. Veuillez entrer un domaine complet (ex. boutique.ma).',
      };
    }

    const cleanDomain = hostname.replace(/^www\./, '');
    const normalizedPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    const normalizedUrl = `${parsed.protocol}//${hostname}${normalizedPath}`;

    return {
      valid: true,
      normalizedUrl,
      domain: cleanDomain,
    };
  } catch {
    return {
      valid: false,
      error: "Format d'URL non reconnu. Exemple attendu : https://www.atlasartisanat.ma",
    };
  }
}

function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

function createSeededRandom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function formatDomainToStoreName(domain: string): string {
  const base = domain.split('.')[0] ?? domain;
  const words = base
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return words.join(' ') || domain;
}

export function classifyVitalStatus(
  metric: WebVitalMetric['id'],
  numericValue: number,
): CheckSeverity {
  switch (metric) {
    case 'LCP':
      if (numericValue <= 2.5) return 'conforme';
      if (numericValue <= 4.0) return 'ameliorer';
      return 'critique';
    case 'INP':
      if (numericValue <= 200) return 'conforme';
      if (numericValue <= 500) return 'ameliorer';
      return 'critique';
    case 'CLS':
      if (numericValue <= 0.1) return 'conforme';
      if (numericValue <= 0.25) return 'ameliorer';
      return 'critique';
    case 'FCP':
      if (numericValue <= 1.8) return 'conforme';
      if (numericValue <= 3.0) return 'ameliorer';
      return 'critique';
    case 'TTFB':
      if (numericValue <= 800) return 'conforme';
      if (numericValue <= 1800) return 'ameliorer';
      return 'critique';
  }
}

function buildDailySeries28d(seed: number, avgDailyClicks: number, avgCtr: number): GscDailyPoint[] {
  const rand = createSeededRandom(seed + 77);
  const points: GscDailyPoint[] = [];
  const startDate = new Date('2026-11-01T12:00:00Z');

  for (let i = 0; i < 28; i += 1) {
    const d = new Date(startDate.getTime() + i * 86400000);
    const day = String(d.getUTCDate()).padStart(2, '0');
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const wave = 1 + Math.sin(i * 0.45) * 0.14 + (i / 28) * 0.12;
    const jitter = 0.88 + rand() * 0.24;
    const clicks = Math.max(12, Math.round(avgDailyClicks * wave * jitter));
    const ctrFactor = Math.max(0.015, avgCtr * (0.9 + rand() * 0.2));
    const impressions = Math.max(clicks * 6, Math.round(clicks / ctrFactor));
    points.push({
      dateLabel: `${day}/${month}`,
      clicks,
      impressions,
    });
  }

  return points;
}

function buildVitals(
  lcpSec: number,
  inpMs: number,
  cls: number,
  fcpSec: number,
  ttfbMs: number,
): WebVitalMetric[] {
  return [
    {
      id: 'LCP',
      name: 'Largest Contentful Paint',
      valueDisplay: `${lcpSec.toFixed(1)} s`,
      numericValue: lcpSec,
      thresholdLabel: 'Objectif ≤ 2,5 s',
      status: classifyVitalStatus('LCP', lcpSec),
      description: "Temps d'affichage de l'image produit principale ou de la bannière.",
    },
    {
      id: 'INP',
      name: 'Interaction to Next Paint',
      valueDisplay: `${Math.round(inpMs)} ms`,
      numericValue: Math.round(inpMs),
      thresholdLabel: 'Objectif ≤ 200 ms',
      status: classifyVitalStatus('INP', inpMs),
      description: 'Réactivité lors du clic sur les variantes, filtres ou ajout au panier.',
    },
    {
      id: 'CLS',
      name: 'Cumulative Layout Shift',
      valueDisplay: cls.toFixed(2),
      numericValue: cls,
      thresholdLabel: 'Objectif ≤ 0,10',
      status: classifyVitalStatus('CLS', cls),
      description: 'Stabilité visuelle des fiches produits pendant le chargement des polices.',
    },
    {
      id: 'FCP',
      name: 'First Contentful Paint',
      valueDisplay: `${fcpSec.toFixed(1)} s`,
      numericValue: fcpSec,
      thresholdLabel: 'Objectif ≤ 1,8 s',
      status: classifyVitalStatus('FCP', fcpSec),
      description: 'Délai avant le premier rendu visible du catalogue ou du menu.',
    },
    {
      id: 'TTFB',
      name: 'Time to First Byte',
      valueDisplay: `${Math.round(ttfbMs)} ms`,
      numericValue: Math.round(ttfbMs),
      thresholdLabel: 'Objectif ≤ 800 ms',
      status: classifyVitalStatus('TTFB', ttfbMs),
      description: 'Temps de réponse serveur mesuré depuis les réseaux 4G/Fibre au Maroc.',
    },
  ];
}

function buildPresetReports(): Record<string, AuditReport> {
  const atlasChecks: SeoCheckItem[] = [
    {
      id: 'schema-product-mad',
      title: 'Données structurées Product incomplètes (devise MAD et disponibilité)',
      category: 'Données structurées',
      severity: 'critique',
      impact: 'Élevé',
      summary: '42 fiches produits n’exposent pas le champ priceCurrency: "MAD" ni availability dans JSON-LD.',
      recommendation:
        'Ajoutez le balisage schema.org/Offer complet avec priceCurrency="MAD", availability et shippingDetails pour le Maroc afin d’activer les résultats enrichis Google Shopping.',
      affectedPages: 42,
      snippet: '"offers": { "@type": "Offer", "priceCurrency": "MAD", "price": "1490.00", "availability": "https://schema.org/InStock" }',
    },
    {
      id: 'hreflang-fr-ar',
      title: 'Balises hreflang fr-MA / ar-MA absentes sur les collections principales',
      category: 'SEO Local Maroc',
      severity: 'critique',
      impact: 'Élevé',
      summary: 'Les pages catégories bilingues se concurrencent sur Google.co.ma faute de ciblage linguistique explicite.',
      recommendation:
        'Déclarez des balises <link rel="alternate" hreflang="fr-MA"> et hreflang="ar-MA" réciproques entre les collections françaises et arabes, plus x-default.',
      affectedPages: 18,
      snippet: '<link rel="alternate" hreflang="fr-MA" href="https://www.atlasartisanat.ma/collections/tapis-berberes" />',
    },
    {
      id: 'faceted-canonical',
      title: 'Indexation de paramètres de filtres (?sort_by=, ?color=)',
      category: 'Architecture & Maillage',
      severity: 'ameliorer',
      impact: 'Moyen',
      summary: '134 URLs filtrées sont crawlées sans balise rel="canonical" pointant vers la collection racine.',
      recommendation:
        'Configurez des balises canoniques propres vers la collection parente et bloquez les combinaisons multi-filtres dans robots.txt.',
      affectedPages: 134,
    },
    {
      id: 'image-alt-products',
      title: 'Attributs ALT manquants sur les galeries produits',
      category: 'Balises & Catalogue',
      severity: 'ameliorer',
      impact: 'Moyen',
      summary: '68 photos haute résolution portent des noms génériques (IMG_4821.jpg) sans texte alternatif descriptif.',
      recommendation:
        'Générez automatiquement des attributs ALT intégrant le nom du produit, la matière et la région (ex. "Tapis Beni Ouarain laine naturelle fait main Maroc").',
      affectedPages: 68,
    },
    {
      id: 'delivery-payment-trust',
      title: 'Pages livraison nationale & paiement à la livraison (COD / CMI) bien indexées',
      category: 'SEO Local Maroc',
      severity: 'conforme',
      impact: 'Moyen',
      summary: 'Les pages FAQ livraison Casablanca/Rabat/Marrakech et paiement CMI sont accessibles en 1 clic.',
      recommendation:
        'Conservez ce maillage depuis le pied de page et ajoutez un balisage FAQPage pour capter les requêtes longue traîne.',
      affectedPages: 4,
    },
    {
      id: 'sitemap-https',
      title: 'HTTPS valide, certificat TLS 1.3 et sitemap XML produit synchronisé',
      category: 'Architecture & Maillage',
      severity: 'conforme',
      impact: 'Faible',
      summary: 'Aucune redirection en chaîne détectée sur le domaine canonique www.atlasartisanat.ma.',
      recommendation: 'Maintenez la soumission automatique du sitemap_products_1.xml dans Search Console.',
      affectedPages: 0,
    },
  ];

  const electroChecks: SeoCheckItem[] = [
    {
      id: 'duplicate-manufacturer',
      title: 'Descriptions fabricants dupliquées sur les fiches smartphones & TV',
      category: 'Balises & Catalogue',
      severity: 'critique',
      impact: 'Élevé',
      summary: '91 fiches reprennent mot pour mot la fiche technique constructeur déjà indexée sur 12 sites marocains.',
      recommendation:
        'Rédigez un bloc éditorial unique de 150 mots par produit prioritaire : garantie Maroc, compatibilité électrique, disponibilité retrait Casablanca.',
      affectedPages: 91,
    },
    {
      id: 'out-of-stock-404',
      title: 'Produits en rupture redirigés en 404 au lieu de conserver la fiche',
      category: 'Architecture & Maillage',
      severity: 'critique',
      impact: 'Élevé',
      summary: '27 anciennes références génèrent encore du trafic organique mais renvoient une erreur 404.',
      recommendation:
        'Conservez les fiches en rupture temporaire avec le statut OutOfStock et proposez 3 modèles équivalents en stock au Maroc.',
      affectedPages: 27,
    },
    {
      id: 'local-business-schema',
      title: 'Balisage LocalBusiness manquant pour les showrooms Casablanca & Rabat',
      category: 'SEO Local Maroc',
      severity: 'ameliorer',
      impact: 'Moyen',
      summary: 'Les pages magasins n’exposent pas les horaires ni les coordonnées géographiques structurées.',
      recommendation:
        'Ajoutez le schéma ElectronicsStore avec adresse exacte, téléphone marocain (+212) et lien Google Business Profile.',
      affectedPages: 3,
    },
    {
      id: 'schema-product-reviews',
      title: 'Schema Product et AggregateRating actifs sur 88 % du catalogue',
      category: 'Données structurées',
      severity: 'conforme',
      impact: 'Élevé',
      summary: 'Les prix en MAD et les avis clients apparaissent correctement dans les SERP Google.co.ma.',
      recommendation: 'Étendez le balisage aux 12 % de nouveaux accessoires ajoutés ce mois-ci.',
      affectedPages: 14,
    },
    {
      id: 'meta-titles-price',
      title: 'Balises Title optimisées avec intention prix Maroc',
      category: 'Balises & Catalogue',
      severity: 'conforme',
      impact: 'Moyen',
      summary: 'Les titres produits incluent la marque, le modèle et la mention « Prix Maroc » sous 60 caractères.',
      recommendation: 'Poursuivez l’A/B testing sur le CTR des catégories PC portables et climatiseurs.',
      affectedPages: 0,
    },
  ];

  const koutoubiaChecks: SeoCheckItem[] = [
    {
      id: 'mobile-cls-banner',
      title: 'Décalage de mise en page (CLS) dû aux bannières promotionnelles',
      category: 'Balises & Catalogue',
      severity: 'ameliorer',
      impact: 'Élevé',
      summary: 'Le bandeau livraison offerte dès 350 MAD repousse le H1 après chargement sur mobile.',
      recommendation:
        'Réservez une hauteur fixe en CSS pour la barre d’annonce et préchargez la police d’affichage principale.',
      affectedPages: 56,
    },
    {
      id: 'blog-to-product-links',
      title: 'Maillage interne insuffisant entre les guides beauté et les fiches produits',
      category: 'Architecture & Maillage',
      severity: 'ameliorer',
      impact: 'Moyen',
      summary: '14 articles de blog informatifs (routine huile d’argan) ne contiennent aucun lien contextuel vers le catalogue.',
      recommendation:
        'Insérez 2 à 3 ancres descriptives vers les fiches produits phares et les coffrets cadeaux.',
      affectedPages: 14,
    },
    {
      id: 'schema-product-ok',
      title: 'Balisage JSON-LD Product, Offer (MAD) et BreadcrumbList conforme',
      category: 'Données structurées',
      severity: 'conforme',
      impact: 'Élevé',
      summary: '100 % des fiches cosmétiques passent le test des résultats enrichis sans avertissement bloquant.',
      recommendation: 'Ajoutez la propriété brand et GTIN sur les nouvelles gammes certifiées ONSSA.',
      affectedPages: 0,
    },
    {
      id: 'hreflang-bilingual',
      title: 'Version FR-MA / AR-MA et ciblage géographique Maroc configurés',
      category: 'SEO Local Maroc',
      severity: 'conforme',
      impact: 'Élevé',
      summary: 'Les balises hreflang sont symétriques et sans erreurs de code langue.',
      recommendation: 'Ajoutez des méta-descriptions dédiées en arabe pour les 10 best-sellers.',
      affectedPages: 0,
    },
  ];

  return {
    'atlasartisanat.ma': {
      url: 'https://www.atlasartisanat.ma',
      domain: 'atlasartisanat.ma',
      storeName: 'Atlas Artisanat Maroc',
      platform: 'Shopify',
      marketSummary: 'Shopify · Marché Maroc (MAD / FR-AR)',
      auditedAtIso: '2026-11-28T14:20:00Z',
      auditedAtLabel: '28 nov. 2026 à 14:20',
      seoScore: 76,
      seoPillars: [
        { id: 'catalog', label: 'Balises & Catalogue', score: 79, passed: 15, total: 19 },
        { id: 'schema', label: 'Données structurées MAD', score: 62, passed: 5, total: 8 },
        { id: 'arch', label: 'Architecture & Maillage', score: 84, passed: 11, total: 13 },
        { id: 'local', label: 'SEO Local Maroc', score: 74, passed: 6, total: 8 },
      ],
      seoChecks: atlasChecks,
      pageSpeed: {
        mobile: {
          performanceScore: 64,
          accessibilityScore: 88,
          bestPracticesScore: 92,
          seoTechnicalScore: 84,
          vitals: buildVitals(3.4, 245, 0.14, 2.2, 740),
          opportunities: [
            {
              id: 'webp-hero',
              title: 'Convertir les visuels tapis haute résolution en WebP / AVIF',
              savingsDisplay: '-1,45 s',
              savingsMs: 1450,
              priority: 'Haute',
              detail: '7 images produits dépassent 850 Ko sur la page d’accueil et les collections phares.',
            },
            {
              id: 'third-party-scripts',
              title: 'Différer les scripts tiers (Pixel Meta, widget WhatsApp Business)',
              savingsDisplay: '-680 ms',
              savingsMs: 680,
              priority: 'Haute',
              detail: 'Le widget de chat WhatsApp bloque le thread principal pendant le chargement 4G.',
            },
            {
              id: 'unused-css',
              title: 'Supprimer le CSS inutilisé du thème Shopify sur mobile',
              savingsDisplay: '-310 ms',
              savingsMs: 310,
              priority: 'Moyenne',
              detail: '142 Ko de feuilles de styles d’anciennes applications désinstallées restent chargés.',
            },
            {
              id: 'font-preload',
              title: 'Précharger les polices d’affichage et activer font-display: swap',
              savingsDisplay: '-190 ms',
              savingsMs: 190,
              priority: 'Basse',
              detail: 'Réduit le décalage visuel (CLS) sur les titres de collections.',
            },
          ],
        },
        desktop: {
          performanceScore: 89,
          accessibilityScore: 91,
          bestPracticesScore: 96,
          seoTechnicalScore: 88,
          vitals: buildVitals(1.6, 95, 0.04, 1.1, 410),
          opportunities: [
            {
              id: 'webp-hero-d',
              title: 'Activer le chargement différé (lazy-loading) sous la ligne de flottaison',
              savingsDisplay: '-420 ms',
              savingsMs: 420,
              priority: 'Moyenne',
              detail: 'Les carrousels produits secondaires se chargent immédiatement au premier rendu.',
            },
            {
              id: 'third-party-d',
              title: 'Charger les balises marketing via chargement différé après interaction',
              savingsDisplay: '-240 ms',
              savingsMs: 240,
              priority: 'Basse',
              detail: 'Libère la bande passante initiale sur les connexions ADSL et Fibre Maroc.',
            },
          ],
        },
      },
      searchConsole: {
        propertyDomain: 'sc-domain:atlasartisanat.ma',
        indexedPages: 348,
        excludedPages: 94,
        clicksDeltaPct: 18.4,
        impressionsDeltaPct: 24.1,
        ctrDeltaPts: -0.2,
        positionDelta: -1.4,
        daily28d: buildDailySeries28d(101, 215, 0.041),
        topQueries28d: [
          { query: 'tapis berbère beni ouarain prix maroc', clicks: 1240, impressions: 18900, ctr: 6.56, position: 2.8, intent: 'Transactionnelle' },
          { query: 'pouf cuir marrakech livraison casablanca', clicks: 915, impressions: 16400, ctr: 5.58, position: 4.1, intent: 'Transactionnelle' },
          { query: 'décoration artisanale marocaine salon', clicks: 780, impressions: 24200, ctr: 3.22, position: 6.4, intent: 'Commerciale' },
          { query: 'atlas artisanat maroc', clicks: 690, impressions: 3200, ctr: 21.56, position: 1.2, intent: 'Marque' },
          { query: 'lanterne laiton fès boutique en ligne', clicks: 540, impressions: 14100, ctr: 3.83, position: 5.7, intent: 'Transactionnelle' },
          { query: 'céramique safi service table maroc', clicks: 465, impressions: 13800, ctr: 3.37, position: 7.2, intent: 'Commerciale' },
        ],
        topPages28d: [
          { path: '/collections/tapis-berberes', clicks: 1860, impressions: 34200, ctr: 5.44, position: 3.6 },
          { path: '/produits/tapis-beni-ouarain-laine-naturelle', clicks: 1120, impressions: 17900, ctr: 6.26, position: 2.9 },
          { path: '/collections/poufs-cuir-marrakech', clicks: 940, impressions: 19600, ctr: 4.80, position: 4.5 },
          { path: '/collections/luminaires-laiton', clicks: 685, impressions: 18400, ctr: 3.72, position: 6.1 },
          { path: '/pages/livraison-maroc-paiement-cmi', clicks: 410, impressions: 8200, ctr: 5.00, position: 4.8 },
        ],
      },
    },

    'electrocasablanca.ma': {
      url: 'https://www.electrocasablanca.ma',
      domain: 'electrocasablanca.ma',
      storeName: 'Électro Casablanca',
      platform: 'WooCommerce',
      marketSummary: 'WooCommerce · Marché Maroc (MAD / FR)',
      auditedAtIso: '2026-11-28T14:20:00Z',
      auditedAtLabel: '28 nov. 2026 à 14:20',
      seoScore: 68,
      seoPillars: [
        { id: 'catalog', label: 'Balises & Catalogue', score: 61, passed: 11, total: 18 },
        { id: 'schema', label: 'Données structurées MAD', score: 85, passed: 7, total: 8 },
        { id: 'arch', label: 'Architecture & Maillage', score: 64, passed: 8, total: 13 },
        { id: 'local', label: 'SEO Local Maroc', score: 71, passed: 5, total: 7 },
      ],
      seoChecks: electroChecks,
      pageSpeed: {
        mobile: {
          performanceScore: 52,
          accessibilityScore: 81,
          bestPracticesScore: 84,
          seoTechnicalScore: 79,
          vitals: buildVitals(4.2, 340, 0.19, 2.7, 1180),
          opportunities: [
            {
              id: 'ttfb-woo',
              title: 'Activer le cache page serveur (Redis + CDN Cloudflare) pour WooCommerce',
              savingsDisplay: '-1,90 s',
              savingsMs: 1900,
              priority: 'Haute',
              detail: 'Le serveur met 1,18 s à générer le HTML des pages catégories à fort catalogue.',
            },
            {
              id: 'js-sliders',
              title: 'Alléger les scripts de carrousels promotions et comparateur produits',
              savingsDisplay: '-820 ms',
              savingsMs: 820,
              priority: 'Haute',
              detail: '380 Ko de JavaScript synchrone retardent l’interactivité sur smartphone Android.',
            },
            {
              id: 'img-compression',
              title: 'Redimensionner les vignettes produits (actuellement 2000px pour un cadre 320px)',
              savingsDisplay: '-540 ms',
              savingsMs: 540,
              priority: 'Moyenne',
              detail: 'Économie estimée de 2,4 Mo par page catégorie sur réseau mobile.',
            },
          ],
        },
        desktop: {
          performanceScore: 79,
          accessibilityScore: 85,
          bestPracticesScore: 89,
          seoTechnicalScore: 82,
          vitals: buildVitals(2.1, 145, 0.08, 1.4, 640),
          opportunities: [
            {
              id: 'ttfb-woo-d',
              title: 'Optimiser les requêtes SQL de filtrage par marque et tranche de prix MAD',
              savingsDisplay: '-520 ms',
              savingsMs: 520,
              priority: 'Haute',
              detail: 'Indexation manquante sur les métadonnées de stock WooCommerce.',
            },
            {
              id: 'cache-assets-d',
              title: 'Définir des en-têtes Cache-Control immuables sur les assets statiques',
              savingsDisplay: '-210 ms',
              savingsMs: 210,
              priority: 'Basse',
              detail: 'Améliore les visites répétées des clients comparant plusieurs références.',
            },
          ],
        },
      },
      searchConsole: {
        propertyDomain: 'https://www.electrocasablanca.ma/',
        indexedPages: 1420,
        excludedPages: 385,
        clicksDeltaPct: 9.2,
        impressionsDeltaPct: 16.8,
        ctrDeltaPts: -0.4,
        positionDelta: 0.6,
        daily28d: buildDailySeries28d(202, 540, 0.036),
        topQueries28d: [
          { query: 'pc portable prix maroc casablanca', clicks: 2890, impressions: 64200, ctr: 4.50, position: 4.9, intent: 'Transactionnelle' },
          { query: 'machine à laver samsung prix maroc', clicks: 2140, impressions: 51800, ctr: 4.13, position: 5.3, intent: 'Transactionnelle' },
          { query: 'tv 4k smart 55 pouces maroc', clicks: 1760, impressions: 48900, ctr: 3.60, position: 6.1, intent: 'Commerciale' },
          { query: 'electro casablanca', clicks: 1620, impressions: 6100, ctr: 26.56, position: 1.1, intent: 'Marque' },
          { query: 'climatiseur inverter 12000 btu maroc', clicks: 1290, impressions: 39400, ctr: 3.27, position: 7.4, intent: 'Transactionnelle' },
          { query: 'réfrigérateur no frost prix maroc', clicks: 980, impressions: 33200, ctr: 2.95, position: 8.2, intent: 'Commerciale' },
        ],
        topPages28d: [
          { path: '/categorie/pc-portables-maroc', clicks: 3920, impressions: 88400, ctr: 4.43, position: 4.7 },
          { path: '/categorie/electromenager-lavage', clicks: 2740, impressions: 67200, ctr: 4.08, position: 5.2 },
          { path: '/categorie/televiseurs-smart-tv', clicks: 2110, impressions: 59800, ctr: 3.53, position: 6.0 },
          { path: '/magasins/showroom-maarif-casablanca', clicks: 1380, impressions: 18400, ctr: 7.50, position: 2.4 },
          { path: '/promotions/soldes-high-tech', clicks: 1120, impressions: 34500, ctr: 3.25, position: 6.9 },
        ],
      },
    },

    'koutoubiabeauty.ma': {
      url: 'https://www.koutoubiabeauty.ma',
      domain: 'koutoubiabeauty.ma',
      storeName: 'Koutoubia Beauty Lab',
      platform: 'YouCan',
      marketSummary: 'YouCan · Marché Maroc (MAD / FR-AR)',
      auditedAtIso: '2026-11-28T14:20:00Z',
      auditedAtLabel: '28 nov. 2026 à 14:20',
      seoScore: 87,
      seoPillars: [
        { id: 'catalog', label: 'Balises & Catalogue', score: 86, passed: 16, total: 19 },
        { id: 'schema', label: 'Données structurées MAD', score: 94, passed: 8, total: 8 },
        { id: 'arch', label: 'Architecture & Maillage', score: 80, passed: 10, total: 13 },
        { id: 'local', label: 'SEO Local Maroc', score: 90, passed: 7, total: 8 },
      ],
      seoChecks: koutoubiaChecks,
      pageSpeed: {
        mobile: {
          performanceScore: 81,
          accessibilityScore: 93,
          bestPracticesScore: 95,
          seoTechnicalScore: 92,
          vitals: buildVitals(2.3, 175, 0.12, 1.6, 560),
          opportunities: [
            {
              id: 'cls-topbar',
              title: 'Stabiliser la hauteur de la bannière promo livraison gratuite',
              savingsDisplay: '-0,09 CLS',
              savingsMs: 280,
              priority: 'Moyenne',
              detail: 'Un rendu différé de la barre d’annonce provoque un léger saut vertical sur mobile.',
            },
            {
              id: 'tiktok-pixel',
              title: 'Différer le chargement du pixel TikTok & Snapchat après le premier rendu',
              savingsDisplay: '-390 ms',
              savingsMs: 390,
              priority: 'Moyenne',
              detail: 'Libère le thread principal lors de l’ouverture des fiches sérums et huiles.',
            },
          ],
        },
        desktop: {
          performanceScore: 95,
          accessibilityScore: 96,
          bestPracticesScore: 98,
          seoTechnicalScore: 95,
          vitals: buildVitals(1.2, 72, 0.03, 0.9, 320),
          opportunities: [
            {
              id: 'preload-hero-k',
              title: 'Ajouter fetchpriority="high" sur le visuel principal de la page d’accueil',
              savingsDisplay: '-140 ms',
              savingsMs: 140,
              priority: 'Basse',
              detail: 'Accélère encore l’affichage de la campagne saisonnière sur grand écran.',
            },
          ],
        },
      },
      searchConsole: {
        propertyDomain: 'sc-domain:koutoubiabeauty.ma',
        indexedPages: 214,
        excludedPages: 28,
        clicksDeltaPct: 31.6,
        impressionsDeltaPct: 28.4,
        ctrDeltaPts: 0.6,
        positionDelta: -2.1,
        daily28d: buildDailySeries28d(303, 310, 0.052),
        topQueries28d: [
          { query: "huile d'argan bio certifiée prix maroc", clicks: 1680, impressions: 22400, ctr: 7.50, position: 2.1, intent: 'Transactionnelle' },
          { query: 'sérum figue de barbarie maroc', clicks: 1310, impressions: 19800, ctr: 6.62, position: 2.7, intent: 'Transactionnelle' },
          { query: 'savon noir beldi eucalyptus naturel', clicks: 980, impressions: 17500, ctr: 5.60, position: 3.4, intent: 'Commerciale' },
          { query: 'koutoubia beauty', clicks: 890, impressions: 3100, ctr: 28.71, position: 1.0, intent: 'Marque' },
          { query: 'coffret hammam marocain cadeau rabat', clicks: 640, impressions: 13600, ctr: 4.71, position: 4.2, intent: 'Transactionnelle' },
        ],
        topPages28d: [
          { path: '/produits/huile-argan-bio-premiere-pression', clicks: 2140, impressions: 29100, ctr: 7.35, position: 2.2 },
          { path: '/produits/serum-pepins-figue-de-barbarie', clicks: 1560, impressions: 24300, ctr: 6.42, position: 2.8 },
          { path: '/collections/rituel-hammam-marocain', clicks: 1180, impressions: 21900, ctr: 5.39, position: 3.6 },
          { path: '/collections/coffrets-cadeaux-bio', clicks: 790, impressions: 16200, ctr: 4.88, position: 4.1 },
        ],
      },
    },
  };
}

const PRESET_REPORT_MAP = buildPresetReports();

export function generateAuditReport(normalizedUrl: string): AuditReport {
  const validation = validateAndNormalizeUrl(normalizedUrl);
  const domain = validation.domain ?? 'boutique.ma';
  const cleanUrl = validation.normalizedUrl ?? `https://${domain}`;

  if (PRESET_REPORT_MAP[domain]) {
    return {
      ...PRESET_REPORT_MAP[domain],
      url: cleanUrl,
    };
  }

  const seed = hashString(domain);
  const rand = createSeededRandom(seed);
  const platforms: AuditReport['platform'][] = ['Shopify', 'WooCommerce', 'YouCan', 'PrestaShop'];
  const platform = platforms[seed % platforms.length];
  const storeName = formatDomainToStoreName(domain);

  const pCatalog = Math.round(58 + rand() * 34);
  const pSchema = Math.round(48 + rand() * 44);
  const pArch = Math.round(60 + rand() * 32);
  const pLocal = Math.round(52 + rand() * 40);
  const seoScore = Math.round((pCatalog + pSchema + pArch + pLocal) / 4);

  const mobilePerf = Math.round(48 + rand() * 38);
  const desktopPerf = Math.min(98, mobilePerf + Math.round(14 + rand() * 14));

  const mLcp = Number((4.4 - (mobilePerf - 45) * 0.05).toFixed(1));
  const mInp = Math.round(360 - (mobilePerf - 45) * 4.5);
  const mCls = Number((0.22 - (mobilePerf - 45) * 0.003).toFixed(2));
  const mFcp = Number((2.9 - (mobilePerf - 45) * 0.032).toFixed(1));
  const mTtfb = Math.round(1150 - (mobilePerf - 45) * 14);

  const dLcp = Number(Math.max(1.0, mLcp * 0.48).toFixed(1));
  const dInp = Math.max(65, Math.round(mInp * 0.42));
  const dCls = Number(Math.max(0.02, mCls * 0.35).toFixed(2));
  const dFcp = Number(Math.max(0.7, mFcp * 0.5).toFixed(1));
  const dTtfb = Math.max(260, Math.round(mTtfb * 0.52));

  const affectedSchema = Math.round(16 + rand() * 45);
  const affectedAlt = Math.round(24 + rand() * 70);
  const affectedFilters = Math.round(40 + rand() * 110);

  const customChecks: SeoCheckItem[] = [
    {
      id: `${domain}-schema`,
      title: 'Données structurées Product et devise MAD à compléter',
      category: 'Données structurées',
      severity: pSchema < 70 ? 'critique' : 'ameliorer',
      impact: 'Élevé',
      summary: `${affectedSchema} fiches produits sur ${domain} manquent de propriétés Offer (priceCurrency: "MAD") ou d’avis structurés.`,
      recommendation:
        'Ajoutez un bloc JSON-LD Product complet incluant la devise MAD, le stock temps réel et les délais de livraison au Maroc.',
      affectedPages: affectedSchema,
      snippet: '"offers": { "@type": "Offer", "priceCurrency": "MAD", "availability": "https://schema.org/InStock" }',
    },
    {
      id: `${domain}-hreflang`,
      title: 'Ciblage linguistique Maroc (fr-MA / ar-MA) non déclaré',
      category: 'SEO Local Maroc',
      severity: pLocal < 72 ? 'critique' : 'ameliorer',
      impact: 'Élevé',
      summary: `Le domaine ${domain} ne spécifie pas explicitement les variantes régionales pour Google.co.ma.`,
      recommendation:
        'Déclarez les balises hreflang fr-MA (et ar-MA si applicable) et enrichissez les pages livraison Casablanca, Rabat, Tanger et Marrakech.',
      affectedPages: Math.round(8 + rand() * 18),
    },
    {
      id: `${domain}-canonical`,
      title: 'URLs de tri et pagination sans consolidation canonique',
      category: 'Architecture & Maillage',
      severity: pArch < 75 ? 'ameliorer' : 'conforme',
      impact: 'Moyen',
      summary: `${affectedFilters} URLs paramétrées (?page=, ?price=) consomment inutilement le budget de crawl.`,
      recommendation:
        'Appliquez une balise rel="canonical" vers la catégorie racine sur les filtres combinés et maintenez un sitemap XML propre.',
      affectedPages: affectedFilters,
    },
    {
      id: `${domain}-alt`,
      title: 'Optimisation des balises ALT et noms de fichiers images catalogue',
      category: 'Balises & Catalogue',
      severity: pCatalog < 78 ? 'ameliorer' : 'conforme',
      impact: 'Moyen',
      summary: `${affectedAlt} images produits utilisent des noms de fichiers par défaut sans mots-clés descriptifs.`,
      recommendation:
        'Nommez les visuels produits selon le modèle « produit-marque-maroc.webp » et renseignez l’attribut ALT.',
      affectedPages: affectedAlt,
    },
    {
      id: `${domain}-https`,
      title: 'Protocole HTTPS actif et redirection canonique vérifiée',
      category: 'Architecture & Maillage',
      severity: 'conforme',
      impact: 'Faible',
      summary: `${cleanUrl} sert un certificat SSL valide sans contenu mixte sur le parcours panier.`,
      recommendation: 'Conservez l’en-tête HSTS et surveillez les certificats lors des renouvellements.',
      affectedPages: 0,
    },
  ];

  const baseClicks = Math.round(140 + rand() * 280);
  const avgCtr = 0.032 + rand() * 0.025;
  const slugBase = domain.split('.')[0].replace(/[^a-z0-9]/gi, ' ').trim();

  const customQueries: GscQueryRow[] = [
    {
      query: `${slugBase} maroc`,
      clicks: Math.round(baseClicks * 3.8),
      impressions: Math.round(baseClicks * 24),
      ctr: 15.83,
      position: 1.4,
      intent: 'Marque',
    },
    {
      query: `acheter ${slugBase} prix maroc`,
      clicks: Math.round(baseClicks * 3.1),
      impressions: Math.round(baseClicks * 68),
      ctr: 4.56,
      position: 3.9,
      intent: 'Transactionnelle',
    },
    {
      query: `boutique ${slugBase} livraison casablanca`,
      clicks: Math.round(baseClicks * 2.4),
      impressions: Math.round(baseClicks * 59),
      ctr: 4.07,
      position: 5.1,
      intent: 'Transactionnelle',
    },
    {
      query: `meilleur ${slugBase} en ligne maroc`,
      clicks: Math.round(baseClicks * 1.9),
      impressions: Math.round(baseClicks * 57),
      ctr: 3.33,
      position: 6.4,
      intent: 'Commerciale',
    },
    {
      query: `${slugBase} paiement à la livraison maroc`,
      clicks: Math.round(baseClicks * 1.4),
      impressions: Math.round(baseClicks * 38),
      ctr: 3.68,
      position: 5.8,
      intent: 'Transactionnelle',
    },
  ];

  const customPages: GscPageRow[] = [
    {
      path: '/',
      clicks: Math.round(baseClicks * 4.2),
      impressions: Math.round(baseClicks * 82),
      ctr: 5.12,
      position: 3.2,
    },
    {
      path: '/collections/meilleures-ventes',
      clicks: Math.round(baseClicks * 3.1),
      impressions: Math.round(baseClicks * 74),
      ctr: 4.19,
      position: 4.6,
    },
    {
      path: '/collections/nouveautes-maroc',
      clicks: Math.round(baseClicks * 2.1),
      impressions: Math.round(baseClicks * 56),
      ctr: 3.75,
      position: 5.4,
    },
    {
      path: '/pages/livraison-et-paiement-maroc',
      clicks: Math.round(baseClicks * 1.1),
      impressions: Math.round(baseClicks * 26),
      ctr: 4.23,
      position: 4.9,
    },
  ];

  const mobileProfile: PageSpeedProfile = {
    performanceScore: mobilePerf,
    accessibilityScore: Math.min(96, mobilePerf + 18),
    bestPracticesScore: Math.min(98, mobilePerf + 22),
    seoTechnicalScore: Math.min(96, seoScore + 6),
    vitals: buildVitals(mLcp, mInp, mCls, mFcp, mTtfb),
    opportunities: [
      {
        id: 'opt-webp',
        title: 'Servir les images produits au format WebP / AVIF adapté au mobile',
        savingsDisplay: '-1,25 s',
        savingsMs: 1250,
        priority: 'Haute',
        detail: `Compressez les visuels du catalogue ${storeName} pour les connexions 4G Maroc.`,
      },
      {
        id: 'opt-scripts',
        title: 'Différer les scripts tiers (chat WhatsApp, pixels publicitaires)',
        savingsDisplay: '-610 ms',
        savingsMs: 610,
        priority: 'Haute',
        detail: 'Réduit le temps de blocage du thread principal avant le premier clic.',
      },
      {
        id: 'opt-cache',
        title: 'Activer la mise en cache navigateur et CDN edge Afrique du Nord / Europe',
        savingsDisplay: '-340 ms',
        savingsMs: 340,
        priority: 'Moyenne',
        detail: 'Améliore le TTFB pour les visiteurs depuis Casablanca, Rabat et Tanger.',
      },
    ],
  };

  const desktopProfile: PageSpeedProfile = {
    performanceScore: desktopPerf,
    accessibilityScore: Math.min(98, mobilePerf + 21),
    bestPracticesScore: Math.min(99, mobilePerf + 24),
    seoTechnicalScore: Math.min(97, seoScore + 8),
    vitals: buildVitals(dLcp, dInp, dCls, dFcp, dTtfb),
    opportunities: [
      {
        id: 'opt-lazy-d',
        title: 'Différer les carrousels images sous la ligne de flottaison',
        savingsDisplay: '-360 ms',
        savingsMs: 360,
        priority: 'Moyenne',
        detail: 'Accélère l’affichage complet des pages catégories à fort volume.',
      },
      {
        id: 'opt-fonts-d',
        title: 'Précharger les polices locales en format WOFF2',
        savingsDisplay: '-150 ms',
        savingsMs: 150,
        priority: 'Basse',
        detail: 'Élimine le scintillement de texte lors du chargement initial.',
      },
    ],
  };

  return {
    url: cleanUrl,
    domain,
    storeName,
    platform,
    marketSummary: `${platform} · Marché Maroc (MAD / FR-AR)`,
    auditedAtIso: '2026-11-28T14:20:00Z',
    auditedAtLabel: '28 nov. 2026 à 14:20',
    seoScore,
    seoPillars: [
      { id: 'catalog', label: 'Balises & Catalogue', score: pCatalog, passed: Math.round((pCatalog / 100) * 18), total: 18 },
      { id: 'schema', label: 'Données structurées MAD', score: pSchema, passed: Math.round((pSchema / 100) * 8), total: 8 },
      { id: 'arch', label: 'Architecture & Maillage', score: pArch, passed: Math.round((pArch / 100) * 13), total: 13 },
      { id: 'local', label: 'SEO Local Maroc', score: pLocal, passed: Math.round((pLocal / 100) * 8), total: 8 },
    ],
    seoChecks: customChecks,
    pageSpeed: {
      mobile: mobileProfile,
      desktop: desktopProfile,
    },
    searchConsole: {
      propertyDomain: `sc-domain:${domain}`,
      indexedPages: Math.round(180 + rand() * 640),
      excludedPages: Math.round(25 + rand() * 120),
      clicksDeltaPct: Number((6 + rand() * 22).toFixed(1)),
      impressionsDeltaPct: Number((10 + rand() * 25).toFixed(1)),
      ctrDeltaPts: Number((-0.3 + rand() * 0.9).toFixed(1)),
      positionDelta: Number((-1.8 + rand() * 2.2).toFixed(1)),
      daily28d: buildDailySeries28d(seed, baseClicks, avgCtr),
      topQueries28d: customQueries,
      topPages28d: customPages,
    },
  };
}

export function filterSeoChecks(
  checks: SeoCheckItem[],
  severityFilter: 'tous' | CheckSeverity,
  searchTerm: string,
): SeoCheckItem[] {
  const normalizedQuery = searchTerm.trim().toLowerCase();
  return checks.filter((item) => {
    if (severityFilter !== 'tous' && item.severity !== severityFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      item.title.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery) ||
      item.summary.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function getSearchConsoleSnapshot(
  data: SearchConsoleData,
  period: GscPeriod,
): SearchConsoleSnapshot {
  const factor = period === '7d' ? 0.27 : period === '90d' ? 3.12 : 1;
  const periodLabel =
    period === '7d'
      ? '7 derniers jours'
      : period === '90d'
        ? '3 derniers mois'
        : '28 derniers jours';

  let dailySeries: GscDailyPoint[];
  if (period === '7d') {
    dailySeries = data.daily28d.slice(-7);
  } else if (period === '90d') {
    // Aggregate into 12 weekly points spanning 3 months
    dailySeries = Array.from({ length: 12 }, (_, idx) => {
      const sample = data.daily28d[(idx * 2) % data.daily28d.length];
      const trend = 0.84 + (idx / 11) * 0.24;
      return {
        dateLabel: `S${idx + 1}`,
        clicks: Math.round(sample.clicks * 7 * trend),
        impressions: Math.round(sample.impressions * 7 * trend),
      };
    });
  } else {
    dailySeries = data.daily28d;
  }

  const totalClicks = dailySeries.reduce((acc, p) => acc + p.clicks, 0);
  const totalImpressions = dailySeries.reduce((acc, p) => acc + p.impressions, 0);
  const averageCtr = totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0;

  const queries: GscQueryRow[] = data.topQueries28d.map((row) => {
    const clicks = Math.max(1, Math.round(row.clicks * factor));
    const impressions = Math.max(clicks, Math.round(row.impressions * factor));
    const ctr = Number(((clicks / impressions) * 100).toFixed(2));
    return {
      ...row,
      clicks,
      impressions,
      ctr,
    };
  });

  const pages: GscPageRow[] = data.topPages28d.map((row) => {
    const clicks = Math.max(1, Math.round(row.clicks * factor));
    const impressions = Math.max(clicks, Math.round(row.impressions * factor));
    const ctr = Number(((clicks / impressions) * 100).toFixed(2));
    return {
      ...row,
      clicks,
      impressions,
      ctr,
    };
  });

  const weightedPosSum = queries.reduce((acc, row) => acc + row.position * row.impressions, 0);
  const queryImpressionsSum = queries.reduce((acc, row) => acc + row.impressions, 0);
  const averagePosition =
    queryImpressionsSum > 0 ? Number((weightedPosSum / queryImpressionsSum).toFixed(1)) : 0;

  return {
    period,
    periodLabel,
    totalClicks,
    totalImpressions,
    averageCtr,
    averagePosition,
    clicksDeltaPct: data.clicksDeltaPct,
    impressionsDeltaPct: data.impressionsDeltaPct,
    ctrDeltaPts: data.ctrDeltaPts,
    positionDelta: data.positionDelta,
    dailySeries,
    queries,
    pages,
  };
}

export function buildPdfReportModel(
  report: AuditReport,
  connectedProperty: SimulatedGscProperty | null,
  liveGscAnalytics?: GscLiveAnalytics | null,
): PdfReportModel {
  const gsc28 = getSearchConsoleSnapshot(report.searchConsole, '28d');
  const safeSlug = report.domain.replace(/[^a-z0-9.-]/gi, '-').toLowerCase();

  const totalClicks = liveGscAnalytics ? liveGscAnalytics.totalClicks : gsc28.totalClicks;
  const totalImpressions = liveGscAnalytics
    ? liveGscAnalytics.totalImpressions
    : gsc28.totalImpressions;
  const avgPosition = liveGscAnalytics
    ? liveGscAnalytics.averagePosition
    : gsc28.averagePosition;

  const queriesSource = liveGscAnalytics
    ? liveGscAnalytics.topQueries.slice(0, 10)
    : gsc28.queries.slice(0, 5);

  const gscStatusLine = liveGscAnalytics
    ? `Google Search Console connecté : ${liveGscAnalytics.siteUrl} (${liveGscAnalytics.startDate} au ${liveGscAnalytics.endDate})`
    : connectedProperty
      ? `Google Search Console connecté : ${connectedProperty.propertyUri} (${connectedProperty.accountEmail})`
      : 'Google Search Console : mode démonstration (non connecté)';

  return {
    fileName: `rapport-marocseo-${safeSlug}.pdf`,
    title: `Rapport d'audit SEO — ${report.domain}`,
    subtitle: `${report.storeName} · ${report.marketSummary}`,
    generatedDate: report.auditedAtLabel,
    gscStatusLine,
    overallMetrics: [
      { label: 'Score SEO E-commerce', value: `${report.seoScore} / 100` },
      { label: 'PageSpeed Mobile (4G Maroc)', value: `${report.pageSpeed.mobile.performanceScore} / 100` },
      { label: 'PageSpeed Desktop', value: `${report.pageSpeed.desktop.performanceScore} / 100` },
      { label: 'Clics organiques (28 j)', value: totalClicks.toLocaleString('fr-FR') },
      { label: 'Impressions (28 j)', value: totalImpressions.toLocaleString('fr-FR') },
      { label: 'Position moyenne', value: avgPosition.toFixed(1) },
    ],
    seoHighlights: report.seoChecks.map((check) => ({
      title: check.title,
      severity:
        check.severity === 'critique'
          ? 'Critique'
          : check.severity === 'ameliorer'
            ? 'À améliorer'
            : 'Conforme',
      detail: check.recommendation,
    })),
    vitalsSummary: report.pageSpeed.mobile.vitals.map((mVital, idx) => ({
      metric: `${mVital.id} (${mVital.name})`,
      mobile: mVital.valueDisplay,
      desktop: report.pageSpeed.desktop.vitals[idx]?.valueDisplay ?? '-',
    })),
    topQueries: queriesSource.map((q) => ({
      query: q.query,
      clicks: q.clicks.toLocaleString('fr-FR'),
      impressions: q.impressions.toLocaleString('fr-FR'),
      ctr: `${q.ctr.toFixed(2)} %`,
      position: q.position.toFixed(1),
    })),
  };
}
