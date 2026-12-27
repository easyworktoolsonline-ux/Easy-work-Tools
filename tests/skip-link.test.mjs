import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir, acc) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'state' || e.name === '_work') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

const htmlFiles = walk(REPO, []).filter((f) => {
  const rel = path.relative(REPO, f).replace(/\\/g, '/');
  return !rel.startsWith('ads/') && !rel.startsWith('tests/tool-fixtures/');
});

test('skip link exists with an accessible name and targets #main-content on every page', () => {
  for (const f of htmlFiles) {
    const html = fs.readFileSync(f, 'utf8');
    const rel = path.relative(REPO, f).replace(/\\/g, '/');
    const m = html.match(/<a\b[^>]*class="skip-link"[^>]*>([\s\S]*?)<\/a>/i);
    assert.ok(m, `${rel}: missing <a class="skip-link">`);
    assert.ok(m[1].trim().length > 0, `${rel}: skip link has no accessible name`);
    assert.match(m[0], /href="#main-content"/, `${rel}: skip link must target #main-content`);
    assert.match(html, /id="main-content"/, `${rel}: missing #main-content target`);
  }
});

test('skip link is not rendered as a navbar item', () => {
  for (const f of htmlFiles) {
    const html = fs.readFileSync(f, 'utf8');
    const rel = path.relative(REPO, f).replace(/\\/g, '/');
    const skipIdx = html.search(/<a\b[^>]*class="skip-link"/i);
    assert.ok(skipIdx >= 0, `${rel}: missing skip link`);
    const headerIdx = html.search(/<header\b/i);
    if (headerIdx >= 0) {
      assert.ok(skipIdx < headerIdx, `${rel}: skip link must precede the navbar <header>, not sit inside it`);
    }
    // The skip link must not carry navbar link styling hooks.
    const m = html.match(/<a\b[^>]*class="skip-link"[^>]*>/i);
    assert.doesNotMatch(m[0], /nav-link|nav-links/, `${rel}: skip link must not be a nav-links item`);
  }
});

test('built stylesheet hides the skip link off-screen and reveals it on focus', () => {
  const css = fs.readFileSync(path.join(REPO, 'assets/styles.css'), 'utf8');
  const base = css.match(/\.skip-link\{([^}]*)\}/i);
  assert.ok(base, 'built CSS missing .skip-link base rule');
  // Off-screen / clipped until focused (any accepted visually-hidden technique).
  assert.match(base[1], /left:\s*-9999px|clip|transform:\s*translate|width:\s*1px|height:\s*1px|overflow:\s*hidden/i,
    '.skip-link base rule must hide the link visually');
  const focus = css.match(/\.skip-link:focus\{([^}]*)\}/i);
  assert.ok(focus, 'built CSS missing .skip-link:focus rule');
  assert.match(focus[1], /left:\s*0|position:\s*fixed|clip:\s*auto|transform:\s*none|width:\s*auto|height:\s*auto/i,
    '.skip-link:focus must make the link visible');
});

test('pages reference the current cache-bust version so the hiding CSS cannot be served stale', () => {
  for (const f of htmlFiles) {
    const html = fs.readFileSync(f, 'utf8');
    const rel = path.relative(REPO, f).replace(/\\/g, '/');
    assert.doesNotMatch(html, /styles\.css\?v=2/, `${rel}: stale stylesheet version ?v=2 must be bumped`);
    assert.match(html, /styles\.css\?v=3/, `${rel}: must reference styles.css?v=3`);
  }
});