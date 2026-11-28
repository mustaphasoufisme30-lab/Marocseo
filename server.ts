import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPublicHtmlServerSide } from './server/htmlFetcher.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');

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
