// Protected-file enforcement (AGENTS.md §8): ads.txt must keep its protected
// LF-normalized SHA-256, and no protected path may appear in the diff of the
// current feature branch against its base.
import { test } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PROTECTED_SHA256 = '4435B02125B2B2C5DAA6904B70ED69640A2C20750E180FCB9EBB9317266A0EEA';
const PROTECTED_PATHS = ['ads.txt'];

function adsTxtSha256() {
  const raw = fs.readFileSync(path.join(root, 'ads.txt'));
  const normalized = raw.toString('utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(normalized).digest('hex').toUpperCase();
}

function isGitAvailable() {
  const r = spawnSync('git', ['--version'], { encoding: 'utf8', timeout: 5000 });
  return r.status === 0;
}

test('ads.txt SHA-256 matches the protected value', () => {
  assert.equal(adsTxtSha256(), PROTECTED_SHA256, 'ads.txt has been modified (protected file)');
});

test('protected paths are absent from the feature branch diff', { skip: !isGitAvailable() && 'git not available' }, () => {
  const base = 'origin/main';
  const r = spawnSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: root, encoding: 'utf8' });
  assert.ok(r.status === 0, `git diff failed: ${r.stderr}`);
  const files = (r.stdout || '').split('\n').map((s) => s.trim()).filter(Boolean);
  for (const f of PROTECTED_PATHS) {
    assert.ok(!files.includes(f), `protected path ${f} must not appear in the diff: ${files.join(', ')}`);
  }
});
