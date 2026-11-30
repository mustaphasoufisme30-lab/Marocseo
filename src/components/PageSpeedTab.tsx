import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  LayoutGrid,
  Loader2,
  Monitor,
  RefreshCw,
  Server,
  Smartphone,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AuditReport,
  CheckSeverity,
  DeviceStrategy,
  WebVitalMetric,
} from '../types/audit';
import { ScoreRing } from './ScoreRing';

interface PageSpeedTabProps {
  report: AuditReport;
  loadingStrategy?: DeviceStrategy | null;
  onRequestStrategyAudit?: (strategy: DeviceStrategy) => void;
}

const VITAL_STATUS: Record<
  CheckSeverity,
  {
    label: string;
    textClass: string;
    iconBgClass: string;
    iconColorClass: string;
    barDotClass: string;
    Icon: typeof CheckCircle2;
  }
> = {
  conforme: {
    label: 'Bon',
    textClass: 'text-emerald-700',
    iconBgClass: 'bg-emerald-50 ring-emerald-200/70',
    iconColorClass: 'text-emerald-600',
    barDotClass: 'bg-emerald-600',
    Icon: CheckCircle2,
  },
  ameliorer: {
    label: 'À améliorer',
    textClass: 'text-amber-700',
    iconBgClass: 'bg-amber-50 ring-amber-200/80',
    iconColorClass: 'text-amber-600',
    barDotClass: 'bg-amber-500',
    Icon: AlertTriangle,
  },
  critique: {
    label: 'Lent',
    textClass: 'text-red-700',
    iconBgClass: 'bg-red-50 ring-red-200/70',
    iconColorClass: 'text-red-600',
    barDotClass: 'bg-red-500',
    Icon: AlertCircle,
  },
};

const VITAL_METRIC_ICON: Record<WebVitalMetric['id'], typeof Clock> = {
  LCP: Clock,
  CLS: LayoutGrid,
  INP: Zap,
  FCP: Eye,
  TTFB: Server,
};

interface CoreVitalGaugeConfig {
  goodMax: number;
  needsMax: number;
  scaleMax: number;
  scaleHint: string;
}

const CORE_VITAL_GAUGE: Record<'LCP' | 'CLS' | 'INP', CoreVitalGaugeConfig> = {
  LCP: {
    goodMax: 2.5,
    needsMax: 4.0,
    scaleMax: 5.5,
    scaleHint: 'Bon ≤ 2,5 s · À améliorer ≤ 4,0 s · Lent > 4,0 s',
  },
  CLS: {
    goodMax: 0.1,
    needsMax: 0.25,
    scaleMax: 0.38,
    scaleHint: 'Bon ≤ 0,10 · À améliorer ≤ 0,25 · Lent > 0,25',
  },
  INP: {
    goodMax: 200,
    needsMax: 500,
    scaleMax: 680,
    scaleHint: 'Bon ≤ 200 ms · À améliorer ≤ 500 ms · Lent > 500 ms',
  },
};

function computeMarkerPercent(vital: WebVitalMetric): number {
  if (vital.id !== 'LCP' && vital.id !== 'CLS' && vital.id !== 'INP') return 50;
  const cfg = CORE_VITAL_GAUGE[vital.id];
  const clamped = Math.max(0, Math.min(cfg.scaleMax, vital.numericValue));
  return Math.round((clamped / cfg.scaleMax) * 100);
}

export function PageSpeedTab({
  report,
  loadingStrategy = null,
  onRequestStrategyAudit,
}: PageSpeedTabProps) {
  const [device, setDevice] = useState<DeviceStrategy>('mobile');

  useEffect(() => {
    setDevice('mobile');
  }, [report.url, report.auditedAtIso]);

  const profile = report.pageSpeed[device];
  const isFetchingCurrent = loadingStrategy === device;

  const coreVitalsOrder: Array<'LCP' | 'CLS' | 'INP'> = ['LCP', 'CLS', 'INP'];
  const coreVitals = coreVitalsOrder
    .map((id) => profile.vitals.find((v) => v.id === id))
    .filter((v): v is WebVitalMetric => Boolean(v));

  const secondaryVitals = profile.vitals.filter(
    (v) => v.id === 'FCP' || v.id === 'TTFB',
  );

  const handleSelectDevice = (nextDevice: DeviceStrategy) => {
    setDevice(nextDevice);
    if (
      nextDevice === 'desktop' &&
      report.pageSpeed.mobile.source === 'live' &&
      report.pageSpeed.desktop.source !== 'live' &&
      onRequestStrategyAudit
    ) {
      onRequestStrategyAudit('desktop');
    }
  };

  const originLabel =
    profile.vitalsOrigin === 'crux'
      ? 'Données terrain utilisateurs (CrUX)'
      : profile.vitalsOrigin === 'lighthouse'
        ? 'Mesures de laboratoire (Lighthouse)'
        : 'Jeu de données de démonstration';

  return (
    <div className="divide-y divide-slate-200/80">
      {/* Live API / Error / Demo Provenance Strip */}
      {profile.source === 'error' ? (
        <div
          role="alert"
          className="flex flex-col gap-3 bg-red-50/80 px-6 py-4 sm:flex-row sm:items-center sm:justify-between lg:px-8"
        >
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-red-950">
                Échec de l&apos;appel Google PageSpeed Insights (strategy={device})
              </p>
              <p className="mt-0.5 text-xs text-red-900/90">
                {profile.apiError ??
                  'Vérifiez la variable serveur PAGESPEED_API_KEY ou réessayez.'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onRequestStrategyAudit && (
              <button
                type="button"
                onClick={() => onRequestStrategyAudit(device)}
                disabled={isFetchingCurrent}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetchingCurrent ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Réessayer</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 bg-slate-50/75 px-6 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between lg:px-8">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {profile.source === 'live' ? (
              <>
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="font-semibold text-slate-900">
                  API Google PageSpeed Insights v5
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-slate-700">strategy={device}</span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>{originLabel}</span>
              </>
            ) : (
              <span>
                Mode par défaut{' '}
                <span className="font-mono text-slate-800">strategy={device}</span> ·{' '}
                {originLabel}
              </span>
            )}
          </div>

          {onRequestStrategyAudit && (
            <button
              type="button"
              onClick={() => onRequestStrategyAudit(device)}
              disabled={isFetchingCurrent}
              className="inline-flex cursor-pointer items-center gap-1.5 self-start font-semibold text-emerald-700 transition-colors hover:text-emerald-900 disabled:opacity-50 whitespace-nowrap sm:self-auto"
            >
              {isFetchingCurrent ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Mesure Google en cours…</span>
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {profile.source === 'live'
                      ? 'Actualiser PageSpeed'
                      : `Mesurer en direct (${device})`}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Device Switcher & Animated Performance Gauges */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-950">
              Scores Google PageSpeed Insights
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              {device === 'mobile'
                ? 'Mode Mobile par défaut (strategy=mobile) — priorité au trafic e-commerce Mobile 4G.'
                : 'Mode Ordinateur de bureau (strategy=desktop) — connexion haut débit / fibre.'}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 self-start rounded-xl border border-slate-200/80 bg-slate-100/90 p-1 sm:self-auto"
            role="group"
            aria-label="Choisir l'appareil pour les mesures PageSpeed"
          >
            <button
              type="button"
              onClick={() => handleSelectDevice('mobile')}
              aria-pressed={device === 'mobile'}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                device === 'mobile'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mobile 4G</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectDevice('desktop')}
              aria-pressed={device === 'desktop'}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                device === 'desktop'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Desktop</span>
            </button>
          </div>
        </div>

        {isFetchingCurrent ? (
          <div
            className="mt-8 flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 py-12 text-sm text-slate-600"
            role="status"
          >
            <Loader2 className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
            <span className="font-medium text-slate-800">
              Interrogation de l&apos;API Google PageSpeed Insights (strategy={device})…
            </span>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="flex justify-center lg:col-span-4 lg:border-r lg:border-slate-200/80 lg:pr-8">
              <ScoreRing
                score={profile.performanceScore}
                label="Performance PageSpeed"
                size="lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-3 sm:gap-6 lg:col-span-8">
              <ScoreRing
                score={profile.accessibilityScore}
                label="Accessibilité"
                size="sm"
              />
              <ScoreRing
                score={profile.bestPracticesScore}
                label="Bonnes pratiques"
                size="sm"
              />
              <ScoreRing
                score={profile.seoTechnicalScore}
                label="SEO technique"
                size="sm"
              />
            </div>
          </div>
        )}
      </div>

      {/* Modern Core Web Vitals KPI Cards: LCP, CLS, INP */}
      <div className="bg-slate-50/45 p-6 lg:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-950">
              Core Web Vitals — LCP, CLS et INP ({device === 'mobile' ? 'Mobile' : 'Desktop'})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Indicateurs officiels Google Page Experience · {originLabel}
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Bon
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              À améliorer
            </span>
            <span className="inline-flex items-center gap-1 text-red-700">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Lent
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {coreVitals.map((vital) => {
            const meta = VITAL_STATUS[vital.status];
            const StatusIcon = meta.Icon;
            const MetricIcon = VITAL_METRIC_ICON[vital.id] ?? Clock;
            const gauge =
              vital.id === 'LCP' || vital.id === 'CLS' || vital.id === 'INP'
                ? CORE_VITAL_GAUGE[vital.id]
                : null;
            const goodPct = gauge ? Math.round((gauge.goodMax / gauge.scaleMax) * 100) : 45;
            const needsPct = gauge
              ? Math.round(((gauge.needsMax - gauge.goodMax) / gauge.scaleMax) * 100)
              : 30;
            const slowPct = Math.max(5, 100 - goodPct - needsPct);
            const markerPct = computeMarkerPercent(vital);

            return (
              <div
                key={vital.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 hover:border-slate-300/90 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${meta.iconBgClass}`}
                      >
                        <MetricIcon className={`h-4 w-4 ${meta.iconColorClass}`} />
                      </span>
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-bold tracking-tight text-slate-900">
                          {vital.id}
                        </p>
                        <p className="truncate text-xs text-slate-500">{vital.name}</p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-xs font-semibold ${meta.textClass}`}
                    >
                      <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </span>
                  </div>

                  <p className="mt-4 font-mono text-3xl font-bold tracking-tight tabular-nums text-slate-950">
                    {vital.valueDisplay}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {vital.description}
                  </p>
                </div>

                {gauge && (
                  <div className="mt-5 border-t border-slate-100 pt-3.5">
                    <div
                      className="relative flex h-2 w-full overflow-hidden rounded-full bg-slate-100"
                      aria-hidden="true"
                    >
                      <div style={{ width: `${goodPct}%` }} className="bg-emerald-500" />
                      <div style={{ width: `${needsPct}%` }} className="bg-amber-400" />
                      <div style={{ width: `${slowPct}%` }} className="bg-red-500" />
                    </div>
                    <div className="relative h-3.5" aria-hidden="true">
                      <span
                        style={{ left: `calc(${markerPct}% - 5px)` }}
                        className={`absolute top-1 h-2.5 w-2.5 rounded-full border-2 border-white shadow-xs ${meta.barDotClass}`}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {gauge.scaleHint}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Secondary Loading KPI Cards: FCP & TTFB */}
        {secondaryVitals.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {secondaryVitals.map((vital) => {
              const meta = VITAL_STATUS[vital.status];
              const StatusIcon = meta.Icon;
              const MetricIcon = VITAL_METRIC_ICON[vital.id] ?? Server;
              return (
                <div
                  key={vital.id}
                  className="flex items-center justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${meta.iconBgClass}`}
                    >
                      <MetricIcon className={`h-4 w-4 ${meta.iconColorClass}`} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {vital.id} · {vital.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {vital.thresholdLabel}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xl font-bold tabular-nums text-slate-950">
                      {vital.valueDisplay}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.textClass}`}
                    >
                      <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {meta.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Optimization Opportunities Table */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-950">
            Opportunités d&apos;accélération prioritaires
          </h3>
          <p className="text-xs text-slate-500 tabular-nums">
            {profile.opportunities.length} optimisations identifiées
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 text-xs font-semibold text-slate-500">
                <th scope="col" className="py-3 pr-4">
                  Opportunité
                </th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap">
                  Priorité
                </th>
                <th scope="col" className="py-3 pl-4 text-right whitespace-nowrap">
                  Gain estimé
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {profile.opportunities.map((opp) => {
                const priorityClass =
                  opp.priority === 'Haute'
                    ? 'text-red-700'
                    : opp.priority === 'Moyenne'
                      ? 'text-amber-700'
                      : 'text-slate-600';

                return (
                  <tr key={opp.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="py-3.5 pr-4 align-top">
                      <p className="font-semibold text-slate-950">{opp.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{opp.detail}</p>
                    </td>
                    <td
                      className={`py-3.5 px-4 align-top text-xs font-semibold whitespace-nowrap ${priorityClass}`}
                    >
                      {opp.priority}
                    </td>
                    <td className="py-3.5 pl-4 align-top text-right font-mono text-sm font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                      {opp.savingsDisplay}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
