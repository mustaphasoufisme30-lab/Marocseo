import { ArrowRight, CheckCircle2, Crown, Globe, Loader2, Lock, X } from 'lucide-react';
import { type FormEvent, type RefObject, useEffect, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { PRESET_STORES } from '../utils/auditEngine';

interface AuditSearchSectionProps {
  inputUrl: string;
  errorMessage: string | null;
  isAuditing: boolean;
  isPro: boolean;
  currentDomain: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onInputChange: (value: string) => void;
  onSubmitAudit: (e: FormEvent) => void;
  onSelectPreset: (url: string) => void;
  onOpenPaywall: () => void;
}

export function AuditSearchSection({
  inputUrl,
  errorMessage,
  isAuditing,
  isPro,
  currentDomain,
  inputRef,
  onInputChange,
  onSubmitAudit,
  onSelectPreset,
  onOpenPaywall,
}: AuditSearchSectionProps) {
  const { t } = useLanguage();
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  useEffect(() => {
    if (!isAuditing) {
      setActiveStepIdx(0);
      return;
    }

    setActiveStepIdx(0);
    const t1 = window.setTimeout(() => setActiveStepIdx(1), 900);
    const t2 = window.setTimeout(() => setActiveStepIdx(2), 2300);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isAuditing]);

  const progressSteps = t.hero.progressSteps;
  const progressPct = activeStepIdx === 0 ? 32 : activeStepIdx === 1 ? 68 : 92;
  const isSubmitDisabled = !isPro || isAuditing;

  return (
    <section
      id="top"
      aria-labelledby="audit-hero-heading"
      className="saas-hero-backdrop border-b border-slate-200/80"
    >
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="text-center">
          <h1
            id="audit-hero-heading"
            className="mx-auto max-w-3xl font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.18] [text-wrap:balance]"
          >
            {t.hero.titlePrefix}
            <span className="text-emerald-700">
              <span className="whitespace-nowrap">{t.hero.titleHighlightMain}</span>
              {t.hero.titleHighlightSuffix}
            </span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-[17px]">
            {t.hero.subtitle}
          </p>
        </div>

        <form onSubmit={onSubmitAudit} noValidate className="mx-auto mt-8 max-w-3xl">
          <label htmlFor="store-url-input" className="sr-only">
            {t.hero.inputLabel}
          </label>

          {/* Elevated SaaS Search Bar with Luminous Emerald Focus Glow */}
          <div
            className={`flex flex-col gap-2 rounded-2xl border bg-white p-2 shadow-[0_8px_30px_rgba(15,23,42,0.06)] transition-all duration-200 sm:flex-row sm:items-center ${
              errorMessage
                ? 'border-red-400 ring-4 ring-red-500/10'
                : 'border-slate-200/90 hover:border-slate-300 focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-500/15'
            }`}
          >
            <div dir="ltr" className="relative flex-1">
              <Globe
                className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                id="store-url-input"
                name="storeUrl"
                type="url"
                inputMode="url"
                autoComplete="url"
                dir="ltr"
                placeholder={t.hero.inputPlaceholder}
                value={inputUrl}
                onChange={(e) => onInputChange(e.target.value)}
                aria-invalid={errorMessage ? 'true' : 'false'}
                aria-describedby={
                  errorMessage
                    ? 'store-url-error'
                    : !isPro
                      ? 'pro-audit-lock-hint'
                      : undefined
                }
                className="h-12 w-full rounded-xl bg-transparent pl-11 pr-10 text-left font-mono text-sm text-slate-950 placeholder:font-sans placeholder:text-slate-400 focus:outline-none sm:h-[50px] sm:text-[15px]"
              />
              {inputUrl.trim().length > 0 && !isAuditing && (
                <button
                  type="button"
                  data-testid="clear-domain-input-btn"
                  aria-label={t.hero.clearUrlAria}
                  title={t.hero.clearUrlAria}
                  onClick={() => {
                    onInputChange('');
                    inputRef.current?.focus();
                  }}
                  className="absolute top-1/2 right-2 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="submit"
              data-testid="launch-audit-btn"
              disabled={isSubmitDisabled}
              aria-disabled={isSubmitDisabled}
              title={!isPro ? t.hero.proLockedHint : undefined}
              className={`inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold transition-all duration-150 whitespace-nowrap shrink-0 sm:h-[50px] sm:px-7 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                !isPro
                  ? 'cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 shadow-none'
                  : 'cursor-pointer bg-emerald-600 text-white shadow-sm shadow-emerald-600/25 hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80'
              }`}
            >
              {isAuditing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{t.hero.auditingButton}</span>
                </>
              ) : !isPro ? (
                <>
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.hero.submitButton}</span>
                </>
              ) : (
                <>
                  <span>{t.hero.submitButton}</span>
                  <ArrowRight
                    className="h-4 w-4 rtl:rotate-180"
                    aria-hidden="true"
                  />
                </>
              )}
            </button>
          </div>

          {!isPro && (
            <div
              id="pro-audit-lock-hint"
              data-testid="pro-locked-banner"
              className="mt-3 flex flex-col items-start justify-between gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/80 px-4 py-3 text-start sm:flex-row sm:items-center"
            >
              <p className="flex items-start gap-2 text-xs leading-relaxed font-medium text-amber-950 sm:items-center sm:text-[13px]">
                <Lock
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 sm:mt-0"
                  aria-hidden="true"
                />
                <span>{t.hero.proLockedHint}</span>
              </p>
              <button
                type="button"
                data-testid="hero-activate-pro-btn"
                onClick={onOpenPaywall}
                className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-2xs transition-colors hover:bg-amber-400 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
              >
                <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.hero.proUnlockCta}</span>
              </button>
            </div>
          )}

          {errorMessage && (
            <p
              id="store-url-error"
              role="alert"
              className="mt-2.5 ps-2 text-start text-sm font-medium text-red-700"
            >
              {errorMessage}
            </p>
          )}

          {/* Animated Step-by-Step Progress Bar during Live Audit */}
          {isAuditing && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 rounded-xl border border-emerald-200/80 bg-white/95 p-4 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>{progressSteps[activeStepIdx]}…</span>
                </span>
                <span className="font-mono tabular-nums text-emerald-700">
                  {t.hero.stepCounter(activeStepIdx + 1, progressSteps.length)}
                </span>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-all duration-500 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {progressSteps.map((step, idx) => {
                  const isDone = idx < activeStepIdx;
                  const isCurrent = idx === activeStepIdx;
                  return (
                    <div
                      key={step}
                      className={`flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                        isDone
                          ? 'text-emerald-700'
                          : isCurrent
                            ? 'text-slate-900'
                            : 'text-slate-400'
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                      ) : isCurrent ? (
                        <Loader2
                          className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-slate-300"
                        />
                      )}
                      <span className="truncate">{step}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quiet Unboxed Metadata & Test Store Shortcut */}
          <div className="mt-5 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 sm:flex-row sm:flex-wrap sm:gap-x-4">
            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
              <span>{t.hero.capCurrency}</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{t.hero.capBilingual}</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{t.hero.capMobile}</span>
            </div>

            <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
              |
            </span>

            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
              <span>{t.hero.testStoreLabel}</span>
              {PRESET_STORES.map((store, index) => {
                const isCurrent = store.domain === currentDomain;
                return (
                  <span key={store.domain} className="inline-flex items-center gap-2">
                    {index > 0 && (
                      <span className="hidden sm:inline" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      dir="ltr"
                      onClick={() => onSelectPreset(store.url)}
                      className={`cursor-pointer font-mono transition-colors underline-offset-4 hover:text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        isCurrent
                          ? 'font-semibold text-emerald-700 underline'
                          : 'font-medium text-slate-700'
                      }`}
                    >
                      {store.label}
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
