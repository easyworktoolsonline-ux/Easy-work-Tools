// Google Search Console Sitemaps — Cloudflare Pages Function.
// Route: /api/gsc-sitemaps
// Method: GET with optional ?siteUrl=
// Auth: Service Account JWT via GOOGLE_SERVICE_ACCOUNT_JSON secret.
// Returns list of submitted sitemaps with status and last submission info.

import {
  googleAuthHeaders,
} from './seo-utils.js';
import { checkAdminAuth } from './admin-auth.js';

const GSC_SITEMAPS_ENDPOINT = 'https://searchconsole.googleapis.com/webmasters/v3/sites';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);

  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const siteUrl = url.searchParams.get('siteUrl') || 'sc-domain:easyworktools.online';

  const saKeyJson = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!saKeyJson) {
    return Response.json(
      { ok: false, error: 'missing-config', message: 'GOOGLE_SERVICE_ACCOUNT_JSON secret not configured' },
      { status: 503 }
    );
  }

  try {
    const headers = await googleAuthHeaders(saKeyJson, [
      'https://www.googleapis.com/auth/webmasters.readonly',
    ]);

    const encodedSite = encodeURIComponent(siteUrl);
    const gscUrl = `${GSC_SITEMAPS_ENDPOINT}/${encodedSite}/sitemaps`;

    const resp = await fetch(gscUrl, { headers });

    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      return Response.json(
        { ok: false, error: 'gsc-api-error', status: resp.status, detail: bodyText.substring(0, 300) },
        { status: resp.status }
      );
    }

    const data = await resp.json();
    const sitemaps = data.sitemaps || [];

    return Response.json({
      ok: true,
      siteUrl,
      count: sitemaps.length,
      sitemaps: sitemaps.map(s => ({
        path: s.path || null,
        type: s.type || null,
        lastSubmitted: s.lastSubmitted || null,
        lastDownloaded: s.lastDownloaded || null,
        errors: s.errors || 0,
        warnings: s.warnings || 0,
        urls: s.urls || 0,
        isPending: s.isPending || false,
      })),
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
