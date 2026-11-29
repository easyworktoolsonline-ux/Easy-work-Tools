/* Targeted checks for the homepage "Our Most Popular Tools" (Old Tools) grid.
 *
 * This section is a display-only reorder. The tests below lock down three
 * things: the exact 28-card set is preserved, categories first appear in the
 * declared CATEGORIES order at evenly spaced slots, and the generated homepage
 * uses that order without changing card markup or metadata. */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../scripts/categories.mjs';
import {
  ALL_TAB, CARD_SLOTS, POPULAR_PICKS, assertPopularTools,
  categoryOf, selectTools, slugByTitle, toolKey
} from '../scripts/popular-tools.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const tools = JSON.parse(read('tools-manifest.json'));
const byTitle = slugByTitle();
const selected = () => selectTools(tools, ALL_TAB, byTitle);
const catsOf = (list) => list.map((t) => categoryOf(t, byTitle));

function popularFromHtml() {
  const html = read('index.html');
  const start = html.indexOf('<!-- ewt:cards:start -->');
  const end = html.indexOf('<!-- ewt:cards:end -->', start);
  assert.ok(start >= 0 && end > start, 'homepage toolsGrid card markers are missing');
  const grid = html.slice(start, end);
  return [...grid.matchAll(/<a class="card" href="([^"]+)" data-cat="([^"]+)"[^>]*data-title="([^"]+)"/g)]
    .map((m) => ({
      key: toolKey(m[1].replace(/^https:\/\/easyworktools\.online\//, '')),
      cat: m[2],
      title: m[3]
    }));
}

/* The original All Tools sample is one curated pick per category plus the
 * first AI Write tools needed to fill the remaining slots. Comparing sets keeps
 * the test order-independent, so only a real add/drop/swap can fail it. */
function expectedKeySet() {
  const nonAiPicks = CATEGORIES
    .filter((c) => c.slug !== 'ai-write')
    .map((c) => POPULAR_PICKS[c.slug]);
  const aiSlots = CARD_SLOTS - nonAiPicks.length;
  const aiPick = POPULAR_PICKS['ai-write'];
  /* The curated AI Write pick is inserted first by selectTools(), then the
   * earliest remaining AI Write tools fill the rest of that category's slots. */
  const aiTools = [aiPick, ...tools
    .filter((t) => categoryOf(t, byTitle) === 'ai-write' && toolKey(t.url) !== aiPick)
    .map((t) => toolKey(t.url))
    .slice(0, aiSlots - 1)];
  return new Set([...nonAiPicks, ...aiTools]);
}

test('popular: build-time assertions accept the balanced selection', () => {
  assert.deepEqual(assertPopularTools(tools, byTitle), []);
});

test('popular: all 28 originally selected tools are preserved', () => {
  const list = selected();
  const keys = list.map((t) => toolKey(t.url));
  assert.equal(list.length, CARD_SLOTS);
  assert.equal(new Set(keys).size, keys.length, 'no duplicate tool');
  assert.deepEqual(new Set(keys), expectedKeySet());
});

test('popular: first cards follow the declared category order at even slots', () => {
  const cats = catsOf(selected());
  const expectedCats = CATEGORIES.map((c) => c.slug);
  const firstCats = cats.filter((c, i) => cats.indexOf(c) === i);
  const firstSlots = expectedCats.map((c) => cats.indexOf(c));
  const expectedSlots = expectedCats.map(
    (_, i) => Math.round(i * (CARD_SLOTS - 1) / (expectedCats.length - 1))
  );

  assert.deepEqual(firstCats, expectedCats);
  assert.deepEqual(firstSlots, expectedSlots);
  assert.deepEqual(expectedSlots, [0, 3, 6, 9, 12, 15, 18, 21, 24, 27]);
});

test('popular: no desktop row is a solid block of AI Write tools', () => {
  const cats = catsOf(selected());
  for (let i = 0; i + 4 <= cats.length; i += 4) {
    const row = cats.slice(i, i + 4);
    assert.ok(row.some((c) => c !== 'ai-write'), `desktop row ${i / 4 + 1} is all AI Write`);
  }
  let streak = 0;
  for (const cat of cats) {
    streak = cat === 'ai-write' ? streak + 1 : 0;
    assert.ok(streak <= 3, 'more than three consecutive AI Write cards');
  }
});

test('popular: generated homepage uses the balanced order unchanged', () => {
  const list = selected();
  const html = popularFromHtml();
  assert.equal(html.length, list.length);
  assert.deepEqual(html.map((h) => h.key), list.map((t) => toolKey(t.url)));
  assert.deepEqual(html.map((h) => h.cat), catsOf(list));
  assert.deepEqual(html.map((h) => h.title), list.map((t) => String(t.title).trim()));
});
