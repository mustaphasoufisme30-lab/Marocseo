import {
  Check,
  FileDown,
  Gauge,
  Globe,
  LineChart,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from 'react';
import { AuditSearchSection } from './components/AuditSearchSection';
import { AuditSkeleton } from './components/AuditSkeleton';
import { Header } from './components/Header';
import { LegalPage } from './components/LegalPage';
import { PageSpeedTab } from './components/PageSpeedTab';
import { PaywallModal } from './components/PaywallModal';
import { ProposedFixesSection } from './components/ProposedFixesSection';
import { SearchConsoleTab } from './components/SearchConsoleTab';
import { SeoEcommerceTab } from './components/SeoEcommerceTab';
import { useLanguage } from './i18n/LanguageContext';
import type {
  AuditReport,
  AuditTabId,
  DeviceStrategy,
  GscLiveAnalytics,
  GscPeriod,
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
  addCustomGscSiteToList,
  findMatchingVerifiedSite,
  reconcileRefreshedGscSites,
} from './utils/gscDomainManager';
import {
  disconnectGscServerSession,
  fetchGscAnalyticsFromServer,
  fetchGscOAuthUrl,
  fetchGscServerSession,
  fetchGscSitesFromServer,
  GscApiError,
  loadGoogleIdentityScript,
  requestGscAccessToken,
  revokeGscAccessToken,
} from './utils/gscOAuthService';
import { downloadAuditPdfReport } from './utils/pdfExport';
import {
  canRunAudit,
  loadProLicenseState,
  type ProLicenseState,
  saveActivatedProLicense,
} from './utils/proLicense';
import {
  type AppRoute,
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
  const { t } = useLanguage();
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
  const [activeTab, setActiveTab] = useState<AuditTabId>(() => {
    if (typeof window === 'undefined') return 'seo';
    const params = new URLSearchParams(window.location.search);
    return params.get('gsc_connected') === '1' || params.has('gsc_error')
      ? 'gsc'
      : 'seo';
  });
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  // Real Google Search Console OAuth 2.0 state:
  // - Server-side HttpOnly cookie session (when GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET are set)
  // - Client-side GIS Bearer token kept strictly in React memory (when only GOOGLE_CLIENT_ID is set)
  const [gscAccessToken, setGscAccessToken] = useState<string | null>(null);
  const [gscServerSessionActive, setGscServerSessionActive] =
    useState<boolean>(false);
  const [isConnectingGsc, setIsConnectingGsc] = useState<boolean>(false);
  const [gscSites, setGscSites] = useState<GscVerifiedSite[]>([]);
  const [isLoadingGscSites, setIsLoadingGscSites] = useState<boolean>(false);
  const [selectedGscSiteUrl, setSelectedGscSiteUrl] = useState<string>('');
  const [gscLivePeriod, setGscLivePeriod] = useState<GscPeriod>('28d');
  const [gscLiveAnalytics, setGscLiveAnalytics] =
    useState<GscLiveAnalytics | null>(null);
  const [isLoadingGscAnalytics, setIsLoadingGscAnalytics] =
    useState<boolean>(false);
  const [gscError, setGscError] = useState<string | null>(null);
  const [gscNeedsReconnect, setGscNeedsReconnect] = useState<boolean>(false);
  const [gscCustomSites, setGscCustomSites] = useState<GscVerifiedSite[]>([]);
  const [gscNewlyAddedSiteUrls, setGscNewlyAddedSiteUrls] = useState<string[]>([]);
  const [gscRefreshFeedback, setGscRefreshFeedback] = useState<{
    totalCount: number;
    addedSiteUrls: string[];
  } | null>(null);

  // Server-managed API configuration status (no API keys or Client IDs in browser storage)
  const [serverApiStatus, setServerApiStatus] = useState<ServerApiConfigStatus>({
    pageSpeedServerConfigured: false,
    gscServerClientIdConfigured: false,
    gscServerClientId: '',
    gscOAuthCodeFlowConfigured: false,
  });
  const [apiStatusNotice, setApiStatusNotice] = useState<string | null>(null);
  const [auditSourceNotice, setAuditSourceNotice] = useState<string | null>(null);

  // Payhip Pro license state persisted in localStorage
  const [proState, setProState] = useState<ProLicenseState>(() =>
    loadProLicenseState(),
  );
  const [paywallModal, setPaywallModal] = useState<{
    open: boolean;
    reason: 'pro_required' | 'upgrade_click';
  }>({ open: false, reason: 'upgrade_click' });

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const pdfTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<number | null>(null);
  const analyticsRequestSeqRef = useRef<number>(0);
  const gscAuthAbortRef = useRef<AbortController | null>(null);
  const gscPopupPollRef = useRef<number | null>(null);
  const initialGscReturnRef = useRef<{
    returnedConnected: boolean;
    returnedError: string | null;
  } | null>(null);
  const reportDomainRef = useRef<string>(report.domain);
  reportDomainRef.current = report.domain;
  const gscSitesRef = useRef<GscVerifiedSite[]>(gscSites);
  gscSitesRef.current = gscSites;
  const gscCustomSitesRef = useRef<GscVerifiedSite[]>(gscCustomSites);
  gscCustomSitesRef.current = gscCustomSites;
  const selectedGscSiteUrlRef = useRef<string>(selectedGscSiteUrl);
  selectedGscSiteUrlRef.current = selectedGscSiteUrl;

  // Wipe legacy browser keys, load server config + GIS script, and restore any existing HttpOnly GSC session
  useEffect(() => {
    let active = true;
    purgeLegacyBrowserApiStorage();
    fetchServerApiConfigStatus()
      .then((status) => {
        if (active) setServerApiStatus(status);
      })
      .catch(() => {});
    loadGoogleIdentityScript().catch(() => {
      // Handled gracefully with user feedback if user attempts OAuth sign-in
    });

    // Capture URL return params once (StrictMode-safe) for mobile full-page redirect fallback
    if (initialGscReturnRef.current === null) {
      const params =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search)
          : new URLSearchParams();
      initialGscReturnRef.current = {
        returnedConnected: params.get('gsc_connected') === '1',
        returnedError: params.get('gsc_error'),
      };
      if (
        initialGscReturnRef.current.returnedConnected ||
        initialGscReturnRef.current.returnedError
      ) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('gsc_connected');
        cleanUrl.searchParams.delete('gsc_error');
        window.history.replaceState({}, '', cleanUrl.pathname + cleanUrl.search);
      }
    }

    const { returnedConnected, returnedError } = initialGscReturnRef.current;

    if (returnedError) {
      setGscError(returnedError);
      setGscNeedsReconnect(true);
      setActiveTab('gsc');
    }

    fetchGscServerSession()
      .then((session) => {
        if (!active) return;
        if (session.connected) {
          setGscServerSessionActive(true);
          if (returnedConnected) {
            setActiveTab('gsc');
          }
          void loadVerifiedSitesWithAuth({
            accessToken: null,
            preferredDomain: reportDomainRef.current,
          });
        } else if (returnedConnected) {
          setGscError(
            "La connexion Google s'est terminée mais la session n'a pas pu être lue. Autorisez les cookies pour ce site et cliquez sur « Reconnecter Google ».",
          );
          setGscNeedsReconnect(true);
          setActiveTab('gsc');
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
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
    document.title = t.routeTitles[currentRoute];
  }, [currentRoute, t]);

  useEffect(() => {
    const handleOAuthMessage = (event: MessageEvent) => {
      if (typeof window === 'undefined') return;
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; error?: string } | null;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'GSC_OAUTH_SUCCESS') {
        if (gscPopupPollRef.current !== null) {
          window.clearInterval(gscPopupPollRef.current);
          gscPopupPollRef.current = null;
        }
        setIsConnectingGsc(false);
        setGscError(null);
        setGscNeedsReconnect(false);
        setGscServerSessionActive(true);
        navigateToRoute('home', { scrollToTop: false });
        setActiveTab('gsc');
        window.setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 40);
        showTemporaryStatus(t.results.gscConnectedNotice);
        void loadVerifiedSitesWithAuth({
          accessToken: null,
          preferredDomain: reportDomainRef.current,
        });
      } else if (data.type === 'GSC_OAUTH_ERROR') {
        if (gscPopupPollRef.current !== null) {
          window.clearInterval(gscPopupPollRef.current);
          gscPopupPollRef.current = null;
        }
        setIsConnectingGsc(false);
        setGscError(
          typeof data.error === 'string' && data.error.trim()
            ? data.error.trim()
            : 'Échec de la connexion Google Search Console.',
        );
        setGscNeedsReconnect(true);
        navigateToRoute('home', { scrollToTop: false });
        setActiveTab('gsc');
      }
    };

    window.addEventListener('message', handleOAuthMessage);
    return () => {
      window.removeEventListener('message', handleOAuthMessage);
    };
  }, [t]);

  useEffect(() => {
    return () => {
      if (pdfTimerRef.current !== null) window.clearTimeout(pdfTimerRef.current);
      if (statusTimerRef.current !== null) window.clearTimeout(statusTimerRef.current);
      if (gscPopupPollRef.current !== null) window.clearInterval(gscPopupPollRef.current);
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

  const loadAnalyticsForSite = async (params: {
    siteUrl: string;
    accessToken: string | null;
    period?: GscPeriod;
    isCustomEntry?: boolean;
  }) => {
    if (!params.siteUrl) return;
    const reqId = ++analyticsRequestSeqRef.current;
    const effectivePeriod = params.period ?? gscLivePeriod;
    setSelectedGscSiteUrl(params.siteUrl);
    setIsLoadingGscAnalytics(true);
    setGscError(null);
    setGscNeedsReconnect(false);

    try {
      const analytics = await fetchGscAnalyticsFromServer({
        siteUrl: params.siteUrl,
        period: effectivePeriod,
        accessToken: params.accessToken,
      });
      if (reqId !== analyticsRequestSeqRef.current) return;

      // If the server auto-resolved an alternate verified property format (e.g. sc-domain: vs https://),
      // sync the selector & dropdown list cleanly so the user sees the real verified property.
      if (analytics.siteUrl && analytics.siteUrl !== params.siteUrl) {
        setSelectedGscSiteUrl(analytics.siteUrl);
        setGscCustomSites((prev) =>
          prev.filter((site) => site.siteUrl !== params.siteUrl),
        );
        setGscSites((prev) =>
          addCustomGscSiteToList(
            prev.filter((site) => site.siteUrl !== params.siteUrl),
            analytics.siteUrl,
          ),
        );
      }

      setGscLiveAnalytics(analytics);
    } catch (err) {
      if (reqId !== analyticsRequestSeqRef.current) return;
      setGscLiveAnalytics(null);
      const isGscErr = err instanceof GscApiError;
      const errCode = isGscErr ? err.code : '';
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données Search Console pour cette propriété.';

      // Remove unverified manually-entered domain so it does not pollute the dropdown
      if (params.isCustomEntry && errCode === 'SITE_NOT_VERIFIED') {
        const remainingSites = gscSitesRef.current.filter(
          (site) => site.siteUrl !== params.siteUrl,
        );
        setGscCustomSites((prev) =>
          prev.filter((site) => site.siteUrl !== params.siteUrl),
        );
        setGscSites(remainingSites);
        setGscNewlyAddedSiteUrls((prev) =>
          prev.filter((url) => url !== params.siteUrl),
        );
        setSelectedGscSiteUrl(remainingSites[0]?.siteUrl ?? '');
      }

      const needsReconnect =
        errCode === 'SITE_NOT_VERIFIED'
          ? false
          : (isGscErr && err.needsReconnect) ||
            /401|expiré|scope/i.test(message);
      setGscNeedsReconnect(needsReconnect);
      setGscError(message);
    } finally {
      if (reqId === analyticsRequestSeqRef.current) {
        setIsLoadingGscAnalytics(false);
      }
    }
  };

  const loadVerifiedSitesWithAuth = async (params: {
    accessToken: string | null;
    preferredDomain: string;
    isManualRefresh?: boolean;
  }) => {
    setIsLoadingGscSites(true);
    setGscError(null);
    setGscNeedsReconnect(false);
    if (params.isManualRefresh) {
      setGscRefreshFeedback(null);
    }

    try {
      const fetchedSites = await fetchGscSitesFromServer({
        accessToken: params.accessToken,
        forceRefresh: Boolean(params.isManualRefresh),
      });

      const reconciled = reconcileRefreshedGscSites({
        previousSites: gscSitesRef.current,
        fetchedSites,
        customSites: gscCustomSitesRef.current,
        currentSelectedSiteUrl: selectedGscSiteUrlRef.current,
        preferredDomain: params.preferredDomain,
        preserveCurrentSelection: Boolean(params.isManualRefresh),
      });

      setGscSites(reconciled.sites);
      setIsLoadingGscSites(false);

      if (params.isManualRefresh) {
        setGscNewlyAddedSiteUrls(reconciled.addedSiteUrls);
        setGscRefreshFeedback({
          totalCount: reconciled.sites.length,
          addedSiteUrls: reconciled.addedSiteUrls,
        });
      } else {
        setGscNewlyAddedSiteUrls([]);
        setGscRefreshFeedback(null);
      }

      if (reconciled.nextSelectedSiteUrl) {
        await loadAnalyticsForSite({
          siteUrl: reconciled.nextSelectedSiteUrl,
          accessToken: params.accessToken,
        });
      } else {
        setSelectedGscSiteUrl('');
        setGscLiveAnalytics(null);
      }
    } catch (err) {
      setIsLoadingGscSites(false);
      if (!params.isManualRefresh) {
        setGscSites([]);
        setSelectedGscSiteUrl('');
        setGscLiveAnalytics(null);
      }
      const isGscErr = err instanceof GscApiError;
      const message =
        err instanceof Error
          ? err.message
          : 'Impossible de récupérer la liste de vos domaines Search Console.';
      const needsReconnect =
        (isGscErr && err.needsReconnect) ||
        /401|403|expiré|scope/i.test(message);
      setGscNeedsReconnect(needsReconnect);
      setGscError(message);
    }
  };

  const handleConnectGsc = async (options?: { selectAccount?: boolean }) => {
    if (gscAuthAbortRef.current) {
      gscAuthAbortRef.current.abort();
    }
    if (gscPopupPollRef.current !== null) {
      window.clearInterval(gscPopupPollRef.current);
      gscPopupPollRef.current = null;
    }

    const controller = new AbortController();
    gscAuthAbortRef.current = controller;

    setIsConnectingGsc(true);
    setGscError(null);
    setGscNeedsReconnect(false);
    navigateToRoute('home', { scrollToTop: false });
    setActiveTab('gsc');

    // Refresh server status if not yet loaded
    let effectiveStatus = serverApiStatus;
    let preOpenedPopup: Window | null = null;

    if (effectiveStatus.gscOAuthCodeFlowConfigured) {
      preOpenedPopup = window.open(
        '',
        'marocseo_gsc_oauth',
        'width=560,height=680,menubar=no,toolbar=no,location=yes,status=no',
      );
    }

    if (!effectiveStatus.gscServerClientId && !effectiveStatus.gscOAuthCodeFlowConfigured) {
      effectiveStatus = await fetchServerApiConfigStatus();
      if (controller.signal.aborted) return;
      setServerApiStatus(effectiveStatus);
    }

    // Mode 1 (Preferred): Full OAuth 2.0 Authorization Code flow (offline + consent + refresh_token in HttpOnly cookie)
    if (effectiveStatus.gscOAuthCodeFlowConfigured) {
      try {
        const { url } = await fetchGscOAuthUrl({
          selectAccount: Boolean(options?.selectAccount),
        });
        if (controller.signal.aborted) {
          if (preOpenedPopup && !preOpenedPopup.closed) preOpenedPopup.close();
          return;
        }

        const popup =
          preOpenedPopup && !preOpenedPopup.closed
            ? (() => {
                preOpenedPopup.location.replace(url);
                return preOpenedPopup;
              })()
            : window.open(
                url,
                'marocseo_gsc_oauth',
                'width=560,height=680,menubar=no,toolbar=no,location=yes,status=no',
              );

        if (!popup || popup.closed) {
          // If popups are blocked (e.g., strict mobile browser), navigate top window only when not embedded in iframe
          if (window.self === window.top) {
            window.location.assign(url);
            return;
          }
          setIsConnectingGsc(false);
          setGscError(
            'Le navigateur a bloqué la fenêtre de connexion Google. Autorisez les fenêtres pop-up pour ce site puis cliquez à nouveau sur « Reconnecter Google ».',
          );
          setGscNeedsReconnect(true);
          return;
        }

        // Poll for manual popup closure without completing OAuth
        gscPopupPollRef.current = window.setInterval(() => {
          if (popup.closed) {
            if (gscPopupPollRef.current !== null) {
              window.clearInterval(gscPopupPollRef.current);
              gscPopupPollRef.current = null;
            }
            // Check session once after close in case postMessage was blocked
            fetchGscServerSession()
              .then((sess) => {
                if (sess.connected) {
                  setIsConnectingGsc(false);
                  setGscServerSessionActive(true);
                  showTemporaryStatus(t.results.gscConnectedNotice);
                  void loadVerifiedSitesWithAuth({
                    accessToken: null,
                    preferredDomain: reportDomainRef.current,
                  });
                } else {
                  setIsConnectingGsc(false);
                }
              })
              .catch(() => setIsConnectingGsc(false));
          }
        }, 600);
        return;
      } catch (err) {
        if (preOpenedPopup && !preOpenedPopup.closed) {
          preOpenedPopup.close();
        }
        if (controller.signal.aborted) return;
        setIsConnectingGsc(false);
        setGscError(
          err instanceof Error
            ? err.message
            : "Impossible d'ouvrir la connexion OAuth Google Search Console.",
        );
        setGscNeedsReconnect(true);
        return;
      }
    }

    // Mode 2 (Fallback when only GOOGLE_CLIENT_ID / GOOGLE_OAUTH_CLIENT_ID is set): GIS client-side token with forced consent
    const authInit = initiateGoogleSearchConsoleAuth(effectiveStatus);
    if (!authInit.ok) {
      setIsConnectingGsc(false);
      setGscError(authInit.error);
      setGscNeedsReconnect(true);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
      return;
    }

    try {
      await loadGoogleIdentityScript();
      if (controller.signal.aborted) return;
      const { accessToken } = await requestGscAccessToken(authInit.clientId, {
        prompt: options?.selectAccount ? 'select_account consent' : 'consent',
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      gscAuthAbortRef.current = null;
      setGscAccessToken(accessToken);
      setIsConnectingGsc(false);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
      showTemporaryStatus(t.results.gscConnectedNotice);
      await loadVerifiedSitesWithAuth({
        accessToken,
        preferredDomain: report.domain,
      });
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
        setGscNeedsReconnect(true);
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
    if (gscPopupPollRef.current !== null) {
      window.clearInterval(gscPopupPollRef.current);
      gscPopupPollRef.current = null;
    }
    if (gscAccessToken) {
      revokeGscAccessToken(gscAccessToken);
    }
    void disconnectGscServerSession();
    setGscAccessToken(null);
    setGscServerSessionActive(false);
    setIsConnectingGsc(false);
    setGscSites([]);
    setGscCustomSites([]);
    setGscNewlyAddedSiteUrls([]);
    setGscRefreshFeedback(null);
    setSelectedGscSiteUrl('');
    setGscLiveAnalytics(null);
    setIsLoadingGscSites(false);
    setIsLoadingGscAnalytics(false);
    setGscError(null);
    setGscNeedsReconnect(false);
    showTemporaryStatus(t.results.gscDisconnectedNotice);
  };

  const handleSelectGscSite = (siteUrl: string) => {
    if ((!gscAccessToken && !gscServerSessionActive) || !siteUrl) return;
    setGscNewlyAddedSiteUrls((prev) => prev.filter((url) => url !== siteUrl));
    void loadAnalyticsForSite({
      siteUrl,
      accessToken: gscAccessToken,
    });
  };

  const handleAddCustomGscSite = (siteUrl: string) => {
    if ((!gscAccessToken && !gscServerSessionActive) || !siteUrl) return;

    // If the user already has a verified property for this domain (e.g. sc-domain: or https://www.),
    // select that exact verified property to avoid a 403 format mismatch from Google.
    const existingMatch = findMatchingVerifiedSite(gscSitesRef.current, siteUrl);
    if (existingMatch) {
      setGscNewlyAddedSiteUrls((prev) =>
        prev.filter((url) => url !== existingMatch.siteUrl),
      );
      void loadAnalyticsForSite({
        siteUrl: existingMatch.siteUrl,
        accessToken: gscAccessToken,
      });
      return;
    }

    setGscCustomSites((prev) => addCustomGscSiteToList(prev, siteUrl));
    setGscSites((prev) => addCustomGscSiteToList(prev, siteUrl));
    setGscNewlyAddedSiteUrls((prev) =>
      prev.includes(siteUrl) ? prev : [...prev, siteUrl],
    );
    void loadAnalyticsForSite({
      siteUrl,
      accessToken: gscAccessToken,
      isCustomEntry: true,
    });
  };

  const handleChangeGscLivePeriod = (nextPeriod: GscPeriod) => {
    setGscLivePeriod(nextPeriod);
    if ((gscAccessToken || gscServerSessionActive) && selectedGscSiteUrl) {
      void loadAnalyticsForSite({
        siteUrl: selectedGscSiteUrl,
        accessToken: gscAccessToken,
        period: nextPeriod,
      });
    }
  };

  const handleOpenPaywall = (reason: 'pro_required' | 'upgrade_click') => {
    setPaywallModal({ open: true, reason });
  };

  const handleProActivated = (licenseKey: string) => {
    setProState((prev) => saveActivatedProLicense(licenseKey, prev));
    setPaywallModal((prev) => ({ ...prev, open: false }));
    showTemporaryStatus(t.results.proUnlockedNotice);
  };

  const runAuditForUrl = async (rawUrl: string) => {
    if (!canRunAudit(proState)) {
      handleOpenPaywall('pro_required');
      return;
    }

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
    if (!canRunAudit(proState)) {
      handleOpenPaywall('pro_required');
      return;
    }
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
    if (!canRunAudit(proState)) {
      handleOpenPaywall('pro_required');
      return;
    }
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
    if (!canRunAudit(proState)) {
      handleOpenPaywall('pro_required');
      return;
    }
    void runAuditForUrl(inputUrl);
  };

  const handleSelectPreset = (presetUrl: string) => {
    setInputUrl(presetUrl);
    setUrlError(null);
    if (!proState.isPro) {
      const demoReport = generateAuditReport(presetUrl);
      setReport(demoReport);
      setSeoScoreHistory(getDomainSeoHistory(demoReport.domain));
      setAuditSourceNotice(null);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
      return;
    }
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

  const handleChangeDomain = () => {
    setInputUrl('');
    setUrlError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
  };

  const handleRefreshCurrentAudit = () => {
    if (!canRunAudit(proState)) {
      handleOpenPaywall('pro_required');
      return;
    }
    void runAuditForUrl(report.url);
  };

  const handleDownloadPdf = () => {
    const fileName = downloadAuditPdfReport(report, null, gscLiveAnalytics);
    setPdfNotice(t.results.pdfDownloaded(fileName));
    if (pdfTimerRef.current !== null) {
      window.clearTimeout(pdfTimerRef.current);
    }
    pdfTimerRef.current = window.setTimeout(() => {
      setPdfNotice(null);
    }, 5000);
  };

  const isGscConnected = gscServerSessionActive || gscAccessToken !== null;

  const tabs: Array<{
    id: AuditTabId;
    label: string;
    metricSummary: string;
    isNumericMetric: boolean;
    Icon: typeof ShieldCheck;
  }> = [
    {
      id: 'seo',
      label: t.results.tabSeo,
      metricSummary:
        report.seoCrawlStatus === 'blocked'
          ? t.results.badgeBlocked
          : `${report.seoScore}/100`,
      isNumericMetric: report.seoCrawlStatus !== 'blocked',
      Icon: ShieldCheck,
    },
    {
      id: 'pagespeed',
      label: t.results.tabSpeed,
      metricSummary: `${report.pageSpeed.mobile.performanceScore}/100`,
      isNumericMetric: true,
      Icon: Gauge,
    },
    {
      id: 'gsc',
      label: t.results.tabGsc,
      metricSummary: isGscConnected
        ? t.results.badgeConnected
        : t.results.badgePreview,
      isNumericMetric: false,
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
        onNavigateTab={handleNavigateTab}
        onFocusSearch={handleFocusSearch}
        onConnectGsc={() => void handleConnectGsc()}
        onDisconnectGsc={handleDisconnectGsc}
        onOpenPaywall={() => handleOpenPaywall('upgrade_click')}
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
              {t.results.closeNotice}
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
          isPro={proState.isPro}
          currentDomain={report.domain}
          inputRef={searchInputRef}
          onInputChange={(val) => {
            setInputUrl(val);
            if (urlError) setUrlError(null);
          }}
          onSubmitAudit={handleFormSubmit}
          onSelectPreset={handleSelectPreset}
          onOpenPaywall={() => handleOpenPaywall('pro_required')}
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
                <span dir="ltr" className="inline-block font-mono font-medium text-slate-800">
                  {report.url}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>{report.marketSummary}</span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="tabular-nums">
                  {t.results.auditedOn}{' '}
                  <span dir="ltr" className="inline-block">
                    {report.auditedAtLabel}
                  </span>
                </span>
              </div>
              {auditSourceNotice && (
                <p className="mt-1.5 text-xs text-slate-500">{auditSourceNotice}</p>
              )}
            </div>

            <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="change-domain-btn"
                  onClick={handleChangeDomain}
                  disabled={isAuditing}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <Globe className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>{t.results.changeDomain}</span>
                </button>

                <button
                  type="button"
                  data-testid="refresh-audit-btn"
                  onClick={handleRefreshCurrentAudit}
                  disabled={!proState.isPro || isAuditing}
                  title={!proState.isPro ? t.hero.proLockedHint : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-2xs transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    !proState.isPro
                      ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 shadow-none'
                      : 'cursor-pointer border-emerald-200 bg-emerald-50/80 text-emerald-900 hover:bg-emerald-100/80 disabled:cursor-wait disabled:opacity-60'
                  }`}
                >
                  <RefreshCw
                    className={`h-4 w-4 shrink-0 ${isAuditing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isAuditing ? t.results.refreshingAudit : t.results.refreshAudit}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isAuditing}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-all duration-150 hover:bg-slate-800 active:scale-[0.99] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                >
                  <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.results.downloadPdf}</span>
                </button>
              </div>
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
              aria-label={t.results.tabsAria}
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
                      dir={tab.isNumericMetric ? 'ltr' : undefined}
                      className={`text-xs tabular-nums transition-colors ${
                        tab.isNumericMetric ? 'font-mono' : ''
                      } ${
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
                      newlyAddedSiteUrls={gscNewlyAddedSiteUrls}
                      refreshFeedback={gscRefreshFeedback}
                      livePeriod={gscLivePeriod}
                      liveAnalytics={gscLiveAnalytics}
                      isLoadingAnalytics={isLoadingGscAnalytics}
                      gscError={gscError}
                      gscNeedsReconnect={gscNeedsReconnect}
                      onConnectGsc={() => void handleConnectGsc()}
                      onReconnectGsc={() =>
                        void handleConnectGsc({ selectAccount: true })
                      }
                      onDisconnectGsc={handleDisconnectGsc}
                      onSelectSite={handleSelectGscSite}
                      onAddCustomSite={handleAddCustomGscSite}
                      onDismissRefreshFeedback={() => setGscRefreshFeedback(null)}
                      onChangeLivePeriod={handleChangeGscLivePeriod}
                      onRetrySites={() => {
                        if (gscServerSessionActive || gscAccessToken) {
                          void loadVerifiedSitesWithAuth({
                            accessToken: gscAccessToken,
                            preferredDomain: report.domain,
                            isManualRefresh: true,
                          });
                        }
                      }}
                      onRetryAnalytics={() => {
                        if (
                          (gscServerSessionActive || gscAccessToken) &&
                          selectedGscSiteUrl
                        ) {
                          void loadAnalyticsForSite({
                            siteUrl: selectedGscSiteUrl,
                            accessToken: gscAccessToken,
                          });
                        }
                      }}
                    />
                  )}
                </div>
              )}
            </div>
            {/* Proposed Fixes & Action Plan display layer (after audit results) */}
            {!isAuditing && (
              <ProposedFixesSection
                report={report}
                gscLiveAnalytics={gscLiveAnalytics}
              />
            )}
          </div>
        </section>
          </>
        )}
      </main>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center sm:justify-start sm:text-start">
            <span dir="ltr" className="inline-block font-semibold text-slate-800">
              {t.footer.brand}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>{t.footer.madeFor}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span dir="ltr" className="inline-block text-slate-500">
              {t.footer.copyright}
            </span>
          </p>
          <nav
            aria-label={t.footer.legalAria}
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
              {t.footer.privacy}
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
              {t.footer.terms}
            </a>
          </nav>
        </div>
      </footer>

      <PaywallModal
        isOpen={paywallModal.open}
        reason={paywallModal.reason}
        onClose={() => setPaywallModal((prev) => ({ ...prev, open: false }))}
        onActivated={handleProActivated}
      />
    </div>
  );
}
