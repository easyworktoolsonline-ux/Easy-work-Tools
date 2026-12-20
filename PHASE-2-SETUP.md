# Phase 2 — Content Management, AI Editing, Daily Monitoring Setup

This document lists the Cloudflare Pages environment variables, KV namespaces, and Workers AI bindings
required to deploy Phase 2. Do NOT deploy until these values are approved and added.

## Required Secrets (Cloudflare Pages → Settings → Environment variables → Secrets)

| Secret | Value Source | Required | Purpose |
|--------|--------------|----------|---------|
| `ADMIN_TOKEN` | Chosen by you (strong random string) | YES | Admin access token for /admin and all /api/content*, /api/ai* endpoints |

Existing secrets from Phase 1 remain required:
- `GOOGLE_SERVICE_ACCOUNT_JSON` — Service Account for GSC API
- `PAGESPEED_API_KEY` — PageSpeed Insights API key
- `GA4_PROPERTY_ID` — (optional) GA4 property ID

## Required KV Namespace (Cloudflare Pages → KV → Create namespace)

| Binding Name | Namespace Name | Required | Purpose |
|--------------|----------------|----------|---------|
| `CONTENT_KV` | `easywork-content` | YES | Stores content metadata, edits, draft state, and indexing status |

KV key patterns:
- `tool:<slug>` — tool metadata + content overrides
- `blog:<slug>` — blog metadata + content overrides
- `resource:<slug>` — resource metadata + content overrides
- `indexing:<url>` — GSC indexing status per URL

## Required Workers AI Binding (Cloudflare Pages → Workers AI → Add binding)

| Binding Name | Required | Purpose |
|--------------|----------|---------|
| `AI` | YES | Workers AI access for `@cf/meta/llama-3.1-8b-instruct` model (AI Edit endpoint) |

## New Cloudflare Pages Functions

| File | Route | Method | Status |
|------|-------|--------|--------|
| `functions/api/content.js` | `/api/content/*` | GET/PUT/POST/DELETE | NEW — Content CRUD + seed + indexing status |
| `functions/api/ai-edit.js` | `/api/ai/edit` | POST | NEW — AI content editing via Workers AI |
| `functions/_middleware.js` | Edge middleware | — | MODIFIED — added /api/content and /api/ai to protected prefixes, /admin to protected exact |

## New Pages

| File | Route | Status |
|------|-------|--------|
| `admin.html` | `/admin` | NEW — Admin dashboard UI with sidebar |

## API Endpoints Reference

### Content CRUD (tools, blogs, resources)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/content/tools` | GET | List all tools from KV |
| `/api/content/tools/:slug` | GET | Get single tool |
| `/api/content/tools/:slug` | PUT | Update tool metadata |
| `/api/content/tools` | POST | Create new tool |
| `/api/content/tools/:slug` | DELETE | Soft-delete tool (status=deleted) |
| `/api/content/blogs` | GET | List all blogs |
| `/api/content/blogs/:slug` | GET | Get single blog |
| `/api/content/blogs/:slug` | PUT | Update blog |
| `/api/content/blogs` | POST | Create new blog |
| `/api/content/blogs/:slug` | DELETE | Soft-delete blog |
| `/api/content/resources` | GET | List all resources |
| `/api/content/resources/:slug` | GET | Get single resource |
| `/api/content/resources/:slug` | PUT | Update resource |
| `/api/content/resources` | POST | Create new resource |
| `/api/content/resources/:slug` | DELETE | Soft-delete resource |

### Seed & Indexing

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/content/seed` | POST | Seed KV from tools-manifest.json and blog-manifest.json |
| `/api/content/indexing-status` | GET | List all indexing statuses |
| `/api/content/indexing-status` | POST | Set/update indexing status for a URL |

### AI Edit

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/ai/edit` | POST | Rewrite/improve content via Workers AI |

## Deployment Checklist

- [ ] Choose a strong random `ADMIN_TOKEN` value
- [ ] Add `ADMIN_TOKEN` secret to Cloudflare Pages project `easy-work-tools`
- [ ] Create KV namespace `easywork-content`, bind as `CONTENT_KV`
- [ ] Add Workers AI binding `AI`
- [ ] Deploy functions to Cloudflare Pages
- [ ] POST `/api/content/seed` to seed initial data
- [ ] Verify `/admin` returns 401 without auth, 200 with valid `ADMIN_TOKEN`
