import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequest } from '../functions/_middleware.js';

const CANONICAL = 'https://easyworktools.online';
const PREVIEW_BRANCH = 'feature/growth-phase-adsense-recovery';
const PREVIEW_HASH_HOST = 'cafcddf8.easy-work-tools.pages.dev';
const PREVIEW_ALIAS_HOST = 'feature-growth-phase-adsense.easy-work-tools.pages.dev';
const PRODUCTION_HASH_HOST = 'a41e8cec.easy-work-tools.pages.dev';

function contextFor(url, env = {}) {
  const request = new Request(url);
  const state = { request, nextCalls: 0 };
  return {
    context: {
      request,
      env,
      next: async () => {
        state.nextCalls += 1;
        return new Response('served', { status: 200 });
      }
    },
    state
  };
}

async function assertRedirect(url, location, env = {}) {
  const { context, state } = contextFor(url, env);
  const response = await onRequest(context);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), location);
  assert.equal(state.nextCalls, 0);
}

test('middleware: canonical production hostname serves normally', async () => {
  const { context, state } = contextFor(`${CANONICAL}/blog/explain-it`);
  const response = await onRequest(context);
  assert.equal(response.status, 200);
  assert.equal(state.nextCalls, 1);
});

test('middleware: www redirects to the apex', async () => {
  await assertRedirect(
    'https://www.easyworktools.online/tools/age-calculator/?x=1',
    `${CANONICAL}/tools/age-calculator/?x=1`
  );
});

test('middleware: root Pages hostname redirects even for a non-main branch', async () => {
  await assertRedirect(
    'https://easy-work-tools.pages.dev/?x=1',
    `${CANONICAL}/?x=1`,
    { CF_PAGES_BRANCH: PREVIEW_BRANCH }
  );
});

test('middleware: production hash deployment hostname redirects to production', async () => {
  await assertRedirect(
    `https://${PRODUCTION_HASH_HOST}/blog/explain-it?x=1`,
    `${CANONICAL}/blog/explain-it?x=1`,
    { CF_PAGES_BRANCH: 'main' }
  );
});

test('middleware: non-main branch preview hostnames serve the preview', async () => {
  for (const hostname of [PREVIEW_HASH_HOST, PREVIEW_ALIAS_HOST]) {
    const { context, state } = contextFor(
      `https://${hostname}/blog/explain-it?x=1`,
      { CF_PAGES_BRANCH: PREVIEW_BRANCH }
    );
    const response = await onRequest(context);
    assert.equal(response.status, 200, hostname);
    assert.equal(state.nextCalls, 1, hostname);
  }
});

test('middleware: main branch deployment hostname redirects to production', async () => {
  await assertRedirect(
    `https://${PREVIEW_ALIAS_HOST}/blog/explain-it?x=1`,
    `${CANONICAL}/blog/explain-it?x=1`,
    { CF_PAGES_BRANCH: 'main' }
  );
});

test('middleware: unrelated hostnames do not receive the preview bypass', async () => {
  await assertRedirect(
    'https://random.example.com/blog/explain-it',
    `${CANONICAL}/blog/explain-it`,
    { CF_PAGES_BRANCH: PREVIEW_BRANCH }
  );
  await assertRedirect(
    'https://preview.pages.dev/blog/explain-it',
    `${CANONICAL}/blog/explain-it`,
    { CF_PAGES_BRANCH: PREVIEW_BRANCH }
  );
  await assertRedirect(
    'https://evil.easy-work-tools.pages.dev.example.com/blog/explain-it',
    `${CANONICAL}/blog/explain-it`,
    { CF_PAGES_BRANCH: PREVIEW_BRANCH }
  );
});

test('middleware: preview bypass requires a CF_PAGES_BRANCH value', async () => {
  await assertRedirect(
    `https://${PREVIEW_HASH_HOST}/blog/explain-it`,
    `${CANONICAL}/blog/explain-it`
  );
  await assertRedirect(
    `https://${PREVIEW_HASH_HOST}/blog/explain-it`,
    `${CANONICAL}/blog/explain-it`,
    { CF_PAGES_BRANCH: '' }
  );
});

test('middleware: report and private-file protections remain active on previews', async () => {
  const cases = [
    ['/reports/security-audit/STEP-1-LIVE-WEBSITE-SECURITY.md', 404, 'noindex, nofollow'],
    ['/package.json', 410, 'noindex'],
    ['/assets/%2e%2e/package.json', 410, 'noindex']
  ];

  for (const [path, status, robots] of cases) {
    const { context, state } = contextFor(
      `https://${PREVIEW_HASH_HOST}${path}`,
      { CF_PAGES_BRANCH: PREVIEW_BRANCH }
    );
    const response = await onRequest(context);
    assert.equal(response.status, status, path);
    assert.equal(response.headers.get('x-robots-tag'), robots, path);
    assert.equal(state.nextCalls, 0, path);
  }
});

test('middleware: preview requests preserve the requested path and query', async () => {
  const url = `https://${PREVIEW_HASH_HOST}/blog/explain-it?utm_source=pr8&x=1`;
  const request = new Request(url);
  let seenUrl = null;
  const response = await onRequest({
    request,
    env: { CF_PAGES_BRANCH: PREVIEW_BRANCH },
    next: async () => {
      seenUrl = request.url;
      return new Response('served', { status: 200 });
    }
  });

  assert.equal(response.status, 200);
  assert.equal(seenUrl, url);
});

test('PDF Editor and OCR pages permit WebAssembly without enabling JS eval', async () => {
  const policy = "default-src 'self'; script-src 'self' https://example.org; object-src 'none'";
  const allowed = ['/tools/pdf-editor/', '/tools/pdf-editor/index.html', '/tools/whatsapp-poll-to-excel/', '/tools/certificate-batch-verifier/'];
  for (const path of [...allowed, '/tools/pdf-protect/', '/tools/whatsapp-poll-to-excel/other/', '/']) {
    const { context } = contextFor(CANONICAL + path);
    context.next = async () => new Response('<body>test</body>', {
      headers: { 'content-type': 'text/html', 'content-security-policy': policy }
    });
    const response = await onRequest(context);
    const expected = allowed.includes(path)
      ? policy.replace('script-src ', "script-src 'wasm-unsafe-eval' ")
      : policy;
    assert.equal(response.headers.get('content-security-policy'), expected);
  }
});
