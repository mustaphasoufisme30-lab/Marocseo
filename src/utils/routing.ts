export type AppRoute = 'home' | 'privacy' | 'terms';

export const ROUTE_PATHS: Record<AppRoute, string> = {
  home: '/',
  privacy: '/privacy',
  terms: '/terms',
};

export const ROUTE_TITLES: Record<AppRoute, string> = {
  home: 'MarocSEO Audit — Audit SEO pour sites e-commerce marocains',
  privacy: 'Politique de confidentialité — MarocSEO Audit',
  terms: "Conditions d'utilisation — MarocSEO Audit",
};

/**
 * Normalizes a browser pathname into one of the application's supported routes.
 */
export function resolveAppRoute(pathname: string): AppRoute {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/privacy') return 'privacy';
  if (normalized === '/terms') return 'terms';
  return 'home';
}

export function getRouteDocumentTitle(route: AppRoute): string {
  return ROUTE_TITLES[route];
}
