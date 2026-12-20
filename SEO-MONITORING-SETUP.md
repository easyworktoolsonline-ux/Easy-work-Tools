# Cloudflare SEO Monitoring — Required Secrets & Bindings

This document lists the Cloudflare Pages environment variables/secrets required
to deploy the SEO Monitoring integration. Do NOT deploy or modify production
until these values are approved and added.

## Required Secrets (Cloudflare Pages → Settings → Environment variables → Secrets)

| Secret | Value Source | Required | Purpose |
|--------|--------------|----------|---------|
| `ADMIN_TOKEN` | Chosen by you (any strong random string) | YES | Admin access token for /seo-dashboard and all GSC/PageSpeed API endpoints |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Full contents of `easywork-monitor-key.json` | YES | Service Account authentication for GSC API |
| `PAGESPEED_API_KEY` | Contents of `pagespeed-api-key.txt` | YES | PageSpeed Insights API key |
| `GA4_PROPERTY_ID` | Google Analytics 4 property ID | NO (optional) | GA4 Data API access |

## Required Bindings

| Binding | Type | Required | Purpose |
|---------|------|----------|---------|
| `EWT_DB` | D1 Database | NO (optional) | Page-view tracking (already referenced in `track.js`/`traffic.js` but not configured) |

## New Cloudflare Pages Functions (ready for deployment)

| File | Route | Method | Status |
|------|-------|--------|--------|
| `functions/api/seo-utils.js` | (internal module) | — | NEW — JWT signing + SA auth utilities |
| `functions/api/gsc-inspect.js` | `/api/gsc-inspect` | GET | NEW — GSC URL Inspection via SA |
| `functions/api/pagespeed.js` | `/api/pagespeed` | GET | NEW — PageSpeed Insights via API key |
| `functions/api/seo-dashboard.js` | `/api/seo-dashboard` | GET | NEW — Combined SEO dashboard (GA4 optional) |
| `functions/api/gsc-analytics.js` | `/api/gsc-analytics` | GET | NEW — GSC Search Analytics (clicks, impressions, CTR, position) |
| `functions/api/gsc-sitemaps.js` | `/api/gsc-sitemaps` | GET | NEW — GSC Sitemaps list and status |
| `functions/api/gsc-batch-inspect.js` | `/api/gsc-batch-inspect` | POST | NEW — Batch URL Inspection (manual refresh/scan) |

## SEO Dashboard Page

| File | Route | Status |
|------|-------|--------|
| `seo-dashboard.html` | `/seo-dashboard` | NEW — Professional SEO monitoring dashboard UI |

The dashboard connects to all backend API endpoints server-side. The admin token is stored in browser localStorage and a cookie, never in source code. Google service account credentials and API keys are never exposed in frontend JavaScript.

## Existing Functions (modified)

| File | Route | Status |
|------|-------|--------|
| `functions/_middleware.js` | Edge middleware | MODIFIED — added admin auth check for protected paths |
| `functions/api/feedback.js` | `/api/feedback` | Existing — not modified |
| `functions/api/thumbnail.js` | `/api/thumbnail` | Existing — not modified |
| `functions/api/track.js` | `/api/track` | Existing — not modified |
| `functions/api/traffic.js` | `/api/traffic` | Existing — not modified |
| `functions/reports/` | `/reports/*` | Existing — not modified |

## Admin Authentication

All SEO dashboard routes are protected by `ADMIN_TOKEN`:

| Protected Path | Method | Auth Required |
|----------------|--------|---------------|
| `/seo-dashboard` | GET | `ADMIN_TOKEN` via header, cookie, or `?token=` param |
| `/api/gsc-inspect` | GET | `ADMIN_TOKEN` via `Authorization: Bearer` or `X-Admin-Token` header |
| `/api/gsc-analytics` | GET | `ADMIN_TOKEN` via `Authorization: Bearer` or `X-Admin-Token` header |
| `/api/gsc-sitemaps` | GET | `ADMIN_TOKEN` via `Authorization: Bearer` or `X-Admin-Token` header |
| `/api/gsc-batch-inspect` | POST | `ADMIN_TOKEN` via `Authorization: Bearer` or `X-Admin-Token` header |
| `/api/pagespeed` | GET | `ADMIN_TOKEN` via `Authorization: Bearer` or `X-Admin-Token` header |
| `/api/seo-dashboard` | GET | `ADMIN_TOKEN` via `Authorization: Bearer` or `X-Admin-Token` header |

Unauthenticated requests return HTTP 401. The `ADMIN_TOKEN` is never sent to Google APIs — it only gates access to the EasyWorkTools dashboard endpoints.

## Authentication Flow (GSC)

1. Worker reads `GOOGLE_SERVICE_ACCOUNT_JSON` secret (full SA key JSON)
2. Worker imports RSA private key via Web Crypto API (`crypto.subtle.importKey`)
3. Worker signs JWT (RS256) with SA claims (`iss`, `scope`, `aud`, `iat`, `exp`)
4. Worker POSTs JWT to `https://oauth2.googleapis.com/token` (JWT bearer grant)
5. Google returns OAuth 2.0 access token
6. Worker calls `https://searchconsole.googleapis.com/webmasters/v3/sites/{siteUrl}/urlInspection/index` with `Authorization: Bearer <token>`
7. Scope: `https://www.googleapis.com/auth/webmasters.readonly`

No OAuth Client ID, Client Secret, or Refresh Token is required. The Service Account JSON key is the sole credential.

## PageSpeed Insights Flow

1. Worker reads `PAGESPEED_API_KEY` secret
2. Worker calls `https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?url=<url>&key=<key>`
3. Key must be restricted to `pagespeedonline.googleapis.com` only

## GA4 Data API Flow (optional)

1. Worker reads `GA4_PROPERTY_ID` secret (optional — skipped if absent)
2. Worker reads `GOOGLE_SERVICE_ACCOUNT_JSON` for auth
3. Worker calls `https://analyticsdata.googleapis.com/v1beta/properties/{propertyId}:runReport`
4. Scope: `https://www.googleapis.com/auth/analytics.readonly`

## Deployment Checklist (requires your approval)

- [ ] Choose a strong random `ADMIN_TOKEN` value
- [ ] Add `ADMIN_TOKEN` secret to Cloudflare Pages project `easy-work-tools`
- [ ] Add `GOOGLE_SERVICE_ACCOUNT_JSON` secret to Cloudflare Pages
- [ ] Add `PAGESPEED_API_KEY` secret to Cloudflare Pages
- [ ] (Optional) Add `GA4_PROPERTY_ID` secret to Cloudflare Pages
- [ ] (Optional) Configure `EWT_DB` D1 binding if page-view tracking needed
- [ ] Deploy new Functions to Cloudflare Pages
- [ ] Test endpoints: `/api/gsc-inspect`, `/api/pagespeed`, `/api/seo-dashboard`, `/api/gsc-analytics`, `/api/gsc-sitemaps`, `/api/gsc-batch-inspect`
- [ ] Verify `/seo-dashboard` returns 401 without auth, and 200 with valid `ADMIN_TOKEN`
