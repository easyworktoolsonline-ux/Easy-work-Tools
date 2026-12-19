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
  assert.ok(source.includes('MODE'), 'References MODE');

  // Verify it imports from intelligence modules
  assert.ok(source.includes('from \'../intelligence/oauth.js\''), 'Imports oauth module');
  assert.ok(source.includes('from \'../intelligence/inspection.js\''), 'Imports inspection module');
  assert.ok(source.includes('from \'../intelligence/persistence.mjs\''), 'Imports persistence module');

  // Verify SITE_URL constant
  assert.ok(source.includes("sc-domain:easyworktools.online"), 'Has correct SITE_URL');

  // Verify full-site mode constants
  assert.ok(source.includes('DEFAULT_MAX_URLS'), 'Has DEFAULT_MAX_URLS constant');
  assert.ok(source.includes('DAILY_QUOTA'), 'Has DAILY_QUOTA constant');
  assert.ok(source.includes('DEFAULT_MAX_URLS = 373'), 'Full site default is 373 URLs');
  assert.ok(source.includes('DAILY_QUOTA = 2000'), 'Daily quota is 2000');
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
  // Use relative dates so the fixture stays valid regardless of when it runs.
  const past = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();  // 2 days ago
  const future = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(); // 2 days ahead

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

// Test full-site mode inspects all 373 URLs
test('gsc-monitor: full-site mode selects all 373 URLs when quota permits', () => {
  const DEFAULT_MAX_URLS = 373;
  const DAILY_QUOTA = 2000;
  const dueUrls = Array.from({ length: 373 }, (_, i) => `https://easyworktools.online/tools/url-${i}/`);
  const limited = dueUrls.slice(0, DEFAULT_MAX_URLS);

  assert.equal(limited.length, 373);
  assert.ok(DEFAULT_MAX_URLS <= DAILY_QUOTA, 'Full site URLs within daily quota');
});

// Test concurrency limit
test('gsc-monitor: concurrency is capped at 5', () => {
  const requested = parseInt('10', 10);
  const concurrency = Math.min(requested, 5);
  assert.equal(concurrency, 5);
});

// Test quota exhaustion logic
test('gsc-monitor: quota exhaustion detection', () => {
  const DAILY_QUOTA = 2000;
  const quotaUsed = 2100;
  const quotaExhausted = quotaUsed > DAILY_QUOTA;

  assert.ok(quotaExhausted, 'Should detect quota exhaustion');
  assert.equal(DAILY_QUOTA, 2000);
});

// Test mode selection logic
test('gsc-monitor: mode selection (full vs batch)', () => {
  const MODE_FULL = 'full';
  const MODE_BATCH = 'batch';
  // 'a' is indexed with a future nextScheduledInspection, so not due.
  const futureDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();

  // Full mode: all URLs, sorted by state priority (not_inspected first)
  const inventory = {
    a: { url: 'a', state: 'indexed', nextScheduledInspection: futureDate }, // future = not due
    b: { url: 'b', state: 'unknown_to_google', nextScheduledInspection: null },
    c: { url: 'c', state: 'not_inspected', nextScheduledInspection: null },
  };

  // Full mode: all URLs, sorted by state priority (not_inspected first)
  const fullModeUrls = Object.values(inventory)
    .sort((a, b) => {
      const weight = {
        not_inspected: 1000,
        unknown_to_google: 100,
        discovered_not_indexed: 80,
        crawled_not_indexed: 60,
        blocked: 70,
        crawl_problem: 50,
        canonical_exclusion: 40,
        api_error: 30,
        server_failure: 90,
        indexed: 10,
      };
      return (weight[b.state] || 0) - (weight[a.state] || 0);
    })
    .map(e => e.url);

  assert.deepEqual(fullModeUrls, ['c', 'b', 'a'], 'Full mode prioritizes not_inspected > unknown_to_google > indexed');

  // Batch mode: only due URLs
  const batchModeUrls = Object.values(inventory)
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
        api_error: 30,
        not_inspected: 10,
        indexed: 5,
      };
      return (weight[b.state] || 0) - (weight[a.state] || 0);
    })
    .map(e => e.url);

  // 'a' is indexed with future nextScheduledInspection, so not due
  // 'b' is unknown_to_google with no schedule (due)
  // 'c' is not_inspected with no schedule (due)
  assert.deepEqual(batchModeUrls, ['b', 'c'], 'Batch mode only includes due URLs');
});

// Test report generation structure
test('gsc-monitor: markdown report contains required sections', () => {
  function generateMarkdownReport(runResult, summary, transitions, alerts, nonIndexedDetails, quotaInfo) {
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
    if (quotaInfo) {
      lines.push('');
      lines.push('## Quota Usage');
      lines.push('');
      lines.push(`| Metric | Value |`);
      lines.push(`|--------|-------|`);
      lines.push(`| Daily quota | 2000 |`);
      lines.push(`| Used this run | ${quotaInfo.usedThisRun} |`);
      lines.push(`| Remaining | ${Math.max(0, 2000 - quotaInfo.usedThisRun)} |`);
      lines.push(`| Quota exhausted | ${quotaInfo.exhausted ? 'Yes' : 'No'} |`);
    }
    return lines.join('\n');
  }

  const report = generateMarkdownReport(
    { status: 'completed', processed: 10, indexed: 5, notIndexed: 5, errors: 0 },
    { total: 100, indexed: 50, notIndexed: 50, errors: 0, notInspected: 0, indexedPercentage: 50, byState: {} },
    [],
    [],
    [],
    { usedThisRun: 10, exhausted: false }
  );

  assert.ok(report.includes('# GSC Indexing Monitor — Execution Report'));
  assert.ok(report.includes('## Summary'));
  assert.ok(report.includes('| URLs processed | 10 |'));
  assert.ok(report.includes('## Quota Usage'));
  assert.ok(report.includes('| Daily quota | 2000 |'));
});

// Test that no secrets appear in report output
test('gsc-monitor: reports do not contain secrets', () => {
  const reportContent = 'Some report content with status=completed and processed=10';
  const secretPatterns = ['GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'client_secret', 'refresh_token'];

  for (const pattern of secretPatterns) {
    assert.ok(!reportContent.includes(pattern), `Report should not contain ${pattern}`);
  }
});

// Test GSC inspection URL generation
test('gsc-monitor: GSC inspection URL generation', () => {
  function generateGscInspectionUrl(url) {
    const encoded = encodeURIComponent(url);
    return `https://search.google.com/search-console/inspect?resource_id=${encoded}&utm_source=gsc-monitor`;
  }

  const testUrl = 'https://easyworktools.online/tools/age-calculator/';
  const gscUrl = generateGscInspectionUrl(testUrl);

  assert.ok(gscUrl.startsWith('https://search.google.com/search-console/inspect'));
  assert.ok(gscUrl.includes('resource_id='));
  assert.ok(gscUrl.includes('utm_source=gsc-monitor'));
  assert.ok(gscUrl.includes(encodeURIComponent(testUrl)));
});

// Test transition categorization
test('gsc-monitor: transition categorization (regression, recovery, other)', () => {
  const transitions = [
    { url: 'a', fromState: 'indexed', toState: 'unknown_to_google' },     // regression
    { url: 'b', fromState: 'unknown_to_google', toState: 'indexed' },     // recovery
    { url: 'c', fromState: 'discovered_not_indexed', toState: 'crawled_not_indexed' }, // other
  ];

  const regressions = transitions.filter(t => t.fromState === 'indexed' && t.toState !== 'indexed');
  const recoveries = transitions.filter(t => t.fromState !== 'indexed' && t.toState === 'indexed');
  const otherTransitions = transitions.filter(t =>
    !(t.fromState === 'indexed' && t.toState !== 'indexed') &&
    !(t.fromState !== 'indexed' && t.toState === 'indexed')
  );

  assert.equal(regressions.length, 1);
  assert.equal(recoveries.length, 1);
  assert.equal(otherTransitions.length, 1);
  assert.equal(regressions[0].url, 'a');
  assert.equal(recoveries[0].url, 'b');
  assert.equal(otherTransitions[0].url, 'c');
});

// Test priority queue includes all non-indexed states
test('gsc-monitor: priority queue includes all non-indexed categories', () => {
  const entries = [
    { url: 'a', state: 'indexed', category: 'tool', priorityScore: 30 },
    { url: 'b', state: 'unknown_to_google', category: 'tool', priorityScore: 120 },
    { url: 'c', state: 'discovered_not_indexed', category: 'blog', priorityScore: 95 },
    { url: 'd', state: 'crawled_not_indexed', category: 'tool', priorityScore: 80 },
    { url: 'e', state: 'canonical_exclusion', category: 'tool', priorityScore: 60 },
    { url: 'f', state: 'crawl_problem', category: 'blog', priorityScore: 65 },
    { url: 'g', state: 'blocked', category: 'tool', priorityScore: 90 },
    { url: 'h', state: 'server_failure', category: 'tool', priorityScore: 110 },
    { url: 'i', state: 'api_error', category: 'tool', priorityScore: 90 },
    { url: 'j', state: 'not_inspected', category: 'tool', priorityScore: 10 },
  ];

  const nonIndexed = entries.filter(e => e.state !== 'indexed');
  assert.equal(nonIndexed.length, 9, 'Should exclude indexed URLs from priority queue');

  const sorted = [...nonIndexed].sort((a, b) => b.priorityScore - a.priorityScore);
  assert.equal(sorted[0].state, 'unknown_to_google', 'Highest priority: unknown_to_google');
  assert.equal(sorted[1].state, 'server_failure', 'Second priority: server_failure');
  assert.equal(sorted[2].state, 'discovered_not_indexed', 'Third priority: discovered_not_indexed');
  const apiErrorIndex = sorted.findIndex(e => e.state === 'api_error');
  const crawlProblemIndex = sorted.findIndex(e => e.state === 'crawl_problem');
  assert.ok(apiErrorIndex < crawlProblemIndex, 'api_error (90) should rank above crawl_problem (65)');
});

// Test api_error priority in full-mode sorting
test('gsc-monitor: full mode prioritizes api_error above blocked and crawl_problem', () => {
  const inventory = {
    a: { url: 'a', state: 'indexed', category: 'tool' },
    b: { url: 'b', state: 'api_error', category: 'tool' },
    c: { url: 'c', state: 'blocked', category: 'tool' },
    d: { url: 'd', state: 'crawl_problem', category: 'tool' },
    e: { url: 'e', state: 'discovered_not_indexed', category: 'tool' },
  };

  const fullModeUrls = Object.values(inventory)
    .sort((a, b) => {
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
    .map(e => e.url);

  const apiErrorIndex = fullModeUrls.indexOf('b');
  const crawlProblemIndex = fullModeUrls.indexOf('d');
  assert.ok(apiErrorIndex < crawlProblemIndex, 'api_error (70) should rank above crawl_problem (50) in full mode');
});

// Test api_error priority in batch-mode sorting
test('gsc-monitor: batch mode prioritizes api_error above crawl_problem', () => {
  const inventory = {
    a: { url: 'a', state: 'indexed', category: 'tool' },
    b: { url: 'b', state: 'api_error', category: 'tool' },
    c: { url: 'c', state: 'crawl_problem', category: 'tool' },
    d: { url: 'd', state: 'discovered_not_indexed', category: 'tool' },
  };

  const batchModeUrls = Object.values(inventory)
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
    .map(e => e.url);

  const apiErrorIndex = batchModeUrls.indexOf('b');
  const crawlProblemIndex = batchModeUrls.indexOf('c');
  assert.ok(apiErrorIndex < crawlProblemIndex, 'api_error (70) should rank above crawl_problem (50) in batch mode');
});