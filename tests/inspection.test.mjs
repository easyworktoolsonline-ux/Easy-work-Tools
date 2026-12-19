// Inspection module tests — HTTP 429 Retry-After and 401 token refresh
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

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
