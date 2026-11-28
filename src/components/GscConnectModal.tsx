import { Check, Link2, ShieldCheck, Unlink, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SimulatedGscProperty } from '../types/audit';
import { SIMULATED_GSC_PROPERTIES } from '../utils/auditEngine';

interface GscConnectModalProps {
  isOpen: boolean;
  currentDomain: string;
  oauthClientId: string;
  connectedProperty: SimulatedGscProperty | null;
  onClose: () => void;
  onConnect: (property: SimulatedGscProperty) => void;
  onDisconnect: () => void;
}

export function GscConnectModal({
  isOpen,
  currentDomain,
  oauthClientId,
  connectedProperty,
  onClose,
  onConnect,
  onDisconnect,
}: GscConnectModalProps) {
  const properties: SimulatedGscProperty[] = SIMULATED_GSC_PROPERTIES.some(
    (p) => p.displayDomain === currentDomain,
  )
    ? SIMULATED_GSC_PROPERTIES
    : [
        {
          id: `prop-${currentDomain}`,
          propertyUri: `sc-domain:${currentDomain}`,
          displayDomain: currentDomain,
          storeName: currentDomain,
          accountEmail: `seo@${currentDomain}`,
          permissionLevel: 'Propriétaire vérifié',
          countryFocus: 'Maroc (MA) · FR / AR',
        },
        ...SIMULATED_GSC_PROPERTIES,
      ];

  const [selectedId, setSelectedId] = useState<string>(
    connectedProperty?.id ?? properties[0].id,
  );

  useEffect(() => {
    if (!isOpen) return;
    if (connectedProperty) {
      setSelectedId(connectedProperty.id);
    } else {
      const matching = properties.find((p) => p.displayDomain === currentDomain);
      setSelectedId(matching?.id ?? properties[0].id);
    }
  }, [isOpen, connectedProperty, currentDomain]);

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

  const chosenProperty = properties.find((p) => p.id === selectedId) ?? properties[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gsc-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div>
            <h2
              id="gsc-modal-title"
              className="font-display text-lg font-bold text-slate-950"
            >
              Connecter Google Search Console
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Sélectionnez une propriété vérifiée pour synchroniser vos données organiques Maroc.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre Google Search Console"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-5">
          <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div className="min-w-0">
              <p>
                ID Client OAuth 2.0 lu depuis localStorage :{' '}
                <span className="break-all font-mono font-medium text-slate-900">
                  {oauthClientId}
                </span>
              </p>
              <p className="mt-0.5 text-slate-500">
                Portée demandée : webmasters.readonly
              </p>
            </div>
          </div>

          <fieldset className="mt-5">
            <legend className="text-xs font-semibold text-slate-700">
              Propriétés Search Console disponibles
            </legend>
            <div className="mt-2.5 divide-y divide-slate-200 rounded-lg border border-slate-200">
              {properties.map((prop) => {
                const isSelected = prop.id === selectedId;
                return (
                  <label
                    key={prop.id}
                    className={`flex cursor-pointer items-start justify-between gap-3 px-4 py-3.5 transition-colors ${
                      isSelected ? 'bg-emerald-50/70' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="gsc-property"
                        value={prop.id}
                        checked={isSelected}
                        onChange={() => setSelectedId(prop.id)}
                        className="mt-1 h-4 w-4 accent-emerald-700"
                      />
                      <div>
                        <p className="font-mono text-sm font-medium text-slate-950">
                          {prop.propertyUri}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {prop.accountEmail} · {prop.permissionLevel} · {prop.countryFocus}
                        </p>
                      </div>
                    </div>
                    {connectedProperty?.id === prop.id && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Actif
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-6 py-4">
          {connectedProperty ? (
            <button
              type="button"
              onClick={() => {
                onDisconnect();
                onClose();
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
            >
              <Unlink className="h-4 w-4" aria-hidden="true" />
              <span>Déconnecter</span>
            </button>
          ) : (
            <span className="text-xs text-slate-500">Connexion locale simulée</span>
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                onConnect(chosenProperty);
                onClose();
              }}
              className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              <span>Autoriser la connexion</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
