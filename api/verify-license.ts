import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  extractClientIp,
  isAllowedSameOriginRequest,
} from '../server/pageSpeedProxy';
import {
  checkLicenseVerifyRateLimit,
  verifyPayhipLicenseServerSide,
} from '../server/payhipVerifier';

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

function readQueryParam(req: VercelRequest, name: string): string {
  const fromQuery = req.query?.[name];
  if (fromQuery) {
    return Array.isArray(fromQuery) ? (fromQuery[0] ?? '') : fromQuery;
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(name) ?? '';
    } catch {
      return '';
    }
  }
  return '';
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  if (req.method && req.method !== 'GET') {
    sendJson(res, 405, { error: 'Méthode non autorisée.' });
    return;
  }

  if (!isAllowedSameOriginRequest(req.headers)) {
    sendJson(res, 403, {
      code: 'FORBIDDEN_ORIGIN',
      error: 'Requête cross-origin refusée par le serveur MarocSEO.',
    });
    return;
  }

  const clientIp = extractClientIp(req.headers, req.socket?.remoteAddress);
  const rate = checkLicenseVerifyRateLimit(clientIp);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    sendJson(res, 429, {
      code: 'RATE_LIMITED',
      error: `Trop de tentatives de vérification. Veuillez réessayer dans ${rate.retryAfterSec} secondes.`,
    });
    return;
  }

  const rawKey = readQueryParam(req, 'license_key');
  if (!rawKey.trim()) {
    sendJson(res, 400, {
      code: 'INVALID_KEY',
      error: 'Veuillez saisir une clé de licence.',
    });
    return;
  }

  const result = await verifyPayhipLicenseServerSide({ rawKey });
  if (!result.ok) {
    sendJson(res, result.status, {
      code: result.code,
      error: result.error,
    });
    return;
  }

  sendJson(res, 200, {
    valid: true,
    licenseKey: result.licenseKey,
    buyerEmail: result.buyerEmail,
  });
}
