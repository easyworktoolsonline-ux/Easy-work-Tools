// Google Search Console Search Analytics — Cloudflare Pages Function.
// Route: /api/gsc-analytics
// Method: GET with query params ?startDate=&endDate=&dimensions=&rowLimit=
// Auth: Service Account JWT via GOOGLE_SERVICE_ACCOUNT_JSON secret.
// Returns clicks, impressions, ctr, position grouped by requested dimensions.

import {
  googleAuthHeaders,
} from './seo-utils.js';
import { checkAdminAuth } from './admin-auth.js';

const GSC_ANALYTICS_ENDPOINT = 'https://searchconsole.googleapis.com/webmasters/v3/sites';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);

  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const siteUrl = url.searchParams.get('siteUrl') || 'sc-domain:easyworktools.online';
  const startDate = url.searchParams.get('startDate');
  const endDate = url.searchParams.get('endDate');
  const dimensions = url.searchParams.get('dimensions') || 'date';
  const rowLimit = parseInt(url.searchParams.get('rowLimit') || '25', 10);

  if (!startDate || !endDate) {
    return Response.json(
      { ok: false, error: 'missing-dates', message: 'Provide ?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD' },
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
    const gscUrl = `${GSC_ANALYTICS_ENDPOINT}/${encodedSite}/searchAnalytics/query`;

    const body = {
      startDate,
      endDate,
      dimensions: dimensions.split(','),
      rowLimit: Math.min(Math.max(rowLimit, 1), 25000),
    };

    const resp = await fetch(gscUrl, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const bodyText = await resp.text().catch(() => '');
      return Response.json(
        { ok: false, error: 'gsc-api-error', status: resp.status, detail: bodyText.substring(0, 300) },
        { status: resp.status }
      );
    }

    const data = await resp.json();
    const rows = data.rows || [];

    return Response.json({
      ok: true,
      siteUrl,
      startDate,
      endDate,
      dimensions: dimensions.split(','),
      totalRows: data.totalRows || 0,
      rows: rows.map(row => ({
        keys: row.keys || [],
        clicks: row.clicks || 0,
        impressions: row.impressions || 0,
        ctr: row.ctr || 0,
        position: row.position || 0,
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
