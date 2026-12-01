import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Eye,
  Globe,
  Link2,
  Loader2,
  LogOut,
  MousePointerClick,
  Percent,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { type FormEvent, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type {
  AuditReport,
  GscLiveAnalytics,
  GscPeriod,
  GscVerifiedSite,
} from '../types/audit';
import { getSearchConsoleSnapshot } from '../utils/auditEngine';
import {
  type GscPropertyInputType,
  normalizeGscPropertyInput,
} from '../utils/gscDomainManager';

interface SearchConsoleTabProps {
  report: AuditReport;
  isGscConnected: boolean;
  isConnectingGsc: boolean;
  gscSites: GscVerifiedSite[];
  isLoadingSites: boolean;
  selectedSiteUrl: string;
  newlyAddedSiteUrls: string[];
  refreshFeedback: {
    totalCount: number;
    addedSiteUrls: string[];
  } | null;
  livePeriod: GscPeriod;
  liveAnalytics: GscLiveAnalytics | null;
  isLoadingAnalytics: boolean;
  gscError: string | null;
  gscNeedsReconnect: boolean;
  onConnectGsc: () => void;
  onReconnectGsc: () => void;
  onDisconnectGsc: () => void;
  onSelectSite: (siteUrl: string) => void;
  onAddCustomSite: (siteUrl: string) => void;
  onDismissRefreshFeedback: () => void;
  onChangeLivePeriod: (period: GscPeriod) => void;
  onRetrySites: () => void;
  onRetryAnalytics: () => void;
}

type SortKey = 'clicks' | 'impressions' | 'ctr' | 'position';
type LiveTableView = 'queries' | 'pages' | 'query_pages';

export function SearchConsoleTab({
  report,
  isGscConnected,
  isConnectingGsc,
  gscSites,
  isLoadingSites,
  selectedSiteUrl,
  newlyAddedSiteUrls,
  refreshFeedback,
  livePeriod,
  liveAnalytics,
  isLoadingAnalytics,
  gscError,
  gscNeedsReconnect,
  onConnectGsc,
  onReconnectGsc,
  onDisconnectGsc,
  onSelectSite,
  onAddCustomSite,
  onDismissRefreshFeedback,
  onChangeLivePeriod,
  onRetrySites,
  onRetryAnalytics,
}: SearchConsoleTabProps) {
  const { lang, t } = useLanguage();
  const [period, setPeriod] = useState<GscPeriod>('28d');
  const [tableView, setTableView] = useState<'queries' | 'pages'>('queries');
  const [liveTableView, setLiveTableView] = useState<LiveTableView>('queries');
  const [sortBy, setSortBy] = useState<SortKey>('clicks');
  const [sortAsc, setSortAsc] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isDomainSwitcherOpen, setIsDomainSwitcherOpen] = useState(false);
  const [domainSearchQuery, setDomainSearchQuery] = useState('');
  const [manualDomainInput, setManualDomainInput] = useState('');
  const [manualPropertyType, setManualPropertyType] =
    useState<GscPropertyInputType>('url_prefix');
  const [manualDomainError, setManualDomainError] = useState<string | null>(null);

  const siteSelectRef = useRef<HTMLSelectElement | null>(null);
  const manualDomainInputRef = useRef<HTMLInputElement | null>(null);

  const numberLocale = lang === 'ar' ? 'en-US' : 'fr-FR';
  const formatDecimal = (val: number, digits: number) =>
    lang === 'ar'
      ? val.toFixed(digits)
      : val.toFixed(digits).replace('.', ',');

  const snapshot = useMemo(
    () => getSearchConsoleSnapshot(report.searchConsole, period),
    [report.searchConsole, period],
  );

  const sortedLiveQueries = useMemo(() => {
    if (!liveAnalytics) return [];
    const list = [...liveAnalytics.topQueries];
    list.sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [liveAnalytics, sortBy, sortAsc]);

  const sortedLivePages = useMemo(() => {
    if (!liveAnalytics?.topPages) return [];
    const list = [...liveAnalytics.topPages];
    list.sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [liveAnalytics, sortBy, sortAsc]);

  const sortedLiveQueryPages = useMemo(() => {
    if (!liveAnalytics?.queryPageRows) return [];
    const list = [...liveAnalytics.queryPageRows];
    list.sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [liveAnalytics, sortBy, sortAsc]);

  const sortedDemoQueries = useMemo(() => {
    const list = [...snapshot.queries];
    list.sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [snapshot.queries, sortBy, sortAsc]);

  const sortedDemoPages = useMemo(() => {
    const list = [...snapshot.pages];
    list.sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [snapshot.pages, sortBy, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(key);
      setSortAsc(key === 'position');
    }
  };

  const newlyAddedSet = useMemo(
    () => new Set(newlyAddedSiteUrls),
    [newlyAddedSiteUrls],
  );

  const filteredGscSites = useMemo(() => {
    const q = domainSearchQuery.trim().toLowerCase();
    if (!q) return gscSites;
    return gscSites.filter(
      (site) =>
        site.siteUrl.toLowerCase().includes(q) ||
        site.displayLabel.toLowerCase().includes(q),
    );
  }, [gscSites, domainSearchQuery]);

  const handleToggleDomainSwitcher = () => {
    setIsDomainSwitcherOpen((prev) => {
      const next = !prev;
      if (next) {
        setManualDomainError(null);
      }
      return next;
    });
  };

  const handlePickDomainFromSwitcher = (siteUrl: string) => {
    onSelectSite(siteUrl);
    setIsDomainSwitcherOpen(false);
    setDomainSearchQuery('');
  };

  const handleManualDomainSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = normalizeGscPropertyInput(manualDomainInput, manualPropertyType);
    if (!res.valid) {
      setManualDomainError(
        res.errorCode === 'empty'
          ? t.gscTab.manualDomainEmptyError
          : t.gscTab.manualDomainInvalidError,
      );
      return;
    }
    setManualDomainError(null);
    setManualDomainInput('');
    onAddCustomSite(res.siteUrl);
    setIsDomainSwitcherOpen(false);
  };

  const localizedPeriodLabel = t.gscTab.periods[period];

  const numericColumns: Array<{ key: SortKey; label: string }> = [
    { key: 'clicks', label: t.gscTab.colClicks },
    { key: 'impressions', label: t.gscTab.colImpressions },
    { key: 'ctr', label: t.gscTab.colCtr },
    { key: 'position', label: t.gscTab.colPosition },
  ];

  const periodOptions: Array<{ id: GscPeriod; label: string }> = [
    { id: '7d', label: t.gscTab.periods['7d'] },
    { id: '28d', label: t.gscTab.periods['28d'] },
    { id: '90d', label: t.gscTab.periods['90d'] },
  ];

  // Clear State 1: "Connexion..." while OAuth handshake is running
  if (isConnectingGsc && !isGscConnected) {
    return (
      <div
        role="status"
        data-testid="gsc-connecting-state"
        className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center"
      >
        <Loader2 className="h-7 w-7 animate-spin text-emerald-600" aria-hidden="true" />
        <p className="font-display text-base font-bold text-slate-950">
          {t.gscTab.connectingState}
        </p>
        <p className="max-w-md text-sm text-slate-600">{t.gscTab.connectingDetail}</p>
      </div>
    );
  }

  // Connected real Google Search Console view (NEVER shows fake data)
  if (isGscConnected) {
    const activeSite = gscSites.find((s) => s.siteUrl === selectedSiteUrl);
    const liveIssues = liveAnalytics?.issues ?? [];

    const liveKpiCards = liveAnalytics
      ? [
          {
            id: 'clicks',
            label: t.gscTab.kpiClicks,
            value: liveAnalytics.totalClicks.toLocaleString(numberLocale),
            subtitle: t.gscTab.kpiClicksSub,
            Icon: MousePointerClick,
            iconWrap: 'bg-emerald-50 text-emerald-600 ring-emerald-200/70',
          },
          {
            id: 'impressions',
            label: t.gscTab.kpiImpressions,
            value: liveAnalytics.totalImpressions.toLocaleString(numberLocale),
            subtitle: t.gscTab.kpiImpressionsSub,
            Icon: Eye,
            iconWrap: 'bg-slate-100 text-slate-700 ring-slate-200/80',
          },
          {
            id: 'ctr',
            label: t.gscTab.kpiCtr,
            value: `${formatDecimal(liveAnalytics.averageCtr, 2)} %`,
            subtitle: t.gscTab.kpiCtrSub,
            Icon: Percent,
            iconWrap: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
          },
          {
            id: 'position',
            label: t.gscTab.kpiPosition,
            value: formatDecimal(liveAnalytics.averagePosition, 1),
            subtitle: t.gscTab.kpiPositionSub,
            Icon: Trophy,
            iconWrap: 'bg-amber-50 text-amber-600 ring-amber-200/80',
          },
        ]
      : [];

    const hasNoLiveData =
      liveAnalytics !== null &&
      liveAnalytics.totalClicks === 0 &&
      liveAnalytics.totalImpressions === 0 &&
      sortedLiveQueries.length === 0 &&
      sortedLivePages.length === 0;

    return (
      <div className="divide-y divide-slate-200/80">
        {/* Connected Property Selector & Action Bar */}
        <div className="flex flex-col gap-3.5 bg-emerald-50/50 px-6 py-4 xl:flex-row xl:items-center xl:justify-between lg:px-8">
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-emerald-950">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span>{t.gscTab.connectedTitle}</span>
            </div>

            <div className="flex min-w-0 flex-1 items-center gap-2 sm:min-w-[260px] xl:max-w-xl">
              <label htmlFor="gsc-site-select" className="sr-only">
                {t.gscTab.selectSiteAria}
              </label>
              <Globe
                className="h-4 w-4 shrink-0 text-slate-500"
                aria-hidden="true"
              />
              {isLoadingSites ? (
                <span
                  data-testid="gsc-loading-domains-inline"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800"
                >
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>{t.gscTab.loadingSites}</span>
                </span>
              ) : (
                <select
                  ref={siteSelectRef}
                  id="gsc-site-select"
                  data-testid="gsc-site-select"
                  value={selectedSiteUrl}
                  onChange={(e) => onSelectSite(e.target.value)}
                  disabled={gscSites.length === 0 || isLoadingAnalytics}
                  dir="ltr"
                  className={`min-h-10 w-full min-w-0 cursor-pointer rounded-lg border bg-white px-3 py-1.5 font-mono text-xs text-slate-900 shadow-2xs transition-all hover:border-slate-300 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:cursor-not-allowed disabled:bg-slate-100 sm:text-sm ${
                    isDomainSwitcherOpen
                      ? 'border-emerald-600 ring-2 ring-emerald-500/25'
                      : 'border-slate-200/90'
                  }`}
                >
                  {gscSites.length === 0 ? (
                    <option value="">{t.gscTab.noVerifiedSitesOption}</option>
                  ) : (
                    gscSites.map((site) => (
                      <option key={site.siteUrl} value={site.siteUrl}>
                        {site.siteUrl} ·{' '}
                        {t.gscTab.permissions[site.permissionLevel] ??
                          site.permissionLevel}
                        {newlyAddedSet.has(site.siteUrl)
                          ? ` (${t.gscTab.newDomainBadge})`
                          : ''}
                      </option>
                    ))
                  )}
                </select>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleDomainSwitcher}
              aria-expanded={isDomainSwitcherOpen}
              aria-controls="gsc-domain-switcher-panel"
              data-testid="gsc-change-domain-btn"
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-2xs transition-colors whitespace-nowrap ${
                isDomainSwitcherOpen
                  ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'border-slate-200/90 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Globe
                className={`h-3.5 w-3.5 ${
                  isDomainSwitcherOpen ? 'text-white' : 'text-emerald-600'
                }`}
                aria-hidden="true"
              />
              <span>
                {isDomainSwitcherOpen
                  ? t.gscTab.closeDomainSwitcher
                  : t.gscTab.changeDomain}
              </span>
            </button>
            <button
              type="button"
              onClick={onRetrySites}
              disabled={isLoadingSites}
              data-testid="gsc-refresh-domains-btn"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-emerald-600 ${isLoadingSites ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isLoadingSites
                  ? t.gscTab.refreshingDomains
                  : t.gscTab.refreshDomains}
              </span>
            </button>
            <button
              type="button"
              onClick={onDisconnectGsc}
              data-testid="gsc-disconnect-btn"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>{t.gscTab.disconnect}</span>
            </button>
          </div>
        </div>

        {/* Refresh Feedback Banner (Highlights newly discovered domains in the list) */}
        {refreshFeedback && !isLoadingSites && (
          <div
            role="status"
            aria-live="polite"
            data-testid="gsc-refresh-feedback"
            className="flex flex-col gap-2.5 bg-emerald-50/75 px-6 py-3 text-xs text-emerald-950 sm:flex-row sm:items-center sm:justify-between lg:px-8"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles
                className="h-4 w-4 shrink-0 text-emerald-600"
                aria-hidden="true"
              />
              <span className="font-semibold">
                {refreshFeedback.addedSiteUrls.length > 0
                  ? t.gscTab.refreshSuccessNew(
                      refreshFeedback.addedSiteUrls.length,
                      refreshFeedback.totalCount,
                    )
                  : t.gscTab.refreshSuccessSame(refreshFeedback.totalCount)}
              </span>

              {refreshFeedback.addedSiteUrls.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {refreshFeedback.addedSiteUrls.map((newUrl) => (
                    <button
                      key={newUrl}
                      type="button"
                      data-testid="gsc-switch-new-domain-btn"
                      onClick={() => handlePickDomainFromSwitcher(newUrl)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-900 shadow-2xs transition-colors hover:bg-emerald-600 hover:text-white"
                    >
                      <span dir="ltr">{newUrl}</span>
                      <span>→ {t.gscTab.switchToNewDomain}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onDismissRefreshFeedback}
              aria-label={t.results.closeNotice}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-start rounded-md px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 sm:self-auto"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.results.closeNotice}</span>
            </button>
          </div>
        )}

        {/* Interactive Connected Domain Switcher & New Domain Refresh Panel */}
        {isDomainSwitcherOpen && (
          <div
            id="gsc-domain-switcher-panel"
            data-testid="gsc-domain-switcher-panel"
            className="bg-slate-50/90 px-6 py-5 lg:px-8"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-950">
                  {t.gscTab.domainSwitcherTitle}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {t.gscTab.domainSwitcherSubtitle}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onRetrySites}
                  disabled={isLoadingSites}
                  data-testid="gsc-switcher-refresh-btn"
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoadingSites ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isLoadingSites
                      ? t.gscTab.refreshingDomains
                      : t.gscTab.refreshDomains}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onReconnectGsc}
                  data-testid="gsc-switch-account-btn"
                  className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{t.gscTab.switchGoogleAccount}</span>
                </button>
              </div>
            </div>

            {/* Verified Domains List */}
            {gscSites.length > 0 && (
              <div className="mt-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs font-semibold text-slate-700">
                    {t.gscTab.domainsCount(gscSites.length)}
                  </p>
                  {gscSites.length > 3 && (
                    <div className="relative w-full sm:max-w-xs">
                      <Search
                        className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={domainSearchQuery}
                        onChange={(e) => setDomainSearchQuery(e.target.value)}
                        placeholder={t.gscTab.filterDomainsPlaceholder}
                        data-testid="gsc-domain-filter-input"
                        className="min-h-9 w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>
                  )}
                </div>

                {filteredGscSites.length === 0 ? (
                  <p className="mt-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
                    {t.gscTab.noFilteredDomains}
                  </p>
                ) : (
                  <div
                    className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-2"
                    data-testid="gsc-domain-switcher-list"
                  >
                    {filteredGscSites.map((site) => {
                      const isActive = site.siteUrl === selectedSiteUrl;
                      const isNew = newlyAddedSet.has(site.siteUrl);
                      return (
                        <button
                          key={site.siteUrl}
                          type="button"
                          onClick={() => handlePickDomainFromSwitcher(site.siteUrl)}
                          disabled={isLoadingAnalytics}
                          data-testid="gsc-domain-option-btn"
                          data-site-url={site.siteUrl}
                          className={`flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-start transition-all disabled:opacity-60 ${
                            isActive
                              ? 'border-emerald-500 bg-emerald-50/70 shadow-2xs'
                              : 'border-slate-200/90 bg-white hover:border-emerald-300 hover:bg-emerald-50/30'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p
                              dir="ltr"
                              className="truncate font-mono text-xs font-semibold text-slate-950 text-start"
                            >
                              {site.siteUrl}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {t.gscTab.permissions[site.permissionLevel] ??
                                site.permissionLevel}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {isNew && (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                {t.gscTab.newDomainBadge}
                              </span>
                            )}
                            {isActive ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>{t.gscTab.activeDomainBadge}</span>
                              </span>
                            ) : (
                              <span className="text-xs font-semibold text-emerald-700">
                                {t.gscTab.selectThisDomain}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Manual Verified Property Input */}
            <form
              onSubmit={handleManualDomainSubmit}
              className="mt-4 rounded-xl border border-slate-200/90 bg-white p-4"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <label
                  htmlFor="gsc-manual-domain-input"
                  className="text-xs font-semibold text-slate-900"
                >
                  {t.gscTab.manualDomainHeading}
                </label>
                <div
                  className="inline-flex self-start rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-semibold"
                  role="group"
                  aria-label={t.gscTab.manualDomainHeading}
                >
                  <button
                    type="button"
                    onClick={() => setManualPropertyType('url_prefix')}
                    aria-pressed={manualPropertyType === 'url_prefix'}
                    className={`cursor-pointer rounded-md px-2 py-1 transition-colors ${
                      manualPropertyType === 'url_prefix'
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t.gscTab.propertyTypeUrl}
                  </button>
                  <button
                    type="button"
                    onClick={() => setManualPropertyType('domain')}
                    aria-pressed={manualPropertyType === 'domain'}
                    className={`cursor-pointer rounded-md px-2 py-1 transition-colors ${
                      manualPropertyType === 'domain'
                        ? 'bg-white text-slate-950 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t.gscTab.propertyTypeDomain}
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <input
                  ref={manualDomainInputRef}
                  id="gsc-manual-domain-input"
                  data-testid="gsc-manual-domain-input"
                  type="text"
                  dir="ltr"
                  value={manualDomainInput}
                  onChange={(e) => {
                    setManualDomainInput(e.target.value);
                    if (manualDomainError) setManualDomainError(null);
                  }}
                  placeholder={t.gscTab.manualDomainPlaceholder}
                  className="min-h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                />
                <button
                  type="submit"
                  data-testid="gsc-manual-domain-submit"
                  disabled={isLoadingAnalytics}
                  className="inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.gscTab.connectCustomDomain}</span>
                </button>
              </div>
              {manualDomainError && (
                <p
                  role="alert"
                  data-testid="gsc-manual-domain-error"
                  className="mt-1.5 text-xs font-medium text-red-600"
                >
                  {manualDomainError}
                </p>
              )}
            </form>
          </div>
        )}

        {/* Live API Error Banner (Always displays real error + Reconnecter Google on 401/403) */}
        {gscError && (
          <div
            role="alert"
            data-testid="gsc-error-banner"
            className="flex flex-col gap-3 bg-red-50/85 px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8"
          >
            <div className="flex items-start gap-2.5 text-sm">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-red-950">{t.gscTab.errorHeading}</p>
                <p className="mt-0.5 text-xs text-red-900/90">{gscError}</p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={onReconnectGsc}
                data-testid="gsc-reconnect-btn"
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.gscTab.reconnectGoogle}</span>
              </button>
              <button
                type="button"
                onClick={gscSites.length === 0 ? onRetrySites : onRetryAnalytics}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.gscTab.retry}</span>
              </button>
            </div>
          </div>
        )}

        {/* Loading / Empty Properties / Live Analytics Body */}
        {isLoadingSites || isLoadingAnalytics ? (
          <div
            role="status"
            data-testid="gsc-loading-panel"
            className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center text-sm text-slate-600"
          >
            <Loader2 className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
            <p className="font-medium text-slate-900">
              {isLoadingSites
                ? t.gscTab.fetchingSites
                : t.gscTab.fetchingAnalytics(selectedSiteUrl)}
            </p>
          </div>
        ) : gscSites.length === 0 ? (
          <div
            data-testid="gsc-empty-sites"
            className="px-6 py-14 text-center lg:px-8"
          >
            <p className="font-display text-base font-bold text-slate-950">
              {t.gscTab.noSitesTitle}
            </p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
              {t.gscTab.noSitesSubtitle}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onRetrySites}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-2xs transition-colors hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.gscTab.refreshDomains}</span>
              </button>
              <button
                type="button"
                onClick={onReconnectGsc}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-emerald-600/20 transition-colors hover:bg-emerald-700"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.gscTab.reconnectGoogle}</span>
              </button>
            </div>
          </div>
        ) : liveAnalytics ? (
          <>
            {/* Live KPI Cards & Period Switcher */}
            <div className="bg-slate-50/45 p-6 lg:p-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-950">
                    {t.gscTab.liveHeading}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t.gscTab.propertyLabel}{' '}
                    <span dir="ltr" className="inline-block font-mono text-slate-700">
                      {activeSite?.siteUrl ?? liveAnalytics.siteUrl}
                    </span>{' '}
                    ·{' '}
                    <span className="tabular-nums">
                      {t.gscTab.periodRange(
                        liveAnalytics.startDate,
                        liveAnalytics.endDate,
                      )}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1"
                    role="group"
                    aria-label={t.gscTab.periodAria}
                  >
                    {periodOptions.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeLivePeriod(opt.id)}
                        aria-pressed={livePeriod === opt.id}
                        className={`min-h-8 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                          livePeriod === opt.id
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onRetryAnalytics}
                    disabled={isLoadingAnalytics}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isLoadingAnalytics ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>{t.gscTab.refresh}</span>
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {liveKpiCards.map((card) => {
                  const Icon = card.Icon;
                  return (
                    <div
                      key={card.id}
                      className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 hover:border-slate-300/90 hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                        <span
                          aria-hidden="true"
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${card.iconWrap}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                      </div>
                      <p
                        dir="ltr"
                        className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-950 text-start sm:text-[26px]"
                      >
                        {card.value}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500">{card.subtitle}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Tables: Top Queries / Top Pages / Queries & Pages */}
            <div className="p-6 lg:p-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div
                  className="inline-flex flex-wrap items-center gap-1 self-start rounded-xl border border-slate-200/80 bg-slate-100/90 p-1"
                  role="group"
                  aria-label={t.gscTab.tableViewAria}
                >
                  <button
                    type="button"
                    onClick={() => setLiveTableView('queries')}
                    aria-pressed={liveTableView === 'queries'}
                    className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                      liveTableView === 'queries'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t.gscTab.viewLiveQueries(sortedLiveQueries.length)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveTableView('pages')}
                    aria-pressed={liveTableView === 'pages'}
                    className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                      liveTableView === 'pages'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t.gscTab.viewLivePages(sortedLivePages.length)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveTableView('query_pages')}
                    aria-pressed={liveTableView === 'query_pages'}
                    className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                      liveTableView === 'query_pages'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-950'
                    }`}
                  >
                    {t.gscTab.viewLiveQueryPages(sortedLiveQueryPages.length)}
                  </button>
                </div>

                <p className="text-xs text-slate-500">{t.gscTab.sortHint}</p>
              </div>

              {/* Clear State 3: "Aucune donnée" when Google returns 0 rows */}
              {hasNoLiveData ||
              (liveTableView === 'queries' && sortedLiveQueries.length === 0) ||
              (liveTableView === 'pages' && sortedLivePages.length === 0) ||
              (liveTableView === 'query_pages' && sortedLiveQueryPages.length === 0) ? (
                <div
                  data-testid="gsc-no-data"
                  className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50 px-5 py-8 text-center"
                >
                  <p className="font-display text-sm font-bold text-slate-900">
                    {t.gscTab.noDataTitle}
                  </p>
                  <p className="mx-auto mt-1 max-w-lg text-xs text-slate-600">
                    {t.gscTab.emptyQueries}
                  </p>
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-start text-sm">
                    <thead>
                      <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                        {liveTableView === 'queries' && (
                          <th scope="col" className="py-3 pe-4 text-start">
                            {t.gscTab.colKeyword}
                          </th>
                        )}
                        {liveTableView === 'pages' && (
                          <th scope="col" className="py-3 pe-4 text-start">
                            {t.gscTab.colPage}
                          </th>
                        )}
                        {liveTableView === 'query_pages' && (
                          <>
                            <th scope="col" className="py-3 pe-4 text-start">
                              {t.gscTab.colKeyword}
                            </th>
                            <th scope="col" className="py-3 px-4 text-start">
                              {t.gscTab.colPage}
                            </th>
                          </>
                        )}
                        {numericColumns.map((col) => (
                          <th
                            key={col.key}
                            scope="col"
                            className="py-3 ps-4 text-end whitespace-nowrap"
                          >
                            <button
                              type="button"
                              onClick={() => handleSort(col.key)}
                              className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                            >
                              <span>{col.label}</span>
                              {sortBy === col.key &&
                                (sortAsc ? (
                                  <ArrowUp
                                    className="h-3.5 w-3.5 text-emerald-600"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ArrowDown
                                    className="h-3.5 w-3.5 text-emerald-600"
                                    aria-hidden="true"
                                  />
                                ))}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70">
                      {liveTableView === 'queries' &&
                        sortedLiveQueries.map((row) => (
                          <tr
                            key={row.query}
                            className="transition-colors hover:bg-slate-50/80"
                          >
                            <td className="py-3 pe-4 font-medium text-slate-950">
                              {row.query}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-950 whitespace-nowrap"
                            >
                              {row.clicks.toLocaleString(numberLocale)}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-600 whitespace-nowrap"
                            >
                              {row.impressions.toLocaleString(numberLocale)}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap"
                            >
                              {formatDecimal(row.ctr, 2)} %
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap"
                            >
                              {formatDecimal(row.position, 1)}
                            </td>
                          </tr>
                        ))}

                      {liveTableView === 'pages' &&
                        sortedLivePages.map((row) => (
                          <tr
                            key={row.page}
                            className="transition-colors hover:bg-slate-50/80"
                          >
                            <td
                              dir="ltr"
                              className="max-w-md truncate py-3 pe-4 text-start font-mono text-xs font-medium text-slate-950"
                              title={row.page}
                            >
                              {row.page}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-950 whitespace-nowrap"
                            >
                              {row.clicks.toLocaleString(numberLocale)}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-600 whitespace-nowrap"
                            >
                              {row.impressions.toLocaleString(numberLocale)}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap"
                            >
                              {formatDecimal(row.ctr, 2)} %
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap"
                            >
                              {formatDecimal(row.position, 1)}
                            </td>
                          </tr>
                        ))}

                      {liveTableView === 'query_pages' &&
                        sortedLiveQueryPages.map((row, index) => (
                          <tr
                            key={`${row.query}-${row.page}-${index}`}
                            className="transition-colors hover:bg-slate-50/80"
                          >
                            <td className="py-3 pe-4 font-medium text-slate-950">
                              {row.query}
                            </td>
                            <td
                              dir="ltr"
                              className="max-w-xs truncate py-3 px-4 text-start font-mono text-xs text-slate-600"
                              title={row.page}
                            >
                              {row.page}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-950 whitespace-nowrap"
                            >
                              {row.clicks.toLocaleString(numberLocale)}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-600 whitespace-nowrap"
                            >
                              {row.impressions.toLocaleString(numberLocale)}
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap"
                            >
                              {formatDecimal(row.ctr, 2)} %
                            </td>
                            <td
                              dir="ltr"
                              className="py-3 ps-4 text-end font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap"
                            >
                              {formatDecimal(row.position, 1)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Real GSC Diagnostics & Opportunities Section */}
            <div className="bg-slate-50/40 p-6 lg:p-8">
              <h4 className="font-display text-base font-bold text-slate-950">
                {t.gscTab.issuesHeading(liveIssues.length)}
              </h4>
              <p className="mt-0.5 text-xs text-slate-500">{t.gscTab.issuesSubtitle}</p>

              {liveIssues.length === 0 ? (
                <p className="mt-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-xs text-slate-600">
                  {t.gscTab.noIssuesText}
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {liveIssues.map((issue) => {
                    const label =
                      issue.type === 'zero_clicks'
                        ? t.gscTab.issueZeroClicks
                        : issue.type === 'low_ctr'
                          ? t.gscTab.issueLowCtr
                          : t.gscTab.issuePageTwo;
                    return (
                      <div
                        key={issue.id}
                        className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-4"
                      >
                        <AlertTriangle
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            issue.severity === 'critique'
                              ? 'text-red-600'
                              : 'text-amber-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-slate-950">
                            {issue.target}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">{label}</p>
                          <p
                            dir="ltr"
                            className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500 text-start"
                          >
                            {(issue.clicks ?? 0).toLocaleString(numberLocale)}{' '}
                            {t.gscTab.clicksWord} ·{' '}
                            {(issue.impressions ?? 0).toLocaleString(numberLocale)}{' '}
                            {t.gscTab.impressionsWord} · CTR{' '}
                            {formatDecimal(issue.ctr ?? 0, 2)} % · Pos.{' '}
                            {formatDecimal(issue.position ?? 0, 1)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    );
  }

  // Disconnected preview/demo view with direct OAuth connect CTA
  const chartW = 860;
  const chartH = 210;
  const padL = 10;
  const padR = 10;
  const padT = 18;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const series = snapshot.dailySeries;
  const maxClicks = Math.max(...series.map((d) => d.clicks), 1);
  const maxImpressions = Math.max(...series.map((d) => d.impressions), 1);

  const clickPoints = series.map((pt, idx) => {
    const x =
      padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (pt.clicks / maxClicks) * plotH;
    return { x, y, pt };
  });

  const impressionPoints = series.map((pt, idx) => {
    const x =
      padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (pt.impressions / maxImpressions) * plotH;
    return { x, y, pt };
  });

  const clicksPath = clickPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const clicksArea = `${clicksPath} L ${clickPoints[clickPoints.length - 1].x.toFixed(
    1,
  )} ${(padT + plotH).toFixed(1)} L ${clickPoints[0].x.toFixed(1)} ${(
    padT + plotH
  ).toFixed(1)} Z`;
  const impressionsPath = impressionPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const activePoint =
    hoveredIdx !== null && series[hoveredIdx]
      ? series[hoveredIdx]
      : series[series.length - 1];

  const previewKpiCards = [
    {
      id: 'clicks',
      label: t.gscTab.previewClicks,
      value: snapshot.totalClicks.toLocaleString(numberLocale),
      delta: `+${snapshot.clicksDeltaPct.toFixed(1)} % ${t.gscTab.vsPrevPeriod}`,
      positive: true,
      Icon: MousePointerClick,
      iconWrap: 'bg-emerald-50 text-emerald-600 ring-emerald-200/70',
    },
    {
      id: 'impressions',
      label: t.gscTab.previewImpressions,
      value: snapshot.totalImpressions.toLocaleString(numberLocale),
      delta: `+${snapshot.impressionsDeltaPct.toFixed(1)} % ${t.gscTab.vsPrevPeriod}`,
      positive: true,
      Icon: Eye,
      iconWrap: 'bg-slate-100 text-slate-700 ring-slate-200/80',
    },
    {
      id: 'ctr',
      label: t.gscTab.kpiCtr,
      value: `${formatDecimal(snapshot.averageCtr, 2)} %`,
      delta: `${snapshot.ctrDeltaPts >= 0 ? '+' : ''}${snapshot.ctrDeltaPts.toFixed(1)} ${t.gscTab.ptVsPrevPeriod}`,
      positive: snapshot.ctrDeltaPts >= 0,
      Icon: Percent,
      iconWrap: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
    },
    {
      id: 'position',
      label: t.gscTab.kpiPosition,
      value: formatDecimal(snapshot.averagePosition, 1),
      delta: `${snapshot.positionDelta <= 0 ? '' : '+'}${snapshot.positionDelta.toFixed(1)} ${t.gscTab.posVsPrevPeriod}`,
      positive: snapshot.positionDelta <= 0,
      Icon: Trophy,
      iconWrap: 'bg-amber-50 text-amber-600 ring-amber-200/80',
    },
  ];

  return (
    <div className="divide-y divide-slate-200/80">
      {/* Connection context bar */}
      <div className="flex flex-col gap-3 bg-slate-50/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div className="flex items-start gap-2.5 text-sm">
          <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <p className="text-slate-700">
            <span className="font-semibold text-slate-950">{t.gscTab.demoPrefix}</span>{' '}
            {t.gscTab.demoMiddle}
            <span dir="ltr" className="inline-block font-mono text-slate-900">
              {report.domain}
            </span>
            {t.gscTab.demoSuffix}
          </p>
        </div>

        <button
          type="button"
          onClick={onConnectGsc}
          aria-busy={isConnectingGsc}
          data-testid="gsc-connect-btn"
          className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-emerald-600/20 transition-colors hover:bg-emerald-700 whitespace-nowrap sm:self-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
        >
          {isConnectingGsc ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{t.gscTab.connectingButton}</span>
            </>
          ) : (
            <span>{t.gscTab.connectButton}</span>
          )}
        </button>
      </div>

      {gscError && (
        <div
          role="alert"
          data-testid="gsc-disconnected-error"
          className="flex flex-col gap-3 bg-red-50/85 px-6 py-3.5 text-xs text-red-900 sm:flex-row sm:items-center sm:justify-between lg:px-8"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{gscError}</span>
          </div>
          {gscNeedsReconnect && (
            <button
              type="button"
              onClick={onReconnectGsc}
              className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.gscTab.reconnectGoogle}</span>
            </button>
          )}
        </div>
      )}

      {/* Period Filter, Modern KPI Cards & Trend Chart */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-950">
              {t.gscTab.previewHeading}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {t.gscTab.previewSummary(
                report.searchConsole.indexedPages.toLocaleString(numberLocale),
                report.searchConsole.excludedPages.toLocaleString(numberLocale),
                localizedPeriodLabel,
              )}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 self-start rounded-xl border border-slate-200/80 bg-slate-100/90 p-1 sm:self-auto"
            role="group"
            aria-label={t.gscTab.periodAria}
          >
            {periodOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPeriod(opt.id);
                  setHoveredIdx(null);
                }}
                aria-pressed={period === opt.id}
                className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                  period === opt.id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Modern SaaS KPI Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {previewKpiCards.map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.id}
                className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 hover:border-slate-300/90 hover:shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                  <span
                    aria-hidden="true"
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${card.iconWrap}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                </div>
                <p
                  dir="ltr"
                  className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-950 text-start sm:text-[26px]"
                >
                  {card.value}
                </p>
                <p
                  className={`mt-1.5 text-xs font-semibold tabular-nums ${
                    card.positive ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {card.delta}
                </p>
              </div>
            );
          })}
        </div>

        {/* Trend Chart */}
        <div className="mt-7 rounded-xl border border-slate-200/70 bg-slate-50/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-900">
                <span className="h-0.5 w-4 rounded-full bg-emerald-600" aria-hidden="true" />
                {t.gscTab.legendClicks}
              </span>
              <span className="inline-flex items-center gap-2 font-medium text-slate-600">
                <span
                  className="h-0.5 w-4 border-t-2 border-dashed border-slate-400"
                  aria-hidden="true"
                />
                {t.gscTab.legendImpressions}
              </span>
            </div>
            <div className="font-mono tabular-nums text-slate-700">
              <span dir="ltr" className="inline-block">
                {activePoint.dateLabel}
              </span>{' '}
              · {activePoint.clicks.toLocaleString(numberLocale)} {t.gscTab.clicksWord} ·{' '}
              {activePoint.impressions.toLocaleString(numberLocale)}{' '}
              {t.gscTab.impressionsWord}
            </div>
          </div>

          <div dir="ltr" className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="h-52 w-full min-w-[540px]"
              role="img"
              aria-label={`${t.gscTab.previewHeading} (${localizedPeriodLabel})`}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {[0, 0.5, 1].map((step) => {
                const y = padT + plotH * step;
                return (
                  <line
                    key={step}
                    x1={padL}
                    x2={chartW - padR}
                    y1={y}
                    y2={y}
                    className="stroke-slate-200"
                    strokeWidth="1"
                  />
                );
              })}

              <path d={clicksArea} className="fill-emerald-600/10" />
              <path
                d={impressionsPath}
                fill="none"
                className="stroke-slate-400"
                strokeWidth="1.75"
                strokeDasharray="4 4"
              />
              <path
                d={clicksPath}
                fill="none"
                className="stroke-emerald-600"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />

              {clickPoints.map((p, idx) => {
                const isActive = hoveredIdx === idx;
                const showXAxisLabel =
                  idx === 0 ||
                  idx === clickPoints.length - 1 ||
                  idx === Math.floor(clickPoints.length / 2);

                return (
                  <g key={p.pt.dateLabel}>
                    {isActive && (
                      <line
                        x1={p.x}
                        x2={p.x}
                        y1={padT}
                        y2={padT + plotH}
                        className="stroke-emerald-600/40"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isActive ? 4.5 : 2.5}
                      className={isActive ? 'fill-emerald-700' : 'fill-emerald-600'}
                    />
                    <rect
                      x={p.x - plotW / (series.length * 2)}
                      y={padT}
                      width={plotW / series.length}
                      height={plotH}
                      fill="transparent"
                      onMouseEnter={() => setHoveredIdx(idx)}
                    />
                    {showXAxisLabel && (
                      <text
                        x={p.x}
                        y={chartH - 6}
                        textAnchor={
                          idx === 0
                            ? 'start'
                            : idx === clickPoints.length - 1
                              ? 'end'
                              : 'middle'
                        }
                        className="fill-slate-500 font-mono text-[11px]"
                      >
                        {p.pt.dateLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Queries / Pages Data Table (Demo preview) */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="inline-flex items-center gap-1 self-start rounded-xl border border-slate-200/80 bg-slate-100/90 p-1"
            role="group"
            aria-label={t.gscTab.tableViewAria}
          >
            <button
              type="button"
              onClick={() => setTableView('queries')}
              aria-pressed={tableView === 'queries'}
              className={`min-h-9 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                tableView === 'queries'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {t.gscTab.viewQueries(sortedDemoQueries.length)}
            </button>
            <button
              type="button"
              onClick={() => setTableView('pages')}
              aria-pressed={tableView === 'pages'}
              className={`min-h-9 cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                tableView === 'pages'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {t.gscTab.viewPages(sortedDemoPages.length)}
            </button>
          </div>

          <p className="text-xs text-slate-500">{t.gscTab.sortHint}</p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th scope="col" className="py-3 pe-4 text-start">
                  {tableView === 'queries'
                    ? t.gscTab.colQueryGoogle
                    : t.gscTab.colUrlPath}
                </th>
                {tableView === 'queries' && (
                  <th scope="col" className="py-3 px-4 text-start whitespace-nowrap">
                    {t.gscTab.colIntent}
                  </th>
                )}
                {numericColumns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className="py-3 ps-4 text-end whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      <span>{col.label}</span>
                      {sortBy === col.key &&
                        (sortAsc ? (
                          <ArrowUp
                            className="h-3.5 w-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowDown
                            className="h-3.5 w-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                        ))}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {tableView === 'queries'
                ? sortedDemoQueries.map((row) => (
                    <tr
                      key={row.query}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-3 pe-4 font-medium text-slate-950">
                        {row.query}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {t.gscTab.intents[row.intent] ?? row.intent}
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums text-slate-950 whitespace-nowrap"
                      >
                        {row.clicks.toLocaleString(numberLocale)}
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums text-slate-600 whitespace-nowrap"
                      >
                        {row.impressions.toLocaleString(numberLocale)}
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap"
                      >
                        {formatDecimal(row.ctr, 2)} %
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap"
                      >
                        {formatDecimal(row.position, 1)}
                      </td>
                    </tr>
                  ))
                : sortedDemoPages.map((row) => (
                    <tr
                      key={row.path}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td
                        dir="ltr"
                        className="py-3 pe-4 text-start font-mono text-xs font-medium text-slate-950"
                      >
                        {row.path}
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums text-slate-950 whitespace-nowrap"
                      >
                        {row.clicks.toLocaleString(numberLocale)}
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums text-slate-600 whitespace-nowrap"
                      >
                        {row.impressions.toLocaleString(numberLocale)}
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums text-slate-700 whitespace-nowrap"
                      >
                        {formatDecimal(row.ctr, 2)} %
                      </td>
                      <td
                        dir="ltr"
                        className="py-3 ps-4 text-end font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap"
                      >
                        {formatDecimal(row.position, 1)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
