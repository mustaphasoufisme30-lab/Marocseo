import type { GscVerifiedSite } from '../types/audit';
import { extractDomainFromSiteUrl, formatGscSiteLabel } from './gscOAuthService';

export type GscPropertyInputType = 'url_prefix' | 'domain';

export type NormalizeGscPropertyResult =
  | {
      valid: true;
      siteUrl: string;
      displayLabel: string;
    }
  | {
      valid: false;
      errorCode: 'empty' | 'invalid_format';
    };

const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

/**
 * Normalizes a user-typed Search Console property into a valid Google Webmasters API v3 siteUrl:
 * - "sc-domain:example.com" -> "sc-domain:example.com"
 * - "https://example.com"   -> "https://example.com/"
 * - "example.com"           -> "https://example.com/" (url_prefix) or "sc-domain:example.com" (domain)
 */
export function normalizeGscPropertyInput(
  rawInput: string,
  propertyType: GscPropertyInputType = 'url_prefix',
): NormalizeGscPropertyResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, errorCode: 'empty' };
  }

  if (/\s/.test(trimmed)) {
    return { valid: false, errorCode: 'invalid_format' };
  }

  // Explicit sc-domain: prefix
  if (/^sc-domain:/i.test(trimmed)) {
    const rawHost = trimmed
      .slice('sc-domain:'.length)
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .trim()
      .toLowerCase();

    if (!HOSTNAME_RE.test(rawHost)) {
      return { valid: false, errorCode: 'invalid_format' };
    }

    const siteUrl = `sc-domain:${rawHost}`;
    return {
      valid: true,
      siteUrl,
      displayLabel: formatGscSiteLabel(siteUrl),
    };
  }

  // Explicit http(s):// URL prefix
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
        !HOSTNAME_RE.test(parsed.hostname)
      ) {
        return { valid: false, errorCode: 'invalid_format' };
      }

      const normalizedPath = parsed.pathname.endsWith('/')
        ? parsed.pathname
        : parsed.pathname === ''
          ? '/'
          : `${parsed.pathname}/`;
      const siteUrl = `${parsed.protocol}//${parsed.host.toLowerCase()}${normalizedPath}`;
      return {
        valid: true,
        siteUrl,
        displayLabel: formatGscSiteLabel(siteUrl),
      };
    } catch {
      return { valid: false, errorCode: 'invalid_format' };
    }
  }

  // Reject unsupported protocols like ftp:// or javascript:
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return { valid: false, errorCode: 'invalid_format' };
  }

  // Bare domain or host/path
  const cleanedHost = trimmed.replace(/\/.*$/, '').toLowerCase();
  if (!HOSTNAME_RE.test(cleanedHost)) {
    return { valid: false, errorCode: 'invalid_format' };
  }

  if (propertyType === 'domain') {
    const domainOnly = cleanedHost.replace(/^www\./, '');
    const siteUrl = `sc-domain:${domainOnly}`;
    return {
      valid: true,
      siteUrl,
      displayLabel: formatGscSiteLabel(siteUrl),
    };
  }

  try {
    const parsed = new URL(`https://${trimmed}`);
    const normalizedPath = parsed.pathname.endsWith('/')
      ? parsed.pathname
      : parsed.pathname === ''
        ? '/'
        : `${parsed.pathname}/`;
    const siteUrl = `https://${parsed.host.toLowerCase()}${normalizedPath}`;
    return {
      valid: true,
      siteUrl,
      displayLabel: formatGscSiteLabel(siteUrl),
    };
  } catch {
    return { valid: false, errorCode: 'invalid_format' };
  }
}

export function findMatchingVerifiedSite(
  existingSites: GscVerifiedSite[],
  requestedSiteUrl: string,
): GscVerifiedSite | null {
  const trimmed = requestedSiteUrl.trim();
  if (!trimmed) return null;

  const exact = existingSites.find((site) => site.siteUrl === trimmed);
  if (exact) return exact;

  const targetHost = extractDomainFromSiteUrl(trimmed);
  if (!targetHost) return null;

  const sameHost = existingSites.filter(
    (site) => extractDomainFromSiteUrl(site.siteUrl) === targetHost,
  );
  if (sameHost.length === 0) return null;

  return (
    sameHost.find((site) => site.siteUrl.startsWith('sc-domain:')) ??
    sameHost.find((site) => site.siteUrl.startsWith('https://')) ??
    sameHost[0]
  );
}

export function addCustomGscSiteToList(
  existingSites: GscVerifiedSite[],
  siteUrl: string,
): GscVerifiedSite[] {
  const normalizedUrl = siteUrl.trim();
  if (!normalizedUrl) return existingSites;
  if (existingSites.some((site) => site.siteUrl === normalizedUrl)) {
    return existingSites;
  }

  const nextSite: GscVerifiedSite = {
    siteUrl: normalizedUrl,
    permissionLevel: 'siteOwner',
    displayLabel: formatGscSiteLabel(normalizedUrl),
  };

  return [...existingSites, nextSite].sort((a, b) =>
    a.displayLabel.localeCompare(b.displayLabel, 'fr'),
  );
}

export interface ReconcileGscSitesResult {
  sites: GscVerifiedSite[];
  addedSiteUrls: string[];
  nextSelectedSiteUrl: string;
}

/**
 * Reconciles a freshly fetched list of Google Search Console properties with
 * previous state, preserving the currently selected domain when still present
 * and detecting any newly added properties since the last fetch.
 */
export function reconcileRefreshedGscSites(params: {
  previousSites: GscVerifiedSite[];
  fetchedSites: GscVerifiedSite[];
  customSites?: GscVerifiedSite[];
  currentSelectedSiteUrl: string;
  preferredDomain?: string;
  preserveCurrentSelection?: boolean;
}): ReconcileGscSitesResult {
  const siteMap = new Map<string, GscVerifiedSite>();

  // Official sites returned by Google take precedence
  for (const site of params.fetchedSites) {
    siteMap.set(site.siteUrl, site);
  }

  // Keep any manually added custom properties that haven't appeared in /sites yet
  for (const custom of params.customSites ?? []) {
    if (!siteMap.has(custom.siteUrl)) {
      siteMap.set(custom.siteUrl, custom);
    }
  }

  const mergedSites = Array.from(siteMap.values()).sort((a, b) =>
    a.displayLabel.localeCompare(b.displayLabel, 'fr'),
  );

  // Detect brand-new properties returned by Google compared to the previous list
  const previousUrlSet = new Set(params.previousSites.map((s) => s.siteUrl));
  const addedSiteUrls =
    params.previousSites.length > 0
      ? params.fetchedSites
          .filter((site) => !previousUrlSet.has(site.siteUrl))
          .map((site) => site.siteUrl)
      : [];

  let nextSelectedSiteUrl = '';

  if (mergedSites.length > 0) {
    const stillHasCurrent =
      Boolean(params.currentSelectedSiteUrl) &&
      mergedSites.some((site) => site.siteUrl === params.currentSelectedSiteUrl);

    if (params.preserveCurrentSelection && stillHasCurrent) {
      nextSelectedSiteUrl = params.currentSelectedSiteUrl;
    } else if (params.preferredDomain) {
      const normalizedPref = params.preferredDomain
        .replace(/^www\./, '')
        .toLowerCase();
      const matched = mergedSites.find(
        (site) => extractDomainFromSiteUrl(site.siteUrl) === normalizedPref,
      );
      nextSelectedSiteUrl = matched?.siteUrl ?? mergedSites[0].siteUrl;
    } else if (stillHasCurrent) {
      nextSelectedSiteUrl = params.currentSelectedSiteUrl;
    } else {
      nextSelectedSiteUrl = mergedSites[0].siteUrl;
    }
  }

  return {
    sites: mergedSites,
    addedSiteUrls,
    nextSelectedSiteUrl,
  };
}
