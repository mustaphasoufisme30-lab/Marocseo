export type AppRoute = 'home' | 'privacy' | 'terms';

export const ROUTE_PATHS: Record<AppRoute, string> = {
  home: '/',
  privacy: '/privacy',
  terms: '/terms',
};

export const ROUTE_TITLES: Record<AppRoute, string> = {
  home: 'SEO Audit Pro — Audit SEO pour sites e-commerce',
  privacy: 'Politique de confidentialité — SEO Audit Pro',
  terms: "Conditions d'utilisation — SEO Audit Pro",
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
