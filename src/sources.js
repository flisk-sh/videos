// Video search for videos.flisk.si. Two open, free sources searched live, no key, no scraping:
//   peertube: the search of each PeerTube server in src/trusted.js, for that server's own videos
//   archive:  the Internet Archive's advanced search, restricted to movies in the collections of src/trusted.js
//   vimeo:    the documentaries we picked by hand (src/picks.js), searched in memory, no request
//   youtube, ccc: videos of the channels and conferences we follow (src/feeds.js), searched in our own catalogue; neither is asked anything here
// Each server and the Archive get at most one request per page view, the answer
// is kept 10 minutes in the Cache API, and a source that fails never fails the page: the other one is shown.
import { cleanQuery, validHost, validId, httpsImage, inBucket, DURATIONS, MAX_PAGE } from './validate.js';
import { PICKS } from './picks.js';
import { searchOurs } from './search.js';
import { isBlocked } from './quality.js';
import { channelOf } from './feeds.js';
import { peertubeHosts, isTrustedHost, archiveOnly } from './trusted.js';

export const UA = 'flisk-videos/1.0 (https://videos.flisk.si)';
export const PAGE_SIZE = 20;
export const CACHE_SECONDS = 600;
const TIMEOUT_MS = 5000;
export const SOURCE_NAMES = { peertube: 'PeerTube', archive: 'Internet Archive', vimeo: 'Vimeo', youtube: 'YouTube', ccc: 'media.ccc.de' };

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
// The picture of a video in a PeerTube server's answer. A server from 8.1 on lists it in several sizes: the smallest wide one
// that fills a card, or the largest when all are smaller.
const CARD_WIDTH = 640;
export const peertubePicture = (host, x) => {
  const all = (Array.isArray(x?.thumbnails) ? x.thumbnails : []).filter((t) => t?.width > 0 && httpsImage(t.fileUrl)).sort((a, b) => a.width - b.width);
  const wide = all.filter((t) => t.width > t.height);
  const some = wide.length ? wide : all;
  const path = x?.previewPath || x?.thumbnailPath;
  return httpsImage((some.find((t) => t.width >= CARD_WIDTH) ?? some.at(-1))?.fileUrl ?? (path && `https://${host}${path}`));
};

// The answer of one server's search. Only videos of that server: what it knows of others is not what we chose.
export function parsePeerTubeSearch(j, host) {
  if (!j || !Array.isArray(j.data)) return null;
  const out = [];
  for (const x of j.data) {
    if (!x || typeof x !== 'object' || x.isLive || x.nsfw === true || x.isLocal === false) continue;
    const from = x.channel?.host || x.account?.host || host;
    const id = [x.uuid, x.shortUUID].find((v) => validId('peertube', v));
    const title = clean(x.name, 200);
    if (!id || from !== host || !title) continue;
    out.push({
      id,
      src: 'peertube',
      host,
      title,
      channel: clean(x.channel?.displayName || x.account?.displayName || x.channel?.name, 100),
      thumbnail: peertubePicture(host, x) || null,
      duration: count(x.duration),
      views: count(x.views),
      published: isoDate(x.publishedAt),
      url: `https://${host}/videos/watch/${id}`,
      snippet: clean(x.truncatedDescription ?? x.description, 200),
    });
  }
  return out;
}

export const archiveImage = (id) => `https://archive.org/services/img/${id}`;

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
      thumbnail: archiveImage(x.identifier),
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
export async function getJson(fetch, url, { redirect = 'follow', headers = {}, timeout = TIMEOUT_MS } = {}) {
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout), redirect });
    if (!r.ok) return { status: r.status, data: null };
    return { status: r.status, data: await r.json().catch(() => null) };
  } catch {
    return { status: 0, data: null };
  }
}

export const peertubeUrl = (host, { q, dur, count }) => {
  const b = DURATIONS[dur];
  return `https://${host}/api/v1/search/videos?search=${encodeURIComponent(q)}&searchTarget=local&isLocal=true&count=${count}&start=0&nsfw=false&sort=-match${b ? `&durationMin=${b.min}${b.max === Infinity ? '' : `&durationMax=${b.max}`}` : ''}`;
};
// Lucene operators are dropped: the words are what matters, and a stray quote or colon must not break the query.
export const archiveTerms = (q) => q.replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ').replace(/\s+/g, ' ').trim();
export const archiveUrl = ({ query, page, per, sort }) =>
  `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}${['identifier', 'title', 'creator', 'description', 'date', 'downloads', 'runtime'].map((f) => `&fl%5B%5D=${f}`).join('')}${sort ? `&sort%5B%5D=${encodeURIComponent(sort)}` : ''}&rows=${per}&page=${page}&output=json`;

// ---- cache: the Cache API of the Worker's data centre (free, no binding). Failures are never cached. ----
const cacheKey = (name, params) => new Request(`https://videos.flisk.si/cache/${name}/v1?${new URLSearchParams(params)}`);
// `keep(value)` decides whether a finished value is worth storing (a partial answer is not); `seconds` is how long, a number or seconds(value).
export async function cached(cache, name, params, make, { seconds = CACHE_SECONDS, keep = (v) => v != null } = {}) {
  const key = cacheKey(name, params);
  try {
    const hit = await cache?.match(key);
    if (hit) return await hit.json();
  } catch {}
  const value = await make();
  if (value != null && keep(value)) await store(cache, name, params, value, typeof seconds === 'function' ? seconds(value) : seconds);
  return value;
}
async function store(cache, name, params, value, seconds) {
  try {
    await cache?.put(cacheKey(name, params), new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${seconds}` } }));
  } catch {}
}

const FROM_SERVER = 20; // videos asked of one PeerTube server for one search
// One slow server must not hold up the page: once half of them gave videos, the others get a little longer, and nobody waits for more than
// two seconds (search.flisk.si, which asks our API, waits 2.5). What comes later is kept for the next one who asks.
const GRACE_MS = 400;
const LONGEST_MS = 2000;
// Each job gives true when its server had videos; one that failed or found nothing is no reason to hurry the others.
function soonEnough(jobs) {
  return new Promise((resolve) => {
    let left = jobs.length;
    let good = 0;
    let grace = null;
    const longest = setTimeout(() => done(), LONGEST_MS);
    const done = () => { clearTimeout(grace); clearTimeout(longest); resolve(); };
    for (const job of jobs) job.then((ok) => {
      left--;
      if (ok) good++;
      if (!left) done();
      else if (good >= jobs.length / 2) grace ??= setTimeout(done, GRACE_MS);
    });
  });
}
// { items, full } where `full` says the source may have more on the next page; null on failure.
const FETCHERS = {
  // One request to each server for its best matches; taken in turn they make one list, and each page is cut from that same list.
  // A server that does not answer in time is left out. That list is `partial` and kept for a minute only.
  peertube: async ({ q, page, dur, per }, { fetch, cache, waitUntil }) => {
    const params = { q: q.toLowerCase(), dur: dur || '' };
    const seconds = (v) => (v.partial ? 60 : CACHE_SECONDS);
    const found = await cached(cache, 'peertube', params, async () => {
      const hosts = peertubeHosts();
      const answers = hosts.map(() => null);
      // `shown` is the list that went out already: it stays in front, so that the next page follows the one somebody has seen.
      const list = (shown = []) => {
        const ok = answers.filter(Boolean);
        return ok.length ? { items: interleave([[...shown, ...interleave(ok)]]), partial: ok.length < answers.length } : null;
      };
      const jobs = hosts.map(async (host, i) => {
        const { data } = await getJson(fetch, peertubeUrl(host, { q, dur, count: FROM_SERVER }), { redirect: 'manual' });
        answers[i] = parsePeerTubeSearch(data, host)?.filter((r) => inBucket(r.duration, dur)) ?? null;
        return answers[i]?.length > 0;
      });
      let all = false;
      const last = Promise.all(jobs).then(() => { all = true; });
      await soonEnough(jobs);
      const now = list();
      if (!all) waitUntil(last.then(() => { const v = list(now?.items); return v && store(cache, 'peertube', params, v, seconds(v)); }));
      return now;
    }, { seconds });
    const end = page * per;
    return found && { items: found.items.slice(end - per, end), full: found.items.length > end, partial: found.partial };
  },
  archive: async ({ q, page, dur, per }, { fetch, cache }) => {
    const terms = archiveTerms(q);
    const only = archiveOnly();
    if (!terms || !only) return { items: [], full: false };
    return cached(cache, 'trusted-archive', { q: terms.toLowerCase(), page, dur: dur || '', per }, async () => {
      const { data } = await getJson(fetch, archiveUrl({ query: `(${terms}) AND mediatype:movies${only}`, page, per }));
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

// Our picks lead the first page of a search over everything ('open'), at most this many, so the live results stay in sight.
export const PICKS_FIRST = 8;
// After them, videos from the channels we follow (src/feeds.js), found in the catalogue.
export const FOLLOWED_FIRST = 6;

// What two searches of ours found, as one. What has every word of either goes before what is only close.
function bothWays(typed, english) {
  if (!english) return typed;
  const exact = [english, typed].filter((r) => r.videos.length && !r.close);
  const from = exact.length ? exact : [english, typed];
  return { videos: [...new Set(from.flatMap((r) => r.videos))], close: !exact.length && from.some((r) => r.close) };
}

// { results, sources: { peertube, archive, vimeo, youtube } each 'ok' | 'failed' | 'skipped', hasMore, page }
// src 'all' is everything of ours: the picks and the catalogue, no request to a live source. 'open' adds PeerTube and the
// Internet Archive, from the places in src/trusted.js only (docs/adr/0026).
// `catalogue()` gives the videos of the channels we follow (PeerTube, YouTube and media.ccc.de). `close` is true when no video of ours has every
// word and the results are those that have some of them (src/search.js). Only a search of ours alone does that.
// `partial` is true when some of the PeerTube servers did not answer.
// vimeo is 'skipped' when no pick matches, and youtube when nothing in the catalogue does, so "every source failed" keeps its meaning.
// `english`: the same words in English, when they were typed in another language (src/words.js). Our topics are English, so our own
// videos are looked up with both; the live sources get the words as typed.
export async function searchVideos({ q, english = q, src = 'all', page = 1, dur = null }, { fetch = globalThis.fetch, cache = globalThis.caches?.default, catalogue = async () => [], waitUntil = () => {} } = {}) {
  q = cleanQuery(q);
  const lookUp = (videos) => bothWays(searchOurs(q, videos), english === q ? null : searchOurs(cleanQuery(english), videos));
  const inLength = (r) => inBucket(r.duration, dur);
  if (src === 'vimeo') {
    const { videos, close } = lookUp(PICKS.filter(inLength));
    const from = (page - 1) * PAGE_SIZE;
    return { results: videos.slice(from, from + PAGE_SIZE), sources: { peertube: 'skipped', archive: 'skipped', vimeo: 'ok', youtube: 'skipped' }, hasMore: videos.length > from + PAGE_SIZE, page, close };
  }
  const collected = async () => (await catalogue()).filter((r) => (src === 'all' || src === 'open' || r.src === src) && inLength(r));
  if (src === 'all' || src === 'youtube' || src === 'ccc') {
    const { videos, close } = lookUp([...(src === 'all' ? PICKS.filter(inLength) : []), ...(await collected())]);
    const found = interleave([videos]); // for one list: only drops repeats
    const from = (page - 1) * PAGE_SIZE;
    return { results: found.slice(from, from + PAGE_SIZE), sources: { peertube: 'skipped', archive: 'skipped', vimeo: src === 'all' ? 'ok' : 'skipped', youtube: src === 'ccc' ? 'skipped' : 'ok' }, hasMore: found.length > from + PAGE_SIZE, page, close };
  }
  const exact = (videos) => { const r = lookUp(videos); return r.close ? [] : r.videos; };
  const picks = page === 1 && src === 'open' ? exact(PICKS.filter(inLength)).slice(0, PICKS_FIRST) : [];
  const wanted = src === 'open' ? Object.keys(FETCHERS) : [src].filter((s) => FETCHERS[s]);
  const per = wanted.length > 1 ? PAGE_SIZE / 2 : PAGE_SIZE;
  const first = page === 1 && src !== 'archive' ? collected().then(exact) : [];
  const answers = await Promise.all(wanted.map((s) => FETCHERS[s]({ q, page, dur, per }, { fetch, cache, waitUntil }).catch(() => null)));
  const sources = { peertube: 'skipped', archive: 'skipped', vimeo: picks.length ? 'ok' : 'skipped', youtube: 'skipped' };
  wanted.forEach((s, i) => (sources[s] = answers[i] ? 'ok' : 'failed'));
  const ok = answers.filter(Boolean);
  const lead = [...picks, ...spread(await first, FOLLOWED_FIRST)];
  if (lead.some((r) => r.src === 'youtube')) sources.youtube = 'ok';
  const known = new Set(lead.map((r) => `${r.src}:${r.id}`));
  const live = interleave(ok.map((a) => a.items), PAGE_SIZE).filter((r) => !known.has(`${r.src}:${r.id}`) && !isBlocked(r) && (r.src !== 'peertube' || isTrustedHost(r.host)));
  return { results: [...lead, ...live], sources, hasMore: page < MAX_PAGE && ok.some((a) => a.full), partial: ok.some((a) => a.partial), page };
}

export const HOME_CARDS = 12;

// Up to `n` items in their original order, no more than `per` from one channel while others are waiting, so one
// uploader's series cannot fill a row. Short lists are topped up with what was skipped.
export function spread(items, n = HOME_CARDS, per = 2) {
  const seen = new Map();
  const picked = new Set();
  items.forEach((r, i) => {
    const k = channelOf(r); // a channel that moved is still one channel
    if (picked.size < n && (seen.get(k) || 0) < per) {
      seen.set(k, (seen.get(k) || 0) + 1);
      picked.add(i);
    }
  });
  items.forEach((_, i) => picked.size < n && picked.add(i));
  return items.filter((_, i) => picked.has(i));
}
