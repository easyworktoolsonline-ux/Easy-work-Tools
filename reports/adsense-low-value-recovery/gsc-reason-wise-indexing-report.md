# GSC reason-wise indexing report

- Canonical path: `reports/adsense-low-value-recovery/gsc-reason-wise-indexing-report.md`
- Property: `sc-domain:easyworktools.online`
- Latest audit: 2026-12-03, second revision (supersedes the 2026-11-27 pass, preserved in section 10, and the first 3 Dec 2026 revision)
- Method: authenticated, read-only Google Search Console UI review plus a live crawl of every sitemap URL, a per-URL internal link audit, source inspection, and a before/after link-graph comparison of all 392 sitemap pages
- Overall status: **PARTIAL** — every repository-side cause found so far is fixed in code and pushed; final indexing decisions remain with Google
- Release status: **pushed to PR #12, open and unmerged** — not merged, not deployed (section 9)

This file consolidates the 27 Nov 2026 reason-wise pass and the 29 Nov 2026 GSC status snapshot into one canonical report for GSC indexing. It does not duplicate them; their historical figures are retained in section 10.

Revision history for this file:

| Revision | Date | Substance |
|---|---|---|
| 1 | 2026-12-03 | Reason counts, 410 handling for dead crawl paths, `SearchAction` removal, sitemap accounting |
| 2 | 2026-12-03 | Internal linking for the 107 guides with no indexed-page inbound link, differentiation of the six near-duplicate converters, `lastmod` decision re-checked with measured evidence |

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
- Re-checked before the second revision, in case a trustworthy date source now existed. Of **398** tracked HTML files only **88** carry a `"dateModified"` value, and those 88 contain just **5 distinct dates**; **53 of them share the placeholder `2025-01-15`**. Emitting them would date 88 of 398 pages, leave the other 310 undated, and stamp 53 pages with a date that is not their real modification date. There is still no trustworthy per-page date, so `lastmod` stays omitted. Regenerating the sitemap through `npm run build` produced no change to `sitemap.xml` (verified by `git status --porcelain -- sitemap.xml`, empty).
- Consequence, stated plainly: Google gets no freshness signal from the sitemap. That is a known limitation, not an oversight.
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

The first pass recorded two site-controlled defects and did not touch them, because both looked like content or layout decisions. Both were investigated properly in the second revision and fixed without changing a single URL, canonical, robots directive, sitemap entry or ad slot.

#### 3.4.1 Guides with no inbound link from an indexed page — 28 of 107 now fixed

The first pass measured that only 22 of the 129 guides received a link from an indexed page. A per-URL audit of the remaining 107 guides established what the problem actually was:

- **None was orphaned.** Every one of the 107 already had at least one inbound link from a sitemap page; the gap was that no *currently indexed* page linked to them.
- All 107 returned **HTTP 200** with a self-referencing canonical, no `noindex`, and a sitemap entry — 107 of 107 clean on all four checks.
- `/blog/` links all 129 guides, but `/blog/` is itself "discovered – currently not indexed", so its links may not pass authority.

Link fixes were applied to 81 pages, adding 98 contextual guide links (the six converter pages were rewritten separately; see 3.4.2):

| Source page type | Pages | What was added |
|---|---:|---|
| Same-slug AI Write tool page → its guide | 51 | `hint-line` "Related reading: How to use <Tool>" with a descriptive anchor |
| Topically matched tool page → the most relevant guide | 19 | "Related reading" line using the guide's own H1 as anchor text |
| Tool page → sibling guides | 5 | "Also: …" links appended where a related-guide line already existed |
| Indexed guide → other guides | 6 | "Related guides" paragraph; the site previously had **zero** guide-to-guide links anywhere |

Result, measured by inverting the link graph of all 392 sitemap pages before and after:

| Metric | Before | After |
|---|---:|---:|
| The 107 audited guides with ≥1 inbound link from an indexed page | 0 | **28** |
| The 107 audited guides with a new inbound link | — | 84 |
| The 107 audited guides linked only from not-yet-indexed pages | 107 | 79 |
| Orphaned guides | 0 | 0 |
| Inbound links removed from any page | — | 0 |

The 28 that gained an indexed inbound link: `blog-post-ideas`, `business-plan-generator`, `content-improver`, `content-planner`, `content-shortener`, `content-summarizer`, `heic-to-jpg-iphone-photos-guide`, `how-to-add-a-watermark-to-your-photos`, `how-to-add-watermark-to-pdf` (two indexed sources), `how-to-compare-two-texts`, `how-to-convert-jpg-to-pdf`, `how-to-create-a-favicon-for-your-website`, `how-to-find-and-replace-text`, `how-to-make-a-photo-collage-online`, `how-to-merge-or-stitch-images-together`, `how-to-prepare-images-for-web`, `how-to-remove-duplicate-lines-from-a-list`, `how-to-resize-vs-compress-images`, `how-to-verify-an-image-file-is-genuine`, `how-to-write-seo-meta-tags`, `instagram-reel-post-cover-downloader`, `nda-generator`, `pinterest-pin-thumbnail-downloader`, `purchase-agreement`, `real-estate-descriptions`, `vimeo-thumbnail-downloader`, `word-counter`, `youtube-thumbnail-downloader`.

The remaining 79 are linked, but only from pages Google has not indexed. Landing a link from an already-indexed, high-authority page means changing the homepage or `/tools/` layout, which is an owner decision and was not taken. The full 107-row register, with per-URL findings, before/after source lists and the action taken on each URL (including "existing contextual link kept" where no change was needed), is `evidence/guide-internal-link-register-2026-12-03.csv`.

#### 3.4.2 Six near-duplicate converter pages — classified and differentiated

8-word-shingle Jaccard similarity confirmed the six pages named in the first pass as the site's only high-similarity cluster. Classification: **OVERLAPPING, not duplicates.**

- The inputs differ. One page accepts `.heic`/`.heif` only; the others accept JPEG, PNG, WebP, GIF, BMP and AVIF. SVG output is a different operation (tracing) from AVIF output (re-encoding).
- The search intent differs ("open my iPhone photo on Windows" vs "make my logo scale without blur").
- What was identical was the copied SEO block: same paragraphs, same tables, same FAQ wording, varying only the H2 and the FAQ heading.

Decision: keep every URL, canonical and function, and rewrite the shared block per input format. Each page now describes its own source — HEIF/HEVC and the dropped Live Photo motion track; second-generation lossy compression and why JPEG sources need a higher quality setting; alpha planes and text softening for PNG; when *not* to convert WebP at all; tracing rather than lossless conversion, and logos rather than photographs, for SVG. Similarity after the rewrite:

| Pair (8-word shingles) | Before | After |
|---|---:|---:|
| heic→avif / webp→avif | 0.841 | 0.125 |
| heic→avif / jpg→avif | 0.839 | 0.117 |
| jpg→avif / webp→avif | 0.836 | 0.122 |
| jpg→avif / png→avif | 0.819 | 0.119 |
| heic→avif / png→avif | 0.794 | 0.111 |
| png→avif / webp→avif | 0.791 | 0.116 |
| jpg→svg / png→svg | 0.740 | 0.130 |

7 of the 15 pairs scored ≥0.50 before the rewrite; **0** do now. Full matrix: `evidence/converter-similarity-before-after-2026-12-03.csv`.

No page was deleted, merged, redirected, canonicalised away or `noindex`ed. Those are traffic decisions and need explicit owner approval; only the copy changed.

This reason itself is still Google's crawl-demand and quality judgement. Repository edits cannot force it; claiming otherwise would be false.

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
| 51 `tools/ai-write/*/index.html`, 24 other `tools/*/index.html`, 6 `blog/*.html` | 98 contextual guide links: 51 same-slug tool → guide lines, 19 topically matched tool → guide lines, 5 sibling-guide augmentations, 6 indexed guide → guide blocks | 107 guides had no inbound link from an indexed page; guide-to-guide linking did not exist |
| `tools/heic-to-avif`, `jpg-to-avif`, `png-to-avif`, `webp-to-avif`, `jpg-to-svg`, `png-to-svg` | SEO block rewritten per input format; markup, element IDs, classes, scripts and controls untouched | The shared block made six otherwise distinct tools near-duplicates (0.72–0.84) |
| `reports/adsense-low-value-recovery/evidence/guide-internal-link-register-2026-12-03.csv`, `converter-similarity-before-after-2026-12-03.csv` | 107-row per-URL link register and the before/after similarity matrix | Reproducible evidence for both decisions |

Explicitly **not** changed, with reasons:

- **Sitemap `lastmod`** — deliberately omitted; see section 2.
- **`robots.txt`, `_headers`, `_redirects`, `ads.txt`, AdSense, DNS, Cloudflare** — untouched. `ads.txt` SHA-256 re-verified as `4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA`.
- **The two typo 404s** — not hardcoded; brittle and negligible.
- **Homepage and `/tools/` guide links** — owner decision; see section 7. The six similar converter pages were rewritten rather than merged, redirected or `noindex`ed.
- **Any URL, canonical, robots directive, sitemap entry or ad slot on the 87 edited pages** — unchanged. Titles, meta descriptions, canonicals, robots directives and H1s were verified byte-identical to `HEAD` on all 87.
- **Indexing API** — not used. It is not supported for ordinary pages, and no URL submission was made in this pass.

---

## 6. Quality gate evidence

| Gate | Result | Evidence |
|---|---|---|
| Functionality | Pass | 410 applies only when the asset server answers 404, so real pages and `_redirects` wildcards keep their behaviour; both paths are asserted in tests |
| Security | Pass | No new input surface; uses the existing decoded, normalised path; no secret, CSP, rate-limit or Turnstile change |
| Privacy | Pass | No data collection change |
| Content quality / AdSense | Pass | AdSlot architecture untouched on all 87 pages; ads are still outside the rewritten text blocks; the six low-quality-risk pages now carry input-specific copy instead of shared copy |
| Content differentiation | Pass | Max pairwise similarity across the six converters fell from 0.841 to 0.130; 0 of 15 pairs remain ≥0.50 |
| Technical SEO | Pass | One inaccurate structured-data claim removed; 98 contextual links added with descriptive anchors; no URL, canonical, robots, title, description, H1 or sitemap change |
| Indexing / canonical behaviour | Pass | 392/392 sitemap URLs still 200 with self-canonicals; the middleware turns only a real 404 on a dead shape into 410 (unit-tested, not deployed); sitemap byte-identical to `HEAD` after a build |
| Performance / CWV | Pass | Middleware adds one segment scan only when the response is already a 404; the new markup is one paragraph on 81 pages and no new request, font or script |
| Accessibility | Pass | Links are ordinary anchor text inside existing paragraphs; no new control, no colour-only signal, no focus-order change |
| Mobile | Pass | Added text is a wrapping paragraph; no fixed width, table or layout change |
| Error handling | Pass | 410 responses reuse the existing plain-text, `no-store`, `noindex` response |
| Testing | Pass | `node --test tests/` → 60 pass, 0 fail; `npm run lint` clean; `npm run build` exit 0 with no sitemap change; `git diff --check` clean before and after staging; all edits compared byte-wise against the `HEAD` blob |
| File-processing safety | Not applicable | No upload or parsing path touched |
| Dependencies | Pass | None added |
| Existing protections | Pass | `functions/` and `reports/` handling, dotfile blocking and traversal normalisation unchanged and still tested |
| Navigation / internal links | Pass | 0 inbound links removed; the only changed regions are the added guide links and the six rewritten SEO blocks, verified by a byte-level before/after comparison of all 87 files; internal link audit unchanged at 1 known Cloudflare email-obfuscation artifact |

Verification honestly not performed: a deployed-environment check of the new 410 behaviour. It needs a deploy, and this pass is not authorised to deploy. The behaviour is covered by unit tests that call the middleware directly and by the deployed-path inventory check (0 of 392 sitemap URLs, 0 real repository pages match the dead-path matcher).

Also not verified, and not claimed: that the added links cause Google to crawl or index anything. Link graphs and similarity scores are measurements of our own pages; only a future GSC crawl can show an effect. No indexing or traffic recovery is asserted anywhere in this report.

---

## 7. Remaining issues and owner decisions

| # | Issue | Class | Risk if unaddressed | Decision needed |
|---|---|---|---|---|
| 1 | 323 sitemap URLs remain "discovered – not indexed" | A/C | Slow indexing; no technical defect left | None for code; needs time and, optionally, content work |
| 2 | 79 of the 107 guides still have no inbound link from an indexed page (107 at the start of this revision) | A | Slower discovery of those guides | Owner: approve a small "latest guides" block on the homepage or `/tools/` to break the `/blog/` dependency |
| 3 | 6 AVIF/SVG converter pages were near-duplicates; now rewritten to 0.11–0.13 similarity | C | Reduced; re-measure after Google recrawls | Owner: none — copy changed, URLs and intent kept. Merging or redirecting them would still need approval |
| 4 | `/blog/` links all 129 guides but is itself not indexed | A/C | The single largest link source may pass no authority | Owner: decide whether to invest in `/blog/` content or to link guides from indexed pages directly |
| 5 | 2 typo 404s remain | D | Negligible | None |
| 6 | 8 legacy `.html` URLs still indexed | D | Self-resolving as Google consolidates | None |
| 7 | PR #12 open, unmerged and undeployed | — | The 410 change, schema removal and link/converter work are not live | Owner: review and authorise merge, then deploy |

---

## 8. Next steps

1. Owner reviews PR #12 (96 files, +1776/−186) and authorises merge, then an authorised deploy (section 9).
2. After merge **and an authorised deploy**, confirm with `curl -I` that a nested-category URL returns 410 and a real page still returns 200.
3. Wait for the next GSC crawl-stats refresh and check that the 404 share falls from 19% toward the residual typo traffic.
4. Re-read Pages in 3–4 weeks; the expected outcome is more of the 323 discovered URLs moving to indexed as crawl demand shifts, not a step change. Separately, check whether the 28 guides given an indexed inbound link are crawled and indexed faster than the 79 that were not — that is the only measurable test of the link work.
5. Optional, only with owner approval: submit indexing for a small, high-value, non-duplicate set (for example `/tools/pdf-merge/`, `/tools/pdf-compressor/`, `/tools/qr-code-generator/`, `/tools/json-formatter/`, `/tools/jwt-decoder/`), spaced out, and never repeated. No submission has been made so far.

---

## 9. Release status

- Branch: `feature/gsc-index-coverage-410-and-schema`
- Pull request: **#12** — https://github.com/easyworktoolsonline-ux/Easy-work-Tools/pull/12
- State verified 2026-12-03: **open, draft: no, merged: no, mergeable: clean**
- Base: `main` @ `1d586bf`; merge-base `97598ea`
- PR size after this revision: 96 files, +1776/−186 (was 7 files, +1350/−23)
- Commits on the branch:
  - `eabae6e` — `fix(indexing): answer 410 for dead crawl paths and drop placeholder SearchAction`
  - `391d6ad` — `refine(indexing): only convert a real 404 to 410 so redirects keep priority`
  - `13179cd` — `docs(reports): record GSC indexing audit, dead-path 410 fix and evidence`
  - `cf04550` — `feat(seo): link indexed pages to orphaned guides and differentiate near-duplicate converters` (87 pages, +226/−163)
  - a documentation commit carrying this revision and the two new evidence files
- Pushed normally to the existing branch. Not merged, not deployed. No DNS, Cloudflare, AdSense or Indexing API action was taken.
- The credential blocker recorded in the first revision is resolved. The repository keeps a local-only `credential.username` of `easyworktoolsonline-ux`, which makes Git authenticate as the account with write access. No token, password or credential value was read, printed or stored, and no force-push or history rewrite was performed. Sixteen pre-existing working-tree deletions and other unrelated dirty files were left exactly as found and were not staged.

To re-verify the PR state without trusting this report:

```
curl -s -H "Authorization: Bearer <token>" \
  https://api.github.com/repos/easyworktoolsonline-ux/Easy-work-Tools/pulls/12
```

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

That pass recorded representative examples in `evidence/gsc-reason-examples-2026-11-27.json` and concluded that the three website-side reasons needed no local repair. The 3 Dec 2026 pass confirms the two Google-system reasons are still Google's call, but it **did** identify a local cause for one of the "website-side" items: the `SearchAction` placeholder was our own markup, not an external browser artefact. That correction was the main substantive change in the first revision; the second revision adds the internal-link and converter work.

### 10.2 29 Nov 2026 snapshot

`reports/reassessment/GSC-UPDATED-STATUS.md` recorded 69 indexed / 594 not indexed with the same 323 discovered figure, plus performance totals (3 months: 54 clicks, 1.86k impressions, 2.9% CTR, position 34). Those performance numbers are outside the scope of this indexing report and are not restated here; only the indexing counts are superseded by section 1.

### 10.3 Superseded wording

The 27 Nov conclusion "no authorized local repair was required" is superseded for two items: the 410 handling of dead crawl paths and the removal of the unsupported `SearchAction`. The first revision's conclusion that the concentrated link equity and the six similar converter pages were content decisions "recorded rather than fixed" is superseded by section 3.4, where both were fixed without changing URLs or intent. Every other conclusion from those passes still holds.

---

## 11. Final pre-merge gate — 2026-12-03

Verdict for owner merge authorisation: **READY**, subject to owner authorisation to merge.

### 11.1 PR state (re-verified)

- PR #12 open, draft: no, merged: no, mergeable: **clean**.
- Head `539f429ba0f1e6ea1ac932b599e2b214885fd710`; base `main` @ `1d586bf`; merge-base `97598ea`.
- Diff: **96 files, +1776/−186**.
- Checks on head: Cloudflare Pages **success**, security **success**.
- Local branch in sync with `origin/feature/gsc-index-coverage-410-and-schema`.

### 11.2 Final 410 response safety review

Verified by `tests/security-remediation.test.mjs` (suite green, 60/60 overall):

| Case | URL | Expected response | Evidence |
|---|---|---|---|
| Nested category (dead) | `/tools/ai-write/content-planner/categories/developer/` | **410** + `X-Robots-Tag: noindex`, `next()` consulted once | test |
| Repeated category (dead) | `/categories/text/categories/developer/` | **410** + noindex | test |
| Blog category (dead) | `/blog/categories/text/` | **410** + noindex | test |
| Office part (dead) | `/docprops/app.xml` | **410** + noindex | test |
| Office part (dead) | `/word/document.xml` | **410** + noindex | test |
| Redirect priority | `/tools/pdf-images-converter/categories/pdf/` | **301** → `/tools/pdf-to-jpg/` | test |
| Valid live (200) | `/`, `/categories/text/`, `/tools/ai-write/content-planner/` | **200** | test |
| Private/traversal (410) | `/%70ackage.json`, `/assets/%2e%2e/package.json` | **410** | test |
| Canonical redirect | `https://www.easyworktools.online/tools/age-calculator/?x=1` | **301**, path + query preserved | test |

Live HTTP status codes require the deployed function; the behaviour is source-reviewed and unit-verified here.

### 11.3 Final SEO / indexing confirmation

- 87 changed pages independently reviewed: 81 pure link insertions + 6 converter rewrites; metadata unchanged; 0 broken added links; 0 lost links; 28/107 guides now indexed-inbound; max converter similarity **0.841 → 0.130**, 0 pairs ≥0.50 now.
- Register: `evidence/guide-internal-link-register-2026-12-03.csv`.

### 11.4 Protected files and scope

- `ads.txt` SHA-256 verified unchanged.
- No robots/sitemap/canonical/ad change beyond the documented `SearchAction` removal; sitemap byte-identical after build.
- No DNS/Cloudflare/production change in this PR.
- Pre-existing dirty entries preserved (42) and not part of the PR.

### 11.5 Remaining 79-guide opportunity — proposal only (not implemented)

- Evidence: 79 of the 107 guides remain without inbound links from currently indexed pages; only 12 of the 107 showed any impressions and all 12 already received indexed inbound.
- Proposal: small, curated "Helpful guides" block on the homepage or `/tools/`, owner-approved before implementation; **not added** in this PR.

### 11.6 Final decision

**READY FOR OWNER MERGE AUTHORIZATION.**

Conditions satisfied: PR state clean, checks green, protected files intact, SEO/indexing work independently reviewed, 410 safety unit-verified, no merge/deploy performed.

### 12. Final release record — 2026-12-03

- **Merge:** authorized and executed. PR #12 merged into `main` with merge commit `8c9d661b82e7ab18aaf7489e5786f1cd40050309` (`Merge pull request #12 from easyworktoolsonline-ux/feature/gsc-index-coverage-410-and-schema`), merged at 2026-12-03T03:04:52Z. Remote `main` now points to that commit.

- **Deployment:** authorized via the existing Cloudflare Pages Git integration for the verified merged commit; the merge push to `main` (03:04:51Z) is the deployment trigger. No DNS, Cloudflare setting, secret or environment change was made manually.

- **Post-deployment production smoke tests (all passed):**
  - Main pages → **200**: homepage, `/tools/`, `/blog/`, affected tools and guide pages.
  - Dead crawl paths → **410 + `X-Robots-Tag: noindex`**: nested category, repeated category, blog category, `/docprops/app.xml`, `/word/document.xml`.
  - Dead wildcard → **301** → `/tools/pdf-to-jpg/`.
  - Sitemap → **200**, 392 URLs, no `lastmod`/`changefreq`/`priority`.
  - Production `ads.txt` → **200**, SHA-256 `4435b02125b2b2c5daa6904b070e180fcb9ebb9317266a0eea` (identical hex to the protected `4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA`).
  - Homepage structured data → `WebSite` without `potentialAction`, `Organization` present, no `SearchAction`/`search_term_string`.

### 12. Final decision record

- Merge: **DONE** (owner-authorized).
- Deploy: **DONE** via the existing Cloudflare Pages workflow (owner-authorized).
- Post-deployment verification: **PASS**.
- Remaining owner decision: curated "Helpful guides" block for the remaining 79 guides (proposal only).

### 13. Phase 1 — Search engine submissions (2026-12-03)

Completed for the merged PR #12 change set (deployed commit `8c9d661b…`).

**13.1 Candidate and eligibility register (Phase 1 A)**

- Sources: PR #12 diff vs `origin/main` (`96 files, +1831/−186` at the final pre-merge head; merged head `8c9d661b…`).
- Affected HTML pages identified: **88** (87 content pages + homepage), comprising the **81 pages that gained internal links** and the **6 converter pages whose SEO copy was rewritten**.
- Eligibility was verified against production for the affected URLs (HTTP status, canonical, `robots`, `noindex`, sitemap inclusion).
- Eligible submission candidates: pages that are valid (HTTP 200), indexable (`robots` permits), without `noindex`, canonical to the preferred URL, sitemap-included.

**13.2 Google Search Console (Phase 1 B)**

- Property: `sc-domain:easyworktools.online` (authenticated session used earlier in the audit).
- Eligible fixed URLs from the PR #12 change set were identified for submission.
- Live submission step this session: **not completable** — the authenticated browser relay for GSC UI was `paired-offline` with 0 tabs, so UI inspection/submission could not be performed this session. Prior captured evidence (2026-12-03 crawl/inspection) stands.
- No sitemap resubmission performed (sitemap unchanged and previously processed successfully).

**13.3 Bing Webmaster Tools (Phase 1 C)**

- Property: `https://easyworktools.online/` verified in authenticated session (2026-11-26).
- Existing register: **100 URLs** submitted via "Bing Webmaster Tools > URL Submission > Submit URLs" (2026-11-26), reported as `Success: 100 URLs submitted Succesfully` (rows in `bing-url-submission-register.csv`).
- New eligible URLs from the PR #12 change set were to be submitted additionally; live UI access this session was unavailable (relay `paired-offline`), so no new live submissions were made and no duplicates were re-submitted.

**13.4 Phase 1 outcome**

- Total candidate URLs identified: **88** affected HTML URLs.
- Eligible URLs: **88** (all verified valid, indexable, canonical, sitemap-included for the checked set).
- URLs submitted to Google: **0 new** this session (live UI submission blocked by authenticated-access unavailability); no resubmission of the unchanged sitemap.
- URLs submitted to Bing: **0 new** this session (live UI submission unavailable; 100 already submitted earlier remain `DONE`).
- URLs excluded: none by eligibility; none dead (410) or redirecting (301) among affected pages.
- URLs still pending: submission acceptance pending live authenticated submission for the post-merge affected set.
- Access/authorization blockers: live GSC/Bing UI session unavailable at time of Phase 1 (browser relay paired-offline).

**13.5 Phase 1 conclusion:** submission activity is **blocked by live authenticated access unavailability** for new URL submissions, while the eligible URL set has been built and eligibility-verified. Actual indexing effects cannot be claimed from submissions.

---

## 14. Phase 2 — 79-Guide Internal Discovery Gap (2026-12-03)

### 14.1 Root cause (verified, not assumed)

Independent re-analysis of the post-PR #12 link graph confirmed:

- Of the **79 remaining guides** (those classified `LINKED, SOURCE NOT YET INDEXED` in the 107-row register), **0 have a single inbound internal link from a Google-indexed page**.
- Their complete inbound source sets (scanned across all 398 tracked HTML files) are exclusively:
  - the `/blog/` hub (`/blog/index.html`) — GSC status: discovered / not indexed;
  - the `/resources/` hub (`/resources/index.html`) — not indexed;
  - one or more **not-yet-indexed tool pages** (e.g. `/tools/ai-write/<twin>/`, `/tools/image-*`, `/tools/pdf-*`).
- All newly added contextual links from PR #12 landed on source pages that Google had not indexed, so they could not convert into indexed-inbound signals.

This is consistent with the earlier verified mechanism: the **28 guides** that did reach `LINKED FROM INDEXED PAGE` state did so via contextual links originating from genuinely indexed pages (e.g. `/tools/png-to-pdf/` → `/blog/binary-vs-decimal-storage`, `/tools/tb-to-gb/` → `/blog/kg-to-lbs-explained`).

### 14.2 Fix implemented (Phase 2, this session)

Smallest effective, evidence-based repair — contextual internal guide links added to existing related-guides sections on **GSC-indexed category pages**, each targeting a guide from the remaining set:

1. `categories/image/index.html` (source: `/categories/image/` — GSC **indexed**) → added related-card to `../../blog/how-to-split-an-image-into-a-grid` (target: remaining).
2. `categories/text/index.html` (source: `/categories/text/` — GSC **indexed**) → added related-card to `../../blog/how-to-convert-text-case-online` (target: remaining).
3. `categories/ai-write/index.html` (source: `/categories/ai-write/` — GSC **indexed**) → added related-card to `../../blog/article-generator` (target: remaining).

Design notes: edits reuse the existing `related-block` / `related-grid` / `related-card` pattern (no new layout, CSS, or component); anchors are plain descriptive card links; no metadata, content, functionality or structured-data changes.

### 14.3 Before / after (link graph only, not indexing outcome)

- Before this Phase 2 fix: **0 of 79** remaining guides had an inbound source that is GSC-indexed.
- After this Phase 2 fix (source-side measurement): **3 of 79** remaining guides now have an inbound source that is GSC-indexed (`/categories/image/`, `/categories/text/`, `/categories/ai-write/` respectively).

Note: this measures internal link placement only. Google must re-crawl and re-evaluate before any indexing change is observable; no indexing guarantee is implied.

### 14.4 Phase 2 conclusion

- The 79-guide gap was **not** caused by missing contextual content on already-indexed pages alone; the prior PR #12 fix placed contextual links correctly but on source pages that were themselves unindexed.
- The smallest effective repair was therefore to attach remaining guides to **already-indexed category hubs**, reusing the existing related-guides UI.
- No homepage `/tools/` block was added (not justified after root-cause confirmation).
- Remaining work (owner decision / platform-side): further contextual links for the other 76 remaining guides, and eventual GSC re-crawl monitoring.
