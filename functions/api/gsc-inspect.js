// Google Search Console URL Inspection — Cloudflare Pages Function.
// Route: /api/gsc-inspect
// Method: GET with query params ?url=<url>&siteUrl=<siteUrl>
// Auth: Service Account JWT via GOOGLE_SERVICE_ACCOUNT_JSON secret.
// No OAuth client credentials required; uses existing verified SA key.

import {
  googleAuthHeaders,
} from './seo-utils.js';
import { checkAdminAuth } from './admin-auth.js';

const GSC_INSPECTION_ENDPOINT = 'https://searchconsole.googleapis.com/webmasters/v3/sites';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);

  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const inspectionUrl = url.searchParams.get('url');
  const siteUrl = url.searchParams.get('siteUrl') || 'sc-domain:easyworktools.online';

  if (!inspectionUrl) {
    return Response.json(
      { ok: false, error: 'missing-url', message: 'Provide ?url=<inspection URL>' },
      { status: 400 }
    );
  }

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
    const encodedUrl = encodeURIComponent(inspectionUrl);
    const gscUrl = `${GSC_INSPECTION_ENDPOINT}/${encodedSite}/urlInspection/index?url=${encodedUrl}`;

    const resp = await fetch(gscUrl, { headers });

    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      return Response.json(
        { ok: false, error: 'gsc-api-error', status: resp.status, detail: bodyText.substring(0, 300) },
        { status: resp.status }
      );
    }

    const data = await resp.json();
    const inspectionResult = data.inspectionResult || {};
    const indexStatus = inspectionResult.indexStatusResult || {};

    return Response.json({
      ok: true,
      url: inspectionUrl,
      siteUrl,
      verdict: indexStatus.verdict || null,
      coverageState: indexStatus.coverageState || null,
      indexingState: indexStatus.indexingState || null,
      lastCrawlTime: indexStatus.lastCrawlTime || null,
      googleCanonical: indexStatus.googleCanonical || null,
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
