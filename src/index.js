// videos.flisk.si: search open video sources and watch the result.
//   GET /                 home (topic chips, our rows, how it works)
//   GET /search/...       results: /search/<words>[/open|peertube|archive|vimeo|youtube|ccc][/short|medium|long][/page-N]
//   GET /watch/...        our own watch page: /watch/archive/<title>/<identifier>, /watch/vimeo/<title>/<number> (only films in src/picks.js), /watch/youtube/<title>/<id> and /watch/ccc/<title>/<id> (only videos in the catalogue) or /watch/peertube/<title>/<host>/<uuid|shortid>
//   GET /de/...           each of these pages in German (docs/adr/0025). The API has no language
//   Old and typed addresses (/?q=, /search?q=, /watch?src=&host=&id=) redirect to these. Why: docs/adr/0004
//   GET /latest[/<group>][/page-N]  the newest videos of the channels we follow (src/feeds.js). /latest/technology also has
//                         /ai, /agents, /mcp and /rag, and each of them /popular (docs/adr/0020)
//   GET /trending         what Ranker's scanner found trending today (docs/adr/0027)
//   GET /app              how to install the site as an app (flisk-sh/.github ADR 0026)
//   GET /cards            the cards that "Because you watched" chooses from (public/watched.js)
//   GET /api/search       { q, results: [...] } for ?q= (&src= &dur= &page=)
//   The icons, robots.txt, opensearch.xml, watched.js and saved.js are files in public/: Cloudflare answers those itself (docs/adr/0016)
// Sources: the PeerTube servers and the collections of the Internet Archive in src/trusted.js (docs/adr/0026), and the documentaries in src/picks.js and the
// catalogue that a scheduled job fills (scripts/collect.js). No database, no keys: free public
// sources, answers kept 10 minutes in the Cache API.
import { searchVideos } from './sources.js';
import { latestPage, loadCatalogue, ofGroup } from './catalogue.js';
import { loadAd } from './ad.js';
import { loadTrending } from './trending.js';
import { DailyCalls, withinLimit } from './daily.js';
import { loadPlays, withPlays } from './plays.js';
import { videoDetails, embedOrigin } from './watch.js';
import { PICKS, pickRows, pickOfTheDay } from './picks.js';
import { searchOurs } from './search.js';
import { homeRows, similarSearch, titleAndTopics, watchNext, yours } from './recommend.js';
import { isBlocked } from './quality.js';
import { NARROWER } from './feeds.js';
import { peertubeHosts, readRules } from './trusted.js';
import { SAVED_JS, TOPICS, TOPIC_PAGES, WATCHED_JS, PLAY_JS, VOICE_JS, cardsPage, homePage, latestVideosPage, resultsPage, watchPage, messagePage, trendingPage, appPage, INSTALL_JS } from './page.js';
import { LANGS, inLang, parseLatestPath, searchPath, splitLang, watchPath, parseSearchPath, parseWatchPath } from './paths.js';
import { WORDS } from './words.js';
import { cleanQuery, validHost, validId, pageNumber, DURATIONS, SEARCH_FILTERS, SOURCES } from './validate.js';

export { DailyCalls };

const selfOrigin = (env) => String(env.PUBLIC_ORIGIN || 'https://videos.flisk.si').replace(/\/$/, '');

// The Content-Security-Policy is built per response.
//  - frame-src is 'none' everywhere except the watch page, where it is the one origin of the video's embed, never a wildcard.
//  - img-src lists the exact hosts of the thumbnails that are on that very page (a PeerTube server we follow, archive.org),
//    never https: in general. Thumbnails are loaded straight from those hosts, there is no image proxy of our own.
//  - script-src has our own scripts, each by its full address, on the pages that use them (public/watched.js, public/saved.js).
// All are re-checked here, so a bad value can never widen the policy.
// What the previews of these videos need (public/play.js): the players' origins, and for the two sources whose preview is
// the video file itself, its list and its file. media.ccc.de sends a file from one of many mirrors, so there it is any https.
const previewNeeds = (videos) => {
  const frames = [], media = [], connect = [], images = [];
  for (const v of videos) {
    if (v.src === 'vimeo') frames.push('https://player.vimeo.com');
    if (v.src === 'youtube') frames.push('https://www.youtube-nocookie.com');
    if (v.src === 'peertube' && validHost(v.host)) frames.push(`https://${v.host}`);
    if (v.src === 'archive') { media.push('https://archive.org', 'https://*.archive.org'); connect.push('https://archive.org'); images.push('https://*.archive.org'); }
    if (v.src === 'ccc') { media.push('https:'); connect.push('https://api.media.ccc.de'); }
  }
  const sorted = (list) => [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { frames: sorted(frames), media: sorted(media), connect: sorted(connect), images: [...new Set(images)] };
};

export const csp = ({ imgHosts = [], frameOrigin = null, scripts = [], previews = [] } = {}) => {
  const need = previewNeeds(previews);
  const frame = typeof frameOrigin === 'string' && /^https:\/\/[^/]+$/.test(frameOrigin) && validHost(frameOrigin.slice(8)) ? frameOrigin : "'none'";
  const images = [...new Set(imgHosts.filter(validHost))].sort((a, b) => (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)).map((h) => `https://${h}`);
  // The pages with a search box load the microphone, which listens in a frame of Flisk Inference.
  const voice = scripts.some((s) => String(s).endsWith('/voice-mic.js')) ? ['https://inference.flisk.si'] : [];
  return [
    "default-src 'none'",
    "manifest-src 'self'",
    "style-src 'self' 'unsafe-inline' https://flisk.si",
    "font-src https://raw.githubusercontent.com",
    `script-src https://flisk.si https://flisk.sh${scripts.filter((s) => /^https?:\/\/[a-z0-9.:-]+\/[a-z]+(-[a-z]+)?\.js$/.test(s)).map((s) => ` ${s}`).join('')}`,
    `img-src ${["'self'", 'data:', 'https://flisk.si', ...images, ...need.images].join(' ')}`,
    `connect-src ${["'self'", 'https://analytics.flisk.si', 'https://flisk.sh', ...need.connect].join(' ')}`,
    `frame-src ${[...new Set([...(frame === "'none'" ? [] : [frame]), ...need.frames, ...voice])].join(' ') || "'none'"}`,
    ...(need.media.length ? [`media-src ${need.media.join(' ')}`] : []),
    "form-action 'self'",
    "frame-ancestors 'self' https://analytics.flisk.si",
    "base-uri 'none'",
  ].join('; ');
};

const BASE_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };

export const html = (body, { status = 200, imgHosts, frameOrigin, scripts, previews, cacheSeconds = 0, private: own = false } = {}) =>
  new Response(body, {
    status,
    headers: { ...BASE_HEADERS, 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp({ imgHosts, frameOrigin, scripts, previews }), 'cache-control': cacheSeconds ? `${own ? 'private' : 'public'}, max-age=${cacheSeconds}` : 'no-store' },
  });

// Public data and no cookies, so any page may read it.
export const json = (data, status = 200, cache = status === 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': cache ? 'public, max-age=300' : 'no-store' } });

const thumbHosts = (results) => results.map((r) => { try { return new URL(r.thumbnail).hostname; } catch { return ''; } }).filter(Boolean);

// The one shape of a result that the API returns.
const apiResult = (r, self) => ({ id: r.id, src: r.src, host: r.host, title: r.title, channel: r.channel || null, thumbnail: r.thumbnail, duration: r.duration, views: r.views, published: r.published, url: r.url, watch: `${self}${watchPath(r)}` });

const SRC_VALUES = ['all', ...SEARCH_FILTERS];
// The API leaves YouTube out: what its API told us may be shown on our pages, not handed on to others as data.
// Its `all` has always meant the live sources too, and stays that way: it is our page that shows only our own videos first.
const API_SRC = ['all', 'peertube', 'archive', 'vimeo'];
const HOSTS = { archive: 'archive.org', vimeo: 'vimeo.com', youtube: 'www.youtube.com', ccc: 'media.ccc.de' };

async function search(url, self, deps) {
  const q = cleanQuery(url.searchParams.get('q'));
  if (!q) return json({ error: 'add ?q=' }, 400);
  const src = url.searchParams.get('src') ?? 'all';
  const dur = url.searchParams.get('dur') || null;
  const page = pageNumber(url.searchParams.get('page'));
  if (!API_SRC.includes(src)) return json({ error: 'src must be all, peertube, archive or vimeo' }, 400);
  if (dur && !DURATIONS[dur]) return json({ error: 'dur must be short, medium or long' }, 400);
  if (page == null) return json({ error: 'page must be a number from 1 to 50' }, 400);
  const r = await searchVideos({ q, src: src === 'all' ? 'open' : src, dur, page }, { ...deps, catalogue: async () => (await loadCatalogue(deps)).filter((v) => v.src !== 'youtube') });
  const { youtube: _, ...sources } = r.sources;
  const asked = Object.values(sources).filter((s) => s !== 'skipped');
  const failed = asked.filter((s) => s === 'failed').length;
  const body = { q, page, results: r.results.map((x) => apiResult(x, self)), hasMore: r.hasMore, sources };
  if (failed && failed === asked.length) return json({ ...body, error: 'the video sources did not answer, try again in a minute' }, 502);
  return json(body, 200, !failed && !r.partial); // a partial answer is not worth keeping in other caches
}

// To the address in the path. What is not ours in the query (utm_source and the like) goes along, so the visit keeps its
// source. 302, not 301: a browser keeps a 301 for good, and the title in an address can change. It stays in the visitor's language.
const redirect = (lang, to, url, ours = []) => {
  const path = inLang(lang, to);
  const rest = new URLSearchParams(url.search);
  for (const k of ours) rest.delete(k);
  const query = rest.toString();
  return new Response(null, { status: 302, headers: { ...BASE_HEADERS, location: query ? `${path}${path.includes('?') ? '&' : '?'}${query}` : path, 'cache-control': 'no-store' } });
};

async function watch(url, lang, self, deps) {
  const t = WORDS[lang];
  const p = url.searchParams;
  const old = url.pathname === '/watch';
  const asked = old ? { src: p.get('src'), host: p.get('host'), id: p.get('id') } : parseWatchPath(url.pathname);
  const bad = (text) => html(messagePage(t, t.cannotOpen, text), { status: 400 });
  if (!asked) return bad(t.incomplete);
  const { src, host, id } = asked;
  if (!SOURCES.includes(src)) return bad(t.badSource);
  if (!validId(src, id)) return bad(t.badId);
  if (src === 'peertube' && !validHost(host)) return bad(t.badHost);
  const target = src === 'peertube' ? { src, host, id } : { src, host: HOSTS[src], id };
  if (isBlocked(target)) return html(messagePage(t, t.noVideo, t.takenOff), { status: 404 });
  const ours = loadCatalogue(deps); // never rejects; loads while the source answers
  // With what is trending, which plays here too but is never recommended beside another video (docs/adr/0027).
  const playable = Promise.all([ours, loadTrending(deps)]).then(([list, { talked, talks }]) => [...list, ...talked, ...talks]);
  const d = await videoDetails(target, { ...deps, catalogue: () => playable });
  if (d.status === 'elsewhere') return html(messagePage(t, t.noVideo, t.elsewhere), { status: 404 });
  if (d.status === 'notfound') return html(messagePage(t, t.noVideo, t.unknown), { status: 404 });
  // Nobody could check it, and it is not one of ours: no player (docs/adr/0026).
  if (d.status === 'unavailable') return html(messagePage(t, t.cannotOpen, t.later(target.host)), { status: 503 });
  const { video } = d;
  // One address per video, or its views would be spread over several.
  const path = watchPath({ ...target, title: video?.title });
  if (old || path !== url.pathname) return redirect(lang, path, url, old ? ['src', 'host', 'id'] : []);
  const catalogue = await ours;
  const next = watchNext(target, catalogue, { title: video?.title, now: (deps.now ?? Date.now)() });
  const known = titleAndTopics(target, await playable, video?.title);
  return html(watchPage({ ...target, lang, video, next: withPlays(next, await loadPlays(deps)), known, silent: !!d.silent, similar: similarSearch(target, catalogue, video?.title) }), { imgHosts: thumbHosts([known, ...next]), frameOrigin: embedOrigin(target), previews: [...next, ...(src === 'ccc' ? [target] : [])], scripts: [self + WATCHED_JS, self + SAVED_JS, self + PLAY_JS] });
}

const TOPIC_LEAST = 4; // a chip that opens one or two videos is a disappointment (docs/adr/0006)
const SEARCH_PARAMS = ['q', 'src', 'dur', 'page'];
// The search asked for in the query (the search box, a browser's search engine entry, old links); a filter that does not exist is ignored.
const searchInQuery = (p) => {
  const q = cleanQuery(p.get('q'));
  const src = p.get('src');
  const dur = p.get('dur');
  return q ? { q, src: SRC_VALUES.includes(src) ? src : 'all', dur: Object.hasOwn(DURATIONS, dur ?? '') ? dur : null, page: pageNumber(p.get('page')) ?? 1 } : null;
};

const topicsWith = (ours) => TOPICS.filter((t) => (TOPIC_PAGES[t] ? ofGroup(ours, TOPIC_PAGES[t].group, TOPIC_PAGES[t].about) : searchOurs(t, ours).videos).length >= TOPIC_LEAST);

const INSTEAD = 8; // videos of ours under a search that found nothing

async function results(asked, lang, self, deps) {
  const ours = loadCatalogue(deps); // never rejects
  const [r, catalogue, plays] = await Promise.all([searchVideos({ ...asked, english: WORDS[lang].search(asked.q) }, { ...deps, catalogue: () => ours }), ours, loadPlays(deps)]);
  const instead = r.results.length ? [] : yours(catalogue, (deps.now ?? Date.now)()).slice(0, INSTEAD);
  const shown = [...r.results, ...instead];
  const failed = r.partial || Object.values(r.sources).includes('failed');
  // Kept by the visitor's browser for a few minutes, so that Back asks nobody again. A partial answer is not kept.
  return html(resultsPage({ ...asked, ...r, lang, results: withPlays(r.results, plays), followed: new Set(catalogue.map((v) => v.src)), instead: withPlays(instead, plays), topics: instead.length ? topicsWith([...PICKS, ...catalogue]) : [] }), { imgHosts: thumbHosts(shown), previews: shown.filter((v) => v.src !== 'peertube' || catalogue.some((c) => c.host === v.host)), scripts: [self + VOICE_JS, self + SAVED_JS, self + PLAY_JS], cacheSeconds: !failed && catalogue.length ? 300 : 0, private: true });
}

async function latest(url, lang, self, deps) {
  const t = WORDS[lang];
  const asked = parseLatestPath(url.pathname);
  // The first page has one address, and a slash at the end is not another page.
  const short = url.pathname.replace(/\/$/, '').replace(/\/page-1$/, '');
  if (!asked && short !== url.pathname && parseLatestPath(short)) return redirect(lang, short, url);
  if (!asked) return html(messagePage(t, t.noPage, t.noLatest), { status: 404 });
  // With our picks, so that a kind that no channel feeds is not an empty page.
  const catalogue = await loadCatalogue(deps);
  const all = [...catalogue, ...PICKS].sort((a, b) => b.published.localeCompare(a.published));
  const r = latestPage(all, asked, (deps.now ?? Date.now)());
  // A button that leads to one or two videos is a disappointment, so only what has enough gets one.
  const enough = (change) => latestPage(all, { ...asked, ...change, page: 1 }, (deps.now ?? Date.now)()).results.length >= TOPIC_LEAST;
  const narrower = Object.keys(NARROWER[asked.group] ?? {}).filter((about) => enough({ about }));
  const plays = await loadPlays(deps);
  return html(latestVideosPage({ ...r, lang, results: withPlays(r.results, plays), narrower, hasPopular: !!NARROWER[asked.group] && enough({ popular: true }) }), { imgHosts: thumbHosts(r.results), previews: r.results, scripts: [self + VOICE_JS, self + SAVED_JS, self + PLAY_JS], cacheSeconds: catalogue.length ? 300 : 0 });
}

async function route(request, env, deps) {
  const url = new URL(request.url);
  // From here on url.pathname is the address without its language.
  const { lang, path: pathname } = splitLang(url.pathname);
  const t = WORDS[lang];
  const self = selfOrigin(env);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { ...BASE_HEADERS, allow: 'GET, HEAD' } });
  // One of our addresses with our own address pasted in front of it: /https://videos.flisk.si/latest
  const pasted = /^\/https?:\/+([^/]+)(\/.*)?$/i.exec(pathname);
  if (pasted && pasted[1].toLowerCase() === new URL(self).host) {
    const meant = (pasted[2] ?? '/').replace(/^\/+/, '/');
    return redirect(splitLang(meant).lang === LANGS[0] ? lang : LANGS[0], meant, url); // its own language goes first
  }
  if (LANGS.slice(1).includes(url.pathname.slice(1))) return redirect(url.pathname.slice(1), '/', url);
  url.pathname = pathname;
  if (url.pathname.startsWith('/watch/')) return watch(url, lang, self, deps);
  if (url.pathname.startsWith('/search/')) {
    const asked = parseSearchPath(url.pathname);
    const path = searchPath(asked ?? {});
    return path === url.pathname ? results(asked, lang, self, deps) : redirect(lang, path, url);
  }
  if (url.pathname === '/latest' || url.pathname.startsWith('/latest/')) return latest(url, lang, self, deps);
  switch (url.pathname) {
    case '/':
    case '/search': {
      const asked = searchInQuery(url.searchParams);
      if (asked) {
        const path = searchPath(asked);
        return path.startsWith('/search/') ? redirect(lang, path, url, SEARCH_PARAMS) : results(asked, lang, self, deps);
      }
      if (url.pathname === '/search') return redirect(lang, '/', url, SEARCH_PARAMS);
      // Only our own videos: no request to a live source, and one each for the catalogue and the partner's card, kept 10 minutes. Without it the row of
      // new videos is left out. A topic with fewer than TOPIC_LEAST videos has no chip.
      // The partner whose topics fit the film on screen (the pick of the day, the same for everybody) goes first; nothing is sent about it.
      const now = (deps.now ?? Date.now)();
      const featured = pickOfTheDay(now);
      const [catalogue, ad, plays, trending] = await Promise.all([loadCatalogue(deps), loadAd({ ...deps, film: featured }), loadPlays(deps), loadTrending(deps)]);
      const counted = (videos) => withPlays(videos, plays);
      const { fresh, recommended } = homeRows(catalogue, now);
      const mine = yours(catalogue, now); // the script may show any of these, so the page has to allow their pictures
      const ours = [...PICKS, ...catalogue];
      // What somebody saved can be any video of the catalogue, or come from a wider search. Those pictures are on these hosts, or on sepiasearch.org when it was saved before docs/adr/0026.
      const saved = [...peertubeHosts(), 'sepiasearch.org', 'archive.org'];
      const topics = topicsWith(ours);
      // Half talked about, half new talks, in turn (docs/adr/0027).
      const longer = Math.max(trending.talked.length, trending.talks.length);
      const hot = Array.from({ length: longer }, (_, i) => [trending.talked[i], trending.talks[i]]).flat().filter(Boolean).slice(0, 14);
      return html(homePage({ lang, picks: pickRows.map((row) => ({ ...row, results: counted(row.results) })), fresh: counted(fresh), recommended: counted(recommended), yours: mine, featured, topics, ad, trending: hot }), { imgHosts: [...saved, ...thumbHosts([...hot, ...mine, ...catalogue, ...(ad ? [{ thumbnail: ad.image }] : [])])], previews: [...hot, ...ours, ...(featured ? [featured] : []), { src: 'archive' }], scripts: [self + VOICE_JS, self + WATCHED_JS, self + SAVED_JS, self + PLAY_JS], cacheSeconds: catalogue.length ? 300 : 0 });
    }
    case '/app':
      return html(appPage({ lang }), { scripts: [self + VOICE_JS, self + INSTALL_JS], cacheSeconds: 300 });
    case '/trending': {
      const found = await loadTrending(deps);
      const shown = [...found.talked, ...found.talks];
      return html(trendingPage({ ...found, lang }), { imgHosts: thumbHosts(shown), previews: shown, scripts: [self + VOICE_JS, self + SAVED_JS, self + PLAY_JS], cacheSeconds: shown.length ? 300 : 0 });
    }
    case '/cards': { // what "Because you watched" chooses from, in the visitor's browser: the same for everybody
      const catalogue = await loadCatalogue(deps);
      return html(cardsPage(yours(catalogue, (deps.now ?? Date.now)()), lang), { cacheSeconds: catalogue.length ? 300 : 0 });
    }
    case '/watch':
      return watch(url, lang, self, deps);
    case '/api/search':
      if (lang !== LANGS[0]) return redirect(LANGS[0], '/api/search', url);
      return search(url, self, deps);
    default:
      if (url.pathname.startsWith('/api/')) return json({ error: 'not found, the API is /api/search?q=' }, 404);
      return html(messagePage(t, t.noPage, t.noAddress), { status: 404 });
  }
}

export async function handle(request, env = {}, deps = {}) {
  const all = { catalogueUrl: env.CATALOGUE_URL, adsUrl: env.ADS_URL, playsUrl: env.PLAYS_URL, trendingUrl: env.TRENDING_URL, fetch: globalThis.fetch, ...deps };
  const api = new URL(request.url).pathname === '/api/search';
  // Our own catalogue is a file, so reading it does not count.
  const { fetch, catalogueUrl } = all; // called on its own: a Worker refuses its fetch as a method of another object
  await readRules(fetch, all.cache === undefined ? globalThis.caches?.default : all.cache);
  const res = await withinLimit(request, api && env.DAILY, (counted) => {
    const limited = counted(fetch);
    return route(request, env, { ...all, fetch: (url, init) => (String(url) === catalogueUrl ? fetch(url, init) : limited(url, init)) });
  });
  // HEAD gets exactly the headers GET would, and no body.
  return request.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res;
}

export default { fetch: (request, env, ctx) => handle(request, env, { waitUntil: (p) => ctx?.waitUntil?.(p) }) };
