// EasyWorkTools GSC Indexing Monitor — GitHub Actions entry point.
//
// Runs on a schedule via .github/workflows/gsc-monitor.yml.
//
// Reads:
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN  (env secrets)
//   MAX_URLS_PER_RUN, BATCH_CONCURRENCY                            (env config)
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

const MAX_URLS_PER_RUN = parseInt(process.env.MAX_URLS_PER_RUN || '50', 10);
const BATCH_CONCURRENCY = Math.min(parseInt(process.env.BATCH_CONCURRENCY || '5', 10), 5);

let runId = null;
let startedAt = null;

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

function generateMarkdownReport(runResult, summary, transitions, alerts) {
  const lines = [];
  lines.push('# GSC Indexing Monitor — Execution Report');
  lines.push('');
  lines.push(`**Run ID:** ${runId}`);
  lines.push(`**Started:** ${startedAt}`);
  lines.push(`**Completed:** ${nowIso()}`);
  lines.push(`**Site:** ${SITE_URL}`);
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

  if (alerts.length > 0) {
    lines.push('## Alerts');
    lines.push('');
    lines.push('| Severity | Type | Message | URL |');
    lines.push('|----------|------|---------|-----|');
    for (const a of alerts) {
      lines.push(`| ${a.severity} | ${a.type} | ${a.message} | ${a.url} |`);
    }
    lines.push('');
  }

  lines.push('## Quota & Safety');
  lines.push('');
  lines.push('- Max URLs per run: ' + MAX_URLS_PER_RUN);
  lines.push('- Batch concurrency: ' + BATCH_CONCURRENCY);
  lines.push('- OAuth scope: webmasters.readonly (URL Inspection only)');
  lines.push('- No Google Indexing API calls made');
  lines.push('- No guaranteed indexing claimed');
  lines.push('');
  lines.push('---');
  lines.push('*Generated by EasyWorkTools GSC Indexing Monitor. Google controls final indexing decisions.*');

  return lines.join('\n');
}

function generateJsonReport(runResult, summary, transitions, alerts, inventory) {
  return {
    runId,
    startedAt,
    completedAt: nowIso(),
    site: SITE_URL,
    status: runResult.status,
    config: {
      maxUrlsPerRun: MAX_URLS_PER_RUN,
      batchConcurrency: BATCH_CONCURRENCY,
      oauthScope: 'https://www.googleapis.com/auth/webmasters.readonly',
    },
    results: {
      processed: runResult.processed || 0,
      indexed: runResult.indexed || 0,
      notIndexed: runResult.notIndexed || 0,
      errors: runResult.errors || 0,
    },
    summary,
    transitions,
    alerts,
    inventory,
  };
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  runId = `run-${Date.now()}`;
  startedAt = nowIso();

  console.log(`Starting GSC monitoring run ${runId}`);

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
  const dueUrls = Object.values(inventory)
    .filter((entry) => {
      if (!entry.nextScheduledInspection) return true;
      return new Date(entry.nextScheduledInspection) <= new Date();
    })
    .sort((a, b) => {
      // Priority: unknown_to_google first, then discovered_not_indexed
      const weight = { unknown_to_google: 100, discovered_not_indexed: 80, crawled_not_indexed: 60, blocked: 70, crawl_problem: 50, canonical_exclusion: 40, api_error: 30, not_inspected: 10 };
      return (weight[b.state] || 0) - (weight[a.state] || 0);
    })
    .slice(0, MAX_URLS_PER_RUN)
    .map((e) => e.url);

  console.log(`URLs due for inspection: ${dueUrls.length}`);

  if (dueUrls.length === 0) {
    console.log('No URLs due for inspection.');
    const runState = recordRun(state.runs, 'url_inspection', startedAt, 'idle', {
      processed: 0, indexed: 0, notIndexed: 0, errors: 0,
    });
    state.runs = runState;
    saveState(state);

    const summary = summarizeInventory(state.urlInventory);
    const reportMd = generateMarkdownReport(
      { status: 'idle', processed: 0, indexed: 0, notIndexed: 0, errors: 0 },
      summary, [], []
    );
    const reportJson = generateJsonReport(
      { status: 'idle', processed: 0, indexed: 0, notIndexed: 0, errors: 0 },
      summary, [], [], state.urlInventory
    );

    if (!fs.existsSync(REPORT_DIR)) fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.writeFileSync(datedReportName('.md'), reportMd, 'utf8');
    fs.writeFileSync(datedReportName('.json'), JSON.stringify(reportJson, null, 2), 'utf8');

    console.log('Run complete: idle (no URLs due)');
    process.exit(0);
  }

  // Inspect URLs in batches
  const results = await inspectBatch(accessToken, SITE_URL, dueUrls, {
    concurrency: BATCH_CONCURRENCY,
    delayMs: 1000,
  });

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
      const coverageState = (r.data.inspectionResult.coverageState || '').toLowerCase();
      const verdict = (r.data.inspectionResult.verdict || '').toUpperCase();
      return verdict === 'PASS' && (coverageState.includes('indexed') || coverageState.includes('submitted'));
    }).length,
    notIndexed: successful.length - successful.filter(r => {
      const coverageState = (r.data.inspectionResult.coverageState || '').toLowerCase();
      const verdict = (r.data.inspectionResult.verdict || '').toUpperCase();
      return verdict === 'PASS' && (coverageState.includes('indexed') || coverageState.includes('submitted'));
    }).length,
    errors: failed.length,
  };

  const runState = recordRun(state.runs, 'url_inspection', startedAt, 'completed', stats, failed.length > 0 ? 'Some inspections failed' : null);
  state.runs = runState;

  // Save state atomically
  saveState(state);

  // Generate reports
  const summary = summarizeInventory(state.urlInventory);
  const reportMd = generateMarkdownReport({ status: 'completed', ...stats }, summary, transitions, state.alerts.slice(-20));
  const reportJson = generateJsonReport({ status: 'completed', ...stats }, summary, transitions, state.alerts.slice(-20), state.urlInventory);

  if (!fs.existsSync(REPORT_DIR)) fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(datedReportName('.md'), reportMd, 'utf8');
  fs.writeFileSync(datedReportName('.json'), JSON.stringify(reportJson, null, 2), 'utf8');

  console.log(`Run complete: processed=${stats.processed}, indexed=${stats.indexed}, notIndexed=${stats.notIndexed}, errors=${stats.errors}`);
  console.log(`Transitions detected: ${transitions.length}`);
  console.log(`New alerts: ${alerts.length + failureAlerts.length}`);
}

main().catch((e) => {
  console.error('Fatal error:', sanitizeForLog({ message: e.message, stack: e.stack ? e.stack.split('\n').slice(0, 5) : undefined }));
  process.exit(1);
});
