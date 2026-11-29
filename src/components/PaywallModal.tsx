import {
  AlertCircle,
  Check,
  Crown,
  ExternalLink,
  KeyRound,
  Loader2,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  FREE_AUDIT_LIMIT,
  getSafePayhipCheckoutUrl,
  normalizeLicenseKeyInput,
  PAYHIP_CHECKOUT_URL,
  verifyPayhipLicenseKey,
} from '../utils/proLicense';

interface PaywallModalProps {
  isOpen: boolean;
  reason: 'limit_reached' | 'upgrade_click';
  auditsRemaining: number;
  onClose: () => void;
  onActivated: (licenseKey: string, mode: 'payhip' | 'local-test') => void;
}

const PRO_BENEFITS = [
  {
    title: 'Audits SEO & PageSpeed illimités',
    description:
      'Analysez autant de boutiques e-commerce marocaines que nécessaire, sans plafond ni blocage.',
  },
  {
    title: 'Rapport PDF complet exportable',
    description:
      'Téléchargez des audits structurés prêts à partager avec votre équipe ou vos clients.',
  },
  {
    title: 'Analyse Google Search Console',
    description:
      'Connectez vos propriétés vérifiées pour suivre vos clics, impressions, CTR et meilleurs mots-clés sur 28 jours.',
  },
];

export function PaywallModal({
  isOpen,
  reason,
  auditsRemaining,
  onClose,
  onActivated,
}: PaywallModalProps) {
  const [licenseInput, setLicenseInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorTitle, setErrorTitle] = useState('Clé de licence non reconnue');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMessage(null);
      setErrorTitle('Clé de licence non reconnue');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isVerifying) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isVerifying, onClose]);

  if (!isOpen) return null;

  const checkoutUrl = getSafePayhipCheckoutUrl(PAYHIP_CHECKOUT_URL);

  const handleSubmitLicense = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeLicenseKeyInput(licenseInput);
    if (!cleaned) {
      setErrorTitle('Clé de licence manquante');
      setErrorMessage(
        'Veuillez coller votre clé de licence reçue par e-mail avant de valider.',
      );
      inputRef.current?.focus();
      return;
    }

    if (cleaned !== licenseInput) {
      setLicenseInput(cleaned);
    }

    setIsVerifying(true);
    setErrorMessage(null);

    const result = await verifyPayhipLicenseKey(cleaned);
    setIsVerifying(false);

    if (!result.valid || !result.licenseKey) {
      setErrorTitle(result.errorTitle ?? 'Clé de licence non reconnue');
      setErrorMessage(
        result.error ??
          'Clé de licence invalide. Vérifiez la clé reçue par e-mail puis réessayez.',
      );
      inputRef.current?.focus();
      return;
    }

    setLicenseInput('');
    onActivated(result.licenseKey, result.mode ?? 'payhip');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isVerifying) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="paywall-modal-title"
        className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 pt-6 pb-5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
              <Crown className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
              <span>
                {reason === 'limit_reached'
                  ? `Essai gratuit terminé (${FREE_AUDIT_LIMIT}/${FREE_AUDIT_LIMIT} ${FREE_AUDIT_LIMIT > 1 ? 'audits utilisés' : 'audit utilisé'})`
                  : `Version Pro · ${auditsRemaining}/${FREE_AUDIT_LIMIT} audit${auditsRemaining > 1 ? 's' : ''} gratuit${auditsRemaining > 1 ? 's' : ''} restant${auditsRemaining > 1 ? 's' : ''}`}
              </span>
            </p>
            <h2
              id="paywall-modal-title"
              className="mt-1.5 font-display text-xl font-bold tracking-tight text-slate-950 sm:text-2xl"
              style={{ textWrap: 'balance' }}
            >
              Débloquez MarocSEO Audit Pro
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {reason === 'limit_reached'
                ? FREE_AUDIT_LIMIT > 1
                  ? `Vous avez utilisé vos ${FREE_AUDIT_LIMIT} audits gratuits. Activez votre licence Payhip pour continuer vos analyses en illimité.`
                  : 'Vous avez utilisé votre essai gratuit. Activez votre licence Payhip pour continuer vos analyses en illimité.'
                : 'Passez à la licence Pro pour auditer vos boutiques marocaines sans limite et exporter tous vos rapports.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isVerifying}
            aria-label="Fermer la fenêtre"
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Benefits List & Payhip CTA */}
        <div className="px-6 py-5">
          <ul className="space-y-3" aria-label="Avantages de la Version Pro">
            {PRO_BENEFITS.map((benefit) => (
              <li key={benefit.title} className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {benefit.title}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    {benefit.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          {/* Primary Payhip Checkout Action */}
          <div className="mt-6">
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Crown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Acheter la licence Pro sur Payhip</span>
              <ExternalLink className="h-4 w-4 shrink-0 opacity-85" aria-hidden="true" />
            </a>
            <p className="mt-2 text-center text-xs text-slate-500">
              Paiement sécurisé via Payhip · Clé de licence envoyée instantanément par e-mail
            </p>
          </div>

          {/* License Activation Form */}
          <form
            onSubmit={(e) => void handleSubmitLicense(e)}
            className="mt-6 border-t border-slate-200 pt-5"
            noValidate
          >
            <label
              htmlFor="payhip-license-key-input"
              className="block text-sm font-semibold text-slate-900"
            >
              Collez votre clé de licence reçue par e-mail
            </label>

            <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <KeyRound
                  className={`pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 ${
                    errorMessage ? 'text-red-500' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <input
                  ref={inputRef}
                  id="payhip-license-key-input"
                  type="text"
                  value={licenseInput}
                  onChange={(e) => {
                    setLicenseInput(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  placeholder="Ex. XXXX-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isVerifying}
                  aria-invalid={Boolean(errorMessage)}
                  aria-describedby={errorMessage ? 'payhip-license-error' : undefined}
                  className={`min-h-11 w-full rounded-lg border py-2.5 pr-3.5 pl-10 font-mono text-sm text-slate-950 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-50 ${
                    errorMessage
                      ? 'border-red-400 bg-red-50/40 focus:border-red-600 focus:ring-red-600/20'
                      : 'border-slate-300 bg-white focus:border-emerald-700 focus:ring-emerald-700/20'
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={isVerifying}
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    <span>Vérification…</span>
                  </>
                ) : (
                  <span>Activer la Version Pro</span>
                )}
              </button>
            </div>

            {errorMessage && (
              <div
                id="payhip-license-error"
                role="alert"
                aria-live="assertive"
                className="mt-3 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-red-950">{errorTitle}</p>
                  <p className="mt-0.5 text-red-800">{errorMessage}</p>
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
