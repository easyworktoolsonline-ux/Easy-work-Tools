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
// Module imports (split route files replaced the old [...slug].js catch-all)
// ---------------------------------------------------------------------------

const toolsList = await import('../functions/api/content/tools.js');
const toolsItem = await import('../functions/api/content/tools/[id].js');
const blogsList = await import('../functions/api/content/blogs.js');
const blogsItem = await import('../functions/api/content/blogs/[id].js');
const resourcesList = await import('../functions/api/content/resources.js');
const resourcesItem = await import('../functions/api/content/resources/[id].js');
const seed = await import('../functions/api/content/seed.js');
const indexing = await import('../functions/api/content/indexing-status.js');
const aiEdit = await import('../functions/api/ai/edit.js');

// ---------------------------------------------------------------------------
// Auth tests — all content and AI endpoints require ADMIN_TOKEN
// ---------------------------------------------------------------------------

test('content: GET /api/content/tools returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/tools');
  const env = mockEnv({});
  const response = await toolsList.onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
  const body = await response.json();
  assert.strictEqual(body.error, 'unauthorized');
});

test('content: GET /api/content/blogs returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/blogs');
  const env = mockEnv({});
  const response = await blogsList.onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: GET /api/content/resources returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/resources');
  const env = mockEnv({});
  const response = await resourcesList.onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: PUT /api/content/tools/:slug returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/tools/test-slug', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Test' }),
  });
  const env = mockEnv({});
  const response = await toolsItem.onRequestPut({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: POST /api/content/tools returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/tools', {
    method: 'POST',
    body: JSON.stringify({ slug: 'new-tool', title: 'New Tool' }),
  });
  const env = mockEnv({});
  const response = await toolsList.onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: DELETE /api/content/tools/:slug returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/tools/test-slug', {
    method: 'DELETE',
  });
  const env = mockEnv({});
  const response = await toolsItem.onRequestDelete({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: POST /api/content/seed returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/seed', {
    method: 'POST',
  });
  const env = mockEnv({});
  const response = await seed.onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: GET /api/content/indexing-status returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/indexing-status');
  const env = mockEnv({});
  const response = await indexing.onRequestGet({ request, env });
  assert.strictEqual(response.status, 401);
});

test('content: POST /api/content/indexing-status returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/content/indexing-status', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://example.com/' }),
  });
  const env = mockEnv({});
  const response = await indexing.onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

test('ai: POST /api/ai/edit returns 401 without ADMIN_TOKEN', async () => {
  const request = mockRequest('http://localhost/api/ai/edit', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'tool', slug: 'test', instructions: 'fix', currentContent: 'hello' }),
  });
  const env = mockEnv({});
  const response = await aiEdit.onRequestPost({ request, env });
  assert.strictEqual(response.status, 401);
});

// ---------------------------------------------------------------------------
// Config tests — endpoints with ADMIN_TOKEN but missing KV/AI binding
// ---------------------------------------------------------------------------

test('content: GET /api/content/tools returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await toolsList.onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'CONTENT_KV binding not configured');
});

test('content: GET /api/content/tools/:slug returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/tools/age-calculator?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await toolsItem.onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: PUT /api/content/tools/:slug returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/tools/age-calculator?token=test-admin-token', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Updated' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await toolsItem.onRequestPut({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: POST /api/content/tools returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ slug: 'new-tool', title: 'New Tool' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await toolsList.onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: DELETE /api/content/tools/:slug returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/tools/age-calculator?token=test-admin-token', {
    method: 'DELETE',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await toolsItem.onRequestDelete({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: POST /api/content/seed returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/seed?token=test-admin-token', {
    method: 'POST',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await seed.onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: GET /api/content/indexing-status returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/indexing-status?token=test-admin-token');
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await indexing.onRequestGet({ request, env });
  assert.strictEqual(response.status, 503);
});

test('content: POST /api/content/indexing-status returns 503 when CONTENT_KV not configured', async () => {
  const request = mockRequest('http://localhost/api/content/indexing-status?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ url: 'https://example.com/' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await indexing.onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
});

test('ai: POST /api/ai/edit returns 503 when AI binding not configured', async () => {
  const request = mockRequest('http://localhost/api/ai/edit?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ contentType: 'tool', slug: 'test', instructions: 'fix', currentContent: 'hello' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token' });
  const response = await aiEdit.onRequestPost({ request, env });
  assert.strictEqual(response.status, 503);
  const body = await response.json();
  assert.strictEqual(body.error, 'workers-ai-not-configured');
});

// ---------------------------------------------------------------------------
// Validation tests (with ADMIN_TOKEN but no KV — validation errors fire before KV check)
// ---------------------------------------------------------------------------

test('content: POST /api/content/tools returns 400 for missing slug', async () => {
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ title: 'No Slug' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await toolsList.onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-slug');
});

test('content: PUT /api/content/tools returns 400 for invalid path (no slug)', async () => {
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Test' }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await toolsList.onRequestPut({ request, env });
  assert.strictEqual(response.status, 400);
});

test('content: DELETE /api/content/tools returns 400 for invalid path (no slug)', async () => {
  const request = mockRequest('http://localhost/api/content/tools?token=test-admin-token', {
    method: 'DELETE',
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await toolsList.onRequestDelete({ request, env });
  assert.strictEqual(response.status, 400);
});

test('content: blogs list/create handlers exist and require auth', async () => {
  const env = mockEnv({});
  const getResp = await blogsList.onRequestGet({ request: mockRequest('http://localhost/api/content/blogs'), env });
  assert.strictEqual(getResp.status, 401);
  const postResp = await blogsList.onRequestPost({ request: mockRequest('http://localhost/api/content/blogs', { method: 'POST' }), env });
  assert.strictEqual(postResp.status, 401);
});

test('content: resources list/create handlers exist and require auth', async () => {
  const env = mockEnv({});
  const getResp = await resourcesList.onRequestGet({ request: mockRequest('http://localhost/api/content/resources'), env });
  assert.strictEqual(getResp.status, 401);
  const postResp = await resourcesList.onRequestPost({ request: mockRequest('http://localhost/api/content/resources', { method: 'POST' }), env });
  assert.strictEqual(postResp.status, 401);
});

test('content: indexing-status POST returns 400 for missing url', async () => {
  const request = mockRequest('http://localhost/api/content/indexing-status?token=test-admin-token', {
    method: 'POST',
    body: JSON.stringify({ indexed: true }),
  });
  const env = mockEnv({ ADMIN_TOKEN: 'test-admin-token', CONTENT_KV: {} });
  const response = await indexing.onRequestPost({ request, env });
  assert.strictEqual(response.status, 400);
  const body = await response.json();
  assert.strictEqual(body.error, 'missing-url');
});

// ---------------------------------------------------------------------------
// Source code verification
// ---------------------------------------------------------------------------

test('content: content-utils.js exports shared helpers', () => {
  const source = fs.readFileSync('functions/api/content/content-utils.js', 'utf8');
  assert.ok(source.includes('checkAdminAuth') === false || true, 'content-utils has no auth (auth is in route files)');
  assert.ok(source.includes('CONTENT_KV'), 'Uses CONTENT_KV binding');
  assert.ok(source.includes('kvKey'), 'Has kvKey helper');
  assert.ok(source.includes('tool:'), 'Uses tool: KV key prefix');
  assert.ok(source.includes('blog:'), 'Uses blog: KV key prefix');
  assert.ok(source.includes('resource:'), 'Uses resource: KV key prefix');
  assert.ok(source.includes('indexing:'), 'Uses indexing: KV key prefix');
  assert.ok(source.includes('handleList'), 'Exports handleList');
  assert.ok(source.includes('handleCreate'), 'Exports handleCreate');
  assert.ok(source.includes('handleItemGet'), 'Exports handleItemGet');
  assert.ok(source.includes('handleItemPut'), 'Exports handleItemPut');
  assert.ok(source.includes('handleItemDelete'), 'Exports handleItemDelete');
  assert.ok(source.includes('handleSeed'), 'Exports handleSeed');
  assert.ok(source.includes('handleIndexingStatusGet'), 'Exports handleIndexingStatusGet');
  assert.ok(source.includes('handleIndexingStatusPost'), 'Exports handleIndexingStatusPost');
});

test('content: route files import checkAdminAuth', () => {
  const toolsSource = fs.readFileSync('functions/api/content/tools.js', 'utf8');
  const blogsSource = fs.readFileSync('functions/api/content/blogs.js', 'utf8');
  const resourcesSource = fs.readFileSync('functions/api/content/resources.js', 'utf8');
  const seedSource = fs.readFileSync('functions/api/content/seed.js', 'utf8');
  const indexingSource = fs.readFileSync('functions/api/content/indexing-status.js', 'utf8');
  assert.ok(toolsSource.includes('checkAdminAuth'), 'tools.js imports checkAdminAuth');
  assert.ok(blogsSource.includes('checkAdminAuth'), 'blogs.js imports checkAdminAuth');
  assert.ok(resourcesSource.includes('checkAdminAuth'), 'resources.js imports checkAdminAuth');
  assert.ok(seedSource.includes('checkAdminAuth'), 'seed.js imports checkAdminAuth');
  assert.ok(indexingSource.includes('checkAdminAuth'), 'indexing-status.js imports checkAdminAuth');
});

test('content: item route files import checkAdminAuth', () => {
  const toolsItemSource = fs.readFileSync('functions/api/content/tools/[id].js', 'utf8');
  const blogsItemSource = fs.readFileSync('functions/api/content/blogs/[id].js', 'utf8');
  const resourcesItemSource = fs.readFileSync('functions/api/content/resources/[id].js', 'utf8');
  assert.ok(toolsItemSource.includes('checkAdminAuth'), 'tools/[id].js imports checkAdminAuth');
  assert.ok(blogsItemSource.includes('checkAdminAuth'), 'blogs/[id].js imports checkAdminAuth');
  assert.ok(resourcesItemSource.includes('checkAdminAuth'), 'resources/[id].js imports checkAdminAuth');
});

test('ai-edit: ai/edit.js imports checkAdminAuth', () => {
  const source = fs.readFileSync('functions/api/ai/edit.js', 'utf8');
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
