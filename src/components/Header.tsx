import { CheckCircle2, Crown, Link2, Loader2, LogOut } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { AuditTabId } from '../types/audit';
import { FREE_AUDIT_LIMIT } from '../utils/proLicense';
import type { AppRoute } from '../utils/routing';

interface HeaderProps {
  currentRoute?: AppRoute;
  activeTab: AuditTabId;
  isGscConnected: boolean;
  isConnectingGsc: boolean;
  isPro: boolean;
  auditsRemaining: number;
  onNavigateTab: (tab: AuditTabId) => void;
  onFocusSearch: () => void;
  onConnectGsc: () => void;
  onDisconnectGsc: () => void;
  onOpenPaywall: () => void;
}

/**
 * Minimalist vector SVG logo combining a magnifying glass and an ascending chart.
 */
function BrandLogoMark() {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-700 text-white shadow-sm shadow-emerald-700/20 ring-1 ring-emerald-700/15 sm:h-9 sm:w-9"
    >
      <svg
        viewBox="0 0 28 28"
        fill="none"
        className="h-5 w-5 sm:h-[22px] sm:w-[22px]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="12.5"
          cy="12.5"
          r="8.25"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeOpacity="0.95"
        />
        <path
          d="M8.5 14.8L11.2 12.1L13.1 13.8L16.4 9.8"
          stroke="#FDE68A"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M14.2 9.8H16.5V12.1"
          stroke="#FDE68A"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M18.6 18.6L23.5 23.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function Header({
  currentRoute = 'home',
  activeTab,
  isGscConnected,
  isConnectingGsc,
  isPro,
  auditsRemaining,
  onNavigateTab,
  onFocusSearch,
  onConnectGsc,
  onDisconnectGsc,
  onOpenPaywall,
}: HeaderProps) {
  const { lang, setLanguage, t } = useLanguage();
  const isHome = currentRoute === 'home';
  const freeTrialLabel = t.nav.freeTrialRemaining(auditsRemaining, FREE_AUDIT_LIMIT);
  const freeTrialCompact = t.nav.freeTrialCompact(auditsRemaining, FREE_AUDIT_LIMIT);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1.5 px-2 sm:h-[72px] sm:gap-5 sm:px-6 lg:px-8">
        {/* Zone 1: Brand mark & single-line wordmark */}
        <a
          href="/"
          aria-label={t.brand.homeAria}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            e.preventDefault();
            onFocusSearch();
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg transition-opacity hover:opacity-90 sm:gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
        >
          <BrandLogoMark />
          <span
            dir="ltr"
            className="hidden font-display text-xs font-extrabold tracking-tight text-slate-950 whitespace-nowrap min-[440px]:inline sm:text-[17px]"
          >
            {t.brand.namePart1}
            <span className="text-emerald-600">{t.brand.namePart2}</span>
            <span className="hidden font-semibold text-slate-600 sm:inline">
              {' '}
              {t.brand.namePart3}
            </span>
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label={t.nav.ariaLabel}
          className="hidden items-center gap-5 text-sm font-medium text-slate-600 lg:flex"
        >
          <button
            type="button"
            onClick={onFocusSearch}
            className="cursor-pointer py-1 transition-colors hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600"
          >
            {t.nav.newAudit}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('seo')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
              isHome && activeTab === 'seo'
                ? 'font-semibold text-slate-950 underline decoration-emerald-600 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            {t.nav.seoScore}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('pagespeed')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
              isHome && activeTab === 'pagespeed'
                ? 'font-semibold text-slate-950 underline decoration-emerald-600 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            {t.nav.speed}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('gsc')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600 ${
              isHome && activeTab === 'gsc'
                ? 'font-semibold text-slate-950 underline decoration-emerald-600 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            {t.nav.searchConsole}
          </button>
        </nav>

        {/* Zone 3: Language Switcher (FR | العربية) + Pro status + Google Search Console */}
        <div className="flex min-w-0 items-center justify-end gap-1 sm:gap-2">
          {/* Compact FR | العربية Language Toggle */}
          <div
            role="group"
            aria-label={t.nav.switchLanguageAria}
            data-testid="language-switcher"
            dir="ltr"
            className="inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-200/90 bg-slate-100/80 p-0.5 text-[10.5px] font-semibold sm:h-10 sm:text-xs"
          >
            <button
              type="button"
              onClick={() => setLanguage('fr')}
              aria-pressed={lang === 'fr'}
              data-testid="lang-btn-fr"
              className={`inline-flex h-full cursor-pointer items-center rounded-md px-1.5 transition-all duration-150 whitespace-nowrap sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 ${
                lang === 'fr'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              FR
            </button>
            <span aria-hidden="true" className="px-0.5 text-[10px] text-slate-300">
              |
            </span>
            <button
              type="button"
              onClick={() => setLanguage('ar')}
              aria-pressed={lang === 'ar'}
              data-testid="lang-btn-ar"
              className={`inline-flex h-full cursor-pointer items-center rounded-md px-1.5 transition-all duration-150 whitespace-nowrap sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 ${
                lang === 'ar'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              العربية
            </button>
          </div>

          {isPro ? (
            <span
              role="status"
              data-testid="pro-status-badge"
              className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-amber-400/70 bg-gradient-to-b from-amber-50 to-amber-100/90 px-2 py-1.5 text-[11px] font-bold tracking-wide text-amber-950 shadow-2xs whitespace-nowrap sm:min-h-10 sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
              <span>{t.nav.versionPro}</span>
            </span>
          ) : (
            <div className="flex shrink-0 items-center gap-2">
              <span
                data-testid="free-trial-badge"
                title={freeTrialLabel}
                className={`hidden text-xs font-medium tabular-nums whitespace-nowrap xl:inline-block ${
                  auditsRemaining === 0 ? 'text-red-700' : 'text-slate-500'
                }`}
              >
                {freeTrialLabel}
              </span>
              <span
                aria-hidden="true"
                className={`hidden text-xs font-medium tabular-nums whitespace-nowrap md:inline-block xl:hidden ${
                  auditsRemaining === 0 ? 'text-red-700' : 'text-slate-500'
                }`}
              >
                {freeTrialCompact}
              </span>

              <button
                type="button"
                onClick={onOpenPaywall}
                className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-500 px-2 py-1.5 text-[10.5px] font-semibold text-slate-950 shadow-xs shadow-amber-500/20 transition-all duration-150 hover:bg-amber-400 whitespace-nowrap sm:min-h-10 sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
              >
                <Crown className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span>{t.nav.upgradePro}</span>
              </button>
            </div>
          )}

          {isGscConnected ? (
            <>
              <span
                role="status"
                title={t.nav.gscConnected}
                className="inline-flex min-h-9 min-w-0 max-w-[115px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2 py-1.5 text-xs font-semibold text-emerald-900 whitespace-nowrap sm:min-h-10 sm:max-w-none sm:px-3"
              >
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600 sm:h-4 sm:w-4"
                  aria-hidden="true"
                />
                <span className="truncate">{t.nav.gscConnected}</span>
              </span>

              <button
                type="button"
                onClick={onDisconnectGsc}
                aria-label={t.nav.gscDisconnectAria}
                title={t.nav.gscDisconnect}
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap sm:h-10 sm:w-auto sm:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                <LogOut
                  className="h-4 w-4 shrink-0 text-slate-500 sm:h-3.5 sm:w-3.5"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">{t.nav.gscDisconnect}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnectGsc}
              aria-busy={isConnectingGsc}
              aria-label={t.nav.gscConnectAria}
              title={
                isConnectingGsc ? t.nav.gscConnectingTitle : t.nav.gscConnectAria
              }
              className="inline-flex min-h-9 min-w-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-800 shadow-2xs transition-all duration-150 hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-emerald-950 whitespace-nowrap sm:min-h-10 sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              {isConnectingGsc ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600 sm:h-4 sm:w-4"
                    aria-hidden="true"
                  />
                  <span className="truncate">{t.nav.gscConnecting}</span>
                </>
              ) : (
                <>
                  <Link2
                    className="h-3 w-3 shrink-0 text-emerald-600 sm:h-3.5 sm:w-3.5"
                    aria-hidden="true"
                  />
                  <span dir="ltr">{t.nav.gscConnectLabel}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Slim mobile free-trial indicator strip (only shown below md when not Pro) */}
      {!isPro && (
        <div
          className={`flex items-center justify-center border-t px-4 py-1 text-[11px] font-medium tabular-nums md:hidden ${
            auditsRemaining === 0
              ? 'border-red-100 bg-red-50/90 text-red-800'
              : 'border-slate-100 bg-slate-50/90 text-slate-600'
          }`}
        >
          <span>{freeTrialLabel}</span>
        </div>
      )}
    </header>
  );
}
