// Content Management — Get/Update/Delete single resource.
// Route:
//   GET    /api/content/resources/:slug   Get single resource
//   PUT    /api/content/resources/:slug   Update resource
//   DELETE /api/content/resources/:slug   Soft-delete resource
// Auth: ADMIN_TOKEN via X-Admin-Token header or Authorization: Bearer.
// KV binding: CONTENT_KV (configured in Cloudflare Pages dashboard).

import { checkAdminAuth } from '../../admin-auth.js';
import { CONTENT_TYPES, handleItemGet, handleItemPut, handleItemDelete } from '../content-utils.js';

const TYPE = 'resources';

function slugFromRequest(request) {
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/content\/resources\//, '').split('/').filter(Boolean);
  return parts[0] || null;
}

export async function onRequestGet({ request, env, context }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  if (!CONTENT_TYPES.has(TYPE)) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  const slug = (context && context.params && context.params.id) || slugFromRequest(request);
  if (!slug) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  return handleItemGet({ request, env, parsed: { type: TYPE, slug, action: 'item' } });
}

export async function onRequestPut({ request, env, context }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  if (!CONTENT_TYPES.has(TYPE)) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  const slug = (context && context.params && context.params.id) || slugFromRequest(request);
  if (!slug) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  return handleItemPut({ request, env, parsed: { type: TYPE, slug, action: 'item' } });
}

export async function onRequestDelete({ request, env, context }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  if (!CONTENT_TYPES.has(TYPE)) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  const slug = (context && context.params && context.params.id) || slugFromRequest(request);
  if (!slug) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  return handleItemDelete({ request, env, parsed: { type: TYPE, slug, action: 'item' } });
}
