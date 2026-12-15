# Example drafting backend (not deployed)

The GitHub Pages demo is a static site, so it **never** holds an API key and runs in
demo mode with pre-written sample drafts. This folder shows the minimal backend you
would run to enable live drafting with Claude.

```
Browser (Branchling)                       Your backend (this folder)            Anthropic
────────────────────                       ──────────────────────────            ─────────
splitIntoClauses(text)  ── POST /api/draft ──▶  validate input
{ title, clauses[] }                            add system prompt + tool schema ──▶ Messages API
                                                pull tool_use.input            ◀──
parseDraftItems() re-validates ◀── { name, startStepId, items[] }
human review → workflow
```

## Files

| File | What it is |
| --- | --- |
| `api/draft.mjs` | Web-standard `POST`/`OPTIONS` handler. Works on Vercel's Node runtime as-is. |
| `prompt.mjs` | System prompt, user message builder and the `emit_workflow_draft` tool schema (forced tool use = structured output). Mirrors [`docs/draft-prompt.md`](../../docs/draft-prompt.md). |
| `local-dev.mjs` | Zero-dependency Node server wrapper for local testing. |

## Run locally

```bash
# 1. Keep the key in your shell or an untracked env file, never in code.
export ANTHROPIC_API_KEY=your-key-here
export ALLOWED_ORIGIN=http://localhost:5173
node examples/server/local-dev.mjs

# 2. In another terminal, point the app at it and start Vite.
VITE_DRAFT_ENDPOINT=http://localhost:8787/api/draft npm run dev
```

Open the **Draft from regulation** tab and choose **Live AI (your backend)**.

## Deploy (optional)

Copy `api/` and `prompt.mjs` into a Vercel project (or adapt the handler for Netlify,
Cloudflare Workers or Deno), then set environment variables in the host's dashboard:

| Variable | Required | Notes |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | yes | Server-side only. |
| `ANTHROPIC_MODEL` | no | Defaults to the id in `api/draft.mjs`. Check Anthropic's docs for current model ids. |
| `ALLOWED_ORIGIN` | no | Defaults to `https://makenna-avakian.github.io`. |

Then rebuild the Pages site with `VITE_DRAFT_ENDPOINT` set (for example as a repository
variable passed to the build step). The endpoint URL is public; the key is not.

## Before using this for real

- Add authentication and per-user rate limiting. As written, anyone who can reach the
  endpoint can spend your API credits.
- Log prompts and outputs only where your data-handling policy allows. Regulations are
  public, but pasted text may not be.
- Keep the browser-side checks: the client drops items that cite clauses that don't
  exist and never adds anything to a workflow without a human decision.
