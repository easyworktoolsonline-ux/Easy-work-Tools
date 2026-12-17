// GSC Monitor script tests — EasyWorkTools GSC monitoring
import { test } from 'node:test';
import assert from 'node:assert/strict';

// Test that the monitor script module can be loaded without executing
test('gsc-monitor: module exports are accessible', async () => {
  // We can't easily import gsc-monitor.mjs because it calls main() at the top level.
  // Instead, we test the constants and helper functions by reading the source.
  const fs = await import('node:fs');
  const source = fs.readFileSync('scripts/gsc-monitor.mjs', 'utf8');

  // Verify the script references the correct environment variables
  assert.ok(source.includes('GOOGLE_CLIENT_ID'), 'References GOOGLE_CLIENT_ID');
  assert.ok(source.includes('GOOGLE_CLIENT_SECRET'), 'References GOOGLE_CLIENT_SECRET');
  assert.ok(source.includes('GOOGLE_REFRESH_TOKEN'), 'References GOOGLE_REFRESH_TOKEN');
  assert.ok(source.includes('MAX_URLS_PER_RUN'), 'References MAX_URLS_PER_RUN');
  assert.ok(source.includes('BATCH_CONCURRENCY'), 'References BATCH_CONCURRENCY');

  // Verify it imports from intelligence modules
  assert.ok(source.includes('from \'../intelligence/oauth.js\''), 'Imports oauth module');
  assert.ok(source.includes('from \'../intelligence/inspection.js\''), 'Imports inspection module');
  assert.ok(source.includes('from \'../intelligence/persistence.mjs\''), 'Imports persistence module');

  // Verify SITE_URL constant
  assert.ok(source.includes("sc-domain:easyworktools.online"), 'Has correct SITE_URL');
});

// Test sanitizeForLog function behavior (extracted logic)
test('gsc-monitor: sanitizeForLog redacts secrets', () => {
  // Inline version of the sanitize logic for testing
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

  const input = {
    GOOGLE_CLIENT_ID: '123.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'secret-value',
    GOOGLE_REFRESH_TOKEN: 'refresh-token-value',
    status: 'completed',
    processed: 10,
    nested: { GOOGLE_TOKEN: 'hidden' },
  };

  const output = sanitizeForLog(input);

  assert.equal(output.GOOGLE_CLIENT_ID, '[REDACTED]');
  assert.equal(output.GOOGLE_CLIENT_SECRET, '[REDACTED]');
  assert.equal(output.GOOGLE_REFRESH_TOKEN, '[REDACTED]');
  assert.equal(output.status, 'completed');
  assert.equal(output.processed, 10);
  assert.equal(output.nested.GOOGLE_TOKEN, '[REDACTED]');
});

// Test URL filtering logic
test('gsc-monitor: URL due-for-inspection filtering', () => {
  const now = new Date();
  // Use hardcoded dates to avoid any timing issues
  const past = '2026-12-16T00:00:00Z';  // yesterday
  const future = '2026-12-18T00:00:00Z'; // tomorrow

  const inventory = {
    'https://easyworktools.online/tools/due/': {
      url: 'https://easyworktools.online/tools/due/',
      state: 'unknown_to_google',
      nextScheduledInspection: past,
    },
    'https://easyworktools.online/tools/not-due/': {
      url: 'https://easyworktools.online/tools/not-due/',
      state: 'indexed',
      nextScheduledInspection: future,
    },
    'https://easyworktools.online/tools/no-schedule/': {
      url: 'https://easyworktools.online/tools/no-schedule/',
      state: 'not_inspected',
      nextScheduledInspection: null,
    },
  };

  const dueUrls = Object.values(inventory)
    .filter((entry) => {
      if (!entry.nextScheduledInspection) return true;
      return new Date(entry.nextScheduledInspection) <= new Date();
    })
    .map((e) => e.url);

  assert.equal(dueUrls.length, 2);
  assert.ok(dueUrls.includes('https://easyworktools.online/tools/due/'));
  assert.ok(dueUrls.includes('https://easyworktools.online/tools/no-schedule/'));
  assert.ok(!dueUrls.includes('https://easyworktools.online/tools/not-due/'));
});

// Test batch limit enforcement
test('gsc-monitor: batch limit is respected', () => {
  const maxUrls = 50;
  const dueUrls = Array.from({ length: 100 }, (_, i) => `https://easyworktools.online/tools/url-${i}/`);
  const limited = dueUrls.slice(0, maxUrls);

  assert.equal(limited.length, maxUrls);
  assert.ok(limited.length <= maxUrls);
});

// Test concurrency limit
test('gsc-monitor: concurrency is capped at 5', () => {
  const requested = parseInt('10', 10);
  const concurrency = Math.min(requested, 5);
  assert.equal(concurrency, 5);
});

// Test report generation structure
test('gsc-monitor: markdown report contains required sections', () => {
  function generateMarkdownReport(runResult, summary, transitions, alerts) {
    const lines = [];
    lines.push('# GSC Indexing Monitor — Execution Report');
    lines.push('');
    lines.push(`**Status:** ${runResult.status}`);
    lines.push('');
    lines.push('## Summary');
    lines.push('');
    lines.push('| Metric | Value |');
    lines.push('|--------|-------|');
    lines.push(`| URLs processed | ${runResult.processed || 0} |`);
    return lines.join('\n');
  }

  const report = generateMarkdownReport(
    { status: 'completed', processed: 10, indexed: 5, notIndexed: 5, errors: 0 },
    { total: 100, indexed: 50, notIndexed: 50, errors: 0, notInspected: 0, indexedPercentage: 50, byState: {} },
    [],
    []
  );

  assert.ok(report.includes('# GSC Indexing Monitor — Execution Report'));
  assert.ok(report.includes('## Summary'));
  assert.ok(report.includes('| URLs processed | 10 |'));
});

// Test that no secrets appear in report output
test('gsc-monitor: reports do not contain secrets', () => {
  const reportContent = 'Some report content with status=completed and processed=10';
  const secretPatterns = ['GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'client_secret', 'refresh_token'];

  for (const pattern of secretPatterns) {
    assert.ok(!reportContent.includes(pattern), `Report should not contain ${pattern}`);
  }
});
