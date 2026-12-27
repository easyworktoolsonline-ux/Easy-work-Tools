#!/usr/bin/env node
/* Permanent quality gate for EasyWorkTools.online.
 * Fails (exit 1) on confirmed defects; warns on recommendations. Run after every build:
 *   node scripts/build-indexes.mjs && node scripts/validate-quality.mjs
 * Rules enforced (see AGENTS.md "Permanent quality gates"):
 *  - unique, non-empty <title> and meta description
 *  - self-referencing canonical, no accidental noindex
 *  - exactly one <h1> per page
 *  - every JSON-LD block parses; BlogPosting datePublished is not a placeholder predating the repo
 *  - skip-to-main link present and <main> has an id
 *  - form controls have an accessible name (label, aria-label, or labeled dropzone)
 *  - no tool in the functional register is FAIL
 *  - warns on repeated boilerplate/FAQ sentences (>=8 pages)
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const REPO_START = '2026-09-18';
const PLACEHOLDER_DATE = '2025-01-15';
const errors = [];
const warnings = [];
const stats = { pages: 0, tools: 0, blog: 0, jsonldBlocks: 0, jsonldErrors: 0 };

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === '_work') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile() && e.name.toLowerCase().endsWith('.html')) out.push(p);
  }
  return out;
}
const esc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
const norm = (u) => (u || '').replace(/\/+$/, '');

const files = walk(ROOT).filter((f) => !f.includes(`${path.sep}ads${path.sep}`) && !f.includes(`${path.sep}tests${path.sep}`));
const titles = {}, descs = {}, sentPages = {};

for (const f of files) {
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  const html = fs.readFileSync(f, 'utf8');
  stats.pages++;
  if (rel.startsWith('tools/') && rel !== 'tools/index.html') stats.tools++;
  if (rel.startsWith('blog/') && rel !== 'blog/index.html') stats.blog++;

  // title
  const tm = html.match(/<title>([\s\S]*?)<\/title>/i);
  const title = tm ? esc(tm[1]) : '';
  if (!title) errors.push(`${rel}: missing <title>`);
  else { titles[title] = (titles[title] || 0) + 1; }

  // meta description
  const dm = html.match(/<meta\s+name=["']description["']\s+content=["']([\s\S]*?)["']/i);
  const desc = dm ? esc(dm[1]) : '';
  if (!desc) errors.push(`${rel}: missing meta description`);
  else { descs[desc] = (descs[desc] || 0) + 1; }

  // canonical self (site uses clean URLs: no .html, trailing slash for directory indexes)
  const cm = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  if (rel === '404.html') { /* 404 is not indexed; canonical optional */ }
  else if (!cm) errors.push(`${rel}: missing canonical`);
  else {
    let expected;
    if (rel === 'index.html') expected = 'https://easyworktools.online/';
    else if (rel.endsWith('/index.html')) expected = 'https://easyworktools.online/' + rel.slice(0, -'index.html'.length);
    else expected = 'https://easyworktools.online/' + rel.replace(/\.html$/, '');
    if (norm(cm[1]) !== norm(expected)) errors.push(`${rel}: canonical ${cm[1]} != ${expected}`);
  }

  // noindex (allow 404.html)
  if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html) && rel !== '404.html')
    errors.push(`${rel}: accidental noindex`);

  // exactly one h1 (ignore <h1> inside <script>/<style> template strings)
  const htmlNoScript = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const h1s = [...htmlNoScript.matchAll(/<h1\b[^>]*>/gi)];
  if (h1s.length !== 1 && rel !== '404.html') errors.push(`${rel}: ${h1s.length} <h1> (expected 1)`);

  // skip link + main id
  if (!/class="skip-link"/.test(html)) errors.push(`${rel}: missing skip-to-main link`);
  const mainM = html.match(/<main([^>]*)>/i);
  if (!mainM || !/\bid="[^"]+"/.test(mainM[1])) errors.push(`${rel}: <main> missing id`);

  // inputs accessible name (skip file inputs inside a labeled dropzone)
  for (const im of html.matchAll(/<input\b([^>]*)>/gi)) {
    const attrs = im[1];
    const type = (attrs.match(/type=["']([^"']+)["']/) || [])[1] || 'text';
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
    const hasAria = /aria-label(?:ledby)?=/.test(attrs);
    const hasId = /\bid="([^"]+)"/.exec(attrs);
    let hasLabel = false;
    if (hasId) { const id = hasId[1]; hasLabel = new RegExp(`<label[^>]+for=["']${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i').test(html); }
    // file input inside an aria-label'd dropzone is acceptable
    const inDropzone = type === 'file' && /class="dropzone"[^>]*aria-label=/.test(html);
    if (!hasAria && !hasLabel && !inDropzone) warnings.push(`${rel}: input type=${type} without programmatic label`);
  }

  // JSON-LD (strip plain <script> blocks first so string literals like '<script type="application/ld+json">'+... inside tool JS are not matched)
  const htmlLdOnly = html.replace(/<script(?![^>]*application\/ld\+json)[^>]*>[\s\S]*?<\/script>/gi, '');
  for (const jm of htmlLdOnly.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    stats.jsonldBlocks++;
    let j;
    try { j = JSON.parse(jm[1]); } catch (e) { stats.jsonldErrors++; errors.push(`${rel}: invalid JSON-LD (${e.message.slice(0, 60)})`); continue; }
    const arr = Array.isArray(j) ? j : (j['@graph'] || [j]);
    for (const n of arr) {
      if (n && n['@type'] === 'BlogPosting' && n.datePublished) {
        if (n.datePublished === PLACEHOLDER_DATE || n.datePublished < REPO_START)
          errors.push(`${rel}: BlogPosting datePublished ${n.datePublished} is a placeholder predating repo`);
        if (n.dateModified === PLACEHOLDER_DATE || (n.dateModified && n.dateModified < REPO_START))
          errors.push(`${rel}: BlogPosting dateModified ${n.dateModified} is a placeholder predating repo`);
      }
    }
  }

  // repeated sentence detection (recommendation)
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const s of text.split(/(?<=[.!?])\s+/)) {
    const t = s.trim();
    if (t.length >= 40 && t.length < 200) (sentPages[t] ||= new Set()).add(rel);
  }
}

// duplicate titles/descriptions
for (const [t, c] of Object.entries(titles)) if (c > 1) errors.push(`duplicate <title> (${c}x): ${t.slice(0, 60)}`);
for (const [d, c] of Object.entries(descs)) if (c > 1) errors.push(`duplicate meta description (${c}x): ${d.slice(0, 60)}`);

// repeated boilerplate warnings
for (const [s, set] of Object.entries(sentPages)) if (set.size >= 8) warnings.push(`repeated sentence on ${set.size} pages: ${s.slice(0, 70)}`);

// tool functional coverage (optional external register; absent in a bare checkout)
const regPath = 'Reports/GSC/evidence/r2-tool-functional-final-2026-12-05.csv';
const regAbs = path.join(ROOT, '..', regPath);
try {
  const lines = fs.readFileSync(regAbs, 'utf8').split('\n').slice(1).filter(Boolean);
  for (const line of lines) {
    const m = line.match(/^"([^"]+)","([^"]+)"/);
    if (m && m[2] === 'FAIL') errors.push(`tool FAIL in register: ${m[1]}`);
  }
} catch (e) {
  // Optional cross-check only: never fail the gate, but emit a clear diagnostic
  // (project page checks above are still fully enforced).
  console.error(`DIAGNOSTIC: optional tool functional register not readable at ${regAbs} (${e.code || e.message}); skipping tool-FAIL cross-check.`);
}

// report (write evidence; must never crash when the external Reports/ tree is absent)
const out = { generated: new Date().toISOString(), stats, errorCount: errors.length, warningCount: warnings.length, errors: errors.slice(0, 200), warnings: warnings.slice(0, 120) };
const json = JSON.stringify(out, null, 2);
const outPath = path.join(ROOT, '..', 'Reports/GSC/evidence/r2-quality-gate-latest.json');
try {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, json);
} catch (e) {
  const local = path.join(ROOT, 'r2-quality-gate-latest.json');
  try {
    fs.writeFileSync(local, json);
    console.error(`DIAGNOSTIC: could not write external evidence to ${outPath} (${e.code || e.message}); wrote repository-local fallback ${local}.`);
  } catch (e2) {
    console.error(`DIAGNOSTIC: could not write evidence externally (${e.code || e.message}) or to repository-local fallback (${e2.code || e2.message}); gate result is unaffected.`);
  }
}
console.log(`Quality gate: ${stats.pages} pages (${stats.tools} tools, ${stats.blog} posts), ${stats.jsonldBlocks} JSON-LD blocks.`);
console.log(`ERRORS: ${errors.length}`);
errors.slice(0, 30).forEach((e) => console.log('  ✗ ' + e));
console.log(`WARNINGS: ${warnings.length}`);
warnings.slice(0, 15).forEach((w) => console.log('  ! ' + w));
if (errors.length) { console.error('\nQUALITY GATE FAILED'); process.exit(1); }
console.log('\nQUALITY GATE PASSED');