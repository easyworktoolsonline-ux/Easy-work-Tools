// SEO Monitoring Dashboard — Cloudflare Pages Function.
// Route: /api/seo-dashboard
// Method: GET
// Combines GSC and PageSpeed data. GA4 is optional — only included if GA4_PROPERTY_ID secret is set.
// Auth: Requires ADMIN_TOKEN via Authorization Bearer header or X-Admin-Token header.

import { checkAdminAuth } from './admin-auth.js';
import { googleAuthHeaders } from './seo-utils.js';

const GSC_INSPECTION_ENDPOINT = 'https://searchconsole.googleapis.com/webmasters/v3/sites';
const PAGESPEED_ENDPOINT = 'https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed';

export async function onRequestGet({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const url = new URL(request.url);
  const targetUrl = url.searchParams.get('url') || 'https://easyworktools.online/';

  const results = {
    targetUrl,
    gsc: null,
    pagespeed: null,
    ga4: null,
  };

  // --- GSC: URL Inspection (call Google API directly, not via /api/gsc-inspect) ---
  const saKeyJson = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (saKeyJson) {
    try {
      const headers = await googleAuthHeaders(saKeyJson, [
        'https://www.googleapis.com/auth/webmasters.readonly',
      ]);
      const encodedSite = encodeURIComponent('sc-domain:easyworktools.online');
      const encodedUrl = encodeURIComponent(targetUrl);
      const gscUrl = `${GSC_INSPECTION_ENDPOINT}/${encodedSite}/urlInspection/index?url=${encodedUrl}`;
      const gscResp = await fetch(gscUrl, { headers });
      if (gscResp.ok) results.gsc = await gscResp.json();
      else results.gsc = { ok: false, error: `HTTP ${gscResp.status}` };
    } catch (err) {
      results.gsc = { ok: false, error: err.message };
    }
  } else {
    results.gsc = { ok: false, error: 'GOOGLE_SERVICE_ACCOUNT_JSON not configured' };
  }

  // --- PageSpeed Insights (call PageSpeed API directly, not via /api/pagespeed) ---
  const apiKey = env.PAGESPEED_API_KEY;
  if (apiKey) {
    try {
      const psUrl = new URL(PAGESPEED_ENDPOINT);
      psUrl.searchParams.set('url', targetUrl);
      psUrl.searchParams.set('strategy', 'mobile');
      psUrl.searchParams.set('key', apiKey);
      const psResp = await fetch(psUrl.toString());
      if (psResp.ok) results.pagespeed = await psResp.json();
      else results.pagespeed = { ok: false, error: `HTTP ${psResp.status}` };
    } catch (err) {
      results.pagespeed = { ok: false, error: err.message };
    }
  } else {
    results.pagespeed = { ok: false, error: 'PAGESPEED_API_KEY not configured' };
  }

  // --- Google Analytics Data API (GA4) — OPTIONAL ---
  const ga4PropertyId = env.GA4_PROPERTY_ID;
  if (ga4PropertyId) {
    const saKeyJsonForGa4 = env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (saKeyJsonForGa4) {
      try {
        const { googleAuthHeaders } = await import('./seo-utils.js');
        const headers = await googleAuthHeaders(saKeyJsonForGa4, [
          'https://www.googleapis.com/auth/analytics.readonly',
        ]);
        const ga4Url = `https://analyticsdata.googleapis.com/v1beta/properties/${ga4PropertyId}:runReport`;
        const ga4Body = {
          dateRanges: [{ startDate: '7daysAgo', endDate: 'today' }],
          metrics: [{ name: 'screenPageViews' }, { name: 'sessions' }, { name: 'totalUsers' }],
          dimensionFilter: {},
        };
        const ga4Resp = await fetch(ga4Url, {
          method: 'POST',
          headers,
          body: JSON.stringify(ga4Body),
        });
        if (ga4Resp.ok) results.ga4 = await ga4Resp.json();
        else results.ga4 = { ok: false, error: `HTTP ${ga4Resp.status}` };
      } catch (err) {
        results.ga4 = { ok: false, error: err.message };
      }
    } else {
      results.ga4 = { ok: false, error: 'GOOGLE_SERVICE_ACCOUNT_JSON not configured' };
    }
  } else {
    results.ga4 = { ok: false, error: 'GA4_PROPERTY_ID not configured (optional)' };
  }

  return Response.json(results, {
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}
