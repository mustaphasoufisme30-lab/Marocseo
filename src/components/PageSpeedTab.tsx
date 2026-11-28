import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Monitor,
  Smartphone,
} from 'lucide-react';
import { useState } from 'react';
import type { AuditReport, CheckSeverity, DeviceStrategy } from '../types/audit';
import { ScoreRing } from './ScoreRing';

interface PageSpeedTabProps {
  report: AuditReport;
}

const VITAL_STATUS: Record<
  CheckSeverity,
  { label: string; textClass: string; Icon: typeof CheckCircle2 }
> = {
  conforme: { label: 'Bon', textClass: 'text-emerald-700', Icon: CheckCircle2 },
  ameliorer: { label: 'À améliorer', textClass: 'text-amber-700', Icon: AlertTriangle },
  critique: { label: 'Lent', textClass: 'text-red-700', Icon: AlertCircle },
};

export function PageSpeedTab({ report }: PageSpeedTabProps) {
  const [device, setDevice] = useState<DeviceStrategy>('mobile');
  const profile = report.pageSpeed[device];

  return (
    <div className="divide-y divide-slate-200">
      {/* Device Switcher & Lighthouse Scores */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-950">
              Scores PageSpeed Insights
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              {device === 'mobile'
                ? 'Simulation réseau 4G Maroc (Maroc Telecom / Inwi / Orange) sur smartphone.'
                : 'Simulation connexion Fibre / ADSL Maroc sur ordinateur de bureau.'}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 self-start rounded-lg bg-slate-100 p-1 sm:self-auto"
            role="group"
            aria-label="Choisir l'appareil pour les mesures PageSpeed"
          >
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              aria-pressed={device === 'mobile'}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                device === 'mobile'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mobile (4G Maroc)</span>
            </button>
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              aria-pressed={device === 'desktop'}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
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

        <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
          <ScoreRing score={profile.performanceScore} label="Performance" size="sm" />
          <ScoreRing score={profile.accessibilityScore} label="Accessibilité" size="sm" />
          <ScoreRing score={profile.bestPracticesScore} label="Bonnes pratiques" size="sm" />
          <ScoreRing score={profile.seoTechnicalScore} label="SEO technique" size="sm" />
        </div>
      </div>

      {/* Core Web Vitals Grid */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-slate-950">
            Core Web Vitals ({device === 'mobile' ? 'Mobile' : 'Desktop'})
          </h3>
          <p className="text-xs text-slate-500">
            Seuils Google Page Experience · 75e percentile
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 divide-y divide-slate-200 border-y border-slate-200 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
          {profile.vitals.map((vital) => {
            const meta = VITAL_STATUS[vital.status];
            const Icon = meta.Icon;

            return (
              <div
                key={vital.id}
                className="flex flex-col justify-between py-4 sm:px-4 sm:first:pl-0 lg:first:pl-0 lg:last:pr-0"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {vital.id}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${meta.textClass}`}>
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-950">
                    {vital.valueDisplay}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-700">
                    {vital.name}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-100">
                  <p className="text-xs text-slate-500 tabular-nums">{vital.thresholdLabel}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Optimization Opportunities Table */}
      <div className="p-6 lg:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-base font-semibold text-slate-950">
            Opportunités d&apos;accélération prioritaires
          </h3>
          <p className="text-xs text-slate-500 tabular-nums">
            {profile.opportunities.length} optimisations identifiées
          </p>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th scope="col" className="py-3 pr-4">Opportunité</th>
                <th scope="col" className="py-3 px-4 whitespace-nowrap">Priorité</th>
                <th scope="col" className="py-3 pl-4 text-right whitespace-nowrap">Gain estimé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {profile.opportunities.map((opp) => {
                const priorityClass =
                  opp.priority === 'Haute'
                    ? 'text-red-700'
                    : opp.priority === 'Moyenne'
                      ? 'text-amber-700'
                      : 'text-slate-600';

                return (
                  <tr key={opp.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="py-3.5 pr-4 align-top">
                      <p className="font-medium text-slate-950">{opp.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{opp.detail}</p>
                    </td>
                    <td className={`py-3.5 px-4 align-top text-xs font-semibold whitespace-nowrap ${priorityClass}`}>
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
