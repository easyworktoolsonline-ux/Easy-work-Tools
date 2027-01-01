import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

test('PDF Editor keeps processing code out of the initial upload page', () => {
  const page = new URL('../tools/pdf-editor/index.html', import.meta.url);
  const html = readFileSync(page, 'utf8');
  const entry = html.match(/<script[^>]+src="([^"]+)"[^>]+id="editor-module"/)?.[1];
  assert.ok(entry);
  const module = new URL(entry, page);
  const code = readFileSync(module, 'utf8');
  assert.ok(gzipSync(code).length < 160 * 1024, 'Check for PDF libraries in the startup bundle');
  const engine = code.match(/import\(['"](.+?pdf-engine[^'"]+\.js)['"]\)/)?.[1];
  const warm = html.match(/link\.href = ['"]([^'"]+pdf-engine[^'"]+\.js)['"]/)?.[1];
  assert.ok(engine && warm);
  const target = new URL(engine, module);
  assert.equal(new URL(warm, page).href, target.href);
  assert.match(readFileSync(target, 'utf8'), /pdf\.worker\.min-/);
});
