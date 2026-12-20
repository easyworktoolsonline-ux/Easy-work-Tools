// Google Search Console Batch URL Inspection — Cloudflare Pages Function.
// Route: /api/gsc-batch-inspect
// Method: POST with JSON body { urls: string[], siteUrl?: string }
// Auth: Service Account JWT via GOOGLE_SERVICE_ACCOUNT_JSON secret.
// Rate limited: max 10 URLs per request, sequential inspection with delay.
// Used for manual refresh/scan controls from the SEO dashboard.

import {
  googleAuthHeaders,
} from './seo-utils.js';
import { checkAdminAuth } from './admin-auth.js';

const GSC_INSPECTION_ENDPOINT = 'https://searchconsole.googleapis.com/webmasters/v3/sites';
const MAX_URLS_PER_REQUEST = 10;
const INSPECTION_DELAY_MS = 2000;

export async function onRequestPost({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const saKeyJson = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!saKeyJson) {
    return Response.json(
      { ok: false, error: 'missing-config', message: 'GOOGLE_SERVICE_ACCOUNT_JSON secret not configured' },
      { status: 503 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json(
      { ok: false, error: 'invalid-body', message: 'Request body must be valid JSON' },
      { status: 400 }
    );
  }

  const urls = Array.isArray(body.urls) ? body.urls : [];
  const siteUrl = body.siteUrl || 'sc-domain:easyworktools.online';

  if (urls.length === 0) {
    return Response.json(
      { ok: false, error: 'missing-urls', message: 'Provide urls array' },
      { status: 400 }
    );
  }

  if (urls.length > MAX_URLS_PER_REQUEST) {
    return Response.json(
      { ok: false, error: 'too-many-urls', message: `Maximum ${MAX_URLS_PER_REQUEST} URLs per request` },
      { status: 400 }
    );
  }

  // Validate URLs
  for (const u of urls) {
    try {
      new URL(u);
    } catch (_) {
      return Response.json(
        { ok: false, error: 'invalid-url', message: `Invalid URL: ${u}` },
        { status: 400 }
      );
    }
  }

  try {
    const headers = await googleAuthHeaders(saKeyJson, [
      'https://www.googleapis.com/auth/webmasters.readonly',
    ]);

    const encodedSite = encodeURIComponent(siteUrl);
    const results = [];

    for (const inspectionUrl of urls) {
      const encodedUrl = encodeURIComponent(inspectionUrl);
      const gscUrl = `${GSC_INSPECTION_ENDPOINT}/${encodedSite}/urlInspection/index?url=${encodedUrl}`;

      const resp = await fetch(gscUrl, { headers });

      if (resp.ok) {
        const data = await resp.json();
        const inspectionResult = data.inspectionResult || {};
        const indexStatus = inspectionResult.indexStatusResult || {};
        results.push({
          url: inspectionUrl,
          ok: true,
          verdict: indexStatus.verdict || null,
          coverageState: indexStatus.coverageState || null,
          indexingState: indexStatus.indexingState || null,
          lastCrawlTime: indexStatus.lastCrawlTime || null,
          googleCanonical: indexStatus.googleCanonical || null,
        });
      } else {
        const bodyText = await resp.text().catch(() => '');
        results.push({
          url: inspectionUrl,
          ok: false,
          error: `HTTP ${resp.status}`,
          detail: bodyText.substring(0, 200),
        });
      }

      // Rate limit delay between inspections (except after the last one)
      if (inspectionUrl !== urls[urls.length - 1]) {
        await new Promise(resolve => setTimeout(resolve, INSPECTION_DELAY_MS));
      }
    }

    const successCount = results.filter(r => r.ok).length;
    const failureCount = results.length - successCount;

    return Response.json({
      ok: true,
      siteUrl,
      total: results.length,
      success: successCount,
      failed: failureCount,
      results,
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
