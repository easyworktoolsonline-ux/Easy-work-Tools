// Content Management API tests — Phase 2
// Tests auth, config checks, error handling, and response formats
// for /api/content/* and /api/ai/edit endpoints. Uses mocked fetch; no real KV or AI calls.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function mockRequest(url, init = {}) {
  return new Request(url, init);
}

function mockEnv(secrets = {}) {
  return new Proxy(secrets, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return undefined;
    },
  });
}

// ---------------------------------------------------------------------------
// Auth tests — all content and AI endpoints require ADMIN_TOKEN
// ---------------------------------------------------------------------------

test('content: GET /api/content/tools returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools');
  const env = mockEnv({});
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
  const body = await response.json();
  assert.strictEqual(body.error, 'unauthorized');
});

test('content: GET /api/content/blogs returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/blogs');
  const env = mockEnv({});
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: GET /api/content/resources returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/resources');
  const env = mockEnv({});
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: PUT /api/content/tools/:slug returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestPut } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools/test-slug', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Test' }),
  });
  const env = mockEnv({});
  const response = await onRequestPut({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: POST /api/content/tools returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools', {
    method: 'POST',
    body: JSON.stringify({ slug: 'new-tool', title: 'New Tool' }),
  });
  const env = mockEnv({});
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: DELETE /api/content/tools/:slug returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestDelete } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools/test-slug', {
    method: 'DELETE',
  });
  const env = mockEnv({});
  const response = await onRequestDelete({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: POST /api/content/seed returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/seed', {
    method: 'POST',
  });
  const env = mockEnv({});
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: GET /api/content/indexing-status returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/indexing-status');
  const env = mockEnv({});
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: POST /api/content/indexing-status returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/indexing-status', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://example.com/' }),
  });
  const env = mockEnv({});
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

test('ai: POST /api/ai/edit returns 401 without ADMIN_TOKEN', async () => {
  const { onRequestPost } = await import('../functions/api/ai-edit.js');
  const request = mockRequest('http://localhost/api/ai/edit', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'tool', slug: 'test', instructions: 'fix', currentContent: 'hello' }),
  });
  const env = mockEnv({});
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

// ---------------------------------------------------------------------------
// Config tests — endpoints with ADMIN_TOKEN but missing KV/AI binding
// ---------------------------------------------------------------------------

test('content: GET /api/content/tools returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'CONTENT_KV binding not configured');
});

test('content: GET /api/content/tools/:slug returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools/age-calculator?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: PUT /api/content/tools/:slug returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestPut } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools/age-calculator?token=test-admin-token', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Updated' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestPut({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: POST /api/content/tools returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ slug: 'new-tool', title: 'New Tool' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: DELETE /api/content/tools/:slug returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestDelete } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools/age-calculator?token=test-admin-token', {
    method: 'DELETE',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestDelete({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: POST /api/content/seed returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/seed?token=test-admin-token', {
    method: 'POST',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: GET /api/content/indexing-status returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/indexing-status?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: POST /api/content/indexing-status returns 503 when CONTENT_KV not configured', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/indexing-status?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://example.com/' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
});

test('ai: POST /api/ai/edit returns 503 when AI binding not configured', async () => {
  const { onRequestPost } = await import('../functions/api/ai-edit.js');
  const request = mockRequest('http://localhost/api/ai/edit?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'tool', slug: 'test', instructions: 'fix', currentContent: 'hello' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'workers-ai-not-configured');
});

// ---------------------------------------------------------------------------
// Validation tests (with ADMIN_TOKEN but no KV — validation errors fire before KV check)
// ---------------------------------------------------------------------------

test('content: POST /api/content/tools returns 400 for missing slug', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ title: 'No Slug' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-slug');
});

test('content: PUT /api/content/tools/:slug returns 400 for invalid path (no slug)', async () => {
  const { onRequestPut } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Test' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await onRequestPut({ request, env });
  assert.strictEqual(response.status, 400);
});

test('content: DELETE /api/content/tools/:slug returns 400 for invalid path (no slug)', async () => {
  const { onRequestDelete } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'DELETE',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await onRequestDelete({ request, env });
  assert.strictEqual(response.status, 400);
});

test('content: invalid content type returns 400', async () => {
  const { onRequestGet } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/invalid?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await onRequestGet({ request, env });
  assert.strictEqual(response.status, 400);
});

test('ai: POST /api/ai/edit returns 400 for missing instructions', async () => {
  const { onRequestPost } = await import('../functions/api/ai-edit.js');
  const request = mockRequest('http://localhost/api/ai/edit?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'tool', slug: 'test', currentContent: 'hello' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', AI: {} });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-instructions');
});

test('ai: POST /api/ai/edit returns 400 for invalid contentType', async () => {
  const { onRequestPost } = await import('../functions/api/ai-edit.js');
  const request = mockRequest('http://localhost/api/ai/edit?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'invalid', slug: 'test', instructions: 'fix', currentContent: 'hello' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', AI: {} });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
});

test('ai: POST /api/ai/edit returns 400 for missing currentContent', async () => {
  const { onRequestPost } = await import('../functions/api/ai-edit.js');
  const request = mockRequest('http://localhost/api/ai/edit?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'tool', slug: 'test', instructions: 'fix' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', AI: {} });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
});

test('content: indexing-status POST returns 400 for missing url', async () => {
  const { onRequestPost } = await import('../functions/api/content/[...slug].js');
  const request = mockRequest('http://localhost/api/content/indexing-status?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ indexed: true }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-url');
});

// ---------------------------------------------------------------------------
// Source code verification
// ---------------------------------------------------------------------------

test('content: [...slug].js imports checkAdminAuth', () => {
  const source = fs.readFileSync('functions/api/content/[...slug].js', 'utf8');
  assert.ok(source.includes('checkAdminAuth'), 'Imports checkAdminAuth');
  assert.ok(source.includes('CONTENT_KV'), 'Uses CONTENT_KV binding');
  assert.ok(source.includes('kvKey'), 'Has kvKey helper');
  assert.ok(source.includes('tool:'), 'Uses tool: KV key prefix');
  assert.ok(source.includes('blog:'), 'Uses blog: KV key prefix');
  assert.ok(source.includes('resource:'), 'Uses resource: KV key prefix');
  assert.ok(source.includes('indexing:'), 'Uses indexing: KV key prefix');
});

test('ai-edit: ai-edit.js imports checkAdminAuth', () => {
  const source = fs.readFileSync('functions/api/ai-edit.js', 'utf8');
  assert.ok(source.includes('checkAdminAuth'), 'Imports checkAdminAuth');
  assert.ok(source.includes('@cf/meta/llama-3.1-8b-instruct'), 'Uses Llama 3.1 8B model');
  assert.ok(source.includes('buildPrompt'), 'Has buildPrompt helper');
});

test('middleware: protects /api/content and /api/ai paths', () => {
  const source = fs.readFileSync('functions/_middleware.js', 'utf8');
  assert.ok(source.includes("'/api/content'"), 'Protects /api/content prefix');
  assert.ok(source.includes("'/api/ai'"), 'Protects /api/ai prefix');
  assert.ok(source.includes("'/admin'"), 'Protects /admin exact path');
});
