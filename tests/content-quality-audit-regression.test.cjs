const assert = require('node:assert');

// Regression tests for scripts/content-quality-audit.cjs
// Replicates the corrected functions to test them in isolation.

function stripScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}
function metaAttr(html, name) {
  const tagRe = new RegExp(
    '<meta\\b[^>]*?\\bname=[\'"]' + name + '[\'"][^>]*>',
    'i'
  );
  const tagMatch = html.match(tagRe);
  if (!tagMatch) return '';
  const contentRe = /\bcontent=(['\"])(.*?)\1/i;
  const contentMatch = tagMatch[0].match(contentRe);
  return contentMatch ? contentMatch[2] : '';
}
function canonicalAttr(html) {
  const m = html.match(/<link\b[^>]*?\brel=['\"](?:canonical)['\"][^>]*?\bhref=['\"]([^'\"]*)['\"]/i);
  return m ? m[1] : '';
}
function hasNoindex(html) {
  return /<meta\b[^>]*?\bname=['\"]robots['\"][^>]*?\bcontent=['\"][^'\"]*\bnoindex\b/i.test(html)
    || /<meta\b[^>]*?\bcontent=['\"][^'\"]*\bnoindex\b[^'\"]*['\"][^>]*?\bname=['\"]robots['\"]/i.test(html);
}
function countH1(html) {
  const htmlNoScripts = stripScripts(html);
  const h1Matches = htmlNoScripts.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi);
  return h1Matches ? h1Matches.length : 0;
}

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('PASS: ' + name); }
  catch (e) { failed++; console.log('FAIL: ' + name + ' — ' + e.message); }
}

// 1. Apostrophe in double-quoted meta description
test('meta description with apostrophe (double-quoted)', () => {
  const html = '<meta name="description" content="Paste a page\'s HTML to get SEO checklist.">';
  assert.strictEqual(metaAttr(html, 'description'), "Paste a page's HTML to get SEO checklist.");
});

// 2. Apostrophe in single-quoted meta description
test('meta description with apostrophe (single-quoted)', () => {
  const html = "<meta name='description' content=\"Paste a page's HTML to get SEO checklist.\">";
  assert.strictEqual(metaAttr(html, 'description'), "Paste a page's HTML to get SEO checklist.");
});

// 3. Single-quoted name, double-quoted content
test('single-quoted name, double-quoted content', () => {
  const html = "<meta name='description' content='Simple description without apostrophes'>";
  assert.strictEqual(metaAttr(html, 'description'), 'Simple description without apostrophes');
});

// 4. Double-quoted name, single-quoted content
test('double-quoted name, single-quoted content', () => {
  const html = '<meta name="description" content=\'Simple description without apostrophes\'>';
  assert.strictEqual(metaAttr(html, 'description'), 'Simple description without apostrophes');
});

// 5. Attributes in reverse order (content before name)
test('content before name attribute', () => {
  const html = '<meta content="Content first, name second" name="description">';
  assert.strictEqual(metaAttr(html, 'description'), 'Content first, name second');
});

// 6. Multiple attributes between name and content
test('extra attributes between name and content', () => {
  const html = '<meta name="description" id="desc" class="meta" content="Full description with extra attrs between">';
  assert.strictEqual(metaAttr(html, 'description'), 'Full description with extra attrs between');
});

// 7. No meta description returns empty string
test('no meta description returns empty string', () => {
  const html = '<html><head><title>No meta</title></head><body></body></html>';
  assert.strictEqual(metaAttr(html, 'description'), '');
});

// 8. Canonical URL extraction
test('canonical href extraction', () => {
  const html = '<link rel="canonical" href="https://easyworktools.online/tools/markdown-previewer/">';
  assert.strictEqual(canonicalAttr(html), 'https://easyworktools.online/tools/markdown-previewer/');
});

// 9. Canonical with single quotes
test('canonical with single-quoted attributes', () => {
  const html = "<link rel='canonical' href='https://easyworktools.online/tools/test/'>";
  assert.strictEqual(canonicalAttr(html), 'https://easyworktools.online/tools/test/');
});

// 10. Noindex detection
test('noindex detection in robots meta', () => {
  const html = '<meta name="robots" content="noindex,follow">';
  assert.strictEqual(hasNoindex(html), true);
});

// 11. No noindex
test('no noindex when robots allows index', () => {
  const html = '<meta name="robots" content="index,follow">';
  assert.strictEqual(hasNoindex(html), false);
});

// 12. JS template string <h1> NOT counted as page heading
test('h1 inside script template string not counted', () => {
  const html = `
    <h1 id="toolTitle">Real Page Title</h1>
    <script>
      const tpl = '<h1>Generated from JS template</h1>';
      const epub = '<h1>EPUB Chapter Title</h1>';
    </script>
  `;
  assert.strictEqual(countH1(html), 1);
});

// 13. Actual duplicate H1 elements counted
test('actual duplicate h1 elements in page HTML counted', () => {
  const html = `
    <h1 id="toolTitle">Real Page Title</h1>
    <h1>Another heading that should not be here</h1>
  `;
  assert.strictEqual(countH1(html), 2);
});

// 14. Multiple real h1s plus script h1s - only real ones counted
test('mixed real and script h1s - only real counted', () => {
  const html = `
    <h1>Real Heading 1</h1>
    <h1>Real Heading 2</h1>
    <script>
      const x = '<h1>From JS</h1><h1>Also from JS</h1>';
    </script>
    <h1>Real Heading 3</h1>
  `;
  assert.strictEqual(countH1(html), 3);
});

// 15. No h1 at all
test('no h1 elements returns 0', () => {
  const html = '<html><head><title>No h1</title></head><body><h2>Subheading</h2></body></html>';
  assert.strictEqual(countH1(html), 0);
});

// 16. Meta description with multiple apostrophes
test('meta description with multiple apostrophes', () => {
  const html = "<meta name=\"description\" content=\"Learn how LinkedIn's first line decides whether readers see more, then build a short body and a question that invites real replies.\">";
  assert.strictEqual(metaAttr(html, 'description'), "Learn how LinkedIn's first line decides whether readers see more, then build a short body and a question that invites real replies.");
});

// 17. EPUB headings inside script not counted
test('EPUB headings inside script not counted as page h1', () => {
  const html = `
    <h1 id="toolTitle">PDF to EPUB</h1>
    <script>
      return '<body><h1>'+esc(title)+'</h1>'+body+'</body>';
    </script>
    <script>
      +'<body><nav epub:type="toc" id="toc"><h1>Contents</h1></nav>';
    </script>
  `;
  assert.strictEqual(countH1(html), 1);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed out of ' + (passed + failed));
process.exit(failed > 0 ? 1 : 0);
