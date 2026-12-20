// AI Edit — Cloudflare Pages Function.
// Route: POST /api/ai/edit
// Body: { contentType: "tool"|"blog", slug, instructions, currentContent }
// Calls Workers AI (@cf/google/gemma-4-26b-a4b-it) to rewrite/improve content.
// Returns suggested new content for user review.
// Auth: ADMIN_TOKEN via X-Admin-Token header or Authorization: Bearer.
// Workers AI binding: AI (configured in Cloudflare Pages dashboard).

import { checkAdminAuth } from '../admin-auth.js';

const MODEL = '@cf/google/gemma-4-26b-a4b-it';

function buildPrompt(contentType, instructions, currentContent) {
  return `You are an expert content editor for EasyWorkTools.online, a free online tools website.

Task: Edit the following ${contentType} content according to the user's instructions.

Content type: ${contentType}
Instructions: ${instructions}

Current content:
---
${currentContent}
---

Return ONLY the edited content, with no explanations, no markdown code fences, no preamble, no postamble. Just the revised content text.`;
}

export async function onRequestPost({ request, env }) {
  const authResponse = checkAdminAuth(env, request);
  if (authResponse) return authResponse;

  const ai = env.AI;
  if (!ai) {
    return Response.json(
      { ok: false, error: 'workers-ai-not-configured', message: 'Workers AI binding not configured' },
      { status: 503 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return Response.json({ ok: false, error: 'invalid-body' }, { status: 400 });
  }

  const { contentType, slug, instructions, currentContent } = body;

  if (!contentType || !['tool', 'blog'].includes(contentType)) {
    return Response.json({ ok: false, error: 'invalid-content-type' }, { status: 400 });
  }
  if (!slug) {
    return Response.json({ ok: false, error: 'missing-slug' }, { status: 400 });
  }
  if (!instructions || !instructions.trim()) {
    return Response.json({ ok: false, error: 'missing-instructions' }, { status: 400 });
  }
  if (currentContent === undefined) {
    return Response.json({ ok: false, error: 'missing-current-content' }, { status: 400 });
  }

  try {
    const prompt = buildPrompt(contentType, instructions, currentContent);
    const response = await ai.run(MODEL, {
      messages: [
        { role: 'system', content: 'You are a helpful content editor.' },
        { role: 'user', content: prompt },
      ],
      max_completion_tokens: 2000,
      temperature: 0.7,
    });

    let suggestedContent = '';
    if (response && response.response) {
      suggestedContent = response.response;
    } else if (response && response.choices && response.choices[0]?.message?.content) {
      suggestedContent = response.choices[0].message.content;
    } else if (typeof response === 'string') {
      suggestedContent = response;
    } else {
      suggestedContent = JSON.stringify(response);
    }

    return Response.json({
      ok: true,
      contentType,
      slug,
      suggestedContent,
      instructions,
    });
  } catch (err) {
    return Response.json({ ok: false, error: 'ai-error', message: err.message }, { status: 500 });
  }
}
