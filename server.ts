import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPublicHtmlServerSide } from './server/htmlFetcher.ts';
import {
  checkPageSpeedRateLimit,
  extractClientIp,
  getServerConfigStatus,
  isAllowedSameOriginRequest,
  proxyPageSpeedRequest,
} from './server/pageSpeedProxy.ts';
import {
  buildClearOAuthStateCookieHeader,
  buildClearSessionCookieHeader,
  buildGoogleOAuthAuthorizationUrl,
  buildOAuthStateCookieHeader,
  buildSessionCookieHeader,
  decryptGscSession,
  exchangeOAuthCodeForTokens,
  extractBearerToken,
  fetchGscAnalyticsServerSide,
  fetchGscSitesServerSide,
  generateOAuthState,
  getGscServerConfig,
  GSC_SESSION_COOKIE_NAME,
  GSC_STATE_COOKIE_NAME,
  parseCookieHeader,
  renderOAuthCallbackHtml,
  resolveGscRedirectUri,
  revokeTokenAtGoogle,
  verifyOAuthState,
} from './server/gscServerService.ts';
import {
  checkLicenseVerifyRateLimit,
  verifyPayhipLicenseServerSide,
} from './server/payhipVerifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/config-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(getServerConfigStatus());
  });

  app.get('/api/pagespeed', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    if (!isAllowedSameOriginRequest(req.headers)) {
      res.status(403).json({
        code: 'FORBIDDEN_ORIGIN',
        error: 'Requête cross-origin refusée par le serveur d’audit.',
      });
      return;
    }

    const clientIp = extractClientIp(req.headers, req.socket?.remoteAddress);
    const rate = checkPageSpeedRateLimit(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: `Trop de requêtes PageSpeed. Veuillez réessayer dans ${rate.retryAfterSec} secondes.`,
      });
      return;
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const strategy = typeof req.query.strategy === 'string' ? req.query.strategy : 'mobile';

    if (!rawUrl.trim()) {
      res.status(400).json({
        code: 'INVALID_URL',
        error: 'Paramètre "url" requis.',
      });
      return;
    }

    const result = await proxyPageSpeedRequest({ rawUrl, strategy });
    if (!result.ok) {
      res.status(result.status).json({
        code: result.code,
        error: result.error,
      });
      return;
    }

    res.status(200).json(result.payload);
  });

  app.get('/api/fetch-html', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl.trim()) {
      res.status(400).json({ error: 'Paramètre "url" requis.' });
      return;
    }

    const result = await fetchPublicHtmlServerSide(rawUrl);
    res.setHeader('Cache-Control', 'no-store');

    if (!result.ok) {
      res.status(result.status).json({
        error: result.error,
        status: { http_code: result.status },
      });
      return;
    }

    res.status(200).json({
      contents: result.html,
      finalUrl: result.finalUrl,
      status: { http_code: result.status },
    });
  });

  app.post('/api/verify-license', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');

    if (!isAllowedSameOriginRequest(req.headers)) {
      res.status(403).json({
        valid: false,
        code: 'FORBIDDEN_ORIGIN',
        message: 'Erreur de vérification',
      });
      return;
    }

    const clientIp = extractClientIp(req.headers, req.socket?.remoteAddress);
    const rate = checkLicenseVerifyRateLimit(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        valid: false,
        code: 'RATE_LIMITED',
        message: `Trop de tentatives. Réessayez dans ${rate.retryAfterSec} secondes.`,
      });
      return;
    }

    const body =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};
    const rawKey = typeof body.license_key === 'string' ? body.license_key : '';

    if (!rawKey.trim()) {
      res.status(400).json({
        valid: false,
        code: 'INVALID_KEY',
        message: 'Clé invalide',
      });
      return;
    }

    const result = await verifyPayhipLicenseServerSide({ rawKey });
    if (!result.ok) {
      const isUpstream =
        result.code === 'UPSTREAM_ERROR' || result.code === 'SERVER_KEY_MISSING';
      res.status(result.status).json({
        valid: false,
        code: result.code,
        message: isUpstream ? 'Erreur de vérification' : 'Clé invalide',
      });
      return;
    }

    res.status(200).json({
      valid: true,
      licenseKey: result.licenseKey,
      buyerEmail: result.buyerEmail,
      data: {
        license_key: result.licenseKey,
        buyer_email: result.buyerEmail,
        uses: result.uses,
        product_link: result.productLink,
        enabled: true,
      },
    });
  });

  // Google Search Console OAuth 2.0 & Webmasters API v3 routes
  app.get('/api/gsc/auth-url', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const config = getGscServerConfig();
    if (!config.oauthCodeFlowConfigured) {
      res.status(503).json({
        code: 'OAUTH_NOT_CONFIGURED',
        error:
          'Variables GOOGLE_CLIENT_ID et GOOGLE_CLIENT_SECRET requises côté serveur pour le flux OAuth 2.0 complet.',
      });
      return;
    }

    const state = generateOAuthState();
    const redirectUri = resolveGscRedirectUri(req.headers);
    const selectAccount = req.query.select_account === '1';
    const url = buildGoogleOAuthAuthorizationUrl({
      clientId: config.clientId,
      redirectUri,
      state,
      selectAccount,
    });

    res.append('Set-Cookie', buildOAuthStateCookieHeader(state, req.headers));
    res.status(200).json({ url, redirectUri });
  });

  app.get(['/api/gsc/callback', '/api/gsc/callback/'], async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookieHeader(req.headers.cookie);
    res.append('Set-Cookie', buildClearOAuthStateCookieHeader(req.headers));

    const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';

    if (errorParam) {
      const msg =
        errorParam === 'access_denied'
          ? 'Accès refusé sur Google (access_denied). Vérifiez les permissions ou les Utilisateurs test dans Google Cloud Console.'
          : `Autorisation Google refusée (${errorParam}).`;
      res.status(200).type('html').send(renderOAuthCallbackHtml({ ok: false, errorMessage: msg }));
      return;
    }

    if (!code || !verifyOAuthState(state, cookies[GSC_STATE_COOKIE_NAME])) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            ok: false,
            errorMessage:
              'État OAuth invalide ou expiré. Cliquez à nouveau sur « Connecter Google Search Console ».',
          }),
        );
      return;
    }

    const config = getGscServerConfig();
    if (!config.oauthCodeFlowConfigured) {
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml({
            ok: false,
            errorMessage:
              'GOOGLE_CLIENT_ID ou GOOGLE_CLIENT_SECRET manquant côté serveur.',
          }),
        );
      return;
    }

    const redirectUri = resolveGscRedirectUri(req.headers);
    const exchanged = await exchangeOAuthCodeForTokens({
      code,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri,
    });

    if (!exchanged.ok) {
      res
        .status(200)
        .type('html')
        .send(renderOAuthCallbackHtml({ ok: false, errorMessage: exchanged.error }));
      return;
    }

    const existing = decryptGscSession(cookies[GSC_SESSION_COOKIE_NAME]);
    const finalSession = {
      ...exchanged.session,
      refreshToken:
        exchanged.session.refreshToken ||
        (existing?.scope?.includes('webmasters') ? existing.refreshToken : undefined),
    };

    res.append('Set-Cookie', buildSessionCookieHeader(finalSession, req.headers));
    res.status(200).type('html').send(renderOAuthCallbackHtml({ ok: true }));
  });

  app.get('/api/gsc/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = decryptGscSession(cookies[GSC_SESSION_COOKIE_NAME]);
    const config = getGscServerConfig();

    if (!session) {
      res.status(200).json({ connected: false, hasRefreshToken: false });
      return;
    }

    const hasValidScope =
      !session.scope || session.scope.includes('webmasters');
    const isUsable =
      hasValidScope &&
      (session.expiresAt > Date.now() + 60_000 ||
        Boolean(session.refreshToken && config.oauthCodeFlowConfigured));

    if (!hasValidScope) {
      res.append('Set-Cookie', buildClearSessionCookieHeader(req.headers));
    }

    res.status(200).json({
      connected: isUsable,
      hasRefreshToken: Boolean(session.refreshToken),
      expiresAt: session.expiresAt,
      scope: session.scope,
    });
  });

  app.get('/api/gsc/sites', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = decryptGscSession(cookies[GSC_SESSION_COOKIE_NAME]);
    const bearerToken = extractBearerToken(req.headers);

    const result = await fetchGscSitesServerSide({ session, bearerToken });
    if (!result.ok) {
      if (result.clearCookie) {
        res.append('Set-Cookie', buildClearSessionCookieHeader(req.headers));
      }
      res.status(result.status).json({
        code: result.code,
        error: result.error,
        needsReconnect: result.needsReconnect,
      });
      return;
    }

    if (result.refreshedSession) {
      res.append(
        'Set-Cookie',
        buildSessionCookieHeader(result.refreshedSession, req.headers),
      );
    }

    res.status(200).json({
      sites: result.sites,
      siteEntry: result.rawData.siteEntry,
    });
  });

  app.post('/api/gsc/analytics', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedSameOriginRequest(req.headers)) {
      res.status(403).json({
        code: 'FORBIDDEN_ORIGIN',
        error: 'Requête cross-origin refusée.',
        needsReconnect: false,
      });
      return;
    }

    const body =
      req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {};
    const siteUrl = typeof body.siteUrl === 'string' ? body.siteUrl.trim() : '';
    const startDate =
      typeof body.startDate === 'string' ? body.startDate.trim() : '';
    const endDate = typeof body.endDate === 'string' ? body.endDate.trim() : '';

    const cookies = parseCookieHeader(req.headers.cookie);
    const session = decryptGscSession(cookies[GSC_SESSION_COOKIE_NAME]);
    const bearerToken = extractBearerToken(req.headers);

    const result = await fetchGscAnalyticsServerSide({
      siteUrl,
      startDate,
      endDate,
      session,
      bearerToken,
    });

    if (!result.ok) {
      if (result.clearCookie) {
        res.append('Set-Cookie', buildClearSessionCookieHeader(req.headers));
      }
      res.status(result.status).json({
        code: result.code,
        error: result.error,
        needsReconnect: result.needsReconnect,
      });
      return;
    }

    if (result.refreshedSession) {
      res.append(
        'Set-Cookie',
        buildSessionCookieHeader(result.refreshedSession, req.headers),
      );
    }

    res.status(200).json(result.analytics);
  });

  app.post('/api/gsc/disconnect', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!isAllowedSameOriginRequest(req.headers)) {
      res.status(403).json({ error: 'Requête cross-origin refusée.' });
      return;
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    const session = decryptGscSession(cookies[GSC_SESSION_COOKIE_NAME]);
    await revokeTokenAtGoogle(session?.refreshToken || session?.accessToken);
    res.append('Set-Cookie', buildClearSessionCookieHeader(req.headers));
    res.append('Set-Cookie', buildClearOAuthStateCookieHeader(req.headers));
    res.status(200).json({ disconnected: true });
  });


  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SEO Audit Pro server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
