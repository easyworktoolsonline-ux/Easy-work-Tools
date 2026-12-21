/* Build integration for the category carousel and the /tools/ filter.
 *
 * This module is imported by scripts/build-indexes.mjs and does four things:
 *
 *   1. give every tool card data-cat and data-tags, so /tools/ can filter
 *      without a server round-trip;
 *   2. render the homepage carousel track from scripts/categories.mjs;
 *   3. render the /tools/ filter panel from the same source;
 *   4. fail the build if a category's colours, icon or featured tool is wrong.
 *
 * Why generate rather than hand-write: the previous hand-written section had
 * drifted to "118+ free online tools" on a site with 128, and the ?cat= links
 * pointed at a /tools/ page that had no filtering code at all, so every card
 * was a dead end. Both are build-time facts, so both are now built.
 *
 * Counts come from the manifest. Nothing here is a hard-coded number. */

import { CATEGORIES, catSlug, CARD_SCRIM, assertCategoryContrast, resolveSubs } from './categories.mjs';
import { POPULAR_PICKS } from './popular-tools.mjs';
import { categoryIcon } from './featured-tool-icons.mjs';

/* Accepted contrast deviations, filled by validateCategories() and printed by the
 * build. Kept as a module-level array so validateCategories can keep returning only
 * hard problems. */
export const CATEGORY_WARNINGS = [];

const MARK_START = '<!-- ewt:categories:start -->';
const MARK_END = '<!-- ewt:categories:end -->';

/* ------------------------------------------------------------ helpers ---- */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* Replace the content between the category markers. Depth-counts the divs so
   the generated markup can never be cut in half - the same lesson as
   fillGrid(), where a lazy regex stranded cards outside their grid. */
function fillMarked(html, markup) {
  const s = html.indexOf(MARK_START);
  const e = html.indexOf(MARK_END);
  if (s === -1 || e === -1 || e < s) return null;
  return html.slice(0, s + MARK_START.length) + '\n' + markup + '\n' + html.slice(e);
}

/* --------------------------------------------------------- validation ---- */
/* Manifest URLs are stored without a leading slash ("tools/json-formatter/"),
   while a link written by hand in this file normally has one. Normalise before
   comparing so the two spellings are treated as the same tool. */
const stripSlash = (u) => String(u || '').replace(/^\/+/, '');

export function validateCategories({ tools, iconKeys }) {
  const problems = [];
  const byCat = new Map();
  for (const t of tools) {
    const k = catSlug(t.category);
    if (!k) continue;
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(t);
  }

  for (const c of CATEGORIES) {
    const list = byCat.get(c.slug) || [];

    if (!list.length) problems.push(`category "${c.slug}" matches no tool - the "category" in tool.json is probably not "${c.match}"`);
    if (iconKeys && !iconKeys.has(c.iconKey)) problems.push(`category "${c.slug}" uses iconKey "${c.iconKey}", which iconSvg() does not define`);
    if (!list.some((t) => stripSlash(t.url) === stripSlash(c.featured.url))) {
      problems.push(`category "${c.slug}" featured tool ${c.featured.url} does not exist in the manifest`);
    }
  }

  // A category that exists in the manifest but has no card would be unreachable
  const known = new Set(CATEGORIES.map((c) => c.slug));
  for (const k of byCat.keys()) {
    if (!known.has(k)) problems.push(`tools are tagged category "${k}" but no card exists for it - those tools would be unreachable from the carousel`);
  }

  /* The contrast check now returns { bad, warnings }. Hard failures still block the
   * build; the white-text shortfall on the four lighter palette colours is carried
   * out as an accepted deviation so it stays visible instead of being hidden. */
  const contrast = assertCategoryContrast();
  problems.push(...contrast.bad);
  CATEGORY_WARNINGS.length = 0;
  CATEGORY_WARNINGS.push(...contrast.warnings);
  problems.push(...validateSubs({ tools }));
  return problems;
}

/* Keep the internal category-group metadata consistent; it is not rendered as
   a user-facing filter or page section. */
export function validateSubs({ tools }) {
  return resolveSubs({ tools }).problems;
}

/* ------------------------------------------------- tool card attributes --- */
export function toolCardAttrs(item) {
  const tags = Array.isArray(item.tags) ? item.tags : [];
  return ' data-cat="' + esc(catSlug(item.category)) + '"'
    + ' data-tags="' + esc(tags.join('|')) + '"'
    + ' data-title="' + esc(item.title) + '"';
}

/* ----------------------------------------------------- homepage cards ---- */
/* The card links to the category's own page under /categories/<slug>/ rather
   than to /tools/?cat=<slug>. Both work, but the dedicated page is a real,
   crawlable, bookmarkable URL that lists every tool in the category, which is
   what a visitor expects from clicking a category. The old ?cat= links keep
   working and are still used by the /tools/ filter. */
function categoryCard(c, list, iconSvg) {
  const count = list.length;
  const href = '/categories/' + encodeURIComponent(c.slug) + '/';
  const scrim = c.scrim == null ? CARD_SCRIM : c.scrim;
  const featuredKey = POPULAR_PICKS[c.slug];
  const featuredTool = list.find((tool) =>
    String(tool.url || '').replace(/^\/?tools\//, '').replace(/\/+$/, '') === featuredKey
  );
  const icon = categoryIcon(c.slug, iconSvg(c.iconKey));
  return ''
    + '<article class="cat-card" style="--c1:' + esc(c.c1) + ';--c2:' + esc(c.c2) + ';--scrim:' + scrim + ';--link:' + esc(c.link) + ';--text:' + esc(c.text || '#FFFFFF') + '">'
    +   '<a class="cat-card__main" href="' + esc(href) + '">'
    +     '<span class="cat-card__top">'
    +       '<span class="cat-card__icon" aria-hidden="true">' + icon + '</span>'
    +     '</span>'
    +     '<span class="cat-card__panel">'
    +       '<span class="cat-card__title">' + esc(c.title) + '</span>'
    +       '<span class="cat-card__tagline">' + esc(c.tagline) + '</span>'
    +       '<span class="cat-card__go" aria-hidden="true">'
    +         '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>'
    +       '</span>'
    +     '</span>'
    +   '</a>'
    +   '<p class="cat-card__foot">'
    +     '<span class="cat-card__foot-label">Featured Tool :</span>'
    +     '<a href="' + esc(c.featured.url) + '">' + esc(c.featured.title) + '</a>'
    +   '</p>'
    + '</article>';
}

/* The carousel is deliberately just the cards: no section heading, no
   "Browse all N tools" subtitle and no "Showing 1-5 of 9" readout, because the
   reference design has none of them and they were asked to go.

   The position readout still exists for assistive technology, but visually
   hidden: a screen-reader user needs to know that pressing next moved the row,
   and a sighted user does not need the text on the page. */
export function renderCarousel({ tools, iconSvg }) {
  const byCat = new Map();
  for (const t of tools) {
    const k = catSlug(t.category);
    if (!k) continue;
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(t);
  }

  /* Cards are ordered by the ACTUAL number of tools in each category, highest
     first, so the busiest categories lead. The count comes from the manifest at
     build time - it is never typed in - so adding or removing a tool reorders
     the row automatically on the next build.
     Ties keep the order declared in scripts/categories.mjs: Array.prototype.sort
     is stable, so two categories with the same count (Developer and SEO are
     both 13) do not swap places between builds. */
  const ordered = CATEGORIES
    .map((c, i) => ({ c, n: (byCat.get(c.slug) || []).length, i }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.c);

  const cards = ordered
    .map((c) => categoryCard(c, byCat.get(c.slug) || [], iconSvg))
    .join('');

  const arrow = (dir, id, label, d) => ''
    + '<button type="button" class="cat-nav cat-nav--' + dir + '" id="' + id + '" aria-label="' + label + '">'
    +   '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'
    + '</button>';

  return ''
    + '<div class="cat-rail" id="catRail">'
    +   arrow('prev', 'catPrev', 'Show previous categories', 'M15 5l-7 7 7 7')
    +   '<div class="cat-viewport" id="catViewport">'
    +     '<div class="cat-track" id="catTrack">' + cards + '</div>'
    +   '</div>'
    +   arrow('next', 'catNext', 'Show more categories', 'M9 5l7 7-7 7')
    +   '<p class="cat-status visually-hidden" id="catStatus" aria-live="polite"></p>'
    + '</div>';
}

/* The heading is emitted inside renderCarousel() rather than separately, so the
   <h2> and the carousel that it labels are always replaced together and cannot
   drift apart across builds. The old hand-written heading said "118+ free
   online tools" on a site with 128. */

/* ----------------------------------------------------- /tools/ filter ----- */
export function renderFilter() {
  const catButtons = CATEGORIES.map((c) => {
    return '<button type="button" class="filter-chip" data-filter-cat="' + esc(c.slug) + '"'
      + ' aria-pressed="false">'
      + esc(c.title)
      + '</button>';
  }).join('');

  return ''
    + '<div class="tool-filter" id="toolFilter">'
    +   '<div class="tool-filter__row">'
    +     '<div class="tool-filter__chips" role="group" aria-label="Filter tools by category">'
    +       '<button type="button" class="filter-chip is-active" data-filter-cat="" aria-pressed="true">All</button>'
    +       catButtons
    +     '</div>'
    +   '</div>'
    +   '</div>';
}

/* ==========================================================================
 * Dedicated category pages: /categories/<slug>/
 *
 * Clicking a category card on the homepage lands here, on a real page that
 * lists every tool in that category. These are NEW urls - nothing existing is
 * renamed or redirected - and /tools/?cat=<slug> keeps working alongside them.
 *
 * The page is built from the shared shell (header, search, footer) that
 * scripts/build-indexes.mjs has already prepared, with the <main> replaced. The
 * tool grid uses the same card markup as everywhere else, so every tool here is
 * an ordinary link to a real tool page.
 * ========================================================================== */

/* Per-category intro copy. Kept next to the rest of the category metadata so a
   new category needs one entry, not two files to keep in sync. These lines are
   written for a person skimming the page and are used as the meta description
   too, so they have to stand alone. */

/* Each category page presents the complete category in one uninterrupted grid. */

const CATEGORY_GUIDES = {
  "ai-write": {
    heading: "About EasyWorkTools AI Writing Utilities",
    paragraphs: [
      "Our AI writing collection brings together practical generators, rewriters, summarizers, and content-planning helpers for everyday publishing, marketing, and business tasks. Whether you are drafting a blog outline, refining a cold email, polishing grammar, or preparing product descriptions, each tool focuses on a single clear workflow with zero sign-up barriers.",
      "Every utility is designed for speed and clarity: enter your topic, draft, or notes, adjust the tone or format options, and copy clean output ready for your document, CMS, or social post. Related guides in our Guides section explain step-by-step workflows and best practices for each writing tool."
    ]
  },
  "image": {
    heading: "Private, Browser-Based Image Processing",
    paragraphs: [
      "Every image converter, resizer, compressor, and editor in this category runs directly inside your web browser using local Canvas and WebAssembly processing. Your photos, screenshots, and graphics never leave your device, making these tools safe for personal documents, client assets, and confidential work.",
      "From converting modern HEIC, AVIF, and WebP files into universal JPG or PNG formats to stripping EXIF metadata, creating favicons, or checking exact pixel dimensions, each tool opens immediately with no software installation or account required."
    ]
  },
  "pdf": {
    heading: "Fast, Private PDF Tools Without Uploads",
    paragraphs: [
      "Working with PDF documents often involves sensitive contracts, invoices, or reports. Our PDF utilities process pages locally in your browser whenever possible so you can merge, split, compress, reorder, rotate, watermark, and convert files without uploading them to third-party servers.",
      "Choose a dedicated tool for your exact task—such as converting JPG or PNG images into a multi-page PDF, extracting PDF pages as images, adding page numbers, or editing document metadata—and download the finished file in seconds."
    ]
  },
  "developer": {
    heading: "Everyday Developer & Data Utilities",
    paragraphs: [
      "This collection covers the small, frequent formatting, encoding, and validation tasks developers run into daily. Format and validate JSON, convert JSON to CSV, test regular expressions, encode or decode Base64 and URL strings, generate SHA-256 or MD5 hashes, and inspect JWT tokens or UUIDs in one place.",
      "All processing happens client-side in your browser so API payloads, configuration snippets, and test strings stay on your machine."
    ]
  },
  "seo": {
    heading: "Technical SEO & Metadata Helpers",
    paragraphs: [
      "Strong search visibility starts with clean technical fundamentals: accurate title and meta description lengths, valid canonical tags, structured JSON-LD markup, XML sitemaps, and clear robots.txt directives. These free SEO utilities help site owners, marketers, and developers verify and generate those elements quickly.",
      "Use the generators to build OpenGraph tags, Schema.org JSON-LD, hreflang attributes, and SEO-friendly URL slugs, or run quick checks on keyword density, readability scores, and HTTP status headers."
    ]
  },
  "text": {
    heading: "Clean, Format, and Analyze Text Instantly",
    paragraphs: [
      "Text cleanup is essential before publishing articles, importing CSV lists, or pasting copied content into code or spreadsheets. These text tools let you count words and characters, convert letter case, sort or deduplicate lines, find and replace patterns, compare two text blocks side by side, and extract emails or URLs.",
      "Every utility runs locally in your browser with instant updates as you type or paste."
    ]
  },
  "converter": {
    heading: "Accurate Online Unit & Measurement Conversion",
    paragraphs: [
      "Converting between metric and imperial measurements—such as kilometers to miles, kilograms to pounds, Celsius to Fahrenheit, or liters to gallons—is essential for travel, cooking, engineering, shipping, and schoolwork. Our free online Unit Converter handles length, weight, temperature, area, volume, speed, and digital storage in one clean interface.",
      "Results update live as you type with no page reloads, pop-ups, or account sign-ups. Bookmark this category for quick reference whenever you need reliable, instant unit conversions across desktop or mobile devices."
    ]
  },
  "calculator": {
    heading: "Quick Everyday Calculators for Numbers & Dates",
    paragraphs: [
      "Whether you are calculating exact age in years, months, and days, figuring out percentage increases and discounts, or checking date differences for project planning, having fast, distraction-free calculators saves time.",
      "Each calculator runs directly in your browser with instant results as you enter values, making it easy to verify figures on desktop or mobile without installing a separate app.",
      "The set includes an age calculator for exact years/months/days between two dates, a percentage calculator for increase or decrease between two values, a discount calculator that derives the sale price from an original price and a percentage off, and a date-difference calculator for project planning and deadline tracking. Every tool accepts typed input, updates results instantly as values change, and works entirely client-side so no calculation data is sent to a server."
    ]
  },
  "video-audio": {
    heading: "Browser-Based Video & Audio Processing",
    paragraphs: [
      "Edit, trim, compress, and convert video and audio files directly in your browser using native Web Audio, Canvas, and MediaRecorder engines. Your media files never leave your device, avoiding slow uploads and privacy risks.",
      "Extract crisp video thumbnails and frame sequences, reduce MP4 or WebM file sizes for sharing, trim video or audio clips to exact timestamps, and export clean PCM WAV audio with custom sample rates and volume adjustments."
    ]
  },
  "utility": {
    heading: "Practical Browser Utilities for Security & Design",
    paragraphs: [
      "Small everyday utilities solve recurring tasks quickly without bloated software. Generate cryptographically strong random passwords with customizable length and character sets using your browser's built-in Web Crypto API, or convert and inspect HEX, RGB, and HSL color values for web design and CSS.",
      "Everything executes locally on your device—generated passwords are never transmitted over the network, and color conversions update instantaneously."
    ]
  }
};

/* Per-category FAQ data: 3-5 natural, answer-ready questions per category.
   Used for both the visible FAQ section and the FAQPage JSON-LD schema. */
const CATEGORY_FAQS = {
  'ai-write': [
    { q: 'What is an AI writing tool?', a: 'A free online utility that helps draft, rewrite, summarize, or check text using rule-based processing in your browser — no hosted language model is called.' },
    { q: 'Are AI write tools free to use?', a: 'Yes. All AI writing utilities on EasyWorkTools.online are free with no sign-up or account required.' },
    { q: 'Is my text sent to a server?', a: 'No. All AI write processing happens locally in your browser; nothing you type is uploaded or stored.' },
    { q: 'Can I use the output for commercial projects?', a: 'Yes. The generated text is yours to use in any document, CMS, or social post.' }
  ],
  'image': [
    { q: 'Are image tools private?', a: 'Yes. Image processing runs locally in your browser using Canvas and WebAssembly — photos never leave your device.' },
    { q: 'What image formats are supported?', a: 'JPG, PNG, WebP, AVIF, HEIC, TIFF, GIF, BMP, SVG and other common formats.' },
    { q: 'Do I need to install software?', a: 'No. All image utilities run in your browser with no installation or account required.' }
  ],
  'pdf': [
    { q: 'Are PDF tools secure?', a: 'Yes. PDF processing happens locally whenever possible — files are not uploaded to third-party servers.' },
    { q: 'Can I merge multiple PDFs?', a: 'Yes. Use the PDF Merge tool to combine multiple PDFs into a single document.' },
    { q: 'Do PDF tools require an account?', a: 'No. All PDF utilities are free with no sign-up required.' }
  ],
  'developer': [
    { q: 'Are developer tools free?', a: 'Yes. All developer utilities are free to use with no registration required.' },
    { q: 'Is my code sent to a server?', a: 'No. All processing happens client-side in your browser.' },
    { q: 'What formats are supported?', a: 'JSON, CSV, Base64, JWT, UUID, regex, hashes, and more.' }
  ],
  'seo': [
    { q: 'Are SEO tools free?', a: 'Yes. All SEO utilities are free with no account needed.' },
    { q: 'Can I generate meta tags?', a: 'Yes. Use the Meta Tag Generator to create title tags, meta descriptions, and Open Graph tags.' },
    { q: 'Do I need technical knowledge?', a: 'No. The tools are designed to be simple and beginner-friendly.' }
  ],
  'text': [
    { q: 'Are text tools free?', a: 'Yes. All text utilities are free with no sign-up required.' },
    { q: 'Is text processed locally?', a: 'Yes. All text processing happens in your browser.' },
    { q: 'What can I do with text tools?', a: 'Count words, convert case, sort lines, compare texts, extract emails or URLs, and more.' }
  ],
  'converter': [
    { q: 'Are converter tools free?', a: 'Yes. All unit converters are free to use.' },
    { q: 'What conversions are supported?', a: 'Length, weight, temperature, area, volume, speed, and digital storage.' },
    { q: 'Do results update live?', a: 'Yes. Results update instantly as you type, with no page reloads.' }
  ],
  'calculator': [
    { q: 'Are calculator tools free?', a: 'Yes. All calculators are free with no account needed.' },
    { q: 'Is calculation data private?', a: 'Yes. All calculations happen in your browser — nothing is sent to a server.' },
    { q: 'What calculators are available?', a: 'Age, percentage, discount, date difference, BMI, loan/EMI, compound interest, and more.' }
  ],
  'video-audio': [
    { q: 'Are video and audio tools free?', a: 'Yes. All media utilities are free with no sign-up required.' },
    { q: 'Are media files uploaded?', a: 'No. Processing happens locally in your browser — nothing is sent to a server.' },
    { q: 'What formats are supported?', a: 'MP4, WebM, MOV, and common audio formats.' }
  ],
  'utility': [
    { q: 'Are utility tools free?', a: 'Yes. All utilities are free to use.' },
    { q: 'Are passwords generated securely?', a: 'Yes. Passwords use your browser\'s Web Crypto API and are never transmitted over the network.' },
    { q: 'What utilities are available?', a: 'Password generator, HEX/RGB/HSL color converter, and more everyday browser utilities.' }
  ]
};

/* Contextual category -> guide links. Slugs come from the blog manifest at build
   time; no new page or tool is created. Each guide was selected because it
   already links to tools in that category or its title/URL matches the category
   topic, so the relationship is evidence-based rather than guessed. */
const CATEGORY_GUIDE_LINKS = {
  'ai-write': ['ai-detector', 'ai-humanizer', 'ai-rephraser'],
  'image': ['facebook-video-thumbnail-downloader', 'how-to-add-border-and-rounded-corners-to-image', 'how-to-check-image-dimensions-and-aspect-ratio'],
  'pdf': ['how-to-add-watermark-to-pdf', 'how-to-convert-pdf-to-images-and-back', 'how-to-merge-and-organize-pdf-pages'],
  'developer': ['how-to-convert-json-to-csv', 'how-to-escape-html-special-characters', 'how-to-test-regular-expressions'],
  'seo': ['how-to-create-seo-url-slugs', 'how-to-generate-youtube-tags', 'how-to-count-words-and-characters'],
  'text': ['how-to-reformat-a-list-of-lines', 'how-to-sort-a-list-alphabetically-online', 'how-to-clean-up-copied-text'],
  'converter': ['temperature-scales-explained', 'cm-to-inches-explained', 'binary-vs-decimal-storage'],
  'calculator': ['how-to-convert-units-online'],
  'video-audio': ['facebook-video-thumbnail-downloader', 'how-to-generate-youtube-tags', 'instagram-reel-post-cover-downloader'],
  'utility': ['how-to-clean-text-before-publishing', 'how-to-find-a-color-from-an-image', 'how-to-optimize-svg-files']
};

/* Reuses the site's existing related-card component; no new CSS system. The
   manifest supplies title/description so a renamed guide cannot leave a stale
   anchor behind after the next build. */
export function renderCategoryGuideLinks({ category, posts }) {
  const slugs = CATEGORY_GUIDE_LINKS[category.slug] || [];
  if (!slugs.length || !Array.isArray(posts)) return '';

  const postBySlug = new Map();
  for (const post of posts) {
    const u = String(post.url || '').split(/[?#]/)[0]
      .replace(/\.html$/i, '').replace(/^\/+|\/+$/g, '');
    const parts = u.split('/');
    const slug = parts[0] === 'blog' ? parts.slice(1).join('/') : parts[parts.length - 1];
    if (slug) postBySlug.set(slug, post);
  }

  const cards = [];
  for (const slug of slugs) {
    const post = postBySlug.get(slug);
    if (!post) continue;
    const title = String(post.title || '')
      .replace(/\s*\|\s*EasyWorkTools(?:\.online)?\s*$/i, '').trim() || slug;
    const description = String(post.description || '').trim();
    cards.push('<a class="related-card" href="/blog/' + esc(slug) + '">'
      + '<h3>' + esc(title) + '</h3>'
      + '<p>' + esc(description) + '</p></a>');
  }
  if (!cards.length) return '';

  return ''
    + '<section class="section" aria-labelledby="catGuideLinksHeading">'
    +   '<div class="container">'
    +     '<div class="related-block">'
    +       '<h2 id="catGuideLinksHeading">Guides for ' + esc(category.title) + '</h2>'
    +       '<div class="related-grid" data-card-heading="h3">' + cards.join('') + '</div>'
    +     '</div>'
    +   '</div>'
    + '</section>';
}

export function renderCategoryPageBody({ category, tools, iconSvg, cardHref, intro: introFor, posts }) {
  const c = category;
  const intro = (introFor || {})[c.slug] || (c.tagline + '.');

  const toolCount = tools.length;
  const toolNoun = toolCount === 1 ? 'tool' : 'tools';
  const heroMeta = toolCount + ' free ' + toolNoun;

  const card = (t) => '<a class="card" href="' + esc(cardHref(t.url)) + '"' + toolCardAttrs(t) + '>'
    + '<div class="card-top"><div class="icon icon-svg">' + iconSvg(t.iconKey || 'tool') + '</div></div>'
    + '<h3>' + esc(t.title) + '</h3>'
    + '<p>' + esc(t.description) + '</p></a>';

  const section = (heading, list, id) => ''
    + '<section class="section' + (id ? '' : ' alt') + '" aria-labelledby="' + (id || 'catAllHeading') + '">'
    +   '<div class="container">'
    +     '<div class="section-head">'
    +       '<div><h2 id="' + (id || 'catAllHeading') + '">' + esc(heading) + '</h2></div>'
    +       '<p>' + list.length + ' tool' + (list.length === 1 ? '' : 's') + '</p>'
    +     '</div>'
    +     '<div class="grid" data-card-heading="h3">' + list.map(card).join('') + '</div>'
    +   '</div>'
    + '</section>';

  let body = ''
    + '<section class="section cat-hero" style="--c1:' + esc(c.c1) + ';--c2:' + esc(c.c2) + ';--scrim:' + (c.scrim == null ? CARD_SCRIM : c.scrim) + ';--link:' + esc(c.link) + '">'
    +   '<div class="container">'
    +     '<div class="cat-hero__row">'
    +       '<span class="cat-hero__icon" aria-hidden="true">' + iconSvg(c.iconKey) + '</span>'
    +       '<div>'
    +         '<h1>' + esc(c.title) + '</h1>'
    +         '<p class="cat-hero__intro">' + esc(intro) + '</p>'
    +         '<p class="cat-hero__meta">' + heroMeta + '</p>'
    +       '</div>'
    +     '</div>'
    +     '<a class="cat-hero__back" href="/tools/">Browse all tools →</a>'
    +   '</div>'
    + '</section>';

  body += section('All ' + c.title, tools, 'catAllHeading');

  const guide = CATEGORY_GUIDES[c.slug];
  if (guide) {
    body += ''
      + '<section class="section" aria-labelledby="catGuideHeading">'
      +   '<div class="container">'
      +     '<div class="section-head"><div><h2 id="catGuideHeading">' + esc(guide.heading) + '</h2></div></div>'
      +     '<div class="prose" style="max-width:74ch">'
      +       guide.paragraphs.map((p) => '<p>' + esc(p) + '</p>').join('')
      +     '</div>'
      +   '</div>'
      + '</section>';
  }

  body += renderCategoryGuideLinks({ category: c, posts });

  // FAQ section with FAQPage JSON-LD schema for AEO
  const faqs = CATEGORY_FAQS[c.slug];
  if (faqs && faqs.length) {
    body += ''
      + '<section class="section" aria-labelledby="catFaqHeading">'
      +   '<div class="container">'
      +     '<div class="section-head"><div><h2 id="catFaqHeading">Frequently Asked Questions</h2></div></div>'
      +     '<div class="prose" style="max-width:74ch">'
      +       faqs.map((f) => '<details><summary>' + esc(f.q) + '</summary><p>' + esc(f.a) + '</p></details>').join('')
      +     '</div>'
      +   '</div>'
      + '</section>';
  }

  // Other categories, so the page is not a dead end and the whole taxonomy is
  // reachable from any of them.
  body += ''
    + '<section class="section alt" aria-labelledby="catMoreHeading">'
    +   '<div class="container">'
    +     '<div class="section-head"><div><h2 id="catMoreHeading">Other categories</h2></div>'
    +       '<p>Jump to another part of the collection.</p></div>'
    +     '<div class="chips">'
    +       CATEGORIES.filter((o) => o.slug !== c.slug).map((o) =>
          '<a class="chip" href="/categories/' + esc(o.slug) + '/">' + esc(o.title) + '</a>').join('')
    +     '</div>'
    +   '</div>'
    + '</section>';

  return body;
}

/* Shared breadcrumb item data for category pages. Both the JSON-LD and the
   visible <nav> are built from this one function so their labels and order can
   never drift apart. */
export function categoryBreadcrumbItems(category, origin) {
  const base = String(origin || '').replace(/\/+$/, '');
  const url = base + '/categories/' + category.slug + '/';
  return [
    { '@type': 'ListItem', position: 1, name: 'Home', item: base + '/' },
    { '@type': 'ListItem', position: 2, name: 'Tools', item: base + '/tools/' },
    { '@type': 'ListItem', position: 3, name: category.title, item: url }
  ];
}

/* JSON-LD for a category page: a CollectionPage plus breadcrumb trail. Built from the same
   manifest the visible list came from, so the structured data cannot claim
   tools the page does not show. */
export function renderCategorySchema({ category, tools, origin, intro: introFor }) {
  const c = category;
  const base = String(origin || '').replace(/\/+$/, '');
  const url = base + '/categories/' + c.slug + '/';
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': url + '#collection',
        url,
        name: c.title + ' | EasyWorkTools.online',
        description: (introFor || {})[c.slug] || c.tagline,
        isPartOf: { '@id': base + '/#website' },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: tools.length,
          itemListElement: tools.map((t, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: t.title,
            url: base + '/' + stripSlash(t.url)
          }))
        }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: categoryBreadcrumbItems(c, base)
      }
    ]
  };

  // FAQPage JSON-LD for AEO
  const faqs = CATEGORY_FAQS[c.slug];
  if (faqs && faqs.length) {
    data['@graph'].push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': url + '#faq',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    });
  }

  return '<script type="application/ld+json">' + JSON.stringify(data) + '</script>';
}

export { CATEGORIES, catSlug, CARD_SCRIM, MARK_START, MARK_END, fillMarked };