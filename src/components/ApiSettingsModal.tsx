import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { GoogleApiCredentials } from '../utils/googleApiConfig';
import type { MissingCredentialType } from '../utils/googleApiServices';

interface ApiSettingsModalProps {
  isOpen: boolean;
  credentials: GoogleApiCredentials;
  alertMessage: string | null;
  focusField: MissingCredentialType | null;
  onClose: () => void;
  onSave: (credentials: GoogleApiCredentials) => void;
  onClear: () => void;
}

export function ApiSettingsModal({
  isOpen,
  credentials,
  alertMessage,
  focusField,
  onClose,
  onSave,
  onClear,
}: ApiSettingsModalProps) {
  const [pageSpeedApiKey, setPageSpeedApiKey] = useState(credentials.pageSpeedApiKey);
  const [gscOAuthClientId, setGscOAuthClientId] = useState(credentials.gscOAuthClientId);
  const [showApiKey, setShowApiKey] = useState(false);
  const [localFeedback, setLocalFeedback] = useState<string | null>(null);

  const pageSpeedInputRef = useRef<HTMLInputElement | null>(null);
  const gscInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPageSpeedApiKey(credentials.pageSpeedApiKey);
    setGscOAuthClientId(credentials.gscOAuthClientId);
    setShowApiKey(false);
    setLocalFeedback(null);

    const frame = window.requestAnimationFrame(() => {
      if (focusField === 'gsc') {
        gscInputRef.current?.focus();
      } else if (focusField === 'pagespeed') {
        pageSpeedInputRef.current?.focus();
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, credentials.pageSpeedApiKey, credentials.gscOAuthClientId, focusField]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      pageSpeedApiKey: pageSpeedApiKey.trim(),
      gscOAuthClientId: gscOAuthClientId.trim(),
    });
  };

  const handleReset = () => {
    setPageSpeedApiKey('');
    setGscOAuthClientId('');
    setShowApiKey(false);
    onClear();
    setLocalFeedback('Identifiants effacés du navigateur.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="api-settings-modal-title"
                className="font-display text-lg font-bold text-slate-950"
              >
                Configuration des API Google
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Vos clés sont stockées localement dans le navigateur (localStorage) pour vos appels PageSpeed et Search Console.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la configuration des API Google"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="space-y-5 px-6 py-5">
            {alertMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <p className="leading-snug">{alertMessage}</p>
              </div>
            )}

            {localFeedback && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900"
              >
                {localFeedback}
              </p>
            )}

            {/* Field 1: PageSpeed Insights API Key */}
            <div>
              <label
                htmlFor="pagespeed-api-key-input"
                className="block text-sm font-semibold text-slate-900"
              >
                Clé API PageSpeed Insights
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                Clé Google Cloud activée pour l&apos;API PageSpeed Insights v5.
              </p>
              <div className="relative mt-2">
                <input
                  ref={pageSpeedInputRef}
                  id="pagespeed-api-key-input"
                  name="pageSpeedApiKey"
                  type={showApiKey ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  value={pageSpeedApiKey}
                  onChange={(e) => {
                    setPageSpeedApiKey(e.target.value);
                    if (localFeedback) setLocalFeedback(null);
                  }}
                  placeholder="AIza..."
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-11 pl-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((prev) => !prev)}
                  aria-label={
                    showApiKey
                      ? 'Masquer la clé API PageSpeed Insights'
                      : 'Afficher la clé API PageSpeed Insights'
                  }
                  aria-pressed={showApiKey}
                  className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {/* Field 2: OAuth 2.0 Client ID */}
            <div>
              <label
                htmlFor="gsc-oauth-client-id-input"
                className="block text-sm font-semibold text-slate-900"
              >
                ID Client OAuth 2.0
              </label>
              <p className="mt-0.5 text-xs text-slate-500">
                Identifiant client Web Google Cloud pour la connexion Search Console.
              </p>
              <input
                ref={gscInputRef}
                id="gsc-oauth-client-id-input"
                name="gscOAuthClientId"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={gscOAuthClientId}
                onChange={(e) => {
                  setGscOAuthClientId(e.target.value);
                  if (localFeedback) setLocalFeedback(null);
                }}
                placeholder="...apps.googleusercontent.com"
                className="mt-2 h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Effacer</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Enregistrer les identifiants</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
