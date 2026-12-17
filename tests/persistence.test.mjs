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
          verdict: 'PASS',
          coverageState: 'Submitted and indexed',
          googleCanonical: 'https://easyworktools.online/tools/test-page/',
          lastCrawlTime: '2026-12-17T00:00:00Z',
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
          verdict: 'NEUTRAL',
          coverageState: 'URL is unknown to Google',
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
});
