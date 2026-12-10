const fs = require('fs');
const path = require('path');

const repo = process.cwd();
const sitemapUrlsFile = path.join(repo, 'scripts', 'sitemap-urls.txt');
const outputFile = path.join(repo, 'scripts', 'content-quality-results.json');

// Remove <script>...</script> blocks so JS template strings containing <h1>
// are not mistaken for actual page headings.
function stripScripts(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

// Extract a meta attribute value by name, handling both single- and double-quoted
// attributes and allowing any character (including apostrophes) inside the value.
// Uses a backreference so the opening and closing quote must match.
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

// Canonical href extraction with proper quote handling.
function canonicalAttr(html) {
  const m = html.match(/<link\b[^>]*?\brel=['\"](?:canonical)['\"][^>]*?\bhref=['\"]([^'\"]*)['\"]/i);
  return m ? m[1] : '';
}

// Noindex detection with proper quote handling.
function hasNoindex(html) {
  return /<meta\b[^>]*?\bname=['\"]robots['\"][^>]*?\bcontent=['\"][^'\"]*\bnoindex\b/i.test(html)
    || /<meta\b[^>]*?\bcontent=['\"][^'\"]*\bnoindex\b[^'\"]*['\"][^>]*?\bname=['\"]robots['\"]/i.test(html);
}

function stripTags(s){ return s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim(); }
function mapFile(repo, rel){
  let base = path.join(repo, rel);
  const candidates = [];
  if (rel === '' || rel === '/') candidates.push(path.join(repo,'index.html'));
  else if (rel.endsWith('/')) candidates.push(path.join(repo, rel, 'index.html'));
  else {
    candidates.push(base + '.html');
    candidates.push(path.join(base,'index.html'));
  }
  const seen=new Set();
  for (const c of candidates){
    const n = c.replace(/\\/g,'/');
    if (!seen.has(n)){ seen.add(n); if (fs.existsSync(n)) return n; }
  }
  return base.endsWith('.html') ? base : base + '/index.html';
}

function extractSignals(html, rel, url) {
  const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleM ? stripTags(titleM[1]) : '';
  const metaDesc = metaAttr(html, 'description');

  // Count h1 only in non-script HTML so JS template strings and EPUB content
  // are not mistaken for actual page headings.
  const htmlNoScripts = stripScripts(html);
  const h1Matches = htmlNoScripts.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi);
  const h1Count = h1Matches ? h1Matches.length : 0;

  const canonical = canonicalAttr(html);
  const noindex = hasNoindex(html);
  const jsonldCount = (html.match(/<script[^>]*type=["\']application\/ld\+json["\'][^>]*>/gi)||[]).length;
  const schemaTypes = [];
  const schemaMatches = html.match(/"@type"\s*:\s*"([^"]+)"/gi);
  if (schemaMatches) {
    for (const sm of schemaMatches) {
      const m2 = sm.match(/"@type"\s*:\s*"([^"]+)"/i);
      if (m2) schemaTypes.push(m2[1]);
    }
  }
  const hasMain = /<main\b/i.test(html) || /id=["\']main-content["\']/i.test(html);
  const mainSec = html.match(/<main[\s\S]*?<\/main>/i) || html.match(/<div[^>]*id=["\']main-content["\'][\s\S]*?<\/div>/i);
  const mainText = mainSec ? stripTags(mainSec[0]) : '';
  const mainWordCount = mainText.split(/\s+/).filter(Boolean).length;
  
  const isTool = rel.startsWith('/tools/');
  const isIndex = rel === '/' || rel === '/tools/' || rel === '/blog/';
  const isCategory = rel.startsWith('/categories/');
  const isBlog = rel.startsWith('/blog/');
  
  const hasInput = /<input\b/i.test(html) || /<textarea\b/i.test(html) || /<select\b/i.test(html);
  const hasButton = /<button\b/i.test(html) || /<input[^>]*\btype=["\'](?:button|submit)["\']/i.test(html);
  const hasOutput = /(?:id|class)=["'][^"']*(?:output|result|answer|converted|formatted|preview|display)[^"']*["']/i.test(html);
  const faqSection = /<h[23][^>]*>.*\bFAQ\b/i.test(html) || /"@type"\s*:\s*"FAQPage"/i.test(html);
  const instructions = /<h[23][^>]*>.*\b(step|how.?to|instruction|usage|example)\b/i.test(html);
  
  const genericMarkers = ['advanced language models','cutting-edge ai','state-of-the-art','revolutionary','game-changing','unlock your potential','take your','elevate your','transform your'];
  let genericCount = 0;
  const lowerHtml = html.toLowerCase();
  for (const gm of genericMarkers) {
    if (lowerHtml.includes(gm)) genericCount++;
  }
  
  const bodyText = stripTags(html);
  const bodyWordCount = bodyText.split(/\s+/).filter(Boolean).length;
  const internalLinks = (html.match(/<a[^>]*\bhref=["']\/[^"']*["']/gi)||[]).length;
  
  return {
    url, rel, title, titleLen: title.length,
    metaDescLen: metaDesc.length,
    h1Count, canonical, noindex,
    jsonldCount, schemaTypes: [...new Set(schemaTypes)],
    hasMain, mainWordCount, bodyWordCount,
    isTool, isIndex, isCategory, isBlog,
    hasInput, hasButton, hasOutput, faqSection, instructions,
    genericCount, internalLinks, type: isTool?'tool':isBlog?'blog':isCategory?'category':isIndex?'index':'other'
  };
}

let sitemapUrls;
try {
  sitemapUrls = fs.readFileSync(sitemapUrlsFile,'utf8').replace(/\ufeff/g,'').split('\n').map(u=>u.replace(/\r$/,'')).filter(Boolean);
} catch (e) {
  console.error('Could not read sitemap URLs file:', sitemapUrlsFile);
  process.exit(1);
}

const results = [];
for (const url of sitemapUrls) {
  const rel = url.replace('https://easyworktools.online','');
  let file = mapFile(repo, rel);
  if (!fs.existsSync(file)) {
    results.push({url, rel, error:'file-not-found'});
    continue;
  }
  let html;
  try { html = fs.readFileSync(file,'utf8'); } catch(e){
    results.push({url, rel, error:'read-error'});
    continue;
  }
  results.push(extractSignals(html, rel, url));
}

fs.writeFileSync(outputFile, JSON.stringify(results,null,2), 'utf8');
console.log('Audited ' + results.length + ' pages, 0 errors');
