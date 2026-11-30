import { Minus, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeSeoHistorySummary,
  type SeoScoreHistoryEntry,
} from '../utils/seoHistory';

interface SeoScoreHistoryChartProps {
  domain: string;
  entries: SeoScoreHistoryEntry[];
  onClearHistory?: () => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: SeoScoreHistoryEntry;
    value?: number;
  }>;
}

function ScoreHistoryTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const scoreTone =
    entry.score >= 80
      ? 'text-emerald-700'
      : entry.score >= 60
        ? 'text-amber-700'
        : 'text-red-700';

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 shadow-md">
      <p className="text-xs font-medium text-slate-500">
        {entry.dateLabel}
        {entry.timeLabel ? ` à ${entry.timeLabel}` : ''}
      </p>
      <p className={`mt-1 font-mono text-base font-bold tabular-nums ${scoreTone}`}>
        {entry.score}
        <span className="text-xs font-normal text-slate-400"> / 100</span>
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500">
        {entry.crawlStatus === 'blocked'
          ? 'Score partiel (accès bloqué)'
          : 'Analyse SEO directe'}
      </p>
    </div>
  );
}

export function SeoScoreHistoryChart({
  domain,
  entries,
  onClearHistory,
}: SeoScoreHistoryChartProps) {
  const summary = computeSeoHistorySummary(entries);

  const deltaColor =
    summary.delta === null || summary.delta === 0
      ? 'text-slate-600'
      : summary.delta > 0
        ? 'text-emerald-700'
        : 'text-red-700';

  const DeltaIcon =
    summary.delta === null || summary.delta === 0
      ? Minus
      : summary.delta > 0
        ? TrendingUp
        : TrendingDown;

  return (
    <section
      aria-labelledby="seo-history-chart-heading"
      className="px-6 py-6 lg:px-8"
      data-testid="seo-score-history-section"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3
            id="seo-history-chart-heading"
            className="font-display text-base font-semibold text-slate-950"
          >
            Évolution du score SEO
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Historique enregistré localement pour{' '}
            <span className="font-mono font-medium text-slate-800">{domain}</span>
          </p>
        </div>

        {summary.count > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className="font-mono tabular-nums text-slate-600">
              {summary.count} audit{summary.count > 1 ? 's' : ''}
            </span>
            {summary.bestScore !== null && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600">
                  Meilleur :{' '}
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {summary.bestScore}/100
                  </span>
                </span>
              </>
            )}
            {summary.delta !== null && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${deltaColor}`}
                >
                  <DeltaIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {summary.delta > 0
                      ? `+${summary.delta} pts`
                      : summary.delta < 0
                        ? `${summary.delta} pts`
                        : '0 pt'}
                  </span>
                </span>
              </>
            )}
            {onClearHistory && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Effacer</span>
              </button>
            )}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-7 text-center">
          <p className="text-sm font-medium text-slate-800">
            Aucun historique enregistré pour ce domaine
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Lancez un audit ci-dessus pour sauvegarder le score SEO et suivre son évolution au fil du temps.
          </p>
        </div>
      ) : (
        <div className="mt-5">
          <div
            className="h-56 w-full sm:h-64"
            role="img"
            aria-label={`Graphique linéaire de l'évolution du score SEO pour ${domain} sur ${entries.length} audit(s)`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={entries}
                margin={{ top: 12, right: 16, left: -16, bottom: 4 }}
              >
                <CartesianGrid
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="axisLabel"
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                  padding={{ left: 12, right: 12 }}
                  minTickGap={24}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                />
                <ReferenceLine
                  y={80}
                  stroke="#10b981"
                  strokeDasharray="4 4"
                  strokeOpacity={0.55}
                />
                <Tooltip content={<ScoreHistoryTooltip />} />
                <Line
                  type="monotone"
                  dataKey="score"
                  name="Score SEO"
                  stroke="#047857"
                  strokeWidth={2.5}
                  dot={{
                    r: 4,
                    fill: '#047857',
                    stroke: '#ffffff',
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 6,
                    fill: '#065f46',
                    stroke: '#ffffff',
                    strokeWidth: 2,
                  }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {entries.length === 1 && (
            <p className="mt-3 text-xs text-slate-500">
              Premier audit enregistré pour{' '}
              <span className="font-mono text-slate-700">{domain}</span>. Relancez un
              audit après vos optimisations pour visualiser la courbe de progression.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
