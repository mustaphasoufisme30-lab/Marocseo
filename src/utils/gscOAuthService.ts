import type {
  GscLiveAnalytics,
  GscLiveQueryRow,
  GscVerifiedSite,
} from '../types/audit';

export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
export const GSC_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/webmasters.readonly';
export const GSC_SITES_ENDPOINT =
  'https://searchconsole.googleapis.com/webmasters/v3/sites';

export interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

export interface GisTokenClientError {
  type?: string;
  message?: string;
}

export interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

export interface GisOAuth2Namespace {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: GisTokenResponse) => void;
    error_callback?: (error: GisTokenClientError) => void;
  }) => GisTokenClient;
  revoke?: (token: string, done?: () => void) => void;
}

export interface GoogleAccountsGlobal {
  accounts?: {
    oauth2?: GisOAuth2Namespace;
  };
}

declare global {
  interface Window {
    google?: GoogleAccountsGlobal;
  }
}

let gisLoadPromise: Promise<void> | null = null;

export const GIS_LOAD_TIMEOUT_MS = 12000;
export const GSC_AUTH_TIMEOUT_MS = 120000;

/**
 * Dynamically injects https://accounts.google.com/gsi/client into document.head
 * once on startup and resolves when google.accounts.oauth2 is ready.
 */
export function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(
      new Error('Google Identity Services nécessite un environnement navigateur.'),
    );
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const doneOk = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const doneErr = (msg: string, scriptEl?: HTMLScriptElement | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      gisLoadPromise = null;
      if (scriptEl && scriptEl.parentNode) {
        scriptEl.parentNode.removeChild(scriptEl);
      }
      reject(new Error(msg));
    };

    const timeoutId = window.setTimeout(() => {
      const staleScript = document.querySelector<HTMLScriptElement>(
        `script[src="${GIS_SCRIPT_SRC}"]`,
      );
      doneErr(
        'Délai dépassé lors du chargement de Google Identity Services. Vérifiez votre connexion ou un bloqueur de scripts.',
        staleScript,
      );
    }, GIS_LOAD_TIMEOUT_MS);

    // Poll briefly in case an existing <script> tag already fired its load event
    pollTimer = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        doneOk();
      }
    }, 100);

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );

    if (existingScript) {
      if (window.google?.accounts?.oauth2) {
        doneOk();
        return;
      }
      existingScript.addEventListener(
        'load',
        () => {
          if (window.google?.accounts?.oauth2) {
            doneOk();
          }
        },
        { once: true },
      );
      existingScript.addEventListener(
        'error',
        () =>
          doneErr(
            'Impossible de charger Google Identity Services (https://accounts.google.com/gsi/client).',
            existingScript,
          ),
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        doneOk();
      }
    };
    script.onerror = () =>
      doneErr(
        'Impossible de charger Google Identity Services (vérifiez votre connexion ou un bloqueur de scripts).',
        script,
      );
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export interface RequestGscTokenOptions {
  oauth2?: GisOAuth2Namespace;
  prompt?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function formatGisCallbackError(response: GisTokenResponse): string {
  const code = (response.error ?? '').toLowerCase();
  const description = (response.error_description ?? '').trim();

  if (code === 'access_denied') {
    return "Accès refusé par Google (Erreur 403 : access_denied). Vérifiez sur Google Cloud Console (OAuth consent screen > Audience) que votre adresse Gmail figure dans les « Utilisateurs test » ou que l'application est publiée en production.";
  }

  if (code === 'invalid_client' || code === 'unauthorized_client') {
    return "ID Client OAuth 2.0 invalide ou origine non autorisée. Ajoutez l'URL exacte de votre site dans « Origines JavaScript autorisées » sur Google Cloud Console.";
  }

  if (code === 'popup_closed_by_user') {
    return 'La fenêtre de connexion Google a été fermée avant la fin de l’authentification.';
  }

  const detail = description || response.error || 'Autorisation refusée par Google.';
  return `Connexion Google Search Console annulée : ${detail}`;
}

/**
 * Initializes google.accounts.oauth2.initTokenClient with the exact Search Console
 * read-only scope and triggers tokenClient.requestAccessToken() synchronously
 * so browser popup blockers preserve the user gesture.
 */
export function requestGscAccessToken(
  clientId: string,
  options?: RequestGscTokenOptions,
): Promise<{ accessToken: string; expiresIn?: number }> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    return Promise.reject(
      new Error(
        "ID Client OAuth 2.0 non configuré sur le serveur (GOOGLE_OAUTH_CLIENT_ID).",
      ),
    );
  }

  const oauth2 =
    options?.oauth2 ??
    (typeof window !== 'undefined' ? window.google?.accounts?.oauth2 : undefined);

  if (!oauth2 || typeof oauth2.initTokenClient !== 'function') {
    return Promise.reject(
      new Error(
        "La bibliothèque Google Identity Services n'est pas encore prête. Patientez un instant puis cliquez à nouveau.",
      ),
    );
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const timeoutMs = options?.timeoutMs ?? GSC_AUTH_TIMEOUT_MS;

    const cleanup = () => {
      clearTimeout(overallTimer);
      if (options?.signal) {
        options.signal.removeEventListener('abort', handleAbort);
      }
    };

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      fn();
    };

    const handleAbort = () => {
      finish(() => reject(new Error('CANCELLED')));
    };

    const overallTimer = setTimeout(() => {
      finish(() =>
        reject(
          new Error(
            "La connexion Google Search Console a expiré. Vérifiez que les fenêtres pop-up sont autorisées pour ce site et que ce domaine est ajouté aux « Origines JavaScript autorisées » dans Google Cloud Console, puis réessayez.",
          ),
        ),
      );
    }, timeoutMs);

    if (options?.signal) {
      if (options.signal.aborted) {
        handleAbort();
        return;
      }
      options.signal.addEventListener('abort', handleAbort, { once: true });
    }

    try {
      const tokenClient = oauth2.initTokenClient({
        client_id: trimmedClientId,
        scope: GSC_OAUTH_SCOPE,
        callback: (response) => {
          if (response.error || !response.access_token) {
            finish(() => reject(new Error(formatGisCallbackError(response))));
            return;
          }
          finish(() =>
            resolve({
              accessToken: response.access_token as string,
              expiresIn: response.expires_in,
            }),
          );
        },
        error_callback: (err) => {
          const msg =
            err?.type === 'popup_closed'
              ? 'La fenêtre de connexion Google a été fermée avant la fin de l’authentification.'
              : err?.type === 'popup_failed_to_open'
                ? 'Le navigateur a bloqué la fenêtre pop-up Google. Autorisez les pop-ups pour ce site puis réessayez.'
                : err?.message || "Erreur lors de l'ouverture de la fenêtre Google OAuth.";
          finish(() => reject(new Error(msg)));
        },
      });

      const promptValue =
        options?.prompt !== undefined ? options.prompt : 'select_account';
      tokenClient.requestAccessToken({ prompt: promptValue });
    } catch (err) {
      finish(() =>
        reject(
          new Error(
            err instanceof Error
              ? err.message
              : "Impossible d'initialiser le client OAuth Google.",
          ),
        ),
      );
    }
  });
}

export function revokeGscAccessToken(
  accessToken: string,
  oauth2?: GisOAuth2Namespace,
): void {
  if (!accessToken) return;
  const api =
    oauth2 ??
    (typeof window !== 'undefined' ? window.google?.accounts?.oauth2 : undefined);
  if (api && typeof api.revoke === 'function') {
    try {
      api.revoke(accessToken, () => {});
    } catch {
      // Ignore revoke errors during client sign-out
    }
  }
}

export function formatGscSiteLabel(siteUrl: string): string {
  if (siteUrl.startsWith('sc-domain:')) {
    return `${siteUrl.slice('sc-domain:'.length)} (Propriété de domaine)`;
  }
  return siteUrl.replace(/\/+$/, '');
}

export function extractDomainFromSiteUrl(siteUrl: string): string {
  if (siteUrl.startsWith('sc-domain:')) {
    return siteUrl.slice('sc-domain:'.length).replace(/^www\./, '').toLowerCase();
  }
  try {
    return new URL(siteUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return siteUrl
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .toLowerCase();
  }
}

export function translatePermissionLevel(level: string): string {
  switch (level) {
    case 'siteOwner':
      return 'Propriétaire';
    case 'siteFullUser':
      return 'Accès complet';
    case 'siteRestrictedUser':
      return 'Accès restreint';
    default:
      return level;
  }
}

interface RawGscSitesResponse {
  siteEntry?: Array<{
    siteUrl?: string;
    permissionLevel?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function formatGscApiHttpError(
  status: number,
  apiMessage: string | undefined,
  fallbackLabel: string,
): Error {
  const msg = (apiMessage ?? '').trim();
  const lower = msg.toLowerCase();

  if (status === 401) {
    return new Error(
      'Votre session Google Search Console a expiré. Veuillez vous reconnecter.',
    );
  }

  if (
    status === 403 &&
    (lower.includes('has not been used') ||
      lower.includes('is disabled') ||
      lower.includes('not been enabled') ||
      lower.includes('accessnotconfigured') ||
      lower.includes('search console api'))
  ) {
    return new Error(
      "L'API Google Search Console n'est pas encore activée dans votre projet Google Cloud. Activez « Google Search Console API » dans APIs & Services > Bibliothèque puis réessayez.",
    );
  }

  if (status === 403) {
    return new Error(
      msg ||
        "Accès refusé à cette propriété Google Search Console. Vérifiez les permissions de votre compte Google.",
    );
  }

  return new Error(msg || `Erreur HTTP ${status} ${fallbackLabel}.`);
}

/**
 * Calls GET https://searchconsole.googleapis.com/webmasters/v3/sites with Authorization: Bearer {access_token}
 * and returns the user's verified Search Console properties.
 */
export async function fetchGscVerifiedSites(
  accessToken: string,
  fetchImpl?: typeof fetch,
): Promise<GscVerifiedSite[]> {
  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new Error('Client HTTP indisponible pour interroger Google Search Console.');
  }

  const res = await fetcher(GSC_SITES_ENDPOINT, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  const payload = (await res.json().catch(() => ({}))) as RawGscSitesResponse;

  if (!res.ok || payload.error) {
    throw formatGscApiHttpError(
      res.status,
      payload.error?.message,
      'lors du chargement des sites Search Console',
    );
  }

  const entries = Array.isArray(payload.siteEntry) ? payload.siteEntry : [];

  return entries
    .filter(
      (item): item is { siteUrl: string; permissionLevel: string } =>
        typeof item.siteUrl === 'string' &&
        item.siteUrl.trim().length > 0 &&
        item.permissionLevel !== 'siteUnverifiedUser',
    )
    .map((item) => ({
      siteUrl: item.siteUrl,
      permissionLevel: item.permissionLevel ?? 'siteOwner',
      displayLabel: formatGscSiteLabel(item.siteUrl),
    }))
    .sort((a, b) => a.displayLabel.localeCompare(b.displayLabel, 'fr'));
}

function toIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLast28DaysRange(now: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const start = new Date(end.getTime() - 28 * 24 * 60 * 60 * 1000);
  return {
    startDate: toIsoDate(start),
    endDate: toIsoDate(end),
  };
}

export function buildGscSearchAnalyticsUrl(siteUrl: string): string {
  return `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
    siteUrl,
  )}/searchAnalytics/query`;
}

interface RawGscAnalyticsResponse {
  rows?: Array<{
    keys?: string[];
    clicks?: number;
    impressions?: number;
    ctr?: number;
    position?: number;
  }>;
  error?: {
    code?: number;
    message?: string;
  };
}

/**
 * Calls POST https://searchconsole.googleapis.com/webmasters/v3/sites/{encodeURIComponent(siteUrl)}/searchAnalytics/query
 * over the last 28 days with dimensions: ["query"] and rowLimit: 10.
 */
export async function fetchGscSearchAnalytics28d(
  accessToken: string,
  siteUrl: string,
  options?: {
    fetchImpl?: typeof fetch;
    now?: Date;
  },
): Promise<GscLiveAnalytics> {
  const fetcher =
    options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new Error('Client HTTP indisponible pour interroger Google Search Console.');
  }

  const { startDate, endDate } = getLast28DaysRange(options?.now);
  const endpoint = buildGscSearchAnalyticsUrl(siteUrl);

  const res = await fetcher(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      startDate,
      endDate,
      dimensions: ['query'],
      rowLimit: 10,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as RawGscAnalyticsResponse;

  if (!res.ok || payload.error) {
    throw formatGscApiHttpError(
      res.status,
      payload.error?.message,
      'lors de la lecture des statistiques Search Console',
    );
  }

  const rawRows = Array.isArray(payload.rows) ? payload.rows : [];
  const topQueries: GscLiveQueryRow[] = rawRows.slice(0, 10).map((row) => {
    const clicks = Math.round(Number(row.clicks ?? 0));
    const impressions = Math.round(Number(row.impressions ?? 0));
    const rawCtr = Number(row.ctr ?? 0);
    const ctrPct = Number((rawCtr * 100).toFixed(2));
    const position = Number(Number(row.position ?? 0).toFixed(1));
    return {
      query: row.keys?.[0] ?? '(requête sans libellé)',
      clicks,
      impressions,
      ctr: ctrPct,
      position,
    };
  });

  const totalClicks = topQueries.reduce((acc, r) => acc + r.clicks, 0);
  const totalImpressions = topQueries.reduce((acc, r) => acc + r.impressions, 0);
  const averageCtr =
    totalImpressions > 0
      ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
      : 0;

  let averagePosition = 0;
  if (topQueries.length > 0) {
    if (totalImpressions > 0) {
      const weighted = topQueries.reduce(
        (acc, r) => acc + r.position * r.impressions,
        0,
      );
      averagePosition = Number((weighted / totalImpressions).toFixed(1));
    } else {
      const sumPos = topQueries.reduce((acc, r) => acc + r.position, 0);
      averagePosition = Number((sumPos / topQueries.length).toFixed(1));
    }
  }

  return {
    siteUrl,
    startDate,
    endDate,
    totalClicks,
    totalImpressions,
    averageCtr,
    averagePosition,
    topQueries,
  };
}
