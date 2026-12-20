// SEO Dashboard API function tests — EasyWorkTools.online
// Tests auth patterns, config checks, error handling, and response formats
// for all new Cloudflare Pages Functions. Uses mocked fetch; no real API calls.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// ---------------------------------------------------------------------------
// Helper: create mock Pages Function context
// ---------------------------------------------------------------------------

function mockRequest(url, init = {}) {
  return new Request(url, init);
}

function mockEnv(secrets = {}) {
  return new Proxy(secrets, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return undefined;
    },
  });
}

// ---------------------------------------------------------------------------
// 1. seo-utils.js auth tests
// ---------------------------------------------------------------------------

test('seo-utils: googleAuthHeaders uses Service Account JWT (no OAuth client credentials)', () => {
  const source = fs.readFileSync('functions/api/seo-utils.js', 'utf8');
  assert.ok(source.includes('saKeyJson'), 'Accepts SA key JSON as parameter');
  assert.ok(source.includes('crypto.subtle.importKey'), 'Uses Web Crypto for RSA key import');
  assert.ok(source.includes('RSASSA-PKCS1-v1_5'), 'Signs JWT with RS256');
  assert.ok(source.includes('oauth2.googleapis.com/token'), 'Exchanges JWT for OAuth token');
  assert.ok(!source.includes('GOOGLE_CLIENT_ID'), 'No OAuth Client ID');
  assert.ok(!source.includes('GOOGLE_CLIENT_SECRET'), 'No OAuth Client Secret');
  assert.ok(!source.includes('GOOGLE_REFRESH_TOKEN'), 'No OAuth Refresh Token');
  assert.ok(source.includes('scopes'), 'Accepts scopes as parameter');
});

test('seo-utils: getGoogleAccessToken parses SA key and imports private key', () => {
  const source = fs.readFileSync('functions/api/seo-utils.js', 'utf8');
  assert.ok(source.includes('JSON.parse(saKeyJson)'), 'Parses SA key JSON');
  assert.ok(source.includes('keyData.private_key'), 'Reads private_key from SA key');
  assert.ok(source.includes('keyData.client_email'), 'Reads client_email from SA key');
});

// ---------------------------------------------------------------------------
// 2. gsc-inspect.js tests (existing function, verified for consistency)
// ---------------------------------------------------------------------------

test('gsc-inspect: requires url query parameter', () => {
  const source = fs.readFileSync('functions/api/gsc-inspect.js', 'utf8');
  assert.ok(source.includes('missing-url'), 'Returns missing-url error');
  assert.ok(source.includes('status: 400'), 'Returns 400 for missing url');
});

test('gsc-inspect: requires GOOGLE_SERVICE_ACCOUNT_JSON secret', () => {
  const source = fs.readFileSync('functions/api/gsc-inspect.js', 'utf8');
  assert.ok(source.includes('GOOGLE_SERVICE_ACCOUNT_JSON'), 'Reads SA key from env');
  assert.ok(source.includes('status: 503'), 'Returns 503 when config missing');
  assert.ok(source.includes('missing-config'), 'Returns missing-config error');
});

test('gsc-inspect: uses webmasters.readonly scope', () => {
  const source = fs.readFileSync('functions/api/gsc-inspect.js', 'utf8');
  assert.ok(source.includes('webmasters.readonly'), 'Uses readonly scope');
  assert.ok(source.includes('urlInspection/index'), 'Calls GSC URL Inspection endpoint');
});

test('gsc-inspect: returns verdict, coverageState, indexingState, lastCrawlTime, googleCanonical', () => {
  const source = fs.readFileSync('functions/api/gsc-inspect.js', 'utf8');
  assert.ok(source.includes('verdict'), 'Returns verdict');
  assert.ok(source.includes('coverageState'), 'Returns coverageState');
  assert.ok(source.includes('indexingState'), 'Returns indexingState');
  assert.ok(source.includes('lastCrawlTime'), 'Returns lastCrawlTime');
  assert.ok(source.includes('googleCanonical'), 'Returns googleCanonical');
});

// ---------------------------------------------------------------------------
// 3. gsc-analytics.js tests (new function)
// ---------------------------------------------------------------------------

test('gsc-analytics: requires startDate and endDate query parameters', () => {
  const source = fs.readFileSync('functions/api/gsc-analytics.js', 'utf8');
  assert.ok(source.includes('missing-dates'), 'Returns missing-dates error');
  assert.ok(source.includes('status: 400'), 'Returns 400 for missing dates');
  assert.ok(source.includes('startDate'), 'Reads startDate param');
  assert.ok(source.includes('endDate'), 'Reads endDate param');
});

test('gsc-analytics: supports dimensions and rowLimit parameters', () => {
  const source = fs.readFileSync('functions/api/gsc-analytics.js', 'utf8');
  assert.ok(source.includes('dimensions'), 'Supports dimensions param');
  assert.ok(source.includes('rowLimit'), 'Supports rowLimit param');
  assert.ok(source.includes('searchAnalytics/query'), 'Calls GSC Search Analytics endpoint');
});

test('gsc-analytics: requires GOOGLE_SERVICE_ACCOUNT_JSON secret', () => {
  const source = fs.readFileSync('functions/api/gsc-analytics.js', 'utf8');
  assert.ok(source.includes('GOOGLE_SERVICE_ACCOUNT_JSON'), 'Reads SA key from env');
  assert.ok(source.includes('status: 503'), 'Returns 503 when config missing');
  assert.ok(source.includes('missing-config'), 'Returns missing-config error');
});

test('gsc-analytics: uses webmasters.readonly scope', () => {
  const source = fs.readFileSync('functions/api/gsc-analytics.js', 'utf8');
  assert.ok(source.includes('webmasters.readonly'), 'Uses readonly scope');
});

test('gsc-analytics: returns clicks, impressions, ctr, position per row', () => {
  const source = fs.readFileSync('functions/api/gsc-analytics.js', 'utf8');
  assert.ok(source.includes('clicks'), 'Returns clicks');
  assert.ok(source.includes('impressions'), 'Returns impressions');
  assert.ok(source.includes('ctr'), 'Returns ctr');
  assert.ok(source.includes('position'), 'Returns position');
});

test('gsc-analytics: caps rowLimit between 1 and 25000', () => {
  const source = fs.readFileSync('functions/api/gsc-analytics.js', 'utf8');
  assert.ok(source.includes('Math.min(Math.max(rowLimit, 1), 25000)'), 'Clamps rowLimit to 1-25000');
});

// ---------------------------------------------------------------------------
// 4. gsc-sitemaps.js tests (new function)
// ---------------------------------------------------------------------------

test('gsc-sitemaps: supports optional siteUrl parameter', () => {
  const source = fs.readFileSync('functions/api/gsc-sitemaps.js', 'utf8');
  assert.ok(source.includes('siteUrl'), 'Supports siteUrl param');
  assert.ok(source.includes('/sitemaps'), 'Calls GSC Sitemaps endpoint');
});

test('gsc-sitemaps: requires GOOGLE_SERVICE_ACCOUNT_JSON secret', () => {
  const source = fs.readFileSync('functions/api/gsc-sitemaps.js', 'utf8');
  assert.ok(source.includes('GOOGLE_SERVICE_ACCOUNT_JSON'), 'Reads SA key from env');
  assert.ok(source.includes('status: 503'), 'Returns 503 when config missing');
});

test('gsc-sitemaps: returns sitemap path, type, errors, warnings, urls, lastSubmitted', () => {
  const source = fs.readFileSync('functions/api/gsc-sitemaps.js', 'utf8');
  assert.ok(source.includes('path'), 'Returns sitemap path');
  assert.ok(source.includes('type'), 'Returns sitemap type');
  assert.ok(source.includes('errors'), 'Returns errors count');
  assert.ok(source.includes('warnings'), 'Returns warnings count');
  assert.ok(source.includes('urls'), 'Returns urls count');
  assert.ok(source.includes('lastSubmitted'), 'Returns lastSubmitted');
});

// ---------------------------------------------------------------------------
// 5. gsc-batch-inspect.js tests (new function)
// ---------------------------------------------------------------------------

test('gsc-batch-inspect: requires POST with JSON body containing urls array', () => {
  const source = fs.readFileSync('functions/api/gsc-batch-inspect.js', 'utf8');
  assert.ok(source.includes('onRequestPost'), 'Handles POST method');
  assert.ok(source.includes('missing-urls'), 'Returns missing-urls for empty urls');
  assert.ok(source.includes('status: 400'), 'Returns 400 for invalid input');
});

test('gsc-batch-inspect: limits to 10 URLs per request', () => {
  const source = fs.readFileSync('functions/api/gsc-batch-inspect.js', 'utf8');
  assert.ok(source.includes('MAX_URLS_PER_REQUEST'), 'Has max URLs constant');
  assert.ok(source.includes('too-many-urls'), 'Returns too-many-urls error');
});

test('gsc-batch-inspect: validates each URL with URL constructor', () => {
  const source = fs.readFileSync('functions/api/gsc-batch-inspect.js', 'utf8');
  assert.ok(source.includes('new URL(u)'), 'Validates URLs');
  assert.ok(source.includes('invalid-url'), 'Returns invalid-url error');
});

test('gsc-batch-inspect: requires GOOGLE_SERVICE_ACCOUNT_JSON secret', () => {
  const source = fs.readFileSync('functions/api/gsc-batch-inspect.js', 'utf8');
  assert.ok(source.includes('GOOGLE_SERVICE_ACCOUNT_JSON'), 'Reads SA key from env');
  assert.ok(source.includes('status: 503'), 'Returns 503 when config missing');
});

test('gsc-batch-inspect: uses 2 second delay between inspections', () => {
  const source = fs.readFileSync('functions/api/gsc-batch-inspect.js', 'utf8');
  assert.ok(source.includes('INSPECTION_DELAY_MS'), 'Has delay constant');
  assert.ok(source.includes('2000'), 'Uses 2000ms delay');
});

// ---------------------------------------------------------------------------
// 6. pagespeed.js tests (existing function, verified for consistency)
// ---------------------------------------------------------------------------

test('pagespeed: requires PAGESPEED_API_KEY secret', () => {
  const source = fs.readFileSync('functions/api/pagespeed.js', 'utf8');
  assert.ok(source.includes('PAGESPEED_API_KEY'), 'Reads PageSpeed key from env');
  assert.ok(source.includes('status: 503'), 'Returns 503 when config missing');
});

test('pagespeed: requires url query parameter', () => {
  const source = fs.readFileSync('functions/api/pagespeed.js', 'utf8');
  assert.ok(source.includes('missing-url'), 'Returns missing-url error');
  assert.ok(source.includes('status: 400'), 'Returns 400 for missing url');
});

test('pagespeed: supports mobile and desktop strategy', () => {
  const source = fs.readFileSync('functions/api/pagespeed.js', 'utf8');
  assert.ok(source.includes('strategy'), 'Supports strategy param');
  assert.ok(source.includes('pagespeedonline/v5/runPagespeed'), 'Calls PageSpeed API');
});

test('pagespeed: returns performance, accessibility, bestPractices, seo, pwa scores', () => {
  const source = fs.readFileSync('functions/api/pagespeed.js', 'utf8');
  assert.ok(source.includes('performance'), 'Returns performance score');
  assert.ok(source.includes('accessibility'), 'Returns accessibility score');
  assert.ok(source.includes('bestPractices'), 'Returns bestPractices score');
  assert.ok(source.includes('seo'), 'Returns seo score');
  assert.ok(source.includes('pwa'), 'Returns pwa score');
});

test('pagespeed: returns LCP, CLS, INP Core Web Vitals', () => {
  const source = fs.readFileSync('functions/api/pagespeed.js', 'utf8');
  assert.ok(source.includes('largest-contentful-paint'), 'Reads LCP audit');
  assert.ok(source.includes('cumulative-layout-shift'), 'Reads CLS audit');
  assert.ok(source.includes('interaction-to-next-paint'), 'Reads INP audit');
});

// ---------------------------------------------------------------------------
// 7. seo-dashboard.js tests (existing function, verified for consistency)
// ---------------------------------------------------------------------------

test('seo-dashboard: combines GSC, PageSpeed, and optional GA4', () => {
  const source = fs.readFileSync('functions/api/seo-dashboard.js', 'utf8');
  assert.ok(source.includes('results.gsc'), 'Includes GSC block');
  assert.ok(source.includes('results.pagespeed'), 'Includes PageSpeed block');
  assert.ok(source.includes('results.ga4'), 'Includes GA4 block');
});

test('seo-dashboard: GA4 is optional — skipped when GA4_PROPERTY_ID not set', () => {
  const source = fs.readFileSync('functions/api/seo-dashboard.js', 'utf8');
  assert.ok(source.includes('GA4_PROPERTY_ID not configured (optional)'), 'GA4 optional message');
  assert.ok(source.includes('analytics.readonly'), 'Uses analytics.readonly scope for GA4');
});

test('seo-dashboard: requires GOOGLE_SERVICE_ACCOUNT_JSON for GSC', () => {
  const source = fs.readFileSync('functions/api/seo-dashboard.js', 'utf8');
  assert.ok(source.includes('GOOGLE_SERVICE_ACCOUNT_JSON not configured'), 'GSC config error message');
});

test('seo-dashboard: requires PAGESPEED_API_KEY for PageSpeed', () => {
  const source = fs.readFileSync('functions/api/seo-dashboard.js', 'utf8');
  assert.ok(source.includes('PAGESPEED_API_KEY not configured'), 'PageSpeed config error message');
});

// ---------------------------------------------------------------------------
// 8. Common response format tests
// ---------------------------------------------------------------------------

test('all functions: return Cache-Control no-store and X-Robots-Tag noindex', () => {
  const files = [
    'functions/api/gsc-inspect.js',
    'functions/api/gsc-analytics.js',
    'functions/api/gsc-sitemaps.js',
    'functions/api/gsc-batch-inspect.js',
    'functions/api/pagespeed.js',
    'functions/api/seo-dashboard.js',
  ];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    assert.ok(source.includes('Cache-Control'), `${file}: sets Cache-Control`);
    assert.ok(source.includes('no-store'), `${file}: sets no-store`);
    assert.ok(source.includes('X-Robots-Tag'), `${file}: sets X-Robots-Tag`);
    assert.ok(source.includes('noindex'), `${file}: sets noindex`);
  }
});

test('all functions: use GOOGLE_SERVICE_ACCOUNT_JSON for GSC auth (no OAuth credentials)', () => {
  const gscFiles = [
    'functions/api/gsc-inspect.js',
    'functions/api/gsc-analytics.js',
    'functions/api/gsc-sitemaps.js',
    'functions/api/gsc-batch-inspect.js',
    'functions/api/seo-dashboard.js',
  ];
  for (const file of gscFiles) {
    const source = fs.readFileSync(file, 'utf8');
    assert.ok(source.includes('GOOGLE_SERVICE_ACCOUNT_JSON'), `${file}: reads SA key`);
    assert.ok(!source.includes('GOOGLE_CLIENT_ID'), `${file}: no OAuth Client ID`);
    assert.ok(!source.includes('GOOGLE_CLIENT_SECRET'), `${file}: no OAuth Client Secret`);
    assert.ok(!source.includes('GOOGLE_REFRESH_TOKEN'), `${file}: no OAuth Refresh Token`);
  }
});

test('all functions: import googleAuthHeaders from seo-utils.js', () => {
  const gscFiles = [
    'functions/api/gsc-inspect.js',
    'functions/api/gsc-analytics.js',
    'functions/api/gsc-sitemaps.js',
    'functions/api/gsc-batch-inspect.js',
    'functions/api/seo-dashboard.js',
  ];
  for (const file of gscFiles) {
    const source = fs.readFileSync(file, 'utf8');
    assert.ok(source.includes('./seo-utils.js'), `${file}: imports seo-utils`);
    assert.ok(source.includes('googleAuthHeaders'), `${file}: uses googleAuthHeaders`);
  }
});

// ---------------------------------------------------------------------------
// 9. Behavioral tests with mocked fetch for gsc-analytics
// ---------------------------------------------------------------------------

test('gsc-analytics: returns 503 when GOOGLE_SERVICE_ACCOUNT_JSON not configured', async () => {
  const { onRequestGet } = await import('../functions/api/gsc-analytics.js');
  const request = mockRequest('http://localhost/api/gsc-analytics?startDate=2026-01-01&endDate=2026-01-31&token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-config');
});

test('gsc-analytics: returns 400 when startDate missing', async () => {
  const { onRequestGet } = await import('../functions/api/gsc-analytics.js');
  const request = mockRequest('http://localhost/api/gsc-analytics?endDate=2026-01-31&token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', GOOGLE_SERVICE_ACCOUNT_JSON: '{}' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-dates');
});

test('gsc-analytics: returns 400 when endDate missing', async () => {
  const { onRequestGet } = await import('../functions/api/gsc-analytics.js');
  const request = mockRequest('http://localhost/api/gsc-analytics?startDate=2026-01-01&token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', GOOGLE_SERVICE_ACCOUNT_JSON: '{}' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-dates');
});

test('gsc-sitemaps: returns 503 when GOOGLE_SERVICE_ACCOUNT_JSON not configured', async () => {
  const { onRequestGet } = await import('../functions/api/gsc-sitemaps.js');
  const request = mockRequest('http://localhost/api/gsc-sitemaps?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-config');
});

test('gsc-batch-inspect: returns 503 when GOOGLE_SERVICE_ACCOUNT_JSON not configured', async () => {
  const { onRequestPost } = await import('../functions/api/gsc-batch-inspect.js');
  const request = mockRequest('http://localhost/api/gsc-batch-inspect', {
    method: 'POST',
    headers: { 'X-Admin-Token': 'test-admin-token' },
    body: JSON.stringify({ urls: ['https://easyworktools.online/'] }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-config');
});

test('gsc-batch-inspect: returns 400 for invalid JSON body', async () => {
  const { onRequestPost } = await import('../functions/api/gsc-batch-inspect.js');
  const request = mockRequest('http://localhost/api/gsc-batch-inspect', {
    method: 'POST',
    headers: { 'X-Admin-Token': 'test-admin-token' },
    body: 'not json',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', GOOGLE_SERVICE_ACCOUNT_JSON: '{}' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'invalid-body');
});

test('gsc-batch-inspect: returns 400 for empty urls array', async () => {
  const { onRequestPost } = await import('../functions/api/gsc-batch-inspect.js');
  const request = mockRequest('http://localhost/api/gsc-batch-inspect', {
    method: 'POST',
    headers: { 'X-Admin-Token': 'test-admin-token' },
    body: JSON.stringify({ urls: [] }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', GOOGLE_SERVICE_ACCOUNT_JSON: '{}' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-urls');
});

test('gsc-batch-inspect: returns 400 for invalid URL', async () => {
  const { onRequestPost } = await import('../functions/api/gsc-batch-inspect.js');
  const request = mockRequest('http://localhost/api/gsc-batch-inspect', {
    method: 'POST',
    headers: { 'X-Admin-Token': 'test-admin-token' },
    body: JSON.stringify({ urls: ['not-a-url'] }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', GOOGLE_SERVICE_ACCOUNT_JSON: '{}' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'invalid-url');
});

test('pagespeed: returns 503 when PAGESPEED_API_KEY not configured', async () => {
  const { onRequestGet } = await import('../functions/api/pagespeed.js');
  const request = mockRequest('http://localhost/api/pagespeed?url=https://example.com/&token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-config');
});

test('pagespeed: returns 400 when url missing', async () => {
  const { onRequestGet } = await import('../functions/api/pagespeed.js');
  const request = mockRequest('http://localhost/api/pagespeed?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', PAGESPEED_API_KEY: 'test-key' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-url');
});

test('seo-dashboard: returns 200 with all blocks even when secrets missing (graceful degradation)', async () => {
  const { onRequestGet } = await import('../functions/api/seo-dashboard.js');
  const request = mockRequest('http://localhost/api/seo-dashboard?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 200);
  const body = await response.json();
  assert.ok(body.targetUrl);
  assert.ok(body.gsc);
  assert.ok(body.pagespeed);
  assert.ok(body.ga4);
  assert.strictEqual(body.gsc.error, 'GOOGLE_SERVICE_ACCOUNT_JSON not configured');
  assert.strictEqual(body.pagespeed.error, 'PAGESPEED_API_KEY not configured');
  assert.strictEqual(body.ga4.error, 'GA4_PROPERTY_ID not configured (optional)');
});
