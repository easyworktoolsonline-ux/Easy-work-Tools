// Content Management — Indexing status.
// Routes:
//   GET    /api/content/indexing-status   List indexing statuses
//   POST   /api/content/indexing-status   Set indexing status
// Auth: ADMIN_TOKEN via X-Admin-Token header or Authorization: Bearer.
// KV binding: CONTENT_KV (configured in Cloudflare Pages dashboard).

import { checkAdminAuth } from '../admin-auth.js';
import { handleIndexingStatusGet, handleIndexingStatusPost } from './content-utils.js';

export async function onRequestGet({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  return handleIndexingStatusGet({ env });
}

export async function onRequestPost({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  return handleIndexingStatusPost({ request, env });
}
