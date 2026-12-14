# FINAL PAGESPEED PERFORMANCE REPORT — EasyWorkTools.online

**Date:** 2026-12-14
**Website:** https://easyworktools.online/
**Repository:** https://github.com/easyworktoolsonline-ux/Easy-work-Tools
**Main HEAD:** 8d16f704cac7be2512f0615e263469690d62808f

## 1. Tested URLs

Attempted but blocked (see Section 3):
- https://easyworktools.online/ (homepage)
- https://easyworktools.online/tools/mph-to-kph/
- https://easyworktools.online/tools/cm-to-feet/
- https://easyworktools.online/blog/explain-it/
- https://easyworktools.online/tools/pdf-to-word/
- https://easyworktools.online/tools/pdf-compressor/
- Representative image-conversion tool
- Representative calculator
- Representative blog/article page
- Representative category page

Both mobile and desktop were attempted.

## 2. PageSpeed Insights results

**STATUS: BLOCKED.**

### Browser audit attempt (2026-12-14)
- Opened https://pagespeed.web.dev/ in headless Chrome (cookie banner dismissed, URL entered, Analyze clicked).
- Result: "Unable to resolve https://easyworktools.online/. Try checking the network connection or URL." — repeated on 2 attempts.
- Googlebot UA fetch of https://easyworktools.online/ returns HTTP 200 (site is reachable; failure is PSI-side or headless submission limitation).

### API audit attempt
- PageSpeed Insights API: HTTP 429 (quota exceeded) on shared consumer project (project_number:583797351490). Retried 2026-12-14.

### Local Lighthouse
- No Lighthouse binary available (npx blocked by execution policy; no lighthouse module installed).

**No PSI scores were captured. No scores are fabricated.**

## 3. Core Web Vitals

| Metric | Field data (CrUX) | Lab data |
|---|---|---|
| LCP | DATA_UNAVAILABLE | Homepage 1.50s, mph-to-kph 0.41s, pdf-to-word 0.63s (prior single-run, headless Chrome CDP) |
| INP | DATA_UNAVAILABLE | Not measured |
| CLS | DATA_UNAVAILABLE | Homepage 0.000 (prior single-run) |
| FCP | DATA_UNAVAILABLE | Not separately recorded |
| TBT | DATA_UNAVAILABLE | Homepage 6ms, pdf-to-word 0ms (prior single-run) |

**Lab data must not be reported as field data.** Field data requires CrUX which is unavailable (API quota exhausted).

## 4. Performance bottlenecks (identified from source inspection)

- Heavy third-party libraries (pdf-lib, pdf.js, JSZip, heic2any = 2.7 MB) were previously fetched on page load; now lazy-loaded via lazy-libs.js on first file selection.
- CSP retains 'unsafe-inline' (trade-off for inline scripts/styles).
- No render-blocking resources identified in sampled pages.
- No layout shift issues observed (CLS 0.000 in lab).

## 5. Fixes implemented

- Lazy-loading of heavy libraries (lazy-libs.js) — zero uploads on page load.
- Accessibility labels (105 → 0 warnings) — reduces DOM complexity.
- No artificial score chasing; no functionality removed.

## 6. Before/after measurements

Not available — PSI audit blocked. Prior lab measurements (single-run, headless Chrome CDP, production) stand as lab-only evidence:
- Homepage: LCP 1.50s, CLS 0.000, TBT 6ms
- /tools/mph-to-kph/: LCP 0.41s
- /tools/pdf-to-word/: LCP 0.63s, TBT 0ms

## 7. Remaining performance risks

- Field CrUX data unavailable (API quota).
- No INP measurement performed.
- No multi-run Lighthouse audit (requires PSI or local Lighthouse).
- Heavy library loading on file selection (lazy but still large).

## 8. Final recommendation

**PERFORMANCE AUDIT: BLOCKED (PageSpeed)** — browser audit reports "Unable to resolve"; API quota exhausted; no local Lighthouse. Owner can run the audit directly at https://pagespeed.web.dev/ (no auth required) and share results. Lab timings exist but must not be reported as field data. No performance code changes were made on the basis of unverified metrics.

Permanent prevention rule added: docs/engineering/PERMANENT-PREVENTION-RULES.md (PageSpeed/website-based verification rule), wired into AGENTS.md.
