import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser as LinkedomDOMParser } from 'linkedom';
import {
  analyzeEcommerceHtml,
  fetchHtmlViaCorsProxies,
  runSeoHtmlAudit,
} from './seoHtmlAnalyzer';

// Provide standard DOMParser in Node test runtime so production DOMParser path executes verbatim
(globalThis as unknown as { DOMParser: typeof LinkedomDOMParser }).DOMParser = LinkedomDOMParser;

const PERFECT_ECOMMERCE_HTML = `<!doctype html>
<html lang="fr">
  <head>
    <title>Tapis Laine Naturelle Tissé Main — Maison Atelier Officiel</title>
    <meta name="description" content="Commandez votre tapis en laine naturelle tissé main sur Maison Atelier. Livraison internationale rapide, paiement sécurisé et retours sous 30 jours." />
    <link rel="alternate" hreflang="fr" href="https://www.maison-atelier.com/fr/" />
    <link rel="alternate" hreflang="en" href="https://www.maison-atelier.com/en/" />
    <link rel="alternate" hreflang="x-default" href="https://www.maison-atelier.com/" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": "Tapis Laine Naturelle",
        "offers": {
          "@type": "Offer",
          "priceCurrency": "EUR",
          "price": "189.00",
          "availability": "https://schema.org/InStock"
        }
      }
    </script>
  </head>
  <body>
    <img src="https://cdn.shopify.com/tapis-1.webp" alt="Tapis en laine naturelle tissé main" />
    <img src="https://cdn.shopify.com/tapis-2.webp" alt="Détail tissage artisanal beige" />
  </body>
</html>`;

test('analyzeEcommerceHtml awards 100/100 for fully optimized international e-commerce HTML', () => {
  const res = analyzeEcommerceHtml(
    PERFECT_ECOMMERCE_HTML,
    'https://www.maison-atelier.com',
    'allorigins',
  );

  assert.equal(res.seoCrawlStatus, 'live');
  assert.equal(res.seoScore, 100);
  assert.equal(res.detectedPlatform, 'Shopify');
  assert.equal(res.seoChecks.length, 6);
  assert.ok(res.seoChecks.every((c) => c.severity === 'conforme'));
});

test('analyzeEcommerceHtml detects missing Title, Meta, Product schema, lang/hreflang, HTTPS, and img alt', () => {
  const poorHtml = `<!doctype html>
  <html>
    <head></head>
    <body>
      <img src="/a.jpg" />
      <img src="/b.jpg" alt="" />
      <img src="/c.jpg" />
    </body>
  </html>`;

  const res = analyzeEcommerceHtml(poorHtml, 'http://boutique-test.com', 'corsproxy');
  assert.equal(res.seoScore, 3); // only 3 pts from low alt ratio
  assert.equal(res.seoProxyUsed, 'corsproxy');

  const byId = new Map(res.seoChecks.map((c) => [c.id, c]));
  assert.equal(byId.get('live-title')?.severity, 'critique');
  assert.equal(byId.get('live-meta-description')?.severity, 'critique');
  assert.equal(byId.get('live-schema-product')?.severity, 'critique');
  assert.equal(byId.get('live-international-hreflang')?.severity, 'critique');
  assert.equal(byId.get('live-ssl-https')?.severity, 'critique');
  assert.equal(byId.get('live-img-alt')?.severity, 'critique');
});

test('analyzeEcommerceHtml accepts any valid ISO 4217 currency (USD/EUR/GBP) and flags missing availability', () => {
  const partialHtml = `<!doctype html>
  <html lang="en">
    <head>
      <title>TechStore Hub — Ultrabooks & 4K Monitors Worldwide</title>
      <meta name="description" content="Shop high-performance ultrabooks and 4K displays with worldwide express shipping, official warranty and secure checkout." />
      <script type="application/ld+json">
        {"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Laptop","offers":{"@type":"Offer","priceCurrency":"USD","price":"799"}}]}
      </script>
    </head>
    <body><img src="/pc.jpg" alt="Ultrabook 16GB RAM" /></body>
  </html>`;

  const res = analyzeEcommerceHtml(partialHtml, 'https://techstore-hub.com');
  const schemaCheck = res.seoChecks.find((c) => c.id === 'live-schema-product');
  assert.ok(schemaCheck);
  // 10 (Product) + 8 (valid ISO currency USD) = 18/25 because availability is missing
  assert.equal(schemaCheck.pointsEarned, 18);
  assert.equal(schemaCheck.severity, 'ameliorer');
  assert.match(schemaCheck.summary, /availability/i);
});

test('fetchHtmlViaCorsProxies prioritizes /api/fetch-html server relay when enabled and falls back cleanly', async () => {
  const serverUrls: string[] = [];
  const resServer = await fetchHtmlViaCorsProxies('https://boutique.com', {
    includeServerProxy: true,
    fetchImpl: (async (url: RequestInfo | URL) => {
      serverUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ contents: '<html><title>Server Proxy OK</title></html>' }),
      } as Response;
    }) as typeof fetch,
  });

  assert.equal(resServer.ok, true);
  if (resServer.ok) {
    assert.equal(resServer.proxyUsed, 'server');
    assert.match(resServer.html, /Server Proxy OK/);
  }
  assert.equal(serverUrls.length, 1);
  assert.ok(serverUrls[0].startsWith('/api/fetch-html?url='));

  // AllOrigins fails -> CodeTabs succeeds
  const fallbackUrls: string[] = [];
  const resCodeTabs = await fetchHtmlViaCorsProxies('https://boutique.com', {
    includeServerProxy: false,
    fetchImpl: (async (url: RequestInfo | URL) => {
      const s = String(url);
      fallbackUrls.push(s);
      if (s.includes('allorigins.win')) {
        throw new Error('Timeout');
      }
      if (s.includes('codetabs.com')) {
        return {
          ok: true,
          status: 200,
          text: async () => '<html><title>CodeTabs OK</title></html>',
        } as Response;
      }
      return { ok: false, status: 403, text: async () => '' } as Response;
    }) as typeof fetch,
  });

  assert.equal(resCodeTabs.ok, true);
  if (resCodeTabs.ok) {
    assert.equal(resCodeTabs.proxyUsed, 'codetabs');
    assert.match(resCodeTabs.html, /CodeTabs OK/);
  }
  assert.equal(fallbackUrls.length, 2);
  assert.ok(fallbackUrls[0].startsWith('https://api.allorigins.win/get?url='));
  assert.ok(fallbackUrls[1].startsWith('https://api.codetabs.com/v1/proxy?quest='));

  // AllOrigins + CodeTabs fail -> corsproxy.io succeeds
  const corsUrls: string[] = [];
  const resCorsProxy = await fetchHtmlViaCorsProxies('https://boutique.com', {
    includeServerProxy: false,
    fetchImpl: (async (url: RequestInfo | URL) => {
      const s = String(url);
      corsUrls.push(s);
      if (s.includes('corsproxy.io')) {
        return {
          ok: true,
          status: 200,
          text: async () => '<html><title>CorsProxy OK</title></html>',
        } as Response;
      }
      return { ok: false, status: 502, text: async () => '', json: async () => ({}) } as Response;
    }) as typeof fetch,
  });

  assert.equal(resCorsProxy.ok, true);
  if (resCorsProxy.ok) {
    assert.equal(resCorsProxy.proxyUsed, 'corsproxy');
  }
  assert.equal(corsUrls.length, 3);
  assert.ok(corsUrls[2].startsWith('https://corsproxy.io/?url='));
});

test('runSeoHtmlAudit returns clean blocked warning state when all relays fail', async () => {
  const blocked = await runSeoHtmlAudit('https://site-protege.com', {
    includeServerProxy: true,
    fetchImpl: (async () => {
      return {
        ok: false,
        status: 403,
        headers: new Headers({ 'content-type': 'application/json' }),
        text: async () => '',
        json: async () => ({ error: 'Le site cible a répondu HTTP 403.' }),
      } as Response;
    }) as typeof fetch,
  });

  assert.equal(blocked.seoCrawlStatus, 'blocked');
  assert.ok(blocked.seoBlockedReason && blocked.seoBlockedReason.length > 10);
  assert.equal(blocked.seoScore, 10); // HTTPS verified even when HTML blocked
});
