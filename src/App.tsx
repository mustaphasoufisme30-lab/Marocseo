import {
  Check,
  FileDown,
  Gauge,
  LineChart,
  ShieldCheck,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { AuditSearchSection } from './components/AuditSearchSection';
import { AuditSkeleton } from './components/AuditSkeleton';
import { Header } from './components/Header';
import { PageSpeedTab } from './components/PageSpeedTab';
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
  clearGoogleApiCredentials,
  type GoogleApiCredentials,
  hasGscOAuthClientId,
  loadGoogleApiCredentials,
  purgeLegacyPageSpeedKey,
  saveGoogleApiCredentials,
  type ServerApiConfigStatus,
} from './utils/googleApiConfig';
import {
  fetchPageSpeedInsights,
  fetchPageSpeedStrategy,
  fetchServerApiConfigStatus,
  initiateGoogleSearchConsoleAuth,
  type MissingCredentialType,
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
import { runMoroccoSeoHtmlAudit } from './utils/seoHtmlAnalyzer';

const DEFAULT_URL = PRESET_STORES[0].url;

export default function App() {
  const [inputUrl, setInputUrl] = useState<string>(DEFAULT_URL);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [isRetryingHtml, setIsRetryingHtml] = useState<boolean>(false);
  const [loadingPageSpeedStrategy, setLoadingPageSpeedStrategy] =
    useState<DeviceStrategy | null>(null);
  const [report, setReport] = useState<AuditReport>(() =>
    generateAuditReport(DEFAULT_URL),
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

  // Public OAuth Client ID (local fallback) + server-side security status
  const [apiCredentials, setApiCredentials] = useState<GoogleApiCredentials>(() =>
    loadGoogleApiCredentials(),
  );
  const [serverApiStatus, setServerApiStatus] = useState<ServerApiConfigStatus>({
    pageSpeedServerConfigured: false,
    gscServerClientIdConfigured: false,
    gscServerClientId: '',
  });
  const [isCheckingServerStatus, setIsCheckingServerStatus] =
    useState<boolean>(false);
  const [isApiSettingsOpen, setIsApiSettingsOpen] = useState<boolean>(false);
  const [apiAlertMessage, setApiAlertMessage] = useState<string | null>(null);
  const [apiFocusField, setApiFocusField] =
    useState<MissingCredentialType | null>(null);
  const [apiStatusNotice, setApiStatusNotice] = useState<string | null>(null);
  const [auditSourceNotice, setAuditSourceNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const pdfTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const analyticsRequestSeqRef = useRef<number>(0);

  const refreshServerConfigStatus = async () => {
    setIsCheckingServerStatus(true);
    const status = await fetchServerApiConfigStatus();
    setServerApiStatus(status);
    setIsCheckingServerStatus(false);
  };

  // Wipe any legacy PageSpeed key from localStorage, load GIS script, and check server config status
  useEffect(() => {
    purgeLegacyPageSpeedKey();
    void refreshServerConfigStatus();
    loadGoogleIdentityScript().catch(() => {
      // Handled gracefully with user feedback if user attempts OAuth sign-in
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pdfTimerRef.current !== null) window.clearTimeout(pdfTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const showTemporaryStatus = (message: string) => {
    setApiStatusNotice(message);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setApiStatusNotice(null);
    }, 5500);
  };

  const openApiSettings = (
    alertMsg: string | null = null,
    focus: MissingCredentialType | null = null,
  ) => {
    setApiCredentials(loadGoogleApiCredentials());
    void refreshServerConfigStatus();
    setApiAlertMessage(alertMsg);
    setApiFocusField(focus);
    setIsApiSettingsOpen(true);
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
      setGscError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données Search Console pour cette propriété.',
      );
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
      setGscError(
        err instanceof Error
          ? err.message
          : 'Impossible de récupérer la liste de vos sites vérifiés Search Console.',
      );
    }
  };

  const handleConnectGsc = async () => {
    const authInit = initiateGoogleSearchConsoleAuth(undefined, serverApiStatus);
    if (!authInit.ok) {
      openApiSettings(authInit.error, authInit.missingCredential);
      return;
    }

    setApiCredentials(loadGoogleApiCredentials());
    setIsConnectingGsc(true);
    setGscError(null);

    try {
      await loadGoogleIdentityScript();
      const { accessToken } = await requestGscAccessToken(authInit.clientId);
      setGscAccessToken(accessToken);
      setIsConnectingGsc(false);
      setActiveTab('gsc');
      showTemporaryStatus('Google Search Console connectée.');
      await loadVerifiedSitesWithToken(accessToken, report.domain);
    } catch (err) {
      setIsConnectingGsc(false);
      const message =
        err instanceof Error
          ? err.message
          : 'Échec de la connexion Google Search Console.';
      setGscError(message);
      setActiveTab('gsc');
    }
  };

  const handleDisconnectGsc = () => {
    analyticsRequestSeqRef.current += 1;
    if (gscAccessToken) {
      revokeGscAccessToken(gscAccessToken);
    }
    setGscAccessToken(null);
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

  const runAuditForUrl = async (rawUrl: string) => {
    const validation = validateAndNormalizeUrl(rawUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      setUrlError(validation.error ?? 'URL invalide.');
      return;
    }

    setUrlError(null);
    setPdfNotice(null);
    setAuditSourceNotice(null);
    setInputUrl(validation.normalizedUrl);
    setIsAuditing(true);

    const baseReport = generateAuditReport(validation.normalizedUrl);

    // Run HTML SEO crawl (server relay + CORS fallbacks) and PageSpeed Insights (server-side proxy, strategy=mobile) in parallel
    const [seoHtmlResult, psiResult] = await Promise.all([
      runMoroccoSeoHtmlAudit(validation.normalizedUrl),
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

    setReport({
      ...baseReport,
      storeName: seoHtmlResult.detectedStoreName ?? baseReport.storeName,
      platform: detectedPlatform,
      marketSummary: `${detectedPlatform} · Marché Maroc (MAD / FR-AR)`,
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
    const seoHtmlResult = await runMoroccoSeoHtmlAudit(report.url);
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

  const handleSaveApiCredentials = (next: GoogleApiCredentials) => {
    const saved = saveGoogleApiCredentials(next);
    setApiCredentials(saved);
    setUrlError(null);
    setApiAlertMessage(null);
    setApiFocusField(null);
    setIsApiSettingsOpen(false);
    showTemporaryStatus('ID Client OAuth enregistré dans le navigateur.');
  };

  const handleClearApiCredentials = () => {
    const cleared = clearGoogleApiCredentials();
    setApiCredentials(cleared);
    if (gscAccessToken) {
      revokeGscAccessToken(gscAccessToken);
    }
    setGscAccessToken(null);
    setGscSites([]);
    setSelectedGscSiteUrl('');
    setGscLiveAnalytics(null);
    setGscError(null);
    setAuditSourceNotice(null);
    showTemporaryStatus('Identifiant OAuth local réinitialisé.');
  };

  const handleNavigateTab = (tab: AuditTabId) => {
    setActiveTab(tab);
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFocusSearch = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    searchInputRef.current?.focus();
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
  const hasAnyConfiguredKey =
    serverApiStatus.pageSpeedServerConfigured ||
    hasGscOAuthClientId(apiCredentials, serverApiStatus);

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
        activeTab={activeTab}
        isGscConnected={isGscConnected}
        isConnectingGsc={isConnectingGsc}
        hasConfiguredKeys={hasAnyConfiguredKey}
        onNavigateTab={handleNavigateTab}
        onFocusSearch={handleFocusSearch}
        onConnectGsc={() => void handleConnectGsc()}
        onDisconnectGsc={handleDisconnectGsc}
        onOpenApiSettings={() => openApiSettings(null, null)}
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
          className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
        >
          {/* Results Header Row with "Télécharger le rapport PDF" */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2
                id="results-heading"
                className="font-display text-xl font-bold tracking-tight text-slate-950 sm:text-2xl truncate"
              >
                {report.storeName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <span className="font-mono text-slate-800">{report.url}</span>
                <span aria-hidden="true">·</span>
                <span>{report.marketSummary}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Audité le {report.auditedAtLabel}</span>
              </div>
              {auditSourceNotice && (
                <p className="mt-1.5 text-xs text-slate-500">{auditSourceNotice}</p>
              )}
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:items-end shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isAuditing}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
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
              className="flex items-center gap-1 overflow-x-auto border-b border-slate-200"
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
                    className={`group relative inline-flex min-h-12 cursor-pointer items-center gap-2.5 border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-700 ${
                      isSelected
                        ? 'border-emerald-700 text-slate-950'
                        : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-950'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? 'text-emerald-700' : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isSelected ? 'text-emerald-800' : 'text-slate-400'
                      }`}
                    >
                      {tab.metricSummary}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Container (Single-Elevation Depth) */}
            <div className="mt-6">
              {isAuditing ? (
                <AuditSkeleton />
              ) : (
                <div
                  id={`panel-${activeTab}`}
                  role="tabpanel"
                  aria-labelledby={`tab-${activeTab}`}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {activeTab === 'seo' && (
                    <SeoEcommerceTab
                      report={report}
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
                      onOpenApiSettings={() => openApiSettings(null, 'pagespeed')}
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
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p>MarocSEO Audit · Outil d&apos;audit SEO pour le e-commerce au Maroc</p>
          <p>Relais serveur sécurisé · Export PDF</p>
        </div>
      </footer>

      <ApiSettingsModal
        isOpen={isApiSettingsOpen}
        credentials={apiCredentials}
        serverStatus={serverApiStatus}
        isCheckingServerStatus={isCheckingServerStatus}
        alertMessage={apiAlertMessage}
        focusField={apiFocusField}
        onClose={() => {
          setIsApiSettingsOpen(false);
          setApiAlertMessage(null);
          setApiFocusField(null);
        }}
        onRefreshServerStatus={() => void refreshServerConfigStatus()}
        onSave={handleSaveApiCredentials}
        onClear={handleClearApiCredentials}
      />
    </div>
  );
}
