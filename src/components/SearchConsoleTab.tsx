import { ArrowDown, ArrowUp, CheckCircle2, Link2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AuditReport,
  GscPeriod,
  SimulatedGscProperty,
} from '../types/audit';
import { getSearchConsoleSnapshot } from '../utils/auditEngine';

interface SearchConsoleTabProps {
  report: AuditReport;
  connectedProperty: SimulatedGscProperty | null;
  onOpenGscModal: () => void;
}

type SortKey = 'clicks' | 'impressions' | 'ctr' | 'position';

export function SearchConsoleTab({
  report,
  connectedProperty,
  onOpenGscModal,
}: SearchConsoleTabProps) {
  const [period, setPeriod] = useState<GscPeriod>('28d');
  const [tableView, setTableView] = useState<'queries' | 'pages'>('queries');
  const [sortBy, setSortBy] = useState<SortKey>('clicks');
  const [sortAsc, setSortAsc] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const snapshot = useMemo(
    () => getSearchConsoleSnapshot(report.searchConsole, period),
    [report.searchConsole, period],
  );

  const sortedQueries = useMemo(() => {
    const list = [...snapshot.queries];
    list.sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [snapshot.queries, sortBy, sortAsc]);

  const sortedPages = useMemo(() => {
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

  // SVG Chart Geometry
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
    const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (pt.clicks / maxClicks) * plotH;
    return { x, y, pt };
  });

  const impressionPoints = series.map((pt, idx) => {
    const x = padL + (series.length > 1 ? (idx / (series.length - 1)) * plotW : plotW / 2);
    const y = padT + plotH - (pt.impressions / maxImpressions) * plotH;
    return { x, y, pt };
  });

  const clicksPath = clickPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const clicksArea = `${clicksPath} L ${clickPoints[clickPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${clickPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const impressionsPath = impressionPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const activePoint =
    hoveredIdx !== null && series[hoveredIdx]
      ? series[hoveredIdx]
      : series[series.length - 1];

  const periodOptions: Array<{ id: GscPeriod; label: string }> = [
    { id: '7d', label: '7 jours' },
    { id: '28d', label: '28 jours' },
    { id: '90d', label: '3 mois' },
  ];

  return (
    <div className="divide-y divide-slate-200">
      {/* Connection context bar */}
      <div className="flex flex-col gap-3 bg-slate-50/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8">
        <div className="flex items-start gap-2.5 text-sm">
          {connectedProperty && connectedProperty.displayDomain === report.domain ? (
            <>
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <span className="font-semibold text-slate-950">
                  Propriété synchronisée :
                </span>{' '}
                <span className="font-mono text-slate-800">{connectedProperty.propertyUri}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                <span className="text-xs text-slate-600">
                  {connectedProperty.accountEmail} · {connectedProperty.countryFocus}
                </span>
              </div>
            </>
          ) : connectedProperty ? (
            <>
              <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <p className="text-slate-700">
                <span className="font-semibold text-slate-950">Aperçu de démonstration</span>{' '}
                pour <span className="font-mono">{report.domain}</span> (GSC actuellement lié à{' '}
                <span className="font-mono">{connectedProperty.displayDomain}</span>).
              </p>
            </>
          ) : (
            <>
              <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <p className="text-slate-700">
                <span className="font-semibold text-slate-950">Données de démonstration</span>{' '}
                pour <span className="font-mono">{report.domain}</span> — connectez Google Search Console pour importer vos requêtes réelles.
              </p>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenGscModal}
          className="min-h-9 shrink-0 cursor-pointer self-start rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap sm:self-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          {connectedProperty && connectedProperty.displayDomain === report.domain
            ? 'Gérer la connexion'
            : connectedProperty
              ? 'Synchroniser cette boutique'
              : 'Connecter Search Console'}
        </button>
      </div>

      {/* Period Filter & KPI Strip */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-950">
              Performance de recherche Google (Maroc)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {report.searchConsole.indexedPages.toLocaleString('fr-FR')} pages indexées · {report.searchConsole.excludedPages.toLocaleString('fr-FR')} exclues · Période : {snapshot.periodLabel}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1 sm:self-auto"
            role="group"
            aria-label="Sélectionner la période Search Console"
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
                className={`min-h-9 cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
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

        {/* 4 KPI Strip */}
        <div className="mt-6 grid grid-cols-2 divide-y divide-slate-200 border-y border-slate-200 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="py-4 pr-4">
            <p className="text-xs font-medium text-slate-500">Clics totaux</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-950">
              {snapshot.totalClicks.toLocaleString('fr-FR')}
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
              +{snapshot.clicksDeltaPct.toFixed(1)} % vs période préc.
            </p>
          </div>

          <div className="py-4 pl-4 lg:px-6">
            <p className="text-xs font-medium text-slate-500">Impressions</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-950">
              {snapshot.totalImpressions.toLocaleString('fr-FR')}
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
              +{snapshot.impressionsDeltaPct.toFixed(1)} % vs période préc.
            </p>
          </div>

          <div className="py-4 pr-4 lg:px-6">
            <p className="text-xs font-medium text-slate-500">CTR moyen</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-950">
              {snapshot.averageCtr.toFixed(2)} %
            </p>
            <p
              className={`mt-1 text-xs font-medium tabular-nums ${
                snapshot.ctrDeltaPts >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {snapshot.ctrDeltaPts >= 0 ? '+' : ''}
              {snapshot.ctrDeltaPts.toFixed(1)} pt vs période préc.
            </p>
          </div>

          <div className="py-4 pl-4 lg:pl-6">
            <p className="text-xs font-medium text-slate-500">Position moyenne</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-950">
              {snapshot.averagePosition.toFixed(1)}
            </p>
            <p
              className={`mt-1 text-xs font-medium tabular-nums ${
                snapshot.positionDelta <= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {snapshot.positionDelta <= 0 ? '' : '+'}
              {snapshot.positionDelta.toFixed(1)} pos. vs période préc.
            </p>
          </div>
        </div>

        {/* Trend Chart */}
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-2 font-medium text-slate-900">
                <span className="h-0.5 w-4 bg-emerald-700" aria-hidden="true" />
                Clics
              </span>
              <span className="inline-flex items-center gap-2 font-medium text-slate-600">
                <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-400" aria-hidden="true" />
                Impressions (échelle relative)
              </span>
            </div>
            <div className="font-mono tabular-nums text-slate-700">
              {activePoint.dateLabel} · {activePoint.clicks.toLocaleString('fr-FR')} clics · {activePoint.impressions.toLocaleString('fr-FR')} impressions
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="h-52 w-full min-w-[540px]"
              role="img"
              aria-label={`Évolution des clics et impressions sur ${snapshot.periodLabel}`}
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

              <path d={clicksArea} className="fill-emerald-700/10" />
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
                className="stroke-emerald-700"
                strokeWidth="2.25"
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
                        className="stroke-emerald-700/40"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isActive ? 4.5 : 2.5}
                      className={isActive ? 'fill-emerald-800' : 'fill-emerald-700'}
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

      {/* Queries / Pages Data Table */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1"
            role="group"
            aria-label="Choisir la vue de table Search Console"
          >
            <button
              type="button"
              onClick={() => setTableView('queries')}
              aria-pressed={tableView === 'queries'}
              className={`min-h-9 cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                tableView === 'queries'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Requêtes principales ({sortedQueries.length})
            </button>
            <button
              type="button"
              onClick={() => setTableView('pages')}
              aria-pressed={tableView === 'pages'}
              className={`min-h-9 cursor-pointer rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                tableView === 'pages'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Pages de destination ({sortedPages.length})
            </button>
          </div>

          <p className="text-xs text-slate-500">
            Cliquez sur une colonne numérique pour trier
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th scope="col" className="py-3 pr-4">
                  {tableView === 'queries' ? 'Requête (Google.co.ma)' : 'Chemin URL'}
                </th>
                {tableView === 'queries' && (
                  <th scope="col" className="py-3 px-4 whitespace-nowrap">Intention</th>
                )}
                {(
                  [
                    { key: 'clicks', label: 'Clics' },
                    { key: 'impressions', label: 'Impressions' },
                    { key: 'ctr', label: 'CTR' },
                    { key: 'position', label: 'Position' },
                  ] as Array<{ key: SortKey; label: string }>
                ).map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className="py-3 pl-4 text-right whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex cursor-pointer items-center gap-1 font-semibold text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                    >
                      <span>{col.label}</span>
                      {sortBy === col.key &&
                        (sortAsc ? (
                          <ArrowUp className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        ))}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {tableView === 'queries'
                ? sortedQueries.map((row) => (
                    <tr key={row.query} className="transition-colors hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-medium text-slate-950">{row.query}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {row.intent}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-950 whitespace-nowrap">
                        {row.clicks.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {row.impressions.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.ctr.toFixed(2)} %
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {row.position.toFixed(1)}
                      </td>
                    </tr>
                  ))
                : sortedPages.map((row) => (
                    <tr key={row.path} className="transition-colors hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-xs font-medium text-slate-950">
                        {row.path}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-950 whitespace-nowrap">
                        {row.clicks.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {row.impressions.toLocaleString('fr-FR')}
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {row.ctr.toFixed(2)} %
                      </td>
                      <td className="py-3 pl-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {row.position.toFixed(1)}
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
