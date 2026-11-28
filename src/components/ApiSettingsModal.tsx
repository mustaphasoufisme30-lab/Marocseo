import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type {
  GoogleApiCredentials,
  ServerApiConfigStatus,
} from '../utils/googleApiConfig';
import type { MissingCredentialType } from '../utils/googleApiServices';

interface ApiSettingsModalProps {
  isOpen: boolean;
  credentials: GoogleApiCredentials;
  serverStatus: ServerApiConfigStatus;
  isCheckingServerStatus: boolean;
  alertMessage: string | null;
  focusField: MissingCredentialType | null;
  onClose: () => void;
  onRefreshServerStatus: () => void;
  onSave: (credentials: GoogleApiCredentials) => void;
  onClear: () => void;
}

export function ApiSettingsModal({
  isOpen,
  credentials,
  serverStatus,
  isCheckingServerStatus,
  alertMessage,
  focusField,
  onClose,
  onRefreshServerStatus,
  onSave,
  onClear,
}: ApiSettingsModalProps) {
  const [gscOAuthClientId, setGscOAuthClientId] = useState(
    credentials.gscOAuthClientId,
  );
  const [localFeedback, setLocalFeedback] = useState<string | null>(null);

  const gscInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setGscOAuthClientId(credentials.gscOAuthClientId);
    setLocalFeedback(null);

    const frame = window.requestAnimationFrame(() => {
      if (focusField === 'gsc' && !serverStatus.gscServerClientIdConfigured) {
        gscInputRef.current?.focus();
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [
    isOpen,
    credentials.gscOAuthClientId,
    focusField,
    serverStatus.gscServerClientIdConfigured,
  ]);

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
      gscOAuthClientId: gscOAuthClientId.trim(),
    });
  };

  const handleReset = () => {
    setGscOAuthClientId('');
    onClear();
    setLocalFeedback('Identifiant OAuth local effacé du navigateur.');
  };

  const isGscManagedByServer = serverStatus.gscServerClientIdConfigured;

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
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="api-settings-modal-title"
                className="font-display text-lg font-bold text-slate-950"
              >
                Configuration des API Google
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                La clé PageSpeed Insights est protégée exclusivement côté serveur afin
                qu&apos;aucun visiteur ne puisse la voir ni la copier.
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

            {/* Section 1: Server-side protected PageSpeed Insights API Key */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {serverStatus.pageSpeedServerConfigured ? (
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                      aria-hidden="true"
                    />
                  ) : (
                    <Lock
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-950">
                      Clé API PageSpeed Insights — Protection serveur
                    </p>
                    {serverStatus.pageSpeedServerConfigured ? (
                      <p className="mt-1 text-xs leading-relaxed text-emerald-900">
                        Active et verrouillée côté serveur via{' '}
                        <span className="font-mono font-semibold">PAGESPEED_API_KEY</span>{' '}
                        et le relais <span className="font-mono">/api/pagespeed</span>. Elle
                        n&apos;est jamais envoyée au navigateur, jamais stockée dans le
                        navigateur et impossible à consulter par les utilisateurs.
                      </p>
                    ) : (
                      <div className="mt-1 space-y-2 text-xs leading-relaxed text-slate-700">
                        <p>
                          Pour empêcher tout vol de clé, la saisie dans le navigateur est
                          désactivée. Configurez votre clé uniquement côté serveur :
                        </p>
                        <ol className="list-decimal space-y-1 pl-4 text-slate-600">
                          <li>
                            Sur Vercel (ou dans Secrets), ajoutez la variable{' '}
                            <span className="font-mono font-semibold text-slate-900">
                              PAGESPEED_API_KEY
                            </span>{' '}
                            avec votre clé Google Cloud.
                          </li>
                          <li>
                            Redéployez le site : le serveur relaiera automatiquement les
                            requêtes via <span className="font-mono">/api/pagespeed</span>{' '}
                            sans jamais exposer la clé.
                          </li>
                        </ol>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
                <span
                  className={`text-xs font-semibold ${
                    serverStatus.pageSpeedServerConfigured
                      ? 'text-emerald-800'
                      : 'text-amber-800'
                  }`}
                >
                  {serverStatus.pageSpeedServerConfigured
                    ? 'Statut : Clé verrouillée sur le serveur'
                    : 'Statut : En attente de PAGESPEED_API_KEY sur le serveur'}
                </span>

                <button
                  type="button"
                  onClick={onRefreshServerStatus}
                  disabled={isCheckingServerStatus}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 transition-colors hover:text-slate-950 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isCheckingServerStatus ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Actualiser</span>
                </button>
              </div>
            </div>

            {/* Section 2: Public OAuth 2.0 Client ID for Google Search Console */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="gsc-oauth-client-id-input"
                  className="block text-sm font-semibold text-slate-900"
                >
                  ID Client OAuth 2.0 (Search Console)
                </label>
                <span className="text-[11px] font-medium text-slate-500">
                  Identifiant public (non secret)
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Identifiant client Web Google Cloud permettant à chaque utilisateur de
                connecter son propre compte Search Console.
              </p>

              {isGscManagedByServer ? (
                <div className="mt-2 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    Configuré automatiquement par le serveur via{' '}
                    <span className="font-mono font-semibold">GOOGLE_OAUTH_CLIENT_ID</span>.
                  </span>
                </div>
              ) : (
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
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
            {!isGscManagedByServer ? (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Effacer</span>
              </button>
            ) : (
              <span className="text-xs text-slate-500">Géré côté serveur</span>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                {isGscManagedByServer ? 'Fermer' : 'Annuler'}
              </button>
              {!isGscManagedByServer && (
                <button
                  type="submit"
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>Enregistrer</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
