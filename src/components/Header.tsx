import { CheckCircle2, Link2, Settings } from 'lucide-react';
import type { AuditTabId, SimulatedGscProperty } from '../types/audit';

interface HeaderProps {
  activeTab: AuditTabId;
  connectedProperty: SimulatedGscProperty | null;
  hasConfiguredKeys: boolean;
  onNavigateTab: (tab: AuditTabId) => void;
  onFocusSearch: () => void;
  onOpenGscModal: () => void;
  onOpenApiSettings: () => void;
}

export function Header({
  activeTab,
  connectedProperty,
  hasConfiguredKeys,
  onNavigateTab,
  onFocusSearch,
  onOpenGscModal,
  onOpenApiSettings,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onFocusSearch();
          }}
          className="font-display text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 sm:text-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700"
        >
          MarocSEO Audit
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Navigation principale" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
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
              activeTab === 'seo'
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
              activeTab === 'pagespeed'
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
              activeTab === 'gsc'
                ? 'text-slate-950 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-950'
            }`}
          >
            Search Console
          </button>
        </nav>

        {/* Zone 3: Google Search Console action + Settings gear icon */}
        <div className="flex min-w-0 items-center justify-end gap-2">
          <button
            type="button"
            onClick={onOpenGscModal}
            className={`inline-flex min-h-10 max-w-[162px] cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap sm:max-w-none sm:gap-2 sm:px-4 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              connectedProperty
                ? 'border border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                : 'border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50'
            }`}
          >
            {connectedProperty ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  GSC connecté · {connectedProperty.displayDomain}
                </span>
              </>
            ) : (
              <>
                <Link2 className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
                <span className="truncate">Connecter Google Search Console</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenApiSettings}
            aria-label="Configuration des API Google"
            title="Configuration des API Google"
            className={`inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
              hasConfiguredKeys
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-950'
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
