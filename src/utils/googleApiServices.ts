import type {
  DeviceStrategy,
  PageSpeedProfile,
  SpeedOpportunity,
  WebVitalMetric,
} from '../types/audit';
import { classifyVitalStatus, generateAuditReport } from './auditEngine';
import {
  hasGscOAuthClientId,
  hasPageSpeedApiKey,
  loadGoogleApiCredentials,
  type StorageLike,
} from './googleApiConfig';

export type MissingCredentialType = 'pagespeed' | 'gsc';

export interface PageSpeedFetchSuccess {
  ok: true;
  source: 'live' | 'fallback';
  pageSpeed: Record<DeviceStrategy, PageSpeedProfile>;
  notice?: string;
}

export interface PageSpeedFetchMissingKey {
  ok: false;
  missingCredential: 'pagespeed';
  error: string;
}

export type PageSpeedFetchResult = PageSpeedFetchSuccess | PageSpeedFetchMissingKey;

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

interface PsiAuditNode {
  numericValue?: number;
  title?: string;
  description?: string;
  details?: {
    overallSavingsMs?: number;
  };
}

interface PsiResponsePayload {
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

export function parsePageSpeedResponse(
  payload: PsiResponsePayload,
  fallbackProfile: PageSpeedProfile,
): PageSpeedProfile {
  const categories = payload.lighthouseResult?.categories;
  const audits = payload.lighthouseResult?.audits;

  if (!categories || !audits) {
    return fallbackProfile;
  }

  const lcpMs = audits['largest-contentful-paint']?.numericValue;
  const inpMs =
    audits['interaction-to-next-paint']?.numericValue ??
    audits['max-potential-fid']?.numericValue;
  const clsVal = audits['cumulative-layout-shift']?.numericValue;
  const fcpMs = audits['first-contentful-paint']?.numericValue;
  const ttfbMs = audits['server-response-time']?.numericValue;

  const lcpSec =
    typeof lcpMs === 'number' ? Number((lcpMs / 1000).toFixed(1)) : fallbackProfile.vitals[0].numericValue;
  const inpFinal =
    typeof inpMs === 'number' ? Math.round(inpMs) : fallbackProfile.vitals[1].numericValue;
  const clsFinal =
    typeof clsVal === 'number' ? Number(clsVal.toFixed(2)) : fallbackProfile.vitals[2].numericValue;
  const fcpSec =
    typeof fcpMs === 'number' ? Number((fcpMs / 1000).toFixed(1)) : fallbackProfile.vitals[3].numericValue;
  const ttfbFinal =
    typeof ttfbMs === 'number' ? Math.round(ttfbMs) : fallbackProfile.vitals[4].numericValue;

  const vitals: WebVitalMetric[] = [
    {
      ...fallbackProfile.vitals[0],
      valueDisplay: `${lcpSec.toFixed(1)} s`,
      numericValue: lcpSec,
      status: classifyVitalStatus('LCP', lcpSec),
    },
    {
      ...fallbackProfile.vitals[1],
      valueDisplay: `${inpFinal} ms`,
      numericValue: inpFinal,
      status: classifyVitalStatus('INP', inpFinal),
    },
    {
      ...fallbackProfile.vitals[2],
      valueDisplay: clsFinal.toFixed(2),
      numericValue: clsFinal,
      status: classifyVitalStatus('CLS', clsFinal),
    },
    {
      ...fallbackProfile.vitals[3],
      valueDisplay: `${fcpSec.toFixed(1)} s`,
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

  const liveOpportunities: SpeedOpportunity[] = Object.entries(audits)
    .filter(([, node]) => typeof node.details?.overallSavingsMs === 'number' && node.details.overallSavingsMs >= 100)
    .sort(([, a], [, b]) => (b.details?.overallSavingsMs ?? 0) - (a.details?.overallSavingsMs ?? 0))
    .slice(0, 4)
    .map(([id, node]) => {
      const savingsMs = Math.round(node.details?.overallSavingsMs ?? 0);
      const savingsDisplay =
        savingsMs >= 1000 ? `-${(savingsMs / 1000).toFixed(2).replace('.', ',')} s` : `-${savingsMs} ms`;
      const priority: SpeedOpportunity['priority'] =
        savingsMs >= 700 ? 'Haute' : savingsMs >= 300 ? 'Moyenne' : 'Basse';
      return {
        id,
        title: node.title ?? id,
        savingsDisplay,
        savingsMs,
        priority,
        detail: (node.description ?? '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 180),
      };
    });

  return {
    performanceScore: toScore100(categories.performance?.score, fallbackProfile.performanceScore),
    accessibilityScore: toScore100(categories.accessibility?.score, fallbackProfile.accessibilityScore),
    bestPracticesScore: toScore100(categories['best-practices']?.score, fallbackProfile.bestPracticesScore),
    seoTechnicalScore: toScore100(categories.seo?.score, fallbackProfile.seoTechnicalScore),
    vitals,
    opportunities: liveOpportunities.length > 0 ? liveOpportunities : fallbackProfile.opportunities,
  };
}

export async function fetchPageSpeedInsights(
  normalizedUrl: string,
  options?: {
    storage?: StorageLike | null;
    fetchImpl?: typeof fetch;
  },
): Promise<PageSpeedFetchResult> {
  const credentials = loadGoogleApiCredentials(options?.storage);

  if (!hasPageSpeedApiKey(credentials)) {
    return {
      ok: false,
      missingCredential: 'pagespeed',
      error:
        "Clé API PageSpeed Insights manquante. Veuillez saisir votre clé API Google (AIza...) dans la configuration pour lancer l'audit.",
    };
  }

  const fallbackReport = generateAuditReport(normalizedUrl);
  const fetcher = options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);

  if (!fetcher) {
    return {
      ok: true,
      source: 'fallback',
      pageSpeed: fallbackReport.pageSpeed,
      notice:
        "Clé API lue depuis localStorage · Mode local utilisé (API réseau indisponible).",
    };
  }

  const buildEndpoint = (strategy: DeviceStrategy) => {
    const params = new URLSearchParams({
      url: normalizedUrl,
      key: credentials.pageSpeedApiKey,
      strategy,
      locale: 'fr',
    });
    params.append('category', 'performance');
    params.append('category', 'accessibility');
    params.append('category', 'best-practices');
    params.append('category', 'seo');
    return `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const [mobileRes, desktopRes] = await Promise.all([
      fetcher(buildEndpoint('mobile'), { signal: controller.signal }),
      fetcher(buildEndpoint('desktop'), { signal: controller.signal }),
    ]);

    clearTimeout(timeoutId);

    if (!mobileRes.ok || !desktopRes.ok) {
      return {
        ok: true,
        source: 'fallback',
        pageSpeed: fallbackReport.pageSpeed,
        notice:
          "Clé API PageSpeed lue depuis localStorage · Données de démonstration affichées (vérifiez la validité ou le quota de votre clé Google).",
      };
    }

    const [mobileJson, desktopJson] = (await Promise.all([
      mobileRes.json(),
      desktopRes.json(),
    ])) as [PsiResponsePayload, PsiResponsePayload];

    return {
      ok: true,
      source: 'live',
      pageSpeed: {
        mobile: parsePageSpeedResponse(mobileJson, fallbackReport.pageSpeed.mobile),
        desktop: parsePageSpeedResponse(desktopJson, fallbackReport.pageSpeed.desktop),
      },
      notice: 'Mesures PageSpeed Insights chargées en direct via votre clé API Google.',
    };
  } catch {
    clearTimeout(timeoutId);
    return {
      ok: true,
      source: 'fallback',
      pageSpeed: fallbackReport.pageSpeed,
      notice:
        "Clé API PageSpeed lue depuis localStorage · Données de démonstration affichées (appel réseau Google PageSpeed inaccessible).",
    };
  }
}

export function initiateGoogleSearchConsoleAuth(
  storage?: StorageLike | null,
): GscAuthInitResult {
  const credentials = loadGoogleApiCredentials(storage);

  if (!hasGscOAuthClientId(credentials)) {
    return {
      ok: false,
      missingCredential: 'gsc',
      error:
        "ID Client OAuth 2.0 manquant. Veuillez configurer votre identifiant Google (...apps.googleusercontent.com) dans les paramètres avant de connecter Search Console.",
    };
  }

  return {
    ok: true,
    clientId: credentials.gscOAuthClientId,
    oauthScope: 'https://www.googleapis.com/auth/webmasters.readonly',
  };
}
