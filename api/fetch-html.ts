import type { IncomingMessage, ServerResponse } from 'node:http';
import { fetchPublicHtmlServerSide } from '../server/htmlFetcher';

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status?: (code: number) => VercelResponse;
  json?: (body: unknown) => void;
}

function sendJson(res: VercelResponse, statusCode: number, body: unknown): void {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const chained = res.status(statusCode);
    if (typeof chained.json === 'function') {
      chained.json(body);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Méthode non autorisée.' });
    return;
  }

  let targetUrl = '';
  if (req.query?.url) {
    targetUrl = Array.isArray(req.query.url)
      ? (req.query.url[0] ?? '')
      : req.query.url;
  } else if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      targetUrl = parsed.searchParams.get('url') ?? '';
    } catch {
      targetUrl = '';
    }
  }

  if (!targetUrl.trim()) {
    sendJson(res, 400, { error: 'Paramètre "url" requis.' });
    return;
  }

  const result = await fetchPublicHtmlServerSide(targetUrl);
  if (!result.ok) {
    sendJson(res, result.status, {
      error: result.error,
      status: { http_code: result.status },
    });
    return;
  }

  sendJson(res, 200, {
    contents: result.html,
    finalUrl: result.finalUrl,
    status: { http_code: result.status },
  });
}
