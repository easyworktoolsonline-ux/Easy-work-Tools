// Shared helpers for content management CRUD routes.
// Used by tools.js, blogs.js, resources.js, and their [id] sub-routes.

export const CONTENT_TYPES = new Set(['tools', 'blogs', 'resources']);

export function kvKey(type, slug) {
  return `${type.slice(0, -1)}:${slug}`; // tool:<slug>, blog:<slug>, resource:<slug>
}

export function defaultMetadata(type, slug, body = {}) {
  const now = new Date().toISOString();
  const base = {
    slug,
    title: body.title || '',
    description: body.description || '',
    category: body.category || 'General',
    tags: body.tags || [],
    status: body.status || 'live',
    lastModified: now,
    createdAt: body.createdAt || now,
    contentType: type,
  };
  if (type === 'tools') {
    base.url = body.url || `tools/${slug}/`;
    base.iconKey = body.iconKey || 'default';
  }
  if (type === 'blogs') {
    base.url = body.url || `blog/${slug}`;
  }
  return base;
}

export async function handleList({ request, env, parsed }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }
  try {
    const prefix = `${parsed.type.slice(0, -1)}:`;
    const listing = await kv.list({ prefix });
    const items = [];
    for (const key of listing.keys) {
      const val = await kv.get(key.name, { type: 'json' });
      if (val) items.push(val);
    }
    items.sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
    return Response.json({ ok: true, items, count: items.length, type: parsed.type });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function handleItemGet({ request, env, parsed }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }
  try {
    const val = await kv.get(kvKey(parsed.type, parsed.slug), { type: 'json' });
    if (!val) {
      return Response.json({ ok: false, error: 'not-found' }, { status: 404 });
    }
    return Response.json({ ok: true, ...val });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function handleItemPut({ request, env, parsed }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json({ ok: false, error: 'invalid-body' }, { status: 400 });
  }

  try {
    const existing = await kv.get(kvKey(parsed.type, parsed.slug), { type: 'json' });
    const metadata = defaultMetadata(parsed.type, parsed.slug, body);
    if (existing) {
      metadata.createdAt = existing.createdAt || metadata.createdAt;
      metadata.status = body.status !== undefined ? body.status : existing.status;
    }
    metadata.lastModified = new Date().toISOString();
    const record = { ...metadata, ...body };
    await kv.put(kvKey(parsed.type, parsed.slug), JSON.stringify(record));
    return Response.json({ ok: true, slug: parsed.slug, record });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function handleItemDelete({ request, env, parsed }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }

  try {
    const existing = await kv.get(kvKey(parsed.type, parsed.slug), { type: 'json' });
    if (!existing) {
      return Response.json({ ok: false, error: 'not-found' }, { status: 404 });
    }
    existing.status = 'deleted';
    existing.lastModified = new Date().toISOString();
    await kv.put(kvKey(parsed.type, parsed.slug), JSON.stringify(existing));
    return Response.json({ ok: true, slug: parsed.slug, status: 'deleted' });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function handleCreate({ request, env, parsed }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json({ ok: false, error: 'invalid-body' }, { status: 400 });
  }

  const slug = body.slug || '';
  if (!slug) {
    return Response.json({ ok: false, error: 'missing-slug' }, { status: 400 });
  }

  try {
    const existing = await kv.get(kvKey(parsed.type, slug), { type: 'json' });
    if (existing) {
      return Response.json({ ok: false, error: 'already-exists', slug }, { status: 409 });
    }
    const now = new Date().toISOString();
    const metadata = defaultMetadata(parsed.type, slug, body);
    metadata.createdAt = now;
    metadata.lastModified = now;
    const record = { ...metadata, ...body };
    await kv.put(kvKey(parsed.type, slug), JSON.stringify(record));
    return Response.json({ ok: true, slug, record }, { status: 201 });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function handleSeed(env) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }

  let seeded = 0;
  const errors = [];

  try {
    const manifestResp = await fetch('https://easyworktools.online/tools-manifest.json');
    if (manifestResp.ok) {
      const tools = await manifestResp.json();
      for (const tool of tools) {
        const slug = tool.url.replace(/^tools\//, '').replace(/\/$/, '');
        const key = kvKey('tools', slug);
        const existing = await kv.get(key, { type: 'json' });
        if (!existing) {
          const record = {
            ...tool,
            slug,
            status: 'live',
            lastModified: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            contentType: 'tools',
          };
          await kv.put(key, JSON.stringify(record));
          seeded++;
        }
      }
    }
  } catch (err) {
    errors.push(`tools: ${err.message}`);
  }

  try {
    const manifestResp = await fetch('https://easyworktools.online/blog-manifest.json');
    if (manifestResp.ok) {
      const blogs = await manifestResp.json();
      for (const blog of blogs) {
        const slug = blog.url.replace(/^blog\//, '');
        const key = kvKey('blogs', slug);
        const existing = await kv.get(key, { type: 'json' });
        if (!existing) {
          const record = {
            ...blog,
            slug,
            status: 'live',
            lastModified: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            contentType: 'blogs',
          };
          await kv.put(key, JSON.stringify(record));
          seeded++;
        }
      }
    }
  } catch (err) {
    errors.push(`blogs: ${err.message}`);
  }

  return Response.json({ ok: true, seeded, errors });
}

export async function handleIndexingStatusPost({ request, env }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json({ ok: false, error: 'invalid-body' }, { status: 400 });
  }

  const { url: targetUrl, indexed, issues, status, lastCrawlTime } = body;
  if (!targetUrl) {
    return Response.json({ ok: false, error: 'missing-url' }, { status: 400 });
  }

  try {
    const record = {
      url: targetUrl,
      indexed: indexed !== undefined ? indexed : null,
      issues: issues || [],
      status: status || 'pending',
      lastChecked: new Date().toISOString(),
      lastCrawlTime: lastCrawlTime || null,
    };
    await kv.put(`indexing:${encodeURIComponent(targetUrl)}`, JSON.stringify(record));
    return Response.json({ ok: true, url: targetUrl, record });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}

export async function handleIndexingStatusGet({ env }) {
  const kv = env.CONTENT_KV;
  if (!kv) {
    return Response.json({ ok: false, error: 'CONTENT_KV binding not configured' }, { status: 503 });
  }
  try {
    const listing = await kv.list({ prefix: 'indexing:' });
    const statuses = [];
    for (const key of listing.keys) {
      const val = await kv.get(key.name, { type: 'json' });
      if (val) statuses.push({ key: key.name.replace('indexing:', ''), ...val });
    }
    statuses.sort((a, b) => (b.lastChecked || 0) - (a.lastChecked || 0));
    return Response.json({ ok: true, statuses });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
}
