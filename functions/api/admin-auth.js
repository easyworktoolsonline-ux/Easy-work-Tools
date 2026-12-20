// Admin authentication helper for SEO dashboard and GSC/PageSpeed API endpoints.
// Checks for ADMIN_TOKEN in Authorization Bearer header, X-Admin-Token header,
// admin_token cookie, or ?token= query parameter.
// Returns a 401 Response if auth fails, or null if auth passes.

export function checkAdminAuth(env, request) {
  const adminToken = env.ADMIN_TOKEN;
  if (!adminToken) {
    return new Response(
      JSON.stringify({ ok: false, error: 'unauthorized', message: 'Admin authentication not configured' }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex' } }
    );
  }

  // Check Authorization: Bearer <token>
  const authHeader = request.headers.get('Authorization') || '';
  const tokenFromBearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  // Check X-Admin-Token header
  const tokenFromHeader = request.headers.get('X-Admin-Token') || null;

  // Check admin_token cookie
  let tokenFromCookie = null;
  const cookieHeader = request.headers.get('Cookie') || '';
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)admin_token=([^;]+)/);
  if (cookieMatch) tokenFromCookie = cookieMatch[1];

  // Check ?token= query parameter
  const url = new URL(request.url);
  const tokenFromQuery = url.searchParams.get('token') || null;

  const token = tokenFromBearer || tokenFromHeader || tokenFromCookie || tokenFromQuery;

  if (!token || token !== adminToken) {
    return new Response(
      JSON.stringify({ ok: false, error: 'unauthorized', message: 'Invalid or missing admin token' }),
      { status: 401, headers: { 'Content-Type': 'application/json', 'X-Robots-Tag': 'noindex' } }
    );
  }

  return null;
}
