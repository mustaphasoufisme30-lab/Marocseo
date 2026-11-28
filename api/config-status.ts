import type { IncomingMessage, ServerResponse } from 'node:http';
import { getServerConfigStatus } from '../server/pageSpeedProxy';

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

  // Never returns PAGESPEED_API_KEY — only a boolean status and optional public OAuth Client ID.
  sendJson(res, 200, getServerConfigStatus());
}
