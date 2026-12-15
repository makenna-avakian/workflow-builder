/**
 * Run the example drafting endpoint locally with plain Node 22 (no deps):
 *
 *   ANTHROPIC_API_KEY=... ALLOWED_ORIGIN=http://localhost:5173 node examples/server/local-dev.mjs
 *   # or: node --env-file=examples/server/.env examples/server/local-dev.mjs
 *
 * Then start the app with VITE_DRAFT_ENDPOINT=http://localhost:8787/api/draft npm run dev
 */
import { createServer } from 'node:http';
import { OPTIONS, POST } from './api/draft.mjs';

const PORT = Number(process.env.PORT ?? 8787);

createServer(async (req, res) => {
  let response;
  if (req.url !== '/api/draft') {
    response = new Response('Not found', { status: 404 });
  } else if (req.method === 'OPTIONS') {
    response = OPTIONS();
  } else if (req.method === 'POST') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request(`http://localhost:${PORT}${req.url}`, {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] ?? 'application/json' },
      body: Buffer.concat(chunks),
    });
    response = await POST(request);
  } else {
    response = new Response('Method not allowed', { status: 405 });
  }
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(PORT, () => {
  console.log(`Branchling draft endpoint listening on http://localhost:${PORT}/api/draft`);
});
