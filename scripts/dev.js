// Local run without wrangler (wrangler dev cannot forward requests under Bun): bun scripts/dev.js
// It talks to the real sources (SepiaSearch, the Internet Archive) with no cache, so keep manual use light:
// one page view is one request per source.
import { handle } from '../src/index.js';
const port = Number(process.env.PORT || 8803);
const env = { PUBLIC_ORIGIN: `http://localhost:${port}` };
const { pathname: folder } = new URL('../public/', import.meta.url);
// A file in public/ is answered as it is, like Cloudflare does; everything else is the Worker's.
const fixed = new Set(['icon.svg', 'icon-512.png', 'icon-16.png', 'favicon.ico', 'opensearch.xml', 'robots.txt', 'sitemap.xml', 'watched.js'].map((name) => `/${name}`));
Bun.serve({ port, idleTimeout: 30, fetch: (req) => { const { pathname } = new URL(req.url); return fixed.has(pathname) ? new Response(Bun.file(folder + pathname.slice(1))) : handle(req, env, { cache: null }); } });
console.log(`videos on http://localhost:${port} (live sources, no cache)`);
