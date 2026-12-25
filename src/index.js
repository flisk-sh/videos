// videos.flisk.si: search open video sources and watch the result.
//   GET /                 home (topic chips, our rows, how it works)
//   GET /search/...       results: /search/<words>[/open|peertube|archive|vimeo|youtube][/short|medium|long][/page-N]
//   GET /watch/...        our own watch page: /watch/archive/<title>/<identifier>, /watch/vimeo/<title>/<number> (only films in src/picks.js), /watch/youtube/<title>/<id> (only videos in the catalogue) or /watch/peertube/<title>/<host>/<uuid|shortid>
//   Old and typed addresses (/?q=, /search?q=, /watch?src=&host=&id=) redirect to these. Why: docs/adr/0004
//   GET /latest[/<group>][/page-N]  the newest videos of the channels we follow (src/feeds.js)
//   GET /cards            the cards that "Because you watched" chooses from (public/watched.js)
//   GET /api/search       { q, results: [...] } for ?q= (&src= &dur= &page=)
//   GET /icon-512.png     the product icon (also /icon.svg and /favicon.ico); /icon-16.png is the search engine icon
//   GET /opensearch.xml   the OpenSearch descriptor: a browser can add the site as a search engine
// Sources: SepiaSearch (the PeerTube network), the Internet Archive, and the documentaries in src/picks.js and the
// catalogue that a scheduled job fills (scripts/collect.js). No database, no keys: free public
// sources, answers kept 10 minutes in the Cache API.
import { searchVideos } from './sources.js';
import { latestPage, loadCatalogue, searchCatalogue } from './catalogue.js';
import { loadAd } from './ad.js';
import { videoDetails, embedOrigin } from './watch.js';
import { PICKS, pickRows, pickOfTheDay, searchPicks } from './picks.js';
import { homeRows, similarSearch, titleAndTopics, watchNext, yours } from './recommend.js';
import { isBlocked } from './quality.js';
import { TOPICS, WATCHED_JS, cardsPage, homePage, latestVideosPage, resultsPage, watchPage, messagePage } from './page.js';
import { parseLatestPath, searchPath, watchPath, parseSearchPath, parseWatchPath } from './paths.js';
import { cleanQuery, validHost, validId, pageNumber, DURATIONS, SEARCH_FILTERS, SOURCES } from './validate.js';
import { ICON_SVG, FAVICON_ICO_BASE64 } from './icon.js';
import { ICON_512_PNG_BASE64 } from './icon-512.js';
import { openSearchXml, OPENSEARCH_TYPE } from './opensearch.js';

const selfOrigin = (env) => String(env.PUBLIC_ORIGIN || 'https://videos.flisk.si').replace(/\/$/, '');

// The Content-Security-Policy is built per response.
//  - frame-src is 'none' everywhere except the watch page, where it is the one origin of the video's embed, never a wildcard.
//  - img-src lists the exact hosts of the thumbnails that are on that very page (SepiaSearch's image proxy, archive.org),
//    never https: in general. Thumbnails are loaded straight from those hosts, there is no image proxy of our own.
//  - script-src has one script of our own, by its full address, on the two pages that use it (public/watched.js).
// All are re-checked here, so a bad value can never widen the policy.
export const csp = ({ imgHosts = [], frameOrigin = null, script = null } = {}) => {
  const frame = typeof frameOrigin === 'string' && /^https:\/\/[^/]+$/.test(frameOrigin) && validHost(frameOrigin.slice(8)) ? frameOrigin : "'none'";
  const images = [...new Set(imgHosts.filter(validHost))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)).map((h) => `https://${h}`);
  return [
    "default-src 'none'",
    "style-src 'self' 'unsafe-inline' https://flisk.si",
    "font-src https://raw.githubusercontent.com",
    `script-src https://flisk.si https://flisk.sh${script && /^https?:\/\/[a-z0-9.:-]+\/[a-z]+\.js$/.test(script) ? ` ${script}` : ''}`,
    `img-src ${["'self'", 'data:', 'https://flisk.si', ...images].join(' ')}`,
    "connect-src 'self' https://analytics.flisk.si https://flisk.sh",
    `frame-src ${frame}`,
    "form-action 'self'",
    "frame-ancestors 'self' https://analytics.flisk.si",
    "base-uri 'none'",
  ].join('; ');
};

const BASE_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };

export const html = (body, { status = 200, imgHosts, frameOrigin, script, cacheSeconds = 0 } = {}) =>
  new Response(body, {
    status,
    headers: { ...BASE_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp({ imgHosts, frameOrigin, script }), 'cache-control': cacheSeconds ? `public, max-age=${cacheSeconds}` : 'no-store' },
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

const SRC_VALUES = ['all', ...SEARCH_FILTERS];
// The API leaves YouTube out: what its API told us may be shown on our pages, not handed on to others as data.
// Its `all` has always meant the live sources too, and stays that way: it is our page that shows only our own videos first.
const API_SRC = ['all', 'peertube', 'archive', 'vimeo'];
const HOSTS = { archive: 'archive.org', vimeo: 'vimeo.com', youtube: 'www.youtube.com' };

// Finds videos in the catalogue of the channels we follow.
const followedBy = (deps) => async (q) => searchCatalogue(q, await loadCatalogue(deps));

async function search(url, self, deps) {
  const q = cleanQuery(url.searchParams.get('q'));
  if (!q) return json({ error: 'add ?q=' }, 400);
  const src = url.searchParams.get('src') ?? 'all';
  const dur = url.searchParams.get('dur') || null;
  const page = pageNumber(url.searchParams.get('page'));
  if (!API_SRC.includes(src)) return json({ error: 'src must be all, peertube, archive or vimeo' }, 400);
  if (dur && !DURATIONS[dur]) return json({ error: 'dur must be short, medium or long' }, 400);
  if (page == null) return json({ error: 'page must be a number from 1 to 50' }, 400);
  const r = await searchVideos({ q, src: src === 'all' ? 'open' : src, dur, page }, { ...deps, followed: async (words) => (await followedBy(deps)(words)).filter((v) => v.src !== 'youtube') });
  const { youtube: _, ...sources } = r.sources;
  const asked = Object.values(sources).filter((s) => s !== 'skipped');
  const failed = asked.filter((s) => s === 'failed').length;
  const body = { q, page, results: r.results.map((x) => apiResult(x, self)), hasMore: r.hasMore, sources };
  if (failed && failed === asked.length) return json({ ...body, error: 'the video sources did not answer, try again in a minute' }, 502);
  return json(body, 200, !failed); // a partial answer is not worth keeping in other caches
}

// To the address in the path. What is not ours in the query (utm_source and the like) goes along, so the visit keeps its
// source. 302, not 301: a browser keeps a 301 for good, and the title in an address can change.
const redirect = (path, url, ours = []) => {
  const rest = new URLSearchParams(url.search);
  for (const k of ours) rest.delete(k);
  const query = rest.toString();
  return new Response(null, { status: 302, headers: { ...BASE_HEADERS, location: query ? `${path}${path.includes('?') ? '&' : '?'}${query}` : path, 'cache-control': 'no-store' } });
};

async function watch(url, self, deps) {
  const p = url.searchParams;
  const old = url.pathname === '/watch';
  const asked = old ? { src: p.get('src'), host: p.get('host'), id: p.get('id') } : parseWatchPath(url.pathname);
  const bad = (text) => html(messagePage('Cannot open this video.', text), { status: 400 });
  if (!asked) return bad('That address is not complete.');
  const { src, host, id } = asked;
  if (!SOURCES.includes(src)) return bad('The source must be peertube, archive, vimeo or youtube.');
  if (!validId(src, id)) return bad('That video id is not valid.');
  if (src === 'peertube' && !validHost(host)) return bad('That PeerTube host is not valid.');
  const target = src === 'peertube' ? { src, host, id } : { src, host: HOSTS[src], id };
  if (isBlocked(target)) return html(messagePage('Video not found.', 'We took it off this site.'), { status: 404 });
  const ours = loadCatalogue(deps); // never rejects; loads while the source answers
  const d = await videoDetails(target, { ...deps, catalogue: () => ours });
  if (d.status === 'notfound') return html(messagePage('Video not found.', 'The source does not know it, or it is private or gone.'), { status: 404 });
  const video = d.status === 'ok' ? d.video : null;
  // One address per video, or its views would be spread over several. With no title known, the address stays as it is.
  const path = watchPath({ ...target, title: video?.title });
  if (old || (video && path !== url.pathname)) return redirect(path, url, old ? ['src', 'host', 'id'] : []);
  const catalogue = await ours;
  const next = watchNext(target, catalogue, { title: video?.title, now: (deps.now ?? Date.now)() });
  const known = titleAndTopics(target, catalogue, video?.title);
  return html(watchPage({ ...target, video, next, known, silent: !video || !!d.silent, similar: similarSearch(target, catalogue, video?.title) }), { imgHosts: thumbHosts([known, ...next]), frameOrigin: embedOrigin(target), script: self + WATCHED_JS });
}

const SEARCH_PARAMS = ['q', 'src', 'dur', 'page'];
// The search asked for in the query (the search box, a browser's search engine entry, old links); a filter that does not exist is ignored.
const searchInQuery = (p) => {
  const q = cleanQuery(p.get('q'));
  const src = p.get('src');
  const dur = p.get('dur');
  return q ? { q, src: SRC_VALUES.includes(src) ? src : 'all', dur: Object.hasOwn(DURATIONS, dur ?? '') ? dur : null, page: pageNumber(p.get('page')) ?? 1 } : null;
};

async function results(asked, deps) {
  const ours = loadCatalogue(deps); // never rejects
  const [r, catalogue] = await Promise.all([searchVideos(asked, { ...deps, followed: async (q) => searchCatalogue(q, await ours) }), ours]);
  return html(resultsPage({ ...asked, ...r, youtube: catalogue.some((v) => v.src === 'youtube') }), { imgHosts: thumbHosts(r.results) });
}

async function latest(url, deps) {
  const asked = parseLatestPath(url.pathname);
  // The first page has one address, and a slash at the end is not another page.
  const short = url.pathname.replace(/\/$/, '').replace(/\/page-1$/, '');
  if (!asked && short !== url.pathname && parseLatestPath(short)) return redirect(short, url);
  if (!asked) return html(messagePage('Page not found.', 'There is no such page of new videos.'), { status: 404 });
  // With our picks, so that a kind that no channel feeds is not an empty page.
  const catalogue = await loadCatalogue(deps);
  const r = latestPage([...catalogue, ...PICKS].sort((a, b) => b.published.localeCompare(a.published)), asked);
  return html(latestVideosPage(r), { imgHosts: thumbHosts(r.results), cacheSeconds: catalogue.length ? 300 : 0 });
}

async function route(request, env, deps) {
  const url = new URL(request.url);
  const self = selfOrigin(env);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { ...BASE_HEADERS, allow: 'GET, HEAD' } });
  if (url.pathname.startsWith('/watch/')) return watch(url, self, deps);
  if (url.pathname.startsWith('/search/')) {
    const asked = parseSearchPath(url.pathname);
    const path = searchPath(asked ?? {});
    return path === url.pathname ? results(asked, deps) : redirect(path, url);
  }
  if (url.pathname === '/latest' || url.pathname.startsWith('/latest/')) return latest(url, deps);
  switch (url.pathname) {
    case '/':
    case '/search': {
      const asked = searchInQuery(url.searchParams);
      if (asked) {
        const path = searchPath(asked);
        return path.startsWith('/search/') ? redirect(path, url, SEARCH_PARAMS) : results(asked, deps);
      }
      if (url.pathname === '/search') return redirect('/', url, SEARCH_PARAMS);
      // Only our own videos: no request to a live source, and one each for the catalogue and the partner's card, kept 10 minutes. Without it the row of
      // new videos is left out. A topic with nothing to show has no chip.
      const [catalogue, ad] = await Promise.all([loadCatalogue(deps), loadAd(deps)]);
      const now = (deps.now ?? Date.now)();
      const featured = pickOfTheDay(now);
      const { fresh, recommended } = homeRows(catalogue, now);
      const mine = yours(catalogue, now); // the script may show any of these, so the page has to allow their pictures
      const topics = TOPICS.filter((t) => searchPicks(t).length || searchCatalogue(t, catalogue).length);
      return html(homePage({ picks: pickRows, fresh, recommended, yours: mine, featured, topics, ad }), { imgHosts: thumbHosts([...mine, ...fresh, ...recommended, ...(ad ? [{ thumbnail: ad.image }] : [])]), script: self + WATCHED_JS, cacheSeconds: catalogue.length ? 300 : 0 });
    }
    case '/cards': { // what "Because you watched" chooses from, in the visitor's browser: the same for everybody
      const catalogue = await loadCatalogue(deps);
      return html(cardsPage(yours(catalogue, (deps.now ?? Date.now)())), { cacheSeconds: catalogue.length ? 300 : 0 });
    }
    case '/watch':
      return watch(url, self, deps);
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
      return new Response('User-agent: *\nAllow: /$\nDisallow: /?\nDisallow: /search\nDisallow: /watch\nDisallow: /cards\nDisallow: /api/\n', { headers: { 'content-type': 'text/plain' } });
    default:
      if (url.pathname.startsWith('/api/')) return json({ error: 'not found, the API is /api/search?q=' }, 404);
      return html(messagePage('Page not found.', 'There is nothing at this address.'), { status: 404 });
  }
}

export async function handle(request, env = {}, deps = {}) {
  const res = await route(request, env, { catalogueUrl: env.CATALOGUE_URL, adsUrl: env.ADS_URL, ...deps });
  // HEAD gets exactly the headers GET would, and no body.
  return request.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res;
}

export default { fetch: (request, env, ctx) => handle(request, env, { waitUntil: (p) => ctx?.waitUntil?.(p) }) };
