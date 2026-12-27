# Phase 3: Prioritized Improvement Register

## Tool Pages (242) - All GOLD (17-20/20)
**Status**: No action needed. All 242 tool pages meet gold standard.

## Blog Pages (129) - Classification

| Tier | Count | Pages | Primary Gap |
|------|-------|-------|-------------|
| **P1 - FAQ Schema Sync** | 102 | 80 tool-help (10/11) + 22 how-to (14/15) | FAQPage schema has 1-2 questions vs 5-7 visible |
| **P1 - How-to Metadata** | 27 | 27 how-to INVESTIGATE (12/15) | Missing datePublished, dateModified, RelatedGuides/Eyebrow |
| **P2 - Tool-Help Enhancement** | 80 | 80 tool-help pages | Add Eyebrow, datePublished/dateModified, RelatedGuides |

---

## P1: FAQ Schema Synchronization (102 pages)
**Impact**: High - Structured data completeness for rich snippets
**Effort**: Low - Automated sync of visible FAQ to JSON-LD
**Risk**: Very low - Only adds schema, no visible content changes

### Tool-Help Pages (80) - 10/11 score, missing FAQ>=3
All 80 tool-help pages have visible FAQ with 5-7 questions (`<dl><dt><dd>`) but FAQPage schema only has 1-2 entries.

### How-to Guides (22) - 14/15 score, missing FAQ>=3  
These have visible FAQ with 5-7 questions but schema only has partial coverage.

---

## P1: How-to Guide Metadata Completion (27 pages)
**Impact**: High - Article freshness signals, better categorization
**Effort**: Medium - Requires valid dates and cross-links
**Risk**: Low - Metadata only

### Missing Criteria (3 each):
1. `datePublished` - Not in BlogPosting schema
2. `dateModified` - Not in BlogPosting schema  
3. `RelatedGuides` contextual links OR `Eyebrow` category label

### Pages (27):
- how-to-add-a-watermark-to-your-photos.html
- how-to-add-background-color-to-transparent-png.html
- how-to-add-border-and-rounded-corners-to-image.html
- how-to-add-watermark-to-pdf.html
- how-to-check-image-dimensions-and-aspect-ratio.html
- how-to-compare-two-images-online.html
- how-to-compress-jpeg-to-target-size.html
- how-to-convert-image-formats-online.html
- how-to-convert-image-to-base64.html
- how-to-convert-pdf-to-images-and-back.html
- how-to-convert-text-case-online.html
- how-to-convert-units-online.html
- how-to-create-a-favicon-for-your-website.html
- how-to-crop-and-rotate-a-photo-online.html
- how-to-edit-pdf-metadata.html
- how-to-edit-photos-online-free.html
- how-to-find-a-color-from-an-image.html
- how-to-generate-youtube-tags.html
- how-to-make-a-photo-collage-online.html
- how-to-merge-and-organize-pdf-pages.html
- how-to-merge-or-stitch-images-together.html
- how-to-reduce-pdf-file-size.html
- how-to-remove-exif-metadata-from-photos.html
- how-to-resize-images-for-every-social-platform.html
- how-to-resize-images-online.html
- how-to-split-an-image-into-a-grid.html
- how-to-verify-an-image-file-is-genuine.html

---

## P2: Tool-Help Page Enhancement (80 pages)
**Impact**: Medium - Better UX, categorization, cross-linking
**Effort**: Medium - Template-based additions
**Risk**: Low - Non-breaking additions

### Additions per page:
1. **Eyebrow label** - Category tag (e.g., "AI WRITE • TOOL GUIDE")
2. **datePublished/dateModified** - In BlogPosting schema (use file creation/modification or reasonable estimates)
3. **RelatedGuides section** - Cross-links to relevant how-to guides
4. **Contextual blog links** - Already have 1+, need 2+ for gold

---

## P3: Already Good / Low Impact
- 242 tool pages - All GOLD
- 22 how-to guides - Near GOLD (only FAQ schema sync needed)
- 49 how-to guides total - 27 need metadata, 22 need FAQ sync

---

## Implementation Order

1. **Batch 1**: FAQ Schema Sync for all 102 pages (automated)
2. **Batch 2**: Metadata completion for 27 how-to INVESTIGATE pages
3. **Batch 3**: Tool-help page enhancements (Eyebrow, dates, RelatedGuides) - 80 pages
4. **Validation**: Run all quality gates
5. **Report**: Update canonical report Section 41+

---

## Validation Gates (must pass after each batch)
- [ ] 117/117 tests pass
- [ ] 0 orphans (check-orphans.mjs)
- [ ] 242/242 limitations sections (check-limitations-recursive.mjs)
- [ ] 130/130 privacy headings (check-privacy-headings.mjs)
- [ ] Canonical checks pass
- [ ] Sitemap valid
- [ ] Structured data valid (no schema errors)
- [ ] No broken internal links
- [ ] No duplicate metadata
- [ ] No invalid schema
- [ ] No unwanted noindex
- [ ] No functional regressions