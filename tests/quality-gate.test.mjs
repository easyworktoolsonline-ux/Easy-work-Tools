// Release gate: run the permanent quality validator and fail the test suite if it fails.
// Keeps `npm test` enforcing the rules in AGENTS.md "Permanent quality gates".
import { test } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

test('quality gate passes (content, SEO, schema, a11y, tool coverage)', () => {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/validate-quality.mjs')], {
    cwd: root,
    encoding: 'utf8',
    timeout: 120000,
  });
  const out = (r.stdout || '') + (r.stderr || '');
  assert.strictEqual(r.status, 0, `Quality gate failed (exit ${r.status}):\n${out.slice(0, 4000)}`);
  assert.match(out, /QUALITY GATE PASSED/);
});