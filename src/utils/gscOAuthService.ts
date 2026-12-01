import type {
  GscLiveAnalytics,
  GscLiveIssue,
  GscLivePageRow,
  GscLiveQueryPageRow,
  GscLiveQueryRow,
  GscPeriod,
  GscVerifiedSite,
} from '../types/audit';

export const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
export const GSC_OAUTH_SCOPE =
  'https://www.googleapis.com/auth/webmasters.readonly';
export const GSC_SITES_ENDPOINT =
  'https://www.googleapis.com/webmasters/v3/sites';

export class GscApiError extends Error {
  status: number;
  code: string;
  needsReconnect: boolean;

  constructor(
    message: string,
    options?: { status?: number; code?: string; needsReconnect?: boolean },
  ) {
    super(message);
    this.name = 'GscApiError';
    this.status = options?.status ?? 500;
    this.code = options?.code ?? 'GSC_ERROR';
    this.needsReconnect = Boolean(options?.needsReconnect);
  }
}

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
 * read-only scope (`webmasters.readonly`), forces consent prompt so the scope is
 * explicitly granted, and verifies the returned scope before resolving.
 */
export function requestGscAccessToken(
  clientId: string,
  options?: RequestGscTokenOptions,
): Promise<{ accessToken: string; expiresIn?: number }> {
  const trimmedClientId = clientId.trim();
  if (!trimmedClientId) {
    return Promise.reject(
      new Error(
        'ID Client OAuth 2.0 non configuré sur le serveur (GOOGLE_CLIENT_ID).',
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
          const grantedScope = (response.scope ?? '').trim();
          if (
            grantedScope &&
            !grantedScope.includes('webmasters.readonly') &&
            !grantedScope.includes('webmasters')
          ) {
            finish(() =>
              reject(
                new GscApiError(
                  "L'autorisation Google Search Console (webmasters.readonly) n'a pas été cochée lors de la connexion. Cliquez sur « Reconnecter Google » et cochez l'accès en lecture Search Console.",
                  { status: 403, code: 'MISSING_SCOPE', needsReconnect: true },
                ),
              ),
            );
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
        options?.prompt !== undefined ? options.prompt : 'consent';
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
): GscApiError {
  const msg = (apiMessage ?? '').trim();
  const lower = msg.toLowerCase();

  if (status === 401) {
    return new GscApiError(
      msg
        ? `Erreur 401 (Session expirée) : ${msg}`
        : 'Votre session Google Search Console a expiré (HTTP 401). Cliquez sur « Reconnecter Google ».',
      { status: 401, code: 'TOKEN_EXPIRED', needsReconnect: true },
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
    return new GscApiError(
      "Erreur 403 : L'API Google Search Console n'est pas encore activée dans votre projet Google Cloud. Activez « Google Search Console API » dans APIs & Services > Bibliothèque puis reconnectez-vous.",
      { status: 403, code: 'API_DISABLED', needsReconnect: true },
    );
  }

  if (
    status === 403 &&
    (lower.includes('insufficient authentication scopes') ||
      lower.includes('access_token_scope_insufficient') ||
      lower.includes('insufficient_scope'))
  ) {
    return new GscApiError(
      "Autorisation Google Search Console (webmasters.readonly) manquante sur ce jeton. Cliquez sur « Reconnecter Google » et cochez bien la case d'accès Search Console sur l'écran Google.",
      { status: 403, code: 'MISSING_SCOPE', needsReconnect: true },
    );
  }

  if (
    status === 403 &&
    (lower.includes('does not have sufficient permission for site') ||
      lower.includes('sufficient permission for site'))
  ) {
    return new GscApiError(
      "Ce compte Google n'a pas accès à cette propriété dans Google Search Console. Sélectionnez un domaine vérifié dans la liste ou cliquez sur « Changer de compte Google ».",
      { status: 403, code: 'SITE_NOT_VERIFIED', needsReconnect: false },
    );
  }

  if (status === 403) {
    return new GscApiError(
      msg
        ? `Erreur 403 (Accès refusé) : ${msg}. Cliquez sur « Reconnecter Google » en cochant l'accès Search Console ou vérifiez vos droits sur cette propriété.`
        : 'Erreur 403 : Accès refusé par Google Search Console. Cliquez sur « Reconnecter Google » et vérifiez vos permissions.',
      { status: 403, code: 'INSUFFICIENT_PERMISSION', needsReconnect: true },
    );
  }

  return new GscApiError(msg || `Erreur HTTP ${status} ${fallbackLabel}.`, {
    status,
    code: 'UPSTREAM_ERROR',
    needsReconnect: false,
  });
}

/**
 * Calls GET https://www.googleapis.com/webmasters/v3/sites with Authorization: Bearer {access_token}
 * and returns the user's verified Search Console properties.
 */
export async function fetchGscVerifiedSites(
  accessToken: string,
  fetchImpl?: typeof fetch,
): Promise<GscVerifiedSite[]> {
  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new GscApiError(
      'Client HTTP indisponible pour interroger Google Search Console.',
    );
  }

  const res = await fetcher(GSC_SITES_ENDPOINT, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  const payload = (await res.json().catch(() => ({}))) as RawGscSitesResponse;
  console.log('SITES GSC :', payload);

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

export function getDateRangeForPeriod(
  period: GscPeriod = '28d',
  now: Date = new Date(),
): { startDate: string; endDate: string } {
  const days = period === '7d' ? 7 : period === '90d' ? 90 : 28;
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
  return {
    startDate: toIsoDate(start),
    endDate: toIsoDate(end),
  };
}

export function getLast28DaysRange(now: Date = new Date()): {
  startDate: string;
  endDate: string;
} {
  return getDateRangeForPeriod('28d', now);
}

export function buildGscSearchAnalyticsUrl(siteUrl: string): string {
  return `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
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

function aggregateLiveAnalytics(
  siteUrl: string,
  startDate: string,
  endDate: string,
  rawRows: NonNullable<RawGscAnalyticsResponse['rows']>,
): GscLiveAnalytics {
  const queryPageRows: GscLiveQueryPageRow[] = rawRows.slice(0, 50).map((row) => {
    const clicks = Math.round(Number(row.clicks ?? 0));
    const impressions = Math.round(Number(row.impressions ?? 0));
    const ctr = Number((Number(row.ctr ?? 0) * 100).toFixed(2));
    const position = Number(Number(row.position ?? 0).toFixed(1));
    return {
      query: row.keys?.[0] ?? '(requête sans libellé)',
      page: row.keys?.[1] ?? '/',
      clicks,
      impressions,
      ctr,
      position,
    };
  });

  const queryMap = new Map<
    string,
    { clicks: number; impressions: number; weightedPos: number; count: number; rawPos: number }
  >();
  const pageMap = new Map<
    string,
    { clicks: number; impressions: number; weightedPos: number; count: number; rawPos: number }
  >();

  for (const r of queryPageRows) {
    const q = queryMap.get(r.query) ?? {
      clicks: 0,
      impressions: 0,
      weightedPos: 0,
      count: 0,
      rawPos: 0,
    };
    q.clicks += r.clicks;
    q.impressions += r.impressions;
    q.weightedPos += r.position * r.impressions;
    q.rawPos += r.position;
    q.count += 1;
    queryMap.set(r.query, q);

    const p = pageMap.get(r.page) ?? {
      clicks: 0,
      impressions: 0,
      weightedPos: 0,
      count: 0,
      rawPos: 0,
    };
    p.clicks += r.clicks;
    p.impressions += r.impressions;
    p.weightedPos += r.position * r.impressions;
    p.rawPos += r.position;
    p.count += 1;
    pageMap.set(r.page, p);
  }

  const topQueries: GscLiveQueryRow[] = Array.from(queryMap.entries())
    .map(([query, acc]) => ({
      query,
      clicks: acc.clicks,
      impressions: acc.impressions,
      ctr:
        acc.impressions > 0
          ? Number(((acc.clicks / acc.impressions) * 100).toFixed(2))
          : 0,
      position:
        acc.impressions > 0
          ? Number((acc.weightedPos / acc.impressions).toFixed(1))
          : Number((acc.rawPos / Math.max(acc.count, 1)).toFixed(1)),
    }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

  const topPages: GscLivePageRow[] = Array.from(pageMap.entries())
    .map(([page, acc]) => ({
      page,
      clicks: acc.clicks,
      impressions: acc.impressions,
      ctr:
        acc.impressions > 0
          ? Number(((acc.clicks / acc.impressions) * 100).toFixed(2))
          : 0,
      position:
        acc.impressions > 0
          ? Number((acc.weightedPos / acc.impressions).toFixed(1))
          : Number((acc.rawPos / Math.max(acc.count, 1)).toFixed(1)),
    }))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);

  const totalClicks = queryPageRows.reduce((acc, r) => acc + r.clicks, 0);
  const totalImpressions = queryPageRows.reduce((acc, r) => acc + r.impressions, 0);
  const averageCtr =
    totalImpressions > 0
      ? Number(((totalClicks / totalImpressions) * 100).toFixed(2))
      : 0;

  let averagePosition = 0;
  if (queryPageRows.length > 0) {
    if (totalImpressions > 0) {
      const weighted = queryPageRows.reduce(
        (acc, r) => acc + r.position * r.impressions,
        0,
      );
      averagePosition = Number((weighted / totalImpressions).toFixed(1));
    } else {
      const sumPos = queryPageRows.reduce((acc, r) => acc + r.position, 0);
      averagePosition = Number((sumPos / queryPageRows.length).toFixed(1));
    }
  }

  const issues: GscLiveIssue[] = [];
  for (const row of topQueries) {
    if (issues.length >= 6) break;
    if (row.impressions >= 50 && row.clicks === 0) {
      issues.push({
        id: `zero-clicks-${row.query}`,
        type: 'zero_clicks',
        severity: 'critique',
        target: row.query,
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      });
    } else if (row.impressions >= 100 && row.ctr < 2 && row.position <= 10) {
      issues.push({
        id: `low-ctr-${row.query}`,
        type: 'low_ctr',
        severity: 'ameliorer',
        target: row.query,
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      });
    } else if (row.impressions >= 50 && row.position > 10 && row.position <= 20) {
      issues.push({
        id: `page-two-${row.query}`,
        type: 'page_two',
        severity: 'ameliorer',
        target: row.query,
        clicks: row.clicks,
        impressions: row.impressions,
        ctr: row.ctr,
        position: row.position,
      });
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
    topPages,
    queryPageRows,
    issues,
  };
}

/**
 * Calls POST https://www.googleapis.com/webmasters/v3/sites/{encodeURIComponent(siteUrl)}/searchAnalytics/query
 * with dimensions: ["query", "page"] and rowLimit: 50.
 */
export async function fetchGscSearchAnalytics28d(
  accessToken: string,
  siteUrl: string,
  options?: {
    fetchImpl?: typeof fetch;
    now?: Date;
    period?: GscPeriod;
  },
): Promise<GscLiveAnalytics> {
  const fetcher =
    options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new GscApiError(
      'Client HTTP indisponible pour interroger Google Search Console.',
    );
  }

  const { startDate, endDate } = getDateRangeForPeriod(
    options?.period ?? '28d',
    options?.now,
  );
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
      dimensions: ['query', 'page'],
      rowLimit: 50,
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
  return aggregateLiveAnalytics(siteUrl, startDate, endDate, rawRows);
}

// ---------------------------------------------------------------------------
// Server-backed OAuth 2.0 + HttpOnly Cookie Session API helpers (/api/gsc/*)
// ---------------------------------------------------------------------------

export interface GscServerSessionStatus {
  connected: boolean;
  hasRefreshToken: boolean;
  expiresAt?: number;
  scope?: string;
}

export async function fetchGscServerSession(
  fetchImpl?: typeof fetch,
): Promise<GscServerSessionStatus> {
  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) return { connected: false, hasRefreshToken: false };
  try {
    const res = await fetcher('/api/gsc/session', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return { connected: false, hasRefreshToken: false };
    const data = (await res.json()) as Partial<GscServerSessionStatus>;
    return {
      connected: Boolean(data.connected),
      hasRefreshToken: Boolean(data.hasRefreshToken),
      expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : undefined,
      scope: typeof data.scope === 'string' ? data.scope : undefined,
    };
  } catch {
    return { connected: false, hasRefreshToken: false };
  }
}

export async function fetchGscOAuthUrl(
  fetchImplOrOptions?:
    | typeof fetch
    | { fetchImpl?: typeof fetch; selectAccount?: boolean },
): Promise<{ url: string; redirectUri: string }> {
  const fetchImpl =
    typeof fetchImplOrOptions === 'function'
      ? fetchImplOrOptions
      : fetchImplOrOptions?.fetchImpl;
  const selectAccount =
    typeof fetchImplOrOptions === 'object' && fetchImplOrOptions !== null
      ? Boolean(fetchImplOrOptions.selectAccount)
      : false;

  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new GscApiError('Client HTTP indisponible.');
  }
  const endpoint = selectAccount
    ? '/api/gsc/auth-url?select_account=1'
    : '/api/gsc/auth-url';
  const res = await fetcher(endpoint, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    url?: string;
    redirectUri?: string;
    error?: string;
    code?: string;
  };
  if (!res.ok || !data.url) {
    throw new GscApiError(
      data.error || "Impossible d'initialiser la connexion OAuth Google.",
      { status: res.status, code: data.code },
    );
  }
  return { url: data.url, redirectUri: data.redirectUri ?? '' };
}

export async function fetchGscSitesFromServer(options?: {
  accessToken?: string | null;
  fetchImpl?: typeof fetch;
  forceRefresh?: boolean;
}): Promise<GscVerifiedSite[]> {
  const fetcher =
    options?.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new GscApiError('Client HTTP indisponible.');
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options?.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  const endpoint = options?.forceRefresh
    ? `/api/gsc/sites?_ts=${Date.now()}`
    : '/api/gsc/sites';

  const res = await fetcher(endpoint, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as {
    sites?: GscVerifiedSite[];
    siteEntry?: Array<{ siteUrl: string; permissionLevel: string }>;
    error?: string;
    code?: string;
    needsReconnect?: boolean;
  };

  console.log('SITES GSC :', data);

  if (!res.ok) {
    throw new GscApiError(
      data.error || `Erreur HTTP ${res.status} lors du chargement des domaines Search Console.`,
      {
        status: res.status,
        code: data.code,
        needsReconnect:
          data.needsReconnect ?? (res.status === 401 || res.status === 403),
      },
    );
  }

  return Array.isArray(data.sites) ? data.sites : [];
}

export async function fetchGscAnalyticsFromServer(params: {
  siteUrl: string;
  period?: GscPeriod;
  accessToken?: string | null;
  fetchImpl?: typeof fetch;
  now?: Date;
}): Promise<GscLiveAnalytics> {
  const fetcher =
    params.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) {
    throw new GscApiError('Client HTTP indisponible.');
  }

  const { startDate, endDate } = getDateRangeForPeriod(
    params.period ?? '28d',
    params.now,
  );
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }

  const res = await fetcher('/api/gsc/analytics', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers,
    body: JSON.stringify({
      siteUrl: params.siteUrl,
      startDate,
      endDate,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<GscLiveAnalytics> & {
    error?: string;
    code?: string;
    needsReconnect?: boolean;
  };

  if (!res.ok || data.error) {
    throw new GscApiError(
      data.error || `Erreur HTTP ${res.status} lors du chargement des statistiques Search Console.`,
      {
        status: res.status,
        code: data.code,
        needsReconnect:
          data.needsReconnect ?? (res.status === 401 || res.status === 403),
      },
    );
  }

  return {
    siteUrl: data.siteUrl ?? params.siteUrl,
    startDate: data.startDate ?? startDate,
    endDate: data.endDate ?? endDate,
    totalClicks: Number(data.totalClicks ?? 0),
    totalImpressions: Number(data.totalImpressions ?? 0),
    averageCtr: Number(data.averageCtr ?? 0),
    averagePosition: Number(data.averagePosition ?? 0),
    topQueries: Array.isArray(data.topQueries) ? data.topQueries : [],
    topPages: Array.isArray(data.topPages) ? data.topPages : [],
    queryPageRows: Array.isArray(data.queryPageRows) ? data.queryPageRows : [],
    issues: Array.isArray(data.issues) ? data.issues : [],
  };
}

export async function disconnectGscServerSession(
  fetchImpl?: typeof fetch,
): Promise<void> {
  const fetcher = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetcher) return;
  try {
    await fetcher('/api/gsc/disconnect', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Best-effort server logout
  }
}
