import type {
  CheckSeverity,
  DeviceStrategy,
  PageSpeedProfile,
  SpeedOpportunity,
  WebVitalMetric,
} from '../types/audit';
import { classifyVitalStatus, generateAuditReport } from './auditEngine';
import {
  loadGoogleApiCredentials,
  type ServerApiConfigStatus,
  type StorageLike,
} from './googleApiConfig';

export const PAGESPEED_TIMEOUT_MS = 32000;

export type MissingCredentialType = 'pagespeed' | 'gsc';

export interface PageSpeedStrategyResult {
  ok: true;
  strategy: DeviceStrategy;
  source: 'live' | 'error';
  serverKeyMissing?: boolean;
  profile: PageSpeedProfile;
  notice: string;
}

export interface PageSpeedFetchResult {
  ok: true;
  source: 'live' | 'error';
  serverKeyMissing?: boolean;
  pageSpeed: Record<DeviceStrategy, PageSpeedProfile>;
  notice?: string;
}

export interface GscAuthInitSuccess {
  ok: true;
  clientId: string;
  oauthScope: string;
}

export interface GscAuthInitMissingKey {
  ok: false;
  missingCredential: 'gsc';
  error: string;
}

export type GscAuthInitResult = GscAuthInitSuccess | GscAuthInitMissingKey;

interface CruxMetricNode {
  percentile?: number;
  category?: 'FAST' | 'AVERAGE' | 'SLOW' | string;
}

interface PsiAuditNode {
  numericValue?: number;
  title?: string;
  description?: string;
  details?: {
    overallSavingsMs?: number;
  };
}

interface CruxCollection {
  metrics?: {
    LARGEST_CONTENTFUL_PAINT_MS?: CruxMetricNode;
    INTERACTION_TO_NEXT_PAINT?: CruxMetricNode;
    CUMULATIVE_LAYOUT_SHIFT_SCORE?: CruxMetricNode;
    FIRST_CONTENTFUL_PAINT_MS?: CruxMetricNode;
    EXPERIMENTAL_TIME_TO_FIRST_BYTE?: CruxMetricNode;
  };
}

export interface PsiResponsePayload {
  code?: string;
  error?:
    | string
    | {
        code?: number;
        message?: string;
      };
  loadingExperience?: CruxCollection;
  originLoadingExperience?: CruxCollection;
  lighthouseResult?: {
    categories?: {
      performance?: { score?: number };
      accessibility?: { score?: number };
      'best-practices'?: { score?: number };
      seo?: { score?: number };
    };
    audits?: Record<string, PsiAuditNode>;
  };
}

function toScore100(rawScore: number | undefined, fallback: number): number {
  if (typeof rawScore !== 'number' || Number.isNaN(rawScore)) return fallback;
  return Math.max(0, Math.min(100, Math.round(rawScore * 100)));
}

function mapCruxCategory(
  category: string | undefined,
  fallbackStatus: CheckSeverity,
): CheckSeverity {
  if (category === 'FAST') return 'conforme';
  if (category === 'AVERAGE') return 'ameliorer';
  if (category === 'SLOW') return 'critique';
  return fallbackStatus;
}

/**
 * Builds the same-origin server proxy URL for PageSpeed Insights.
 * The Google API key stays strictly on the server (process.env.PAGESPEED_API_KEY)
 * and is never sent to or exposed in the browser.
 */
export function buildPageSpeedProxyUrl(
  normalizedUrl: string,
  strategy: DeviceStrategy = 'mobile',
): string {
  const params = new URLSearchParams({
    url: normalizedUrl,
    strategy,
  });
  return `/api/pagespeed?${params.toString()}`;
}

export async function fetchServerApiConfigStatus(
  fetchImpl?: typeof fetch,
): Promise<ServerApiConfigStatus> {
  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    return {
      pageSpeedServerConfigured: false,
      gscServerClientIdConfigured: false,
      gscServerClientId: '',
    };
  }

  try {
    const res = await fetcher('/api/config-status', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        pageSpeedServerConfigured: false,
        gscServerClientIdConfigured: false,
        gscServerClientId: '',
      };
    }
    const data = (await res.json()) as Partial<ServerApiConfigStatus>;
    return {
      pageSpeedServerConfigured: Boolean(data.pageSpeedServerConfigured),
      gscServerClientIdConfigured: Boolean(data.gscServerClientIdConfigured),
      gscServerClientId:
        typeof data.gscServerClientId === 'string' ? data.gscServerClientId.trim() : '',
    };
  } catch {
    return {
      pageSpeedServerConfigured: false,
      gscServerClientIdConfigured: false,
      gscServerClientId: '',
    };
  }
}

export function parsePageSpeedResponse(
  payload: PsiResponsePayload,
  fallbackProfile: PageSpeedProfile,
): PageSpeedProfile {
  const categories = payload.lighthouseResult?.categories;
  const audits = payload.lighthouseResult?.audits;
  const pageCrux = payload.loadingExperience?.metrics;
  const originCrux = payload.originLoadingExperience?.metrics;
  const crux =
    pageCrux && Object.keys(pageCrux).length > 0 ? pageCrux : originCrux;

  if (!categories && !audits && !crux) {
    return fallbackProfile;
  }

  const hasCruxCore =
    typeof crux?.LARGEST_CONTENTFUL_PAINT_MS?.percentile === 'number' ||
    typeof crux?.INTERACTION_TO_NEXT_PAINT?.percentile === 'number' ||
    typeof crux?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile === 'number';

  const lcpMs =
    crux?.LARGEST_CONTENTFUL_PAINT_MS?.percentile ??
    audits?.['largest-contentful-paint']?.numericValue;
  const lcpSec =
    typeof lcpMs === 'number'
      ? Number((lcpMs / 1000).toFixed(1))
      : fallbackProfile.vitals[0].numericValue;
  const lcpStatus = mapCruxCategory(
    crux?.LARGEST_CONTENTFUL_PAINT_MS?.category,
    classifyVitalStatus('LCP', lcpSec),
  );

  const inpMs =
    crux?.INTERACTION_TO_NEXT_PAINT?.percentile ??
    audits?.['interaction-to-next-paint']?.numericValue ??
    audits?.['max-potential-fid']?.numericValue ??
    audits?.['total-blocking-time']?.numericValue;
  const inpFinal =
    typeof inpMs === 'number' ? Math.round(inpMs) : fallbackProfile.vitals[1].numericValue;
  const inpStatus = mapCruxCategory(
    crux?.INTERACTION_TO_NEXT_PAINT?.category,
    classifyVitalStatus('INP', inpFinal),
  );

  const cruxClsRaw = crux?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile;
  const clsVal =
    typeof cruxClsRaw === 'number'
      ? cruxClsRaw / 100
      : audits?.['cumulative-layout-shift']?.numericValue;
  const clsFinal =
    typeof clsVal === 'number'
      ? Number(clsVal.toFixed(2))
      : fallbackProfile.vitals[2].numericValue;
  const clsStatus = mapCruxCategory(
    crux?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.category,
    classifyVitalStatus('CLS', clsFinal),
  );

  const fcpMs =
    crux?.FIRST_CONTENTFUL_PAINT_MS?.percentile ??
    audits?.['first-contentful-paint']?.numericValue;
  const fcpSec =
    typeof fcpMs === 'number'
      ? Number((fcpMs / 1000).toFixed(1))
      : fallbackProfile.vitals[3].numericValue;

  const ttfbMs =
    crux?.EXPERIMENTAL_TIME_TO_FIRST_BYTE?.percentile ??
    audits?.['server-response-time']?.numericValue;
  const ttfbFinal =
    typeof ttfbMs === 'number' ? Math.round(ttfbMs) : fallbackProfile.vitals[4].numericValue;

  const vitals: WebVitalMetric[] = [
    {
      ...fallbackProfile.vitals[0],
      valueDisplay: `${lcpSec.toFixed(1).replace('.', ',')} s`,
      numericValue: lcpSec,
      status: lcpStatus,
    },
    {
      ...fallbackProfile.vitals[1],
      valueDisplay: `${inpFinal} ms`,
      numericValue: inpFinal,
      status: inpStatus,
    },
    {
      ...fallbackProfile.vitals[2],
      valueDisplay: clsFinal.toFixed(2).replace('.', ','),
      numericValue: clsFinal,
      status: clsStatus,
    },
    {
      ...fallbackProfile.vitals[3],
      valueDisplay: `${fcpSec.toFixed(1).replace('.', ',')} s`,
      numericValue: fcpSec,
      status: classifyVitalStatus('FCP', fcpSec),
    },
    {
      ...fallbackProfile.vitals[4],
      valueDisplay: `${ttfbFinal} ms`,
      numericValue: ttfbFinal,
      status: classifyVitalStatus('TTFB', ttfbFinal),
    },
  ];

  const liveOpportunities: SpeedOpportunity[] = audits
    ? Object.entries(audits)
        .filter(
          ([, node]) =>
            typeof node.details?.overallSavingsMs === 'number' &&
            node.details.overallSavingsMs >= 100,
        )
        .sort(
          ([, a], [, b]) =>
            (b.details?.overallSavingsMs ?? 0) - (a.details?.overallSavingsMs ?? 0),
        )
        .slice(0, 5)
        .map(([id, node]) => {
          const savingsMs = Math.round(node.details?.overallSavingsMs ?? 0);
          const savingsDisplay =
            savingsMs >= 1000
              ? `-${(savingsMs / 1000).toFixed(2).replace('.', ',')} s`
              : `-${savingsMs} ms`;
          const priority: SpeedOpportunity['priority'] =
            savingsMs >= 700 ? 'Haute' : savingsMs >= 300 ? 'Moyenne' : 'Basse';
          return {
            id,
            title: node.title ?? id,
            savingsDisplay,
            savingsMs,
            priority,
            detail: (node.description ?? '')
              .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
              .slice(0, 180),
          };
        })
    : [];

  return {
    performanceScore: toScore100(
      categories?.performance?.score,
      fallbackProfile.performanceScore,
    ),
    accessibilityScore: toScore100(
      categories?.accessibility?.score,
      fallbackProfile.accessibilityScore,
    ),
    bestPracticesScore: toScore100(
      categories?.['best-practices']?.score,
      fallbackProfile.bestPracticesScore,
    ),
    seoTechnicalScore: toScore100(
      categories?.seo?.score,
      fallbackProfile.seoTechnicalScore,
    ),
    vitals,
    opportunities:
      liveOpportunities.length > 0 ? liveOpportunities : fallbackProfile.opportunities,
    source: 'live',
    vitalsOrigin: hasCruxCore ? 'crux' : 'lighthouse',
    apiError: null,
  };
}

function extractPayloadError(payload: PsiResponsePayload, status: number): string {
  if (typeof payload.error === 'string' && payload.error.trim()) {
    return payload.error.trim();
  }
  if (
    payload.error &&
    typeof payload.error === 'object' &&
    typeof payload.error.message === 'string' &&
    payload.error.message.trim()
  ) {
    return payload.error.message.trim();
  }
  return `Erreur HTTP ${status} renvoyée par le relais PageSpeed Insights.`;
}

export async function fetchPageSpeedStrategy(
  normalizedUrl: string,
  strategy: DeviceStrategy = 'mobile',
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<PageSpeedStrategyResult> {
  const fallbackProfile = generateAuditReport(normalizedUrl).pageSpeed[strategy];
  const fetcher = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  const timeoutMs = options?.timeoutMs ?? PAGESPEED_TIMEOUT_MS;

  if (!fetcher) {
    return {
      ok: true,
      strategy,
      source: 'error',
      profile: {
        ...fallbackProfile,
        source: 'error',
        vitalsOrigin: 'demo',
        apiError: 'Client HTTP indisponible pour contacter le relais PageSpeed.',
      },
      notice: 'Impossible de contacter le relais PageSpeed depuis cet environnement.',
    };
  }

  const endpoint = buildPageSpeedProxyUrl(normalizedUrl, strategy);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetcher(endpoint, {
      method: 'GET',
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeoutId);

    const payload = (await res.json().catch(() => ({}))) as PsiResponsePayload;

    if (!res.ok || payload.error) {
      const apiDetail = extractPayloadError(payload, res.status);
      const isServerKeyMissing =
        res.status === 503 || payload.code === 'SERVER_KEY_NOT_CONFIGURED';

      return {
        ok: true,
        strategy,
        source: 'error',
        serverKeyMissing: isServerKeyMissing,
        profile: {
          ...fallbackProfile,
          source: 'error',
          vitalsOrigin: 'demo',
          apiError: apiDetail,
        },
        notice: isServerKeyMissing
          ? 'PageSpeed Insights attend la variable serveur PAGESPEED_API_KEY (audit SEO HTML effectué).'
          : `Erreur PageSpeed Insights (${strategy}) : ${apiDetail}`,
      };
    }

    const parsedProfile = parsePageSpeedResponse(payload, fallbackProfile);
    const strategyLabel =
      strategy === 'mobile' ? 'Mobile (strategy=mobile)' : 'Desktop (strategy=desktop)';

    return {
      ok: true,
      strategy,
      source: 'live',
      profile: parsedProfile,
      notice: `Mesures réelles Google PageSpeed Insights chargées via relais sécurisé en mode ${strategyLabel}.`,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    const apiDetail =
      err instanceof Error && err.name === 'AbortError'
        ? 'Délai dépassé (30 s) lors de l’interrogation de Google PageSpeed Insights.'
        : 'Impossible de joindre le relais serveur PageSpeed Insights.';

    return {
      ok: true,
      strategy,
      source: 'error',
      profile: {
        ...fallbackProfile,
        source: 'error',
        vitalsOrigin: 'demo',
        apiError: apiDetail,
      },
      notice: apiDetail,
    };
  }
}

/**
 * Calls the server-side PageSpeed Insights proxy in Mobile mode by default (strategy=mobile),
 * since Moroccan e-commerce traffic is predominantly mobile. Desktop can be loaded on demand.
 */
export async function fetchPageSpeedInsights(
  normalizedUrl: string,
  options?: {
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<PageSpeedFetchResult> {
  const mobileResult = await fetchPageSpeedStrategy(normalizedUrl, 'mobile', options);
  const fallbackDesktop = generateAuditReport(normalizedUrl).pageSpeed.desktop;

  return {
    ok: true,
    source: mobileResult.source,
    serverKeyMissing: mobileResult.serverKeyMissing,
    pageSpeed: {
      mobile: mobileResult.profile,
      desktop: {
        ...fallbackDesktop,
        source: 'demo',
        vitalsOrigin: 'demo',
        apiError: null,
      },
    },
    notice: mobileResult.notice,
  };
}

export function initiateGoogleSearchConsoleAuth(
  storage?: StorageLike | null,
  serverStatus?: ServerApiConfigStatus | null,
): GscAuthInitResult {
  const serverClientId = serverStatus?.gscServerClientId?.trim() ?? '';
  const credentials = loadGoogleApiCredentials(storage);
  const effectiveClientId = serverClientId || credentials.gscOAuthClientId;

  if (!effectiveClientId) {
    return {
      ok: false,
      missingCredential: 'gsc',
      error:
        "ID Client OAuth 2.0 manquant. Veuillez configurer votre identifiant Google (...apps.googleusercontent.com) dans les paramètres avant de connecter Search Console.",
    };
  }

  return {
    ok: true,
    clientId: effectiveClientId,
    oauthScope: 'https://www.googleapis.com/auth/webmasters.readonly',
  };
}
