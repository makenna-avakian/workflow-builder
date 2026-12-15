/**
 * Example serverless function: POST /api/draft
 *
 * NOT deployed with the GitHub Pages demo. It shows how a real backend would
 * keep the Anthropic API key server-side while the static app calls it.
 *
 * Uses Web-standard Request/Response, so it runs as-is on Vercel (Node.js
 * runtime, `export function POST`) and adapts easily to Netlify, Cloudflare
 * Workers or Deno. See examples/server/README.md, and local-dev.mjs for
 * running it with plain Node.
 *
 * Environment variables (never hardcode them):
 *   ANTHROPIC_API_KEY  required
 *   ANTHROPIC_MODEL    optional, defaults to DEFAULT_MODEL below
 *   ALLOWED_ORIGIN     optional, CORS origin allowed to call this endpoint
 */
import { buildUserMessage, DRAFT_TOOL, SYSTEM_PROMPT } from '../prompt.mjs';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
// Check https://docs.anthropic.com for current model ids and override via env.
const DEFAULT_MODEL = 'claude-sonnet-5-5';
const MAX_CLAUSES = 300;
const MAX_CHARS = 60_000;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN ?? 'https://makenna-avakian.github.io',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...corsHeaders() } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return json({ error: 'Server is missing ANTHROPIC_API_KEY.' }, 500);

  let input;
  try {
    input = await request.json();
  } catch {
    return json({ error: 'Body must be JSON.' }, 400);
  }

  // Validate the request: { title: string, clauses: [{ id, label, text }] }
  const clauses = Array.isArray(input?.clauses) ? input.clauses : null;
  if (!clauses || clauses.length === 0 || clauses.length > MAX_CLAUSES) {
    return json({ error: `Send between 1 and ${MAX_CLAUSES} clauses.` }, 400);
  }
  if (!clauses.every((c) => typeof c?.id === 'string' && typeof c?.label === 'string' && typeof c?.text === 'string')) {
    return json({ error: 'Each clause needs string id, label and text.' }, 400);
  }
  const totalChars = clauses.reduce((n, c) => n + c.text.length, 0);
  if (totalChars > MAX_CHARS) return json({ error: `Regulation is too long (max ${MAX_CHARS} characters).` }, 413);
  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim().slice(0, 200) : 'Regulation';

  let upstream;
  try {
    upstream = await fetch(ANTHROPIC_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: 8000,
        temperature: 0,
        system: SYSTEM_PROMPT,
        tools: [DRAFT_TOOL],
        tool_choice: { type: 'tool', name: DRAFT_TOOL.name },
        messages: [{ role: 'user', content: buildUserMessage({ title, clauses }) }],
      }),
    });
  } catch {
    return json({ error: 'Could not reach the Anthropic API.' }, 502);
  }

  if (!upstream.ok) {
    // Pass through rate limiting / overload so the client can show "try again".
    const status = upstream.status === 429 || upstream.status === 529 ? upstream.status : 502;
    console.error('Anthropic API error', upstream.status, await upstream.text().catch(() => ''));
    return json({ error: 'The drafting model returned an error.' }, status);
  }

  const message = await upstream.json();
  const toolUse = Array.isArray(message?.content) ? message.content.find((block) => block.type === 'tool_use') : undefined;
  if (!toolUse?.input || !Array.isArray(toolUse.input.items)) {
    return json({ error: 'The model did not return a structured draft.' }, 502);
  }

  // The browser re-validates everything (clause ids, shapes, confidence).
  return json({
    name: toolUse.input.name,
    startStepId: toolUse.input.startStepId,
    items: toolUse.input.items,
  });
}
