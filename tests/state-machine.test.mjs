// URL state machine tests — EasyWorkTools GSC automation
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createUrlRecord,
  applyInspectionResult,
  classifyInspection,
  URL_STATE,
  RECOMMENDED_ACTION,
  isDueForInspection,
  sortByPriority,
  groupByState,
  countByState,
  summarize,
} from '../intelligence/state-machine.js';

const NOW = '2026-12-17T02:00:00Z';

// ---------------------------------------------------------------------------
// createUrlRecord
// ---------------------------------------------------------------------------

test('state-machine: createUrlRecord sets all required fields', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/age-calculator/', {
    sitemapMember: true,
  });

  assert.equal(record.url, 'https://easyworktools.online/tools/age-calculator/');
  assert.equal(record.category, 'tool');
  assert.equal(record.googleVerdict, null);
  assert.equal(record.coverageState, null);
  assert.equal(record.state, URL_STATE.NOT_INSPECTED);
  assert.equal(record.sitemapMember, true);
  assert.equal(record.retryCount, 0);
  assert.equal(record.lastError, null);
  assert.deepEqual(record.automatedActionHistory, []);
  assert.equal(record.recommendedAction, RECOMMENDED_ACTION.NOT_INSPECTED);
  assert.ok(record.nextScheduledInspection);
});

test('state-machine: createUrlRecord categorizes blog URLs', () => {
  const record = createUrlRecord('https://easyworktools.online/blog/ai-detector');
  assert.equal(record.category, 'blog');
});

test('state-machine: createUrlRecord categorizes homepage', () => {
  const record = createUrlRecord('https://easyworktools.online/');
  assert.equal(record.category, 'homepage');
});

test('state-machine: createUrlRecord categorizes static pages', () => {
  const record = createUrlRecord('https://easyworktools.online/about');
  assert.equal(record.category, 'static');
});

test('state-machine: createUrlRecord categorizes other URLs', () => {
  const record = createUrlRecord('https://easyworktools.online/some-other-page');
  assert.equal(record.category, 'other');
});

// ---------------------------------------------------------------------------
// classifyInspection
// ---------------------------------------------------------------------------

test('state-machine: classifyInspection — indexed (PASS, Submitted and indexed)', () => {
  const result = classifyInspection('https://easyworktools.online/tools/hp-to-kw/', {
    indexStatusResult: {
      verdict: 'PASS',
      coverageState: 'Submitted and indexed',
      googleCanonical: 'https://easyworktools.online/tools/hp-to-kw/',
      lastCrawlTime: '2026-12-02T23:49:23Z',
    },
  });

  assert.equal(result.state, URL_STATE.INDEXED);
  assert.ok(result.reason.includes('indexed'));
  assert.equal(result.evidence.verdict, 'PASS');
  assert.equal(result.evidence.coverageState, 'Submitted and indexed');
});

test('state-machine: classifyInspection — unknown to Google', () => {
  const result = classifyInspection('https://easyworktools.online/tools/age-calculator/', {
    indexStatusResult: {
      verdict: 'NEUTRAL',
      coverageState: 'URL is unknown to Google',
    },
  });

  assert.equal(result.state, URL_STATE.UNKNOWN);
  assert.ok(result.reason.includes('not discovered'));
});

test('state-machine: classifyInspection — discovered not indexed', () => {
  const result = classifyInspection('https://easyworktools.online/tools/article-writer/', {
    indexStatusResult: {
      verdict: 'NEUTRAL',
      coverageState: 'Discovered - currently not indexed',
    },
  });

  assert.equal(result.state, URL_STATE.DISCOVERED_NOT_INDEXED);
  assert.ok(result.reason.includes('discovered'));
});

test('state-machine: classifyInspection — crawled not indexed', () => {
  const result = classifyInspection('https://easyworktools.online/tools/some-page/', {
    indexStatusResult: {
      verdict: 'NEUTRAL',
      coverageState: 'Crawled - currently not indexed',
    },
  });

  assert.equal(result.state, URL_STATE.CRAWLED_NOT_INDEXED);
});

test('state-machine: classifyInspection — canonical exclusion', () => {
  const result = classifyInspection('https://easyworktools.online/tools/dup-page/', {
    indexStatusResult: {
      verdict: 'NEUTRAL',
      coverageState: 'Alternative page with proper canonical tag',
      googleCanonical: 'https://easyworktools.online/tools/canonical-page/',
    },
  });

  assert.equal(result.state, URL_STATE.CANONICAL_EXCLUSION);
});

test('state-machine: classifyInspection — crawl problem', () => {
  const result = classifyInspection('https://easyworktools.online/tools/broken-page/', {
    indexStatusResult: {
      verdict: 'FAIL',
      coverageState: 'Crawl error',
    },
  });

  assert.equal(result.state, URL_STATE.CRAWL_PROBLEM);
});

test('state-machine: classifyInspection — blocked by robots/noindex', () => {
  const result = classifyInspection('https://easyworktools.online/tools/blocked-page/', {
    indexStatusResult: {
      verdict: 'NEUTRAL',
      coverageState: 'Blocked by robots.txt',
    },
  });

  assert.equal(result.state, URL_STATE.BLOCKED);
});

// ---------------------------------------------------------------------------
// applyInspectionResult
// ---------------------------------------------------------------------------

test('state-machine: applyInspectionResult mutates record and detects transition', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/test-page/');
  const previousState = applyInspectionResult(
    record,
    {
      indexStatusResult: {
        verdict: 'PASS',
        coverageState: 'Submitted and indexed',
        googleCanonical: 'https://easyworktools.online/tools/test-page/',
        lastCrawlTime: '2026-12-02T23:49:23Z',
      },
    },
    {
      state: URL_STATE.INDEXED,
      reason: 'Google reports URL as submitted and indexed',
      evidence: {
        verdict: 'PASS',
        coverageState: 'Submitted and indexed',
        googleCanonical: 'https://easyworktools.online/tools/test-page/',
        lastCrawlTime: '2026-12-02T23:49:23Z',
      },
    }
  );

  assert.equal(previousState, URL_STATE.NOT_INSPECTED);
  assert.equal(record.state, URL_STATE.INDEXED);
  assert.equal(record.googleVerdict, 'PASS');
  assert.equal(record.coverageState, 'Submitted and indexed');
  assert.equal(record.googleCanonical, 'https://easyworktools.online/tools/test-page/');
  assert.equal(record.lastCrawlTime, '2026-12-02T23:49:23Z');
  assert.ok(record.lastInspectionTime);
  assert.ok(record.lastSuccessfulInspection);
  assert.equal(record.retryCount, 0);
  assert.equal(record.lastError, null);
  assert.ok(record.nextScheduledInspection);
  assert.equal(record.automatedActionHistory.length, 1);
  assert.equal(record.automatedActionHistory[0].from, URL_STATE.NOT_INSPECTED);
  assert.equal(record.automatedActionHistory[0].to, URL_STATE.INDEXED);
});

test('state-machine: applyInspectionResult sets firstDetectedNonIndexed', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/test-page/');
  applyInspectionResult(
    record,
    { indexStatusResult: { verdict: 'NEUTRAL', coverageState: 'URL is unknown to Google' } },
    {
      state: URL_STATE.UNKNOWN,
      reason: 'Google has not discovered this URL',
      evidence: { verdict: 'NEUTRAL', coverageState: 'URL is unknown to Google' },
    }
  );

  assert.equal(record.firstDetectedNonIndexed, record.lastInspectionTime);
  assert.equal(record.state, URL_STATE.UNKNOWN);
});

test('state-machine: applyInspectionResult does not set firstDetectedNonIndexed for indexed', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/test-page/');
  applyInspectionResult(
    record,
    {
      indexStatusResult: {
        verdict: 'PASS',
        coverageState: 'Submitted and indexed',
        googleCanonical: 'https://easyworktools.online/tools/test-page/',
      },
    },
    {
      state: URL_STATE.INDEXED,
      reason: 'indexed',
      evidence: { verdict: 'PASS', coverageState: 'Submitted and indexed' },
    }
  );

  assert.equal(record.firstDetectedNonIndexed, null);
});

// ---------------------------------------------------------------------------
// isDueForInspection
// ---------------------------------------------------------------------------

test('state-machine: isDueForInspection — no nextScheduledInspection is due', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/test/');
  assert.equal(isDueForInspection(record), true);
});

test('state-machine: isDueForInspection — future date is not due', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/test/');
  record.nextScheduledInspection = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal(isDueForInspection(record), false);
});

test('state-machine: isDueForInspection — past date is due', () => {
  const record = createUrlRecord('https://easyworktools.online/tools/test/');
  record.nextScheduledInspection = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  assert.equal(isDueForInspection(record), true);
});

// ---------------------------------------------------------------------------
// sortByPriority
// ---------------------------------------------------------------------------

test('state-machine: sortByPriority — unknown to Google ranks highest', () => {
  const records = [
    createUrlRecord('https://easyworktools.online/tools/a/'),
    createUrlRecord('https://easyworktools.online/tools/b/'),
  ];
  records[0].state = URL_STATE.INDEXED;
  records[0].category = 'tool';
  records[1].state = URL_STATE.UNKNOWN;
  records[1].category = 'tool';

  const sorted = sortByPriority(records);
  assert.equal(sorted[0].url, records[1].url);
  assert.equal(sorted[1].url, records[0].url);
});

test('state-machine: sortByPriority — boosts tools over blogs', () => {
  const records = [
    createUrlRecord('https://easyworktools.online/blog/post/'),
    createUrlRecord('https://easyworktools.online/tools/age-calculator/'),
  ];
  records[0].state = URL_STATE.DISCOVERED_NOT_INDEXED;
  records[1].state = URL_STATE.DISCOVERED_NOT_INDEXED;

  const sorted = sortByPriority(records);
  assert.equal(sorted[0].url, 'https://easyworktools.online/tools/age-calculator/');
});

// ---------------------------------------------------------------------------
// groupByState / countByState
// ---------------------------------------------------------------------------

test('state-machine: groupByState groups records by state', () => {
  const records = [
    createUrlRecord('https://easyworktools.online/tools/a/'),
    createUrlRecord('https://easyworktools.online/tools/b/'),
  ];
  records[0].state = URL_STATE.INDEXED;
  records[1].state = URL_STATE.UNKNOWN;

  const groups = groupByState(records);
  assert.equal(groups[URL_STATE.INDEXED].length, 1);
  assert.equal(groups[URL_STATE.UNKNOWN].length, 1);
});

test('state-machine: countByState counts records by state', () => {
  const records = [
    createUrlRecord('https://easyworktools.online/tools/a/'),
    createUrlRecord('https://easyworktools.online/tools/b/'),
    createUrlRecord('https://easyworktools.online/tools/c/'),
  ];
  records[0].state = URL_STATE.INDEXED;
  records[1].state = URL_STATE.INDEXED;
  records[2].state = URL_STATE.UNKNOWN;

  const counts = countByState(records);
  assert.equal(counts[URL_STATE.INDEXED], 2);
  assert.equal(counts[URL_STATE.UNKNOWN], 1);
});

// ---------------------------------------------------------------------------
// summarize
// ---------------------------------------------------------------------------

test('state-machine: summarize computes correct statistics', () => {
  const records = [
    createUrlRecord('https://easyworktools.online/tools/a/'),
    createUrlRecord('https://easyworktools.online/tools/b/'),
    createUrlRecord('https://easyworktools.online/tools/c/'),
  ];
  records[0].state = URL_STATE.INDEXED;
  records[1].state = URL_STATE.INDEXED;
  records[2].state = URL_STATE.UNKNOWN;
  records[2].firstDetectedNonIndexed = NOW;

  const summary = summarize(records);
  assert.equal(summary.total, 3);
  assert.equal(summary.indexed, 2);
  assert.equal(summary.notIndexed, 1);
  assert.equal(summary.indexedPercentage, 67);
  assert.equal(summary.byState[URL_STATE.INDEXED], 2);
  assert.equal(summary.byState[URL_STATE.UNKNOWN], 1);
});

test('state-machine: summarize — empty array returns zeros', () => {
  const summary = summarize([]);
  assert.equal(summary.total, 0);
  assert.equal(summary.indexed, 0);
  assert.equal(summary.notIndexed, 0);
  assert.equal(summary.indexedPercentage, 0);
});

// ---------------------------------------------------------------------------
// RECOMMENDED_ACTION
// ---------------------------------------------------------------------------

test('state-machine: RECOMMENDED_ACTION has entry for every state', () => {
  for (const state of Object.values(URL_STATE)) {
    assert.ok(RECOMMENDED_ACTION[state], `Missing recommended action for state: ${state}`);
  }
});
