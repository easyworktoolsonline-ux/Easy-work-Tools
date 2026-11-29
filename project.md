# EasyWorkTools.online Project Verification Standard

- Status: mandatory operating companion to `AGENTS.md`
- Last updated: 2026-11-30
- Scope: `https://easyworktools.online/` and the canonical repository only
- Canonical path: `project.md`

## Purpose

This file records the permanent production-health, performance, and Core Web Vitals verification contract for EasyWorkTools.online. It is the canonical root verification standard and applies after every push to a Cloudflare Pages-connected branch, whether the result is a preview or production deployment. Live production verification may be performed only after deployment has been explicitly authorized and confirmed. This file does not authorize a push, merge, deployment, DNS change, Cloudflare change, AdSense action, indexing request, or account-level action.

## Evidence standards

Keep these sources separate in every report. Never label one as another:

- **Local:** repository files and local servers. Useful for code-level diagnosis, not proof of production behaviour.
- **Preview:** Cloudflare Pages preview URLs. Useful for reviewing a candidate branch, not proof of production behaviour.
- **Production:** `https://easyworktools.online/` and its configured canonical hosts.
- **Lab PSI:** PageSpeed Insights/Lighthouse synthetic runs, mobile and desktop, with report ID and timestamp.
- **Field data:** Cloudflare Web Analytics RUM, Google Search Console Chrome UX report, Chrome UX Report/field data where available, and the PSI field section. Record window, timezone, bot filter, sample counts, and availability states explicitly.
- **Insufficient data:** “No Data”, “Not enough usage data”, stalled analyses, API quota failures, and aborted requests. These are not passes and must not be converted into field or lab results.

Record whether a field result is origin/property-level (for example, a GSC domain property) or URL-level (for example, a PSI URL). Never substitute an origin summary for the result of a specific changed URL.

Never fabricate analytics values. Do not infer field improvement from a lab test or from a local A/B harness. Do not describe missing field data as a pass. Do not apply speculative layout, CSS, or JavaScript fixes from a small field sample without reproduction or a field-attributed cause.

## Mandatory Post-Push Performance, Core Web Vitals & Production Health Verification

### 1. Trigger and timing

Run this verification after every push that can change a Pages preview or production deployment:

| Stage | When | Minimum evidence |
|---|---|---|
| Immediate smoke | 0–30 minutes after the preview or production build is available | HTTP status, redirects, canonical host, asset availability, protected-file integrity, console errors |
| Lab check | Same review window, before approval to merge/deploy if applicable | PSI mobile and desktop for the homepage and representative changed URLs; report IDs/timestamps |
| Early field check | After approximately 24 hours of real traffic | Cloudflare Web Analytics window with sample counts and URL/element attribution |
| Field confirmation | After 7 days, then 28 days | Trend and percentile comparison; GSC/PSI field availability status |

Before making any status claim, record and verify:

- The exact pushed commit (`git rev-parse HEAD`).
- That the remote feature branch points to that expected commit.
- The PR number, PR base branch, feature branch, and reviewed head.
- CI checks for the exact commit, including whether a Pages result is preview-only or production.
- The Cloudflare Pages deployment status and the URL being tested.

A successful GitHub push is not a successful production deployment. Do not claim production verification from a push, a preview URL, or a preview-only CI result. Verify the production website only when deployment has been explicitly authorized and the live production deployment is confirmed.

If traffic is too low for a stable sample, say so. A 24-hour Cloudflare percentage based on one or two events is a signal to keep monitoring, not proof of a regression or proof of a fix.

### 2. Production-health smoke check

Verify and record:

1. Apex and `www` behaviour, HTTPS canonical host, canonical redirect chain, and unexpected redirects.
2. HTTP 200 for the homepage, `robots.txt`, `sitemap.xml`, representative changed tool/category/blog URLs, and critical CSS/JS assets.
3. Canonical URLs, sitemap URL count, missing local files, canonical mismatches, duplicate canonicals, and accidental `noindex`.
4. `ads.txt` SHA-256 equals `4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA`.
5. Security headers, CSP, Turnstile, CAPTCHA, feedback protections, rate limits, redirects, and AdSlot configuration are unchanged unless explicitly authorized.
6. Browser console errors, JavaScript errors, and failed network requests, separating first-party defects from third-party/ad-script errors.
7. Broken internal links on tested pages/templates and mobile layout at representative viewport widths.
8. Cloudflare deployment status and commit identity for the verified preview or production URL.
9. That the verified commit matches the intended preview or production deployment and that the tested environment is correctly identified.

### 3. Field Core Web Vitals check

Read only; do not change Cloudflare or Google settings during verification.

Record from Cloudflare Web Analytics:

- Date range, timezone, and bot-exclusion setting.
- LCP, INP, and CLS Good / Needs Improvement / Poor distribution and sample counts.
- P50, P75, P90, and P99 values.
- URL, browser, operating system, country, and element attribution where available.
- Whether the poor sample is isolated, repeated, or tied to a specific path.

Record from Google Search Console, Chrome UX Report/field data, and PSI:

- GSC Core Web Vitals report source and last-updated date.
- Whether each result is origin/property-level or URL-level.
- Whether mobile and desktop have enough Chrome UX report data.
- PSI field section status for each tested URL.
- If GSC shows “Not enough usage data” or PSI shows “No Data”, record that exact state. Do not substitute Cloudflare RUM for Google field data and do not mark an insufficient-data state as a pass.

Acceptance targets, where field data is available:

| Metric | Good target | Interpretation rule |
|---|---:|---|
| LCP | P75 ≤ 2.5 s | Preserve existing good results; investigate tails separately |
| INP | P75 ≤ 200 ms | Preserve existing good results; collect attribution if degraded |
| CLS | P75 ≤ 0.1 | Require URL/element attribution and enough samples before a code change |

Small-sample exceptions must be documented with counts and dates. Do not claim a pass, fail, or improvement from an unrepresentative percentile alone.

### 4. Lab performance check

For each push, test the homepage and representative changed URLs with PSI mobile and desktop form factors. Record for each run:

- Exact test URL, device/category (mobile or desktop), test date/time and timezone, and data source.
- Exact report URL or ID and capture timestamp.
- Performance score, FCP, LCP, INP where shown, TBT, CLS, and Speed Index where shown.
- Lab-versus-field separation.
- Layout-shift culprits and other diagnostics, including `<main>`, fonts, forced reflow, and render-blocking resources where shown.
- API quota failures, stalled analyses, or aborted requests as **incomplete**, not as passes or failures.

A local A/B or throttled trace may be used to investigate a reproduced shift. It is supporting evidence only. If the candidate fix does not reproduce the reported shift, do not ship it.

### 5. Regression protection

Compare current results against the last recorded baseline before declaring a deployment successful. Use the same URL, form factor, data source, and comparable test window where possible.

- Identify and document regressions in Performance, LCP, INP, CLS, FCP, TBT, and Speed Index before declaring success.
- Investigate significant CLS, LCP, or INP changes with URL, element, device, and sample-count attribution before proposing a code change.
- Record test limitations and unavailable data, including insufficient field samples, quota failures, stalled analyses, and aborted requests.
- Keep before/after evidence: report IDs, screenshots, raw data exports, timestamps, URLs, and the baseline being compared.
- Avoid speculative CSS or JavaScript fixes. A local harness that does not reproduce the reported shift is not proof that production is fixed.
- Save results in a dated report under `reports/`, using the canonical report for that subject and preserving historical figures and evidence.

### 6. Decision and reporting gate

Classify every unresolved issue as Critical, High, Medium, Low, or Informational. Critical or High security, privacy, functional, or compliance issues block release. Performance observations are classified by evidence strength and user impact.

Final status must be one of:

- **PASS:** all applicable checks have evidence and no unresolved High/Critical issue.
- **PASS WITH OBSERVATIONS:** checks pass; residual Low/Medium items are documented with owner actions.
- **BLOCKED:** evidence is missing or an unresolved High/Critical issue exists.

Save results in the canonical dated report under `reports/`. Include facts, assumptions, recommendations, owner approvals, and the exact evidence used.

### 7. Authorization boundaries

State these boundaries in every verification report:

- A push does not automatically authorize a merge, deployment, or live production verification.
- A merge does not automatically authorize production, Cloudflare, DNS, AdSense, indexing, or protected advertising-file changes.
- Deployment requires explicit owner authorization.
- DNS, Cloudflare settings, AdSense settings, indexing requests, and protected advertising files, including `ads.txt`, must not be changed without explicit authorization.
- Never claim a production verification passed if the live test was not actually completed.
- Keep internal reports local and unpublished unless publication is explicitly authorized.
