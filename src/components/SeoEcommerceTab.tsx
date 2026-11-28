import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AuditReport, CheckSeverity } from '../types/audit';
import { filterSeoChecks } from '../utils/auditEngine';
import { ScoreRing } from './ScoreRing';

interface SeoEcommerceTabProps {
  report: AuditReport;
}

const SEVERITY_META: Record<
  CheckSeverity,
  { label: string; textClass: string; Icon: typeof AlertCircle }
> = {
  critique: {
    label: 'Critique',
    textClass: 'text-red-700',
    Icon: AlertCircle,
  },
  ameliorer: {
    label: 'À améliorer',
    textClass: 'text-amber-700',
    Icon: AlertTriangle,
  },
  conforme: {
    label: 'Conforme',
    textClass: 'text-emerald-700',
    Icon: CheckCircle2,
  },
};

export function SeoEcommerceTab({ report }: SeoEcommerceTabProps) {
  const [severityFilter, setSeverityFilter] = useState<'tous' | CheckSeverity>('tous');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(
    report.seoChecks[0]?.id ?? null,
  );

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

  const filterButtons: Array<{ id: 'tous' | CheckSeverity; label: string }> = [
    { id: 'tous', label: `Tous (${counts.tous})` },
    { id: 'critique', label: `Critique (${counts.critique})` },
    { id: 'ameliorer', label: `À améliorer (${counts.ameliorer})` },
    { id: 'conforme', label: `Conforme (${counts.conforme})` },
  ];

  return (
    <div className="divide-y divide-slate-200">
      {/* Top Overview: Score + 4 E-commerce Pillars */}
      <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12 lg:items-center lg:p-8">
        <div className="flex justify-center lg:col-span-3 lg:border-r lg:border-slate-200 lg:pr-8">
          <ScoreRing score={report.seoScore} label="Score SEO global" size="lg" />
        </div>

        <div className="lg:col-span-9">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-950">
              Répartition par pilier e-commerce Maroc
            </h3>
            <p className="text-xs text-slate-500 tabular-nums">
              {counts.critique} critique(s) · {counts.ameliorer} à améliorer · {counts.conforme} conforme(s)
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
            {report.seoPillars.map((pillar) => {
              const barColor =
                pillar.score >= 80
                  ? 'bg-emerald-600'
                  : pillar.score >= 60
                    ? 'bg-amber-500'
                    : 'bg-red-600';

              return (
                <div key={pillar.id}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900">
                      {pillar.label}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {pillar.score}/100
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${barColor} transition-all duration-300`}
                      style={{ width: `${pillar.score}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
                    {pillar.passed} critères validés sur {pillar.total}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Checklist Toolbar */}
      <div className="flex flex-col gap-4 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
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
                className={`min-h-9 cursor-pointer rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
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
            placeholder="Filtrer (ex. hreflang, MAD…)"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
          />
        </div>
      </div>

      {/* Diagnostic List */}
      <div className="divide-y divide-slate-200" data-testid="seo-checklist">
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
            const isExpanded = expandedId === item.id;

            return (
              <div key={item.id} className="bg-white transition-colors hover:bg-slate-50/60">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full cursor-pointer items-start justify-between gap-4 px-6 py-4 text-left lg:px-8 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-700"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className={`inline-flex items-center gap-1 font-semibold ${meta.textClass}`}>
                        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {meta.label}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">{item.category}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">Impact {item.impact.toLowerCase()}</span>
                      {item.affectedPages > 0 && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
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

                  <span className="mt-1 shrink-0 text-slate-400" aria-hidden="true">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/80 px-6 py-4 lg:px-8">
                    <p className="text-xs font-semibold text-slate-700">
                      Recommandation prioritaire
                    </p>
                    <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-700">
                      {item.recommendation}
                    </p>
                    {item.snippet && (
                      <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white px-4 py-3 font-mono text-xs text-slate-800">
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
