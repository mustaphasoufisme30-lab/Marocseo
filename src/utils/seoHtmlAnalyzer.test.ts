import test from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser as LinkedomDOMParser } from 'linkedom';
import {
  analyzeMoroccoEcommerceHtml,
  fetchHtmlViaCorsProxies,
  runMoroccoSeoHtmlAudit,
} from './seoHtmlAnalyzer';

// Provide standard DOMParser in Node test runtime so production DOMParser path executes verbatim
(globalThis as unknown as { DOMParser: typeof LinkedomDOMParser }).DOMParser = LinkedomDOMParser;

const PERFECT_MOROCCO_HTML = `<!doctype html>
<html lang="ar-MA" dir="rtl">
  <head>
    <title>Tapis Beni Ouarain Fait Main — Boutique Artisanat Maroc</title>
    <meta name="description" content="Commandez votre tapis berbère Beni Ouarain authentique en laine naturelle au Maroc. Prix en MAD, livraison rapide à Casablanca, Rabat et Marrakech." />
    <link rel="alternate" hreflang="fr-MA" href="https://www.atlasartisanat.ma/fr/" />
    <link rel="alternate" hreflang="ar-MA" href="https://www.atlasartisanat.ma/ar/" />
    <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "Product",
        "name": "Tapis Beni Ouarain",
        "offers": {
          "@type": "Offer",
          "priceCurrency": "MAD",
          "price": "1890.00",
          "availability": "https://schema.org/InStock"
        }
      }
    </script>
  </head>
  <body>
    <img src="https://cdn.shopify.com/tapis-1.webp" alt="Tapis Beni Ouarain laine naturelle" />
    <img src="https://cdn.shopify.com/tapis-2.webp" alt="Détail tissage berbère Moyen Atlas" />
  </body>
</html>`;

test('analyzeMoroccoEcommerceHtml awards 100/100 for fully optimized Moroccan e-commerce HTML', () => {
  const res = analyzeMoroccoEcommerceHtml(
    PERFECT_MOROCCO_HTML,
    'https://www.atlasartisanat.ma',
    'allorigins',
  );

  assert.equal(res.seoCrawlStatus, 'live');
  assert.equal(res.seoScore, 100);
  assert.equal(res.detectedPlatform, 'Shopify');
  assert.equal(res.seoChecks.length, 6);
  assert.ok(res.seoChecks.every((c) => c.severity === 'conforme'));
});

test('analyzeMoroccoEcommerceHtml detects missing Title, Meta, Product MAD schema, hreflang/rtl, HTTPS, and img alt', () => {
  const poorHtml = `<!doctype html>
  <html lang="en">
    <head></head>
    <body>
      <img src="/a.jpg" />
      <img src="/b.jpg" alt="" />
      <img src="/c.jpg" />
    </body>
  </html>`;

  const res = analyzeMoroccoEcommerceHtml(poorHtml, 'http://boutique-test.ma', 'corsproxy');
  assert.equal(res.seoScore, 3); // only 3 pts from low alt ratio
  assert.equal(res.seoProxyUsed, 'corsproxy');

  const byId = new Map(res.seoChecks.map((c) => [c.id, c]));
  assert.equal(byId.get('live-title')?.severity, 'critique');
  assert.equal(byId.get('live-meta-description')?.severity, 'critique');
  assert.equal(byId.get('live-schema-product-mad')?.severity, 'critique');
  assert.equal(byId.get('live-multilingual-maroc')?.severity, 'critique');
  assert.equal(byId.get('live-ssl-https')?.severity, 'critique');
  assert.equal(byId.get('live-img-alt')?.severity, 'critique');
});

test('analyzeMoroccoEcommerceHtml scores partial Schema.org Product when currency is EUR instead of MAD', () => {
  const partialHtml = `<!doctype html>
  <html>
    <head>
      <title>Boutique High-Tech Casablanca — Smartphones & PC Maroc</title>
      <meta name="description" content="Achetez vos smartphones et PC portables au meilleur prix au Maroc avec garantie officielle et livraison 24h partout au royaume." />
      <script type="application/ld+json">
        {"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Laptop","offers":{"@type":"Offer","priceCurrency":"EUR","price":"799"}}]}
      </script>
    </head>
    <body><img src="/pc.jpg" alt="PC portable Maroc" /></body>
  </html>`;

  const res = analyzeMoroccoEcommerceHtml(partialHtml, 'https://electro.ma');
  const schemaCheck = res.seoChecks.find((c) => c.id === 'live-schema-product-mad');
  assert.ok(schemaCheck);
  assert.equal(schemaCheck.pointsEarned, 10);
  assert.equal(schemaCheck.severity, 'ameliorer');
  assert.match(schemaCheck.summary, /MAD manquante/i);
  assert.match(schemaCheck.summary, /availability/i);
});

test('fetchHtmlViaCorsProxies prioritizes /api/fetch-html server relay when enabled and falls back cleanly', async () => {
  const serverUrls: string[] = [];
  const resServer = await fetchHtmlViaCorsProxies('https://boutique.ma', {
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

  // AllOrigins fails -> CodeTabs succeeds (avoiding corsproxy.io HTTP 403)
  const fallbackUrls: string[] = [];
  const resCodeTabs = await fetchHtmlViaCorsProxies('https://boutique.ma', {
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
  const resCorsProxy = await fetchHtmlViaCorsProxies('https://boutique.ma', {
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

test('runMoroccoSeoHtmlAudit returns clean blocked warning state when all relays fail', async () => {
  const blocked = await runMoroccoSeoHtmlAudit('https://site-protege.ma', {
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
