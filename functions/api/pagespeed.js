// PageSpeed Insights — Cloudflare Pages Function.
// Route: /api/pagespeed
// Method: GET with query params ?url=<url>&strategy=<mobile|desktop>
// Auth: PageSpeed API key via PAGESPEED_API_KEY secret.
// Key restricted to pagespeedonline.googleapis.com only.

import { checkAdminAuth } from './admin-auth.js';

const PAGESPEED_ENDPOINT = 'https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed';

export async function onRequestGet({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const url = new URL(request.url);
  const targetUrl = url.searchParams.get('url');
  const strategy = url.searchParams.get('strategy') || 'mobile';

  if (!targetUrl) {
    return Response.json(
      { ok: false, error: 'missing-url', message: 'Provide ?url=<target URL>' },
      { status: 400 }
    );
  }

  const apiKey = env.PAGESPEED_API_KEY;
  if (!apiKey) {
    return Response.json(
      { ok: false, error: 'missing-config', message: 'PAGESPEED_API_KEY secret not configured' },
      { status: 503 }
    );
  }

  try {
    const psUrl = new URL(PAGESPEED_ENDPOINT);
    psUrl.searchParams.set('url', targetUrl);
    psUrl.searchParams.set('strategy', strategy);
    psUrl.searchParams.set('key', apiKey);

    const resp = await fetch(psUrl.toString());

    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      return Response.json(
        { ok: false, error: 'pagespeed-api-error', status: resp.status, detail: bodyText.substring(0, 300) },
        { status: resp.status }
      );
    }

    const data = await resp.json();
    const lighthouse = data.lighthouseResult || {};
    const categories = lighthouse.categories || {};

    return Response.json({
      ok: true,
      url: targetUrl,
      strategy,
      score: {
        performance: categories.performance ? Math.round(categories.performance.score * 100) : null,
        accessibility: categories.accessibility ? Math.round(categories.accessibility.score * 100) : null,
        bestPractices: categories['best-practices'] ? Math.round(categories['best-practices'].score * 100) : null,
        seo: categories.seo ? Math.round(categories.seo.score * 100) : null,
        pwa: categories.pwa ? Math.round(categories.pwa.score * 100) : null,
      },
      coreWebVitals: lighthouse.audits ? {
        lcp: lighthouse.audits['largest-contentful-paint'] ? lighthouse.audits['largest-contentful-paint'].numericValue : null,
        cls: lighthouse.audits['cumulative-layout-shift'] ? lighthouse.audits['cumulative-layout-shift'].numericValue : null,
        inp: lighthouse.audits['interaction-to-next-paint'] ? lighthouse.audits['interaction-to-next-paint'].numericValue : null,
      } : null,
    }, {
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: 'internal-error', message: err.message },
      { status: 500 }
    );
  }
}
