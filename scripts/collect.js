// The collector: looks at every channel in src/feeds.js, adds what is new and a little of what is older, and takes out
// what is gone. Each group of channels has a small workflow that runs it on a checkout of the `catalogue` branch
// (.github/workflows/grow-*.yml). A run does every group that is due, and with
// FORCE=true the named one in any case.
//   YOUTUBE_API_KEY=... bun scripts/collect.js <folder> <group>     reads and writes <folder>/catalogue.json and <folder>/state.json
// Without the key the YouTube channels are left out of the run. Why it works like this: docs/adr/0005-the-catalogue-grows-by-itself.md
import { FEEDS, GROUPS } from '../src/feeds.js';
import { PICKS } from '../src/picks.js';
import { isBlocked, weakTitle } from '../src/quality.js';
import { clean, getJson } from '../src/sources.js';
import { httpsImage, validHost, validId } from '../src/validate.js';

export const LIMITS = {
  perRun: 10, // added in one run, new and older together, so the site grows steadily
  firstRun: 48, // for a group with no videos yet, or its page would start almost bare
  olderPerFeed: { peertube: 1, youtube: 3 }, // of those, older videos from one channel (the first run shares its room out evenly instead)
  olderPages: 4, // only the most watched of a channel's older videos: this many pages of `list`
  startNew: 3, // a channel that we start to follow begins with this many of its newest videos
  searches: 3, // YouTube channels asked for their most watched videos in one run: that call has its own limit of 100 a day, for all groups together
  list: 25, // videos in one answer of a channel
  minSeconds: 300,
  checks: { peertube: 10, youtube: 100 }, // known videos asked about again in one run: one request each, and one per 50
  pickStrikes: 3, // the same for one of our own picks, which is then reported, not removed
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
  if (!title || !validId(feed.type, v.id) || !validHost(v.host) || !v.published || !(v.duration >= LIMITS.minSeconds) || weakTitle(title, feed.skip) || isBlocked({ src: feed.type, id: v.id })) return null;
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
//   popular(feed, page, ctx)  the same, most watched first. The order is the source's own; we compute no score.
//   check(videos, ctx, feedOf)  Map of id -> the video as it is now, or null when it is gone. No entry: the source did not say.
export const ADAPTERS = {
  peertube: {
    list: (feed, page, ctx) => ADAPTERS.peertube.page(feed, page, ctx, '-publishedAt'),
    popular: (feed, page, ctx) => ADAPTERS.peertube.page(feed, page, ctx, '-views'),
    async page(feed, page, { fetch }, sort) {
      const start = Number(page) || 0;
      const { data } = await getJson(fetch, `https://${feed.host}/api/v1/video-channels/${encodeURIComponent(feed.channel)}/videos?sort=${sort}&start=${start}&count=${LIMITS.list}&nsfw=false`);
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
  // `popular` uses search.list, which is counted apart: 100 calls a day.
  youtube: {
    needsKey: true,
    async list(feed, page, ctx) {
      // A channel's uploads are a playlist whose id is the channel's with UU in front in place of UC.
      const data = await youtube(`playlistItems?part=contentDetails&maxResults=${LIMITS.list}&playlistId=UU${feed.channel.slice(2)}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, ctx);
      if (!Array.isArray(data?.items)) return null;
      return ADAPTERS.youtube.items(feed, data, (x) => x?.contentDetails?.videoId, ctx);
    },
    async popular(feed, page, ctx) {
      // With a length, or a channel's shorts would fill the page.
      const data = await youtube(`search?part=id&type=video&order=viewCount&videoEmbeddable=true&videoDuration=${feed.length ?? 'long'}&maxResults=${LIMITS.list}&channelId=${feed.channel}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, ctx);
      return Array.isArray(data?.items) ? ADAPTERS.youtube.items(feed, data, (x) => x?.id?.videoId, ctx) : null;
    },
    async items(feed, data, idOf, ctx) {
      const ids = data.items.map(idOf).filter((id) => validId('youtube', id));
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

// Is a film of our own still at its source? true, false, or null when the source did not say. Vimeo's oEmbed answers 404 for
// a film that is gone; a film that is only blocked in some country still looks fine here (docs/adr/0002).
async function pickIsThere(p, { fetch }) {
  if (p.src !== 'vimeo') return null;
  const { status } = await getJson(fetch, `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(p.url)}`);
  return status === 200 ? true : status === 404 ? false : null;
}

// The workflow of this group also checks our own picks, because it is the one that can open an issue.
const PICKS_GROUP = 'documentaries';

const rotate = (list, by) => list.map((_, i) => list[(i + by) % list.length]);

// catalogue: { videos }; state: { since: { <feed>: date }, top: { <feed>: { page, at, n } | 'done' }, strikes: { <id>: n },
// picks: { <id>: n }, blocked: [{ src, id, feed, title }] }. `since`: what came out after it is new. `top`: our place in the channel's most watched videos.
// Returns new ones and a report. `group` limits the run to the channels of one group. A channel that does not answer keeps its videos and its place; the others go on.
export async function collect({ catalogue, state, feeds: all = FEEDS, group = null, picks = PICKS, check = true, checkPicks = true, now = Date.now(), fetch = globalThis.fetch, key = '' }) {
  const ctx = { fetch, key };
  const usable = (f) => !ADAPTERS[f.type].needsKey || !!key;
  const mine = all.filter((f) => !group || f.group === group);
  const feeds = mine.filter(usable);
  const byKey = new Map(all.map((f) => [f.key, f]));
  const feedOf = (v) => byKey.get(v.feed);
  const before = catalogue?.videos ?? [];
  // The rules are asked again for what is already in, so a new rule or a blocked video cleans up at the next run.
  let videos = before.filter((v) => feedOf(v) && !weakTitle(v.title, feedOf(v).skip) && !isBlocked(v));
  const known = new Set(videos.map((v) => v.id));
  const followed = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => byKey.has(k)));
  const top = followed(state?.top);
  const since = followed(state?.since);
  const strikes = { ...state?.strikes };
  const failed = new Set();
  const added = [];
  const size = (g) => [...videos, ...added].filter((v) => feedOf(v).group === g).length;
  const first = !videos.some((v) => mine.includes(feedOf(v)));
  let room = first ? LIMITS.firstRun : LIMITS.perRun;
  const share = (f) => (first ? Math.ceil(LIMITS.firstRun / Math.max(1, feeds.length)) : LIMITS.olderPerFeed[f.type]);
  const checked = new Date(now).toISOString();
  const sameTitle = (a, b) => a.toLowerCase() === b.toLowerCase();
  // Two addresses of one channel.
  const moved = (a, b) => byKey.get(a)?.movedTo === b || byKey.get(b)?.movedTo === a;
  // A blocked video may be at the channel's other address too, with an id of its own. So its title is remembered while it is blocked.
  const blocked = [...(state?.blocked ?? []), ...before.map(({ src, id, feed, title }) => ({ src, id, feed, title }))]
    .filter((v, i, list) => isBlocked(v) && list.findIndex((x) => x.id === v.id) === i);
  // A channel that moved to another server (`movedTo`) has the same videos twice, and the new address wins. True: nothing is
  // left to do for this video.
  const settled = (v) => {
    if (blocked.some((b) => moved(b.feed, v.feed) && sameTitle(b.title, v.title))) return true;
    const held = [...videos, ...added].filter((x) => x.feed !== v.feed && sameTitle(x.title, v.title));
    if (held.some((x) => x.feed === byKey.get(v.feed).movedTo)) return true;
    const old = held.find((x) => feedOf(x).movedTo === v.feed);
    if (!old) return false;
    videos = videos.map((x) => (x === old ? { ...v, checked } : x));
    known.add(v.id);
    return true;
  };
  const take = (v) => { known.add(v.id); added.push({ ...v, checked }); room--; };

  // What is new: out since we started to follow the channel. All channels first, so older videos only get the room that is left.
  const lists = new Map(await Promise.all(feeds.map(async (f) => [f.key, await ADAPTERS[f.type].list(f, '', ctx)])));
  const fresh = [];
  for (const f of feeds) {
    const page = lists.get(f.key);
    if (!page) { failed.add(f.key); continue; }
    const good = page.items.filter(Boolean).sort(newestFirst);
    since[f.key] ??= videos.filter((v) => v.feed === f.key).sort(newestFirst)[0]?.published ?? good[LIMITS.startNew]?.published ?? '';
    fresh.push(...good.filter((v) => !known.has(v.id) && v.published > since[f.key]));
  }
  // Oldest of the new first: if there is no room for all, the next run still sees the rest as new.
  for (const v of fresh.sort(newestFirst).reverse()) if (room > 0 && !settled(v)) take(v);

  // What is older: the most watched first, from where the last run stopped, one page per channel at most. Other channels go
  // first each hour, and a YouTube channel has its turn once in a few hours.
  const hour = Math.floor(now / HOUR_MS);
  const turns = [...rotate(feeds.filter((f) => f.type === 'youtube'), hour * LIMITS.searches), ...rotate(feeds.filter((f) => f.type !== 'youtube'), hour)];
  let searches = 0;
  for (const f of turns) {
    if (room <= 0) break;
    if (failed.has(f.key) || top[f.key] === 'done' || size(f.group) >= LIMITS.perGroup) continue;
    if (f.type === 'youtube' && ++searches > LIMITS.searches) continue;
    const place = top[f.key] ?? { page: '', at: 0, n: 1 };
    const page = await ADAPTERS[f.type].popular(f, place.page, ctx);
    if (!page) { failed.add(f.key); continue; }
    let { at } = place;
    for (let left = share(f); at < page.items.length && left > 0 && room > 0; at++) {
      const v = page.items[at];
      if (v && !known.has(v.id) && !settled(v)) { take(v); left--; }
    }
    top[f.key] = at < page.items.length ? { ...place, at } : page.next && place.n < LIMITS.olderPages ? { page: page.next, at: 0, n: place.n + 1 } : 'done';
  }

  // Is what we have still there? The ones not asked about for the longest time, and the ones that seemed gone last time.
  const gone = new Set();
  const seen = new Map();
  for (const [type, adapter] of Object.entries(ADAPTERS)) {
    if (!check || (adapter.needsKey && !key)) continue;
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
  const removed = before.length - kept.length;
  const count = new Map();
  videos = [...kept, ...added].sort(newestFirst).filter((v) => {
    const g = feedOf(v).group;
    count.set(g, (count.get(g) ?? 0) + 1);
    return count.get(g) <= LIMITS.perGroup;
  });
  const here = new Set(videos.map((v) => v.id));
  for (const id of Object.keys(strikes)) if (!here.has(id)) delete strikes[id];

  // The next one of our own picks, and those that seemed gone last time. Only a report: they were chosen by hand.
  const pickStrikes = Object.fromEntries(Object.entries(state?.picks ?? {}).filter(([id]) => picks.some((p) => p.id === id)));
  const gonePicks = [];
  const turn = (state?.nextPick ?? 0) % Math.max(1, picks.length);
  for (const p of checkPicks ? picks.filter((x, i) => pickStrikes[x.id] || i === turn) : []) {
    const there = await pickIsThere(p, ctx);
    if (there) delete pickStrikes[p.id];
    if (there === false && (pickStrikes[p.id] = (pickStrikes[p.id] ?? 0) + 1) === LIMITS.pickStrikes) gonePicks.push(p);
  }
  return { catalogue: { videos }, state: { since, top, strikes, picks: pickStrikes, blocked, nextPick: checkPicks ? turn + 1 : turn }, report: { added, removed, gonePicks, failed: [...failed], asked: feeds.length, left: mine.length - feeds.length, total: videos.length } };
}

// The workflow opens an issue for the "pick is gone" lines.
export const summary = ({ added, removed, gonePicks, failed, left, total }) =>
  [`${added.length} added, ${removed} removed, ${total} in all`, ...failed.map((k) => `no answer: ${k}`), ...gonePicks.map((p) => `pick is gone: ${p.title} ${p.url}`), ...(left ? [`${left} YouTube channels left out: there is no YOUTUBE_API_KEY`] : [])].join('\n');

// How often each group wants a run, in hours. The cron lines in grow-*.yml ask GitHub for the same, but GitHub starts only some
// of them, and late. So whichever run does start also does the groups that are behind (docs/adr/0008).
export const EVERY = { documentaries: 2, science: 6, films: 12, music: 12, making: 12 };
// Three quarters of the time is enough, or a run that comes a little early would leave its group for the next one.
export const dueGroups = (ran = {}, now = Date.now()) =>
  Object.keys(EVERY).filter((g) => !(now - Date.parse(ran[g]) < EVERY[g] * 0.75 * HOUR_MS));

// One run of a workflow: every group that is behind, and `force` whatever the clock says. Returns the new files, a report per
// group, and `ok`, false when no channel of any group answered.
export async function collectDue({ catalogue, state, force = null, checkPicks = false, now = Date.now(), ...rest }) {
  const due = dueGroups(state?.ran, now);
  const groups = force && !due.includes(force) ? [force, ...due] : due;
  const ran = { ...state?.ran };
  const reports = [];
  let files = { catalogue: catalogue ?? { videos: [] }, state: state ?? {} };
  for (const [i, group] of groups.entries()) {
    // The checks for videos that are gone happen once a run: two in the same minute would count as two strikes.
    const r = await collect({ ...files, group, now, check: i === 0, checkPicks: checkPicks && i === 0, ...rest });
    files = { catalogue: r.catalogue, state: r.state };
    reports.push([group, r.report]);
    if (!allFailed(r.report)) ran[group] = new Date(now).toISOString(); // otherwise the next run tries again
  }
  const asked = reports.filter(([, r]) => r.asked);
  return { catalogue: files.catalogue, state: { ...files.state, ran }, reports, ok: !asked.length || asked.some(([, r]) => !allFailed(r)) };
}
const allFailed = (r) => r.asked > 0 && r.failed.length === r.asked;

if (import.meta.main) {
  const [dir, group] = process.argv.slice(2);
  if (!dir || !Object.hasOwn(GROUPS, group ?? '')) throw new Error(`usage: bun scripts/collect.js <folder> ${Object.keys(GROUPS).join('|')}`);
  // A file that is there but broken must stop the run: starting over would throw the catalogue away.
  const read = async (name) => { const f = Bun.file(`${dir}/${name}`); return (await f.exists()) ? f.json() : null; };
  const r = await collectDue({ catalogue: await read('catalogue.json'), state: await read('state.json'), force: process.env.FORCE === 'true' ? group : null, checkPicks: group === PICKS_GROUP, key: process.env.YOUTUBE_API_KEY });
  await Bun.write(`${dir}/catalogue.json`, `{"videos":[\n${r.catalogue.videos.map((v) => JSON.stringify(v)).join(',\n')}\n]}\n`);
  await Bun.write(`${dir}/state.json`, `${JSON.stringify(r.state, null, 1)}\n`);
  console.log(r.reports.length ? r.reports.map(([g, report]) => `${g}: ${summary(report)}`).join('\n') : 'nothing is due');
  if (!r.ok) process.exit(1);
}
