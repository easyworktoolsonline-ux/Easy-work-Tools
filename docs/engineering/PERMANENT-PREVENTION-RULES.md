# PERMANENT PREVENTION RULES — EasyWorkTools.online

This file is the canonical engineering prevention log for EasyWorkTools.online.
It is loaded via AGENTS.md (auto-loaded by OpenCode and Kilo Code whenever the repository is the workspace).
Every future agent MUST read this file before changing related code.

## Mandatory instructions for all future agents

1. Never undo, overwrite, regress or casually modify a previously verified fix.
2. Before changing an existing feature, inspect its current implementation and relevant prevention rules.
3. Before creating a new tool, check the existing tool architecture, shared components, SEO conventions, accessibility requirements, testing patterns and security protections.
4. Do not reintroduce previously identified bugs or repeat previously corrected mistakes.
5. Follow the exact task assigned by the owner.
6. If the owner asks for an improvement, make that improvement only within the requested scope.
7. If the owner asks for a new tool, build the requested tool following established project standards.
8. Do not introduce unrelated redesigns, refactors, feature changes or speculative modifications.
9. Never change protected files, especially ads.txt.
10. Never claim tests, audits, fixes or deployments were completed without actual evidence.
11. Run appropriate regression tests after changes.
12. If a requested change conflicts with an existing safeguard, explain the conflict before proceeding.
13. Keep all EasyWorkTools work within its dedicated project workspace.
14. Preserve existing working functionality and avoid regressions.

## Lessons recorded (evidence-backed only)

### SEO metadata and canonical URLs
- Root cause: pages used non-self-referencing or trailing-slash-mismatched canonicals, causing canonical mismatch in GSC.
- Fix: every page canonical must equal its served URL (including trailing slash convention used by the site); verify live with fetch.
- Prevention: before editing any page, grep for `<link rel="canonical"` and confirm it matches the final served URL. Test with a live fetch.

### Sitemap and indexing consistency
- Root cause: sitemap must contain every indexable page with no duplicates and valid XML; missing lastmod is acceptable but must not be fabricated.
- Fix: 392 URLs in sitemap, 0 duplicates, 0 lastmod. All updated pages present.
- Prevention: after any page add/remove, regenerate/verify sitemap; check with a parser; never fabricate lastmod dates.

### Tool functionality and incorrect test fixtures
- Root cause: automated probes used wrong fixtures (PNG for HEIC, single PDF for merge, wrong expected value for kb-to-mb), producing false DATA_UNAVAILABLE verdicts.
- Fix: classify as DATA_UNAVAILABLE (evidence gap), not defect; re-test with valid fixtures before upgrading.
- Prevention: match fixture to tool's accepted input types; capture actual output; never upgrade a verdict without evidence.

### Unit conversion and calculation semantics
- Root cause: kb-to-mb uses decimal factors (kbit=125, MB=1,000,000), so 8000 kbit = 1 MB, not 1024→1.
- Fix: verified from source config (window.__CONVERTER_CONFIG__); matrix upgraded to PASS_VERIFIED.
- Prevention: read the tool's own factor table/config before writing an expected value; never assume 1024-based.

### PDF/image conversion and file-processing verification
- Root cause: pdf-to-text, pdf-merge, heic-to-jpg-converter need real inputs; pdf-merge requires ≥2 PDFs by design.
- Fix: tools functional per source (pdf.js, pdf-lib, heic2any lazy-loaded); evidence gap only.
- Prevention: test with the tool's minimum valid input count; capture output before claiming PASS.

### Missing or inaccurate user-facing limitations
- Root cause: 175 tool pages lack a Limitations heading; many already carry substance in body text.
- Fix: added tool-specific Limitations to 36 pages (18 batch 1 + 18 batch 2) where accuracy risk warranted; excluded jwt-decoder (substance already present).
- Prevention: add Limitations only where a genuine accuracy boundary exists; never bulk-pad; count changed pages separately from reviewed pages.

### Accessibility and responsive layout
- Root cause: 105 input-label warnings (missing programmatic labels) across 45 files.
- Fix: a11y input-label warnings 105 → 0 via commit 88d7dd9; validate-quality 0 errors.
- Prevention: every form control must have a programmatic label (label[for] or aria-label); run validate-quality before commit.

### PageSpeed and Core Web Vitals
- Root cause: PageSpeed Insights API quota exhausted on shared consumer project (HTTP 429); field CrUX DATA_UNAVAILABLE.
- Fix: recorded as DATA UNAVAILABLE; lab-only timings must not be reported as field data.
- Prevention: never report lab metrics as field CWV; obtain a dedicated API key for field data; do not chase scores with artificial tricks.

### CLS, LCP and JavaScript performance
- Root cause: heavy libs (pdf-lib, pdf.js, JSZip, heic2any = 2.7 MB) were fetched on page load unnecessarily.
- Fix: lazy-loaded via lazy-libs.js on first file selection (zero uploads on load).
- Prevention: keep third-party libs lazy; measure impact before adding; do not remove useful functionality for scores.

### Security headers and browser security
- Root cause: CSP retains 'unsafe-inline' (trade-off for inline scripts/styles); origin-check on track API.
- Fix: security tests 35/35 PASS; npm audit 0 vulnerabilities; no destructive pen testing.
- Prevention: do not weaken CSP or remove security protections for performance; run security tests + audit before release.

### Feedback forms, Turnstile and backend validation
- Root cause: track API origin-check added; feedback form labels given aria-labels.
- Fix: functions/api/track.js origin validation; form inputs labelled.
- Prevention: validate origin on backend endpoints; label all form controls; test with empty/invalid input.

### Ads.txt protection and advertising integrity
- Root cause: ads.txt is protected; hash must remain 4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA.
- Fix: enforced by tests/ads-txt-protection.test.mjs; absent from every PR diff; repo + live hash verified.
- Prevention: never modify ads.txt; verify hash before and after any change; include in every gate.

### Navigation, internal links and broken URLs
- Root cause: relative hrefs resolved against wrong base in link checks (false positives); /privacy vs /privacy-policy/ path mismatch.
- Fix: site uses /privacy (not /privacy-policy); 0 broken links on sampled pages with correct base resolution.
- Prevention: use final served URL as base when checking links; confirm trust-page paths (/privacy, /terms, /about, /contact) before linking.

### Content quality and AdSense policy compliance
- Root cause: low-value content risk; thin/duplicate pages.
- Fix: 36 pages improved with tool-specific Limitations; functional evidence recorded per tool; no bulk padding.
- Prevention: judge usefulness page-by-page; do not equate page count/tests/merges with AdSense approval; never submit review without owner approval.

## Protected files
- ads.txt SHA-256: 4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA (must never change).
- Canonical companions: AGENTS.md, project.md, README.md, reports/.

## Evidence references
- reports/adsense-low-value-recovery/FINAL-ADSENSE-LOW-VALUE-RECOVERY-REPORT.md (Sections 24–26)
- reports/adsense-low-value-recovery/tool-functional-test-matrix-2026-12-14.csv (242 rows; 40 PASS_VERIFIED after kb-to-mb upgrade)
- reports/adsense-low-value-recovery/content-remediation-implementation-register.csv (210 rows, 36 IMPROVED)
- reports/adsense-low-value-recovery/tool-runtime-browser-smoke-2026-12-14.csv (242 rows)
- tests/ads-txt-protection.test.mjs

## PageSpeed / website-based verification rule (mandatory)

When an assigned task specifies a website-based verification method (e.g. visiting pagespeed.web.dev), do not silently replace it with an API-only check. If one method fails, attempt the explicitly required alternative before reporting the task blocked. Record the exact URLs attempted, dates, error evidence and steps that failed. HTTP 429 from a shared API alone does not count as a failed browser audit.

