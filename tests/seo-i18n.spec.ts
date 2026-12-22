import { test, expect, type APIRequestContext } from '@playwright/test';
import { ALBUM_SLUG_REDIRECTS } from '../src/lib/seo/album-slug-redirects';

/**
 * Multilingual SEO Verification Suite (Option A — es/en/pt indexable)
 *
 * Verifies:
 * 1. No `hreflang` entries in HTTP `Link` response headers on any route.
 * 2. Exact self-referencing canonical + reciprocal hreflang (es, en, pt, x-default -> /es/...)
 *    in `<head>` across all public routes (static, blog article, indexable album detail).
 * 3. Properly localized titles/metadata/OG/JSON-LD with zero Spanish leakage on /en and /pt
 *    and zero duplicated brand suffixes (`| CambioCromos | CambioCromos`).
 * 4. `noindex` robots meta and zero canonicals pointing to unprefixed URLs on auth & internal routes.
 * 5. `/sitemap.xml` excludes `/explorar/<id>`, includes all public legal routes, and points every
 *    `x-default` alternate at `/es...` (never unprefixed).
 * 6. `/robots.txt` keeps public and noindex-crawlable routes accessible while blocking internal API/admin paths.
 * 7. Real browser (post-hydration DOM) verification on key routes.
 */

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const EXPECTED_ORIGIN = (process.env.SEO_CANONICAL_ORIGIN || BASE_URL).replace(/\/$/, '');

const LOCALES = ['es', 'en', 'pt'] as const;
type Locale = (typeof LOCALES)[number];

const OG_LOCALES: Record<Locale, string> = {
  es: 'es_ES',
  en: 'en_US',
  pt: 'pt_BR',
};

const STATIC_PUBLIC_PATHS = [
  '',
  '/albumes',
  '/explorar',
  '/blog',
  '/advertise',
  '/legal/about',
  '/legal/faq',
  '/legal/contact',
  '/legal/cookies',
  '/legal/privacy',
  '/legal/terms',
] as const;

interface ParsedHead {
  htmlLang: string | null;
  title: string;
  canonicals: string[];
  hreflangs: Array<{ hreflang: string; href: string }>;
  robots: string[];
  ogUrl: string | null;
  ogLocale: string | null;
  description: string | null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const value = decodeHtmlEntities(match[2] ?? match[3] ?? '');
    attrs[key] = value;
  }
  return attrs;
}

function parseHeadFromHtml(html: string): ParsedHead {
  const htmlTagMatch = html.match(/<html\b[^>]*>/i);
  const htmlAttrs = htmlTagMatch ? parseAttributes(htmlTagMatch[0]) : {};

  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  const head = headMatch ? headMatch[1] : '';

  const titleMatch = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].trim()) : '';

  const canonicals: string[] = [];
  const hreflangs: Array<{ hreflang: string; href: string }> = [];
  const linkRegex = /<link\b[^>]*>/gi;
  let linkMatch: RegExpExecArray | null;
  while ((linkMatch = linkRegex.exec(head)) !== null) {
    const attrs = parseAttributes(linkMatch[0]);
    const relTokens = (attrs.rel || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (relTokens.includes('canonical') && attrs.href) {
      canonicals.push(attrs.href);
    }
    if (relTokens.includes('alternate') && attrs.hreflang && attrs.href) {
      hreflangs.push({ hreflang: attrs.hreflang.toLowerCase(), href: attrs.href });
    }
  }

  const robots: string[] = [];
  let ogUrl: string | null = null;
  let ogLocale: string | null = null;
  let description: string | null = null;

  const metaRegex = /<meta\b[^>]*>/gi;
  let metaMatch: RegExpExecArray | null;
  while ((metaMatch = metaRegex.exec(head)) !== null) {
    const attrs = parseAttributes(metaMatch[0]);
    const name = (attrs.name || '').toLowerCase();
    const property = (attrs.property || '').toLowerCase();
    const content = attrs.content ?? '';

    if (name === 'robots') {
      robots.push(content.toLowerCase());
    }
    if (name === 'description' && description === null) {
      description = content;
    }
    if (property === 'og:url' && ogUrl === null) {
      ogUrl = content;
    }
    if (property === 'og:locale' && ogLocale === null) {
      ogLocale = content;
    }
  }

  return {
    htmlLang: htmlAttrs.lang ?? null,
    title,
    canonicals,
    hreflangs,
    robots,
    ogUrl,
    ogLocale,
    description,
  };
}

function extractJsonLd(html: string): Array<Record<string, unknown>> {
  const blocks: Array<Record<string, unknown>> = [];
  const scriptRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const parsed = JSON.parse(match[1]) as Record<string, unknown>;
    blocks.push(parsed);
  }
  return blocks;
}

function assertNoDoubledBrandSuffix(title: string, contextLabel: string): void {
  expect(title.length, `Title should be non-empty on ${contextLabel}`).toBeGreaterThan(0);
  expect(
    title,
    `Title must not duplicate brand suffix on ${contextLabel}: "${title}"`
  ).not.toMatch(/\|\s*Cambio\s*Cromos\s*\|\s*Cambio\s*Cromos/i);
  const brandOccurrences = title.match(/Cambio\s*Cromos/gi) ?? [];
  expect(
    brandOccurrences.length,
    `Brand name should appear at most once in title on ${contextLabel}: "${title}"`
  ).toBeLessThanOrEqual(1);
}

async function fetchAndVerifyIndexableRoute(
  request: APIRequestContext,
  locale: Locale,
  routePath: string
): Promise<{ html: string; head: ParsedHead }> {
  const fullPath = `/${locale}${routePath}`;
  const response = await request.get(`${BASE_URL}${fullPath}`, { maxRedirects: 0 });
  expect(response.status(), `Expected HTTP 200 on ${fullPath}`).toBe(200);

  const linkHeader = response.headers()['link'] ?? '';
  expect(
    linkHeader.toLowerCase(),
    `HTTP Link header must not contain hreflang on ${fullPath}`
  ).not.toContain('hreflang');

  const html = await response.text();
  const head = parseHeadFromHtml(html);

  // Confirm language attribute matches requested locale
  expect(head.htmlLang, `<html lang> mismatch on ${fullPath}`).toBe(locale);

  // Confirm exactly one self-referencing canonical inside <head>
  const expectedCanonical = `${EXPECTED_ORIGIN}/${locale}${routePath}`;
  expect(head.canonicals, `Canonical mismatch on ${fullPath}`).toEqual([expectedCanonical]);

  // Confirm reciprocal hreflang set (es, en, pt, x-default -> /es...)
  const expectedHreflangs: Record<string, string> = {
    es: `${EXPECTED_ORIGIN}/es${routePath}`,
    en: `${EXPECTED_ORIGIN}/en${routePath}`,
    pt: `${EXPECTED_ORIGIN}/pt${routePath}`,
    'x-default': `${EXPECTED_ORIGIN}/es${routePath}`,
  };

  expect(head.hreflangs.length, `Expected 4 hreflang links on ${fullPath}`).toBe(4);
  const actualHreflangMap = Object.fromEntries(
    head.hreflangs.map((item) => [item.hreflang, item.href])
  );
  expect(actualHreflangMap, `Hreflang map mismatch on ${fullPath}`).toEqual(expectedHreflangs);

  // Confirm OpenGraph URL and locale
  expect(head.ogUrl, `og:url mismatch on ${fullPath}`).toBe(expectedCanonical);
  expect(head.ogLocale, `og:locale mismatch on ${fullPath}`).toBe(OG_LOCALES[locale]);

  // Confirm indexable (no noindex in robots meta)
  for (const robotsValue of head.robots) {
    expect(robotsValue, `Public route ${fullPath} must not be noindex`).not.toContain('noindex');
  }

  // Confirm clean title without duplicated brand suffix
  assertNoDoubledBrandSuffix(head.title, fullPath);

  return { html, head };
}

test.describe('Multilingual SEO & i18n Integrity (Option A)', () => {
  test('HTTP Link response headers never emit hreflang on public, auth, or redirecting routes', async ({
    request,
  }) => {
    const routesToCheck = [
      '/',
      '/explorar',
      '/albumes',
      '/es',
      '/en',
      '/pt',
      '/es/albumes',
      '/en/explorar',
      '/pt/blog',
      '/es/advertise',
      '/es/legal/about',
      '/es/login',
      '/en/login',
      '/es/pro',
    ];

    for (const routePath of routesToCheck) {
      const response = await request.get(`${BASE_URL}${routePath}`, { maxRedirects: 0 });
      const linkHeader = response.headers()['link'] ?? '';
      expect(
        linkHeader.toLowerCase(),
        `Unexpected hreflang in HTTP Link header for ${routePath}: ${linkHeader}`
      ).not.toContain('hreflang');
    }
  });

  for (const routePath of STATIC_PUBLIC_PATHS) {
    const label = routePath || '/';

    test(`static public route "${label}" has clean self-referencing canonical, reciprocal hreflang, and OG tags in es/en/pt`, async ({
      request,
    }) => {
      for (const locale of LOCALES) {
        await fetchAndVerifyIndexableRoute(request, locale, routePath);
      }
    });
  }

  test('dynamic blog article slug has reciprocal hreflang, self-referencing canonical, and localized titles across es/en/pt', async ({
    request,
  }) => {
    const sitemapRes = await request.get(`${BASE_URL}/sitemap.xml`);
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();

    const blogMatch = sitemapXml.match(/<loc>[^<]*\/es\/blog\/([^</]+)<\/loc>/);
    expect(blogMatch, 'Expected at least one blog article URL in /sitemap.xml').not.toBeNull();
    const slug = blogMatch![1];

    const titlesByLocale: Partial<Record<Locale, string>> = {};
    for (const locale of LOCALES) {
      const { head } = await fetchAndVerifyIndexableRoute(request, locale, `/blog/${slug}`);
      titlesByLocale[locale] = head.title;
    }

    expect(
      titlesByLocale.en,
      `English blog article title for /en/blog/${slug} should differ from Spanish`
    ).not.toBe(titlesByLocale.es);
  });

  test('dynamic indexable album detail slug has reciprocal hreflang, self-referencing canonical, and localized OG tags across es/en/pt', async ({
    request,
  }) => {
    const sitemapRes = await request.get(`${BASE_URL}/sitemap.xml`);
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();

    let slug = sitemapXml.match(/<loc>[^<]*\/es\/albumes\/([^</]+)<\/loc>/)?.[1] ?? null;

    if (!slug) {
      const albumesRes = await request.get(`${BASE_URL}/es/albumes`);
      expect(albumesRes.status()).toBe(200);
      const albumesHtml = await albumesRes.text();
      slug = albumesHtml.match(/href="[^"]*\/es\/albumes\/([^"?#/]+)"/)?.[1] ?? null;
    }

    test.skip(
      !slug,
      'No indexable public album slug returned by current database (re-run against migrated or production DB to exercise live album detail pages)'
    );

    const titlesByLocale: Partial<Record<Locale, string>> = {};
    for (const locale of LOCALES) {
      const { head } = await fetchAndVerifyIndexableRoute(request, locale, `/albumes/${slug}`);
      titlesByLocale[locale] = head.title;
    }

    expect(
      titlesByLocale.en,
      `English album detail title suffix should differ from Spanish on /en/albumes/${slug}`
    ).not.toBe(titlesByLocale.es);
  });

  test('nonexistent album detail slug returns 404 with noindex and no Link hreflang header', async ({
    request,
  }) => {
    for (const locale of LOCALES) {
      const fullPath = `/${locale}/albumes/nonexistent-album-seo-check`;
      const response = await request.get(`${BASE_URL}${fullPath}`, { maxRedirects: 0 });
      expect(response.status(), `Expected 404 on ${fullPath}`).toBe(404);
      expect((response.headers()['link'] ?? '').toLowerCase()).not.toContain('hreflang');
      const head = parseHeadFromHtml(await response.text());
      expect(head.robots.some((v) => v.includes('noindex'))).toBe(true);
      expect(head.canonicals).toEqual([]);
    }
  });

  test('legacy album slugs return single-hop 308 redirects across es/en/pt and unprefixed paths', async ({
    request,
  }) => {
    for (const { from, to } of ALBUM_SLUG_REDIRECTS) {
      for (const locale of LOCALES) {
        const legacyPath = `/${locale}/albumes/${from}`;
        const expectedDestination = `/${locale}/albumes/${to}`;

        const response = await request.get(`${BASE_URL}${legacyPath}`, {
          maxRedirects: 0,
        });
        expect(
          response.status(),
          `Expected HTTP 308 on ${legacyPath}`
        ).toBe(308);
        expect(
          response.headers()['location'],
          `Unexpected redirect Location for ${legacyPath}`
        ).toBe(expectedDestination);
        expect(
          (response.headers()['link'] ?? '').toLowerCase(),
          `HTTP Link header must not contain hreflang on ${legacyPath}`
        ).not.toContain('hreflang');

        // Verify query parameters are preserved across the 308 redirect
        const queryResponse = await request.get(
          `${BASE_URL}${legacyPath}?utm_source=gsc`,
          { maxRedirects: 0 }
        );
        expect(queryResponse.status()).toBe(308);
        expect(queryResponse.headers()['location']).toBe(
          `${expectedDestination}?utm_source=gsc`
        );
      }

      // Unprefixed legacy path must redirect directly to /es/albumes/<to> in a single 308 hop
      const unprefixedPath = `/albumes/${from}`;
      const unprefixedResponse = await request.get(
        `${BASE_URL}${unprefixedPath}`,
        { maxRedirects: 0 }
      );
      expect(
        unprefixedResponse.status(),
        `Expected single-hop HTTP 308 on ${unprefixedPath}`
      ).toBe(308);
      expect(
        unprefixedResponse.headers()['location'],
        `Unexpected redirect Location for ${unprefixedPath}`
      ).toBe(`/es/albumes/${to}`);
    }
  });

  test('canonical destinations of legacy album redirects return HTTP 200 with full multilingual SEO in es/en/pt', async ({
    request,
  }) => {
    const sitemapRes = await request.get(`${BASE_URL}/sitemap.xml`);
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();

    const hasOfficialAlbumsInSitemap = /<loc>[^<]*\/es\/albumes\/[^</]+<\/loc>/.test(
      sitemapXml
    );
    test.skip(
      !hasOfficialAlbumsInSitemap,
      'No official album slugs returned by current database (re-run against migrated or production DB to exercise live redirect destinations)'
    );

    const uniqueTargets = [...new Set(ALBUM_SLUG_REDIRECTS.map((r) => r.to))];
    for (const targetSlug of uniqueTargets) {
      for (const locale of LOCALES) {
        expect(
          sitemapXml,
          `Expected /${locale}/albumes/${targetSlug} to be listed in /sitemap.xml`
        ).toContain(`<loc>${EXPECTED_ORIGIN}/${locale}/albumes/${targetSlug}</loc>`);
        await fetchAndVerifyIndexableRoute(request, locale, `/albumes/${targetSlug}`);
      }
    }
  });

  test('localized titles and JSON-LD have no Spanish leakage on /en and /pt and no duplicated brand suffix', async ({
    request,
  }) => {
    // Home pages
    const esHome = await fetchAndVerifyIndexableRoute(request, 'es', '');
    const enHome = await fetchAndVerifyIndexableRoute(request, 'en', '');
    const ptHome = await fetchAndVerifyIndexableRoute(request, 'pt', '');

    expect(esHome.head.title).toBe('CambioCromos — Intercambia cromos y cartas coleccionables');
    expect(enHome.head.title).toBe('CambioCromos — Trade Stickers & Trading Cards');
    expect(ptHome.head.title).toBe('CambioCromos — Troque figurinhas e cartas colecionáveis');
    expect(enHome.head.title).not.toMatch(/Intercambia|\bcromos\b/i);
    expect(ptHome.head.title).not.toMatch(/Intercambia/i);
    expect(enHome.head.description).not.toMatch(/Intercambia|coleccionistas/i);

    const enHomeJsonLd = extractJsonLd(enHome.html);
    const enWebsiteLd = enHomeJsonLd.find((item) => item['@type'] === 'WebSite');
    expect(enWebsiteLd).toBeDefined();
    expect(enWebsiteLd?.inLanguage).toBe('en');
    expect(enWebsiteLd?.url).toBe(`${EXPECTED_ORIGIN}/en`);

    // Explorar pages
    const esExplorar = await fetchAndVerifyIndexableRoute(request, 'es', '/explorar');
    const enExplorar = await fetchAndVerifyIndexableRoute(request, 'en', '/explorar');
    const ptExplorar = await fetchAndVerifyIndexableRoute(request, 'pt', '/explorar');

    expect(esExplorar.head.title).toBe('Explorar Cromos | CambioCromos');
    expect(enExplorar.head.title).toBe('Explore Stickers | CambioCromos');
    expect(ptExplorar.head.title).toBe('Explorar Figurinhas | CambioCromos');

    const enExplorarJsonLd = extractJsonLd(enExplorar.html);
    const enCollectionLd = enExplorarJsonLd.find((item) => item['@type'] === 'CollectionPage');
    expect(enCollectionLd?.url).toBe(`${EXPECTED_ORIGIN}/en/explorar`);

    // Albumes pages (specifically checks fix for doubled "| CambioCromos | CambioCromos")
    const esAlbumes = await fetchAndVerifyIndexableRoute(request, 'es', '/albumes');
    const enAlbumes = await fetchAndVerifyIndexableRoute(request, 'en', '/albumes');
    const ptAlbumes = await fetchAndVerifyIndexableRoute(request, 'pt', '/albumes');

    expect(esAlbumes.head.title).toBe('Álbumes y Colecciones de Cromos | CambioCromos');
    expect(enAlbumes.head.title).toBe('Sticker Albums & Collections | CambioCromos');
    expect(ptAlbumes.head.title).toBe('Álbuns e Coleções de Cromos | CambioCromos');

    // Legal pages in English must have English titles
    const expectedEnglishLegalTitles: Record<string, string> = {
      '/legal/about': 'About Us | CambioCromos',
      '/legal/faq': 'Frequently Asked Questions | CambioCromos',
      '/legal/contact': 'Contact | CambioCromos',
      '/legal/cookies': 'Cookie Policy | CambioCromos',
      '/legal/privacy': 'Privacy Policy | CambioCromos',
      '/legal/terms': 'Terms of Service | CambioCromos',
    };

    for (const [legalPath, expectedTitle] of Object.entries(expectedEnglishLegalTitles)) {
      const { head } = await fetchAndVerifyIndexableRoute(request, 'en', legalPath);
      expect(head.title, `Unexpected title on /en${legalPath}`).toBe(expectedTitle);
    }
  });

  test('auth and internal routes emit noindex and never emit canonicals or og:url to unprefixed URLs', async ({
    request,
  }) => {
    const directNoIndexRoutes = [
      { path: '/es/login', expectedTitle: 'Iniciar Sesión | CambioCromos' },
      { path: '/en/login', expectedTitle: 'Log In | CambioCromos' },
      { path: '/pt/login', expectedTitle: 'Iniciar Sessão | CambioCromos' },
      { path: '/es/signup', expectedTitle: 'Crear Cuenta | CambioCromos' },
      { path: '/en/signup', expectedTitle: 'Create Account | CambioCromos' },
      { path: '/es/forgot-password', expectedTitle: 'Recuperar Contraseña | CambioCromos' },
      { path: '/en/forgot-password', expectedTitle: 'Recover Password | CambioCromos' },
      { path: '/es/pro' },
      { path: '/en/pro' },
      { path: '/es/marketplace' },
      { path: '/en/marketplace' },
      { path: '/es/alertas' },
      { path: '/es/intercambios' },
      { path: '/es/intercambios/buscar' },
      { path: '/es/users/nonexistent-user-seo-check' },
      { path: '/es/~offline' },
    ];

    for (const route of directNoIndexRoutes) {
      const response = await request.get(`${BASE_URL}${route.path}`, { maxRedirects: 0 });
      expect(response.status(), `Expected 200 on ${route.path}`).toBe(200);

      const linkHeader = response.headers()['link'] ?? '';
      expect(linkHeader.toLowerCase(), `No Link hreflang on ${route.path}`).not.toContain(
        'hreflang'
      );

      const html = await response.text();
      const head = parseHeadFromHtml(html);

      expect(
        head.robots.some((value) => value.includes('noindex')),
        `Expected robots noindex on ${route.path}, got: ${JSON.stringify(head.robots)}`
      ).toBe(true);

      expect(
        head.canonicals,
        `Auth/internal route ${route.path} should not emit a canonical link`
      ).toEqual([]);

      if (head.ogUrl) {
        expect(
          head.ogUrl,
          `og:url on ${route.path} must not point to an unprefixed URL`
        ).toMatch(/^https?:\/\/[^/]+\/(es|en|pt)(\/|$)/);
      }

      assertNoDoubledBrandSuffix(head.title, route.path);
      if (route.expectedTitle) {
        expect(head.title, `Unexpected title on ${route.path}`).toBe(route.expectedTitle);
      }
    }

    // Listing detail (/explorar/[id]) is intentionally noindex, follow with localized self-canonical (no hreflang)
    const listingRes = await request.get(`${BASE_URL}/es/explorar/999999999`, { maxRedirects: 0 });
    expect(listingRes.status()).toBe(200);
    const listingHead = parseHeadFromHtml(await listingRes.text());
    expect(listingHead.robots.some((v) => v.includes('noindex'))).toBe(true);
    expect(listingHead.canonicals).toEqual([`${EXPECTED_ORIGIN}/es/explorar/999999999`]);
    expect(listingHead.hreflangs).toEqual([]);

    // Middleware-protected routes redirect unauthenticated users to localized login (which is noindex)
    for (const protectedPath of ['/es/dashboard', '/en/profile', '/es/admin', '/es/chats']) {
      const res = await request.get(`${BASE_URL}${protectedPath}`, { maxRedirects: 0 });
      expect([302, 307, 308]).toContain(res.status());
      const location = res.headers()['location'] ?? '';
      expect(location, `${protectedPath} should redirect to localized login`).toMatch(
        /\/(es|en|pt)\/login/
      );
    }
  });

  test('/sitemap.xml excludes /explorar/<id>, includes all public legal pages, and keeps all x-default alternates on /es...', async ({
    request,
  }) => {
    const response = await request.get(`${BASE_URL}/sitemap.xml`);
    expect(response.status()).toBe(200);

    const xml = await response.text();

    // Must NEVER contain noindex listing detail URLs (/explorar/<numeric id>)
    expect(xml).not.toMatch(/\/explorar\/\d+/);

    // Must NEVER contain auth or internal pages
    expect(xml).not.toMatch(/\/(login|signup|forgot-password|dashboard|admin|marketplace|pro)(<|\/|")/);

    // Extract all <loc> entries
    const locMatches = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locMatches.length).toBeGreaterThan(30);

    // Every <loc> must use a localized prefix
    for (const loc of locMatches) {
      expect(loc, `Sitemap <loc> must be locale-prefixed: ${loc}`).toMatch(
        new RegExp(`^${EXPECTED_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(es|en|pt)(/|$)`)
      );
    }

    // All static public routes (including all 6 legal routes) must exist for every locale
    const locSet = new Set(locMatches);
    for (const routePath of STATIC_PUBLIC_PATHS) {
      for (const locale of LOCALES) {
        const expectedLoc = `${EXPECTED_ORIGIN}/${locale}${routePath}`;
        expect(locSet.has(expectedLoc), `Missing expected sitemap entry: ${expectedLoc}`).toBe(true);
      }
    }

    // Every x-default alternate link must point to /es (or /es/...), NEVER unprefixed
    const xDefaultLinks = [
      ...xml.matchAll(/<xhtml:link\b[^>]*hreflang="x-default"[^>]*>/gi),
    ].map((m) => parseAttributes(m[0]).href);
    expect(xDefaultLinks.length).toBe(locMatches.length);

    const escapedOrigin = EXPECTED_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const esPrefixRegex = new RegExp(`^${escapedOrigin}/es(/|$)`);
    for (const href of xDefaultLinks) {
      expect(href, `Sitemap x-default must point to /es...: ${href}`).toMatch(esPrefixRegex);
    }
  });

  test('/robots.txt exposes sitemap and allows crawling of public & noindex-observable pages while blocking admin/api', async ({
    request,
  }) => {
    const response = await request.get(`${BASE_URL}/robots.txt`);
    expect(response.status()).toBe(200);
    const body = await response.text();

    expect(body).toContain(`Sitemap: ${EXPECTED_ORIGIN}/sitemap.xml`);
    expect(body).toContain('Disallow: /api/');
    expect(body).toContain('Disallow: /admin/');
    expect(body).toContain('Disallow: /*/admin/');
    expect(body).toContain('Disallow: /auth/callback');

    // Public and noindex-discoverable auth routes must NOT be blocked in robots.txt
    expect(body).not.toContain('Disallow: /forgot-password');
    expect(body).not.toContain('Disallow: /es/login');
    expect(body).not.toContain('Disallow: /en/login');
    expect(body).not.toContain('Disallow: /es/pro');
  });

  test('browser DOM post-hydration matches canonical, hreflang, title, and robots expectations', async ({
    page,
  }) => {
    // Check /en home in live Chromium DOM
    const homeRes = await page.goto(`${BASE_URL}/en`, { waitUntil: 'domcontentloaded' });
    expect(homeRes?.status()).toBe(200);
    expect((homeRes?.headers()['link'] ?? '').toLowerCase()).not.toContain('hreflang');
    await expect(page).toHaveTitle('CambioCromos — Trade Stickers & Trading Cards');

    const homeCanonical = await page.locator('head link[rel="canonical"]').getAttribute('href');
    expect(homeCanonical).toBe(`${EXPECTED_ORIGIN}/en`);

    const homeHreflangs = await page.locator('head link[rel="alternate"][hreflang]').evaluateAll(
      (els) =>
        Object.fromEntries(
          els.map((el) => [el.getAttribute('hreflang') ?? '', el.getAttribute('href') ?? ''])
        )
    );
    expect(homeHreflangs).toEqual({
      es: `${EXPECTED_ORIGIN}/es`,
      en: `${EXPECTED_ORIGIN}/en`,
      pt: `${EXPECTED_ORIGIN}/pt`,
      'x-default': `${EXPECTED_ORIGIN}/es`,
    });

    // Check /en/explorar in live Chromium DOM
    const explorarRes = await page.goto(`${BASE_URL}/en/explorar`, {
      waitUntil: 'domcontentloaded',
    });
    expect(explorarRes?.status()).toBe(200);
    await expect(page).toHaveTitle('Explore Stickers | CambioCromos');
    expect(await page.locator('head link[rel="canonical"]').getAttribute('href')).toBe(
      `${EXPECTED_ORIGIN}/en/explorar`
    );

    // Check /es/albumes in live Chromium DOM (no doubled brand suffix)
    const albumesRes = await page.goto(`${BASE_URL}/es/albumes`, {
      waitUntil: 'domcontentloaded',
    });
    expect(albumesRes?.status()).toBe(200);
    await expect(page).toHaveTitle('Álbumes y Colecciones de Cromos | CambioCromos');

    // Check /en/login in live Chromium DOM (noindex, nofollow, no canonical)
    const loginRes = await page.goto(`${BASE_URL}/en/login`, { waitUntil: 'domcontentloaded' });
    expect(loginRes?.status()).toBe(200);
    await expect(page).toHaveTitle('Log In | CambioCromos');
    const loginRobots = await page.locator('head meta[name="robots"]').getAttribute('content');
    expect(loginRobots?.toLowerCase()).toContain('noindex');
    expect(await page.locator('head link[rel="canonical"]').count()).toBe(0);
  });
});
