// The collector: looks at every channel in src/feeds.js, adds what is new and a little of what is older, and takes out
// what is gone. Each group of channels has a small workflow that runs it on a checkout of the `catalogue` branch
// (.github/workflows/grow-*.yml). With a group, only its channels are asked for videos; the others keep theirs.
//   YOUTUBE_API_KEY=... bun scripts/collect.js <folder> [group]     reads and writes <folder>/catalogue.json and <folder>/state.json
// Without the key the YouTube channels are left out of the run. Why it works like this: docs/adr/0005-the-catalogue-grows-by-itself.md
import { FEEDS, GROUPS } from '../src/feeds.js';
import { clean, getJson } from '../src/sources.js';
import { httpsImage, validHost, validId } from '../src/validate.js';

export const LIMITS = {
  perRun: 10, // added in one run, new and older together, so the site grows steadily
  firstRun: 48, // for a group with no videos yet, or its page would start almost bare
  olderPerFeed: 2, // of those, older videos from one channel (the first run shares its room out evenly instead)
  list: 25, // videos in one answer of a channel
  minSeconds: 300,
  checks: { peertube: 10, youtube: 100 }, // known videos asked about again in one run: one request each, and one per 50
  strikes: 2, // a video leaves after this many checks in a row that say it is gone
  staleDays: 25, // YouTube's rules: what its API said may be kept for 30 days, then it is refreshed or deleted
  blockedIn: 10, // a video that may not be played in more countries than this is left out
  perGroup: 400, // the oldest of a group make room for its new ones, so a busy group cannot push out another
};
const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;

const iso = (s) => (Number.isNaN(Date.parse(s)) ? null : new Date(s).toISOString());
// "PT1H2M3S" -> 3723. A running or planned broadcast has "P0D".
export const isoSeconds = (s) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s ?? '');
  return m ? +(m[1] || 0) * 86400 + +(m[2] || 0) * 3600 + +(m[3] || 0) * 60 + +(m[4] || 0) : 0;
};

// What we keep of a video, or null when it is not for us.
function entry(feed, v) {
  const title = clean(v.title, 200);
  if (!title || !validId(feed.type, v.id) || !validHost(v.host) || !v.published || !(v.duration >= LIMITS.minSeconds) || feed.skip?.test(title)) return null;
  return {
    feed: feed.key,
    src: feed.type,
    id: v.id,
    host: v.host,
    title,
    channel: clean(v.channel, 100),
    thumbnail: httpsImage(v.thumbnail),
    duration: Math.round(v.duration),
    published: v.published,
    topics: feed.topics,
    text: clean(v.text, 160),
  };
}

const YOUTUBE = 'https://www.googleapis.com/youtube/v3';
// The key goes in a header, so it is in no address, log or error.
const youtube = async (path, { fetch, key }) => (await getJson(fetch, `${YOUTUBE}/${path}`, { headers: { 'x-goog-api-key': key } })).data;
const youtubeVideos = async (ids, ctx) => {
  const data = await youtube(`videos?part=snippet,contentDetails,status&maxResults=50&id=${ids.join(',')}`, ctx);
  return Array.isArray(data?.items) ? new Map(data.items.map((x) => [x.id, x])) : null;
};
function youtubeEntry(feed, x) {
  const { snippet = {}, contentDetails = {}, status = {} } = x ?? {};
  const region = contentDetails.regionRestriction ?? {};
  // Videos made for children come with rules about tracking that a site with analytics had better not try to meet.
  if (!status.embeddable || status.privacyStatus !== 'public' || status.madeForKids || region.allowed || region.blocked?.length > LIMITS.blockedIn) return null;
  if (snippet.liveBroadcastContent && snippet.liveBroadcastContent !== 'none') return null;
  return entry(feed, {
    id: x.id,
    host: 'www.youtube.com',
    title: snippet.title,
    channel: snippet.channelTitle,
    thumbnail: (snippet.thumbnails?.high ?? snippet.thumbnails?.medium)?.url,
    duration: isoSeconds(contentDetails.duration),
    published: iso(snippet.publishedAt),
    text: snippet.description,
  });
}

const peertubeEntry = (feed, x) => {
  if (x?.isLocal === false || x?.isLive || x?.nsfw) return null;
  const image = x?.previewPath || x?.thumbnailPath;
  return entry(feed, { id: x?.uuid, host: feed.host, title: x?.name, channel: x?.channel?.displayName, thumbnail: image && `https://${feed.host}${image}`, duration: x?.duration, published: iso(x?.publishedAt), text: x?.truncatedDescription });
};

// One adapter for each kind of source.
//   list(feed, page, ctx)     one page of a channel, newest first: { items, next }. items has null for a video that is not
//                             for us (its place still counts); `page` is '' for the first one, otherwise the `next` of the one
//                             before; next is null after the last. null when the source did not answer.
//   check(videos, ctx, feedOf)  Map of id -> the video as it is now, or null when it is gone. No entry: the source did not say.
export const ADAPTERS = {
  peertube: {
    async list(feed, page, { fetch }) {
      const start = Number(page) || 0;
      const { data } = await getJson(fetch, `https://${feed.host}/api/v1/video-channels/${encodeURIComponent(feed.channel)}/videos?sort=-publishedAt&start=${start}&count=${LIMITS.list}&nsfw=false`);
      if (!Array.isArray(data?.data)) return null;
      const next = start + data.data.length;
      return { items: data.data.map((x) => peertubeEntry(feed, x)), next: data.data.length && next < data.total ? String(next) : null };
    },
    async check(videos, { fetch }) {
      const out = new Map();
      await Promise.all(videos.map(async (v) => {
        const { status } = await getJson(fetch, `https://${v.host}/api/v1/videos/${v.id}`);
        if (status === 200) out.set(v.id, v);
        else if ([401, 403, 404, 410].includes(status)) out.set(v.id, null);
      }));
      return out;
    },
  },
  // The official YouTube Data API: a page of a channel costs 2 units, a check of 50 videos 1, out of 10,000 free ones a day.
  youtube: {
    needsKey: true,
    async list(feed, page, ctx) {
      // A channel's uploads are a playlist whose id is the channel's with UU in front in place of UC.
      const data = await youtube(`playlistItems?part=contentDetails&maxResults=${LIMITS.list}&playlistId=UU${feed.channel.slice(2)}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, ctx);
      if (!Array.isArray(data?.items)) return null;
      const ids = data.items.map((x) => x?.contentDetails?.videoId).filter((id) => validId('youtube', id));
      const details = ids.length ? await youtubeVideos(ids, ctx) : new Map();
      return details && { items: ids.map((id) => youtubeEntry(feed, details.get(id))), next: data.nextPageToken || null };
    },
    async check(videos, ctx, feedOf) {
      const out = new Map();
      for (let i = 0; i < videos.length; i += 50) {
        const some = videos.slice(i, i + 50);
        const details = await youtubeVideos(some.map((v) => v.id), ctx);
        if (details) for (const v of some) out.set(v.id, youtubeEntry(feedOf(v), details.get(v.id)));
      }
      return out;
    },
  },
};

const newestFirst = (a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id);

// catalogue: { videos }; state: { older: { <feed>: { page, at } | 'done' }, strikes: { <id>: n } }. Returns new ones and a
// report. `group` limits the run to the channels of one group. A channel that does not answer keeps its videos and its place; the others go on.
export async function collect({ catalogue, state, feeds: all = FEEDS, group = null, now = Date.now(), fetch = globalThis.fetch, key = '' }) {
  const ctx = { fetch, key };
  const usable = (f) => !ADAPTERS[f.type].needsKey || !!key;
  const mine = all.filter((f) => !group || f.group === group);
  const feeds = mine.filter(usable);
  const byKey = new Map(all.map((f) => [f.key, f]));
  const feedOf = (v) => byKey.get(v.feed);
  let videos = (catalogue?.videos ?? []).filter(feedOf);
  const known = new Set(videos.map((v) => v.id));
  const older = Object.fromEntries(Object.entries(state?.older ?? {}).filter(([k]) => byKey.has(k)));
  const strikes = { ...state?.strikes };
  const failed = new Set();
  const size = (g) => videos.filter((v) => feedOf(v).group === g).length + added.filter((v) => feedOf(v).group === g).length;
  const added = [];
  const first = !videos.some((v) => mine.includes(feedOf(v)));
  let room = first ? LIMITS.firstRun : LIMITS.perRun;
  const share = first ? Math.ceil(LIMITS.firstRun / Math.max(1, feeds.length)) : LIMITS.olderPerFeed;
  const checked = new Date(now).toISOString();
  const take = (v) => { known.add(v.id); added.push({ ...v, checked }); room--; };

  // What is new: newer than everything we have from the channel. All channels first, so older videos only get the room that is left.
  const lists = new Map(await Promise.all(feeds.map(async (f) => [f.key, await ADAPTERS[f.type].list(f, '', ctx)])));
  const fresh = [];
  for (const f of feeds) {
    const page = lists.get(f.key);
    if (!page) { failed.add(f.key); continue; }
    const newest = videos.filter((v) => v.feed === f.key).reduce((m, v) => (v.published > m ? v.published : m), '');
    if (newest) fresh.push(...page.items.filter((v) => v && !known.has(v.id) && v.published > newest));
  }
  // Oldest of the new first: if there is no room for all, the next run still sees the rest as new.
  for (const v of fresh.sort(newestFirst).reverse()) if (room > 0) take(v);

  // What is older, from where the last run stopped, one page per channel at most.
  for (let i = 0; i < feeds.length && room > 0; i++) {
    const f = feeds[(i + Math.floor(now / HOUR_MS)) % feeds.length]; // another channel goes first each hour
    if (failed.has(f.key) || older[f.key] === 'done' || size(f.group) >= LIMITS.perGroup) continue;
    const place = older[f.key] ?? { page: '', at: 0 };
    const page = place.page ? await ADAPTERS[f.type].list(f, place.page, ctx) : lists.get(f.key);
    if (!page) { failed.add(f.key); continue; }
    let { at } = place;
    for (let left = share; at < page.items.length && left > 0 && room > 0; at++) {
      const v = page.items[at];
      if (v && !known.has(v.id)) { take(v); left--; }
    }
    older[f.key] = at < page.items.length ? { page: place.page, at } : page.next ? { page: page.next, at: 0 } : 'done';
  }

  // Is what we have still there? The ones not asked about for the longest time, and the ones that seemed gone last time.
  const gone = new Set();
  const seen = new Map();
  for (const [type, adapter] of Object.entries(ADAPTERS)) {
    if (adapter.needsKey && !key) continue;
    const ours = videos.filter((v) => v.src === type).sort((a, b) => a.checked.localeCompare(b.checked));
    const ask = [...new Set([...ours.filter((v) => strikes[v.id]), ...ours])].slice(0, LIMITS.checks[type]);
    for (const [id, v] of await adapter.check(ask, ctx, feedOf)) {
      if (v) { delete strikes[id]; seen.set(id, { ...v, checked }); continue; }
      strikes[id] = (strikes[id] ?? 0) + 1;
      if (strikes[id] >= LIMITS.strikes) gone.add(id);
    }
  }
  const stale = new Date(now - LIMITS.staleDays * DAY_MS).toISOString();
  const kept = videos.map((v) => seen.get(v.id) ?? v).filter((v) => !gone.has(v.id) && !(v.src === 'youtube' && v.checked < stale));
  const removed = videos.length - kept.length;
  const count = new Map();
  videos = [...kept, ...added].sort(newestFirst).filter((v) => {
    const g = feedOf(v).group;
    count.set(g, (count.get(g) ?? 0) + 1);
    return count.get(g) <= LIMITS.perGroup;
  });
  const here = new Set(videos.map((v) => v.id));
  for (const id of Object.keys(strikes)) if (!here.has(id)) delete strikes[id];
  return { catalogue: { videos }, state: { older, strikes }, report: { added, removed, failed: [...failed], asked: feeds.length, left: mine.length - feeds.length, total: videos.length } };
}

export const summary = ({ added, removed, failed, left, total }) =>
  [`${added.length} added, ${removed} removed, ${total} in all`, ...failed.map((k) => `no answer: ${k}`), ...(left ? [`${left} YouTube channels left out: there is no YOUTUBE_API_KEY`] : [])].join('\n');

if (import.meta.main) {
  const dir = process.argv[2];
  const group = process.argv[3] || null;
  if (!dir || (group && !Object.hasOwn(GROUPS, group))) throw new Error(`usage: bun scripts/collect.js <folder> [${Object.keys(GROUPS).join('|')}]`);
  // A file that is there but broken must stop the run: starting over would throw the catalogue away.
  const read = async (name) => { const f = Bun.file(`${dir}/${name}`); return (await f.exists()) ? f.json() : null; };
  const r = await collect({ catalogue: await read('catalogue.json'), state: await read('state.json'), group, key: process.env.YOUTUBE_API_KEY });
  await Bun.write(`${dir}/catalogue.json`, `{"videos":[\n${r.catalogue.videos.map((v) => JSON.stringify(v)).join(',\n')}\n]}\n`);
  await Bun.write(`${dir}/state.json`, `${JSON.stringify(r.state, null, 1)}\n`);
  console.log(summary(r.report));
  if (r.report.asked && r.report.failed.length === r.report.asked) process.exit(1);
}
