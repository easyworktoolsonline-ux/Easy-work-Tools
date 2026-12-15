# FINAL TECHNICAL SEO, SECURITY & PERFORMANCE REPORT — EasyWorkTools.online

**Generated:** 2026-12-15
**Source:** Live PageSpeed Insights (Chrome Profile 28) + GSC + AdSense

## 1. PageSpeed Insights — Mobile (Homepage)

**Tested:** https://easyworktools.online/
**Date:** 15 Dec 2026, 4:34 AM GMT+5
**Lighthouse:** 13.8.0, Emulated Moto G Power, Slow 4G throttling

| Metric | Value | Score |
|--------|-------|-------|
| Performance | — | 100 |
| Accessibility | — | 100 |
| Best Practices | — | 92 |
| SEO | — | 100 |
| FCP | 1.2 s | +10 |
| LCP | 1.2 s | +25 |
| TBT | 0 ms | +30 |
| CLS | 0 | +25 |
| Speed Index | 1.8 s | +10 |

### Field Data (CrUX)
**No Data** — insufficient traffic for Core Web Vitals field reporting.

### Opportunities (Mobile)
| Opportunity | Estimated Savings |
|-------------|-------------------|
| Render-blocking requests | 120 ms |
| Use efficient cache lifetimes | 34 KiB |
| Legacy JavaScript | 10 KiB |

### Diagnostics (Mobile)
| Diagnostic | Detail |
|------------|--------|
| Reduce unused CSS | 18 KiB |
| Reduce unused JavaScript | 176 KiB |
| Avoid enormous network payloads | 2,785 KiB total |
| Avoid non-composited animations | 1 animated element |

### Best Practices Issues (Mobile)
- Browser errors logged to console
- Issues logged in Chrome DevTools Issues panel
- CSP effectiveness against XSS (warning)
- Strong HSTS policy (warning)
- Trusted Types for DOM-based XSS (warning)

### SEO (Mobile)
- All 9 passed audits
- Structured data valid
- 1 additional item to manually check

## 2. PageSpeed Insights — Desktop

Desktop analysis was attempted but PSI consistently ran in mobile emulation mode ("Emulated Moto G Power") despite selecting the Desktop tab. The strategy=desktop URL parameter did not override the emulation.

**Attempted desktop results (mobile emulation):**
| Metric | Value |
|--------|-------|
| Performance | 83 |
| FCP | 3.1 s |
| LCP | 3.1 s |
| TBT | 0 ms |
| CLS | 0.143 |
| Speed Index | 3.1 s |

**Note:** These are mobile emulation results, not true desktop. Desktop-specific testing requires a different approach (e.g., Lighthouse CLI with desktop preset).

## 3. Browser Console & Security Headers (Live Evidence)

### Console Errors (Live)
Only 1 warning found: `Error with Permissions-Policy header: Unrecognized feature: 'browsing-topics'.`

**Fix applied:** Removed `browsing-topics=()` from Permissions-Policy in `_headers`. This eliminates the console warning.

### Security Headers (Live)
| Header | Value | PSI Status |
|--------|-------|------------|
| Strict-Transport-Security | max-age=15552000; includeSubDomains | Warning (recommends 1 year) |
| Content-Security-Policy | Enforced, retains 'unsafe-inline' | Warning (CSP effectiveness) |
| Permissions-Policy | Fixed (removed browsing-topics) | — |
| X-Content-Type-Options | nosniff | Pass |
| X-Frame-Options | DENY | Pass |
| Referrer-Policy | strict-origin-when-cross-origin | Pass |
| Cross-Origin-Opener-Policy | same-origin | Pass |

### HSTS Note
HSTS max-age is 180 days (zone-level setting). The _headers comment documents that raising it is a "deliberate zone-level decision, not a repo edit." No change made. Owner can raise to 31536000 (1 year) via Cloudflare dashboard if desired.

### CSP Note
CSP is enforced (not report-only) with 'unsafe-inline' retained for AdSense and analytics compatibility. Trusted Types not enabled (would break inline handlers). COEP intentionally not set (blocks AdSense iframes). These are documented design decisions, not bugs.

## 4. Asset Payload Analysis

| File | Size | Usage |
|------|------|-------|
| fa-icons.js | 1,791 KB | Only 1 tool page (font-awesome-to-png) |
| heic2any.min.js | 1,320 KB | HEIC converter tool only |
| pdf.worker.min.js | 1,061 KB | PDF tools only |
| pdf-lib.min.js | 512 KB | PDF tools only |
| styles.css | 146 KB | All pages |

**Recommendation:** Lazy-load heavy libraries (heic2any, pdf-lib, pdf.js) only on pages that need them. Tree-shake Font Awesome to only include used icons. These are safe optimizations that preserve functionality.

**Homepage payload:** 2,785 KiB (PSI). Main contributors: AdSense script, app.js, and shared CSS/JS. Unused JS: 176 KiB.

## 5. GSC Technical Data

| Metric | Value |
|--------|-------|
| Indexed pages | 157 |
| Not indexed | 506 |
| Core Web Vitals (Mobile) | No data |
| Core Web Vitals (Desktop) | No data |
| HTTPS pages | 20 with potential issues |
| Total clicks (90d) | 75 |

## 4. Security

| Check | Status |
|-------|--------|
| npm audit | 0 vulnerabilities |
| ads.txt hash | 4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA (protected) |
| CSP | Retains 'unsafe-inline' (trade-off documented) |
| HSTS | Warning in PSI (needs strengthening) |
| Trusted Types | Warning in PSI (not implemented) |

## 5. Verified Performance Issues

1. **Enormous network payloads** (2,785 KiB) — likely from large JavaScript bundles
2. **Unused JavaScript** (176 KiB) — code splitting opportunity
3. **Unused CSS** (18 KiB) — CSS purging opportunity
4. **Render-blocking requests** (120 ms) — critical CSS inlining
5. **Legacy JavaScript** (10 KiB) — modern browser targeting
6. **Cache lifetimes** (34 KiB) — longer cache headers
7. **Non-composited animations** (1 element) — CSS animation optimization
8. **Browser console errors** — needs debugging
9. **HSTS policy** — needs strengthening
10. **CSP 'unsafe-inline'** — documented trade-off

## 6. Recommended Fixes (Priority Order)

1. Reduce JavaScript bundle size (code splitting, tree shaking)
2. Implement proper cache headers for static assets
3. Inline critical CSS, defer non-critical
4. Fix browser console errors
5. Strengthen HSTS policy
6. Consider Trusted Types for XSS mitigation
7. Optimize animations for compositor

## 7. Tested URLs

| URL | Test Type | Result |
|-----|-----------|--------|
| https://easyworktools.online/ | PSI Mobile | Perf 100, A11y 100, BP 92, SEO 100 |
| https://easyworktools.online/ | PSI Desktop (attempted) | Mobile emulation only |
| https://easyworktools.online/ads.txt | Live HTTP check | 200, hash matches |
