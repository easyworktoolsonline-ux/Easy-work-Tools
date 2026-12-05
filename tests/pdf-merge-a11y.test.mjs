import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(relative) {
  return fs.readFileSync(path.join(REPO, relative), 'utf8');
}

test('pdf-merge file input exposes an accessible name (EWT-SEO-007)', () => {
  const html = read('tools/pdf-merge/index.html');
  const input = html.match(/<input\b[^>]*\bid="fileInput"[^>]*>/i);
  assert.ok(input, 'expected a file input with id="fileInput"');
  assert.match(
    input[0],
    /\baria-label="[^"]+"/i,
    'file input must carry a non-empty aria-label',
  );
});

test('pdf-merge dropzone keeps its button role and label', () => {
  const html = read('tools/pdf-merge/index.html');
  const dropzone = html.match(/<div\b[^>]*\bid="dropzone"[^>]*>/i);
  assert.ok(dropzone, 'expected a dropzone element');
  assert.match(dropzone[0], /\brole="button"/i);
  assert.match(dropzone[0], /\baria-label="[^"]+"/i);
  assert.match(dropzone[0], /\btabindex="0"/i);
});