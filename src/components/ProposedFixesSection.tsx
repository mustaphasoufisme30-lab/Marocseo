import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  FileDown,
  Info,
  ListChecks,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import type { AuditReport, GscLiveAnalytics } from '../types/audit';
import {
  buildProposedFixes,
  downloadProposedFixesReport,
} from '../utils/proposedFixes';

interface ProposedFixesSectionProps {
  report: AuditReport;
  gscLiveAnalytics?: GscLiveAnalytics | null;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe clipboard permissions
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ProposedFixesSection({
  report,
  gscLiveAnalytics = null,
}: ProposedFixesSectionProps) {
  const { lang, t } = useLanguage();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);

  const fixes = useMemo(
    () => buildProposedFixes(report, gscLiveAnalytics, lang),
    [report, gscLiveAnalytics, lang],
  );

  const handleCopy = async (id: string, text: string) => {
    await copyTextToClipboard(text);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === id ? null : current));
    }, 2200);
  };

  const handleDownloadFixesReport = () => {
    const fileName = downloadProposedFixesReport(report, fixes, lang);
    setDownloadedNotice(t.proposedFixes.reportDownloaded(fileName));
    window.setTimeout(() => {
      setDownloadedNotice(null);
    }, 4500);
  };

  return (
    <section
      aria-labelledby="proposed-fixes-heading"
      data-testid="proposed-fixes-section"
      className="mt-10 space-y-8"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.proposedFixes.eyebrow}</span>
          </div>
          <h3
            id="proposed-fixes-heading"
            className="mt-1 font-display text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl"
          >
            {t.proposedFixes.heading}
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            {t.proposedFixes.subtitle(fixes.length, report.domain)}
          </p>
        </div>

        {downloadedNotice && (
          <p
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700"
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{downloadedNotice}</span>
          </p>
        )}
      </div>

      {/* Problem + Light-Green Proposed Fix Cards */}
      {fixes.length === 0 ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-sm font-medium text-emerald-950">
          {t.proposedFixes.noProblems}
        </div>
      ) : (
        <div className="space-y-4">
          {fixes.map((fix) => {
            const isCopied = copiedId === fix.id;
            return (
              <article
                key={fix.id}
                data-testid="proposed-fix-card"
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
              >
                {/* Detected Problem Strip (Red-accented to contrast with green fix card) */}
                <div className="flex items-start gap-3 border-b border-red-100 bg-red-50/65 px-5 py-3.5 text-start">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-bold text-red-900">
                        {t.proposedFixes.problemLabel}
                      </span>
                      <span className="text-xs font-medium text-red-700/90">
                        · {fix.sourceLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 leading-relaxed text-red-950">
                      {fix.problemText}
                    </p>
                  </div>
                </div>

                {/* Proposed Fix Card (Light Green) */}
                <div className="bg-emerald-50/75 px-5 py-4 text-start">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-emerald-900">
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>{t.proposedFixes.correctionCardTitle}</span>
                    </div>
                    {fix.lengthBadge && (
                      <span
                        dir="ltr"
                        className="font-mono text-xs font-semibold tabular-nums text-emerald-800"
                      >
                        {fix.lengthBadge}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs font-semibold text-emerald-900/85">
                    {t.proposedFixes.correctionLabel}
                  </p>

                  <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap break-words rounded-xl border border-emerald-200/90 bg-white px-4 py-3 font-mono text-xs leading-relaxed text-slate-900 shadow-2xs sm:text-[13px]">
                    <code>{fix.correctionText}</code>
                  </pre>

                  {/* 2 Action Buttons inside every fix card */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="copy-fix-btn"
                      onClick={() => void handleCopy(fix.id, fix.correctionText)}
                      className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold shadow-2xs transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        isCopied
                          ? 'bg-emerald-700 text-white'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700 active:scale-[0.99]'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{t.proposedFixes.copiedButton}</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{t.proposedFixes.copyButton}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="download-fixes-report-btn"
                      onClick={handleDownloadFixesReport}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-950 shadow-2xs transition-colors hover:bg-emerald-100/60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                      <FileDown
                        className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                        aria-hidden="true"
                      />
                      <span>{t.proposedFixes.downloadReportButton}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Bottom Action Plan Section ("Plan d'action") */}
      <div
        data-testid="action-plan-section"
        className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 text-start shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:p-8"
      >
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
          >
            <ListChecks className="h-5 w-5" />
          </span>
          <div>
            <h4 className="font-display text-lg font-extrabold tracking-tight text-slate-950">
              {t.proposedFixes.actionPlanTitle}
            </h4>
            <p className="text-xs text-slate-500">
              {t.proposedFixes.actionPlanSubtitle}
            </p>
          </div>
        </div>

        <ol className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {t.proposedFixes.actionPlanSteps.map((step, index) => (
            <li
              key={step.title}
              className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
            >
              <span className="font-mono text-xs font-bold text-emerald-700">
                {t.proposedFixes.stepLabel(index + 1)}
              </span>
              <p className="mt-1 text-sm font-bold text-slate-950">{step.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {step.detail}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200/90 bg-emerald-50/70 px-4 py-3 text-sm font-medium text-emerald-950">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
            aria-hidden="true"
          />
          <p>{t.proposedFixes.disclaimer}</p>
        </div>
      </div>
    </section>
  );
}
