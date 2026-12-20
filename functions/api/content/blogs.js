// Content Management — List/Create blogs.
// Routes:
//   GET    /api/content/blogs   List all blogs
//   POST   /api/content/blogs   Create new blog
// Auth: ADMIN_TOKEN via X-Admin-Token header or Authorization: Bearer.
// KV binding: CONTENT_KV (configured in Cloudflare Pages dashboard).

import { checkAdminAuth } from '../admin-auth.js';
import { CONTENT_TYPES, handleList, handleCreate } from './content-utils.js';

const TYPE = 'blogs';

export async function onRequestGet({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  if (!CONTENT_TYPES.has(TYPE)) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  return handleList({ request, env, parsed: { type: TYPE, slug: null, action: 'list' } });
}

export async function onRequestPost({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  if (!CONTENT_TYPES.has(TYPE)) {
    return Response.json({ ok: false, error: 'invalid-path' }, { status: 400 });
  }
  return handleCreate({ request, env, parsed: { type: TYPE, slug: null, action: 'list' } });
}

export async function onRequestPut({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  return Response.json({ ok: false, error: 'invalid-path', message: 'PUT requires /api/content/blogs/:slug' }, { status: 400 });
}

export async function onRequestDelete({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  return Response.json({ ok: false, error: 'invalid-path', message: 'DELETE requires /api/content/blogs/:slug' }, { status: 400 });
}
