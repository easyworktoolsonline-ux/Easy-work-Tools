// JSON-based persistent state for EasyWorkTools GSC monitoring.
//
// No database required. All state is stored as JSON files in the `state/`
// directory with atomic write semantics (write to .tmp, then rename).
//
// Files:
//   state/url-inventory.json    - Current state of every tracked URL
//   state/inspection-history.json - Append-only log of every inspection result
//   state/transitions.json      - State transitions (regressions, recoveries)
//   state/runs.json             - Run history (started, completed, status, counts)
//   state/alerts.json           - Active alerts requiring attention
//
// All public functions are pure where possible and return new state objects
// rather than mutating in place, making them easy to test.

import fs from 'node:fs';
import path from 'node:path';
import { classifyInspection } from './state-machine.js';

const STATE_DIR = 'state';

const URL_INVENTORY_FILE = path.join(STATE_DIR, 'url-inventory.json');
const INSPECTION_HISTORY_FILE = path.join(STATE_DIR, 'inspection-history.json');
const TRANSITIONS_FILE = path.join(STATE_DIR, 'transitions.json');
const RUNS_FILE = path.join(STATE_DIR, 'runs.json');
const ALERTS_FILE = path.join(STATE_DIR, 'alerts.json');

// ---------------------------------------------------------------------------
// Atomic file helpers
// ---------------------------------------------------------------------------

// Read a JSON file, returning a default value if missing or corrupt.
export function readJsonFile(filePath, defaultValue) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    if (e.code === 'ENOENT') return defaultValue;
    throw e;
  }
}

// Write a JSON file atomically: write to .tmp, then rename.
export function writeJsonFileAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpFile = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpFile, filePath);
}

// ---------------------------------------------------------------------------
// State initialization
// ---------------------------------------------------------------------------

// Initialize all state files if they don't exist.
export function initializeState() {
  writeJsonFileAtomic(URL_INVENTORY_FILE, {});
  writeJsonFileAtomic(INSPECTION_HISTORY_FILE, []);
  writeJsonFileAtomic(TRANSITIONS_FILE, []);
  writeJsonFileAtomic(RUNS_FILE, []);
  writeJsonFileAtomic(ALERTS_FILE, []);
}

// Load all state files.
export function loadState() {
  return {
    urlInventory: readJsonFile(URL_INVENTORY_FILE, {}),
    inspectionHistory: readJsonFile(INSPECTION_HISTORY_FILE, []),
    transitions: readJsonFile(TRANSITIONS_FILE, []),
    runs: readJsonFile(RUNS_FILE, []),
    alerts: readJsonFile(ALERTS_FILE, []),
  };
}

// Save all state files atomically.
export function saveState(state) {
  writeJsonFileAtomic(URL_INVENTORY_FILE, state.urlInventory);
  writeJsonFileAtomic(INSPECTION_HISTORY_FILE, state.inspectionHistory);
  writeJsonFileAtomic(TRANSITIONS_FILE, state.transitions);
  writeJsonFileAtomic(RUNS_FILE, state.runs);
  writeJsonFileAtomic(ALERTS_FILE, state.alerts);
}

// ---------------------------------------------------------------------------
// URL inventory management
// ---------------------------------------------------------------------------

// Convert a URL record to the persistent inventory entry format.
function recordToInventoryEntry(record) {
  return {
    url: record.url,
    category: record.category,
    state: record.state,
    googleVerdict: record.googleVerdict || null,
    coverageState: record.coverageState || null,
    indexingState: record.indexingState || null,
    lastCrawlTime: record.lastCrawlTime || null,
    googleCanonical: record.googleCanonical || null,
    userCanonical: record.userCanonical || null,
    sitemapMember: record.sitemapMember || false,
    lastInspectionTime: record.lastInspectionTime || null,
    lastSuccessfulInspection: record.lastSuccessfulInspection || null,
    firstDetectedNonIndexed: record.firstDetectedNonIndexed || null,
    lastIndexingStatusTransition: record.lastIndexingStatusTransition || null,
    nonIndexingReason: record.nonIndexingReason || null,
    recommendedAction: record.recommendedAction || null,
    nextScheduledInspection: record.nextScheduledInspection || null,
    retryCount: record.retryCount || 0,
    lastError: record.lastError || null,
    inspectedAt: record.inspectedAt || null,
    updatedAt: new Date().toISOString(),
  };
}

// Initialize the URL inventory from URL lists and existing inspection results.
export function initializeInventory(toolUrls, blogUrls, existingResults = []) {
  const inventory = {};

  const allUrls = [...toolUrls.map(u => ({ url: u, category: 'tool' })), ...blogUrls.map(u => ({ url: u, category: 'blog' }))];

  // Build a lookup from existing inspection results by URL
  const resultsByUrl = {};
  for (const result of existingResults) {
    resultsByUrl[result.url] = result;
  }

  for (const { url, category } of allUrls) {
    const existing = resultsByUrl[url];
    if (existing) {
      // Classify state from existing inspection result (verdict/coverageState)
      const classification = classifyInspection(url, {
        indexStatusResult: {
          verdict: existing.verdict || null,
          coverageState: existing.coverageState || null,
          googleCanonical: existing.googleCanonical || null,
          lastCrawlTime: existing.lastCrawlTime || null,
        },
      });

      const isIndexed = classification.state === 'indexed';
      inventory[url] = {
        url,
        category,
        state: classification.state,
        googleVerdict: existing.verdict || null,
        coverageState: existing.coverageState || null,
        indexingState: existing.indexingState || null,
        lastCrawlTime: existing.lastCrawlTime || null,
        googleCanonical: existing.googleCanonical || null,
        userCanonical: existing.userCanonical || null,
        sitemapMember: existing.sitemaps && existing.sitemaps.length > 0,
        lastInspectionTime: existing.inspectedAt || null,
        lastSuccessfulInspection: existing.inspectedAt || null,
        firstDetectedNonIndexed: isIndexed ? null : existing.inspectedAt || null,
        lastIndexingStatusTransition: null,
        nonIndexingReason: isIndexed ? null : classification.reason || null,
        recommendedAction: isIndexed ? 'monitor_weekly' : 'inspect_via_api',
        nextScheduledInspection: new Date().toISOString(),
        retryCount: 0,
        lastError: null,
        inspectedAt: existing.inspectedAt || null,
        updatedAt: new Date().toISOString(),
      };
    } else {
      inventory[url] = {
        url,
        category,
        state: 'not_inspected',
        googleVerdict: null,
        coverageState: null,
        indexingState: null,
        lastCrawlTime: null,
        googleCanonical: null,
        userCanonical: null,
        sitemapMember: false,
        lastInspectionTime: null,
        lastSuccessfulInspection: null,
        firstDetectedNonIndexed: null,
        lastIndexingStatusTransition: null,
        nonIndexingReason: null,
        recommendedAction: 'inspect_via_api',
        nextScheduledInspection: new Date().toISOString(),
        retryCount: 0,
        lastError: null,
        inspectedAt: null,
        updatedAt: new Date().toISOString(),
      };
    }
  }

  return inventory;
}

// Merge inspection results into the inventory, detecting transitions.
// Returns { inventory, transitions, alerts }.
export function applyInspectionsToInventory(inventory, inspectionResults) {
  const transitions = [];
  const alerts = [];
  const now = new Date().toISOString();

  for (const result of inspectionResults) {
    if (!result.ok) continue;

    const { url } = result;
    const data = result.data;
    const inspectionResult = data.inspectionResult || {};
    const indexStatus = inspectionResult.indexStatusResult || {};

    const entry = inventory[url];
    if (!entry) continue;

    const previousState = entry.state;

    // Update entry fields from inspection result (nested under indexStatusResult)
    entry.googleVerdict = indexStatus.verdict || null;
    entry.coverageState = indexStatus.coverageState || null;
    entry.indexingState = indexStatus.indexingState || null;
    entry.lastCrawlTime = indexStatus.lastCrawlTime || indexStatus.indexingTime || null;
    entry.googleCanonical = indexStatus.googleCanonical || null;
    entry.userCanonical = indexStatus.userCanonical || indexStatus.claimedCanonical || null;
    entry.lastInspectionTime = now;
    entry.lastSuccessfulInspection = now;
    entry.lastError = null;
    entry.retryCount = 0;
    entry.inspectedAt = now;
    entry.updatedAt = now;

    // Classify the new state
    const coverageState = (entry.coverageState || '').toLowerCase();
    const verdict = (entry.googleVerdict || '').toUpperCase();

    let newState;
    if (verdict === 'PASS' && (coverageState.includes('indexed') || coverageState.includes('submitted'))) {
      newState = 'indexed';
    } else if (coverageState.includes('unknown to google')) {
      newState = 'unknown_to_google';
    } else if (coverageState.includes('discovered')) {
      newState = 'discovered_not_indexed';
    } else if (coverageState.includes('crawled') && coverageState.includes('not indexed')) {
      newState = 'crawled_not_indexed';
    } else if (coverageState.includes('canonical') || coverageState.includes('redirect')) {
      newState = 'canonical_exclusion';
    } else if (verdict === 'FAIL' || coverageState.includes('error') || coverageState.includes('issue')) {
      newState = 'crawl_problem';
    } else if (coverageState.includes('blocked') || coverageState.includes('noindex') || coverageState.includes('robots')) {
      newState = 'blocked';
    } else {
      newState = 'api_error';
    }

    entry.state = newState;

    // Set firstDetectedNonIndexed when first detected as non-indexed
    if (newState !== 'indexed' && entry.firstDetectedNonIndexed === null) {
      entry.firstDetectedNonIndexed = now;
    }

    // Detect transitions
    if (previousState !== newState) {
      entry.lastIndexingStatusTransition = now;
      transitions.push({
        url,
        category: entry.category,
        transitionedAt: now,
        fromState: previousState,
        toState: newState,
        reason: `Transitioned from ${previousState} to ${newState}`,
      });

      // Generate alerts for regressions and recoveries
      if (previousState === 'indexed' && newState !== 'indexed') {
        alerts.push({
          id: `regression-${url}-${now}`,
          type: 'indexing_regression',
          severity: 'high',
          message: `URL regressed from indexed to ${newState}: ${url}`,
          url,
          category: entry.category,
          createdAt: now,
          acknowledged: false,
        });
      }
      if (previousState !== 'indexed' && newState === 'indexed') {
        alerts.push({
          id: `recovery-${url}-${now}`,
          type: 'indexing_recovery',
          severity: 'medium',
          message: `URL recovered to indexed: ${url}`,
          url,
          category: entry.category,
          createdAt: now,
          acknowledged: false,
        });
      }
    }

    // Update next scheduled inspection based on state
    const intervals = {
      indexed: 7 * 24 * 60 * 60 * 1000,
      unknown_to_google: 3 * 24 * 60 * 60 * 1000,
      discovered_not_indexed: 3 * 24 * 60 * 60 * 1000,
      crawled_not_indexed: 7 * 24 * 60 * 60 * 1000,
      canonical_exclusion: 7 * 24 * 60 * 60 * 1000,
      crawl_problem: 3 * 24 * 60 * 60 * 1000,
      blocked: 7 * 24 * 60 * 60 * 1000,
      server_failure: 3 * 24 * 60 * 60 * 1000,
      api_error: 1 * 24 * 60 * 60 * 1000,
      not_inspected: 0,
    };
    entry.nextScheduledInspection = new Date(Date.now() + (intervals[newState] || 7 * 24 * 60 * 60 * 1000)).toISOString();

    // Set recommended action based on state
    const actions = {
      indexed: 'monitor_weekly',
      unknown_to_google: 'verify_sitemap_membership_and_internal_links',
      discovered_not_indexed: 'reinspect_after_sitemap_refresh',
      crawled_not_indexed: 'investigate_content_quality_and_duplication',
      canonical_exclusion: 'verify_canonical_consistency',
      crawl_problem: 'fix_technical_issue_then_reinspect',
      blocked: 'remove_robots_or_noindex_blocker',
      server_failure: 'fix_server_issue_then_reinspect',
      api_error: 'retry_with_backoff',
      not_inspected: 'inspect_via_api',
    };
    entry.recommendedAction = actions[newState] || 'inspect_via_api';

    inventory[url] = entry;
  }

  return { inventory, transitions, alerts };
}

// Record failed inspections (errors) in the inventory.
export function applyFailuresToInventory(inventory, failedResults) {
  const alerts = [];
  const now = new Date().toISOString();

  for (const result of failedResults) {
    const { url, error, retryable } = result;
    const entry = inventory[url];
    if (!entry) continue;

    entry.retryCount = (entry.retryCount || 0) + 1;
    entry.lastError = error;
    entry.lastInspectionTime = now;
    entry.updatedAt = now;

    // If not retryable, schedule for next run; if retryable, schedule sooner
    const delayMs = retryable ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000; // 1 hour vs 24 hours
    entry.nextScheduledInspection = new Date(Date.now() + delayMs).toISOString();

    inventory[url] = entry;

    alerts.push({
      id: `inspection_error-${url}-${now}`,
      type: 'inspection_error',
      severity: 'medium',
      message: `Inspection failed for ${url}: ${error}`,
      url,
      category: entry.category,
      createdAt: now,
      acknowledged: false,
    });
  }

  return { inventory, alerts };
}

// ---------------------------------------------------------------------------
// Run history
// ---------------------------------------------------------------------------

export function recordRun(runs, jobType, startedAt, status, stats, errorDetail) {
  const run = {
    id: `${jobType}-${startedAt}`,
    jobType,
    startedAt,
    completedAt: new Date().toISOString(),
    status,
    urlsProcessed: stats.processed || 0,
    urlsIndexed: stats.indexed || 0,
    urlsNotIndexed: stats.notIndexed || 0,
    errors: stats.errors || 0,
    errorDetail: errorDetail || null,
  };
  return [...runs, run];
}

// ---------------------------------------------------------------------------
// Alerts management
// ---------------------------------------------------------------------------

export function addAlerts(alerts, newAlerts) {
  return [...alerts, ...newAlerts];
}

export function acknowledgeAlert(alerts, alertId) {
  return alerts.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a));
}

// ---------------------------------------------------------------------------
// Summary statistics
// ---------------------------------------------------------------------------

export function summarizeInventory(inventory) {
  const entries = Object.values(inventory);
  const total = entries.length;
  const byState = {};
  let indexed = 0;
  let notIndexed = 0;
  let errors = 0;
  let notInspected = 0;

  for (const entry of entries) {
    const state = entry.state || 'not_inspected';
    byState[state] = (byState[state] || 0) + 1;
    if (state === 'indexed') indexed += 1;
    else if (state === 'api_error') errors += 1;
    else if (state === 'not_inspected') notInspected += 1;
    else notIndexed += 1;
  }

  return {
    total,
    indexed,
    notIndexed,
    errors,
    notInspected,
    indexedPercentage: total > 0 ? Math.round((indexed / total) * 100) : 0,
    byState,
  };
}

// ---------------------------------------------------------------------------
// Priority queue (non-indexed URLs sorted by priority)
// ---------------------------------------------------------------------------

export function getPriorityQueue(inventory) {
  const entries = Object.values(inventory).filter((e) => e.state !== 'indexed');
  // Simple priority: unknown_to_google > discovered_not_indexed > crawled_not_indexed > others
  const stateWeight = {
    unknown_to_google: 100,
    discovered_not_indexed: 80,
    crawled_not_indexed: 60,
    blocked: 70,
    crawl_problem: 50,
    canonical_exclusion: 40,
    api_error: 70,
    not_inspected: 10,
    server_failure: 90,
  };
  const categoryWeight = { tool: 20, blog: 15, homepage: 25, category: 10, resource: 10, static: 5, other: 5 };

  return entries
    .map((e) => ({
      ...e,
      priorityScore: (stateWeight[e.state] || 0) + (categoryWeight[e.category] || 0),
    }))
    .sort((a, b) => b.priorityScore - a.priorityScore);
}