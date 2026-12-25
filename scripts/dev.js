// Local run without wrangler (wrangler dev cannot forward requests under Bun): bun scripts/dev.js
// It talks to the real sources (SepiaSearch, the Internet Archive) with no cache, so keep manual use light:
// one page view is one request per source.
import { handle } from '../src/index.js';
const port = Number(process.env.PORT || 8803);
const env = { PUBLIC_ORIGIN: `http://localhost:${port}` };
Bun.serve({ port, idleTimeout: 30, fetch: (req) => new URL(req.url).pathname === '/watched.js' ? new Response(Bun.file(new URL('../public/watched.js', import.meta.url))) : handle(req, env, { cache: null }) });
console.log(`videos on http://localhost:${port} (live sources, no cache)`);
