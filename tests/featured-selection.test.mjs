/* Targeted checks for the homepage Featured Tools section. */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from '../scripts/categories.mjs';
import { selectFeaturedTools } from '../scripts/popular-tools.mjs';
import { slugByTitle } from '../scripts/popular-tools.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');
const tools = JSON.parse(read('tools-manifest.json'));
const byTitle = slugByTitle();

function featuredFromHtml() {
  const html = read('index.html');
  return [...html.matchAll(/<li class="cf-item"[^>]*data-cat="([^"]+)"[^>]*data-cat-label="([^"]+)"[^>]*>[\s\S]*?<a class="cf-card" href="([^"]+)"[\s\S]*?<h3 class="cf-card__title">([^<]+)<\/h3>/g)]
    .map((m) => ({ cat: m[1], label: m[2], href: m[3], title: m[4] }));
}

test('featured: one curated tool per represented category', () => {
  const selected = selectFeaturedTools(tools, byTitle);
  const cats = selected.map((t) => byTitle.get(t.category));
  assert.equal(selected.length, CATEGORIES.length);
  assert.equal(new Set(cats).size, cats.length, 'no category appears twice');
  assert.equal(new Set(selected.map((t) => t.url)).size, selected.length, 'no duplicate tool');
  assert.equal(selected.filter((t) => byTitle.get(t.category) === 'ai-write').length, 1);
});

test('featured: generated homepage matches the one-per-category selection', () => {
  const selected = selectFeaturedTools(tools, byTitle);
  const htmlItems = featuredFromHtml();
  assert.equal(htmlItems.length, selected.length);
  assert.deepEqual(
    htmlItems.map((i) => i.cat),
    selected.map((t) => byTitle.get(t.category))
  );
  const htmlTitles = htmlItems.map((i) => i.title.trim());
  const selectedTitles = selected.map((t) => String(t.title).trim());
  assert.deepEqual(htmlTitles, selectedTitles);
});

test('featured: category colour tokens match the category cards', () => {
  const css = read('assets-src/styles.css');
  const categoryModule = read('scripts/categories.mjs');
  for (const category of CATEGORIES) {
    assert.match(css, new RegExp(`--cat-${category.slug}:${category.c1}`, 'i'), `${category.slug} token drift`);
    assert.match(css, new RegExp(`\\[data-cat="${category.slug}"\\]\\{--cat-color:var\\(--cat-${category.slug}\\)`));
    assert.ok(categoryModule.includes(`slug: '${category.slug}'`), `${category.slug} missing from categories.mjs`);
  }
});
