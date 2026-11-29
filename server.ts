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
        error: 'Requête cross-origin refusée par le serveur MarocSEO.',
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
    console.log(`MarocSEO Audit server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
