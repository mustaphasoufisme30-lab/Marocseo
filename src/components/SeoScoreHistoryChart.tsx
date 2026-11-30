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
import { useLanguage } from '../i18n/LanguageContext';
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
  const { t, dir } = useLanguage();
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0]?.payload;
  if (!entry) return null;

  const scoreTone =
    entry.score >= 80
      ? 'text-emerald-700'
      : entry.score >= 50
        ? 'text-amber-700'
        : 'text-red-700';

  return (
    <div
      dir={dir}
      className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-start shadow-md"
    >
      <p className="text-xs font-medium text-slate-500">
        <span dir="ltr" className="inline-block">
          {entry.dateLabel}
        </span>
        {entry.timeLabel ? ` ${t.historyChart.tooltipAt} ` : ''}
        {entry.timeLabel && (
          <span dir="ltr" className="inline-block">
            {entry.timeLabel}
          </span>
        )}
      </p>
      <p
        dir="ltr"
        className={`mt-1 font-mono text-base font-bold tabular-nums ${scoreTone}`}
      >
        {entry.score}
        <span className="text-xs font-normal text-slate-400"> / 100</span>
      </p>
      <p className="mt-0.5 text-[11px] text-slate-500">
        {entry.crawlStatus === 'blocked'
          ? t.historyChart.tooltipBlocked
          : t.historyChart.tooltipLive}
      </p>
    </div>
  );
}

export function SeoScoreHistoryChart({
  domain,
  entries,
  onClearHistory,
}: SeoScoreHistoryChartProps) {
  const { t } = useLanguage();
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
            className="font-display text-base font-bold text-slate-950"
          >
            {t.historyChart.heading}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {t.historyChart.subtitlePrefix}
            <span dir="ltr" className="inline-block font-mono font-medium text-slate-800">
              {domain}
            </span>
          </p>
        </div>

        {summary.count > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <span className="font-mono tabular-nums text-slate-600">
              {t.historyChart.auditsCount(summary.count)}
            </span>
            {summary.bestScore !== null && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-600">
                  {t.historyChart.bestLabel}{' '}
                  <span
                    dir="ltr"
                    className="inline-block font-mono font-semibold tabular-nums text-slate-900"
                  >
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
                  dir="ltr"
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
                <span>{t.historyChart.clearButton}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-7 text-center">
          <p className="text-sm font-medium text-slate-800">
            {t.historyChart.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500">{t.historyChart.emptySubtitle}</p>
        </div>
      ) : (
        <div className="mt-5">
          <div
            dir="ltr"
            className="h-56 w-full sm:h-64"
            role="img"
            aria-label={t.historyChart.chartAria(domain, entries.length)}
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
                  name={t.nav.seoScore}
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{
                    r: 4,
                    fill: '#059669',
                    stroke: '#ffffff',
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 6,
                    fill: '#047857',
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
              {t.historyChart.singlePointPrefix}
              <span dir="ltr" className="inline-block font-mono text-slate-700">
                {domain}
              </span>
              {t.historyChart.singlePointSuffix}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
