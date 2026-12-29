Published summary. Raw exports, query data, logs and browser test artifacts referenced below are retained in the private local archive.

# EasyWorkTools.online | Search Console audit
28 December 2026 | Domain property easyworktools.online | Read-only Search Console session

## What matters
The all-known report includes outdated routes, aliases, and non-page resources. The submitted-only report is the better starting point for site content. On 25 December Google reported 250 indexed and 142 excluded out of 392 submitted pages (63.78% indexed). On 12 December it reported 160 indexed and 232 excluded with the same total. The 90-page rise is a net change, not proof that any one fix caused it.

Google reported sitemap.xml as Success, submitted 21 November and last read 20 December, with 392 pages and zero videos. The public XML saved on 28 December contains 400 unique addresses matching the local sitemap. No sitemap or property was added, resubmitted or altered in Search Console. No validation or indexing requests were made.

## All known URLs
| Google status | Count | Interpretation |
|---|---:|---|
| Indexed | 254 | Includes 250 submitted and four outside the submitted set at report time. |
| Discovered, currently not indexed | 142 | All 142 were in the submitted report. No crawl date in this export. The 1970 date in downloaded rows means unavailable. |
| Not found | 207 | 198 malformed nested category paths, four Office document paths, two truncated tool slugs, /blog/cookies, /new-page and /g,. No current sitemap entries. |
| Redirect | 112 | 99 contain .html. No current sitemap entries. Redirect sources generally do not need indexing. |
| Alternative with proper canonical | 3 | Two filtered tool lists and a search placeholder. Leave the canonical parent pages indexable. |
| Crawled, currently not indexed | 4 | llms.txt, sitemap.xml, ai-catalog.json and favicon.ico. These are resources rather than articles or tools. |

The 207 historical misses include 203 with October dates. The tested /tools/categories/image/ now returns 410. Both truncated tool paths return 301 to working tools. One sample does not establish the current status of all historical 404s. The all-known report shows failed validation for the 404, redirect, alternative and crawled groups, with discovery started. The submitted filter separately showed Not Started for discovery. A failed historical validation is not a sitewide penalty.

## Current sitemap compared to the older export
252 exact matches to the indexed list, 142 exact matches to discovery and six absent. The absent pages are PDF Editor, PDF Protect, PDF Unlock, TIFF to PDF and the guides for BMP to PDF and protecting PDFs. All six responded 200. Two exported indexed paths are outside the current sitemap. /blog/real-estate-descriptions.html now returns 308 to its clean address. /tools/pdf-edit/ returns 404 as previously requested. Its direct successor /tools/pdf-editor/ responds 200. A future 301 to the successor would change the explicit 404 requirement, so it was not applied.

## Discovered pages
121 tools (including 29 under ai-write), 17 guides and four category pages (PDF, developer, SEO and video-audio). All 142 returned HTTP 200 with self-referencing canonicals, index-allowing meta tags and no X-Robots-Tag restriction in the sampled client. Public robots.txt did not block these paths. All had at least three distinct static internal referring pages in the local scan before fixes. Having a link is different from having prominent editorial links. The four categories each had 399 referring pages. Google has not stated a per-URL reason for its crawl scheduling. These checks do not prove that every Googlebot visit succeeds.

## Individual inspections on 28 December
* PDF Merge had already advanced to Crawled, currently not indexed. Googlebot smartphone fetched it successfully on 28 December at 08:46:34. Its sitemap field showed a temporary processing error, while the sitemap overview reported success. No evidence of a sitewide sitemap failure.
* PDF category remained discovered with no crawl date. Google showed sitemap.xml and /index.html as discovery sources.
* The content-shortener guide returned URL unknown to Google in inspection despite its appearance in the older discovery export. Keep both observations separate.
* PDF Editor was unknown to Google. It was absent from the older export.

## Local changes and outstanding work
The repairs file maps nine broken relative Cookies links and two nonexistent speed converter destinations. The build now normalizes cookie links. Six exact legacy cookie paths have permanent redirects in _redirects. Two invalid converter links were replaced with worked conversion arithmetic. Three existing guides gained contextual links from their matching tools. The static href scan across 400 sitemap pages found no remaining internal HTML destinations outside the sitemap, excluding the intentional security.txt link. This is a local link check, not a production deployment.

Three guide bodies were rewritten with worked examples. Original static main-text overlap with the corresponding tools fell from 90.0% to 29.2% for Content Shortener, 89.6% to 31.0% for Press Release Generator and 86.8% to 32.3% for Podcast Script Writer. The comparison measures the fraction of distinct six-word sequences in the smaller set shared with the other page, ignoring short samples and common navigation. This is an editorial heuristic, not a Google score. 53 pairs originally exceeded 80%, 23 had both pages indexed. Fifty pairs remain to review, 27 with one URL in the discovery group. Give each guide a distinct reader task, worked example and independent checks. Do not mass-delete or noindex these pages from this metric. The AdSense account notice was not reviewed in this session. Search Console cannot identify a specific AdSense rejection cause.

## Web performance, 27 September to 26 December 2026
91 clicks from 10,550 impressions, calculated CTR 0.86%, reported average position 47.8. Desktop 74 clicks / 7,041 impressions, mobile 17 / 3,488, tablet 0 / 21. Homepage row 73 clicks. Page rows include 189 URLs and query export includes 1,000 rows. None of the 142 exact discovery URLs appeared in the page rows. Page- and property-level aggregates can differ. Use the Chart file for the overall totals.

## Verification and follow-up
Build and lint passed for routing and link changes. After the three editorial revisions, all 117 tests passed and validation had zero errors and 65 warnings. No deployment or indexing guarantee. After release, verify the six redirects and the new links on production. Recheck the sitemap read date, submitted counts and the four sample inspections once Google refreshes. Prioritize the 27 remaining overlapping pairs with a discovery exclusion. Check AdSense's exact current notice separately before any review request.

## Files
Nine original ZIPs with 33 extracted CSVs are in the overview, submitted, indexed, discovered, crawled, canonical, redirect, 404 and performance directories. all-urls.csv joins 722 known URLs and six additional sitemap URLs. discovered-142.csv is the priority list. live-checks.csv and target-checks.csv are public fetches before local repairs. url-inspections-28-dec.csv contains transcribed inspection observations. review-53-pairs.csv compares original and local editorial content. Analytics exports and reports are outside both website repositories.

Google references: https://support.google.com/webmasters/answer/7440203 | https://developers.google.com/search/docs/crawling-indexing/links-crawlable | https://support.google.com/adsense/answer/9724
