import dns from 'node:dns/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import net from 'node:net';

const SERVER_HTML_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB cap
const MAX_REDIRECTS = 5;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
]);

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

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((octet) => Number.parseInt(octet, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = Number.parseInt(hexParts[0], 16);
      const lo = Number.parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(ipv4);
      }
    }
    return true;
  }

  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);

  if (version === 6) {
    const normalized = ip.split('%')[0];
    if (normalized === '::' || normalized === '::1') return true;
    const firstHextet = normalized.split(':')[0] || '0';
    const firstVal = Number.parseInt(firstHextet, 16);
    if (Number.isNaN(firstVal)) return true;
    if ((firstVal & 0xfe00) === 0xfc00) return true;
    if ((firstVal & 0xffc0) === 0xfe80) return true;
    if ((firstVal & 0xff00) === 0xff00) return true;
    if (firstVal === 0 && normalized.endsWith(':0')) return true;
    return false;
  }

  return true;
}

async function validatePublicTargetUrl(
  rawUrl: string,
): Promise<{ valid: true; url: URL } | { valid: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'URL invalide.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Seuls les protocoles HTTP et HTTPS sont autorisés.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Les identifiants intégrés dans l’URL ne sont pas autorisés.' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return { valid: false, error: 'Accès refusé aux adresses locales ou internes.' };
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      return { valid: false, error: 'Accès refusé aux adresses IP privées ou réservées.' };
    }
    return { valid: true, url: parsed };
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      return { valid: false, error: `Impossible de résoudre le nom de domaine ${hostname}.` };
    }
    for (const record of records) {
      if (isPrivateOrReservedIp(record.address)) {
        return {
          valid: false,
          error: 'Le domaine cible résout vers une adresse IP privée ou réservée.',
        };
      }
    }
  } catch {
    return { valid: false, error: `Nom de domaine introuvable ou inaccessible (${hostname}).` };
  }

  return { valid: true, url: parsed };
}

async function readLimitedText(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) {
    const text = await res.text();
    return text.slice(0, maxBytes);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    const remaining = maxBytes - total;
    if (value.byteLength >= remaining) {
      chunks.push(value.subarray(0, remaining));
      total += remaining;
      await reader.cancel().catch(() => {});
      break;
    }

    chunks.push(value);
    total += value.byteLength;
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

async function fetchPublicHtml(
  rawUrl: string,
): Promise<
  | { ok: true; html: string; finalUrl: string; status: number }
  | { ok: false; status: number; error: string }
> {
  let currentUrl = rawUrl.trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SERVER_HTML_TIMEOUT_MS);

  try {
    for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
      const check = await validatePublicTargetUrl(currentUrl);
      if (!check.valid) {
        return { ok: false, status: 400, error: check.error };
      }

      const response = await fetch(check.url.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr-MA,fr;q=0.9,ar-MA;q=0.8,ar;q=0.7,en;q=0.6',
          'Cache-Control': 'no-cache',
        },
      });

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        if (redirectCount === MAX_REDIRECTS) {
          return {
            ok: false,
            status: 502,
            error: 'Trop de redirections HTTP sur le site cible.',
          };
        }
        const location = response.headers.get('location') as string;
        currentUrl = new URL(location, check.url).toString();
        continue;
      }

      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          error: `Le site cible a répondu HTTP ${response.status}.`,
        };
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml') &&
        !contentType.includes('text/plain') &&
        !contentType.includes('application/xml')
      ) {
        return {
          ok: false,
          status: 415,
          error: `Type de contenu non HTML renvoyé par le site cible (${contentType}).`,
        };
      }

      const html = (await readLimitedText(response, MAX_HTML_BYTES)).trim();
      if (!html) {
        return {
          ok: false,
          status: 502,
          error: 'Le site cible a renvoyé un document HTML vide.',
        };
      }

      return {
        ok: true,
        html,
        finalUrl: check.url.toString(),
        status: response.status,
      };
    }

    return {
      ok: false,
      status: 502,
      error: 'Impossible de récupérer le HTML du site cible.',
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        status: 504,
        error: 'Le serveur cible a mis trop de temps à répondre (délai dépassé).',
      };
    }
    return {
      ok: false,
      status: 502,
      error: 'Impossible de joindre le site cible depuis le serveur d’audit.',
    };
  } finally {
    clearTimeout(timer);
  }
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

  const result = await fetchPublicHtml(targetUrl);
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
