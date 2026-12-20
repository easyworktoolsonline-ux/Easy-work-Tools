// Shared SEO utilities for Cloudflare Pages Functions.
// Provides JWT signing (RS256) for Google Service Account authentication
// and base64url encoding helpers. No external dependencies; uses Web Crypto API.

const ENCODER = new TextEncoder();

function base64urlEncode(bytes) {
  const binary = String.fromCharCode(...bytes);
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64urlDecode(str) {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function utf8ToBytes(str) {
  return ENCODER.encode(str);
}

// Import an RSA private key from PKCS#8 PEM format for JWT signing.
// Workers runtime supports crypto.subtle.importKey with 'pkcs8' + RSASSA-PKCS1-v1_5.
export async function importServiceAccountPrivateKey(pem) {
  const pemContents = pem
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s/g, '');
  const binaryDer = base64urlDecode(pemContents);
  return crypto.subtle.importKey(
    'pkcs8',
    binaryDer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

// Sign a JWT (RS256) using the Service Account private key.
// Returns the compact JWT string: header.payload.signature
export async function signJwt(headerObj, payloadObj, privateKey) {
  const headerB64 = base64urlEncode(utf8ToBytes(JSON.stringify(headerObj)));
  const payloadB64 = base64urlEncode(utf8ToBytes(JSON.stringify(payloadObj)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = await crypto.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    privateKey,
    utf8ToBytes(signingInput)
  );
  const signatureB64 = base64urlEncode(new Uint8Array(signature));
  return `${signingInput}.${signatureB64}`;
}

// Exchange a Service Account JWT for a Google OAuth 2.0 access token.
// Returns { access_token, expires_in, scope } or throws on failure.
export async function exchangeJwtForToken(jwt, tokenUri = 'https://oauth2.googleapis.com/token') {
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: jwt,
  });
  const resp = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!resp.ok) {
    const bodyText = await resp.text().catch(() => '');
    throw new Error(`Token exchange failed: HTTP ${resp.status} ${bodyText.substring(0, 200)}`);
  }
  return resp.json();
}

// Build a Google OAuth JWT for a Service Account.
// scopes: array of OAuth scope strings (e.g. ['https://www.googleapis.com/auth/webmasters'])
export async function buildServiceAccountJwt(clientEmail, scopes, privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: clientEmail,
    scope: scopes.join(' '),
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };
  return signJwt(header, payload, privateKey);
}

// Get a valid OAuth access token from a Service Account JSON key string.
// The key string is the full contents of easywork-monitor-key.json.
// Returns the access token string.
export async function getGoogleAccessToken(saKeyJson, scopes) {
  const keyData = JSON.parse(saKeyJson);
  const privateKey = await importServiceAccountPrivateKey(keyData.private_key);
  const jwt = await buildServiceAccountJwt(keyData.client_email, scopes, privateKey);
  const tokenResponse = await exchangeJwtForToken(jwt);
  return tokenResponse.access_token;
}

// Build Authorization header from a Service Account JSON key string.
export async function googleAuthHeaders(saKeyJson, scopes) {
  const token = await getGoogleAccessToken(saKeyJson, scopes);
  return { Authorization: `Bearer ${token}` };
}
