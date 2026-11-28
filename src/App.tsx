import {
  Check,
  FileDown,
  Gauge,
  LineChart,
  ShieldCheck,
} from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AuditSearchSection } from './components/AuditSearchSection';
import { AuditSkeleton } from './components/AuditSkeleton';
import { GscConnectModal } from './components/GscConnectModal';
import { Header } from './components/Header';
import { PageSpeedTab } from './components/PageSpeedTab';
import { SearchConsoleTab } from './components/SearchConsoleTab';
import { SeoEcommerceTab } from './components/SeoEcommerceTab';
import type {
  AuditReport,
  AuditTabId,
  SimulatedGscProperty,
} from './types/audit';
import {
  generateAuditReport,
  PRESET_STORES,
  validateAndNormalizeUrl,
} from './utils/auditEngine';
import { downloadAuditPdfReport } from './utils/pdfExport';

const DEFAULT_URL = PRESET_STORES[0].url;

export default function App() {
  const [inputUrl, setInputUrl] = useState<string>(DEFAULT_URL);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isAuditing, setIsAuditing] = useState<boolean>(false);
  const [report, setReport] = useState<AuditReport>(() =>
    generateAuditReport(DEFAULT_URL),
  );
  const [activeTab, setActiveTab] = useState<AuditTabId>('seo');
  const [connectedProperty, setConnectedProperty] =
    useState<SimulatedGscProperty | null>(null);
  const [isGscModalOpen, setIsGscModalOpen] = useState<boolean>(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);
  const auditTimerRef = useRef<number | null>(null);
  const pdfTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (auditTimerRef.current !== null) window.clearTimeout(auditTimerRef.current);
      if (pdfTimerRef.current !== null) window.clearTimeout(pdfTimerRef.current);
    };
  }, []);

  const runAuditForUrl = (rawUrl: string) => {
    const validation = validateAndNormalizeUrl(rawUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      setUrlError(validation.error ?? 'URL invalide.');
      return;
    }

    setUrlError(null);
    setPdfNotice(null);
    setInputUrl(validation.normalizedUrl);
    setIsAuditing(true);

    if (auditTimerRef.current !== null) {
      window.clearTimeout(auditTimerRef.current);
    }

    auditTimerRef.current = window.setTimeout(() => {
      const nextReport = generateAuditReport(validation.normalizedUrl!);
      setReport(nextReport);
      setIsAuditing(false);
    }, 380);
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    runAuditForUrl(inputUrl);
  };

  const handleSelectPreset = (presetUrl: string) => {
    setInputUrl(presetUrl);
    runAuditForUrl(presetUrl);
  };

  const handleNavigateTab = (tab: AuditTabId) => {
    setActiveTab(tab);
    resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleFocusSearch = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    searchInputRef.current?.focus();
  };

  const handleConnectGsc = (property: SimulatedGscProperty) => {
    setConnectedProperty(property);
    if (property.displayDomain !== report.domain) {
      const targetUrl = `https://www.${property.displayDomain}`;
      setInputUrl(targetUrl);
      setUrlError(null);
      setReport(generateAuditReport(targetUrl));
    }
  };

  const handleDownloadPdf = () => {
    const fileName = downloadAuditPdfReport(report, connectedProperty);
    setPdfNotice(`Rapport téléchargé : ${fileName}`);
    if (pdfTimerRef.current !== null) {
      window.clearTimeout(pdfTimerRef.current);
    }
    pdfTimerRef.current = window.setTimeout(() => {
      setPdfNotice(null);
    }, 5000);
  };

  const tabs: Array<{
    id: AuditTabId;
    label: string;
    metricSummary: string;
    Icon: typeof ShieldCheck;
  }> = [
    {
      id: 'seo',
      label: 'Score SEO E-commerce',
      metricSummary: `${report.seoScore}/100`,
      Icon: ShieldCheck,
    },
    {
      id: 'pagespeed',
      label: 'Vitesse (PageSpeed)',
      metricSummary: `${report.pageSpeed.mobile.performanceScore}/100`,
      Icon: Gauge,
    },
    {
      id: 'gsc',
      label: 'Données Search Console',
      metricSummary: connectedProperty ? 'Connecté' : 'Aperçu',
      Icon: LineChart,
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header
        activeTab={activeTab}
        connectedProperty={connectedProperty}
        onNavigateTab={handleNavigateTab}
        onFocusSearch={handleFocusSearch}
        onOpenGscModal={() => setIsGscModalOpen(true)}
      />

      <main className="flex-1">
        <AuditSearchSection
          inputUrl={inputUrl}
          errorMessage={urlError}
          isAuditing={isAuditing}
          currentDomain={report.domain}
          inputRef={searchInputRef}
          onInputChange={(val) => {
            setInputUrl(val);
            if (urlError) setUrlError(null);
          }}
          onSubmitAudit={handleFormSubmit}
          onSelectPreset={handleSelectPreset}
        />

        {/* Results Dashboard Section */}
        <section
          ref={resultsRef}
          aria-labelledby="results-heading"
          className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
        >
          {/* Results Header Row with "Télécharger le rapport PDF" */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <h2
                id="results-heading"
                className="font-display text-xl font-bold tracking-tight text-slate-950 sm:text-2xl truncate"
              >
                {report.storeName}
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <span className="font-mono text-slate-800">{report.url}</span>
                <span aria-hidden="true">·</span>
                <span>{report.marketSummary}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Audité le {report.auditedAtLabel}</span>
              </div>
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:items-end shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isAuditing}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Télécharger le rapport PDF</span>
              </button>
              {pdfNotice && (
                <p
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{pdfNotice}</span>
                </p>
              )}
            </div>
          </div>

          {/* 3-Tab Navigation Bar */}
          <div className="mt-6">
            <div
              role="tablist"
              aria-label="Sections des résultats de l'audit"
              className="flex items-center gap-1 overflow-x-auto border-b border-slate-200"
            >
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                const Icon = tab.Icon;

                return (
                  <button
                    key={tab.id}
                    id={`tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    aria-controls={`panel-${tab.id}`}
                    onClick={() => setActiveTab(tab.id)}
                    className={`group relative inline-flex min-h-12 cursor-pointer items-center gap-2.5 border-b-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-700 ${
                      isSelected
                        ? 'border-emerald-700 text-slate-950'
                        : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-950'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected ? 'text-emerald-700' : 'text-slate-400 group-hover:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isSelected ? 'text-emerald-800' : 'text-slate-400'
                      }`}
                    >
                      {tab.metricSummary}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Container (Single-Elevation Depth) */}
            <div className="mt-6">
              {isAuditing ? (
                <AuditSkeleton />
              ) : (
                <div
                  id={`panel-${activeTab}`}
                  role="tabpanel"
                  aria-labelledby={`tab-${activeTab}`}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {activeTab === 'seo' && <SeoEcommerceTab report={report} />}
                  {activeTab === 'pagespeed' && <PageSpeedTab report={report} />}
                  {activeTab === 'gsc' && (
                    <SearchConsoleTab
                      report={report}
                      connectedProperty={connectedProperty}
                      onOpenGscModal={() => setIsGscModalOpen(true)}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p>MarocSEO Audit · Outil d&apos;audit SEO pour le e-commerce au Maroc</p>
          <p>Données de test simulées · Export PDF local</p>
        </div>
      </footer>

      <GscConnectModal
        isOpen={isGscModalOpen}
        currentDomain={report.domain}
        connectedProperty={connectedProperty}
        onClose={() => setIsGscModalOpen(false)}
        onConnect={handleConnectGsc}
        onDisconnect={() => setConnectedProperty(null)}
      />
    </div>
  );
}
