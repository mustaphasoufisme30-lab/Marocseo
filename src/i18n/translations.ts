import type {
  CheckSeverity,
  DeviceStrategy,
  GscPeriod,
  SpeedOpportunity,
  SeoCheckItem,
  SeoPillar,
  WebVitalMetric,
} from '../types/audit';
import type { AppRoute } from '../utils/routing';

export type Language = 'fr' | 'ar';
export type TextDirection = 'ltr' | 'rtl';

export const LANGUAGE_STORAGE_KEY = 'marocseo_language';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export function getDirectionForLanguage(lang: Language): TextDirection {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export function normalizeLanguage(raw: string | null | undefined): Language {
  return raw === 'ar' ? 'ar' : 'fr';
}

export function loadStoredLanguage(storage?: StorageLike | null): Language {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return 'fr';
  try {
    return normalizeLanguage(store.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return 'fr';
  }
}

export function saveStoredLanguage(
  lang: Language,
  storage?: StorageLike | null,
): void {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return;
  try {
    store.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function applyDocumentLanguage(
  lang: Language,
  doc?: { documentElement?: { dir: string; lang: string } } | null,
): void {
  const target =
    doc !== undefined ? doc : typeof document !== 'undefined' ? document : null;
  if (!target?.documentElement) return;
  target.documentElement.dir = getDirectionForLanguage(lang);
  target.documentElement.lang = lang;
}

export const translations = {
  fr: {
    brand: {
      homeAria: 'SEO Audit Pro — Accueil',
      namePart1: 'SEO ',
      namePart2: 'Audit',
      namePart3: 'Pro',
    },
    nav: {
      ariaLabel: 'Navigation principale',
      newAudit: 'Nouvel audit',
      seoScore: 'Score SEO',
      speed: 'Vitesse',
      searchConsole: 'Search Console',
      switchLanguageAria: 'Changer la langue',
      versionPro: 'Version PRO',
      upgradePro: 'Passer Pro',
      gscConnected: 'Search Console connectée',
      gscConnectLabel: 'Google Search Console',
      gscConnectAria: 'Connecter Google Search Console',
      gscConnecting: 'Connexion…',
      gscConnectingTitle:
        'Connexion en cours — cliquez pour relancer la fenêtre Google',
      gscDisconnect: 'Déconnecter',
      gscDisconnectAria: 'Déconnecter Google Search Console',
    },
    hero: {
      titlePrefix: "L'audit SEO & Vitesse pensé pour le ",
      titleHighlightMain: 'E-commerce',
      titleHighlightSuffix: '',
      subtitle:
        'Analysez vos balises produit, votre ciblage multilingue FR/AR, la vitesse Mobile 4G et vos performances Google Search Console en un seul tableau de bord.',
      inputLabel: 'URL de la boutique en ligne à auditer',
      inputPlaceholder: 'https://www.votre-boutique.com',
      clearUrlAria: 'Effacer et remplacer le domaine',
      submitButton: "Lancer l'audit",
      auditingButton: 'Analyse en cours…',
      proLockedHint:
        "Mode aperçu : activez le mode Pro pour activer le bouton « Lancer l'audit » et analyser vos boutiques.",
      proUnlockCta: 'Activer le mode Pro',
      progressSteps: [
        'Exploration HTML, balises & FR/AR',
        'Mesure Google PageSpeed Mobile 4G',
        'Calcul du score SEO & recommandations',
      ],
      stepCounter: (current: number, total: number) => `Étape ${current}/${total}`,
      capCurrency: 'Schema Product & Devises ISO',
      capBilingual: 'Ciblage FR/AR',
      capMobile: 'Vitesse Mobile 4G',
      testStoreLabel: 'Boutique de test :',
    },
    results: {
      auditedOn: 'Audité le',
      changeDomain: 'Changer de domaine',
      refreshAudit: 'Actualiser',
      refreshingAudit: 'Actualisation…',
      downloadPdf: 'Télécharger le rapport PDF',
      pdfDownloaded: (fileName: string) => `Rapport téléchargé : ${fileName}`,
      pdfError: 'Impossible de générer le rapport PDF.',
      tabsAria: "Sections des résultats de l'audit",
      tabSeo: 'Score SEO E-commerce',
      tabSpeed: 'Vitesse (PageSpeed)',
      tabGsc: 'Données Search Console',
      badgeBlocked: 'Bloqué',
      badgeConnected: 'Connectée',
      badgePreview: 'Aperçu',
      closeNotice: 'Fermer',
      loadingAuditAria: "Chargement des résultats de l'audit",
      gscConnectedNotice: 'Google Search Console connectée.',
      gscDisconnectedNotice: 'Google Search Console déconnectée.',
      proUnlockedNotice: 'Clé valide, accès débloqué',
      historyClearedNotice: (domain: string) =>
        `Historique SEO effacé pour ${domain}.`,
      sourceLiveHtmlLivePsi:
        'HTML réel + Google PageSpeed Insights v5 (strategy=mobile) analysés en direct.',
      sourceLiveHtmlErrorPsi:
        'HTML réel analysé · Erreur lors de la mesure PageSpeed Insights.',
      sourceBlockedHtmlLivePsi:
        'Accès HTML bloqué (CORS/WAF) · Google PageSpeed Insights v5 analysé en direct.',
      sourceBlockedHtmlErrorPsi:
        'Accès HTML bloqué (CORS/WAF) · PageSpeed Insights indisponible.',
      retryHtmlSuccess: 'Analyse HTML réussie et score SEO mis à jour.',
      retryHtmlBlocked: 'Accès HTML toujours bloqué par le site cible.',
      psiUpdated: (strategy: DeviceStrategy, score: number) =>
        `PageSpeed Insights (${strategy}) mis à jour : ${score}/100.`,
    },
    proposedFixes: {
      eyebrow: 'Assistant de correction prêt à copier',
      heading: 'Corrections proposées',
      subtitle: (count: number, domain: string) =>
        `${count} correction${count > 1 ? 's' : ''} textuelle${count > 1 ? 's' : ''} prête${count > 1 ? 's' : ''} à appliquer sur ${domain}.`,
      noProblems: 'Aucun problème critique ou à améliorer détecté sur cet audit.',
      problemLabel: 'Problème :',
      correctionCardTitle: 'Correction proposée',
      correctionLabel: 'Correction :',
      copyButton: 'Copier la correction',
      copiedButton: 'Copié !',
      downloadReportButton: 'Télécharger le rapport',
      reportDownloaded: (fileName: string) => `Rapport téléchargé : ${fileName}`,
      actionPlanTitle: "Plan d'action",
      actionPlanSubtitle:
        'Suivez ces 3 étapes simples pour appliquer vos optimisations SEO.',
      stepLabel: (n: number) => `Étape ${n}`,
      actionPlanSteps: [
        {
          title: 'Copie les nouveaux titres',
          detail:
            'Utilise le bouton « Copier la correction » sur chaque titre optimisé (60 caractères max).',
        },
        {
          title: 'Copie les nouvelles descriptions',
          detail:
            'Récupère les meta descriptions (155 caractères max), balises ALT et extraits proposés.',
        },
        {
          title: 'Applique les corrections sur ton site toi-même',
          detail:
            'Colle ces améliorations dans ton CMS (Shopify, WooCommerce, PrestaShop…) puis actualise l’audit.',
        },
      ],
      disclaimer:
        "L'application ne modifie pas ton site. C'est toi qui appliques les corrections.",
    },
    scoreRing: {
      optimal: 'Optimal',
      improve: 'À améliorer',
      critical: 'Critique',
      outOf100: 'sur 100',
      ariaLabel: (label: string, score: number, verdict: string) =>
        `${label} : ${score} sur 100 (${verdict})`,
    },
    seoTab: {
      blockedTitle:
        'Accès HTML bloqué par le site cible malgré le contournement CORS',
      blockedDefaultReason:
        "Le site cible bloque l'accès via les proxys AllOrigins et corsproxy.io (protection pare-feu ou anti-bot).",
      blockedHintPrefix: 'Les analyses ',
      blockedHintSpeed: 'Vitesse (PageSpeed)',
      blockedHintAnd: ' et ',
      blockedHintGsc: 'Données Search Console',
      blockedHintSuffix: ' restent disponibles dans leurs onglets dédiés.',
      retryingHtml: 'Nouvelle tentative…',
      retryHtml: "Réessayer l'analyse HTML",
      liveCrawlPrefix: 'Code HTML récupéré et analysé en direct via ',
      scaleLabel: 'Barème e-commerce (100 points)',
      proxyServer: "Serveur d’audit (/api/fetch-html)",
      proxyAllOrigins: 'api.allorigins.win',
      proxyCodetabs: 'api.codetabs.com (relais de secours)',
      proxyCorsproxy: 'corsproxy.io (relais de secours)',
      globalScoreLabel: 'Score SEO global',
      partialScoreLabel: 'Score partiel (bloqué)',
      pillarsHeading: 'Répartition par pilier e-commerce',
      pillarsSummary: (crit: number, imp: number, ok: number) =>
        `${crit} critique(s) · ${imp} à améliorer · ${ok} conforme(s)`,
      criteriaPassed: (passed: number, total: number) =>
        `${passed} critères validés sur ${total}`,
      filterAria: "Filtrer les points d'audit par gravité",
      filterAll: (n: number) => `Tous (${n})`,
      filterCritical: (n: number) => `Critique (${n})`,
      filterImprove: (n: number) => `À améliorer (${n})`,
      filterPassed: (n: number) => `Conforme (${n})`,
      searchLabel: "Rechercher un point d'audit SEO",
      searchPlaceholder: 'Filtrer (ex. hreflang, schema…)',
      emptyFilter: 'Aucun critère ne correspond à votre filtre actuel.',
      resetFilters: 'Réinitialiser les filtres',
      severityCritical: 'Non conforme',
      severityImprove: 'À améliorer',
      severityPassed: 'Conforme',
      impactPrefix: 'Impact',
      impactValues: {
        Élevé: 'élevé',
        Moyen: 'moyen',
        Faible: 'faible',
      } as Record<string, string>,
      pagesAffected: (count: number) => `${count} pages concernées`,
      pointsUnit: 'pts',
      recommendationHeading: 'Recommandation concrète',
    },
    historyChart: {
      heading: 'Évolution du score SEO',
      subtitlePrefix: 'Historique enregistré localement pour ',
      auditsCount: (n: number) => `${n} audit${n > 1 ? 's' : ''}`,
      bestLabel: 'Meilleur :',
      clearButton: 'Effacer',
      emptyTitle: 'Aucun historique enregistré pour ce domaine',
      emptySubtitle:
        'Lancez un audit ci-dessus pour sauvegarder le score SEO et suivre son évolution au fil du temps.',
      tooltipBlocked: 'Score partiel (accès bloqué)',
      tooltipLive: 'Analyse SEO directe',
      tooltipAt: 'à',
      singlePointPrefix: 'Premier audit enregistré pour ',
      singlePointSuffix:
        '. Relancez un audit après vos optimisations pour visualiser la courbe de progression.',
      chartAria: (domain: string, count: number) =>
        `Graphique linéaire de l'évolution du score SEO pour ${domain} sur ${count} audit(s)`,
    },
    pageSpeedTab: {
      errorHeading: (device: DeviceStrategy) =>
        `Échec de l'appel Google PageSpeed Insights (strategy=${device})`,
      errorFallback:
        'Vérifiez la variable serveur PAGESPEED_API_KEY ou réessayez.',
      retry: 'Réessayer',
      apiLabel: 'API Google PageSpeed Insights v5',
      defaultModeLabel: 'Mode par défaut',
      originCrux: 'Données terrain utilisateurs (CrUX)',
      originLighthouse: 'Mesures de laboratoire (Lighthouse)',
      originDemo: 'Jeu de données de démonstration',
      measuringLive: 'Mesure Google en cours…',
      refreshPsi: 'Actualiser PageSpeed',
      measureLive: (device: DeviceStrategy) => `Mesurer en direct (${device})`,
      scoresHeading: 'Scores Google PageSpeed Insights',
      mobileDesc:
        'Mode Mobile par défaut (strategy=mobile) — priorité au trafic e-commerce Mobile 4G.',
      desktopDesc:
        'Mode Ordinateur de bureau (strategy=desktop) — connexion haut débit / fibre.',
      deviceGroupAria: "Choisir l'appareil pour les mesures PageSpeed",
      mobileLabel: 'Mobile 4G',
      desktopLabel: 'Desktop',
      fetchingMessage: (device: DeviceStrategy) =>
        `Interrogation de l'API Google PageSpeed Insights (strategy=${device})…`,
      gaugePerformance: 'Performance PageSpeed',
      gaugeAccessibility: 'Accessibilité',
      gaugeBestPractices: 'Bonnes pratiques',
      gaugeSeoTech: 'SEO technique',
      cwvHeading: (device: DeviceStrategy) =>
        `Core Web Vitals — LCP, CLS et INP (${device === 'mobile' ? 'Mobile' : 'Desktop'})`,
      cwvSubtitlePrefix: 'Indicateurs officiels Google Page Experience · ',
      statusGood: 'Bon',
      statusImprove: 'À améliorer',
      statusSlow: 'Lent',
      scaleHints: {
        LCP: 'Bon ≤ 2,5 s · À améliorer ≤ 4,0 s · Lent > 4,0 s',
        CLS: 'Bon ≤ 0,10 · À améliorer ≤ 0,25 · Lent > 0,25',
        INP: 'Bon ≤ 200 ms · À améliorer ≤ 500 ms · Lent > 500 ms',
      },
      opportunitiesHeading: "Opportunités d'accélération prioritaires",
      opportunitiesCount: (n: number) => `${n} optimisations identifiées`,
      colOpportunity: 'Opportunité',
      colPriority: 'Priorité',
      colSavings: 'Gain estimé',
      priorities: {
        Haute: 'Haute',
        Moyenne: 'Moyenne',
        Faible: 'Faible',
      } as Record<string, string>,
    },
    gscTab: {
      connectedTitle: 'Search Console connectée',
      selectSiteAria: 'Sélectionner un domaine Google Search Console',
      loadingSites: 'Chargement des domaines...',
      connectingState: 'Connexion...',
      connectingDetail:
        'Finalisation de l’autorisation Google Search Console en cours…',
      noVerifiedSitesOption: 'Aucune propriété trouvée',
      refresh: 'Actualiser',
      refreshDomains: 'Actualiser les domaines',
      refreshingDomains: 'Actualisation...',
      changeDomain: 'Changer de domaine',
      closeDomainSwitcher: 'Fermer',
      domainSwitcherTitle: 'Changer le domaine Search Console connecté',
      domainSwitcherSubtitle:
        'Sélectionnez un domaine de votre liste, actualisez pour détecter un nouveau domaine validé sur Google Search Console, ou connectez directement une propriété vérifiée.',
      filterDomainsPlaceholder: 'Rechercher un domaine dans la liste…',
      domainsCount: (n: number) => `${n} domaine${n > 1 ? 's' : ''} vérifié${n > 1 ? 's' : ''}`,
      activeDomainBadge: 'Connecté',
      newDomainBadge: 'Nouveau',
      selectThisDomain: 'Afficher',
      manualDomainHeading: 'Connecter un autre domaine vérifié manuellement',
      manualDomainPlaceholder: 'Ex. https://nouveau-site.com/ ou sc-domain:nouveau-site.com',
      propertyTypeUrl: 'Préfixe URL (https://)',
      propertyTypeDomain: 'Domaine (sc-domain:)',
      connectCustomDomain: 'Connecter ce domaine',
      manualDomainEmptyError: 'Saisissez un domaine ou une URL vérifiée dans Search Console.',
      manualDomainInvalidError:
        'Format invalide. Exemple : https://mon-site.com/ ou sc-domain:mon-site.com',
      switchGoogleAccount: 'Changer de compte Google',
      refreshSuccessNew: (addedCount: number, totalCount: number) =>
        addedCount === 1
          ? `Liste actualisée : 1 nouveau domaine détecté (${totalCount} au total).`
          : `Liste actualisée : ${addedCount} nouveaux domaines détectés (${totalCount} au total).`,
      refreshSuccessSame: (totalCount: number) =>
        `Liste actualisée : ${totalCount} domaine${totalCount > 1 ? 's' : ''} vérifié${totalCount > 1 ? 's' : ''} disponible${totalCount > 1 ? 's' : ''}.`,
      switchToNewDomain: 'Ouvrir ce domaine',
      noFilteredDomains: 'Aucun domaine ne correspond à votre recherche.',
      reconnectGoogle: 'Reconnecter Google',
      disconnect: 'Déconnecter Google',
      errorHeading: 'Erreur Google Search Console',
      retry: 'Réessayer',
      fetchingSites: 'Chargement des domaines...',
      fetchingAnalytics: (siteUrl: string) =>
        `Chargement des statistiques Search Console pour ${siteUrl}…`,
      noSitesTitle:
        'Aucune propriété trouvée, vérifie que tu es propriétaire sur search.google.com',
      noSitesSubtitle:
        'Vérifiez que votre domaine est ajouté et validé dans votre compte Google Search Console (search.google.com/search-console), puis actualisez la liste ou reconnectez un autre compte Google.',
      reloadSites: 'Actualiser les domaines',
      liveHeading: 'Performances Google Search Console',
      propertyLabel: 'Domaine :',
      periodRange: (start: string, end: string) => `Période du ${start} au ${end}`,
      apiBadge: 'API Google Search Console v3 · Données réelles',
      kpiClicks: 'Clics',
      kpiClicksSub: 'Clics organiques Google',
      kpiImpressions: 'Impressions',
      kpiImpressionsSub: 'Affichages dans Google',
      kpiCtr: 'CTR moyen',
      kpiCtrSub: 'Taux de clic organique',
      kpiPosition: 'Position moyenne',
      kpiPositionSub: 'Classement moyen SERP',
      topKeywordsHeading: (n: number) => `Top requêtes (${n})`,
      viewLiveQueries: (n: number) => `Top requêtes (${n})`,
      viewLivePages: (n: number) => `Top pages (${n})`,
      viewLiveQueryPages: (n: number) => `Requêtes & Pages (${n})`,
      sortHint: 'Cliquez sur une colonne numérique pour trier',
      noDataTitle: 'Aucune donnée',
      emptyQueries:
        'Aucune donnée enregistrée par Google Search Console sur cette période pour cette propriété. Essayez une période plus longue (90 jours) ou sélectionnez un autre domaine.',
      colKeyword: 'Requête',
      colPage: 'Page (URL)',
      colClicks: 'Clics',
      colImpressions: 'Impressions',
      colCtr: 'CTR',
      colPosition: 'Position',
      issuesHeading: (n: number) =>
        `Alertes & opportunités SEO détectées (${n})`,
      issuesSubtitle:
        'Signaux issus de vos données réelles Google Search Console (impressions sans clic, CTR faible ou page 2).',
      issueZeroClicks: 'Impressions sans aucun clic (CTR 0 %)',
      issueLowCtr: 'CTR faible malgré une visibilité en page 1',
      issuePageTwo: 'Positionnée en page 2 (positions 11 à 20)',
      noIssuesText:
        'Aucune alerte critique détectée dans les 50 premières lignes Search Console de cette période.',
      demoPrefix: 'Données de démonstration',
      demoMiddle: 'pour ',
      demoSuffix:
        ' — connectez Google Search Console via OAuth 2.0 pour sélectionner vos domaines vérifiés et afficher vos vraies statistiques.',
      connectButton: 'Connecter Google Search Console',
      connectingButton: 'Connexion...',
      previewHeading: 'Performance de recherche Google (Aperçu)',
      previewSummary: (indexed: string, excluded: string, periodLabel: string) =>
        `${indexed} pages indexées · ${excluded} exclues · Période : ${periodLabel}`,
      periodAria: 'Sélectionner la période Search Console',
      periods: {
        '7d': '7 jours',
        '28d': '28 jours',
        '90d': '90 jours',
      } as Record<GscPeriod, string>,
      previewClicks: 'Clics totaux',
      previewImpressions: 'Impressions',
      vsPrevPeriod: 'vs période préc.',
      posVsPrevPeriod: 'pos. vs période préc.',
      ptVsPrevPeriod: 'pt vs période préc.',
      legendClicks: 'Clics',
      legendImpressions: 'Impressions (échelle relative)',
      clicksWord: 'clics',
      impressionsWord: 'impressions',
      tableViewAria: 'Choisir la vue de table Search Console',
      viewQueries: (n: number) => `Requêtes principales (${n})`,
      viewPages: (n: number) => `Pages de destination (${n})`,
      colQueryGoogle: 'Requête (Google)',
      colUrlPath: 'Chemin URL',
      colIntent: 'Intention',
      intents: {
        Transactionnelle: 'Transactionnelle',
        Informationnelle: 'Informationnelle',
        Navigationnelle: 'Navigationnelle',
      } as Record<string, string>,
      permissions: {
        siteOwner: 'Propriétaire',
        siteFullUser: 'Accès complet',
        siteRestrictedUser: 'Accès restreint',
      } as Record<string, string>,
    },
    paywall: {
      proRequiredBadge: 'Version Pro requise',
      upgradeBadge: 'Version Pro · Accès illimité',
      title: 'Débloquez SEO Audit Pro',
      descProRequired:
        "Vous consultez actuellement l'audit de démonstration de la boutique de test. Passez à la Version Pro pour auditer vos propres boutiques e-commerce en illimité.",
      descUpgrade:
        'Passez à la licence Pro pour auditer vos propres boutiques e-commerce sans limite et exporter tous vos rapports.',
      closeAria: 'Fermer la fenêtre',
      benefitsAria: 'Avantages de la Version Pro',
      benefits: [
        {
          title: 'Audits SEO & PageSpeed illimités',
          description:
            'Analysez autant de boutiques e-commerce que nécessaire, sans plafond ni blocage.',
        },
        {
          title: 'Rapport PDF complet exportable',
          description:
            'Téléchargez des audits structurés prêts à partager avec votre équipe ou vos clients.',
        },
        {
          title: 'Analyse Google Search Console',
          description:
            'Connectez vos propriétés vérifiées pour suivre vos clics, impressions, CTR et meilleurs mots-clés sur 28 jours.',
        },
      ],
      buyPayhipButton: 'Acheter la licence Pro sur Payhip',
      payhipCaption:
        'Paiement sécurisé via Payhip · Clé de licence envoyée instantanément par e-mail',
      licenseLabel: 'Collez votre clé de licence reçue par e-mail',
      licensePlaceholder: 'Ex. XXXXX-XXXXX-XXXXX-XXXXX',
      verifyButton: 'Vérifier / Débloquer',
      verifyingButton: 'Vérification...',
      invalidTitle: 'Clé invalide',
      invalidDefault: 'Clé invalide, vérifie ta clé ou contacte le support',
    },
    apiSettings: {
      statusServerManaged: 'Configuration API gérée côté serveur',
      pagespeedReady: 'Google PageSpeed Insights prêt',
      gscReady: 'Google Search Console OAuth 2.0 prêt',
    },
    footer: {
      brand: 'SEO Audit Pro',
      madeFor: 'Conçu pour les boutiques e-commerce',
      copyright: 'copyright@Mahfoudigital 2026',
      legalAria: 'Liens légaux',
      privacy: 'Politique de confidentialité',
      terms: "Conditions d'utilisation",
    },
    legal: {
      backToAudit: "Retour à l'outil d'audit",
      navAria: 'Documents légaux',
      privacyTab: 'Confidentialité',
      termsTab: 'Conditions',
      privacyTitle: 'Politique de confidentialité',
      termsTitle: "Conditions d'utilisation",
      updatedPrefix: 'Mis à jour le',
      updatedDate: '29 novembre 2026',
      tocHeading: 'Sommaire',
      readTerms: "Lire les Conditions d'utilisation",
      readPrivacy: 'Lire la Politique de confidentialité',
      privacySubtitle:
        "Transparence complète sur la gestion des URLs auditées, l'accès en lecture seule à Google Search Console et la conformité avec les exigences Google API Limited Use.",
      termsSubtitle:
        "Règles d'utilisation de SEO Audit Pro, cadre des intégrations Google PageSpeed Insights et Search Console, et responsabilités respectives.",
      metaOauthLabel: 'Accès Google OAuth',
      metaOauthPrivacy: 'Lecture seule (webmasters.readonly)',
      metaOauthTerms: 'Facultatif et révocable',
      metaStorageLabel: 'Stockage du jeton',
      metaStoragePrivacy: 'Mémoire de session uniquement',
      metaStorageTerms: 'Aucune base de données OAuth',
      metaContactLabel: 'Contact éditeur',
    },
    routeTitles: {
      home: 'SEO Audit Pro — Audit SEO & Vitesse E-commerce',
      privacy: 'Politique de confidentialité — SEO Audit Pro',
      terms: "Conditions d'utilisation — SEO Audit Pro",
    } as Record<AppRoute, string>,
  },

  ar: {
    brand: {
      homeAria: 'SEO Audit Pro — الصفحة الرئيسية',
      namePart1: 'SEO ',
      namePart2: 'Audit',
      namePart3: 'Pro',
    },
    nav: {
      ariaLabel: 'التنقل الرئيسي',
      newAudit: 'فحص جديد',
      seoScore: 'تقييم SEO',
      speed: 'السرعة',
      searchConsole: 'Search Console',
      switchLanguageAria: 'تغيير اللغة',
      versionPro: 'نسخة PRO',
      upgradePro: 'الترقية إلى Pro',
      gscConnected: 'Search Console متصل',
      gscConnectLabel: 'Google Search Console',
      gscConnectAria: 'ربط Google Search Console',
      gscConnecting: 'جارٍ الاتصال…',
      gscConnectingTitle: 'جارٍ الاتصال — انقر لإعادة فتح نافذة Google',
      gscDisconnect: 'قطع الاتصال',
      gscDisconnectAria: 'قطع اتصال Google Search Console',
    },
    hero: {
      titlePrefix: 'فحص SEO وسرعة الأداء المصمم خصيصاً ',
      titleHighlightMain: 'للتجارة الإلكترونية',
      titleHighlightSuffix: '',
      subtitle:
        'حلّل وسوم المنتجات، والاستهداف متعدد اللغات FR/AR، وسرعة الهاتف 4G، وأداء Google Search Console في لوحة تحكم واحدة.',
      inputLabel: 'رابط المتجر الإلكتروني المراد فحصه',
      inputPlaceholder: 'https://www.your-store.com',
      clearUrlAria: 'مسح واستبدال النطاق',
      submitButton: 'بدء الفحص',
      auditingButton: 'جارٍ التحليل…',
      proLockedHint:
        'وضع المعاينة: فعّل وضع Pro لتفعيل زر « بدء الفحص » وتحليل متاجرك الإلكترونية.',
      proUnlockCta: 'تفعيل وضع Pro',
      progressSteps: [
        'فحص كود HTML والوسوم و FR/AR',
        'قياس سرعة Google PageSpeed على شبكة 4G',
        'حساب تقييم SEO وإعداد التوصيات',
      ],
      stepCounter: (current: number, total: number) => `الخطوة ${current}/${total}`,
      capCurrency: 'Schema Product والعملات ISO',
      capBilingual: 'استهداف FR/AR',
      capMobile: 'سرعة الهاتف 4G',
      testStoreLabel: 'متجر تجريبي:',
    },
    results: {
      auditedOn: 'تاريخ الفحص',
      changeDomain: 'تغيير النطاق',
      refreshAudit: 'تحديث الفحص',
      refreshingAudit: 'جارٍ التحديث…',
      downloadPdf: 'تحميل تقرير PDF',
      pdfDownloaded: (fileName: string) => `تم تحميل التقرير: ${fileName}`,
      pdfError: 'تعذر إنشاء تقرير PDF.',
      tabsAria: 'أقسام نتائج الفحص',
      tabSeo: 'تقييم SEO للمتاجر',
      tabSpeed: 'السرعة (PageSpeed)',
      tabGsc: 'بيانات Search Console',
      badgeBlocked: 'محظور',
      badgeConnected: 'متصل',
      badgePreview: 'معاينة',
      closeNotice: 'إغلاق',
      loadingAuditAria: 'جارٍ تحميل نتائج الفحص',
      gscConnectedNotice: 'تم ربط Google Search Console بنجاح.',
      gscDisconnectedNotice: 'تم قطع اتصال Google Search Console.',
      proUnlockedNotice: 'المفتاح صالح، تم تفعيل الوصول الكامل',
      historyClearedNotice: (domain: string) =>
        `تم مسح سجل تقييمات SEO للنطاق ${domain}.`,
      sourceLiveHtmlLivePsi:
        'تم تحليل HTML المباشر و Google PageSpeed Insights v5 (strategy=mobile) بنجاح.',
      sourceLiveHtmlErrorPsi:
        'تم تحليل HTML المباشر · حدث خطأ أثناء قياس PageSpeed Insights.',
      sourceBlockedHtmlLivePsi:
        'الوصول إلى HTML محظور (CORS/WAF) · تم تحليل Google PageSpeed Insights v5 مباشرة.',
      sourceBlockedHtmlErrorPsi:
        'الوصول إلى HTML محظور (CORS/WAF) · خدمة PageSpeed Insights غير متاحة حالياً.',
      retryHtmlSuccess: 'نجح فحص HTML وتم تحديث تقييم SEO.',
      retryHtmlBlocked: 'لا يزال الوصول إلى HTML محظوراً من الموقع المستهدف.',
      psiUpdated: (strategy: DeviceStrategy, score: number) =>
        `تم تحديث PageSpeed Insights (${strategy}): ${score}/100.`,
    },
    proposedFixes: {
      eyebrow: 'مساعد التصحيحات الجاهزة للنسخ',
      heading: 'التصحيحات المقترحة',
      subtitle: (count: number, domain: string) =>
        `${count} تصحيح جاهز للتطبيق على ${domain}.`,
      noProblems: 'لم يتم رصد أي مشاكل حرجة أو للتحسين في هذا الفحص.',
      problemLabel: 'المشكلة:',
      correctionCardTitle: 'التصحيح المقترح',
      correctionLabel: 'التصحيح:',
      copyButton: 'نسخ التصحيح',
      copiedButton: 'تم النسخ!',
      downloadReportButton: 'تحميل التقرير',
      reportDownloaded: (fileName: string) => `تم تحميل التقرير: ${fileName}`,
      actionPlanTitle: 'خطة العمل',
      actionPlanSubtitle: 'اتبع هذه الخطوات الثلاث لتطبيق تحسينات SEO على موقعك.',
      stepLabel: (n: number) => `الخطوة ${n}`,
      actionPlanSteps: [
        {
          title: 'انسخ العناوين الجديدة',
          detail: 'استخدم زر « نسخ التصحيح » لنسخ كل عنوان محسّن (60 حرفاً كحد أقصى).',
        },
        {
          title: 'انسخ الأوصاف التعريفية الجديدة',
          detail: 'انسخ أوصاف Meta (155 حرفاً كحد أقصى) ونصوص ALT والأكواد المقترحة.',
        },
        {
          title: 'طبّق التصحيحات على موقعك بنفسك',
          detail:
            'ألصق التحسينات في لوحة تحكم متجرك (Shopify أو WooCommerce…) ثم حدّث الفحص.',
        },
      ],
      disclaimer: 'التطبيق لا يعدّل موقعك تلقائياً. أنت من يطبّق التصحيحات بنفسك.',
    },
    scoreRing: {
      optimal: 'ممتاز',
      improve: 'يحتاج إلى تحسين',
      critical: 'حرج',
      outOf100: 'من 100',
      ariaLabel: (label: string, score: number, verdict: string) =>
        `${label}: ${score} من 100 (${verdict})`,
    },
    seoTab: {
      blockedTitle: 'تم حظر الوصول إلى HTML من الموقع المستهدف رغم تجاوز CORS',
      blockedDefaultReason:
        'يمنع الموقع المستهدف القراءة التلقائية عبر خوادم الوسيط (حماية جدار ناري أو مضاد للبوتات).',
      blockedHintPrefix: 'تبقى تحليلات ',
      blockedHintSpeed: 'السرعة (PageSpeed)',
      blockedHintAnd: ' و',
      blockedHintGsc: 'بيانات Search Console',
      blockedHintSuffix: ' متاحة بالكامل في التبويبات المخصصة لها.',
      retryingHtml: 'جارٍ إعادة المحاولة…',
      retryHtml: 'إعادة محاولة فحص HTML',
      liveCrawlPrefix: 'تم جلب وتحليل كود HTML مباشرة عبر ',
      scaleLabel: 'مقياس التجارة الإلكترونية (100 نقطة)',
      proxyServer: 'خادم الفحص (/api/fetch-html)',
      proxyAllOrigins: 'api.allorigins.win',
      proxyCodetabs: 'api.codetabs.com (وسيط احتياطي)',
      proxyCorsproxy: 'corsproxy.io (وسيط احتياطي)',
      globalScoreLabel: 'التقييم العام لـ SEO',
      partialScoreLabel: 'تقييم جزئي (محظور)',
      pillarsHeading: 'التوزيع حسب محاور التجارة الإلكترونية',
      pillarsSummary: (crit: number, imp: number, ok: number) =>
        `${crit} حرج · ${imp} للتحسين · ${ok} مطابق`,
      criteriaPassed: (passed: number, total: number) =>
        `تم اجتياز ${passed} من أصل ${total} معايير`,
      filterAria: 'تصفية نقاط الفحص حسب الأهمية',
      filterAll: (n: number) => `الكل (${n})`,
      filterCritical: (n: number) => `حرج (${n})`,
      filterImprove: (n: number) => `للتحسين (${n})`,
      filterPassed: (n: number) => `مطابق (${n})`,
      searchLabel: 'البحث في معايير فحص SEO',
      searchPlaceholder: 'ابحث (مثل hreflang, schema…)',
      emptyFilter: 'لا يوجد أي معيار يطابق التصفية الحالية.',
      resetFilters: 'إعادة تعيين الفلاتر',
      severityCritical: 'غير مطابق',
      severityImprove: 'يحتاج إلى تحسين',
      severityPassed: 'مطابق',
      impactPrefix: 'الأثر',
      impactValues: {
        Élevé: 'مرتفع',
        Moyen: 'متوسط',
        Faible: 'منخفض',
      } as Record<string, string>,
      pagesAffected: (count: number) => `${count} صفحة متأثرة`,
      pointsUnit: 'نقطة',
      recommendationHeading: 'توصية عملية',
    },
    historyChart: {
      heading: 'تطور تقييم SEO',
      subtitlePrefix: 'السجل المحفوظ محلياً للنطاق ',
      auditsCount: (n: number) => `${n} فحص`,
      bestLabel: 'الأفضل:',
      clearButton: 'مسح السجل',
      emptyTitle: 'لا يوجد سجل محفوظ لهذا النطاق بعد',
      emptySubtitle:
        'قم بتشغيل فحص جديد أعلاه لحفظ تقييم SEO ومتابعة تطوره عبر الزمن.',
      tooltipBlocked: 'تقييم جزئي (وصول محظور)',
      tooltipLive: 'تحليل SEO مباشر',
      tooltipAt: 'الساعة',
      singlePointPrefix: 'تم تسجيل أول فحص للنطاق ',
      singlePointSuffix:
        '. أعد الفحص بعد تطبيق التحسينات لمشاهدة منحنى التقدم.',
      chartAria: (domain: string, count: number) =>
        `مخطط خطي لتطور تقييم SEO للنطاق ${domain} عبر ${count} فحص`,
    },
    pageSpeedTab: {
      errorHeading: (device: DeviceStrategy) =>
        `تعذر الاتصال بـ Google PageSpeed Insights (strategy=${device})`,
      errorFallback:
        'تحقق من إعداد المتغير PAGESPEED_API_KEY على الخادم أو أعد المحاولة.',
      retry: 'إعادة المحاولة',
      apiLabel: 'واجهة Google PageSpeed Insights v5',
      defaultModeLabel: 'الوضع الافتراضي',
      originCrux: 'بيانات المستخدمين الحقيقية (CrUX)',
      originLighthouse: 'قياسات المختبر (Lighthouse)',
      originDemo: 'بيانات تجريبية للمعاينة',
      measuringLive: 'جارٍ القياس عبر Google…',
      refreshPsi: 'تحديث PageSpeed',
      measureLive: (device: DeviceStrategy) => `قياس مباشر (${device})`,
      scoresHeading: 'نتائج Google PageSpeed Insights',
      mobileDesc:
        'وضع الهاتف افتراضياً (strategy=mobile) — أولوية لحركة التجارة الإلكترونية عبر 4G.',
      desktopDesc:
        'وضع الحاسوب المكتبي (strategy=desktop) — اتصال عالي السرعة / ألياف بصرية.',
      deviceGroupAria: 'اختيار الجهاز لقياسات PageSpeed',
      mobileLabel: 'هاتف 4G',
      desktopLabel: 'حاسوب',
      fetchingMessage: (device: DeviceStrategy) =>
        `جارٍ استعلام واجهة Google PageSpeed Insights (strategy=${device})…`,
      gaugePerformance: 'أداء PageSpeed',
      gaugeAccessibility: 'سهولة الوصول',
      gaugeBestPractices: 'أفضل الممارسات',
      gaugeSeoTech: 'SEO التقني',
      cwvHeading: (device: DeviceStrategy) =>
        `مؤشرات Core Web Vitals — LCP و CLS و INP (${device === 'mobile' ? 'هاتف' : 'حاسوب'})`,
      cwvSubtitlePrefix: 'المؤشرات الرسمية لتجربة الصفحة من Google · ',
      statusGood: 'جيد',
      statusImprove: 'للتحسين',
      statusSlow: 'بطيء',
      scaleHints: {
        LCP: 'جيد ≤ 2.5 ث · للتحسين ≤ 4.0 ث · بطيء > 4.0 ث',
        CLS: 'جيد ≤ 0.10 · للتحسين ≤ 0.25 · بطيء > 0.25',
        INP: 'جيد ≤ 200 مللي ث · للتحسين ≤ 500 مللي ث · بطيء > 500 مللي ث',
      },
      opportunitiesHeading: 'فرص تسريع الأداء ذات الأولوية',
      opportunitiesCount: (n: number) => `تم تحديد ${n} فرص للتحسين`,
      colOpportunity: 'الفرصة',
      colPriority: 'الأولوية',
      colSavings: 'الربح المقدّر',
      priorities: {
        Haute: 'عالية',
        Moyenne: 'متوسطة',
        Faible: 'منخفضة',
      } as Record<string, string>,
    },
    gscTab: {
      connectedTitle: 'Search Console متصل',
      selectSiteAria: 'اختر نطاقاً موثقاً من Google Search Console',
      loadingSites: 'جارٍ تحميل النطاقات...',
      connectingState: 'جارٍ الاتصال...',
      connectingDetail: 'جارٍ إتمام تصريح الدخول عبر Google Search Console…',
      noVerifiedSitesOption: 'لم يتم العثور على أي خاصية',
      refresh: 'تحديث',
      refreshDomains: 'تحديث النطاقات',
      refreshingDomains: 'جارٍ التحديث...',
      changeDomain: 'تغيير النطاق',
      closeDomainSwitcher: 'إغلاق',
      domainSwitcherTitle: 'تغيير النطاق المتصل في Search Console',
      domainSwitcherSubtitle:
        'اختر نطاقاً من قائمتك، أو حدّث القائمة لاكتشاف أي نطاق جديد تم توثيقه في Google Search Console، أو اربط خاصية موثقة يدوياً.',
      filterDomainsPlaceholder: 'ابحث عن نطاق في القائمة…',
      domainsCount: (n: number) => `${n} نطاق موثق`,
      activeDomainBadge: 'متصل',
      newDomainBadge: 'جديد',
      selectThisDomain: 'عرض',
      manualDomainHeading: 'ربط نطاق موثق آخر يدوياً',
      manualDomainPlaceholder: 'مثال: https://new-store.com/ أو sc-domain:new-store.com',
      propertyTypeUrl: 'بادئة URL (https://)',
      propertyTypeDomain: 'نطاق (sc-domain:)',
      connectCustomDomain: 'ربط هذا النطاق',
      manualDomainEmptyError: 'يرجى إدخال نطاق أو رابط موثق في Search Console.',
      manualDomainInvalidError:
        'صيغة غير صالحة. مثال: https://my-store.com/ أو sc-domain:my-store.com',
      switchGoogleAccount: 'تغيير حساب Google',
      refreshSuccessNew: (addedCount: number, totalCount: number) =>
        `تم تحديث القائمة: تم اكتشاف ${addedCount} نطاق جديد (${totalCount} إجمالاً).`,
      refreshSuccessSame: (totalCount: number) =>
        `تم تحديث القائمة: ${totalCount} نطاق موثق متاح حالياً.`,
      switchToNewDomain: 'عرض هذا النطاق',
      noFilteredDomains: 'لا يوجد نطاق يطابق بحثك.',
      reconnectGoogle: 'إعادة ربط Google',
      disconnect: 'فصل حساب Google',
      errorHeading: 'خطأ في Google Search Console',
      retry: 'إعادة المحاولة',
      fetchingSites: 'جارٍ تحميل النطاقات...',
      fetchingAnalytics: (siteUrl: string) =>
        `جارٍ تحميل إحصائيات Search Console للنطاق ${siteUrl}…`,
      noSitesTitle:
        'لم يتم العثور على أي خاصية، تأكد من أنك مالك الموقع على search.google.com',
      noSitesSubtitle:
        'تحقق من إضافة متجرك وتوثيقه داخل حسابك في Google Search Console (search.google.com/search-console)، ثم حدّث القائمة أو أعد الربط بحساب Google آخر.',
      reloadSites: 'تحديث النطاقات',
      liveHeading: 'أداء Google Search Console',
      propertyLabel: 'النطاق:',
      periodRange: (start: string, end: string) => `الفترة من ${start} إلى ${end}`,
      apiBadge: 'API Google Search Console v3 · بيانات حقيقية',
      kpiClicks: 'النقرات',
      kpiClicksSub: 'النقرات المجانية من Google',
      kpiImpressions: 'مرات الظهور',
      kpiImpressionsSub: 'الظهور في نتائج Google',
      kpiCtr: 'متوسط CTR',
      kpiCtrSub: 'نسبة النقر المجاني',
      kpiPosition: 'متوسط الترتيب',
      kpiPositionSub: 'المركز المتوسط في Google',
      topKeywordsHeading: (n: number) => `أفضل الاستعلامات (${n})`,
      viewLiveQueries: (n: number) => `أفضل الاستعلامات (${n})`,
      viewLivePages: (n: number) => `أفضل الصفحات (${n})`,
      viewLiveQueryPages: (n: number) => `الاستعلامات والصفحات (${n})`,
      sortHint: 'انقر على أي عمود رقمي للترتيب',
      noDataTitle: 'لا توجد بيانات',
      emptyQueries:
        'لا توجد بيانات مسجّلة في Google Search Console خلال هذه الفترة لهذا النطاق. جرّب فترة أطول (90 يوماً) أو اختر نطاقاً آخر.',
      colKeyword: 'الاستعلام',
      colPage: 'الصفحة (URL)',
      colClicks: 'النقرات',
      colImpressions: 'الظهور',
      colCtr: 'CTR',
      colPosition: 'الترتيب',
      issuesHeading: (n: number) => `تنبيهات وفرص SEO المكتشفة (${n})`,
      issuesSubtitle:
        'مؤشرات مستخرجة من بيانات Google Search Console الحقيقية (ظهور دون نقرات، CTR منخفض، أو ترتيب في الصفحة الثانية).',
      issueZeroClicks: 'ظهور في البحث بدون أي نقرات (CTR 0%)',
      issueLowCtr: 'نسبة نقر منخفضة رغم الظهور في الصفحة الأولى',
      issuePageTwo: 'ترتيب في الصفحة الثانية (المراكز 11 إلى 20)',
      noIssuesText:
        'لم يتم رصد أي تنبيهات حرجة ضمن أول 50 نتيجة Search Console لهذه الفترة.',
      demoPrefix: 'بيانات تجريبية للمعاينة',
      demoMiddle: 'للنطاق ',
      demoSuffix:
        ' — اربط Google Search Console عبر OAuth 2.0 لاختيار نطاقاتك الموثقة وعرض بياناتك الحقيقية.',
      connectButton: 'ربط Google Search Console',
      connectingButton: 'جارٍ الاتصال...',
      previewHeading: 'أداء البحث في Google (معاينة)',
      previewSummary: (indexed: string, excluded: string, periodLabel: string) =>
        `${indexed} صفحة مفهرسة · ${excluded} مستبعدة · الفترة: ${periodLabel}`,
      periodAria: 'اختيار فترة Search Console',
      periods: {
        '7d': '7 أيام',
        '28d': '28 يوماً',
        '90d': '90 يوماً',
      } as Record<GscPeriod, string>,
      previewClicks: 'إجمالي النقرات',
      previewImpressions: 'مرات الظهور',
      vsPrevPeriod: 'مقارنة بالفترة السابقة',
      posVsPrevPeriod: 'مركز مقارنة بالسابق',
      ptVsPrevPeriod: 'نقطة مقارنة بالسابق',
      legendClicks: 'النقرات',
      legendImpressions: 'الظهور (مقياس نسبي)',
      clicksWord: 'نقرة',
      impressionsWord: 'ظهور',
      tableViewAria: 'اختيار عرض جدول Search Console',
      viewQueries: (n: number) => `أهم الكلمات المفتاحية (${n})`,
      viewPages: (n: number) => `أهم الصفحات (${n})`,
      colQueryGoogle: 'الاستعلام (Google)',
      colUrlPath: 'مسار الصفحة URL',
      colIntent: 'نية البحث',
      intents: {
        Transactionnelle: 'شرائية',
        Informationnelle: 'معلوماتية',
        Navigationnelle: 'ملاحية',
      } as Record<string, string>,
      permissions: {
        siteOwner: 'مالك الموقع',
        siteFullUser: 'وصول كامل',
        siteRestrictedUser: 'وصول محدود',
      } as Record<string, string>,
    },
    paywall: {
      proRequiredBadge: 'نسخة Pro مطلوبة',
      upgradeBadge: 'النسخة الاحترافية · وصول غير محدود',
      title: 'فعّل نسخة SEO Audit Pro',
      descProRequired:
        'أنت تشاهد حالياً فحص المتجر التجريبي. انتقل إلى نسخة Pro لإطلاق فحوصات كاملة على متاجرك الإلكترونية الخاصة بدون حدود.',
      descUpgrade:
        'انتقل إلى النسخة الاحترافية لفحص متاجرك الإلكترونية الخاصة بلا حدود وتصدير جميع تقارير PDF.',
      closeAria: 'إغلاق النافذة',
      benefitsAria: 'مزايا النسخة الاحترافية',
      benefits: [
        {
          title: 'فحوصات SEO و PageSpeed غير محدودة',
          description:
            'حلّل أي عدد من المتاجر الإلكترونية دون سقف أو قيود يومية.',
        },
        {
          title: 'تقرير PDF احترافي قابل للتصدير',
          description:
            'حمّل تقارير منظمة جاهزة للمشاركة مع فريقك أو عملائك مباشرة.',
        },
        {
          title: 'تحليل Google Search Console المباشر',
          description:
            'اربط مواقعك الموثقة لمتابعة النقرات، الظهور، CTR وأفضل الكلمات المفتاحية خلال آخر 28 يوماً.',
        },
      ],
      buyPayhipButton: 'شراء ترخيص Pro عبر Payhip',
      payhipCaption:
        'دفع آمن عبر Payhip · يتم إرسال مفتاح الترخيص فوراً إلى بريدك الإلكتروني',
      licenseLabel: 'ألصق مفتاح الترخيص الذي استلمته عبر البريد الإلكتروني',
      licensePlaceholder: 'XXXXX-XXXXX-XXXXX-XXXXX',
      verifyButton: 'تحقق / تفعيل الوصول',
      verifyingButton: 'جارٍ التحقق…',
      invalidTitle: 'مفتاح غير صالح',
      invalidDefault: 'مفتاح الترخيص غير صالح، يرجى التحقق منه أو التواصل مع الدعم',
    },
    apiSettings: {
      statusServerManaged: 'إعدادات API مُدارة بأمان على الخادم',
      pagespeedReady: 'Google PageSpeed Insights جاهز',
      gscReady: 'Google Search Console OAuth 2.0 جاهز',
    },
    footer: {
      brand: 'SEO Audit Pro',
      madeFor: 'صُمم خصيصاً للمتاجر الإلكترونية',
      copyright: 'copyright@Mahfoudigital 2026',
      legalAria: 'الروابط القانونية',
      privacy: 'سياسة الخصوصية',
      terms: 'شروط الاستخدام',
    },
    legal: {
      backToAudit: 'العودة إلى أداة الفحص',
      navAria: 'الوثائق القانونية',
      privacyTab: 'الخصوصية',
      termsTab: 'الشروط',
      privacyTitle: 'سياسة الخصوصية',
      termsTitle: 'شروط الاستخدام',
      updatedPrefix: 'آخر تحديث:',
      updatedDate: '29 نوفمبر 2026',
      tocHeading: 'الفهرس',
      readTerms: 'قراءة شروط الاستخدام',
      readPrivacy: 'قراءة سياسة الخصوصية',
      privacySubtitle:
        'شفافية كاملة حول معالجة الروابط المفحوصة، والوصول للقراءة فقط إلى Google Search Console، والالتزام بسياسة Google API Limited Use.',
      termsSubtitle:
        'قواعد استخدام SEO Audit Pro وإطار تكامل Google PageSpeed Insights و Search Console والمسؤوليات المتبادلة.',
      metaOauthLabel: 'صلاحية Google OAuth',
      metaOauthPrivacy: 'قراءة فقط (webmasters.readonly)',
      metaOauthTerms: 'اختيارية وقابلة للإلغاء',
      metaStorageLabel: 'تخزين رمز الوصول',
      metaStoragePrivacy: 'في ذاكرة الجلسة المؤقتة فقط',
      metaStorageTerms: 'بدون قاعدة بيانات OAuth',
      metaContactLabel: 'التواصل مع الإدارة',
    },
    routeTitles: {
      home: 'SEO Audit Pro — فحص SEO وسرعة المتاجر الإلكترونية',
      privacy: 'سياسة الخصوصية — SEO Audit Pro',
      terms: 'شروط الاستخدام — SEO Audit Pro',
    } as Record<AppRoute, string>,
  },
} as const;

export type TranslationDictionary = (typeof translations)[Language];

const PILLAR_AR_MAP: Record<string, string> = {
  catalog: 'الوسوم والكتالوج',
  'balises-images': 'الوسوم وصور ALT',
  schema: 'البيانات المهيكلة Product',
  'schema-product': 'البيانات المهيكلة Product',
  arch: 'البنية والربط الداخلي',
  international: 'SEO ثنائي اللغة والدولي',
  'seo-international': 'SEO واللغات (FR/AR)',
  'securite-https': 'أمان SSL (HTTPS)',
};

export function translatePillarLabel(pillar: SeoPillar, lang: Language): string {
  if (lang === 'fr') return pillar.label;
  return PILLAR_AR_MAP[pillar.id] ?? pillar.label;
}

const CATEGORY_AR_MAP: Record<string, string> = {
  'Balises & Catalogue': 'الوسوم والكتالوج',
  'Données structurées': 'البيانات المهيكلة',
  'Architecture & Maillage': 'البنية والربط الداخلي',
  'SEO International': 'SEO واللغات (FR/AR)',
  'Sécurité & Confiance': 'الأمان والثقة (SSL)',
};

const SEO_CHECK_AR_MAP: Record<
  string,
  { title: string; summary?: string; recommendation?: string }
> = {
  'schema-product-iso': {
    title: 'البيانات المهيكلة Schema.org/Product غير مكتملة (العملة MAD/ISO والتوفر)',
    summary:
      '42 صفحة منتج لا تعرض حقل priceCurrency (مثل MAD أو EUR) ولا حالة التوفر availability في JSON-LD.',
    recommendation:
      'أضف وسم schema.org/Offer الكامل مع priceCurrency (مثل "MAD" أو "EUR") و availability و shippingDetails لتفعيل النتائج الغنية في Google Shopping.',
  },
  'hreflang-international': {
    title: 'وسوم hreflang متعددة اللغات (FR/AR) غير موجودة في الصفحات الرئيسية',
    summary:
      'تتنافس صفحات التصنيفات متعددة اللغات في نتائج Google بسبب غياب التوجيه اللغوي الصريح.',
    recommendation:
      'أضف وسوم <link rel="alternate" hreflang="fr"> و hreflang="ar" المتبادلة بين نسخ اللغات بالإضافة إلى x-default.',
  },
  'faceted-canonical': {
    title: 'فهرسة معاملات التصفية (?sort_by=, ?color=) بدون وسم canonical',
    summary:
      'يتم الزحف إلى 134 رابطاً مصفّى دون وسم rel="canonical" يشير إلى صفحة التصنيف الأصلية.',
    recommendation:
      'اضبط وسوم canonical الصحيحة نحو التصنيف الرئيسي وامنع فهرسة تركيبات الفلاتر المتعددة في ملف robots.txt.',
  },
  'image-alt-products': {
    title: 'نصوص بديلة ALT مفقودة في معارض صور المنتجات',
    summary:
      '68 صورة عالية الدقة تحمل أسماء عامة (IMG_4821.jpg) بدون نص بديل وصفي.',
    recommendation:
      'أنشئ نصوص ALT وصفية تلقائياً تتضمن اسم المنتج والمادة واللون لجذب زيارات إضافية من Google Images.',
  },
  'delivery-payment-trust': {
    title: 'صفحات الشحن والإرجاع والدفع الآمن مفهرسة بشكل سليم',
    summary:
      'صفحات الأسئلة الشائعة للشحن وسياسة الإرجاع والدفع الآمن متاحة بنقرة واحدة من التذييل.',
    recommendation:
      'حافظ على هذا الربط من التذييل وأضف وسم FAQPage لالتقاط عمليات البحث الطويلة.',
  },
  'sitemap-https': {
    title: 'بروتوكول HTTPS صالح مع شهادة TLS 1.3 وخريطة موقع XML محدثة',
    summary: 'لم تُكتشف أي سلسلة تحويلات زائدة على النطاق الأساسي للمتجر.',
    recommendation:
      'واصل الإرسال التلقائي لملف sitemap_products_1.xml داخل Google Search Console.',
  },
  'live-title': {
    title: 'وسم العنوان <title> للصفحة',
    recommendation:
      'استخدم عنواناً وصفياً بين 30 و 65 حرفاً يتضمن اسم المتجر أو المنتج والكلمة المفتاحية الرئيسية.',
  },
  'live-meta-description': {
    title: 'وسم الوصف التعريفي Meta Description',
    recommendation:
      'اكتب وصفاً فريداً بين 70 و 165 حرفاً يبرز ميزة المتجر والأسعار وخيارات التوصيل لرفع نسبة النقر CTR.',
  },
  'live-schema-product': {
    title: 'البيانات المهيكلة Schema.org/Product (السعر، العملة MAD/ISO والتوفر)',
    recommendation:
      'أكمل كائن "offers" داخل JSON-LD Product بإضافة "priceCurrency" (مثل "MAD" أو "EUR") و "availability": "https://schema.org/InStock".',
  },
  'live-international-hreflang': {
    title: 'الاستهداف اللغوي ووسوم hreflang (FR/AR)',
    recommendation:
      'حدد السمة <html lang="..."> وأضف وسوم <link rel="alternate" hreflang="..."> المتبادلة مع x-default لنسخ المتجر.',
  },
  'live-ssl-https': {
    title: 'أمان SSL / بروتوكول HTTPS مفعل',
    recommendation:
      'حافظ على التحويل الدائم 301 من HTTP إلى HTTPS وترويسة HSTS لحماية عمليات الدفع الإلكتروني.',
  },
  'live-img-alt': {
    title: 'النصوص البديلة ALT لصور المنتجات (<img>)',
    recommendation:
      'أضف سمة alt وصفية لكل صورة منتج تتضمن اسم المنتج وفئته لتعزيز الظهور في Google Images.',
  },
  'blocked-ssl-https': {
    title: 'أمان SSL / بروتوكول HTTPS مفعل',
    summary: 'تم التحقق من بروتوكول HTTPS على مستوى رابط المتجر المُدخل.',
    recommendation:
      'تأكد من تفعيل شهادة SSL وتحويل جميع زيارات HTTP تلقائياً إلى HTTPS.',
  },
  'blocked-title-meta': {
    title: 'وسوم Title و Meta Description (تعذر الفحص — HTML محظور)',
    summary:
      'تعذر قراءة بنية HTML لأن الخادم المستهدف يحظر طلبات الفحص الآلي.',
    recommendation:
      'تحقق من إعدادات جدار الحماية (Cloudflare أو مضاد البوتات) للسماح لروبوتات الفحص بقراءة الصفحة.',
  },
  'blocked-schema-product': {
    title: 'البيانات المهيكلة Schema.org/Product (تعذر الفحص)',
    summary: 'يتطلب تحليل سكربتات JSON-LD إمكانية الوصول إلى كود HTML للمتجر.',
    recommendation:
      'اختبر صفحة المنتج يدوياً عبر أداة Google Rich Results Test للتحقق من priceCurrency و availability.',
  },
  'blocked-international': {
    title: 'الاستهداف اللغوي ووسوم hreflang (تعذر الفحص)',
    summary: 'تعذر فحص وسوم <html lang> و link[hreflang] بسبب حظر الوصول إلى HTML.',
    recommendation:
      'تأكد من عرض وسوم hreflang مباشرة داخل وسم <head> من جهة الخادم.',
  },
  'blocked-img-alt': {
    title: 'النصوص البديلة ALT لصور المنتجات (تعذر الفحص)',
    summary: 'تعذر استخراج وسوم <img> بسبب قيود CORS/WAF على الموقع المستهدف.',
    recommendation:
      'اطّلع على نتائج السرعة في تبويب PageSpeed Insights التي تبقى متاحة عبر خوادم Google.',
  },
};

export function translateSeoCheck(
  item: SeoCheckItem,
  lang: Language,
): {
  title: string;
  category: string;
  summary: string;
  recommendation: string;
} {
  if (lang === 'fr') {
    return {
      title: item.title,
      category: item.category,
      summary: item.summary,
      recommendation: item.recommendation,
    };
  }

  const mapped = SEO_CHECK_AR_MAP[item.id];
  const category = CATEGORY_AR_MAP[item.category] ?? item.category;

  if (!mapped) {
    return {
      title: item.title,
      category,
      summary: item.summary,
      recommendation: item.recommendation,
    };
  }

  return {
    title: mapped.title,
    category,
    summary: mapped.summary ?? item.summary,
    recommendation: mapped.recommendation ?? item.recommendation,
  };
}

const VITAL_AR_MAP: Record<
  WebVitalMetric['id'],
  { description: string; thresholdLabel: string }
> = {
  LCP: {
    description: 'زمن عرض صورة المنتج الرئيسية أو البانر الأساسي في الصفحة.',
    thresholdLabel: 'الهدف ≤ 2.5 ث',
  },
  INP: {
    description: 'سرعة استجابة المتجر عند النقر على الخيارات أو الفلاتر أو زر السلة.',
    thresholdLabel: 'الهدف ≤ 200 مللي ث',
  },
  CLS: {
    description: 'ثبات التصميم البصري لصفحات المنتجات أثناء تحميل الصور والخطوط.',
    thresholdLabel: 'الهدف ≤ 0.10',
  },
  FCP: {
    description: 'الزمن اللازم لظهور أول عنصر مرئي من الكتالوج أو القائمة.',
    thresholdLabel: 'الهدف ≤ 1.8 ث',
  },
  TTFB: {
    description: 'زمن استجابة الخادم المقاس على شبكات الهاتف 4G/5G والألياف.',
    thresholdLabel: 'الهدف ≤ 800 مللي ث',
  },
};

export function translateVital(
  vital: WebVitalMetric,
  lang: Language,
): { description: string; thresholdLabel: string } {
  if (lang === 'fr') {
    return {
      description: vital.description,
      thresholdLabel: vital.thresholdLabel,
    };
  }
  return (
    VITAL_AR_MAP[vital.id] ?? {
      description: vital.description,
      thresholdLabel: vital.thresholdLabel,
    }
  );
}

const OPPORTUNITY_AR_MAP: Record<string, { title: string; detail: string }> = {
  'webp-hero': {
    title: 'تحويل صور المنتجات إلى صيغتي WebP / AVIF',
    detail:
      'ضغط صور البانر ومعارض المنتجات لتقليل حجم التحميل على شبكات الهاتف 4G.',
  },
  'render-blocking-js': {
    title: 'تأجيل السكربتات غير الضرورية التي تمنع العرض الأولي',
    detail:
      'تأجيل تحميل إضافات الدردشة والتتبع إلى ما بعد عرض محتوى الصفحة الأساسي.',
  },
  'unused-css': {
    title: 'تنظيف ملفات CSS غير المستخدمة في القالب',
    detail:
      'إزالة الأنماط غير المستعملة من صفحات المنتجات والتصنيفات لتسريع الرسم الأولي.',
  },
  'font-preload': {
    title: 'التحميل المسبق للخطوط وتفعيل font-display: swap',
    detail:
      'تجنب إخفاء النصوص أو اهتزاز التخطيط (CLS) أثناء تحميل الخطوط العربية واللاتينية.',
  },
};

export function translateOpportunity(
  opp: SpeedOpportunity,
  lang: Language,
): { title: string; detail: string } {
  if (lang === 'fr') {
    return { title: opp.title, detail: opp.detail };
  }
  const exact = OPPORTUNITY_AR_MAP[opp.id];
  if (exact) return exact;

  // Fallback pattern matching for generated opportunities
  const lower = opp.title.toLowerCase();
  if (lower.includes('webp') || lower.includes('image') || lower.includes('avif')) {
    return OPPORTUNITY_AR_MAP['webp-hero'];
  }
  if (lower.includes('javascript') || lower.includes('script') || lower.includes('js')) {
    return OPPORTUNITY_AR_MAP['render-blocking-js'];
  }
  if (lower.includes('css')) {
    return OPPORTUNITY_AR_MAP['unused-css'];
  }
  if (lower.includes('police') || lower.includes('font')) {
    return OPPORTUNITY_AR_MAP['font-preload'];
  }

  return { title: opp.title, detail: opp.detail };
}

export function translateSeverityLabel(
  severity: CheckSeverity,
  lang: Language,
): string {
  const t = translations[lang].seoTab;
  if (severity === 'critique') return t.severityCritical;
  if (severity === 'ameliorer') return t.severityImprove;
  return t.severityPassed;
}
