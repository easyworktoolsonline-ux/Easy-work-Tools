// Content Management — Seed KV from manifests.
// Route: POST /api/content/seed
// Auth: ADMIN_TOKEN via X-Admin-Token header or Authorization: Bearer.
// KV binding: CONTENT_KV (configured in Cloudflare Pages dashboard).

import { checkAdminAuth } from '../admin-auth.js';
import { handleSeed } from './content-utils.js';

export async function onRequestPost({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;
  return handleSeed(env);
}
