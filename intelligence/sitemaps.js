// Search Console Sitemaps API client.
//
// Endpoints:
//   GET  https://searchconsole.googleapis.com/webmasters/v3/sites/{siteUrl}/sitemaps
//   POST https://searchconsole.googleapis.com/webmasters/v3/sites/{siteUrl}/sitemaps
//   DELETE https://searchconsole.googleapis.com/webmasters/v3/sites/{siteUrl}/sitemaps/{sitemapUrl}
// Quota: 1,000 queries/day (documented)
// Requires OAuth scope: https://www.googleapis.com/auth/webmasters (read/write)
// Current token has webmasters.readonly only — scope upgrade required for submit.

import { fetchWithTimeout } from './http.js';

const SITEMAPS_BASE = 'https://searchconsole.googleapis.com/webmasters/v3';

// List submitted sitemaps for a site.
// Requires webmasters.readonly scope.
export async function listSitemaps(accessToken, siteUrl) {
  const resp = await fetchWithTimeout(`${SITEMAPS_BASE}/sites/${encodeURIComponent(siteUrl)}/sitemaps`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  }, 30000);

  if (!resp.ok) {
    const bodyText = await resp.text().catch(() => '');
    throw new Error(`Sitemaps list failed: HTTP ${resp.status} ${bodyText.substring(0, 200)}`);
  }
  return resp.json();
}

// Submit a sitemap URL for crawling.
// Requires webmasters (read/write) scope.
export async function submitSitemap(accessToken, siteUrl, sitemapUrl) {
  const resp = await fetchWithTimeout(`${SITEMAPS_BASE}/sites/${encodeURIComponent(siteUrl)}/sitemaps`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ path: sitemapUrl }),
  }, 30000);

  if (!resp.ok) {
    const bodyText = await resp.text().catch(() => '');
    return { ok: false, error: `HTTP ${resp.status}`, detail: bodyText.substring(0, 300) };
  }
  return { ok: true, status: resp.status };
}

// Delete a submitted sitemap.
// Requires webmasters (read/write) scope.
export async function deleteSitemap(accessToken, siteUrl, sitemapUrl) {
  const resp = await fetchWithTimeout(`${SITEMAPS_BASE}/sites/${encodeURIComponent(siteUrl)}/sitemaps/${encodeURIComponent(sitemapUrl)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  }, 30000);

  if (!resp.ok) {
    const bodyText = await resp.text().catch(() => '');
    return { ok: false, error: `HTTP ${resp.status}`, detail: bodyText.substring(0, 200) };
  }
  return { ok: true, status: resp.status };
}

// Check whether a scope upgrade is needed for sitemap submission.
export function requiresScopeUpgrade(tokenScope) {
  const scopes = (tokenScope || '').split(' ');
  return !scopes.includes('https://www.googleapis.com/auth/webmasters');
}
