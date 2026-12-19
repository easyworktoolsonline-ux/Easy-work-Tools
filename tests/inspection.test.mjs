// Inspection module tests — HTTP 429 Retry-After and 401 token refresh
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inspectUrl } from '../intelligence/inspection.js';

test('inspection: MAX_RETRIES is 6', () => {
  const source = fs.readFileSync('intelligence/inspection.js', 'utf8');
  assert.ok(source.includes('const MAX_RETRIES = 6;'), 'MAX_RETRIES should be 6');
  assert.ok(!source.includes('const MAX_RETRIES = 3;'), 'MAX_RETRIES should not be 3');
});

test('inspection: 429 handler reads Retry-After header', () => {
  const source = fs.readFileSync('intelligence/inspection.js', 'utf8');
  assert.ok(source.includes('retry-after'), '429 handler should reference retry-after header');
  assert.ok(source.includes('resp.headers.get'), 'Should use resp.headers.get to read headers');
});

test('inspection: 401 handler refreshes OAuth token', () => {
  const source = fs.readFileSync('intelligence/inspection.js', 'utf8');
  assert.ok(source.includes('refreshAccessToken'), '401 handler should call refreshAccessToken');
  assert.ok(source.includes("'https://oauth2.googleapis.com/token'"), 'Should use correct token URI');
});

test('inspection: 401 returns retryable:false when no credentials provided', () => {
  const source = fs.readFileSync('intelligence/inspection.js', 'utf8');
  assert.ok(source.includes('clientId && clientSecret && refreshToken'), 'Should check credentials exist before refresh');
  assert.ok(source.includes('retryable: false'), '401 without credentials should be non-retryable');
});

test('inspection: inspectBatch passes credentials to inspectUrl', () => {
  const source = fs.readFileSync('intelligence/inspection.js', 'utf8');
  assert.ok(source.includes('clientId,'), 'inspectBatch should pass clientId to inspectUrl');
  assert.ok(source.includes('clientSecret,'), 'inspectBatch should pass clientSecret to inspectUrl');
  assert.ok(source.includes('refreshToken,'), 'inspectBatch should pass refreshToken to inspectUrl');
});

// ---------------------------------------------------------------------------
// Behavioral tests (mocked fetch)
// ---------------------------------------------------------------------------

test('inspection: 401 refresh succeeds, retries with new token, returns 200', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method });
    if (String(url).includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'ya29.new-token', expires_in: 3599 }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    }
    const inspectionCount = calls.filter((c) => c.url.includes('urlInspection/index:inspect')).length;
    if (inspectionCount === 1) {
      return new Response(JSON.stringify({ error: 'invalid_token' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: 'PASS' } } }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  };
  try {
    const result = await inspectUrl('ya29.old-token', 'sc-domain:example.com', 'https://example.com/', {
      clientId: 'cid', clientSecret: 'csecret', refreshToken: '1//refresh',
    });
    assert.equal(result.ok, true, 'Should succeed after token refresh');
    const refreshCalls = calls.filter((c) => c.url.includes('oauth2.googleapis.com/token'));
    assert.equal(refreshCalls.length, 1, 'Token refresh should be called once');
    assert.equal(refreshCalls[0].method, 'POST', 'Token refresh should use POST');
    const lastInspectionCall = calls[calls.length - 1];
    assert.ok(lastInspectionCall.url.includes('urlInspection/index:inspect'), 'Final call should be inspection retry');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspection: 401 refresh fails, returns auth_failed retryable:false', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ error: 'invalid_token' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await inspectUrl('ya29.expired-token', 'sc-domain:example.com', 'https://example.com/', {
      clientId: 'cid', clientSecret: 'csecret', refreshToken: '1//bad-refresh',
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'auth_failed');
    assert.equal(result.status, 401);
    assert.equal(result.retryable, false, 'Failed refresh must not be retryable');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspection: 401 with no credentials returns auth_failed immediately', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ error: 'invalid_token' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const result = await inspectUrl('ya29.token', 'sc-domain:example.com', 'https://example.com/', {});
    assert.equal(result.ok, false);
    assert.equal(result.error, 'auth_failed');
    assert.equal(result.retryable, false);
    assert.equal(calls.length, 1, 'No token refresh call should be made without credentials');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspection: 429 Retry-After seconds is honored', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) {
      return new Response('', { status: 429, headers: { 'retry-after': '0' } });
    }
    return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: 'PASS' } } }), { status: 200 });
  };
  try {
    const result = await inspectUrl('token', 'sc-domain:example.com', 'https://example.com/', {
      clientId: 'cid', clientSecret: 'csecret', refreshToken: '1//refresh',
    });
    assert.equal(result.ok, true, 'Should succeed after Retry-After delay');
    assert.equal(calls.length, 2, 'Should retry once after 429');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspection: 429 Retry-After HTTP-date is parsed', async () => {
  const originalFetch = globalThis.fetch;
  const futureDate = new Date(Date.now() + 1000).toUTCString();
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length === 1) {
      return new Response('', { status: 429, headers: { 'retry-after': futureDate } });
    }
    return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: 'PASS' } } }), { status: 200 });
  };
  try {
    const result = await inspectUrl('token', 'sc-domain:example.com', 'https://example.com/', {
      clientId: 'cid', clientSecret: 'csecret', refreshToken: '1//refresh',
    });
    assert.equal(result.ok, true, 'Should succeed after HTTP-date Retry-After');
    assert.equal(calls.length, 2, 'Should retry once after 429');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspection: 429 unparseable Retry-After falls back to exponential backoff', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (calls.length <= 2) {
      return new Response('', { status: 429, headers: { 'retry-after': 'not-a-date-or-number' } });
    }
    return new Response(JSON.stringify({ inspectionResult: { indexStatusResult: { verdict: 'PASS' } } }), { status: 200 });
  };
  try {
    const result = await inspectUrl('token', 'sc-domain:example.com', 'https://example.com/', {
      clientId: 'cid', clientSecret: 'csecret', refreshToken: '1//refresh',
    });
    assert.equal(result.ok, true, 'Should eventually succeed with fallback backoff');
    assert.equal(calls.length, 3, 'Should retry twice with fallback backoff');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspection: 429 MAX_RETRIES bounds retries (6 retries then give up)', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async () => {
    calls.push('call');
    return new Response('', { status: 429, headers: { 'retry-after': '0' } });
  };
  try {
    const result = await inspectUrl('token', 'sc-domain:example.com', 'https://example.com/', {
      clientId: 'cid', clientSecret: 'csecret', refreshToken: '1//refresh',
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'rate_limited');
    assert.equal(result.status, 429);
    assert.equal(result.retryable, true);
    assert.equal(calls.length, 7, 'Should make exactly 7 attempts (1 initial + 6 retries)');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
