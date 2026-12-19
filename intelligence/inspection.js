import fs from 'node:fs';
import { fetchWithTimeout } from './http.js';
import { refreshAccessToken } from './oauth.js';

// Search Console URL Inspection API client.
//
// Endpoint: POST https://searchconsole.googleapis.com/v1/urlInspection/index:inspect
// Quota: 2,000 URL inspections/day (documented)
// Implements exponential backoff, 429/5xx handling, Retry-After header, and OAuth token refresh on 401.

const INSPECTION_ENDPOINT = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const MAX_RETRIES = 6;
const INITIAL_BACKOFF_MS = 5000;
const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRY_AFTER_MS = 60 * 60 * 1000; // 1 hour safe maximum wait for Retry-After
let debugLogged = false;
let debugCount = 0;
const MAX_DEBUG_LOGS = 5;
const DEBUG_LOG_FILE = 'reports/gsc-api-debug.json';

function saveDebugLog(entry) {
  try {
    let logs = [];
    try {
      const existing = fs.readFileSync(DEBUG_LOG_FILE, 'utf8');
      logs = JSON.parse(existing);
    } catch (e) {
      // File doesn't exist or invalid JSON
    }
    logs.push(entry);
    fs.writeFileSync(DEBUG_LOG_FILE, JSON.stringify(logs, null, 2), 'utf8');
  } catch (e) {
    // Ignore file write errors
  }
}

// Inspect a single URL via the URL Inspection API.
// Returns { ok: true, data } or { ok: false, error, status, retryable }.
export async function inspectUrl(accessToken, siteUrl, inspectionUrl, options = {}) {
  const attempt = options.attempt || 1;
  const signal = options.signal;
  const clientId = options.clientId;
  const clientSecret = options.clientSecret;
  const refreshToken = options.refreshToken;

  try {
    const resp = await fetchWithTimeout(INSPECTION_ENDPOINT, {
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
    }, REQUEST_TIMEOUT_MS);

    if (resp.ok) {
      const data = await resp.json();
      if (!debugLogged) {
        const debugEntry = {
          type: 'first_successful_response',
          url: inspectionUrl,
          timestamp: new Date().toISOString(),
          status: resp.status,
          hasInspectionResult: !!data.inspectionResult,
          inspectionResultKeys: data.inspectionResult ? Object.keys(data.inspectionResult) : null,
          hasIndexStatusResult: !!data.inspectionResult?.indexStatusResult,
          indexStatusResultKeys: data.inspectionResult?.indexStatusResult ? Object.keys(data.inspectionResult.indexStatusResult) : null,
          fullResponseKeys: Object.keys(data),
          fullInspectionResult: data.inspectionResult,
          indexStatusResultSample: data.inspectionResult?.indexStatusResult ? {
            verdict: data.inspectionResult.indexStatusResult.verdict,
            coverageState: data.inspectionResult.indexStatusResult.coverageState,
            indexingState: data.inspectionResult.indexStatusResult.indexingState,
            googleCanonical: data.inspectionResult.indexStatusResult.googleCanonical,
            lastCrawlTime: data.inspectionResult.indexStatusResult.lastCrawlTime,
          } : null,
        };
        console.log('[DEBUG] First successful API response structure:', JSON.stringify(debugEntry, null, 2));
        saveDebugLog(debugEntry);
        debugLogged = true;
      }
      if (debugCount < MAX_DEBUG_LOGS) {
        const debugEntry = {
          type: 'response_sample',
          url: inspectionUrl,
          timestamp: new Date().toISOString(),
          status: resp.status,
          hasInspectionResult: !!data.inspectionResult,
          hasIndexStatusResult: !!data.inspectionResult?.indexStatusResult,
          verdict: data.inspectionResult?.indexStatusResult?.verdict,
          coverageState: data.inspectionResult?.indexStatusResult?.coverageState,
          indexingState: data.inspectionResult?.indexStatusResult?.indexingState,
        };
        console.log(`[DEBUG] Response ${debugCount + 1} for ${inspectionUrl}:`, JSON.stringify(debugEntry, null, 2));
        saveDebugLog(debugEntry);
        debugCount++;
      }
      return { ok: true, data, status: resp.status };
    }

    // Rate limited — respect Retry-After header if provided, else exponential backoff
    if (resp.status === 429) {
      const retryAfter = resp.headers.get('retry-after');
      let delay;
      if (retryAfter) {
        const retryAfterSeconds = parseInt(retryAfter, 10);
        if (!Number.isNaN(retryAfterSeconds)) {
          // Seconds format (e.g., "120") — cap at safe maximum
          delay = Math.min(retryAfterSeconds * 1000, MAX_RETRY_AFTER_MS);
        } else {
          // HTTP-date format (e.g., "Wed, 21 Oct 2015 07:28:00 GMT")
          const retryAfterDate = new Date(retryAfter);
          if (!Number.isNaN(retryAfterDate.getTime())) {
            delay = Math.max(0, retryAfterDate.getTime() - Date.now());
            delay = Math.min(delay, MAX_RETRY_AFTER_MS);
          } else {
            // Unparseable value — fallback to exponential backoff
            delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
          }
        }
      } else {
        delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
      }
      if (attempt <= MAX_RETRIES) {
        await sleep(delay);
        return inspectUrl(accessToken, siteUrl, inspectionUrl, { ...options, attempt: attempt + 1 });
      }
      return { ok: false, error: 'rate_limited', status: 429, retryable: true };
    }

    // Auth failure — refresh OAuth token and retry
    if (resp.status === 401) {
      if (attempt <= MAX_RETRIES && clientId && clientSecret && refreshToken) {
        try {
          const refreshed = await refreshAccessToken(
            'https://oauth2.googleapis.com/token',
            clientId,
            clientSecret,
            refreshToken,
          );
          const newToken = refreshed.access_token;
          await sleep(INITIAL_BACKOFF_MS);
          return inspectUrl(newToken, siteUrl, inspectionUrl, { ...options, attempt: attempt + 1 });
        } catch (e) {
          return { ok: false, error: 'auth_failed', status: 401, retryable: false };
        }
      }
      return { ok: false, error: 'auth_failed', status: 401, retryable: false };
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
    if (attempt <= MAX_RETRIES && (e.name === 'AbortError' || e.name === 'TimeoutError' || e.message.includes('fetch'))) {
      const delay = INITIAL_BACKOFF_MS * Math.pow(2, attempt - 1);
      await sleep(delay);
      return inspectUrl(accessToken, siteUrl, inspectionUrl, { ...options, attempt: attempt + 1 });
    }
    return { ok: false, error: `network_error: ${e.message}`, status: null, retryable: false };
  }
}

function logProgress(entry) {
  try {
    console.log(`[PROGRESS] ${entry.msg}`);
    saveDebugLog({ type: 'progress', timestamp: new Date().toISOString(), ...entry });
  } catch (e) { /* ignore */ }
}

// Inspect a batch of URLs with controlled concurrency.
// Returns results array in the same order as urls.
export async function inspectBatch(accessToken, siteUrl, urls, options = {}) {
  const concurrency = Math.min(options.concurrency || 1, 5);
  const delayMs = options.delayMs || 5000;
  const clientId = options.clientId;
  const clientSecret = options.clientSecret;
  const refreshToken = options.refreshToken;
  const results = [];
  const total = urls.length;

  for (let i = 0; i < urls.length; i += concurrency) {
    const batch = urls.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((url) => inspectUrl(accessToken, siteUrl, url, {
        clientId,
        clientSecret,
        refreshToken,
      }))
    );
    results.push(...batchResults);

    batchResults.forEach((r, idx) => {
      const url = batch[idx];
      logProgress({
        done: results.length,
        total,
        url,
        ok: r.ok,
        error: r.ok ? null : (r.error || r.status),
        verdict: r.data?.inspectionResult?.indexStatusResult?.verdict || null,
      });
    });

    if (i + concurrency < urls.length) {
      // Add jitter to delay: delayMs ± 20%
      const jitter = delayMs * 0.2 * (Math.random() * 2 - 1);
      await sleep(delayMs + jitter);
    }
  }

  return results;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
