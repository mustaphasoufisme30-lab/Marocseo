import { CheckCircle2, Link2, Loader2, LogOut } from 'lucide-react';
import type { AuditTabId } from '../types/audit';
import type { AppRoute } from '../utils/routing';

interface HeaderProps {
  currentRoute?: AppRoute;
  activeTab: AuditTabId;
  isGscConnected: boolean;
  isConnectingGsc: boolean;
  onNavigateTab: (tab: AuditTabId) => void;
  onFocusSearch: () => void;
  onConnectGsc: () => void;
  onDisconnectGsc: () => void;
}

export function Header({
  currentRoute = 'home',
  activeTab,
  isGscConnected,
  isConnectingGsc,
  onNavigateTab,
  onFocusSearch,
  onConnectGsc,
  onDisconnectGsc,
}: HeaderProps) {
  const isHome = currentRoute === 'home';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:h-[72px] sm:gap-6 sm:px-6 lg:px-8">
        {/* Zone 1: Brand logo */}
        <a
          href="/"
          aria-label="MarocSEO Audit — Accueil"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
              return;
            }
            e.preventDefault();
            onFocusSearch();
          }}
          className="inline-flex items-center shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
        >
          <img
            src="/assets/aistudio/IMG-20261129-WA1164_244afe73.jpg"
            alt="MarocSEO Audit"
            referrerPolicy="no-referrer"
            draggable={false}
            className="h-12 w-auto object-contain mix-blend-multiply sm:h-14"
          />
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Navigation principale"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600"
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

        {/* Zone 3: Google Search Console OAuth action / connected badge */}
        <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
          {isGscConnected ? (
            <>
              <span
                role="status"
                title="Search Console connectée"
                className="inline-flex min-h-10 min-w-0 max-w-[145px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-900 whitespace-nowrap sm:max-w-none sm:px-3 sm:text-sm"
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
                <LogOut className="h-4 w-4 shrink-0 text-slate-500 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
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
              className="inline-flex min-h-10 min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap sm:gap-2 sm:px-4 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              {isConnectingGsc ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin text-emerald-700 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">Connexion…</span>
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden">Connecter GSC</span>
                  <span className="hidden sm:inline">Connecter Google Search Console</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
