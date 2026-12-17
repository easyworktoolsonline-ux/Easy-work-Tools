// OAuth refresh token tests — EasyWorkTools GSC automation
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OAuthTokenStore,
  getValidToken,
  authHeaders,
  refreshAccessToken,
} from '../intelligence/oauth.js';

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';
const CLIENT_SECRET = 'test-client-secret';

// ---------------------------------------------------------------------------
// OAuthTokenStore
// ---------------------------------------------------------------------------

test('oauth: store set/get access token and expiry', () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.test-access-token',
    refresh_token: '1//test-refresh-token',
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    expires_in: 3600,
    obtained_at: '2026-12-17T02:00:00Z',
  });

  assert.equal(store.accessToken, 'ya29.test-access-token');
  assert.equal(store.refreshToken, '1//test-refresh-token');
  assert.equal(store.scope, 'https://www.googleapis.com/auth/webmasters.readonly');
  assert.equal(store.hasRefreshToken(), true);
  assert.equal(store.hasValidAccessToken(), true);
  assert.equal(store.hasReadOnlyScope(), true);
  assert.equal(store.hasReadWriteScope(), false);
});

test('oauth: store without refresh token', () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.test-access-token',
    expires_in: 3600,
    obtained_at: '2026-12-17T02:00:00Z',
  });

  assert.equal(store.hasRefreshToken(), false);
  assert.equal(store.hasValidAccessToken(), true);
});

test('oauth: store expired access token', () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.expired-token',
    expires_in: 1, // 1 second
    obtained_at: new Date(Date.now() - 10000).toISOString(), // obtained 10s ago
  });

  assert.equal(store.hasValidAccessToken(), false);
});

test('oauth: store read/write scope', () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.token',
    scope: 'https://www.googleapis.com/auth/webmasters',
    expires_in: 3600,
    obtained_at: '2026-12-17T02:00:00Z',
  });

  assert.equal(store.hasReadWriteScope(), true);
  assert.equal(store.hasReadOnlyScope(), true);
});

test('oauth: requiredScope returns correct scope per operation', () => {
  assert.equal(
    OAuthTokenStore.requiredScope('sitemaps.submit'),
    'https://www.googleapis.com/auth/webmasters'
  );
  assert.equal(
    OAuthTokenStore.requiredScope('urlInspection.inspect'),
    'https://www.googleapis.com/auth/webmasters.readonly'
  );
  assert.equal(
    OAuthTokenStore.requiredScope('sites.list'),
    'https://www.googleapis.com/auth/webmasters.readonly'
  );
});

// ---------------------------------------------------------------------------
// getValidToken
// ---------------------------------------------------------------------------

test('oauth: getValidToken returns cached valid token without refresh', async () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.valid-token',
    refresh_token: '1//refresh-token',
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    expires_in: 3600,
    obtained_at: new Date().toISOString(),
  });

  const token = await getValidToken(store, TOKEN_URI, CLIENT_ID, CLIENT_SECRET);
  assert.equal(token, 'ya29.valid-token');
});

test('oauth: getValidToken returns null when no refresh token and token expired', async () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.expired',
    expires_in: 1,
    obtained_at: new Date(Date.now() - 10000).toISOString(),
  });

  const token = await getValidToken(store, TOKEN_URI, CLIENT_ID, CLIENT_SECRET);
  assert.equal(token, null);
});

test('oauth: getValidToken returns null when no tokens at all', async () => {
  const store = new OAuthTokenStore();
  const token = await getValidToken(store, TOKEN_URI, CLIENT_ID, CLIENT_SECRET);
  assert.equal(token, null);
});

// ---------------------------------------------------------------------------
// authHeaders
// ---------------------------------------------------------------------------

test('oauth: authHeaders returns Bearer header for valid token', async () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.valid-token',
    refresh_token: '1//refresh-token',
    scope: 'https://www.googleapis.com/auth/webmasters.readonly',
    expires_in: 3600,
    obtained_at: new Date().toISOString(),
  });

  const headers = await authHeaders(store, TOKEN_URI, CLIENT_ID, CLIENT_SECRET);
  assert.equal(headers.Authorization, 'Bearer ya29.valid-token');
  assert.equal(headers.needsReauth, undefined);
});

test('oauth: authHeaders returns needsReauth when no refresh token', async () => {
  const store = new OAuthTokenStore();
  store.set({
    access_token: 'ya29.expired',
    expires_in: 1,
    obtained_at: new Date(Date.now() - 10000).toISOString(),
  });

  const headers = await authHeaders(store, TOKEN_URI, CLIENT_ID, CLIENT_SECRET);
  assert.equal(headers.needsReauth, true);
});

// ---------------------------------------------------------------------------
// refreshAccessToken (mocked fetch)
// ---------------------------------------------------------------------------

test('oauth: refreshAccessToken succeeds with valid response', async () => {
  const originalFetch = globalThis.fetch;
  let refreshCalled = false;
  globalThis.fetch = async (url, init) => {
    refreshCalled = true;
    assert.equal(url, TOKEN_URI);
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['Content-Type'], 'application/x-www-form-urlencoded');
    const body = init.body.toString();
    assert.ok(body.includes('grant_type=refresh_token'));
    assert.ok(body.includes('client_id=' + CLIENT_ID));
    assert.ok(body.includes('refresh_token='));

    return new Response(
      JSON.stringify({
        access_token: 'ya29.new-access-token',
        expires_in: 3599,
        scope: 'https://www.googleapis.com/auth/webmasters.readonly',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const result = await refreshAccessToken(TOKEN_URI, CLIENT_ID, CLIENT_SECRET, '1//old-refresh');
    assert.equal(refreshCalled, true);
    assert.equal(result.access_token, 'ya29.new-access-token');
    assert.equal(result.refresh_token, '1//old-refresh'); // preserved when not re-issued
    assert.equal(result.expires_in, 3599);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('oauth: refreshAccessToken throws on non-OK response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    return new Response(JSON.stringify({ error: 'invalid_grant' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await assert.rejects(
      refreshAccessToken(TOKEN_URI, CLIENT_ID, CLIENT_SECRET, '1//bad-refresh'),
      /OAuth refresh failed: HTTP 400/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('oauth: refreshAccessToken throws when no access token in response', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    return new Response(JSON.stringify({}), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await assert.rejects(
      refreshAccessToken(TOKEN_URI, CLIENT_ID, CLIENT_SECRET, '1//bad-refresh'),
      /no access token in response/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
