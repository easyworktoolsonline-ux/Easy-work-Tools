// URL Inspection State Machine for EasyWorkTools.
//
// Tracks per-URL Google indexing state through the Search Console URL
// Inspection API. Implements a durable state machine with categories:
//   A. Indexed (verdict PASS, coverage includes 'indexed')
//   B. Unknown to Google (coverage 'URL is unknown to Google')
//   C. Discovered — currently not indexed
//   D. Crawled — currently not indexed
//   E. Canonical/redirect exclusions
//   F. Crawl or indexing problems
//   G. Blocked by robots/noindex
//   H. Server/fetch failures
//   I. API errors or unavailable data
//
// Each URL record carries all fields required by the growth system spec.

// URL state categories (final classification).
export const URL_STATE = {
  INDEXED: 'indexed',
  UNKNOWN: 'unknown_to_google',
  DISCOVERED_NOT_INDEXED: 'discovered_not_indexed',
  CRAWLED_NOT_INDEXED: 'crawled_not_indexed',
  CANONICAL_EXCLUSION: 'canonical_exclusion',
  CRAWL_PROBLEM: 'crawl_problem',
  BLOCKED: 'blocked',
  SERVER_FAILURE: 'server_failure',
  API_ERROR: 'api_error',
  NOT_INSPECTED: 'not_inspected',
};

// Recommended automated actions per state.
export const RECOMMENDED_ACTION = {
  [URL_STATE.INDEXED]: 'monitor_weekly',
  [URL_STATE.UNKNOWN]: 'verify_sitemap_membership_and_internal_links',
  [URL_STATE.DISCOVERED_NOT_INDEXED]: 'reinspect_after_sitemap_refresh',
  [URL_STATE.CRAWLED_NOT_INDEXED]: 'investigate_content_quality_and_duplication',
  [URL_STATE.CANONICAL_EXCLUSION]: 'verify_canonical_consistency',
  [URL_STATE.CRAWL_PROBLEM]: 'fix_technical_issue_then_reinspect',
  [URL_STATE.BLOCKED]: 'remove_robots_or_noindex_blocker',
  [URL_STATE.SERVER_FAILURE]: 'fix_server_issue_then_reinspect',
  [URL_STATE.API_ERROR]: 'retry_with_backoff',
  [URL_STATE.NOT_INSPECTED]: 'inspect_via_api',
};

// Next inspection interval (ms) per state.
export const INSPECTION_INTERVAL_MS = {
  [URL_STATE.INDEXED]: 7 * 24 * 60 * 60 * 1000, // weekly
  [URL_STATE.UNKNOWN]: 3 * 24 * 60 * 60 * 1000, // every 3 days
  [URL_STATE.DISCOVERED_NOT_INDEXED]: 3 * 24 * 60 * 60 * 1000, // every 3 days
  [URL_STATE.CRAWLED_NOT_INDEXED]: 7 * 24 * 60 * 60 * 1000, // weekly
  [URL_STATE.CANONICAL_EXCLUSION]: 7 * 24 * 60 * 60 * 1000, // weekly
  [URL_STATE.CRAWL_PROBLEM]: 3 * 24 * 60 * 60 * 1000, // every 3 days
  [URL_STATE.BLOCKED]: 7 * 24 * 60 * 60 * 1000, // weekly
  [URL_STATE.SERVER_FAILURE]: 3 * 24 * 60 * 60 * 1000, // every 3 days
  [URL_STATE.API_ERROR]: 1 * 24 * 60 * 60 * 1000, // daily
  [URL_STATE.NOT_INSPECTED]: 0, // inspect immediately
};

// Content category derived from URL path.
export function categorizeUrl(url) {
  const u = new URL(url);
  const path = u.pathname.toLowerCase();
  if (path.startsWith('/blog/')) return 'blog';
  if (path.startsWith('/tools/')) return 'tool';
  if (path === '/' || path === '') return 'homepage';
  if (path.startsWith('/categories/')) return 'category';
  if (path.startsWith('/resources/')) return 'resource';
  if (['/about', '/privacy', '/cookies', '/disclaimer', '/terms', '/contact', '/security'].includes(path)) {
    return 'static';
  }
  return 'other';
}

// Classify a URL Inspection API response into a state category.
export function classifyInspection(url, inspectionResult) {
  const indexStatus = inspectionResult.indexStatusResult || {};
  const verdict = (indexStatus.verdict || '').toUpperCase();
  const coverageState = (indexStatus.coverageState || '').toLowerCase();
  const pageState = (indexStatus.pageState || '').toLowerCase();
  const googleCanonical = indexStatus.googleCanonical || '';
  const userCanonical = indexStatus.userCanonical || indexStatus.claimedCanonical || '';
  const lastCrawlTime = indexStatus.lastCrawlTime || indexStatus.indexingTime || null;

  // Indexed: verdict PASS and coverage mentions indexed/submitted
  if (verdict === 'PASS' && (coverageState.includes('indexed') || coverageState.includes('submitted'))) {
    return {
      state: URL_STATE.INDEXED,
      reason: 'Google reports URL as submitted and indexed',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
    };
  }

  // Unknown to Google
  if (coverageState.includes('unknown to google')) {
    return {
      state: URL_STATE.UNKNOWN,
      reason: 'Google has not discovered this URL',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
    };
  }

  // Discovered but not indexed
  if (coverageState.includes('discovered')) {
    return {
      state: URL_STATE.DISCOVERED_NOT_INDEXED,
      reason: 'Google discovered but has not indexed the URL',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
    };
  }

  // Crawled but not indexed
  if (coverageState.includes('crawled') && coverageState.includes('not indexed')) {
    return {
      state: URL_STATE.CRAWLED_NOT_INDEXED,
      reason: 'Google crawled but has not indexed the URL',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
    };
  }

  // Canonical/redirect exclusions
  if (coverageState.includes('canonical') || coverageState.includes('redirect')) {
    return {
      state: URL_STATE.CANONICAL_EXCLUSION,
      reason: 'URL excluded due to canonical or redirect handling',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, userCanonical, lastCrawlTime },
    };
  }

  // Crawl problems
  if (verdict === 'FAIL' || coverageState.includes('error') || coverageState.includes('issue')) {
    return {
      state: URL_STATE.CRAWL_PROBLEM,
      reason: 'Google reports a crawl or indexing problem',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
    };
  }

  // Blocked
  if (coverageState.includes('blocked') || coverageState.includes('noindex') || coverageState.includes('robots')) {
    return {
      state: URL_STATE.BLOCKED,
      reason: 'URL blocked by robots.txt or noindex directive',
      evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
    };
  }

  // Default: unknown state but inspected
  return {
    state: URL_STATE.API_ERROR,
    reason: 'Inspection returned unclassified state',
    evidence: { verdict, coverageState: indexStatus.coverageState || '', googleCanonical, lastCrawlTime },
  };
}

// Create a new URL record with all required fields.
export function createUrlRecord(url, options = {}) {
  const category = categorizeUrl(url);
  const now = new Date().toISOString();
  return {
    url,
    category,
    googleVerdict: null,
    coverageState: null,
    indexingState: null,
    lastCrawlTime: null,
    googleCanonical: null,
    userCanonical: null,
    sitemapMember: Boolean(options.sitemapMember),
    lastInspectionTime: null,
    lastSuccessfulInspection: null,
    firstDetectedNonIndexed: null,
    lastIndexingStatusTransition: null,
    nonIndexingReason: null,
    recommendedAction: RECOMMENDED_ACTION.NOT_INSPECTED,
    automatedActionHistory: [],
    nextScheduledInspection: now,
    retryCount: 0,
    lastError: null,
    state: URL_STATE.NOT_INSPECTED,
    inspectedAt: null,
  };
}

// Apply an inspection result to a URL record, mutating it in place.
// Returns the previous state for transition detection.
export function applyInspectionResult(record, inspectionResult, classification) {
  const previousState = record.state;
  const now = new Date().toISOString();
  const { indexStatusResult } = inspectionResult;

  record.googleVerdict = indexStatusResult.verdict || null;
  record.coverageState = indexStatusResult.coverageState || null;
  record.indexingState = indexStatusResult.indexingState || null;
  record.lastCrawlTime = indexStatusResult.lastCrawlTime || indexStatusResult.indexingTime || null;
  record.googleCanonical = indexStatusResult.googleCanonical || null;
  record.userCanonical = indexStatusResult.userCanonical || indexStatusResult.claimedCanonical || null;
  record.lastInspectionTime = now;
  record.lastSuccessfulInspection = now;
  record.lastError = null;
  record.retryCount = 0;
  record.state = classification.state;
  record.nonIndexingReason = classification.reason;
  record.recommendedAction = classification.evidence
    ? RECOMMENDED_ACTION[classification.state] || RECOMMENDED_ACTION.NOT_INSPECTED
    : RECOMMENDED_ACTION.NOT_INSPECTED;
  record.inspectedAt = now;
  record.nextScheduledInspection = new Date(
    Date.now() + (INSPECTION_INTERVAL_MS[classification.state] || 7 * 24 * 60 * 60 * 1000)
  ).toISOString();

  // Detect non-indexed first detection
  if (
    classification.state !== URL_STATE.INDEXED &&
    record.firstDetectedNonIndexed === null
  ) {
    record.firstDetectedNonIndexed = now;
  }

  // Detect status transition
  if (previousState !== classification.state) {
    record.lastIndexingStatusTransition = now;
    record.automatedActionHistory.push({
      at: now,
      from: previousState,
      to: classification.state,
      reason: classification.reason,
      action: 'inspection',
    });
  }

  return previousState;
}

// Record an automated action taken on a URL.
export function recordAutomatedAction(record, action, details = {}) {
  const now = new Date().toISOString();
  record.automatedActionHistory.push({
    at: now,
    action,
    ...details,
  });
}

// Determine if a URL is due for re-inspection.
export function isDueForInspection(record) {
  if (!record.nextScheduledInspection) return true;
  return Date.now() >= new Date(record.nextScheduledInspection).getTime();
}

// Priority score for the remediation queue (higher = more urgent).
export function priorityScore(record) {
  let score = 0;
  switch (record.state) {
    case URL_STATE.UNKNOWN:
      score += 100;
      break;
    case URL_STATE.DISCOVERED_NOT_INDEXED:
      score += 80;
      break;
    case URL_STATE.CRAWLED_NOT_INDEXED:
      score += 60;
      break;
    case URL_STATE.CANONICAL_EXCLUSION:
      score += 40;
      break;
    case URL_STATE.CRAWL_PROBLEM:
      score += 50;
      break;
    case URL_STATE.BLOCKED:
      score += 70;
      break;
    case URL_STATE.SERVER_FAILURE:
      score += 90;
      break;
    case URL_STATE.API_ERROR:
      score += 30;
      break;
    case URL_STATE.INDEXED:
      score += 10;
      break;
    default:
      score += 0;
  }

  // Boost for high-value categories
  if (record.category === 'tool') score += 20;
  if (record.category === 'blog') score += 15;
  if (record.category === 'homepage') score += 25;

  // Boost for long non-indexed duration
  if (record.firstDetectedNonIndexed) {
    const days = (Date.now() - new Date(record.firstDetectedNonIndexed).getTime()) / (1000 * 60 * 60 * 24);
    score += Math.min(days, 30); // cap at 30 days boost
  }

  // Boost if due for inspection
  if (isDueForInspection(record)) score += 50;

  return score;
}

// Sort URLs by priority (highest first).
export function sortByPriority(records) {
  return [...records].sort((a, b) => priorityScore(b) - priorityScore(a));
}

// Group URLs by state category.
export function groupByState(records) {
  const groups = {};
  for (const record of records) {
    if (!groups[record.state]) groups[record.state] = [];
    groups[record.state].push(record);
  }
  return groups;
}

// Count records by state.
export function countByState(records) {
  const counts = {};
  for (const record of records) {
    counts[record.state] = (counts[record.state] || 0) + 1;
  }
  return counts;
}

// Summary statistics.
export function summarize(records) {
  const total = records.length;
  const byState = countByState(records);
  const indexed = byState[URL_STATE.INDEXED] || 0;
  const notIndexed = total - indexed;
  const inspected = total - (byState[URL_STATE.NOT_INSPECTED] || 0) - (byState[URL_STATE.API_ERROR] || 0);
  const errors = byState[URL_STATE.API_ERROR] || 0;
  const notInspected = byState[URL_STATE.NOT_INSPECTED] || 0;

  return {
    total,
    indexed,
    notIndexed,
    inspected,
    errors,
    notInspected,
    indexedPercentage: total > 0 ? Math.round((indexed / total) * 100) : 0,
    byState,
    lastInspectedAt: records.reduce(
      (latest, r) => (r.lastInspectionTime && (!latest || r.lastInspectionTime > latest) ? r.lastInspectionTime : latest),
      null
    ),
  };
}
