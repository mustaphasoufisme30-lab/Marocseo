import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  RefreshCw,
  Search,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AuditReport, CheckSeverity } from '../types/audit';
import { filterSeoChecks } from '../utils/auditEngine';
import type { SeoScoreHistoryEntry } from '../utils/seoHistory';
import { ScoreRing } from './ScoreRing';
import { SeoScoreHistoryChart } from './SeoScoreHistoryChart';

interface SeoEcommerceTabProps {
  report: AuditReport;
  scoreHistory?: SeoScoreHistoryEntry[];
  onClearHistory?: () => void;
  isRetryingHtml?: boolean;
  onRetryHtmlAudit?: () => void;
}

const SEVERITY_META: Record<
  CheckSeverity,
  { label: string; textClass: string; iconClass: string; Icon: typeof CheckCircle2 }
> = {
  critique: {
    label: 'Non conforme',
    textClass: 'text-red-700',
    iconClass: 'text-red-500',
    Icon: XCircle,
  },
  ameliorer: {
    label: 'À améliorer',
    textClass: 'text-amber-700',
    iconClass: 'text-amber-500',
    Icon: AlertTriangle,
  },
  conforme: {
    label: 'Conforme',
    textClass: 'text-emerald-700',
    iconClass: 'text-emerald-600',
    Icon: CheckCircle2,
  },
};

export function SeoEcommerceTab({
  report,
  scoreHistory = [],
  onClearHistory,
  isRetryingHtml = false,
  onRetryHtmlAudit,
}: SeoEcommerceTabProps) {
  const [severityFilter, setSeverityFilter] = useState<'tous' | CheckSeverity>('tous');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const counts = useMemo(() => {
    return {
      tous: report.seoChecks.length,
      critique: report.seoChecks.filter((c) => c.severity === 'critique').length,
      ameliorer: report.seoChecks.filter((c) => c.severity === 'ameliorer').length,
      conforme: report.seoChecks.filter((c) => c.severity === 'conforme').length,
    };
  }, [report.seoChecks]);

  const visibleChecks = useMemo(
    () => filterSeoChecks(report.seoChecks, severityFilter, searchTerm),
    [report.seoChecks, severityFilter, searchTerm],
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filterButtons: Array<{ id: 'tous' | CheckSeverity; label: string }> = [
    { id: 'tous', label: `Tous (${counts.tous})` },
    { id: 'critique', label: `Critique (${counts.critique})` },
    { id: 'ameliorer', label: `À améliorer (${counts.ameliorer})` },
    { id: 'conforme', label: `Conforme (${counts.conforme})` },
  ];

  const isBlocked = report.seoCrawlStatus === 'blocked';
  const proxyLabel =
    report.seoProxyUsed === 'server'
      ? 'Serveur d’audit (/api/fetch-html)'
      : report.seoProxyUsed === 'allorigins'
        ? 'api.allorigins.win'
        : report.seoProxyUsed === 'codetabs'
          ? 'api.codetabs.com (relais de secours)'
          : report.seoProxyUsed === 'corsproxy'
            ? 'corsproxy.io (relais de secours)'
            : null;

  return (
    <div className="divide-y divide-slate-200/80">
      {/* Blocked CORS / WAF Warning Banner */}
      {isBlocked && (
        <div
          role="alert"
          className="flex flex-col gap-4 bg-amber-50/90 px-6 py-5 sm:flex-row sm:items-start sm:justify-between lg:px-8"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-amber-950">
                Accès HTML bloqué par le site cible malgré le contournement CORS
              </p>
              <p className="leading-relaxed text-amber-900/90">
                {report.seoBlockedReason ??
                  "Le site cible bloque l'accès via les proxys AllOrigins et corsproxy.io (protection pare-feu ou anti-bot)."}
              </p>
              <p className="text-xs font-medium text-amber-900">
                Les analyses <strong>Vitesse (PageSpeed)</strong> et{' '}
                <strong>Données Search Console</strong> restent disponibles dans leurs onglets
                dédiés.
              </p>
            </div>
          </div>

          {onRetryHtmlAudit && (
            <button
              type="button"
              onClick={onRetryHtmlAudit}
              disabled={isRetryingHtml}
              className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 self-start rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-950 shadow-2xs transition-colors hover:bg-amber-50 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRetryingHtml ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {isRetryingHtml ? 'Nouvelle tentative…' : "Réessayer l'analyse HTML"}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Live Crawl Provenance Bar */}
      {report.seoCrawlStatus === 'live' && proxyLabel && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/75 px-6 py-3 text-xs text-slate-600 lg:px-8">
          <span className="inline-flex items-center gap-2">
            <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>
              Code HTML récupéré et analysé en direct via{' '}
              <span className="font-mono font-medium text-slate-800">{proxyLabel}</span>
            </span>
          </span>
          <span className="text-slate-500">Barème e-commerce (100 points)</span>
        </div>
      )}

      {/* Top Overview: Animated SVG Gauge + 4 E-commerce Pillars */}
      <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12 lg:items-center lg:p-8">
        <div className="flex justify-center lg:col-span-3 lg:border-r lg:border-slate-200/80 lg:pr-8">
          <ScoreRing
            score={report.seoScore}
            label={isBlocked ? 'Score partiel (bloqué)' : 'Score SEO global'}
            size="lg"
          />
        </div>

        <div className="lg:col-span-9">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-bold text-slate-950">
              Répartition par pilier e-commerce
            </h3>
            <p className="text-xs font-medium text-slate-500 tabular-nums">
              {counts.critique} critique(s) · {counts.ameliorer} à améliorer ·{' '}
              {counts.conforme} conforme(s)
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {report.seoPillars.map((pillar) => {
              const barColor =
                pillar.score >= 80
                  ? 'bg-emerald-600'
                  : pillar.score >= 50
                    ? 'bg-amber-500'
                    : 'bg-red-500';
              const scoreText =
                pillar.score >= 80
                  ? 'text-emerald-700'
                  : pillar.score >= 50
                    ? 'text-amber-700'
                    : 'text-red-700';

              return (
                <div
                  key={pillar.id}
                  className="rounded-xl border border-slate-200/75 bg-slate-50/45 p-4 transition-colors hover:bg-slate-50"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-900">
                      {pillar.label}
                    </span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${scoreText}`}
                    >
                      {pillar.score}/100
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className={`h-full rounded-full ${barColor} transition-all duration-500 ease-out`}
                      style={{ width: `${pillar.score}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-slate-500 tabular-nums">
                    {pillar.passed} critères validés sur {pillar.total}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recharts Linear SEO Score Evolution History */}
      <SeoScoreHistoryChart
        domain={report.domain}
        entries={scoreHistory}
        onClearHistory={onClearHistory}
      />

      {/* Checklist Toolbar */}
      <div className="flex flex-col gap-4 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1"
          role="group"
          aria-label="Filtrer les points d'audit par gravité"
        >
          {filterButtons.map((btn) => {
            const active = severityFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setSeverityFilter(btn.id)}
                aria-pressed={active}
                className={`min-h-9 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                  active
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <label htmlFor="seo-checks-search" className="sr-only">
            Rechercher un point d&apos;audit SEO
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="seo-checks-search"
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filtrer (ex. hreflang, schema…)"
            className="h-10 w-full rounded-xl border border-slate-200/90 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition-colors focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      {/* Diagnostic List */}
      <div className="divide-y divide-slate-200/75" data-testid="seo-checklist">
        {visibleChecks.length === 0 ? (
          <div className="px-6 py-12 text-center lg:px-8">
            <p className="text-sm font-medium text-slate-900">
              Aucun critère ne correspond à votre filtre actuel.
            </p>
            <button
              type="button"
              onClick={() => {
                setSeverityFilter('tous');
                setSearchTerm('');
              }}
              className="mt-3 cursor-pointer text-sm font-semibold text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          visibleChecks.map((item) => {
            const meta = SEVERITY_META[item.severity];
            const Icon = meta.Icon;
            const isExpanded =
              expandedIds[item.id] ?? item.severity !== 'conforme';

            return (
              <div
                key={item.id}
                className="bg-white transition-colors hover:bg-slate-50/60"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(item.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full cursor-pointer items-start justify-between gap-4 px-6 py-4 text-left lg:px-8 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <Icon
                      className={`mt-0.5 h-5 w-5 shrink-0 ${meta.iconClass}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className={`font-semibold ${meta.textClass}`}>
                          {meta.label}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600">{item.category}</span>
                        {typeof item.pointsEarned === 'number' &&
                          typeof item.pointsMax === 'number' && (
                            <>
                              <span className="text-slate-300" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono font-medium tabular-nums text-slate-800">
                                {item.pointsEarned}/{item.pointsMax} pts
                              </span>
                            </>
                          )}
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-600">
                          Impact {item.impact.toLowerCase()}
                        </span>
                        {item.affectedPages > 0 && item.pointsMax === undefined && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {item.affectedPages} pages concernées
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-950">
                        {item.title}
                      </p>
                      <p className="mt-1 text-sm text-slate-600">{item.summary}</p>
                    </div>
                  </div>

                  <span className="mt-1 shrink-0 text-slate-400" aria-hidden="true">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-4 pl-14 lg:px-8 lg:pl-16">
                    <p className="text-xs font-semibold text-slate-700">
                      Recommandation concrète
                    </p>
                    <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-700">
                      {item.recommendation}
                    </p>
                    {item.snippet && (
                      <pre className="mt-3 overflow-x-auto rounded-xl border border-slate-200/80 bg-white px-4 py-3 font-mono text-xs text-slate-800 shadow-2xs">
                        <code>{item.snippet}</code>
                      </pre>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
