import type { SeoCrawlStatus } from '../types/audit';

export const SEO_HISTORY_STORAGE_KEY = 'marocseo_seo_score_history';
export const MAX_HISTORY_ENTRIES_PER_DOMAIN = 30;
export const MAX_TRACKED_DOMAINS = 50;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface SeoScoreHistoryEntry {
  id: string;
  domain: string;
  score: number;
  timestampIso: string;
  dateLabel: string;
  timeLabel: string;
  axisLabel: string;
  crawlStatus: SeoCrawlStatus;
}

export interface SeoHistorySummary {
  count: number;
  latestScore: number | null;
  firstScore: number | null;
  delta: number | null;
  bestScore: number | null;
  averageScore: number | null;
}

type SeoHistoryStore = Record<string, SeoScoreHistoryEntry[]>;

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable (private mode or restricted iframe)
  }
  return null;
}

/**
 * Normalizes a full URL or bare hostname into a canonical lowercase domain key
 * (without protocol, "www.", port, or path) so audits of the same store share one timeline.
 */
export function normalizeHistoryDomain(rawDomainOrUrl: string): string {
  const trimmed = rawDomainOrUrl.trim().toLowerCase();
  if (!trimmed) return '';

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProtocol);
    return parsed.hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split(/[/?#:]/)[0]
      .trim()
      .toLowerCase();
  }
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function formatEntryLabels(timestampIso: string): {
  dateLabel: string;
  timeLabel: string;
  axisLabel: string;
} {
  const date = new Date(timestampIso);
  if (Number.isNaN(date.getTime())) {
    return {
      dateLabel: 'Audit',
      timeLabel: '',
      axisLabel: 'Audit',
    };
  }

  const dateLabel = date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
  const timeLabel = date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return {
    dateLabel,
    timeLabel,
    axisLabel: `${dateLabel} ${timeLabel}`,
  };
}

function sanitizeEntry(
  raw: unknown,
  fallbackDomain: string,
): SeoScoreHistoryEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<SeoScoreHistoryEntry>;
  const score =
    typeof candidate.score === 'number' ? clampScore(candidate.score) : null;
  if (score === null) return null;

  const timestampIso =
    typeof candidate.timestampIso === 'string' && candidate.timestampIso.trim()
      ? candidate.timestampIso
      : new Date().toISOString();

  const domain = normalizeHistoryDomain(candidate.domain || fallbackDomain);
  if (!domain) return null;

  const labels = formatEntryLabels(timestampIso);
  const crawlStatus: SeoCrawlStatus =
    candidate.crawlStatus === 'blocked' || candidate.crawlStatus === 'demo'
      ? candidate.crawlStatus
      : 'live';

  return {
    id:
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id
        : `${domain}-${timestampIso}`,
    domain,
    score,
    timestampIso,
    dateLabel:
      typeof candidate.dateLabel === 'string' && candidate.dateLabel.trim()
        ? candidate.dateLabel
        : labels.dateLabel,
    timeLabel:
      typeof candidate.timeLabel === 'string'
        ? candidate.timeLabel
        : labels.timeLabel,
    axisLabel:
      typeof candidate.axisLabel === 'string' && candidate.axisLabel.trim()
        ? candidate.axisLabel
        : labels.axisLabel,
    crawlStatus,
  };
}

export function loadSeoHistoryStore(
  storage?: StorageLike | null,
): SeoHistoryStore {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return {};

  try {
    const raw = store.getItem(SEO_HISTORY_STORAGE_KEY);
    if (!raw) return {};

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    const cleanStore: SeoHistoryStore = {};
    for (const [rawKey, list] of Object.entries(parsed as Record<string, unknown>)) {
      const domainKey = normalizeHistoryDomain(rawKey);
      if (!domainKey || !Array.isArray(list)) continue;

      const entries = list
        .map((item) => sanitizeEntry(item, domainKey))
        .filter((item): item is SeoScoreHistoryEntry => item !== null)
        .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso))
        .slice(-MAX_HISTORY_ENTRIES_PER_DOMAIN);

      if (entries.length > 0) {
        cleanStore[domainKey] = entries;
      }
    }

    return cleanStore;
  } catch {
    return {};
  }
}

function persistSeoHistoryStore(
  historyStore: SeoHistoryStore,
  storage?: StorageLike | null,
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;

  const domainKeys = Object.keys(historyStore);
  if (domainKeys.length > MAX_TRACKED_DOMAINS) {
    // Keep the most recently audited domains
    const sortedDomains = domainKeys.sort((a, b) => {
      const lastA = historyStore[a]?.[historyStore[a].length - 1]?.timestampIso ?? '';
      const lastB = historyStore[b]?.[historyStore[b].length - 1]?.timestampIso ?? '';
      return lastB.localeCompare(lastA);
    });
    const pruned: SeoHistoryStore = {};
    for (const key of sortedDomains.slice(0, MAX_TRACKED_DOMAINS)) {
      pruned[key] = historyStore[key];
    }
    try {
      store.setItem(SEO_HISTORY_STORAGE_KEY, JSON.stringify(pruned));
    } catch {
      // Ignore storage quota errors
    }
    return;
  }

  try {
    store.setItem(SEO_HISTORY_STORAGE_KEY, JSON.stringify(historyStore));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDomainSeoHistory(
  domainOrUrl: string,
  storage?: StorageLike | null,
): SeoScoreHistoryEntry[] {
  const domainKey = normalizeHistoryDomain(domainOrUrl);
  if (!domainKey) return [];
  const store = loadSeoHistoryStore(storage);
  return store[domainKey] ?? [];
}

export function recordDomainSeoScore(
  params: {
    domainOrUrl: string;
    score: number;
    timestampIso?: string;
    crawlStatus?: SeoCrawlStatus;
  },
  storage?: StorageLike | null,
): SeoScoreHistoryEntry[] {
  const domainKey = normalizeHistoryDomain(params.domainOrUrl);
  if (!domainKey) return [];

  const timestampIso = params.timestampIso ?? new Date().toISOString();
  const labels = formatEntryLabels(timestampIso);
  const entry: SeoScoreHistoryEntry = {
    id: `${domainKey}-${timestampIso}-${Math.random().toString(36).slice(2, 7)}`,
    domain: domainKey,
    score: clampScore(params.score),
    timestampIso,
    dateLabel: labels.dateLabel,
    timeLabel: labels.timeLabel,
    axisLabel: labels.axisLabel,
    crawlStatus: params.crawlStatus ?? 'live',
  };

  const historyStore = loadSeoHistoryStore(storage);
  const existing = historyStore[domainKey] ?? [];
  const updated = [...existing, entry]
    .sort((a, b) => a.timestampIso.localeCompare(b.timestampIso))
    .slice(-MAX_HISTORY_ENTRIES_PER_DOMAIN);

  historyStore[domainKey] = updated;
  persistSeoHistoryStore(historyStore, storage);

  return updated;
}

export function clearDomainSeoHistory(
  domainOrUrl: string,
  storage?: StorageLike | null,
): void {
  const domainKey = normalizeHistoryDomain(domainOrUrl);
  if (!domainKey) return;

  const historyStore = loadSeoHistoryStore(storage);
  if (!(domainKey in historyStore)) return;

  delete historyStore[domainKey];
  persistSeoHistoryStore(historyStore, storage);
}

export function computeSeoHistorySummary(
  entries: SeoScoreHistoryEntry[],
): SeoHistorySummary {
  if (entries.length === 0) {
    return {
      count: 0,
      latestScore: null,
      firstScore: null,
      delta: null,
      bestScore: null,
      averageScore: null,
    };
  }

  const firstScore = entries[0].score;
  const latestScore = entries[entries.length - 1].score;
  const bestScore = Math.max(...entries.map((entry) => entry.score));
  const averageScore = Math.round(
    entries.reduce((sum, entry) => sum + entry.score, 0) / entries.length,
  );
  const delta = entries.length >= 2 ? latestScore - firstScore : null;

  return {
    count: entries.length,
    latestScore,
    firstScore,
    delta,
    bestScore,
    averageScore,
  };
}
