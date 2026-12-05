import test from 'node:test';
import assert from 'node:assert/strict';
import { meta } from '../scripts/meta-tag.mjs';

test('reads a plain double-quoted description', () => {
  const html = '<meta name="description" content="A plain description.">';
  assert.equal(meta(html, 'description'), 'A plain description.');
});

test('does not truncate at an apostrophe inside a double-quoted value', () => {
  const html = '<meta name="description" content="Learn how to build a story premise around a character\'s want and flaw.">';
  assert.equal(
    meta(html, 'description'),
    "Learn how to build a story premise around a character's want and flaw.",
  );
});

test('reads a single-quoted attribute containing a double quote', () => {
  const html = "<meta name='description' content='He said \"hi\" once.'>";
  assert.equal(meta(html, 'description'), 'He said "hi" once.');
});

test('reads og:description via property attribute', () => {
  const html = '<meta property="og:description" content="Social preview text."/>';
  assert.equal(meta(html, 'og:description'), 'Social preview text.');
});

test('handles attributes in reverse order (content before name)', () => {
  const html = '<meta content="Reversed order." name="description">';
  assert.equal(meta(html, 'description'), 'Reversed order.');
});

test('returns empty string when the tag is absent', () => {
  assert.equal(meta('<meta name="robots" content="index,follow">', 'description'), '');
});

test('returns empty string for empty input or tag', () => {
  assert.equal(meta('', 'description'), '');
  assert.equal(meta('<meta name="description" content="x">', ''), '');
});

test('stops at the matching quote, not an embedded opposite quote', () => {
  const html = '<meta name="description" content="It\'s fine, and "quoted" is not.">';
  // A raw double quote cannot appear inside a double-quoted attribute, so the
  // value legitimately ends at the first unescaped double quote.
  assert.equal(meta(html, 'description'), "It's fine, and ");
});