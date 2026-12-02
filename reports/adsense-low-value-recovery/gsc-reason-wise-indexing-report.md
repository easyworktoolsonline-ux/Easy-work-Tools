# GSC reason-wise indexing report

- Canonical path: `reports/adsense-low-value-recovery/gsc-reason-wise-indexing-report.md`
- Property: `sc-domain:easyworktools.online`
- Latest audit: 2026-12-03 (supersedes the 2026-11-27 pass, which is preserved in section 10)
- Method: authenticated, read-only Google Search Console UI review plus a live crawl of every sitemap URL, an internal link audit, and source inspection
- Overall status: **PARTIAL** — both repository-side causes are fixed in code; final indexing decisions remain with Google
- Release status: **local commit only** — push blocked by a credential for a different GitHub account (section 9)

This file consolidates the 27 Nov 2026 reason-wise pass and the 29 Nov 2026 GSC status snapshot into one canonical report for GSC indexing. It does not duplicate them; their historical figures are retained in section 10.

---

## 1. Verified current state (3 Dec 2026)

| GSC reason | Count | Class | Owner |
|---|---:|---|---|
| Indexed | 77 | — | — |
| Page with redirect | 54 | D — intentional | Google recrawl |
| Not found (404) | 203 | B — technical | Fixed in code: 201 become 410 after deploy; 2 stay 404 |
| Alternative page with proper canonical tag | 2 | B/D — artifact | Fixed in code (1) / intentional (1) |
| Discovered – currently not indexed | 323 | A/C — platform + content | Google crawl/quality |
| Crawled – currently not indexed | 4 | D — intentional | None |
| **Not indexed total** | **586** | | |

77 indexed + 586 not indexed = **663 URLs** known to the property.

Classification used throughout:

- **A — high-value opportunity**: a real page users want that Google has not indexed.
- **B — technical**: a markup, status-code or discovery defect we control.
- **C — content quality**: the page exists and is technically fine, but Google declined it on quality grounds.
- **D — intentional exclusion**: never force into the index.

The full URL list for every category is stored at
`reports/adsense-low-value-recovery/evidence/gsc-url-lists-2026-12-03.json`
(77 indexed, 54 redirect, 203 not found, 2 alternative-canonical, 323 discovered, 4 crawled). Crawl, link and sitemap evidence is stored at
`reports/adsense-low-value-recovery/evidence/gsc-crawl-and-link-audit-2026-12-03.txt`.

### Before / after

| Metric | Last recorded (27–29 Nov 2026) | 3 Dec 2026 (verified) | Change |
|---|---:|---:|---:|
| Indexed | 69 | 77 | **+8** |
| Not indexed | 594 | 586 | **−8** |
| Page with redirect | 49 (27 Nov table) | 54 | +5 |
| Not found (404) | 203 | 203 | 0 |
| Alternative canonical | 2 | 2 | 0 |
| Discovered – not indexed | 323 | 323 | 0 |
| Crawled – not indexed | 17 (27 Nov table) | 4 | −13 |

The 3 Dec 2026 figures reconcile exactly: 54 + 203 + 2 + 323 + 4 = 586 not indexed, and 69 + 8 = 77 indexed.

Reading of the delta — the 8-URL indexed gain matches the 8 legacy `.html` guides that are indexed but absent from the sitemap, and the 13-URL drop in "crawled – currently not indexed" is consistent with those 8 moving to indexed plus 5 moving to "page with redirect". That reconciliation is an **inference from two snapshots, not a row-level diff**: the 27/29 Nov per-URL lists were never captured, so individual URL movement cannot be proved. What is certain is that no category rose except redirect and none of the site-controlled defects increased.

---

## 2. Sitemap accounting

- `sitemap.xml`: 392 URLs, 392 unique, **Success**, submitted 21 Nov 2026, last read 27 Nov 2026, 0 videos.
- No `.html`, `http://`, `www`, query-string, duplicate, or non-canonical entries.
- No `lastmod`, `changefreq`, or `priority` values. This is deliberate: `scripts/build-indexes.mjs` (lines 1272–1281) documents that file mtime would emit the checkout time as a fake last-modification date. A guessed date is worse than none, so nothing was added.
- 69 sitemap URLs are indexed and the remaining 323 are "discovered – currently not indexed". Those two figures add up to exactly 392, so the sitemap itself is fully accounted for and consistent with the crawl state.

---

## 3. Reason-by-reason analysis

### 3.1 Page with redirect — 54 (class D, intentional)

Composition: 39 legacy `.html` guide URLs (tools 25, blog 10, categories 4), 5 `/`-equivalents (2 `/index.html` variants and 3 `http://`/`www` host roots), and 10 paths under the retired `/tools/pdf-images-converter/*` wildcard. 39 + 5 + 10 = 54.

- Every one resolves with a single redirect to the canonical URL; `_redirects` and the middleware canonical-host rule are working.
- No chain, no loop, no redirect to a 404 was found.
- 10% of Googlebot requests in the last crawl window were 301s. That is the expected cost of retiring `.html` URLs and cannot be removed without keeping the old URLs alive, which is worse.

Action: none. Do not touch. Google will keep these as "page with redirect" indefinitely; that is the correct terminal state, not a defect.

### 3.2 Not found (404) — 203 (class B, fixed in code, not yet deployed)

Shape breakdown: tools 155, categories 36, blog 8, other 4.

- **197 of 203** are one artifact: category links emitted by an older template as a *relative* `categories/<slug>` href from a nested page, producing
  `/tools/<tool>/categories/<slug>/`, `/tools/<slug>/categories/<slug>/`,
  `/categories/<slug>/categories/<slug>/` and `/blog/categories/<slug>/`.
  All were last crawled 21–23 Oct 2026. None is in the sitemap.
- The live site is clean: every sitemap page uses the correct `../../../categories/` form, and the internal link audit found no link to any of these paths.
- **4 of 203** are `/docprops/...` and `/word/...`, i.e. parts of an unzipped Office document requested as if it were a website.
- **2 of 203** are typos of real tools (`/tools/vg-optimizer/`, `/tools/nline-text-case-converter/`) that do not exist in the source and are not linked by any page.

Fix applied: middleware now converts a genuine 404 into 410 Gone for those two permanently dead shapes, so the static handler's 404 no longer stands. 201 of the 203 URLs are affected. The conversion happens **after** the asset server has answered, so `_redirects` rules keep priority — 9 of the "page with redirect" URLs share the nested-category shape but are covered by the `/tools/pdf-images-converter/*` wildcard and still return 301. The two typo URLs are left as 404 on purpose: hardcoding individual typos is brittle and the gain is negligible.

### 3.3 Alternative page with proper canonical tag — 2 (one fixed in code, one intentional)

- `https://easyworktools.online/?q=%7bsearch_term_string%7d` — this is not a page. It is the literal template string from the homepage's `WebSite` → `SearchAction` structured data. The site has **no** URL-parameter search (verified: no `location.search`, `searchParams`, or `?q=` handling anywhere in `assets/`), so the markup advertised a feature that does not exist and Google dutifully tested the placeholder.
  Fix committed (not yet live): the unsupported `potentialAction` is removed from the homepage `WebSite` schema; the `WebSite` entity itself is kept. Google retired the sitelinks search box feature, so nothing visible is lost.
- `https://easyworktools.online/tools/?cat=text` — the tools filter parameter correctly canonicalises to `/tools/`. Intentional, no action.

### 3.4 Discovered – currently not indexed — 323 (class A/C, platform-side)

323 of the 392 sitemap URLs are in this state: 202 tools, 109 blog, 5 categories, 5 root, 1 resources, 1 `/about`.

Everything we control was verified clean on the same day:

- All 392 sitemap URLs return **HTTP 200** with a self-referencing canonical, no `noindex`, no redirect, no title duplicates, and no URL returning under 45 KB of HTML.
- **0 orphaned pages**: every sitemap URL has at least one inbound internal link.
- Indexed sitemap pages average 50.8 inbound links (n=69); discovered sitemap pages average 20.8 (n=322 of the 323 — `/about` was missing from the parsed GSC row list and is excluded from that average). That gap is the strongest measurable correlate of the split.

Two genuine, non-technical observations, recorded rather than "fixed":

1. **Link equity is concentrated.** Only 18 of the 69 indexed sitemap pages link to any guide at all. As a result, only 22 of the 129 guides receive a link from an indexed page; 107 guides get none (91 of the 108 not-indexed guides). `/blog/` links all 129 guides, but `/blog/` itself is "discovered – currently not indexed", so its links may not pass authority. Adding a visible "latest guides" strip to an indexed page would improve the crawl path, but it is a layout change on the most important page and was not made without owner approval.
2. **Six near-duplicate converter pages.** HEIC/JPG/PNG/WebP → AVIF and JPG/PNG → SVG score 0.72–0.82 Jaccard similarity on 8-word shingles, by far the highest in the site (the next highest pair is 0.36). These are the pages most likely to be judged duplicate rather than merely un-crawled. Rewriting them is a content decision, not a technical fix.

This reason is Google's crawl-demand and quality judgement. Repository edits cannot force it; claiming otherwise would be false.

### 3.5 Crawled – currently not indexed — 4 (class D, intentional)

`/llms.txt`, `/sitemap.xml`, `/ai-catalog.json`, `/assets/favicon.ico`. None is an HTML page, all are intentionally public, and none should be indexed. `llms.txt` and `ai-catalog.json` exist for AI crawlers; blocking them in `robots.txt` would defeat their purpose. No action.

### 3.6 The 77 indexed URLs

69 sitemap URLs plus 8 legacy `.html` guides that are not in the sitemap and now 308-redirect to clean URLs (`/blog/landing-page-copy-generator.html`, `translate.html`, `business-slogan-generator.html`, `blog-post-generator.html`, `ai-rephraser.html`, `explain-it.html`, `tiktok-script-writer.html`, `title-rewriter.html`). Google is consolidating them onto the clean URLs; the clean equivalents are the ones in the sitemap, so this needs no action.

---

## 4. Crawl statistics (GSC, window ending 29 Nov 2026)

| Metric | Value |
|---|---|
| Total requests | 2,218 apex + 86 `www` |
| Responses | 71% OK, 19% 404, 10% 301 |
| Purpose | 75% refresh, 25% discovery |
| File types | 35% HTML, 16% JSON, 14% JS, 10% other, 4% image |
| Crawler | 61% Googlebot smartphone, 33% page resource, 4% image, 2% desktop |

Interpretation: roughly one in five Googlebot requests was being spent on a dead URL. That is the concrete cost the 410 change targets. The 16% JSON share is the manifests plus `ai-catalog.json`, which the site genuinely consumes at runtime; suppressing it would trade a small crawl saving for broken search and advertised indexes, so it was left alone.

---

## 5. Changes implemented

| File | Change | Why |
|---|---|---|
| `functions/_middleware.js` | New `isDeadCrawlPath()` check that turns a genuine 404 into 410 for nested `categories` segments and for `/docprops/`, `/word/`; applied only after `next()`, so `_redirects` wildcards still win | 201 of 203 not-found URLs are permanently dead and Google keeps retrying them |
| `index.html` | Removed `potentialAction`/`SearchAction` from the `WebSite` JSON-LD | Advertised a `?q=` search that does not exist and produced the placeholder alternative-canonical URL |
| `tests/security-remediation.test.mjs` | Two regression tests: after a real 404 the dead shapes return 410 with `X-Robots-Tag: noindex` while `/`, `/categories/text/` and a real tool page stay 200; a `_redirects` wildcard path such as `/tools/pdf-images-converter/categories/pdf/` keeps its 301; homepage schema declares no `SearchAction` | Prevents silent regression of both fixes |

Explicitly **not** changed, with reasons:

- **Sitemap `lastmod`** — deliberately omitted; see section 2.
- **`robots.txt`, `_headers`, `_redirects`, `ads.txt`, AdSense, DNS, Cloudflare** — untouched. `ads.txt` SHA-256 re-verified as `4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA`.
- **The two typo 404s** — not hardcoded; brittle and negligible.
- **Homepage guide links and the six similar converter pages** — owner decisions; see section 7.
- **Indexing API** — not used. It is not supported for ordinary pages, and no URL submission was made in this pass.

---

## 6. Quality gate evidence

| Gate | Result | Evidence |
|---|---|---|
| Functionality | Pass | 410 applies only when the asset server answers 404, so real pages and `_redirects` wildcards keep their behaviour; both paths are asserted in tests |
| Security | Pass | No new input surface; uses the existing decoded, normalised path; no secret, CSP, rate-limit or Turnstile change |
| Privacy | Pass | No data collection change |
| Content quality / AdSense | Pass (no change to content or ad slots) | AdSlot architecture untouched |
| Technical SEO | Pass | One inaccurate structured-data claim removed; no URL, canonical, robots or sitemap change |
| Indexing / canonical behaviour | Pass | 392/392 sitemap URLs still 200 with self-canonicals; the middleware turns only a real 404 on a dead shape into 410 (unit-tested, not deployed) |
| Performance / CWV | Pass | Middleware adds one segment scan only when the response is already a 404; no client JS, CSS or layout change |
| Accessibility | Pass | No UI change |
| Mobile | Pass | No UI change |
| Error handling | Pass | 410 responses reuse the existing plain-text, `no-store`, `noindex` response |
| Testing | Pass | `node --test tests/` → 60 pass, 0 fail; `git diff --check` clean |
| File-processing safety | Not applicable | No upload or parsing path touched |
| Dependencies | Pass | None added |
| Existing protections | Pass | `functions/` and `reports/` handling, dotfile blocking and traversal normalisation unchanged and still tested |
| Navigation / internal links | Pass | No navigation change; internal link audit unchanged at 1 known Cloudflare email-obfuscation artifact |

Verification honestly not performed: a deployed-environment check of the new 410 behaviour. It needs a deploy, and this pass is not authorised to deploy. The behaviour is covered by unit tests that call the middleware directly and by the deployed-path inventory check (0 of 392 sitemap URLs, 0 real repository pages match the dead-path matcher).

---

## 7. Remaining issues and owner decisions

| # | Issue | Class | Risk if unaddressed | Decision needed |
|---|---|---|---|---|
| 1 | 323 sitemap URLs remain "discovered – not indexed" | A/C | Slow indexing; no technical defect left | None for code; needs time and, optionally, content work |
| 2 | 91 of the 108 not-indexed guides (107 of 129 overall) have no inbound link from an indexed page | A | Slower discovery of new guides | Owner: approve a small "latest guides" block on the homepage or `/tools/` |
| 3 | 6 near-duplicate AVIF/SVG converter pages (0.72–0.82 similarity) | C | Lowest-quality signal in the site; also an AdSense low-value risk | Owner: rewrite, merge, or leave |
| 4 | 2 typo 404s remain | D | Negligible | None |
| 5 | 8 legacy `.html` URLs still indexed | D | Self-resolving as Google consolidates | None |
| 6 | Push/PR blocked by credential for account `globecareeronline` | — | Change cannot be reviewed or merged | Owner: re-authenticate as `easyworktoolsonline-ux` |

---

## 8. Next steps

1. Owner re-authenticates Git for `easyworktoolsonline-ux`, then the branch is pushed and the PR opened (section 9).
2. After merge **and an authorised deploy**, confirm with `curl -I` that a nested-category URL returns 410 and a real page still returns 200.
3. Wait for the next GSC crawl-stats refresh and check that the 404 share falls from 19% toward the residual typo traffic.
4. Re-read Pages in 3–4 weeks; the expected outcome is more of the 323 discovered URLs moving to indexed as crawl demand shifts, not a step change.
5. Optional, only with owner approval: submit indexing for a small, high-value, non-duplicate set (for example `/tools/pdf-merge/`, `/tools/pdf-compressor/`, `/tools/qr-code-generator/`, `/tools/json-formatter/`, `/tools/jwt-decoder/`), spaced out, and never repeated. No submission has been made so far.

---

## 9. Release status

- Branch: `feature/gsc-index-coverage-410-and-schema`
- Local commits on this branch:
  - `eabae6e` — `fix(indexing): answer 410 for dead crawl paths and drop placeholder SearchAction` (middleware, homepage schema, tests)
  - `391d6ad` — `refine(indexing): only convert a real 404 to 410 so redirects keep priority` (middleware, tests)
  - a documentation commit on the same branch that adds this report revision and the three `2026-12-03` evidence files
- Not pushed, not merged, not deployed.
- Blocker: `git push` fails with `403` and `Permission to easyworktoolsonline-ux/Easy-work-Tools.git denied to globecareeronline`. Git authenticates as the `globecareeronline` account, which has no write access to this repository, so the push cannot be completed without owner action. No attempt was made to use or expose that account's credentials beyond the error Git itself returned, and no force-push or history rewrite was attempted.
- Consequence: no PR URL exists yet. The PR body, title and changed-file list are ready and will be created immediately after the credential is corrected.

Once push succeeds:

- Title: `fix(indexing): answer 410 for dead crawl paths and drop placeholder SearchAction`
- Changed files: `functions/_middleware.js`, `index.html`, `tests/security-remediation.test.mjs`, `reports/adsense-low-value-recovery/gsc-reason-wise-indexing-report.md`, and the three new `reports/adsense-low-value-recovery/evidence/*-2026-12-03.*` files.

---

## 10. Historical record (preserved)

### 10.1 27 Nov 2026 pass

Counts then recorded from `gsc-page-indexing-status.csv`: 594 not indexed, 69 indexed.

| Reason | GSC count | Assessment then | FinalStatus then |
|---|---:|---|---|
| Page with redirect | 49 | Legacy scheme/host/`index.html` variants and old nested paths; no local redirect defect established | DONE |
| Not found (404) | 203 | Malformed nested-category/tool URLs, last crawled 23 Oct 2026; no internal source link found in that pass | DONE |
| Alternative page with proper canonical | 2 | `?q={search_term_string}` treated as a browser search template; `/tools/?cat=text` canonicalises correctly | DONE |
| Discovered – currently not indexed | 323 | Platform discovery/crawl queue; not a local markup defect | PARTIAL |
| Crawled – currently not indexed | 17 | Platform quality/selection state | PARTIAL |

That pass recorded representative examples in `evidence/gsc-reason-examples-2026-11-27.json` and concluded that the three website-side reasons needed no local repair. The 3 Dec 2026 pass confirms the two Google-system reasons are still Google's call, but it **did** identify a local cause for one of the "website-side" items: the `SearchAction` placeholder was our own markup, not an external browser artefact. That correction is the main substantive change in this revision.

### 10.2 29 Nov 2026 snapshot

`reports/reassessment/GSC-UPDATED-STATUS.md` recorded 69 indexed / 594 not indexed with the same 323 discovered figure, plus performance totals (3 months: 54 clicks, 1.86k impressions, 2.9% CTR, position 34). Those performance numbers are outside the scope of this indexing report and are not restated here; only the indexing counts are superseded by section 1.

### 10.3 Superseded wording

The 27 Nov conclusion "no authorized local repair was required" is superseded for two items: the 410 handling of dead crawl paths and the removal of the unsupported `SearchAction`. Every other conclusion from that pass still holds.
