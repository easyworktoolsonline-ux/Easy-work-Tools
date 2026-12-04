// IndexNow submission for EasyWorkTools.online.
//
// IndexNow (https://www.indexnow.org/) is a push protocol that tells
// participating search engines (Bing, Yandex, Seznam, Naver and others) that a
// URL changed, so they can recrawl immediately instead of waiting for a
// scheduled crawl. The key file (indexnow-key.txt) is hosted at the site root
// and is PUBLIC by design: the protocol requires the key to be readable by the
// search engine, so it is not a secret and must not be treated as one.
//
// Usage:
//   node scripts/indexnow-submit.mjs            # submit every sitemap URL
//   node scripts/indexnow-submit.mjs --dry-run  # print the payload, send nothing
//   node scripts/indexnow-submit.mjs --limit 50 # submit only the first N URLs
//
// The script is idempotent and safe to re-run: IndexNow de-duplicates and
// rate-limits on the engine side. It never writes to the repository and never
// logs the key.

import { readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const HOST = 'easyworktools.online';
const KEY = readFileSync(path.join(ROOT, 'indexnow-key.txt'), 'utf8').trim();
const KEY_LOCATION = `https://${HOST}/indexnow-key.txt`;
const ENDPOINT = 'https://api.indexnow.org/indexnow';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const limitArg = args.find((a) => a.startsWith('--limit'));
const limit = limitArg ? Number(limitArg.split('=')[1] || limitArg.split(' ')[1] || 0) : 0;

function sitemapUrls() {
  const xml = readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const urls = [];
  const re = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  while ((m = re.exec(xml)) !== null) urls.push(m[1].trim());
  return urls;
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function submit(urlList) {
  const payload = JSON.stringify({
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  });
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: payload,
  });
  return res.status;
}

const all = sitemapUrls();
const list = limit > 0 ? all.slice(0, limit) : all;

if (list.length === 0) {
  console.error('No URLs found in sitemap.xml');
  process.exit(1);
}

console.log(`IndexNow: ${list.length} URL(s) from sitemap.xml -> ${ENDPOINT}`);
if (dryRun) {
  console.log(JSON.stringify({ host: HOST, keyLocation: KEY_LOCATION, urlList: list.slice(0, 3) }, null, 2));
  console.log('dry-run: nothing sent');
  process.exit(0);
}

// IndexNow accepts up to 10,000 URLs per request; batch conservatively.
let ok = 0;
let failed = 0;
for (const batch of chunk(list, 5000)) {
  try {
    const status = await submit(batch);
    if (status === 200 || status === 202) {
      ok += batch.length;
      console.log(`  batch ${batch.length}: HTTP ${status} accepted`);
    } else {
      failed += batch.length;
      console.error(`  batch ${batch.length}: HTTP ${status} rejected`);
    }
  } catch (err) {
    failed += batch.length;
    console.error(`  batch ${batch.length}: ${err.message}`);
  }
}

console.log(`IndexNow done: ${ok} accepted, ${failed} failed`);
if (failed > 0 && ok === 0) process.exit(1);