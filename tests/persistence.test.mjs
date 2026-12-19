// Persistence module tests — EasyWorkTools GSC monitoring
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

import {
  initializeState,
  loadState,
  saveState,
  readJsonFile,
  writeJsonFileAtomic,
  initializeInventory,
  applyInspectionsToInventory,
  applyFailuresToInventory,
  recordRun,
  addAlerts,
  acknowledgeAlert,
  summarizeInventory,
  getPriorityQueue,
} from '../intelligence/persistence.mjs';

// Create a temporary directory for state files during tests
const TEST_STATE_DIR = path.join(os.tmpdir(), `ewt-persistence-test-${Date.now()}`);
const ORIGINAL_STATE_DIR = 'state';

// Patch STATE_DIR by re-importing with a different directory — instead we test
// the atomic write/read functions directly and use the module's functions with
// a temporary filesystem approach. Since persistence.mjs hardcodes STATE_DIR,
// we test via the exported functions that accept file paths.

test('persistence: atomic write and read round-trip', () => {
  const tmpFile = path.join(TEST_STATE_DIR, 'test-roundtrip.json');
  fs.mkdirSync(TEST_STATE_DIR, { recursive: true });

  const data = { key: 'value', number: 42, nested: { a: 1 } };
  writeJsonFileAtomic(tmpFile, data);

  const readBack = readJsonFile(tmpFile, null);
  assert.deepEqual(readBack, data);

  // Clean up
  fs.rmSync(TEST_STATE_DIR, { recursive: true });
});

test('persistence: readJsonFile returns default for missing file', () => {
  const result = readJsonFile('/nonexistent/path/file.json', { default: true });
  assert.deepEqual(result, { default: true });
});

test('persistence: initializeInventory creates entries for all URLs', () => {
  const toolUrls = ['https://easyworktools.online/tools/age-calculator/'];
  const blogUrls = ['https://easyworktools.online/blog/ai-detector'];
  const existingResults = [];

  const inventory = initializeInventory(toolUrls, blogUrls, existingResults);

  assert.equal(Object.keys(inventory).length, 2);
  assert.equal(inventory['https://easyworktools.online/tools/age-calculator/'].category, 'tool');
  assert.equal(inventory['https://easyworktools.online/blog/ai-detector'].category, 'blog');
  assert.equal(inventory['https://easyworktools.online/tools/age-calculator/'].state, 'not_inspected');
  assert.equal(inventory['https://easyworktools.online/blog/ai-detector'].state, 'not_inspected');
});

test('persistence: initializeInventory seeds from existing results', () => {
  const toolUrls = ['https://easyworktools.online/tools/hp-to-kw/'];
  const blogUrls = [];
  const existingResults = [
    {
      url: 'https://easyworktools.online/tools/hp-to-kw/',
      verdict: 'PASS',
      coverageState: 'Submitted and indexed',
      googleCanonical: 'https://easyworktools.online/tools/hp-to-kw/',
      lastCrawlTime: '2026-12-02T23:49:23Z',
      inspectedAt: '2026-12-17T01:00:00Z',
      state: 'indexed',
      sitemaps: [],
    },
  ];

  const inventory = initializeInventory(toolUrls, blogUrls, existingResults);
  const entry = inventory['https://easyworktools.online/tools/hp-to-kw/'];

  assert.equal(entry.state, 'indexed');
  assert.equal(entry.googleVerdict, 'PASS');
  assert.equal(entry.coverageState, 'Submitted and indexed');
  assert.equal(entry.lastCrawlTime, '2026-12-02T23:49:23Z');
  assert.equal(entry.firstDetectedNonIndexed, null); // indexed URLs don't get firstDetectedNonIndexed
});

test('persistence: applyInspectionsToInventory detects indexed transition', () => {
  const inventory = {
    'https://easyworktools.online/tools/test-page/': {
      url: 'https://easyworktools.online/tools/test-page/',
      category: 'tool',
      state: 'unknown_to_google',
      googleVerdict: 'NEUTRAL',
      coverageState: 'URL is unknown to Google',
      lastInspectionTime: null,
      lastSuccessfulInspection: null,
      firstDetectedNonIndexed: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  };

  const results = [
    {
      ok: true,
      url: 'https://easyworktools.online/tools/test-page/',
      data: {
        inspectionResult: {
          indexStatusResult: {
            verdict: 'PASS',
            coverageState: 'Submitted and indexed',
            googleCanonical: 'https://easyworktools.online/tools/test-page/',
            lastCrawlTime: '2026-12-17T00:00:00Z',
          },
        },
      },
    },
  ];

  const { inventory: updated, transitions, alerts } = applyInspectionsToInventory(inventory, results);

  assert.equal(updated['https://easyworktools.online/tools/test-page/'].state, 'indexed');
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].fromState, 'unknown_to_google');
  assert.equal(transitions[0].toState, 'indexed');

  // Recovery alert should be generated
  const recoveryAlerts = alerts.filter((a) => a.type === 'indexing_recovery');
  assert.equal(recoveryAlerts.length, 1);
  assert.equal(recoveryAlerts[0].severity, 'medium');
});

test('persistence: applyInspectionsToInventory detects regression', () => {
  const inventory = {
    'https://easyworktools.online/tools/test-page/': {
      url: 'https://easyworktools.online/tools/test-page/',
      category: 'tool',
      state: 'indexed',
      googleVerdict: 'PASS',
      coverageState: 'Submitted and indexed',
      lastInspectionTime: null,
      lastSuccessfulInspection: null,
      firstDetectedNonIndexed: null,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  };

  const results = [
    {
      ok: true,
      url: 'https://easyworktools.online/tools/test-page/',
      data: {
        inspectionResult: {
          indexStatusResult: {
            verdict: 'NEUTRAL',
            coverageState: 'URL is unknown to Google',
          },
        },
      },
    },
  ];

  const { inventory: updated, transitions, alerts } = applyInspectionsToInventory(inventory, results);

  assert.equal(updated['https://easyworktools.online/tools/test-page/'].state, 'unknown_to_google');
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].fromState, 'indexed');
  assert.equal(transitions[0].toState, 'unknown_to_google');

  // Regression alert should be generated
  const regressionAlerts = alerts.filter((a) => a.type === 'indexing_regression');
  assert.equal(regressionAlerts.length, 1);
  assert.equal(regressionAlerts[0].severity, 'high');
});

test('persistence: applyFailuresToInventory records errors and increments retry', () => {
  const inventory = {
    'https://easyworktools.online/tools/test-page/': {
      url: 'https://easyworktools.online/tools/test-page/',
      category: 'tool',
      state: 'not_inspected',
      retryCount: 0,
      lastError: null,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  };

  const failed = [
    { url: 'https://easyworktools.online/tools/test-page/', error: 'rate_limited', retryable: true },
  ];

  const { inventory: updated, alerts } = applyFailuresToInventory(inventory, failed);

  assert.equal(updated['https://easyworktools.online/tools/test-page/'].retryCount, 1);
  assert.equal(updated['https://easyworktools.online/tools/test-page/'].lastError, 'rate_limited');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].type, 'inspection_error');
});

test('persistence: summarizeInventory computes correct statistics', () => {
  const inventory = {
    'https://easyworktools.online/tools/a/': { state: 'indexed', category: 'tool' },
    'https://easyworktools.online/tools/b/': { state: 'indexed', category: 'tool' },
    'https://easyworktools.online/tools/c/': { state: 'unknown_to_google', category: 'tool' },
    'https://easyworktools.online/blog/d/': { state: 'discovered_not_indexed', category: 'blog' },
    'https://easyworktools.online/blog/e/': { state: 'api_error', category: 'blog' },
  };

  const summary = summarizeInventory(inventory);

  assert.equal(summary.total, 5);
  assert.equal(summary.indexed, 2);
  assert.equal(summary.notIndexed, 2); // unknown + discovered = 2 (not indexed, not error)
  assert.equal(summary.errors, 1);
  assert.equal(summary.notInspected, 0);
  assert.equal(summary.indexedPercentage, 40);
  assert.equal(summary.byState.indexed, 2);
  assert.equal(summary.byState.unknown_to_google, 1);
  assert.equal(summary.byState.discovered_not_indexed, 1);
  assert.equal(summary.byState.api_error, 1);
});

test('persistence: getPriorityQueue orders by priority score', () => {
  const inventory = {
    'https://easyworktools.online/blog/low/': {
      url: 'https://easyworktools.online/blog/low/',
      state: 'discovered_not_indexed',
      category: 'blog',
    },
    'https://easyworktools.online/tools/high/': {
      url: 'https://easyworktools.online/tools/high/',
      state: 'unknown_to_google',
      category: 'tool',
    },
    'https://easyworktools.online/tools/indexed/': {
      url: 'https://easyworktools.online/tools/indexed/',
      state: 'indexed',
      category: 'tool',
    },
  };

  const queue = getPriorityQueue(inventory);

  // Indexed URLs should be excluded
  assert.ok(queue.every((e) => e.state !== 'indexed'));
  // unknown_to_google tool should rank highest
  assert.equal(queue[0].url, 'https://easyworktools.online/tools/high/');
  // discovered_not_indexed blog should be second
  assert.equal(queue[1].url, 'https://easyworktools.online/blog/low/');
});

test('persistence: addAlerts and acknowledgeAlert', () => {
  const alerts = [];
  const now = '2026-12-17T00:00:00Z';

  const withAlerts = addAlerts(alerts, [
    { id: 'alert-1', type: 'indexing_regression', severity: 'high', message: 'Test regression', url: 'https://example.com/', createdAt: now, acknowledged: false },
  ]);

  assert.equal(withAlerts.length, 1);

  const acknowledged = acknowledgeAlert(withAlerts, 'alert-1');
  assert.equal(acknowledged[0].acknowledged, true);
});

test('persistence: recordRun appends to run history', () => {
  const runs = [];
  const updated = recordRun(runs, 'url_inspection', '2026-12-17T02:00:00Z', 'completed', {
    processed: 10, indexed: 5, notIndexed: 5, errors: 0,
  });

  assert.equal(updated.length, 1);
  assert.equal(updated[0].jobType, 'url_inspection');
  assert.equal(updated[0].status, 'completed');
  assert.equal(updated[0].urlsProcessed, 10);
  assert.equal(updated[0].urlsIndexed, 5);
  assert.equal(updated[0].urlsNotIndexed, 5);
  assert.equal(updated[0].urlsNotIndexed, 5);
});

test('persistence: applyInspectionsToInventory classifies all non-indexed states', () => {
  const baseEntry = {
    url: 'https://easyworktools.online/tools/test/',
    category: 'tool',
    state: 'not_inspected',
    googleVerdict: 'NEUTRAL',
    coverageState: 'URL is unknown to Google',
    lastInspectionTime: null,
    lastSuccessfulInspection: null,
    firstDetectedNonIndexed: null,
    updatedAt: '2026-12-01T00:00:00Z',
  };

  const testCases = [
    { coverageState: 'Submitted and indexed', verdict: 'PASS', expectedState: 'indexed' },
    { coverageState: 'URL is unknown to Google', verdict: 'NEUTRAL', expectedState: 'unknown_to_google' },
    { coverageState: 'Discovered - currently not indexed', verdict: 'NEUTRAL', expectedState: 'discovered_not_indexed' },
    { coverageState: 'Crawled - currently not indexed', verdict: 'NEUTRAL', expectedState: 'crawled_not_indexed' },
    { coverageState: 'Alternate page with proper canonical tag', verdict: 'NEUTRAL', expectedState: 'canonical_exclusion' },
    { coverageState: 'Crawl anomaly', verdict: 'FAIL', expectedState: 'crawl_problem' },
    { coverageState: 'Blocked by robots.txt', verdict: 'NEUTRAL', expectedState: 'blocked' },
    { coverageState: 'Some unknown state', verdict: 'NEUTRAL', expectedState: 'api_error' },
  ];

  for (const tc of testCases) {
    const inventory = {
      'https://easyworktools.online/tools/test/': { ...baseEntry, url: 'https://easyworktools.online/tools/test/' },
    };
    const results = [{
      ok: true,
      url: 'https://easyworktools.online/tools/test/',
      data: { inspectionResult: { indexStatusResult: { verdict: tc.verdict, coverageState: tc.coverageState } } },
    }];

    const { inventory: updated } = applyInspectionsToInventory(inventory, results);
    assert.equal(
      updated['https://easyworktools.online/tools/test/'].state,
      tc.expectedState,
      `Expected ${tc.expectedState} for "${tc.coverageState}" but got ${updated['https://easyworktools.online/tools/test/'].state}`
    );
  }
});

test('persistence: applyInspectionsToInventory sets nextScheduledInspection based on state', () => {
  const baseEntry = {
    url: 'https://easyworktools.online/tools/test/',
    category: 'tool',
    state: 'not_inspected',
    googleVerdict: 'NEUTRAL',
    coverageState: 'URL is unknown to Google',
    lastInspectionTime: null,
    lastSuccessfulInspection: null,
    firstDetectedNonIndexed: null,
    updatedAt: '2026-12-01T00:00:00Z',
  };

  const testCases = [
    { coverageState: 'Submitted and indexed', verdict: 'PASS', expectedInterval: 7 * 24 * 60 * 60 * 1000 },
    { coverageState: 'URL is unknown to Google', verdict: 'NEUTRAL', expectedInterval: 3 * 24 * 60 * 60 * 1000 },
    { coverageState: 'Discovered - currently not indexed', verdict: 'NEUTRAL', expectedInterval: 3 * 24 * 60 * 60 * 1000 },
    { coverageState: 'Crawled - currently not indexed', verdict: 'NEUTRAL', expectedInterval: 7 * 24 * 60 * 60 * 1000 },
    { coverageState: 'Blocked by robots.txt', verdict: 'NEUTRAL', expectedInterval: 7 * 24 * 60 * 60 * 1000 },
    { coverageState: 'Crawl anomaly', verdict: 'FAIL', expectedInterval: 3 * 24 * 60 * 60 * 1000 },
    { coverageState: 'Some unknown state', verdict: 'NEUTRAL', expectedInterval: 1 * 24 * 60 * 60 * 1000 },
  ];

  for (const tc of testCases) {
    const inventory = {
      'https://easyworktools.online/tools/test/': { ...baseEntry, url: 'https://easyworktools.online/tools/test/' },
    };
    const results = [{
      ok: true,
      url: 'https://easyworktools.online/tools/test/',
      data: { inspectionResult: { indexStatusResult: { verdict: tc.verdict, coverageState: tc.coverageState } } },
    }];

    const { inventory: updated } = applyInspectionsToInventory(inventory, results);
    const nextInspection = new Date(updated['https://easyworktools.online/tools/test/'].nextScheduledInspection).getTime();
    const now = Date.now();
    const diff = nextInspection - now;

    // Allow small tolerance (1 second)
    assert.ok(
      Math.abs(diff - tc.expectedInterval) < 1000,
      `Expected nextScheduledInspection ~${tc.expectedInterval}ms from now for "${tc.coverageState}", got ${diff}ms`
    );
  }
});

test('persistence: applyInspectionsToInventory sets recommendedAction based on state', () => {
  const baseEntry = {
    url: 'https://easyworktools.online/tools/test/',
    category: 'tool',
    state: 'not_inspected',
    googleVerdict: 'NEUTRAL',
    coverageState: 'URL is unknown to Google',
    lastInspectionTime: null,
    lastSuccessfulInspection: null,
    firstDetectedNonIndexed: null,
    updatedAt: '2026-12-01T00:00:00Z',
  };

  const testCases = [
    { coverageState: 'Submitted and indexed', verdict: 'PASS', expectedAction: 'monitor_weekly' },
    { coverageState: 'URL is unknown to Google', verdict: 'NEUTRAL', expectedAction: 'verify_sitemap_membership_and_internal_links' },
    { coverageState: 'Discovered - currently not indexed', verdict: 'NEUTRAL', expectedAction: 'reinspect_after_sitemap_refresh' },
    { coverageState: 'Crawled - currently not indexed', verdict: 'NEUTRAL', expectedAction: 'investigate_content_quality_and_duplication' },
    { coverageState: 'Blocked by robots.txt', verdict: 'NEUTRAL', expectedAction: 'remove_robots_or_noindex_blocker' },
    { coverageState: 'Crawl anomaly', verdict: 'FAIL', expectedAction: 'fix_technical_issue_then_reinspect' },
  ];

  for (const tc of testCases) {
    const inventory = {
      'https://easyworktools.online/tools/test/': { ...baseEntry, url: 'https://easyworktools.online/tools/test/' },
    };
    const results = [{
      ok: true,
      url: 'https://easyworktools.online/tools/test/',
      data: { inspectionResult: { indexStatusResult: { verdict: tc.verdict, coverageState: tc.coverageState } } },
    }];

    const { inventory: updated } = applyInspectionsToInventory(inventory, results);
    assert.equal(
      updated['https://easyworktools.online/tools/test/'].recommendedAction,
      tc.expectedAction,
      `Expected action ${tc.expectedAction} for "${tc.coverageState}"`
    );
  }
});

test('persistence: getPriorityQueue includes all non-indexed state categories', () => {
  const inventory = {
    'https://easyworktools.online/tools/a/': { url: 'a', state: 'indexed', category: 'tool' },
    'https://easyworktools.online/tools/b/': { url: 'b', state: 'unknown_to_google', category: 'tool' },
    'https://easyworktools.online/tools/c/': { url: 'c', state: 'discovered_not_indexed', category: 'tool' },
    'https://easyworktools.online/tools/d/': { url: 'd', state: 'crawled_not_indexed', category: 'tool' },
    'https://easyworktools.online/tools/e/': { url: 'e', state: 'canonical_exclusion', category: 'tool' },
    'https://easyworktools.online/tools/f/': { url: 'f', state: 'crawl_problem', category: 'tool' },
    'https://easyworktools.online/tools/g/': { url: 'g', state: 'blocked', category: 'tool' },
    'https://easyworktools.online/tools/h/': { url: 'h', state: 'server_failure', category: 'tool' },
    'https://easyworktools.online/tools/i/': { url: 'i', state: 'api_error', category: 'tool' },
    'https://easyworktools.online/tools/j/': { url: 'j', state: 'not_inspected', category: 'tool' },
  };

  const queue = getPriorityQueue(inventory);

  // Should have 9 entries (all except indexed)
  assert.equal(queue.length, 9);

  // Verify all non-indexed states are represented
  const statesInQueue = new Set(queue.map(e => e.state));
  assert.ok(statesInQueue.has('unknown_to_google'));
  assert.ok(statesInQueue.has('discovered_not_indexed'));
  assert.ok(statesInQueue.has('crawled_not_indexed'));
  assert.ok(statesInQueue.has('canonical_exclusion'));
  assert.ok(statesInQueue.has('crawl_problem'));
  assert.ok(statesInQueue.has('blocked'));
  assert.ok(statesInQueue.has('server_failure'));
  assert.ok(statesInQueue.has('api_error'));
  assert.ok(statesInQueue.has('not_inspected'));
  assert.ok(!statesInQueue.has('indexed'));
});

test('persistence: getPriorityQueue gives api_error priority weight of 70', () => {
  const inventory = {
    'https://easyworktools.online/tools/api-error-tool/': {
      url: 'https://easyworktools.online/tools/api-error-tool/',
      state: 'api_error',
      category: 'tool',
    },
    'https://easyworktools.online/tools/crawl-problem-tool/': {
      url: 'https://easyworktools.online/tools/crawl-problem-tool/',
      state: 'crawl_problem',
      category: 'tool',
    },
    'https://easyworktools.online/blog/api-error-blog/': {
      url: 'https://easyworktools.online/blog/api-error-blog/',
      state: 'api_error',
      category: 'blog',
    },
  };

  const queue = getPriorityQueue(inventory);

  // api_error tool: stateWeight 70 + categoryWeight 20 = 90
  // api_error blog: stateWeight 70 + categoryWeight 15 = 85
  // crawl_problem tool: stateWeight 50 + categoryWeight 20 = 70
  const apiErrorTool = queue.find((e) => e.url === 'https://easyworktools.online/tools/api-error-tool/');
  const apiErrorBlog = queue.find((e) => e.url === 'https://easyworktools.online/blog/api-error-blog/');
  const crawlProblem = queue.find((e) => e.url === 'https://easyworktools.online/tools/crawl-problem-tool/');

  assert.ok(apiErrorTool, 'api_error tool should be in queue');
  assert.ok(apiErrorBlog, 'api_error blog should be in queue');
  assert.ok(crawlProblem, 'crawl_problem tool should be in queue');
  assert.ok(apiErrorTool.priorityScore > crawlProblem.priorityScore, 'api_error tool (90) > crawl_problem tool (70)');
  assert.ok(apiErrorBlog.priorityScore > crawlProblem.priorityScore, 'api_error blog (85) > crawl_problem tool (70)');
  assert.equal(apiErrorTool.priorityScore, 90, 'api_error tool priority = 70 + 20 = 90');
  assert.equal(apiErrorBlog.priorityScore, 85, 'api_error blog priority = 70 + 15 = 85');
});

test('persistence: duplicate transition prevention — same state does not create transition', () => {
  const inventory = {
    'https://easyworktools.online/tools/test-page/': {
      url: 'https://easyworktools.online/tools/test-page/',
      category: 'tool',
      state: 'indexed',
      googleVerdict: 'PASS',
      coverageState: 'Submitted and indexed',
      lastInspectionTime: null,
      lastSuccessfulInspection: null,
      firstDetectedNonIndexed: null,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  };

  const results = [
    {
      ok: true,
      url: 'https://easyworktools.online/tools/test-page/',
      data: {
        inspectionResult: {
          indexStatusResult: {
            verdict: 'PASS',
            coverageState: 'Submitted and indexed',
            googleCanonical: 'https://easyworktools.online/tools/test-page/',
            lastCrawlTime: '2026-12-17T00:00:00Z',
          },
        },
      },
    },
  ];

  const { inventory: updated, transitions } = applyInspectionsToInventory(inventory, results);

  // Same state (indexed -> indexed) should not create a transition
  assert.equal(transitions.length, 0);
  assert.equal(updated['https://easyworktools.online/tools/test-page/'].state, 'indexed');
});