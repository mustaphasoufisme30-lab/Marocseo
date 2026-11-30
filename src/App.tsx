import {
  Check,
  FileDown,
  Gauge,
  LineChart,
  ShieldCheck,
} from 'lucide-react';
import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from 'react';
import { AuditSearchSection } from './components/AuditSearchSection';
import { AuditSkeleton } from './components/AuditSkeleton';
import { Header } from './components/Header';
import { LegalPage } from './components/LegalPage';
import { PageSpeedTab } from './components/PageSpeedTab';
import { PaywallModal } from './components/PaywallModal';
import { SearchConsoleTab } from './components/SearchConsoleTab';
import { SeoEcommerceTab } from './components/SeoEcommerceTab';
import type {
  AuditReport,
  AuditTabId,
  DeviceStrategy,
  GscLiveAnalytics,
  GscVerifiedSite,
} from './types/audit';
import {
  generateAuditReport,
  PRESET_STORES,
  validateAndNormalizeUrl,
} from './utils/auditEngine';
import {
  purgeLegacyBrowserApiStorage,
  type ServerApiConfigStatus,
} from './utils/googleApiConfig';
import {
  fetchPageSpeedInsights,
  fetchPageSpeedStrategy,
  fetchServerApiConfigStatus,
  initiateGoogleSearchConsoleAuth,
} from './utils/googleApiServices';
import {
  extractDomainFromSiteUrl,
  fetchGscSearchAnalytics28d,
  fetchGscVerifiedSites,
  loadGoogleIdentityScript,
  requestGscAccessToken,
  revokeGscAccessToken,
} from './utils/gscOAuthService';
import { downloadAuditPdfReport } from './utils/pdfExport';
import {
  canRunAudit,
  loadProLicenseState,
  type ProLicenseState,
  recordFreeAuditUsage,
  saveActivatedProLicense,
} from './utils/proLicense';
import {
  type AppRoute,
  getRouteDocumentTitle,
  resolveAppRoute,
  ROUTE_PATHS,
} from './utils/routing';
import { runSeoHtmlAudit } from './utils/seoHtmlAnalyzer';
import {
  clearDomainSeoHistory,
  getDomainSeoHistory,
  recordDomainSeoScore,
  type SeoScoreHistoryEntry,
} from './utils/seoHistory';

const DEFAULT_URL = PRESET_STORES[0].url;

export default function App() {
  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined'
      ? resolveAppRoute(window.location.pathname)
      : 'home',
  );
  const [inputUrl, setInputUrl] = useState<string>(DEFAULT_URL);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [isRetryingHtml, setIsRetryingHtml] = useState<boolean>(false);
  const [loadingPageSpeedStrategy, setLoadingPageSpeedStrategy] =
    useState<DeviceStrategy | null>(null);
  const [report, setReport] = useState<AuditReport>(() =>
    generateAuditReport(DEFAULT_URL),
  );
  const [seoScoreHistory, setSeoScoreHistory] = useState<SeoScoreHistoryEntry[]>(
    () => getDomainSeoHistory(DEFAULT_URL),
  );
  const [activeTab, setActiveTab] = useState<AuditTabId>('seo');
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  // Real client-side Google OAuth 2.0 (GIS) & Search Console state (access_token kept strictly in React memory)
  const [gscAccessToken, setGscAccessToken] = useState<string | null>(null);
  const [isConnectingGsc, setIsConnectingGsc] = useState<boolean>(false);
  const [gscSites, setGscSites] = useState<GscVerifiedSite[]>([]);
  const [isLoadingGscSites, setIsLoadingGscSites] = useState<boolean>(false);
  const [selectedGscSiteUrl, setSelectedGscSiteUrl] = useState<string>('');
  const [gscLiveAnalytics, setGscLiveAnalytics] =
    useState<GscLiveAnalytics | null>(null);
  const [isLoadingGscAnalytics, setIsLoadingGscAnalytics] =
    useState<boolean>(false);
  const [gscError, setGscError] = useState<string | null>(null);

  // Server-managed API configuration status (no API keys or Client IDs in browser storage)
  const [serverApiStatus, setServerApiStatus] = useState<ServerApiConfigStatus>({
    pageSpeedServerConfigured: false,
    gscServerClientIdConfigured: false,
    gscServerClientId: '',
  });
  const [apiStatusNotice, setApiStatusNotice] = useState<string | null>(null);
  const [auditSourceNotice, setAuditSourceNotice] = useState<string | null>(null);

  // Free trial (2 audits) & Payhip Pro license state persisted in localStorage
  const [proState, setProState] = useState<ProLicenseState>(() =>
    loadProLicenseState(),
  );
  const [paywallModal, setPaywallModal] = useState<{
    open: boolean;
    reason: 'limit_reached' | 'upgrade_click';
  }>({ open: false, reason: 'upgrade_click' });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const pdfTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const analyticsRequestSeqRef = useRef<number>(0);
  const gscAuthAbortRef = useRef<AbortController | null>(null);

  // Wipe any legacy API keys/IDs from localStorage, load GIS script, and read server config status
  useEffect(() => {
    purgeLegacyBrowserApiStorage();
    fetchServerApiConfigStatus()
      .then((status) => setServerApiStatus(status))
      .catch(() => {});
    loadGoogleIdentityScript().catch(() => {
      // Handled gracefully with user feedback if user attempts OAuth sign-in
    });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(resolveAppRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    document.title = getRouteDocumentTitle(currentRoute);
  }, [currentRoute]);

  useEffect(() => {
    return () => {
      if (pdfTimerRef.current !== null) window.clearTimeout(pdfTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      gscAuthAbortRef.current?.abort();
    };
  }, []);

  const navigateToRoute = (target: AppRoute, options?: { scrollToTop?: boolean }) => {
    const targetPath = ROUTE_PATHS[target];
    if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setCurrentRoute(target);
    if (options?.scrollToTop !== false && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFooterRouteClick =
    (target: AppRoute) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
        return;
      }
      e.preventDefault();
      navigateToRoute(target);
    };

  const showTemporaryStatus = (message: string) => {
    setApiStatusNotice(message);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setApiStatusNotice(null);
    }, 5500);
  };

  const loadAnalyticsForSite = async (accessToken: string, siteUrl: string) => {
    if (!siteUrl) return;
    const reqId = ++analyticsRequestSeqRef.current;
    setSelectedGscSiteUrl(siteUrl);
    setIsLoadingGscAnalytics(true);
    setGscError(null);

    try {
      const analytics = await fetchGscSearchAnalytics28d(accessToken, siteUrl);
      if (reqId !== analyticsRequestSeqRef.current) return;
      setGscLiveAnalytics(analytics);
    } catch (err) {
      if (reqId !== analyticsRequestSeqRef.current) return;
      setGscLiveAnalytics(null);
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données Search Console pour cette propriété.';
      if (/expiré/i.test(message)) {
        setGscAccessToken(null);
      }
      setGscError(message);
    } finally {
      if (reqId === analyticsRequestSeqRef.current) {
        setIsLoadingGscAnalytics(false);
      }
    }
  };

  const loadVerifiedSitesWithToken = async (
    accessToken: string,
    preferredDomain: string,
  ) => {
    setIsLoadingGscSites(true);
    setGscError(null);

    try {
      const sites = await fetchGscVerifiedSites(accessToken);
      setGscSites(sites);
      setIsLoadingGscSites(false);

      if (sites.length > 0) {
        const matchedSite =
          sites.find(
            (site) => extractDomainFromSiteUrl(site.siteUrl) === preferredDomain,
          ) ?? sites[0];
        await loadAnalyticsForSite(accessToken, matchedSite.siteUrl);
      } else {
        setSelectedGscSiteUrl('');
        setGscLiveAnalytics(null);
      }
    } catch (err) {
      setIsLoadingGscSites(false);
      setGscSites([]);
      setSelectedGscSiteUrl('');
      setGscLiveAnalytics(null);
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de récupérer la liste de vos sites vérifiés Search Console.';
      if (/expiré/i.test(message)) {
        setGscAccessToken(null);
      }
      setGscError(message);
    }
  };

  const handleConnectGsc = async () => {
    // Cancel any previous stalled OAuth attempt so re-clicking always starts fresh
    if (gscAuthAbortRef.current) {
      gscAuthAbortRef.current.abort();
    }
    const controller = new AbortController();
    gscAuthAbortRef.current = controller;

    // Fast synchronous path: if server Client ID and GIS script are already loaded,
    // call requestGscAccessToken BEFORE any await so browsers preserve the click user gesture.
    const hasReadyClientId = serverApiStatus.gscServerClientId.trim().length > 0;
    const hasReadyGis =
      typeof window !== 'undefined' &&
      typeof window.google?.accounts?.oauth2?.initTokenClient === 'function';

    let tokenPromise: Promise<{ accessToken: string; expiresIn?: number }>;

    if (hasReadyClientId && hasReadyGis) {
      setIsConnectingGsc(true);
      setGscError(null);
      tokenPromise = requestGscAccessToken(serverApiStatus.gscServerClientId, {
        signal: controller.signal,
      });
    } else {
      setIsConnectingGsc(true);
      setGscError(null);

      let effectiveStatus = serverApiStatus;
      if (!effectiveStatus.gscServerClientId) {
        effectiveStatus = await fetchServerApiConfigStatus();
        if (controller.signal.aborted) return;
        setServerApiStatus(effectiveStatus);
      }

      const authInit = initiateGoogleSearchConsoleAuth(effectiveStatus);
      if (!authInit.ok) {
        setIsConnectingGsc(false);
        setGscError(authInit.error);
        navigateToRoute('home', { scrollToTop: false });
        setActiveTab('gsc');
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
        return;
      }

      try {
        await loadGoogleIdentityScript();
      } catch (err) {
        if (controller.signal.aborted) return;
        setIsConnectingGsc(false);
        setGscError(
          err instanceof Error
            ? err.message
            : 'Impossible de charger Google Identity Services.',
        );
        navigateToRoute('home', { scrollToTop: false });
        setActiveTab('gsc');
        return;
      }

      if (controller.signal.aborted) return;
      tokenPromise = requestGscAccessToken(authInit.clientId, {
        signal: controller.signal,
      });
    }

    try {
      const { accessToken } = await tokenPromise;
      if (controller.signal.aborted) return;
      gscAuthAbortRef.current = null;
      setGscAccessToken(accessToken);
      setIsConnectingGsc(false);
      navigateToRoute('home', { scrollToTop: false });
      setActiveTab('gsc');
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
      showTemporaryStatus('Google Search Console connectée.');
      await loadVerifiedSitesWithToken(accessToken, report.domain);
    } catch (err) {
      if (controller.signal.aborted) return;
      gscAuthAbortRef.current = null;
      setIsConnectingGsc(false);
      const message =
        err instanceof Error
          ? err.message
          : 'Échec de la connexion Google Search Console.';
      if (message !== 'CANCELLED') {
        setGscError(message);
        navigateToRoute('home', { scrollToTop: false });
        setActiveTab('gsc');
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
      }
    }
  };

  const handleDisconnectGsc = () => {
    analyticsRequestSeqRef.current += 1;
    if (gscAuthAbortRef.current) {
      gscAuthAbortRef.current.abort();
      gscAuthAbortRef.current = null;
    }
    if (gscAccessToken) {
      revokeGscAccessToken(gscAccessToken);
    }
    setGscAccessToken(null);
    setIsConnectingGsc(false);
    setGscSites([]);
    setSelectedGscSiteUrl('');
    setGscLiveAnalytics(null);
    setIsLoadingGscSites(false);
    setIsLoadingGscAnalytics(false);
    setGscError(null);
    showTemporaryStatus('Google Search Console déconnectée.');
  };

  const handleSelectGscSite = (siteUrl: string) => {
    if (!gscAccessToken || !siteUrl) return;
    void loadAnalyticsForSite(gscAccessToken, siteUrl);
  };

  const handleOpenPaywall = (reason: 'limit_reached' | 'upgrade_click') => {
    setPaywallModal({ open: true, reason });
  };

  const handleProActivated = (licenseKey: string) => {
    setProState((prev) => saveActivatedProLicense(licenseKey, prev));
    setPaywallModal((prev) => ({ ...prev, open: false }));
    showTemporaryStatus('Clé valide, accès débloqué');
  };

  const runAuditForUrl = async (rawUrl: string) => {
    if (!canRunAudit(proState)) {
      handleOpenPaywall('limit_reached');
      return;
    }

    const validation = validateAndNormalizeUrl(rawUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      setUrlError(validation.error ?? 'URL invalide.');
      return;
    }

    if (!proState.isPro) {
      setProState((prev) => recordFreeAuditUsage(prev));
    }

    setUrlError(null);
    setPdfNotice(null);
    setAuditSourceNotice(null);
    setInputUrl(validation.normalizedUrl);
    setIsAuditing(true);

    const baseReport = generateAuditReport(validation.normalizedUrl);

    // Run HTML SEO crawl (server relay + CORS fallbacks) and PageSpeed Insights (server-side proxy, strategy=mobile) in parallel
    const [seoHtmlResult, psiResult] = await Promise.all([
      runSeoHtmlAudit(validation.normalizedUrl),
      fetchPageSpeedInsights(validation.normalizedUrl),
    ]);

    if (psiResult.serverKeyMissing) {
      setServerApiStatus((prev) => ({
        ...prev,
        pageSpeedServerConfigured: false,
      }));
    } else if (psiResult.source === 'live') {
      setServerApiStatus((prev) => ({
        ...prev,
        pageSpeedServerConfigured: true,
      }));
    }

    const now = new Date();
    const formattedDate = now.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const formattedTime = now.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const detectedPlatform =
      seoHtmlResult.seoCrawlStatus === 'live'
        ? seoHtmlResult.detectedPlatform
        : baseReport.platform;

    const nextHistory = recordDomainSeoScore({
      domainOrUrl: baseReport.domain,
      score: seoHtmlResult.seoScore,
      timestampIso: now.toISOString(),
      crawlStatus: seoHtmlResult.seoCrawlStatus,
    });
    setSeoScoreHistory(nextHistory);

    setReport({
      ...baseReport,
      storeName: seoHtmlResult.detectedStoreName ?? baseReport.storeName,
      platform: detectedPlatform,
      marketSummary: `${detectedPlatform} · E-commerce International`,
      auditedAtIso: now.toISOString(),
      auditedAtLabel: `${formattedDate} à ${formattedTime}`,
      seoCrawlStatus: seoHtmlResult.seoCrawlStatus,
      seoProxyUsed: seoHtmlResult.seoProxyUsed,
      seoBlockedReason: seoHtmlResult.seoBlockedReason,
      seoScore: seoHtmlResult.seoScore,
      seoPillars: seoHtmlResult.seoPillars,
      seoChecks: seoHtmlResult.seoChecks,
      pageSpeed: psiResult.pageSpeed,
    });
    setAuditSourceNotice(psiResult.notice ?? null);
    setIsAuditing(false);
  };

  const handleRetryHtmlAudit = async () => {
    setIsRetryingHtml(true);
    const seoHtmlResult = await runSeoHtmlAudit(report.url);
    const retryNowIso = new Date().toISOString();
    const nextHistory = recordDomainSeoScore({
      domainOrUrl: report.domain,
      score: seoHtmlResult.seoScore,
      timestampIso: retryNowIso,
      crawlStatus: seoHtmlResult.seoCrawlStatus,
    });
    setSeoScoreHistory(nextHistory);
    setReport((prev) => ({
      ...prev,
      storeName: seoHtmlResult.detectedStoreName ?? prev.storeName,
      platform:
        seoHtmlResult.seoCrawlStatus === 'live'
          ? seoHtmlResult.detectedPlatform
          : prev.platform,
      seoCrawlStatus: seoHtmlResult.seoCrawlStatus,
      seoProxyUsed: seoHtmlResult.seoProxyUsed,
      seoBlockedReason: seoHtmlResult.seoBlockedReason,
      seoScore: seoHtmlResult.seoScore,
      seoPillars: seoHtmlResult.seoPillars,
      seoChecks: seoHtmlResult.seoChecks,
    }));
    setIsRetryingHtml(false);
  };

  const handleClearDomainHistory = () => {
    clearDomainSeoHistory(report.domain);
    setSeoScoreHistory([]);
  };

  const handleRequestPageSpeedStrategy = async (strategy: DeviceStrategy) => {
    setLoadingPageSpeedStrategy(strategy);
    const res = await fetchPageSpeedStrategy(report.url, strategy);
    setLoadingPageSpeedStrategy(null);

    if (res.serverKeyMissing) {
      setServerApiStatus((prev) => ({
        ...prev,
        pageSpeedServerConfigured: false,
      }));
    } else if (res.source === 'live') {
      setServerApiStatus((prev) => ({
        ...prev,
        pageSpeedServerConfigured: true,
      }));
    }

    setReport((prev) => ({
      ...prev,
      pageSpeed: {
        ...prev.pageSpeed,
        [strategy]: res.profile,
      },
    }));
    setAuditSourceNotice(res.notice);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runAuditForUrl(inputUrl);
  };

  const handleSelectPreset = (presetUrl: string) => {
    setInputUrl(presetUrl);
    void runAuditForUrl(presetUrl);
  };

  const handleNavigateTab = (tab: AuditTabId) => {
    const wasAway = currentRoute !== 'home';
    if (wasAway) {
      navigateToRoute('home', { scrollToTop: false });
    }
    setActiveTab(tab);
    window.setTimeout(
      () => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
      wasAway ? 40 : 0,
    );
  };

  const handleFocusSearch = () => {
    const wasAway = currentRoute !== 'home';
    if (wasAway) {
      navigateToRoute('home');
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.setTimeout(
      () => {
        searchInputRef.current?.focus();
      },
      wasAway ? 40 : 0,
    );
  };

  const handleDownloadPdf = () => {
    const fileName = downloadAuditPdfReport(report, null, gscLiveAnalytics);
    setPdfNotice(`Rapport téléchargé : ${fileName}`);
    if (pdfTimerRef.current !== null) {
      window.clearTimeout(pdfTimerRef.current);
    }
    pdfTimerRef.current = window.setTimeout(() => {
      setPdfNotice(null);
    }, 5000);
  };

  const isGscConnected = gscAccessToken !== null;

  const tabs: Array<{
    id: AuditTabId;
    label: string;
    metricSummary: string;
    Icon: typeof ShieldCheck;
  }> = [
    {
      id: 'seo',
      label: 'Score SEO E-commerce',
      metricSummary:
        report.seoCrawlStatus === 'blocked' ? 'Bloqué' : `${report.seoScore}/100`,
      Icon: ShieldCheck,
    },
    {
      id: 'pagespeed',
      label: 'Vitesse (PageSpeed)',
      metricSummary: `${report.pageSpeed.mobile.performanceScore}/100`,
      Icon: Gauge,
    },
    {
      id: 'gsc',
      label: 'Données Search Console',
      metricSummary: isGscConnected ? 'Connectée' : 'Aperçu',
      Icon: LineChart,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header
        currentRoute={currentRoute}
        activeTab={activeTab}
        isGscConnected={isGscConnected}
        isConnectingGsc={isConnectingGsc}
        isPro={proState.isPro}
        auditsRemaining={proState.auditsRemaining}
        onNavigateTab={handleNavigateTab}
        onFocusSearch={handleFocusSearch}
        onConnectGsc={() => void handleConnectGsc()}
        onDisconnectGsc={handleDisconnectGsc}
        onOpenPaywall={() =>
          handleOpenPaywall(
            proState.isLimitReached ? 'limit_reached' : 'upgrade_click',
          )
        }
      />

      {apiStatusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-emerald-200 bg-emerald-50"
        >
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2.5 text-sm font-medium text-emerald-950 sm:px-6 lg:px-8">
            <span className="inline-flex items-center gap-2">
              <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{apiStatusNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setApiStatusNotice(null)}
              className="cursor-pointer text-xs font-semibold text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentRoute === 'privacy' || currentRoute === 'terms' ? (
          <LegalPage page={currentRoute} onNavigateRoute={navigateToRoute} />
        ) : (
          <>
        <AuditSearchSection
          inputUrl={inputUrl}
          errorMessage={urlError}
          isAuditing={isAuditing}
          currentDomain={report.domain}
          inputRef={searchInputRef}
          onInputChange={(val) => {
            setInputUrl(val);
            if (urlError) setUrlError(null);
          }}
          onSubmitAudit={handleFormSubmit}
          onSelectPreset={handleSelectPreset}
        />

        {/* Results Dashboard Section */}
        <section
          ref={resultsRef}
          aria-labelledby="results-heading"
          className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8"
        >
          {/* Results Header Row with "Télécharger le rapport PDF" */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2
                id="results-heading"
                className="truncate font-display text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
              >
                {report.storeName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <span className="font-mono font-medium text-slate-800">{report.url}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>{report.marketSummary}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="tabular-nums">Audité le {report.auditedAtLabel}</span>
              </div>
              {auditSourceNotice && (
                <p className="mt-1.5 text-xs text-slate-500">{auditSourceNotice}</p>
              )}
            </div>

            <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isAuditing}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Télécharger le rapport PDF</span>
              </button>
              {pdfNotice && (
                <p
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{pdfNotice}</span>
                </p>
              )}
            </div>
          </div>

          {/* 3-Tab Navigation Bar */}
          <div className="mt-6">
            <div
              role="tablist"
              aria-label="Sections des résultats de l'audit"
              className="flex items-center gap-1 overflow-x-auto border-b border-slate-200/80"
            >
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                const Icon = tab.Icon;

                return (
                  <button
                    key={tab.id}
                    id={`tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`group relative inline-flex min-h-12 cursor-pointer items-center gap-2.5 border-b-2 px-4 py-3 text-sm font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                      isSelected
                        ? 'border-emerald-600 text-slate-950'
                        : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-950'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        isSelected
                          ? 'text-emerald-600'
                          : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums transition-colors ${
                        isSelected ? 'font-semibold text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {tab.metricSummary}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Container (Single-Elevation SaaS Card + Smooth Tab Transition) */}
            <div className="mt-6">
              {isAuditing ? (
                <AuditSkeleton />
              ) : (
                <div
                  key={activeTab}
                  id={`panel-${activeTab}`}
                  role="tabpanel"
                  aria-labelledby={`tab-${activeTab}`}
                  className="animate-tab-enter overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.03)]"
                >
                  {activeTab === 'seo' && (
                    <SeoEcommerceTab
                      report={report}
                      scoreHistory={seoScoreHistory}
                      onClearHistory={handleClearDomainHistory}
                      isRetryingHtml={isRetryingHtml}
                      onRetryHtmlAudit={() => void handleRetryHtmlAudit()}
                    />
                  )}
                  {activeTab === 'pagespeed' && (
                    <PageSpeedTab
                      report={report}
                      loadingStrategy={loadingPageSpeedStrategy}
                      onRequestStrategyAudit={(strategy) =>
                        void handleRequestPageSpeedStrategy(strategy)
                      }
                    />
                  )}
                  {activeTab === 'gsc' && (
                    <SearchConsoleTab
                      report={report}
                      isGscConnected={isGscConnected}
                      isConnectingGsc={isConnectingGsc}
                      gscSites={gscSites}
                      isLoadingSites={isLoadingGscSites}
                      selectedSiteUrl={selectedGscSiteUrl}
                      liveAnalytics={gscLiveAnalytics}
                      isLoadingAnalytics={isLoadingGscAnalytics}
                      gscError={gscError}
                      onConnectGsc={() => void handleConnectGsc()}
                      onDisconnectGsc={handleDisconnectGsc}
                      onSelectSite={handleSelectGscSite}
                      onRetrySites={() => {
                        if (gscAccessToken) {
                          void loadVerifiedSitesWithToken(gscAccessToken, report.domain);
                        }
                      }}
                      onRetryAnalytics={() => {
                        if (gscAccessToken && selectedGscSiteUrl) {
                          void loadAnalyticsForSite(gscAccessToken, selectedGscSiteUrl);
                        }
                      }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center sm:justify-start sm:text-left">
            <span className="font-semibold text-slate-800">MarocSEO Audit</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>Conçu pour les e-commerçants au Maroc</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-500">copyright@Mahfoudigital 2026</span>
          </p>
          <nav
            aria-label="Liens légaux"
            className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5"
          >
            <a
              href="/privacy"
              onClick={handleFooterRouteClick('privacy')}
              aria-current={currentRoute === 'privacy' ? 'page' : undefined}
              className={`transition-colors hover:text-slate-950 hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                currentRoute === 'privacy'
                  ? 'font-semibold text-slate-950 underline decoration-emerald-600'
                  : 'text-slate-600'
              }`}
            >
              Politique de confidentialité
            </a>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <a
              href="/terms"
              onClick={handleFooterRouteClick('terms')}
              aria-current={currentRoute === 'terms' ? 'page' : undefined}
              className={`transition-colors hover:text-slate-950 hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
                currentRoute === 'terms'
                  ? 'font-semibold text-slate-950 underline decoration-emerald-600'
                  : 'text-slate-600'
              }`}
            >
              Conditions d&apos;utilisation
            </a>
          </nav>
        </div>
      </footer>

      <PaywallModal
        isOpen={paywallModal.open}
        reason={paywallModal.reason}
        auditsRemaining={proState.auditsRemaining}
        onClose={() => setPaywallModal((prev) => ({ ...prev, open: false }))}
        onActivated={handleProActivated}
      />
    </div>
  );
}
