// videos.flisk.si: search open video sources and watch the result.
//   GET /                 home (topic chips, two rows, how it works), or results with ?q= (&src=peertube|archive|vimeo &dur=short|medium|long &page=N)
//   GET /watch            our own watch page: ?src=peertube&host=<host>&id=<uuid|shortid>  or  ?src=archive&id=<identifier>  or  ?src=vimeo&id=<number> (only the films in src/picks.js)
//   GET /api/search       { q, results: [...] } for ?q= (&src= &dur= &page=)
//   GET /icon-512.png     the product icon (also /icon.svg and /favicon.ico); /icon-16.png is the search engine icon
//   GET /opensearch.xml   the OpenSearch descriptor: a browser can add the site as a search engine
// Sources: SepiaSearch (the PeerTube network), the Internet Archive, and the documentaries in src/picks.js. No YouTube. No database, no keys: free public
// sources, answers kept 10 minutes in the Cache API.
import { searchVideos, homeFeeds } from './sources.js';
import { videoDetails, embedOrigin } from './watch.js';
import { homePage, resultsPage, watchPage, messagePage, watchPath } from './page.js';
import { pickRows, pickOfTheDay } from './picks.js';
import { cleanQuery, validHost, validId, pageNumber, DURATIONS, SOURCES } from './validate.js';
import { ICON_SVG, FAVICON_ICO_BASE64 } from './icon.js';
import { ICON_512_PNG_BASE64 } from './icon-512.js';
import { openSearchXml, OPENSEARCH_TYPE } from './opensearch.js';

const selfOrigin = (env) => String(env.PUBLIC_ORIGIN || 'https://videos.flisk.si').replace(/\/+$/, '');

// The Content-Security-Policy is built per response.
//  - frame-src is 'none' everywhere except the watch page, where it is the one origin of the video's embed, never a wildcard.
//  - img-src lists the exact hosts of the thumbnails that are on that very page (SepiaSearch's image proxy, archive.org),
//    never https: in general. Thumbnails are loaded straight from those hosts, there is no image proxy of our own.
// Both are re-checked here, so a bad value can never widen the policy.
export const csp = ({ imgHosts = [], frameOrigin = null } = {}) => {
  const frame = typeof frameOrigin === 'string' && /^https:\/\/[^/]+$/.test(frameOrigin) && validHost(frameOrigin.slice(8)) ? frameOrigin : "'none'";
  const images = [...new Set(imgHosts.filter(validHost))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)).map((h) => `https://${h}`);
  return [
    "default-src 'none'",
    "style-src 'self' 'unsafe-inline' https://flisk.si",
    "font-src https://raw.githubusercontent.com",
    "script-src https://flisk.si https://flisk.sh",
    `img-src ${["'self'", 'data:', 'https://flisk.si', ...images].join(' ')}`,
    "connect-src 'self' https://analytics.flisk.si https://flisk.sh",
    `frame-src ${frame}`,
    "form-action 'self'",
    "frame-ancestors 'self' https://analytics.flisk.si",
    "base-uri 'none'",
  ].join('; ');
};

const BASE_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };

export const html = (body, { status = 200, imgHosts, frameOrigin, cacheSeconds = 0 } = {}) =>
  new Response(body, {
    status,
    headers: { ...BASE_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp({ imgHosts, frameOrigin }), 'cache-control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-store' },
  });

// Public data and no cookies, so any page may read it.
export const json = (data, status = 200, cache = status === 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': cache ? 'public, max-age=300' : 'no-store' } });

const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
// The 16x16 PNG for the search engine entry is the first image inside the delivered favicon.ico (no second copy of the icon).
const icon16 = () => {
  const ico = bytes(FAVICON_ICO_BASE64);
  const v = new DataView(ico.buffer);
  return ico.slice(v.getUint32(18, true), v.getUint32(18, true) + v.getUint32(14, true));
};
const thumbHosts = (results) => results.map((r) => { try { return new URL(r.thumbnail).hostname; } catch { return ''; } }).filter(Boolean);

// The one shape of a result that the API returns.
const apiResult = (r, self) => ({ id: r.id, src: r.src, host: r.host, title: r.title, channel: r.channel || null, thumbnail: r.thumbnail, duration: r.duration, views: r.views, published: r.published, url: r.url, watch: `${self}${watchPath(r)}` });

const SRC_VALUES = ['all', ...SOURCES];
const HOSTS = { archive: 'archive.org', vimeo: 'vimeo.com' };

async function search(url, self, deps) {
  const q = cleanQuery(url.searchParams.get('q'));
  if (!q) return json({ error: 'add ?q=' }, 400);
  const src = url.searchParams.get('src') ?? 'all';
  const dur = url.searchParams.get('dur') || null;
  const page = pageNumber(url.searchParams.get('page'));
  if (!SRC_VALUES.includes(src)) return json({ error: 'src must be all, peertube, archive or vimeo' }, 400);
  if (dur && !DURATIONS[dur]) return json({ error: 'dur must be short, medium or long' }, 400);
  if (page == null) return json({ error: 'page must be a number from 1 to 50' }, 400);
  const r = await searchVideos({ q, src, dur, page }, deps);
  const asked = Object.values(r.sources).filter((s) => s !== 'skipped');
  const failed = asked.filter((s) => s === 'failed').length;
  const body = { q, page, results: r.results.map((x) => apiResult(x, self)), hasMore: r.hasMore, sources: r.sources };
  if (failed && failed === asked.length) return json({ ...body, error: 'the video sources did not answer, try again in a minute' }, 502);
  return json(body, 200, !failed); // a partial answer is not worth keeping in other caches
}

async function watch(url, deps) {
  const p = url.searchParams;
  const src = p.get('src');
  const id = p.get('id');
  const host = p.get('host');
  const bad = (text) => html(messagePage('Cannot open this video.', text), { status: 400 });
  if (!SOURCES.includes(src)) return bad('The source must be peertube, archive or vimeo.');
  if (!validId(src, id)) return bad('That video id is not valid.');
  if (src === 'peertube' && !validHost(host)) return bad('That PeerTube host is not valid.');
  const target = src === 'peertube' ? { src, host, id } : { src, host: HOSTS[src], id };
  const d = await videoDetails(target, deps);
  if (d.status === 'notfound') return html(messagePage('Video not found.', 'The source does not know it, or it is private or gone.'), { status: 404 });
  return html(watchPage({ ...target, video: d.status === 'ok' ? d.video : null }), { frameOrigin: embedOrigin(target) });
}

async function route(request, env, deps) {
  const url = new URL(request.url);
  const self = selfOrigin(env);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { ...BASE_HEADERS, allow: 'GET, HEAD' } });
  switch (url.pathname) {
    case '/': {
      const q = cleanQuery(url.searchParams.get('q'));
      if (!q) {
        // At most two source requests, answers kept 15 minutes. A row that did not load is left out; the page still renders.
        const feeds = await homeFeeds(deps);
        const complete = Array.isArray(feeds.popular) && Array.isArray(feeds.classics);
        const featured = pickOfTheDay((deps.now ?? Date.now)());
        return html(homePage({ ...feeds, picks: pickRows, featured }), { imgHosts: thumbHosts([...pickRows.flatMap((r) => r.results), ...(feeds.popular ?? []), ...(feeds.classics ?? [])]), cacheSeconds: complete ? 300 : 0 });
      }
      const srcParam = url.searchParams.get('src');
      const src = SRC_VALUES.includes(srcParam) ? srcParam : 'all';
      const durParam = url.searchParams.get('dur');
      const dur = DURATIONS[durParam] ? durParam : null;
      const page = pageNumber(url.searchParams.get('page')) ?? 1;
      const r = await searchVideos({ q, src, dur, page }, deps);
      return html(resultsPage({ q, src, dur, page, ...r }), { imgHosts: thumbHosts(r.results) });
    }
    case '/watch':
      return watch(url, deps);
    case '/api/search':
      return search(url, self, deps);
    case '/icon-512.png':
    case '/favicon.ico': // the PNG: browsers read PNG data at this path
      return new Response(bytes(ICON_512_PNG_BASE64), { headers: { ...BASE_HEADERS, 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
    case '/icon-16.png': // the search engine's icon in Dia, Chrome and Edge (they take only 16x16)
      return new Response(icon16(), { headers: { ...BASE_HEADERS, 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
    case '/icon.svg':
      return new Response(ICON_SVG, { headers: { ...BASE_HEADERS, 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' } });
    case '/opensearch.xml':
      return new Response(openSearchXml(self), { headers: { ...BASE_HEADERS, 'content-type': OPENSEARCH_TYPE, 'cache-control': 'public, max-age=86400' } });
    case '/robots.txt':
      return new Response('User-agent: *\nAllow: /$\nDisallow: /?\nDisallow: /watch\nDisallow: /api/\n', { headers: { 'content-type': 'text/plain' } });
    default:
      return new Response('Not found', { status: 404, headers: { ...BASE_HEADERS, 'content-type': 'text/plain' } });
  }
}

export async function handle(request, env = {}, deps = {}) {
  const res = await route(request, env, deps);
  // HEAD gets exactly the headers GET would, and no body.
  return request.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res;
}

export default { fetch: (request, env, ctx) => handle(request, env, { waitUntil: (p) => ctx?.waitUntil?.(p) }) };
