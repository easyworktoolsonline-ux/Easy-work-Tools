// Search Console URL Inspection API client.
//
// Endpoint: POST https://searchconsole.googleapis.com/v1/urlInspection/index:inspect
// Quota: 2,000 URL inspections/day (documented)
// Implements exponential backoff, 429/5xx handling, and auth-refresh integration.

const INSPECTION_ENDPOINT = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 2000;
let debugLogged = false;
let debugCount = 0;
const MAX_DEBUG_LOGS = 3;

// Inspect a single URL via the URL Inspection API.
// Returns { ok: true, data } or { ok: false, error, status, retryable }.
export async function inspectUrl(accessToken, siteUrl, inspectionUrl, options = {}) {
  const attempt = options.attempt || 1;
  const signal = options.signal;

  try {
    const resp = await fetch(INSPECTION_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inspectionUrl: inspectionUrl,
        siteUrl,
      }),
      signal,
    });

    if (resp.ok) {
      const data = await resp.json();
      if (!debugLogged) {
        console.log('[DEBUG] First successful API response structure:', JSON.stringify({
          hasInspectionResult: !!data.inspectionResult,
          inspectionResultKeys: data.inspectionResult ? Object.keys(data.inspectionResult) : null,
          hasIndexStatusResult: !!data.inspectionResult?.indexStatusResult,
          indexStatusResultKeys: data.inspectionResult?.indexStatusResult ? Object.keys(data.inspectionResult.indexStatusResult) : null,
          indexStatusResultSample: data.inspectionResult?.indexStatusResult ? {
            verdict: data.inspectionResult.indexStatusResult.verdict,
            coverageState: data.inspectionResult.indexStatusResult.coverageState,
            indexingState: data.inspectionResult.indexStatusResult.indexingState,
            googleCanonical: data.inspectionResult.indexStatusResult.googleCanonical,
            lastCrawlTime: data.inspectionResult.indexStatusResult.lastCrawlTime,
          } : null,
        }, null, 2));
        debugLogged = true;
      }
      if (debugCount < MAX_DEBUG_LOGS) {
        console.log(`[DEBUG] Response ${debugCount + 1} for ${inspectionUrl}:`, JSON.stringify({
          hasInspectionResult: !!data.inspectionResult,
          hasIndexStatusResult: !!data.inspectionResult?.indexStatusResult,
          verdict: data.inspectionResult?.indexStatusResult?.verdict,
          coverageState: data.inspectionResult?.indexStatusResult?.coverageState,
          indexingState: data.inspectionResult?.indexStatusResult?.indexingState,
        }, null, 2));
        debugCount++;
      }
      return { ok: true, data, status: resp.status };
    }

    // Rate limited — retry with backoff
    if (resp.status === 429) {
      if (attempt <= MAX_RETRIES) {
        const delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
        await sleep(delay);
        return inspectUrl(accessToken, siteUrl, inspectionUrl, { ...options, attempt: attempt + 1 });
      }
      return { ok: false, error: 'rate_limited', status: 429, retryable: true };
    }

    // Auth failure — caller should refresh token and retry
    if (resp.status === 401) {
      return { ok: false, error: 'auth_failed', status: 401, retryable: true };
    }

    // Server errors — retry with backoff
    if (resp.status >= 500 && attempt <= MAX_RETRIES) {
      const delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
      await sleep(delay);
      return inspectUrl(accessToken, siteUrl, inspectionUrl, { ...options, attempt: attempt + 1 });
    }

    // Client errors (400, 403, 404) — not retryable
    const bodyText = await resp.text().catch(() => '');
    return { ok: false, error: `HTTP ${resp.status}`, status: resp.status, retryable: false, detail: bodyText.substring(0, 200) };
  } catch (e) {
    // Network errors — retry with backoff
    if (attempt <= MAX_RETRIES && (e.name === 'AbortError' || e.message.includes('fetch'))) {
      const delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
      await sleep(delay);
      return inspectUrl(accessToken, siteUrl, inspectionUrl, { ...options, attempt: attempt + 1 });
    }
    return { ok: false, error: `network_error: ${e.message}`, status: null, retryable: false };
  }
}

// Inspect a batch of URLs with controlled concurrency.
// Returns results array in the same order as urls.
export async function inspectBatch(accessToken, siteUrl, urls, options = {}) {
  const concurrency = Math.min(options.concurrency || 5, 5);
  const delayMs = options.delayMs || 1000;
  const results = [];

  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((url) => inspectUrl(accessToken, siteUrl, url))
    );
    results.push(...batchResults);

    if (i + concurrency < urls.length) {
      await sleep(delayMs);
    }
  }

  return results;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}