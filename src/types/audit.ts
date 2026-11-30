export type AuditTabId = 'seo' | 'pagespeed' | 'gsc';

export type CheckSeverity = 'critique' | 'ameliorer' | 'conforme';

export type DeviceStrategy = 'mobile' | 'desktop';

export type GscPeriod = '7d' | '28d' | '90d';

export interface SeoPillar {
  id: string;
  label: string;
  score: number;
  passed: number;
  total: number;
}

export interface SeoCheckItem {
  id: string;
  title: string;
  category: string;
  severity: CheckSeverity;
  impact: 'Élevé' | 'Moyen' | 'Faible';
  summary: string;
  recommendation: string;
  affectedPages: number;
  snippet?: string;
  pointsEarned?: number;
  pointsMax?: number;
}

export interface WebVitalMetric {
  id: 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
  name: string;
  valueDisplay: string;
  numericValue: number;
  thresholdLabel: string;
  status: CheckSeverity;
  description: string;
}

export interface SpeedOpportunity {
  id: string;
  title: string;
  savingsDisplay: string;
  savingsMs: number;
  priority: 'Haute' | 'Moyenne' | 'Basse';
  detail: string;
}

export type PageSpeedDataSource = 'demo' | 'live' | 'error';

export interface PageSpeedProfile {
  performanceScore: number;
  accessibilityScore: number;
  bestPracticesScore: number;
  seoTechnicalScore: number;
  vitals: WebVitalMetric[];
  opportunities: SpeedOpportunity[];
  source?: PageSpeedDataSource;
  vitalsOrigin?: 'crux' | 'lighthouse' | 'demo';
  fetchedAtLabel?: string;
  apiError?: string | null;
}

export interface GscDailyPoint {
  dateLabel: string;
  clicks: number;
  impressions: number;
}

export interface GscQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  intent: 'Transactionnelle' | 'Commerciale' | 'Marque';
}

export interface GscPageRow {
  path: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchConsoleData {
  propertyDomain: string;
  indexedPages: number;
  excludedPages: number;
  daily28d: GscDailyPoint[];
  topQueries28d: GscQueryRow[];
  topPages28d: GscPageRow[];
  clicksDeltaPct: number;
  impressionsDeltaPct: number;
  ctrDeltaPts: number;
  positionDelta: number;
}

export interface SearchConsoleSnapshot {
  period: GscPeriod;
  periodLabel: string;
  totalClicks: number;
  totalImpressions: number;
  averageCtr: number;
  averagePosition: number;
  clicksDeltaPct: number;
  impressionsDeltaPct: number;
  ctrDeltaPts: number;
  positionDelta: number;
  dailySeries: GscDailyPoint[];
  queries: GscQueryRow[];
  pages: GscPageRow[];
}

export type SeoCrawlStatus = 'demo' | 'live' | 'blocked';

export type SeoProxySource = 'server' | 'allorigins' | 'codetabs' | 'corsproxy';

export interface AuditReport {
  url: string;
  domain: string;
  storeName: string;
  platform: 'Shopify' | 'WooCommerce' | 'YouCan' | 'PrestaShop' | 'Site E-commerce';
  marketSummary: string;
  auditedAtIso: string;
  auditedAtLabel: string;
  seoCrawlStatus?: SeoCrawlStatus;
  seoProxyUsed?: SeoProxySource | null;
  seoBlockedReason?: string | null;
  seoScore: number;
  seoPillars: SeoPillar[];
  seoChecks: SeoCheckItem[];
  pageSpeed: Record<DeviceStrategy, PageSpeedProfile>;
  searchConsole: SearchConsoleData;
}

export interface SimulatedGscProperty {
  id: string;
  propertyUri: string;
  displayDomain: string;
  storeName: string;
  accountEmail: string;
  permissionLevel: 'Propriétaire vérifié' | 'Accès complet';
  countryFocus: string;
}

export interface GscVerifiedSite {
  siteUrl: string;
  permissionLevel: string;
  displayLabel: string;
}

export interface GscLiveQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscLivePageRow {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscLiveQueryPageRow {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscLiveIssue {
  id: string;
  type: 'low_ctr' | 'page_two' | 'zero_clicks';
  severity: 'critique' | 'ameliorer';
  target: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscLiveAnalytics {
  siteUrl: string;
  startDate: string;
  endDate: string;
  totalClicks: number;
  totalImpressions: number;
  averageCtr: number;
  averagePosition: number;
  topQueries: GscLiveQueryRow[];
  topPages?: GscLivePageRow[];
  queryPageRows?: GscLiveQueryPageRow[];
  issues?: GscLiveIssue[];
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  domain?: string;
  error?: string;
}

export interface PdfReportModel {
  fileName: string;
  title: string;
  subtitle: string;
  generatedDate: string;
  gscStatusLine: string;
  overallMetrics: Array<{ label: string; value: string }>;
  seoHighlights: Array<{ title: string; severity: string; detail: string }>;
  vitalsSummary: Array<{ metric: string; mobile: string; desktop: string }>;
  topQueries: Array<{ query: string; clicks: string; impressions: string; ctr: string; position: string }>;
}
