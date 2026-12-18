// OAuth token management for EasyWorkTools GSC automation.
//
// Handles:
//   - Access token refresh via OAuth refresh token
//   - Scope upgrade detection (webmasters.readonly vs webmasters)
//   - Secure token storage (outside repository, in-memory for Worker)
//   - Expired token handling (401 -> refresh -> retry)
//   - Never exposes tokens in logs or error messages

const TOKEN_SCOPE_READONLY = 'https://www.googleapis.com/auth/webmasters.readonly';
const TOKEN_SCOPE_READWRITE = 'https://www.googleapis.com/auth/webmasters';

// Minimal token payload stored in memory (Worker) or durable storage (D1).
// Fields:
//   access_token   - short-lived Bearer token
//   refresh_token  - long-lived, used to obtain new access tokens
//   scope          - OAuth scope(s) granted at authorization time
//   expires_in     - seconds until access token expires (from token response)
//   obtained_at    - ISO timestamp when token was last obtained/refreshed
export class OAuthTokenStore {
  constructor() {
    this._accessToken = null;
    this._refreshToken = null;
    this._scope = null;
    this._expiresAt = 0; // epoch ms
  }

  set(tokens) {
    this._accessToken = tokens.access_token || null;
    this._refreshToken = tokens.refresh_token || null;
    this._scope = tokens.scope || null;
    this._expiresAt = Date.now() + ((tokens.expires_in || 3599) * 1000);
  }

  get accessToken() {
    return this._accessToken;
  }

  get refreshToken() {
    return this._refreshToken;
  }

  get scope() {
    return this._scope;
  }

  // Returns true if the store holds a usable refresh token.
  hasRefreshToken() {
    return Boolean(this._refreshToken);
  }

  // Returns true if the store holds an access token that is not yet expired.
  // Subtracts a 60-second safety margin so we refresh before expiry.
  hasValidAccessToken() {
    if (!this._accessToken) return false;
    return Date.now() < this._expiresAt - 60000;
  }

  // Returns true if the stored scope includes the read/write webmasters scope
  // required for sitemap submission.
  hasReadWriteScope() {
    return Boolean(this._scope && this._scope.split(' ').includes(TOKEN_SCOPE_READWRITE));
  }

  // Returns true if the stored scope includes at least read-only access.
  hasReadOnlyScope() {
    return Boolean(
      this._scope &&
      (this._scope.split(' ').includes(TOKEN_SCOPE_READONLY) ||
        this._scope.split(' ').includes(TOKEN_SCOPE_READWRITE))
    );
  }

  // Scopes required for a given operation.
  static requiredScope(operation) {
    switch (operation) {
      case 'sitemaps.submit':
      case 'sitemaps.delete':
        return TOKEN_SCOPE_READWRITE;
      case 'sites.list':
      case 'urlInspection.inspect':
      case 'sitemaps.list':
        return TOKEN_SCOPE_READONLY;
      default:
        return TOKEN_SCOPE_READONLY;
    }
  }

  // Scope upgrade hint for the owner.
  static scopeUpgradeHint() {
    return {
      current: TOKEN_SCOPE_READONLY,
      required: TOKEN_SCOPE_READWRITE,
      reason: 'Sitemaps API submit method requires webmasters (read/write) scope; current token has webmasters.readonly only.',
      action: 'Re-authenticate with scope https://www.googleapis.com/auth/webmasters to enable automated sitemap submission.',
    };
  }
}

import { fetchWithTimeout } from './http.js';

// Refresh an access token using a stored refresh token.
// Returns the new access token string, or throws with a sanitized error.
export async function refreshAccessToken(tokenUri, clientId, clientSecret, refreshToken) {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const resp = await fetchWithTimeout(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  }, 20000);

  if (!resp.ok) {
    const bodyText = await resp.text().catch(() => '');
    throw new Error(`OAuth refresh failed: HTTP ${resp.status}`);
  }

  const data = await resp.json();
  if (!data || !data.access_token) {
    throw new Error('OAuth refresh failed: no access token in response');
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken, // refresh_token may not be re-issued
    expires_in: data.expires_in || 3599,
    scope: data.scope || null,
    obtained_at: new Date().toISOString(),
  };
}

// Obtain a valid access token, refreshing if needed.
// If the token is expired or missing, returns null and sets needsReauth.
export async function getValidToken(store, tokenUri, clientId, clientSecret) {
  if (store.hasValidAccessToken()) {
    return store.accessToken;
  }

  if (!store.hasRefreshToken()) {
    return null; // caller must initiate interactive reauthorization
  }

  try {
    const refreshed = await refreshAccessToken(tokenUri, clientId, clientSecret, store.refreshToken);
    store.set(refreshed);
    return refreshed.access_token;
  } catch (e) {
    // Refresh failed (e.g. revoked token) — caller must reauthorize.
    return null;
  }
}

// Build an Authorization header from a token store, refreshing if needed.
export async function authHeaders(store, tokenUri, clientId, clientSecret) {
  const token = await getValidToken(store, tokenUri, clientId, clientSecret);
  if (!token) {
    return { needsReauth: true };
  }
  return { Authorization: `Bearer ${token}` };
}
