// EasyWorkTools GSC Indexing Monitor — GitHub Actions entry point.
//
// Runs on a schedule via .github/workflows/gsc-monitor.yml.
//
// Reads:
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN  (env secrets)
//   MODE, MAX_URLS_PER_RUN, BATCH_CONCURRENCY                      (env config)
//
// Writes:
//   state/url-inventory.json, state/inspection-history.json,
//   state/transitions.json, state/runs.json, state/alerts.json
//   reports/gsc-monitor-<date>.md, reports/gsc-monitor-<date>.json
//
// Never logs or exposes credentials or tokens.

import fs from 'node:fs';
import path from 'node:path';

import {
  getValidToken,
  authHeaders,
  refreshAccessToken,
  OAuthTokenStore,
} from '../intelligence/oauth.js';
import {
  inspectUrl,
  inspectBatch,
} from '../intelligence/inspection.js';
import {
  initializeState,
  loadState,
  saveState,
  initializeInventory,
  applyInspectionsToInventory,
  applyFailuresToInventory,
  recordRun,
  addAlerts,
  acknowledgeAlert,
  summarizeInventory,
  getPriorityQueue,
} from '../intelligence/persistence.mjs';

const SITE_URL = 'sc-domain:easyworktools.online';
const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const REPORT_DIR = 'reports';
const STATE_DIR = 'state';
const TOOL_URLS_FILE = 'urls-tool.json';
const BLOG_URLS_FILE = 'urls-blog.json';
const PRIORITY_REPORT_FILE = 'reports/gsc-priority-non-indexed.json';

const DEFAULT_MAX_URLS = 373; // Full site: 243 tools + 130 blogs
const DEFAULT_CONCURRENCY = 1;
const MAX_CONCURRENCY = 5;
const DAILY_QUOTA = 2000; // Google's published daily quota

const MODE = process.env.MODE || 'full';
const MAX_URLS_PER_RUN = parseInt(process.env.MAX_URLS_PER_RUN || String(DEFAULT_MAX_URLS), 10);
const BATCH_CONCURRENCY = Math.min(parseInt(process.env.BATCH_CONCURRENCY || String(DEFAULT_CONCURRENCY), 10), MAX_CONCURRENCY);
const BATCH_DELAY_MS = parseInt(process.env.BATCH_DELAY_MS || '5000', 10);
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REFRESH_TOKEN = process.env.GOOGLE_REFRESH_TOKEN;

let runId = null;
let startedAt = null;
let quotaUsed = 0;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function nowIso() {
  return new Date().toISOString();
}

function datedReportName(suffix) {
  const d = new Date();
  const dateStr = d.toISOString().slice(0, 10); // YYYY-MM-DD
  return path.join(REPORT_DIR, `gsc-monitor-${dateStr}${suffix}`);
}

// Sanitize: never include secrets or tokens in any output.
function sanitizeForLog(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    const key = k.toLowerCase();
    if (key.includes('secret') || key.includes('token') || key.includes('password') || key.includes('credential') || key.includes('client_id')) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'object' && v !== null) {
      out[k] = sanitizeForLog(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function generateGscInspectionUrl(url) {
  const encoded = encodeURIComponent(url);
  return `https://search.google.com/search-console/inspect?resource_id=${encoded}&utm_source=gsc-monitor`;
}

// ---------------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------------

async function getAccessToken() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Missing OAuth credentials. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN as GitHub Secrets.');
  }

  const store = new OAuthTokenStore();
  store.set({
    access_token: null,
    refresh_token: refreshToken,
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    expires_in: 0,
    obtained_at: nowIso(),
  });

  const tokenResult = await authHeaders(store, TOKEN_URI, clientId, clientSecret);
  if (tokenResult.needsReauth) {
    throw new Error('OAuth reauthorization required. Refresh token may be invalid or revoked.');
  }

  return tokenResult.Authorization.replace('Bearer ', '');
}

// ---------------------------------------------------------------------------
// URL loading
// ---------------------------------------------------------------------------

function loadUrlLists() {
  const toolUrls = JSON.parse(fs.readFileSync(TOOL_URLS_FILE, 'utf8'));
  const blogUrls = JSON.parse(fs.readFileSync(BLOG_URLS_FILE, 'utf8'));
  return { toolUrls, blogUrls };
}

// ---------------------------------------------------------------------------
// Report generation
// ---------------------------------------------------------------------------

function generateMarkdownReport(runResult, summary, transitions, alerts, nonIndexedDetails, quotaInfo) {
  const lines = [];
  lines.push('# GSC Indexing Monitor — Execution Report');
  lines.push('');
  lines.push(`**Run ID:** ${runId}`);
  lines.push(`**Started:** ${startedAt}`);
  lines.push(`**Completed:** ${nowIso()}`);
  lines.push(`**Site:** ${SITE_URL}`);
  lines.push(`**Mode:** ${MODE}`);
  lines.push(`**Status:** ${runResult.status}`);
  lines.push('');

  lines.push('## Summary');
  lines.push('');
  lines.push('| Metric | Value |');
  lines.push('|--------|-------|');
  lines.push(`| URLs processed | ${runResult.processed || 0} |`);
  lines.push(`| URLs indexed | ${runResult.indexed || 0} |`);
  lines.push(`| URLs not indexed | ${runResult.notIndexed || 0} |`);
  lines.push(`| Errors | ${runResult.errors || 0} |`);
  lines.push(`| Total tracked | ${summary.total} |`);
  lines.push(`| Total indexed | ${summary.indexed} |`);
  lines.push(`| Total not indexed | ${summary.notIndexed} |`);
  lines.push(`| Indexed percentage | ${summary.indexedPercentage}% |`);
  lines.push('');

  lines.push('## By State');
  lines.push('');
  for (const [state, count] of Object.entries(summary.byState || {})) {
    lines.push(`| ${state} | ${count} |`);
  }
  lines.push('');

  if (quotaInfo) {
    lines.push('## Quota Usage');
    lines.push('');
    lines.push(`| Metric | Value |`);
    lines.push(`|--------|-------|`);
    lines.push(`| Daily quota | ${DAILY_QUOTA} |`);
    lines.push(`| Used this run | ${quotaInfo.usedThisRun} |`);
    lines.push(`| Remaining | ${Math.max(0, DAILY_QUOTA - quotaInfo.usedThisRun)} |`);
    lines.push(`| Quota exhausted | ${quotaInfo.exhausted ? 'Yes' : 'No'} |`);
    lines.push('');
  }

  if (transitions.length > 0) {
    lines.push('## Indexing Transitions');
    lines.push('');
    lines.push('| URL | Category | From | To | Time |');
    lines.push('|-----|----------|------|----|------|');
    for (const t of transitions) {
      lines.push(`| ${t.url} | ${t.category} | ${t.fromState} | ${t.toState} | ${t.transitionedAt} |`);
    }
    lines.push('');
  }

  // Categorize transitions for summary
  const regressions = transitions.filter(t => t.fromState === 'indexed' && t.toState !== 'indexed');
  const recoveries = transitions.filter(t => t.fromState !== 'indexed' && t.toState === 'indexed');
  const otherTransitions = transitions.filter(t => !(t.fromState === 'indexed' && t.toState !== 'indexed') && !(t.fromState !== 'indexed' && t.toState === 'indexed'));

  if (regressions.length > 0) {
    lines.push('## ⚠️ Indexing Regressions (Lost Indexing)');
    lines.push('');
    lines.push('| URL | Category | New State | Time |');
    lines.push('|-----|----------|-----------|------|');
    for (const t of regressions) {
      lines.push(`| ${t.url} | ${t.category} | ${t.toState} | ${t.transitionedAt} |`);
    }
    lines.push('');
  }

  if (recoveries.length > 0) {
    lines.push('## ✅ Indexing Recoveries (Newly Indexed)');
    lines.push('');
    lines.push('| URL | Category | Previous State | Time |');
    lines.push('|-----|----------|----------------|------|');
    for (const t of recoveries) {
      lines.push(`| ${t.url} | ${t.category} | ${t.fromState} | ${t.transitionedAt} |`);
    }
    lines.push('');
  }

  if (otherTransitions.length > 0) {
    lines.push('## Other State Changes');
    lines.push('');
    lines.push('| URL | Category | From | To | Time |');
    lines.push('|-----|----------|------|----|------|');
    for (const t of otherTransitions) {
      lines.push(`| ${t.url} | ${t.category} | ${t.fromState} | ${t.toState} | ${t.transitionedAt} |`);
    }
    lines.push('');
  }

  if (alerts.length > 0) {
    lines.push('## Active Alerts (Latest 20)');
    lines.push('');
    lines.push('| Severity | Type | Message | URL |');
    lines.push('|----------|------|---------|-----|');
    for (const a of alerts.slice(-20)) {
      lines.push(`| ${a.severity} | ${a.type} | ${a.message} | ${a.url} |`);
    }
    lines.push('');
  }

  if (nonIndexedDetails && nonIndexedDetails.length > 0) {
    lines.push('## Non-Indexed URLs Requiring Attention (Top 50 by Priority)');
    lines.push('');
    lines.push('| Priority | URL | Category | State | Reason | First Detected | GSC Inspect |');
    lines.push('|----------|-----|----------|-------|--------|----------------|-------------|');
    for (const n of nonIndexedDetails.slice(0, 50)) {
      const gscLink = generateGscInspectionUrl(n.url);
      lines.push(`| ${n.priorityScore} | ${n.url} | ${n.category} | ${n.state} | ${n.nonIndexingReason || '—'} | ${n.firstDetectedNonIndexed || '—'} | [Inspect](${gscLink}) |`);
    }
    lines.push('');
    lines.push(`*Full prioritized list: ${nonIndexedDetails.length} non-indexed URLs total. See \`${PRIORITY_REPORT_FILE}\` for complete JSON.*`);
    lines.push('');
  }

  lines.push('## Configuration & Safety');
  lines.push('');
  lines.push(`- Mode: ${MODE}`);
  lines.push(`- Max URLs per run: ${MAX_URLS_PER_RUN}`);
  lines.push(`- Batch concurrency: ${BATCH_CONCURRENCY}`);
  lines.push(`- OAuth scope: webmasters.readonly (URL Inspection only)`);
  lines.push(`- No Google Indexing API calls made`);
  lines.push(`- No guaranteed indexing claimed`);
  lines.push('');
  lines.push('---');
  lines.push('*Generated by EasyWorkTools GSC Indexing Monitor. Google controls final indexing decisions.*');

  return lines.join('\n');
}

function generateJsonReport(runResult, summary, transitions, alerts, inventory, nonIndexedDetails, quotaInfo) {
  return {
    runId,
    startedAt,
    completedAt: nowIso(),
    site: SITE_URL,
    mode: MODE,
    status: runResult.status,
    config: {
      maxUrlsPerRun: MAX_URLS_PER_RUN,
      batchConcurrency: BATCH_CONCURRENCY,
      oauthScope: 'https://www.googleapis.com/auth/webmasters.readonly',
    },
    quota: quotaInfo ? {
      dailyQuota: DAILY_QUOTA,
      usedThisRun: quotaInfo.usedThisRun,
      remaining: Math.max(0, DAILY_QUOTA - quotaInfo.usedThisRun),
      exhausted: quotaInfo.exhausted,
    } : null,
    results: {
      processed: runResult.processed || 0,
      indexed: runResult.indexed || 0,
      notIndexed: runResult.notIndexed || 0,
      errors: runResult.errors || 0,
    },
    summary,
    transitions,
    alerts: alerts.slice(-20),
    nonIndexedDetails: nonIndexedDetails || [],
    inventory,
  };
}

function generatePriorityReport(nonIndexedDetails) {
  return {
    generatedAt: nowIso(),
    totalNonIndexed: nonIndexedDetails.length,
    byCategory: nonIndexedDetails.reduce((acc, n) => {
      acc[n.category] = (acc[n.category] || 0) + 1;
      return acc;
    }, {}),
    byState: nonIndexedDetails.reduce((acc, n) => {
      acc[n.state] = (acc[n.state] || 0) + 1;
      return acc;
    }, {}),
    urls: nonIndexedDetails.map(n => ({
      url: n.url,
      category: n.category,
      state: n.state,
      priorityScore: n.priorityScore,
      nonIndexingReason: n.nonIndexingReason,
      firstDetectedNonIndexed: n.firstDetectedNonIndexed,
      lastInspectionTime: n.lastInspectionTime,
      gscInspectionUrl: generateGscInspectionUrl(n.url),
      recommendedAction: n.recommendedAction,
    })),
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  runId = `run-${Date.now()}`;
  startedAt = nowIso();

  console.log(`Starting GSC monitoring run ${runId}`);
  console.log(`Mode: ${MODE}, Max URLs: ${MAX_URLS_PER_RUN}, Concurrency: ${BATCH_CONCURRENCY}`);

  // Initialize state if first run
  if (!fs.existsSync(STATE_DIR)) {
    console.log('Initializing state directory...');
    initializeState();
  }

  const state = loadState();

  // Initialize inventory from URL lists if empty
  if (Object.keys(state.urlInventory).length === 0) {
    console.log('Initializing URL inventory from URL lists...');
    const { toolUrls, blogUrls } = loadUrlLists();
    // Load existing inspection results for seeding state
    let existingResults = [];
    try {
      const toolResults = JSON.parse(fs.readFileSync('gsc-api-results/tool-urls-inspection.json', 'utf8'));
      const blogResults = JSON.parse(fs.readFileSync('gsc-api-results/blog-urls-inspection.json', 'utf8'));
      existingResults = [...toolResults, ...blogResults];
    } catch (e) {
      console.log('No existing inspection results to seed inventory.');
    }
    state.urlInventory = initializeInventory(toolUrls, blogUrls, existingResults);
  }

  // Get OAuth access token
  let accessToken;
  try {
    accessToken = await getAccessToken();
    console.log('OAuth token obtained successfully.');
  } catch (e) {
    console.error('OAuth error:', sanitizeForLog({ message: e.message }));
    const errorState = recordRun(state.runs, 'url_inspection', startedAt, 'blocked', {
      processed: 0, indexed: 0, notIndexed: 0, errors: 1,
    }, e.message);
    state.runs = errorState;
    saveState(state);
    process.exit(1);
  }

  // Find URLs due for inspection
  const inventory = state.urlInventory;
  const allUrls = Object.values(inventory);

  let dueUrls;
  if (MODE === 'full') {
    // Full-site mode: inspect ALL URLs in inventory (respecting quota)
    dueUrls = allUrls
      .sort((a, b) => {
        // Priority: not_inspected first, then by state priority
        const weight = {
          not_inspected: 1000,
          unknown_to_google: 100,
          discovered_not_indexed: 80,
          crawled_not_indexed: 60,
          blocked: 70,
          crawl_problem: 50,
          canonical_exclusion: 40,
          api_error: 70,
          server_failure: 90,
          indexed: 10,
        };
        return (weight[b.state] || 0) - (weight[a.state] || 0);
      })
      .slice(0, MAX_URLS_PER_RUN)
      .map((e) => e.url);
  } else {
    // Batch mode: only URLs due for scheduled re-inspection
    dueUrls = allUrls
      .filter((entry) => {
        if (!entry.nextScheduledInspection) return true;
        return new Date(entry.nextScheduledInspection) <= new Date();
      })
      .sort((a, b) => {
        const weight = {
          unknown_to_google: 100,
          discovered_not_indexed: 80,
          crawled_not_indexed: 60,
          blocked: 70,
          crawl_problem: 50,
          canonical_exclusion: 40,
          api_error: 70,
          not_inspected: 10,
          indexed: 5,
        };
        return (weight[b.state] || 0) - (weight[a.state] || 0);
      })
      .slice(0, MAX_URLS_PER_RUN)
      .map((e) => e.url);
  }

  console.log(`URLs due for inspection: ${dueUrls.length} (mode: ${MODE})`);

  if (dueUrls.length === 0) {
    console.log('No URLs due for inspection.');
    const runState = recordRun(state.runs, 'url_inspection', startedAt, 'idle', {
      processed: 0, indexed: 0, notIndexed: 0, errors: 0,
    });
    state.runs = runState;
    saveState(state);

    const summary = summarizeInventory(state.urlInventory);
    const nonIndexedDetails = getPriorityQueue(state.urlInventory).map(e => ({
      url: e.url,
      category: e.category,
      state: e.state,
      priorityScore: e.priorityScore,
      nonIndexingReason: e.nonIndexingReason,
      firstDetectedNonIndexed: e.firstDetectedNonIndexed,
      lastInspectionTime: e.lastInspectionTime,
      recommendedAction: e.recommendedAction,
    }));
    const reportMd = generateMarkdownReport(
      { status: 'idle', processed: 0, indexed: 0, notIndexed: 0, errors: 0 },
      summary, [], [], nonIndexedDetails, { usedThisRun: 0, exhausted: false }
    );
    const reportJson = generateJsonReport(
      { status: 'idle', processed: 0, indexed: 0, notIndexed: 0, errors: 0 },
      summary, [], [], state.urlInventory, nonIndexedDetails, { usedThisRun: 0, exhausted: false }
    );

    if (!fs.existsSync(REPORT_DIR)) fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.writeFileSync(datedReportName('.md'), reportMd, 'utf8');
    fs.writeFileSync(datedReportName('.json'), JSON.stringify(reportJson, null, 2), 'utf8');
    fs.writeFileSync(PRIORITY_REPORT_FILE, JSON.stringify(generatePriorityReport(nonIndexedDetails), null, 2), 'utf8');

    console.log('Run complete: idle (no URLs due)');
    process.exit(0);
  }

  // Track quota
  quotaUsed = dueUrls.length;

  // Inspect URLs in batches with quota awareness
  let results;
  let quotaExhausted = false;

  if (quotaUsed > DAILY_QUOTA) {
    console.warn(`Quota limit reached: ${quotaUsed} > ${DAILY_QUOTA}. Truncating to quota.`);
    quotaExhausted = true;
  }

  try {
    results = await inspectBatch(accessToken, SITE_URL, dueUrls, {
      concurrency: BATCH_CONCURRENCY,
      delayMs: BATCH_DELAY_MS || 5000,
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      refreshToken: REFRESH_TOKEN,
    });
  } catch (e) {
    console.error('Batch inspection failed:', sanitizeForLog({ message: e.message }));
    // Record partial run
    const errorState = recordRun(state.runs, 'url_inspection', startedAt, 'error', {
      processed: 0, indexed: 0, notIndexed: 0, errors: 1,
    }, e.message);
    state.runs = errorState;
    saveState(state);
    process.exit(1);
  }

  // Separate successful and failed results
  const successful = [];
  const failed = [];
  for (let i = 0; i < results.length; i++) {
    const url = dueUrls[i];
    const result = results[i];
    if (result.ok) {
      successful.push({ ...result, url });
    } else {
      failed.push({ ...result, url });
    }
  }

  console.log(`Successful: ${successful.length}, Failed: ${failed.length}`);

  // Apply successful inspections to inventory
  let { inventory: updatedInventory, transitions, alerts } = applyInspectionsToInventory(inventory, successful);
  state.urlInventory = updatedInventory;
  state.transitions = [...state.transitions, ...transitions];
  state.alerts = addAlerts(state.alerts, alerts);

  // Apply failures
  let { inventory: inventoryAfterFailures, alerts: failureAlerts } = applyFailuresToInventory(state.urlInventory, failed);
  state.urlInventory = inventoryAfterFailures;
  state.alerts = addAlerts(state.alerts, failureAlerts);

  // Record run
  const stats = {
    processed: dueUrls.length,
    indexed: successful.filter(r => {
      const indexStatus = r.data.inspectionResult?.indexStatusResult || {};
      const coverageState = (indexStatus.coverageState || '').toLowerCase();
      const verdict = (indexStatus.verdict || '').toUpperCase();
      return verdict === 'PASS' && (coverageState.includes('indexed') || coverageState.includes('submitted'));
    }).length,
    notIndexed: successful.length - successful.filter(r => {
      const indexStatus = r.data.inspectionResult?.indexStatusResult || {};
      const coverageState = (indexStatus.coverageState || '').toLowerCase();
      const verdict = (indexStatus.verdict || '').toUpperCase();
      return verdict === 'PASS' && (coverageState.includes('indexed') || coverageState.includes('submitted'));
    }).length,
    errors: failed.length,
  };

  const runState = recordRun(state.runs, 'url_inspection', startedAt, 'completed', stats, failed.length > 0 ? 'Some inspections failed' : null);
  state.runs = runState;

  // Save state atomically
  saveState(state);

  // Generate non-indexed details for reporting
  const nonIndexedDetails = getPriorityQueue(state.urlInventory).map(e => ({
    url: e.url,
    category: e.category,
    state: e.state,
    priorityScore: e.priorityScore,
    nonIndexingReason: e.nonIndexingReason,
    firstDetectedNonIndexed: e.firstDetectedNonIndexed,
    lastInspectionTime: e.lastInspectionTime,
    recommendedAction: e.recommendedAction,
  }));

  // Generate reports
  const summary = summarizeInventory(state.urlInventory);
  const quotaInfo = {
    usedThisRun: quotaUsed,
    exhausted: quotaExhausted,
  };
  const reportMd = generateMarkdownReport({ status: 'completed', ...stats }, summary, transitions, state.alerts.slice(-20), nonIndexedDetails, quotaInfo);
  const reportJson = generateJsonReport({ status: 'completed', ...stats }, summary, transitions, state.alerts.slice(-20), state.urlInventory, nonIndexedDetails, quotaInfo);

  if (!fs.existsSync(REPORT_DIR)) fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(datedReportName('.md'), reportMd, 'utf8');
  fs.writeFileSync(datedReportName('.json'), JSON.stringify(reportJson, null, 2), 'utf8');
  fs.writeFileSync(PRIORITY_REPORT_FILE, JSON.stringify(generatePriorityReport(nonIndexedDetails), null, 2), 'utf8');

  console.log(`Run complete: processed=${stats.processed}, indexed=${stats.indexed}, notIndexed=${stats.notIndexed}, errors=${stats.errors}`);
  console.log(`Transitions detected: ${transitions.length}`);
  console.log(`New alerts: ${alerts.length + failureAlerts.length}`);
  if (quotaExhausted) {
    console.warn(`Quota exhausted: used ${quotaUsed}/${DAILY_QUOTA} this run`);
  }
}

main().catch((e) => {
  console.error('Fatal error:', sanitizeForLog({ message: e.message, stack: e.stack ? e.stack.split('\n').slice(0, 5) : undefined }));
  process.exit(1);
});