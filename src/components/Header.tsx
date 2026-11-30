import { CheckCircle2, Crown, Globe, Link2, Loader2, LogOut } from 'lucide-react';
import type { AuditTabId } from '../types/audit';
import { formatFreeTrialLabel, FREE_AUDIT_LIMIT } from '../utils/proLicense';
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
  const isHome = currentRoute === 'home';
  const freeTrialLabel = formatFreeTrialLabel(auditsRemaining);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-1.5 px-2.5 sm:h-[72px] sm:gap-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand mark */}
        <a
          href="/"
          aria-label="SEO Audit Pro — Accueil"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            e.preventDefault();
            onFocusSearch();
          }}
          className="inline-flex items-center gap-1.5 shrink-0 rounded-md sm:gap-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950 text-emerald-400 shadow-xs sm:h-9 sm:w-9"
          >
            <Globe className="h-4 w-4 sm:h-5 sm:w-5" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[11px] font-bold tracking-tight text-slate-950 sm:text-base">
              SEO <span className="hidden sm:inline">Audit </span>
              <span className="text-emerald-700">Pro</span>
            </span>
            <span className="hidden text-[10px] font-medium tracking-wide text-slate-500 uppercase sm:block">
              E-commerce International
            </span>
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Navigation principale"
          className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={onFocusSearch}
            className="cursor-pointer py-1 transition-colors hover:text-slate-950 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
          >
            Nouvel audit
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('seo')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 ${
              isHome && activeTab === 'seo'
                ? 'text-slate-950 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            Score SEO
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('pagespeed')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 ${
              isHome && activeTab === 'pagespeed'
                ? 'text-slate-950 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            Vitesse
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('gsc')}
            className={`cursor-pointer py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 ${
              isHome && activeTab === 'gsc'
                ? 'text-slate-950 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            Search Console
          </button>
        </nav>

        {/* Zone 3: Free Trial / Version PRO status + Google Search Console action */}
        <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2.5">
          {isPro ? (
            <span
              role="status"
              data-testid="pro-status-badge"
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-gradient-to-b from-amber-50 to-amber-100/80 px-2.5 py-1.5 text-xs font-bold tracking-wide text-amber-950 whitespace-nowrap sm:min-h-10 sm:px-3"
            >
              <Crown className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
              <span>Version PRO</span>
            </span>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <span
                data-testid="free-trial-badge"
                title={freeTrialLabel}
                className={`hidden whitespace-nowrap text-xs font-medium tabular-nums xl:inline-flex items-center rounded-md border px-2.5 py-1.5 ${
                  auditsRemaining === 0
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                {freeTrialLabel}
              </span>
              <span
                aria-hidden="true"
                className={`hidden whitespace-nowrap text-xs font-medium tabular-nums md:inline-flex xl:hidden items-center rounded-md border px-2 py-1.5 ${
                  auditsRemaining === 0
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                Essai : {auditsRemaining}/{FREE_AUDIT_LIMIT}
              </span>

              <button
                type="button"
                onClick={onOpenPaywall}
                className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-500 px-2 py-2 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap sm:gap-1.5 sm:px-3.5 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
              >
                <Crown className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                <span>Passer Pro</span>
              </button>
            </div>
          )}

          {isGscConnected ? (
            <>
              <span
                role="status"
                title="Search Console connectée"
                className="inline-flex min-h-10 min-w-0 max-w-[130px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-900 whitespace-nowrap sm:max-w-none sm:px-3 sm:text-sm"
              >
                <CheckCircle2
                  className="h-4 w-4 text-emerald-700 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">Search Console connectée</span>
              </span>

              <button
                type="button"
                onClick={onDisconnectGsc}
                aria-label="Déconnecter Google Search Console"
                title="Déconnecter"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950 whitespace-nowrap sm:w-auto sm:px-3 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <LogOut
                  className="h-4 w-4 shrink-0 text-slate-500 sm:h-3.5 sm:w-3.5"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Déconnecter</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onConnectGsc}
              aria-busy={isConnectingGsc}
              aria-label="Connecter Google Search Console"
              title={
                isConnectingGsc
                  ? 'Connexion en cours — cliquez pour relancer la fenêtre Google'
                  : 'Connecter Google Search Console'
              }
              className="inline-flex min-h-10 min-w-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-medium text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap sm:gap-2 sm:px-3.5 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              {isConnectingGsc ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-emerald-700 shrink-0 sm:h-4 sm:w-4"
                    aria-hidden="true"
                  />
                  <span className="truncate">Connexion…</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5 text-slate-600 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
                  <span className="lg:hidden">Google Search Console</span>
                  <span className="hidden lg:inline">Connecter Google Search Console</span>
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
