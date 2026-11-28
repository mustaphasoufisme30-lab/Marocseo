import { ArrowRight, Globe, Loader2 } from 'lucide-react';
import type { FormEvent, RefObject } from 'react';
import { PRESET_STORES } from '../utils/auditEngine';

interface AuditSearchSectionProps {
  inputUrl: string;
  errorMessage: string | null;
  isAuditing: boolean;
  currentDomain: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onInputChange: (value: string) => void;
  onSubmitAudit: (e: FormEvent) => void;
  onSelectPreset: (url: string) => void;
}

export function AuditSearchSection({
  inputUrl,
  errorMessage,
  isAuditing,
  currentDomain,
  inputRef,
  onInputChange,
  onSubmitAudit,
  onSelectPreset,
}: AuditSearchSectionProps) {
  return (
    <section
      id="top"
      aria-labelledby="audit-hero-heading"
      className="border-b border-slate-200 bg-white"
    >
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <div className="text-center">
          <h1
            id="audit-hero-heading"
            className="mx-auto max-w-2xl font-display text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl [text-wrap:balance]"
          >
            Auditez le SEO de votre boutique e-commerce marocaine
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
            Analysez vos balises produit en MAD, la vitesse mobile sur les réseaux 4G au Maroc et vos performances Google Search Console en un seul tableau de bord.
          </p>
        </div>

        <form onSubmit={onSubmitAudit} noValidate className="mx-auto mt-7 max-w-2xl">
          <label htmlFor="store-url-input" className="sr-only">
            URL de la boutique en ligne à auditer
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Globe
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                id="store-url-input"
                name="storeUrl"
                type="url"
                inputMode="url"
                autoComplete="url"
                placeholder="https://www.votre-boutique.ma"
                value={inputUrl}
                onChange={(e) => onInputChange(e.target.value)}
                aria-invalid={errorMessage ? 'true' : 'false'}
                aria-describedby={errorMessage ? 'store-url-error' : undefined}
                className={`h-12 w-full rounded-lg border bg-white pr-4 pl-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-700/20 ${
                  errorMessage
                    ? 'border-red-500 focus:border-red-600'
                    : 'border-slate-300 focus:border-emerald-700'
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={isAuditing}
              className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-700 px-6 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-75 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              {isAuditing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Analyse en cours…</span>
                </>
              ) : (
                <>
                  <span>Lancer l&apos;audit</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>

          {errorMessage && (
            <p
              id="store-url-error"
              role="alert"
              className="mt-2.5 text-left text-sm font-medium text-red-700"
            >
              {errorMessage}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-slate-500">
            <span>Boutiques de test :</span>
            {PRESET_STORES.map((store, index) => {
              const isCurrent = store.domain === currentDomain;
              return (
                <span key={store.domain} className="inline-flex items-center gap-3">
                  {index > 0 && (
                    <span className="hidden sm:inline" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectPreset(store.url)}
                    className={`cursor-pointer font-mono transition-colors underline-offset-4 hover:text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${
                      isCurrent ? 'font-semibold text-emerald-800 underline' : 'text-slate-700'
                    }`}
                  >
                    {store.label}
                  </button>
                </span>
              );
            })}
          </div>
        </form>
      </div>
    </section>
  );
}
