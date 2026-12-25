// Video search for videos.flisk.si. Two open, free sources searched live, no key, no scraping:
//   peertube: SepiaSearch (sepiasearch.org), the search engine of the PeerTube network
//   archive:  the Internet Archive's advanced search, restricted to mediatype:movies
//   vimeo:    the documentaries we picked by hand (src/picks.js), searched in memory, no request
//   youtube:  videos of the channels we follow (src/feeds.js), searched in our own catalogue; YouTube is not asked anything here
// Each source gets at most one request per page view, its answer
// is kept 10 minutes in the Cache API, and a source that fails never fails the page: the other one is shown.
import { cleanQuery, validHost, validId, httpsImage, inBucket, DURATIONS, MAX_PAGE } from './validate.js';
import { searchPicks } from './picks.js';

export const UA = 'flisk-videos/1.0 (https://videos.flisk.si)';
export const PAGE_SIZE = 20;
export const CACHE_SECONDS = 600;
const TIMEOUT_MS = 5000;
export const SOURCE_NAMES = { peertube: 'PeerTube', archive: 'Internet Archive', vimeo: 'Vimeo', youtube: 'YouTube' };

// ---- text and number cleaning (everything remote is plain text from here on, escaped again when it is printed) ----
const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ' };
export const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const first = (v) => (Array.isArray(v) ? v.find((x) => typeof x === 'string') : v);
// HTML (the Archive's descriptions) to plain text with line breaks kept. Entities are decoded once; the result is
// still just text and is escaped when it is printed.
export function plain(html, n) {
  const s = String(first(html) ?? '')
    .replace(/<(?:br|\/p|\/div|\/li|\/h\d)\b[^>]*>/gi, '\n')
    .split("<").map((part, i) => (!i ? part : /^[\s\d=-]/.test(part) ? "<" + part : part.slice(part.indexOf(">") + 1))).join("")
    .replace(/&(?:amp|lt|gt|quot|#39|#x27|nbsp);/g, (m) => entities[m])
    .replace(/[^\S\n]+/g, ' ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s.slice(0, n);
}
// Plain text (PeerTube descriptions are text, not HTML) with its line breaks kept, nothing decoded or stripped.
export const lines = (t, n) =>
  String(t ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, n);
const count = (v) => (Number.isFinite(+v) && v !== null && v !== '' && +v >= 0 ? Math.round(+v) : null);
const isoDate = (s) => {
  const t = Date.parse(String(s ?? ''));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
// "01:02:03", "12:34", "754" or 754.5 -> seconds.
export function seconds(v) {
  const s = String(first(v) ?? '').trim();
  if (/^\d{1,6}(\.\d+)?$/.test(s)) return Math.round(+s);
  const m = /^(?:(\d{1,3}):)?(\d{1,3}):(\d{1,2})(?:\.\d+)?$/.exec(s);
  return m ? +(m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : null;
}

// ---- parsing: each returns an array of results (maybe empty), or null when the answer is not the shape we expect ----
export function parseSepia(j) {
  if (!j || !Array.isArray(j.data)) return null;
  const out = [];
  for (const x of j.data) {
    if (!x || typeof x !== 'object' || x.isLive || x.nsfw === true) continue;
    const host = x.channel?.host || x.account?.host;
    const id = [x.uuid, x.shortUUID].find((v) => validId('peertube', v));
    const title = clean(x.name, 200);
    if (!id || !validHost(host) || !title) continue;
    out.push({
      id,
      src: 'peertube',
      host,
      title,
      channel: clean(x.channel?.displayName || x.account?.displayName || x.channel?.name, 100),
      thumbnail: httpsImage(x.thumbnailUrl) || null,
      duration: count(x.duration),
      views: count(x.views),
      published: isoDate(x.publishedAt),
      url: `https://${host}/videos/watch/${id}`,
      snippet: clean(x.truncatedDescription ?? x.description, 200),
    });
  }
  return out;
}

export function parseArchive(j) {
  const docs = j?.response?.docs;
  if (!Array.isArray(docs)) return null;
  const out = [];
  for (const x of docs) {
    if (!x || typeof x !== 'object' || !validId('archive', x.identifier)) continue;
    const title = clean(first(x.title), 200);
    if (!title) continue;
    const creators = (Array.isArray(x.creator) ? x.creator : [x.creator]).filter((c) => typeof c === 'string').slice(0, 3);
    out.push({
      id: x.identifier,
      src: 'archive',
      host: 'archive.org',
      title,
      channel: clean(creators.join(', '), 100),
      thumbnail: `https://archive.org/services/img/${x.identifier}`,
      duration: seconds(x.runtime),
      views: count(x.downloads), // the Archive has no view counter: downloads is the nearest number
      published: isoDate(x.date),
      url: `https://archive.org/details/${x.identifier}`,
      snippet: clean(plain(x.description, 400), 200),
    });
  }
  return out;
}

// ---- requests ----
// { status, data }: status 0 when the request failed or timed out, data null when the body was not JSON.
export async function getJson(fetch, url, { redirect = 'follow', headers = {} } = {}) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: AbortSignal.timeout(TIMEOUT_MS), redirect });
    if (!r.ok) return { status: r.status, data: null };
    return { status: r.status, data: await r.json().catch(() => null) };
  } catch {
    return { status: 0, data: null };
  }
}

export const sepiaUrl = ({ q, page, dur, per }) => {
  const b = DURATIONS[dur];
  return `https://sepiasearch.org/api/v1/search/videos?search=${encodeURIComponent(q)}&count=${per}&start=${(page - 1) * per}&nsfw=false${b ? `&durationMin=${b.min}${b.max === Infinity ? '' : `&durationMax=${b.max}`}` : ''}`;
};
// Lucene operators are dropped: the words are what matters, and a stray quote or colon must not break the query.
export const archiveTerms = (q) => q.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').replace(/\s+/g, ' ').trim();
export const archiveUrl = ({ query, page, per, sort }) =>
  `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}${['identifier', 'title', 'creator', 'description', 'date', 'downloads', 'runtime'].map((f) => `&fl%5B%5D=${f}`).join('')}${sort ? `&sort%5B%5D=${encodeURIComponent(sort)}` : ''}&rows=${per}&page=${page}&output=json`;

// ---- cache: the Cache API of the Worker's data centre (free, no binding). Failures are never cached. ----
const cacheKey = (name, params) => new Request(`https://videos.flisk.si/cache/${name}/v1?${new URLSearchParams(params)}`);
// `keep(value)` decides whether a finished value is worth storing (a partial answer is not); `seconds` is how long.
export async function cached(cache, name, params, make, { seconds = CACHE_SECONDS, keep = (v) => v != null } = {}) {
  const key = cacheKey(name, params);
  try {
    const hit = await cache?.match(key);
    if (hit) return await hit.json();
  } catch {}
  const value = await make();
  if (value != null && keep(value)) {
    try {
      await cache?.put(key, new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` } }));
    } catch {}
  }
  return value;
}

// One source, one request. { items, full } where `full` says the source may have more on the next page; null on failure.
const FETCHERS = {
  peertube: ({ q, page, dur, per }, { fetch, cache }) =>
    cached(cache, 'sepia', { q: q.toLowerCase(), page, dur: dur || '', per }, async () => {
      const { data } = await getJson(fetch, sepiaUrl({ q, page, dur, per }));
      const all = parseSepia(data);
      if (!all) return null;
      return { items: all.filter((r) => inBucket(r.duration, dur)).slice(0, per), full: Array.isArray(data.data) && data.data.length >= per };
    }),
  archive: async ({ q, page, dur, per }, { fetch, cache }) => {
    const terms = archiveTerms(q);
    if (!terms) return { items: [], full: false };
    return cached(cache, 'archive', { q: terms.toLowerCase(), page, dur: dur || '', per }, async () => {
      const { data } = await getJson(fetch, archiveUrl({ query: `(${terms}) AND mediatype:movies`, page, per }));
      const all = parseArchive(data);
      if (!all) return null;
      // The Archive cannot filter by length, so a length filter is applied here; items with no known runtime are left out.
      return { items: all.filter((r) => inBucket(r.duration, dur)).slice(0, per), full: data.response.docs.length >= per };
    });
  },
};

// Take one from each list in turn, so neither source buries the other, and drop repeats (same video, or the same title
// from the same channel).
const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function interleave(lists, limit = Infinity) {
  const seen = new Set();
  const out = [];
  const queues = lists.map((l) => [...l]);
  while (queues.some((l) => l.length) && out.length < limit) {
    for (const l of queues) {
      const r = l.shift();
      if (!r) continue;
      const keys = [`${r.src}:${r.host}:${r.id}`, `${norm(r.title)}|${norm(r.channel)}`];
      if (keys.some((k) => seen.has(k))) continue;
      keys.forEach((k) => seen.add(k));
      out.push(r);
      if (out.length >= limit) break;
    }
  }
  return out;
}

// Our picks lead the first page of a search over everything, at most this many, so the live results stay in sight.
export const PICKS_FIRST = 8;
// After them, videos from the channels we follow (src/feeds.js), found in the catalogue.
export const FOLLOWED_FIRST = 6;

// { results, sources: { peertube, archive, vimeo, youtube } each 'ok' | 'failed' | 'skipped', hasMore, page }
// `followed(q)` finds videos in the catalogue (PeerTube and YouTube).
// vimeo is 'skipped' when no pick matches, and youtube when nothing in the catalogue does, so "every source failed" keeps its meaning.
export async function searchVideos({ q, src = 'all', page = 1, dur = null }, { fetch = globalThis.fetch, cache = globalThis.caches?.default, followed = async () => [] } = {}) {
  q = cleanQuery(q);
  const matches = src === 'all' || src === 'vimeo' ? searchPicks(q).filter((r) => inBucket(r.duration, dur)) : [];
  if (src === 'vimeo') {
    const from = (page - 1) * PAGE_SIZE;
    return { results: matches.slice(from, from + PAGE_SIZE), sources: { peertube: 'skipped', archive: 'skipped', vimeo: 'ok', youtube: 'skipped' }, hasMore: matches.length > from + PAGE_SIZE, page };
  }
  const ours = async () => (await followed(q)).filter((r) => (src === 'all' || r.src === src) && inBucket(r.duration, dur));
  if (src === 'youtube') {
    const found = await ours();
    const from = (page - 1) * PAGE_SIZE;
    return { results: found.slice(from, from + PAGE_SIZE), sources: { peertube: 'skipped', archive: 'skipped', vimeo: 'skipped', youtube: 'ok' }, hasMore: found.length > from + PAGE_SIZE, page };
  }
  const picks = page === 1 ? matches.slice(0, PICKS_FIRST) : [];
  const wanted = src === 'all' ? Object.keys(FETCHERS) : [src].filter((s) => FETCHERS[s]);
  const per = wanted.length > 1 ? PAGE_SIZE / 2 : PAGE_SIZE;
  const first = page === 1 && src !== 'archive' ? ours() : [];
  const answers = await Promise.all(wanted.map((s) => FETCHERS[s]({ q, page, dur, per }, { fetch, cache }).catch(() => null)));
  const sources = { peertube: 'skipped', archive: 'skipped', vimeo: picks.length ? 'ok' : 'skipped', youtube: 'skipped' };
  wanted.forEach((s, i) => (sources[s] = answers[i] ? 'ok' : 'failed'));
  const ok = answers.filter(Boolean);
  const lead = [...picks, ...spread(await first, FOLLOWED_FIRST)];
  if (lead.some((r) => r.src === 'youtube')) sources.youtube = 'ok';
  const known = new Set(lead.map((r) => `${r.src}:${r.id}`));
  const live = interleave(ok.map((a) => a.items), PAGE_SIZE).filter((r) => !known.has(`${r.src}:${r.id}`));
  return { results: [...lead, ...live], sources, hasMore: page < MAX_PAGE && ok.some((a) => a.full), page };
}

// ---- the home page: two rows, at most two requests per home view, kept 15 minutes as one finished piece of data ----
export const HOME_SECONDS = 900;
export const HOME_CARDS = 12;
// "Popular on PeerTube": the most viewed videos published in the last 30 days that run at least a minute. SepiaSearch
// refuses an empty search, so the row is the month's most viewed videos for this one broad word.
export const POPULAR = { query: 'documentary', days: 30, minSeconds: 60 };
// "Classic films and shorts": the Archive's curated film collections, most downloaded first.
export const CLASSICS = { query: 'collection:(feature_films OR prelinger) AND mediatype:movies', sort: 'downloads desc' };
const DAY_MS = 86400000;

// Up to `n` items in their original order, no more than `per` from one channel while others are waiting, so one
// uploader's series cannot fill a row. Short lists are topped up with what was skipped.
export function spread(items, n = HOME_CARDS, per = 2) {
  const seen = new Map();
  const picked = new Set();
  items.forEach((r, i) => {
    const k = `${r.host}|${r.channel}`;
    if (picked.size < n && (seen.get(k) || 0) < per) {
      seen.set(k, (seen.get(k) || 0) + 1);
      picked.add(i);
    }
  });
  items.forEach((_, i) => picked.size < n && picked.add(i));
  return items.filter((_, i) => picked.has(i));
}

// The same film is often uploaded to many PeerTube servers under slightly different titles. Two long videos that run
// exactly the same number of seconds are the same film: only the first (most viewed) one is kept.
const REPOST_MIN_SECONDS = 600;
export function dropReposts(items) {
  const seen = new Set();
  return items.filter((r) => {
    if (!(r.duration >= REPOST_MIN_SECONDS)) return true;
    if (seen.has(r.duration)) return false;
    seen.add(r.duration);
    return true;
  });
}

export const popularUrl = ({ since, per }) =>
  `https://sepiasearch.org/api/v1/search/videos?search=${encodeURIComponent(POPULAR.query)}&sort=-views&startDate=${encodeURIComponent(since)}&durationMin=${POPULAR.minSeconds}&count=${per}&start=0&nsfw=false`;

// { popular, classics }: each a list of results (up to 12), or null when that source did not answer. Never throws.
// Asks for more than it shows (one request each, 40 and 30 items) so that no single channel fills a row and the parsers
// can drop live, nsfw and unusable entries.
export async function homeFeeds({ fetch = globalThis.fetch, cache = globalThis.caches?.default, now = Date.now } = {}) {
  const day = Math.floor(now() / DAY_MS) * DAY_MS; // midnight UTC, so the URL does not change within a day
  const since = new Date(day - POPULAR.days * DAY_MS).toISOString();
  const row = async (url, parse) => {
    const { data } = await getJson(fetch, url);
    const all = parse(data);
    return all ? spread(all) : null;
  };
  const value = await cached(
    cache,
    'home',
    {},
    async () => {
      const [popular, classics] = await Promise.all([
        row(popularUrl({ since, per: 40 }), (data) => { const all = parseSepia(data); return all && dropReposts(all); }).catch(() => null),
        row(archiveUrl({ query: CLASSICS.query, sort: CLASSICS.sort, page: 1, per: 30 }), parseArchive).catch(() => null),
      ]);
      return { popular, classics };
    },
    { seconds: HOME_SECONDS, keep: (v) => Array.isArray(v.popular) && Array.isArray(v.classics) },
  );
  const list = (v) => (Array.isArray(v) ? v.slice(0, HOME_CARDS) : null);
  return { popular: list(value?.popular), classics: list(value?.classics) };
}
