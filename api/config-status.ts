import type { IncomingMessage, ServerResponse } from 'node:http';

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

export default function handler(
  req: IncomingMessage,
  res: VercelResponse,
): void {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Méthode non autorisée.' });
    return;
  }

  const pageSpeedKey = (process.env.PAGESPEED_API_KEY ?? '').trim();
  const gscClientId = (process.env.GOOGLE_OAUTH_CLIENT_ID ?? '').trim();

  // Never returns PAGESPEED_API_KEY — only a boolean status and the public OAuth Client ID.
  sendJson(res, 200, {
    pageSpeedServerConfigured: pageSpeedKey.length > 0,
    gscServerClientIdConfigured: gscClientId.length > 0,
    gscServerClientId: gscClientId,
  });
}
