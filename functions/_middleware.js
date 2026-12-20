// Edge middleware: canonical host + internal-file protection.
//
// Two jobs, both at the edge, before any static asset is served.
//
// 1. CANONICAL HOST.
//    This site is reachable on multiple hostnames (the Cloudflare Pages
//    default *.pages.dev domain, the www subdomain, and the apex domain).
//    Serving identical content on more than one hostname causes duplicate-
//    content SEO issues and splits link/ranking signals. Every non-canonical
//    hostname is permanently redirected to the single canonical domain:
//    https://easyworktools.online
//
// 2. INTERNAL FILES MUST NOT BE PUBLIC.
//    Cloudflare Pages publishes every file in the repository, so /README.md,
//    /package.json, /schema.sql, the scripts/ and apps-script/ directories and
//    similar development files were all being served with HTTP 200 to anyone
//    who asked. They are not part of the website and are now answered with 410
//    Gone. _redirects cannot do this - it only supports 3xx status codes - so a
//    Pages Function is the correct tool.
//
//    Public on purpose, and therefore NOT blocked here:
//      /tools-manifest.json  - the client-side search reads it at runtime
//      /blog-manifest.json, /llms.txt, /ai-catalog.json - advertised indexes
//      /robots.txt, /sitemap.xml, /.well-known/security.txt
//
// Local development hosts are left untouched so `wrangler pages dev` and
// similar local previews keep working. Cloudflare Pages preview deployments
// are also served locally by this Function, but only for a non-main branch
// on a genuine *.easy-work-tools.pages.dev hostname. Production branch
// deployments still redirect to the canonical domain.

const CANONICAL_HOST = 'easyworktools.online';
const SKIP_HOSTS = new Set(['localhost', '127.0.0.1']);
const PAGES_HOST = 'easy-work-tools.pages.dev';
const PAGES_PREVIEW_SUFFIX = `.${PAGES_HOST}`;

function isPagesPreview(context, hostname) {
  const branch = context.env?.CF_PAGES_BRANCH;
  return typeof branch === 'string'
    && branch.length > 0
    && branch !== 'main'
    && hostname !== PAGES_HOST
    && hostname.endsWith(PAGES_PREVIEW_SUFFIX);
}

// Exact paths that must never be served. Compared against a decoded,
// normalized path so encoded variants cannot bypass the check.
const PRIVATE_EXACT = new Set([
  '/readme.md',
  '/package.json',
  '/package-lock.json',
  '/schema.sql',
  '/_headers',
  '/_redirects',
  '/metadata.json',
  '/server.ts',
  '/vite.config.ts',
  '/tsconfig.json',
  '/.env',
  '/.env.example',
  '/open_source_licenses.md',
  '/tool_inventory_tracker.md',
  '/pdf_sejda_comparison_matrix.md',
  '/assets/vendor/readme.md'
]);

// Directory prefixes whose entire contents are development-only.
const PRIVATE_PREFIXES = [
  '/scripts/',
  '/apps-script/',
  '/functions/',
  '/src/',
  '/assets-src/',
  '/_work/',
  '/node_modules/'
];

function normalizedPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (_) {
    return null;
  }
  decoded = decoded.replace(/\\/g, '/');
  const parts = [];
  for (const part of decoded.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
      continue;
    }
    parts.push(part);
  }
  return '/' + parts.join('/');
}

function hasDotfileSegment(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  return segments.some(segment => segment.startsWith('.')
    && segment.toLowerCase() !== '.well-known');
}

function isPrivateFile(pathname) {
  if (pathname === null) return true;
  const p = pathname.toLowerCase();
  if (PRIVATE_EXACT.has(p)) return true;
  if (hasDotfileSegment(p)) return true;
  for (const prefix of PRIVATE_PREFIXES) {
    if (p === prefix.slice(0, -1) || p.startsWith(prefix)) return true;
  }
  return false;
}

function isInternalReport(pathname) {
  if (pathname === null) return false;
  const p = pathname.toLowerCase().replace(/\/+$/, '');
  return p === '/reports' || p.startsWith('/reports/');
}

// Permanently dead paths that Google still retries.
//
// Two shapes are pure crawl-waste artifacts and have never been served:
//   * nested category links such as /tools/<tool>/categories/<slug>/ or
//     /categories/<slug>/categories/<slug>/, produced by an older template
//     that emitted a relative "categories/..." href from a nested page;
//   * /docprops/... and /word/... parts of an Office document that some client
//     unpacked and requested as if it were a website.
//
// Category landing pages exist only at /categories/<slug>/ - exactly one
// "categories" segment, in the first position. Any other placement, or a
// repeated "categories" segment, can never be a real page. (Seen in the wild:
// /tools/<tool>/categories/<slug>/, /blog/categories/<slug>/ and
// /categories/<slug>/categories/<slug>/.)
//
// The 410 is only applied when the asset server really answers 404. Some dead
// shapes are covered by an explicit _redirects wildcard (for example
// /tools/pdf-images-converter/* -> /tools/pdf-to-jpg/), and those redirects
// must keep winning, so this check never runs before next().
const OFFICE_INTERNAL_PREFIXES = ['/docprops/', '/word/'];

function isDeadCrawlPath(pathname) {
  if (pathname === null) return false;
  const p = pathname.toLowerCase();
  if (OFFICE_INTERNAL_PREFIXES.some(prefix => p.startsWith(prefix))) return true;
  const segments = p.split('/').filter(Boolean);
  const categoryPositions = [];
  segments.forEach((segment, index) => {
    if (segment === 'categories') categoryPositions.push(index);
  });
  if (categoryPositions.length === 0) return false;
  return categoryPositions.length > 1 || categoryPositions[0] > 0;
}

function gone() {
  return new Response('410 Gone - this file is not part of the public website.', {
    status: 410,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex'
    }
  });
}

function reportNotFound() {
  return new Response('404 Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow'
    }
  });
}

import {
  checkAdminAuth,
} from './api/admin-auth.js';

const CONVERSION_SCRIPT = '<script src="/assets/conversion-tracking.js" defer></script>';
const CONVERSION_SCRIPT_MARKER = 'conversion-tracking.js';

// Paths protected by admin token authentication.
const PROTECTED_EXACT = ['/seo-dashboard', '/admin'];
const PROTECTED_PREFIXES = ['/api/gsc-', '/api/pagespeed', '/api/seo-dashboard', '/api/content', '/api/ai'];

function isProtectedPath(pathname) {
  if (PROTECTED_EXACT.includes(pathname)) return true;
  return PROTECTED_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

function injectConversionScript(html) {
  // Avoid duplicate injection if the page already references the script.
  if (html.indexOf(CONVERSION_SCRIPT_MARKER) !== -1) return html;
  const lower = html.toLowerCase();
  const bodyClose = lower.lastIndexOf('</body>');
  if (bodyClose === -1) return html;
  return html.slice(0, bodyClose) + CONVERSION_SCRIPT + html.slice(bodyClose);
}

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);

  if (url.hostname === CANONICAL_HOST
    || SKIP_HOSTS.has(url.hostname)
    || isPagesPreview(context, url.hostname)) {
    const path = normalizedPath(url.pathname);
    if (isInternalReport(path)) return reportNotFound();
    if (isPrivateFile(path)) return gone();

    // Admin auth check for protected routes (before calling next()).
    if (isProtectedPath(path)) {
      if (request.method === 'OPTIONS') {
        return next(); // Allow CORS preflight without auth
      }
      const authResponse = checkAdminAuth(env, request);
      if (authResponse) return authResponse;
    }

    // Only turn a genuine missing-asset 404 into 410, so _redirects wildcards
    // and real pages keep their existing behaviour.
    const response = await next();
    if (response.status === 404 && isDeadCrawlPath(path)) return gone();

    // Inject privacy-conscious conversion tracking into HTML responses.
    if (response.status === 200) {
      const ct = response.headers.get('content-type') || '';
      if (ct.includes('text/html')) {
        const html = await response.text();
        const modified = injectConversionScript(html);
        return new Response(modified, {
          status: response.status,
          statusText: response.statusText,
          headers: response.headers
        });
      }
    }
    return response;
  }

  url.hostname = CANONICAL_HOST;
  url.protocol = 'https:';
  return Response.redirect(url.toString(), 301);
}
