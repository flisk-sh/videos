// The collector: looks at every channel in src/feeds.js, adds what is new and a little of what is older, and takes out
// what is gone. Each group of channels has a small workflow that runs it on a checkout of the `catalogue` branch
// (.github/workflows/grow-*.yml). A run does every group that is due, and with
// FORCE=true the named one in any case.
//   YOUTUBE_API_KEY=... bun scripts/collect.js <folder> <group>     reads and writes <folder>/catalogue.json and <folder>/state.json
// Without the key the YouTube channels are left out of the run. Why it works like this: docs/adr/0005-the-catalogue-grows-by-itself.md
import { FEEDS, GROUPS, laneOf } from '../src/feeds.js';
import { isBlocked, weakTitle } from '../src/quality.js';
import { isAbout } from '../src/subjects.js';
import { clean, getJson, plain } from '../src/sources.js';
import { httpsImage, validHost, validId } from '../src/validate.js';

export const LIMITS = {
  perRun: 10, // added in one run, new and older together, so the site grows steadily
  firstRun: 48, // for a group with no videos yet, or its page would start almost bare
  olderPerFeed: { peertube: 1, youtube: 3, ccc: 5 }, // of those, older videos from one channel (the first run shares its room out evenly instead)
  olderPages: 4, // only the most watched of a channel's older videos: this many pages of `list`
  startNew: 3, // a channel that we start to follow begins with this many of its newest videos
  conferences: { first: 3, later: 1 }, // conferences of media.ccc.de asked for their most watched talks in one run
  fromList: { first: 24, later: 5 }, // of a run's room, what a list of an organiser gets (docs/adr/0022)
  listSize: 250, // talks of such a list that we want at most, from the last 12 months
  listTop: 30, // the first of the list are its most popular ones, what follows is sorted by title
  listHours: 20, // and how often we ask whether it changed, or whether a conference of media.ccc.de is still there
  searches: 3, // YouTube channels asked for their most watched videos in one run: that call has its own limit of 100 a day, for all groups together
  list: 25, // videos in one answer of a channel
  minSeconds: 300,
  checks: { peertube: 10, youtube: 100, ccc: 1000 }, // known videos asked about again in one run: one request each, one per 50, and one for a whole conference
  strikes: 2, // a video leaves after this many checks in a row that say it is gone
  staleDays: 25, // YouTube's rules: what its API said may be kept for 30 days, then it is refreshed or deleted
  blockedIn: 10, // a video that may not be played in more countries than this is left out
  perGroup: 400, // the oldest of a group make room for its new ones, so a busy group cannot push out another
  total: 2000, // the largest file that is quick enough to read (docs/adr/0005). Then the fullest groups make room
};
const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;
const YEAR_MS = 365 * DAY_MS;

const iso = (s) => (Number.isNaN(Date.parse(s)) ? null : new Date(s).toISOString());
// "PT1H2M3S" -> 3723. A running or planned broadcast has "P0D".
export const isoSeconds = (s) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s ?? '');
  return m ? +(m[1] || 0) * 86400 + +(m[2] || 0) * 3600 + +(m[3] || 0) * 60 + +(m[4] || 0) : 0;
};

// What we keep of a video, or null when it is not for us. `count` is for the order "Popular": views, or a place in a list turned
// around. It goes to state.json, and the catalogue gets only the place that follows from it (docs/adr/0020).
function entry(feed, v) {
  const src = feed.type === 'ai-engineer' ? 'youtube' : feed.type;
  const title = clean(v.title, 200);
  if (!title || !validId(src, v.id) || !validHost(v.host) || !v.published || !(v.duration >= LIMITS.minSeconds) || weakTitle(title, feed.skip) || isBlocked({ src, id: v.id })) return null;
  return {
    feed: feed.key,
    src,
    id: v.id,
    host: v.host,
    title,
    channel: clean(v.channel, 100),
    thumbnail: httpsImage(v.thumbnail),
    duration: Math.round(v.duration),
    published: v.published,
    topics: v.topics ?? feed.topics,
    text: clean(v.text, 160),
    ...(v.conference && { conference: v.conference }),
    ...(v.page && { page: v.page }),
    ...(Number.isFinite(v.count) && { count: v.count }),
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

// The picture of a PeerTube video. Since 8.1 a server lists them in `thumbnails`, and the two paths of before can be null. Of
// the wide ones the smallest that fills a card, or the largest when all are smaller.
const CARD_WIDTH = 640;
export const peertubePicture = (host, x) => {
  const all = (Array.isArray(x?.thumbnails) ? x.thumbnails : []).filter((t) => t?.width > 0 && httpsImage(t.fileUrl)).sort((a, b) => a.width - b.width);
  const wide = all.filter((t) => t.width > t.height);
  const some = wide.length ? wide : all;
  const path = x?.previewPath || x?.thumbnailPath;
  return httpsImage((some.find((t) => t.width >= CARD_WIDTH) ?? some.at(-1))?.fileUrl ?? (path && `https://${host}${path}`));
};

const peertubeEntry = (feed, x) => {
  if (x?.isLocal === false || x?.isLive || x?.nsfw) return null;
  return entry(feed, { id: x?.uuid, host: feed.host, title: x?.name, channel: x?.channel?.displayName, thumbnail: peertubePicture(feed.host, x), duration: x?.duration, published: iso(x?.publishedAt), text: x?.truncatedDescription, count: x?.views });
};

// media.ccc.de (docs/adr/0021): a public interface without a key. A feed is a conference that comes back, not the whole site.
const CCC = 'https://api.media.ccc.de/public';
const nameIn = (address) => String(address ?? '').split('/').at(-1);
// The day of release is midnight in Germany, which is the day before in UTC, so only the day is taken.
const cccEntry = (feed, x) => {
  // "eng", or "eng-deu" for a talk that is also there in German.
  if (!/^eng/.test(x?.original_language ?? '')) return null;
  return entry(feed, { id: x.slug, host: 'media.ccc.de', title: x.title, channel: x.conference_title, thumbnail: x.poster_url || x.thumb_url, duration: x.duration, published: iso(String(x.release_date).slice(0, 10)), text: plain(x.description, 400), count: x.view_count, conference: nameIn(x.conference_url) });
};
// Several feeds read the same answer, so a run asks for it once.
const cccEvents = async (ctx, path) => {
  ctx.answers ??= new Map();
  if (!ctx.answers.has(path)) ctx.answers.set(path, getJson(ctx.fetch, `${CCC}/${path}`, { timeout: 30000 }));
  return ctx.answers.get(path);
};

// AI Engineer (docs/adr/0022): the organiser's own list of its talks, which are on YouTube. YouTube is asked nothing.
const AIE = 'https://ai.engineer/api/data';
// The list has no dates. A talk of a conference that is not here gets the day on which we first saw that conference, except in
// the first answer: what is in that one and not here is older than a year.
const AIE_DAYS = {
  'AI Engineer Europe 2026': '2026-04-08', 'AI Engineer Miami 2026': '2026-04-20', 'AI Engineer Singapore 2026': '2026-05-15', "AI Engineer World's Fair 2026": '2026-06-29', 'worldsfair-2026-online-track': '2026-06-29',
  'AI Engineer Paris 2026': '2026-09-23', 'AI Engineer New York 2026': '2026-10-12', 'AI Engineer NYC 2026 Online Talks': '2026-10-12', 'AI Engineer Shanghai 2026': '2026-11-05', 'AI Engineer Code Summit 2026': '2026-11-10',
};
const CHOICE = 2; // one more when takeInOrder() or aieEntry() changes, so the list is read again
// Its topics that have a page here (NARROWER in src/feeds.js).
const AIE_TOPICS = { 'model-context-protocol': 'mcp', 'rag-and-knowledge': 'rag', 'search-and-retrieval': 'rag', 'agent-engineering': 'agents', 'coding-agents': 'agents', 'multi-agent-systems': 'agents', 'agent-orchestration': 'agents' };
const aieEntry = (feed, x, count, days) => {
  const filed = new Set((Array.isArray(x?.topics) ? x.topics : []).map((t) => AIE_TOPICS[t?.slug]));
  return entry(feed, {
    id: x?.videoId,
    host: 'www.youtube.com',
    title: x?.title,
    channel: /^AI Engineer /.test(x?.event) ? x.event : 'AI Engineer',
    thumbnail: `https://i.ytimg.com/vi/${x?.videoId}/hqdefault.jpg`,
    duration: x?.durationMs / 1000,
    published: days[x?.event] && iso(days[x.event]),
    topics: [...['mcp', 'rag', 'agents'].filter((t) => filed.has(t)), feed.topics].join(' '),
    page: nameIn(x?.url),
    count,
  });
};

const MANY_TALKS = 10;
// The popular ones, the newest, and the newest about MCP and about RAG take turns, so each has something from the first day. Of
// those last two, first the talks that say so in their title: the organiser also files talks there that only touch on it.
// A talk that was filmed twice comes once.
function takeInOrder(talks) {
  const titles = new Set();
  const once = talks.filter((v) => !titles.has(v.title) && titles.add(v.title));
  const newest = once.toSorted((a, b) => b.published.localeCompare(a.published));
  const about = (part) => newest.filter((v) => isAbout(v, part)).sort((a, b) => isAbout({ ...b, topics: '' }, part) - isAbout({ ...a, topics: '' }, part));
  const popular = once.filter((v) => v.count != null);
  const queues = [popular, about('mcp'), about('rag'), newest].map((list) => list.values());
  const order = new Set();
  while (order.size < LIMITS.listSize) {
    const before = order.size;
    for (const queue of queues) for (const v of queue) if (!order.has(v)) { order.add(v); break; }
    if (order.size === before) break;
  }
  return [...order].slice(0, LIMITS.listSize);
}

// One adapter for each kind of source.
//   list(feed, page, ctx, open)  one page of a channel, newest first: { items, next }. items has null for a video that is not
//                             for us (its place still counts); `page` is '' for the first one, otherwise the `next` of the one
//                             before; next is null after the last. null when the source did not answer.
//   popular(feed, page, ctx)  the same, most watched first. The order is the source's own; we compute no score.
//   since(now)                optional: what is new when we start to follow. Without it, what came after the newest three
//   talks(feed, held, ctx)    in place of list, popular and check: the whole list of an organiser, in the order to take them in, as { version, at, days, talks, ids }.
//                             `talks` are the ones we want, `ids` all of the last 12 months: what is not among those leaves.
//                             `held` is what it gave last time. null when it did not answer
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
        const { status, data } = await getJson(fetch, `https://${v.host}/api/v1/videos/${v.id}`);
        if (status === 200) out.set(v.id, { ...v, thumbnail: v.thumbnail || peertubePicture(v.host, data), ...(Number.isFinite(data?.views) && { count: data.views }) });
        else if ([401, 403, 404, 410].includes(status)) out.set(v.id, null);
      }));
      return out;
    },
  },
  ccc: {
    since: (now) => new Date(now - 2 * DAY_MS).toISOString(), // its dates of release are whole days
    async list(feed, page, ctx, open = []) {
      const { data } = await cccEvents(ctx, 'events/recent?page=1');
      if (!Array.isArray(data?.events)) return null;
      const mine = data.events.filter((x) => feed.channel.test(nameIn(x?.conference_url)));
      // The answer has the newest 100 of the whole site. When many of them are from one conference, others may have been pushed out,
      // so that one is read whole, and again until all its new talks are in (`open`).
      const talks = Map.groupBy(mine, (x) => nameIn(x.conference_url));
      const names = new Set([...open, ...[...talks].filter(([, list]) => list.length > MANY_TALKS).map(([name]) => name)]);
      const unread = [];
      for (const name of names) {
        const events = (await cccEvents(ctx, `conferences/${name}`)).data?.events;
        if (Array.isArray(events)) talks.set(name, events);
        else unread.push(name);
      }
      return { items: [...talks.values()].flat().map((x) => cccEntry(feed, x)), next: null, whole: [...names], unread };
    },
    // A page is one conference of the last 12 months, the newest first.
    async popular(feed, page, ctx) {
      const { data } = await cccEvents(ctx, 'conferences');
      if (!Array.isArray(data?.conferences)) return null;
      const year = new Date(ctx.now - YEAR_MS).toISOString();
      const names = data.conferences.filter((c) => feed.channel.test(c?.acronym) && iso(c.event_last_released_at) > year)
        .sort((a, b) => iso(b.event_last_released_at).localeCompare(iso(a.event_last_released_at))).map((c) => c.acronym);
      const name = page || names[0];
      if (!name) return { items: [], next: null };
      const events = (await cccEvents(ctx, `conferences/${name}`)).data?.events;
      if (!Array.isArray(events)) return null;
      const items = events.map((x) => cccEntry(feed, x)).filter((v) => v && v.published > year).sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, LIMITS.list);
      return { items, next: names[names.indexOf(name) + 1] ?? null };
    },
    // One answer has a whole conference, so a run checks one, and each once a day. They take turns, or one that does not answer would hold up the others.
    async check(videos, ctx, feedOf) {
      const out = new Map();
      const due = [...new Set(videos.filter((v) => ctx.now - Date.parse(v.checked) > LIMITS.listHours * HOUR_MS).map((v) => v.conference))];
      if (!due.length) return out;
      const conference = due[Math.floor(ctx.now / HOUR_MS) % due.length];
      const { status, data } = await cccEvents(ctx, `conferences/${encodeURIComponent(conference)}`);
      if (!Array.isArray(data?.events) && status !== 404) return out;
      const now = new Map((data?.events ?? []).map((x) => [x?.slug, x]));
      for (const v of videos) if (v.conference === conference) out.set(v.id, cccEntry(feedOf(v), now.get(v.id)));
      return out;
    },
  },
  'ai-engineer': {
    async talks(feed, held, { fetch, now }) {
      if (held?.version.endsWith(`/${CHOICE}`) && now - Date.parse(held.at) < LIMITS.listHours * HOUR_MS) return held;
      const at = new Date(now).toISOString();
      const { corpusVersion } = (await getJson(fetch, `${AIE}/status`)).data ?? {};
      if (typeof corpusVersion !== 'string') return null;
      const version = `${corpusVersion}/${CHOICE}`;
      if (version === held?.version) return { ...held, at };
      const { data } = await getJson(fetch, `${AIE}/talks?format=json`, { timeout: 90000 }); // 13 MB
      const all = data && typeof data === 'object' ? Object.values(data) : [];
      const days = { ...held?.days, ...AIE_DAYS };
      for (const x of all) if (typeof x?.event === 'string' && !Object.hasOwn(days, x.event)) days[x.event] = held ? at : null;
      const year = new Date(now - YEAR_MS).toISOString();
      // Nothing in their documents promises that the list begins with the popular ones. When its start is sorted by title too, no talk has a place.
      const start = all.slice(0, LIMITS.listTop).map((x) => String(x?.title).toLowerCase());
      const hasOrder = start.some((t, i) => i > 1 && t < start[i - 1] && start[i - 1] < start[i - 2]);
      const talks = takeInOrder(all.map((x, i) => aieEntry(feed, x, hasOrder && i < LIMITS.listTop ? -i : undefined, days)).filter((v) => v && v.published > year));
      const ids = all.filter((x) => iso(days[x?.event]) > year).map((x) => x.videoId);
      return talks.length ? { version, at, days, talks, ids } : null; // an empty list is a broken answer, not a reason to drop everything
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

const rotate = (list, by) => list.map((_, i) => list[(i + by) % list.length]);

// catalogue: { videos }; state: { since: { <feed>: date }, top: { <feed>: { page, at, n } | 'done' }, strikes: { <id>: n },
// blocked: [{ src, id, feed, title }], counts: { <id>: n }, lists: { <feed>: what `talks` gave },
// open: { <feed>: [conferences with new talks that are not in yet] } }. `since`: what came out after it is new. `top`: our place in the channel's most watched videos.
// Returns new ones and a report. `group` limits the run to the channels of one group, and `first` says that the group never had one. A channel that does not answer keeps its videos and its place; the others go on.
export async function collect({ catalogue, state, feeds: all = FEEDS, group = null, first = false, check = true, now = Date.now(), fetch = globalThis.fetch, key = '' }) {
  const ctx = { fetch, key, now };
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
  const open = followed(state?.open);
  const strikes = { ...state?.strikes };
  const counts = new Map(Object.entries(state?.counts ?? {}));
  const failed = new Set();
  const added = [];
  const size = (g) => [...videos, ...added].filter((v) => feedOf(v).group === g).length;
  first ||= !videos.some((v) => mine.includes(feedOf(v)));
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

  // The lists of organisers have a part of the room to themselves, or a big conference elsewhere would keep them out for days.
  const lists = followed(state?.lists);
  for (const f of feeds.filter((f) => ADAPTERS[f.type].talks)) {
    const answer = await ADAPTERS[f.type].talks(f, lists[f.key], ctx);
    if (!answer) failed.add(f.key);
    else lists[f.key] = answer;
    if (!lists[f.key]) continue;
    const wanted = lists[f.key].talks.filter((v) => Date.parse(v.published) > now - YEAR_MS && !weakTitle(v.title, f.skip) && !isBlocked(v));
    const byId = new Map(wanted.map((v) => [v.id, v]));
    const listed = new Set(lists[f.key].ids);
    videos = videos.filter((v) => v.feed !== f.key || (listed.has(v.id) && Date.parse(v.published) > now - YEAR_MS)).map((v) => (byId.has(v.id) ? { ...byId.get(v.id), checked } : v));
    const own = videos.filter((v) => v.feed === f.key);
    for (const v of own) if (byId.get(v.id)?.count == null) counts.delete(v.id); // no longer among the popular ones
    // What we no longer want makes room for what is new, one for one, so a big conference does not empty the pages.
    const old = own.filter((v) => !byId.has(v.id)).sort(newestFirst);
    const free = Math.max(0, Math.min(LIMITS.listSize - own.length, LIMITS.perGroup - size(f.group)));
    const next = wanted.filter((v) => !known.has(v.id)).slice(0, Math.min(first ? LIMITS.fromList.first : LIMITS.fromList.later, free + old.length));
    const out = new Set(old.slice(old.length - Math.max(0, next.length - free)));
    videos = videos.filter((v) => !out.has(v));
    next.forEach(take);
  }
  const channels = feeds.filter((f) => ADAPTERS[f.type].list);

  // What is new: out since we started to follow the channel. All channels first, so older videos only get the room that is left.
  const pages = new Map(await Promise.all(channels.map(async (f) => [f.key, await ADAPTERS[f.type].list(f, '', ctx, open[f.key])])));
  const fresh = [];
  for (const f of channels) {
    const page = pages.get(f.key);
    if (!page) { failed.add(f.key); continue; }
    const good = page.items.filter(Boolean).sort(newestFirst);
    for (const v of good) if (known.has(v.id)) counts.set(v.id, v.count);
    since[f.key] ??= ADAPTERS[f.type].since?.(now) ?? videos.filter((v) => v.feed === f.key).sort(newestFirst)[0]?.published ?? good[LIMITS.startNew]?.published ?? '';
    fresh.push(...good.filter((v) => !known.has(v.id) && v.published > since[f.key]));
  }
  // Oldest of the new first: if there is no room for all, the next run still sees the rest as new.
  for (const v of fresh.sort(newestFirst).reverse()) if (room > 0 && !settled(v)) take(v);
  for (const f of channels) {
    const page = pages.get(f.key);
    if (!page?.whole) continue;
    const left = page.whole.filter((name) => page.unread.includes(name) || page.items.some((v) => v?.conference === name && v.published > since[f.key] && !known.has(v.id)));
    if (left.length) open[f.key] = left;
    else delete open[f.key];
  }

  // What is older: the most watched first, from where the last run stopped, one page per channel at most. Other channels go
  // first each hour, and a YouTube channel has its turn once in a few hours.
  const hour = Math.floor(now / HOUR_MS);
  // The conferences keep their order in src/feeds.js: one is finished before the next begins.
  const of = (type) => channels.filter((f) => f.type === type);
  const turns = [...rotate(of('youtube'), hour * LIMITS.searches), ...rotate(of('peertube'), hour), ...of('ccc')];
  let searches = 0;
  let conferences = 0;
  for (const f of turns) {
    if (room <= 0) break;
    if (failed.has(f.key) || top[f.key] === 'done' || size(f.group) >= LIMITS.perGroup) continue;
    if (f.type === 'youtube' && ++searches > LIMITS.searches) continue;
    if (f.type === 'ccc' && ++conferences > (first ? LIMITS.conferences.first : LIMITS.conferences.later)) break;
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
    if (!check || !adapter.check || (adapter.needsKey && !key)) continue;
    const ours = videos.filter((v) => feedOf(v).type === type).sort((a, b) => a.checked.localeCompare(b.checked));
    const ask = [...new Set([...ours.filter((v) => strikes[v.id]), ...ours])].slice(0, LIMITS.checks[type]);
    for (const [id, v] of await adapter.check(ask, ctx, feedOf)) {
      if (v) { delete strikes[id]; seen.set(id, { ...v, checked }); continue; }
      strikes[id] = (strikes[id] ?? 0) + 1;
      if (strikes[id] >= LIMITS.strikes) gone.add(id);
    }
  }
  const stale = new Date(now - LIMITS.staleDays * DAY_MS).toISOString();
  const kept = videos.map((v) => seen.get(v.id) ?? v).filter((v) => !gone.has(v.id) && !(feedOf(v).type === 'youtube' && v.checked < stale));
  const removed = before.length - kept.length;
  const count = new Map();
  const inGroups = [...Map.groupBy([...kept, ...added], (v) => feedOf(v).group).values()].map((list) => list.length);
  let most = LIMITS.perGroup;
  while (inGroups.reduce((sum, n) => sum + Math.min(n, most), 0) > LIMITS.total) most--;
  videos = [...kept, ...added].sort(newestFirst).filter((v) => {
    const g = feedOf(v).group;
    count.set(g, (count.get(g) ?? 0) + 1);
    return count.get(g) <= most;
  });
  // The place of each video among those it can be compared with. The numbers themselves stay in state.json.
  for (const { id, count: n } of videos) if (n != null) counts.set(id, n);
  const byLane = Map.groupBy(videos.filter((v) => counts.get(v.id) != null), laneOf);
  const places = new Map([...byLane.values()].flatMap((lane) => lane.map((v) => v.id).sort((a, b) => counts.get(b) - counts.get(a)).map((id, i) => [id, i + 1])));
  videos = videos.map(({ count: _, place: __, ...v }) => (places.has(v.id) ? { ...v, place: places.get(v.id) } : v));
  const here = new Set(videos.map((v) => v.id));
  for (const id of Object.keys(strikes)) if (!here.has(id)) delete strikes[id];

  return { catalogue: { videos }, state: { since, top, open, strikes, blocked, counts: Object.fromEntries([...counts].filter(([id, n]) => n != null && here.has(id))), lists }, report: { added, removed, failed: [...failed], asked: feeds.length, left: mine.length - feeds.length, total: videos.length } };
}

export const summary = ({ added, removed, failed, left, total }) =>
  [`${added.length} added, ${removed} removed, ${total} in all`, ...failed.map((k) => `no answer: ${k}`), ...(left ? [`${left} YouTube channels left out: there is no YOUTUBE_API_KEY`] : [])].join('\n');

// How often each group wants a run, in hours. The cron lines in grow-*.yml ask GitHub for the same, but GitHub starts only some
// of them, and late. So whichever run does start also does the groups that are behind (docs/adr/0008).
export const EVERY = { documentaries: 2, science: 12, technology: 6, films: 12, music: 12, making: 12 };
// Three quarters of the time is enough, or a run that comes a little early would leave its group for the next one.
export const dueGroups = (ran = {}, now = Date.now()) =>
  Object.keys(EVERY).filter((g) => !(now - Date.parse(ran[g]) < EVERY[g] * 0.75 * HOUR_MS));

// One run of a workflow: every group that is behind, and `force` whatever the clock says. Returns the new files, a report per
// group, and `ok`, false when no channel of any group answered.
export async function collectDue({ catalogue, state, force = null, now = Date.now(), ...rest }) {
  const due = dueGroups(state?.ran, now);
  const groups = force && !due.includes(force) ? [force, ...due] : due;
  const ran = { ...state?.ran };
  const reports = [];
  let files = { catalogue: catalogue ?? { videos: [] }, state: state ?? {} };
  for (const [i, group] of groups.entries()) {
    // The checks for videos that are gone happen once a run: two in the same minute would count as two strikes.
    const r = await collect({ ...files, group, now, first: !ran[group], check: i === 0, ...rest });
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
  const r = await collectDue({ catalogue: await read('catalogue.json'), state: await read('state.json'), force: process.env.FORCE === 'true' ? group : null, key: process.env.YOUTUBE_API_KEY });
  await Bun.write(`${dir}/catalogue.json`, `{"videos":[\n${r.catalogue.videos.map((v) => JSON.stringify(v)).join(',\n')}\n]}\n`);
  await Bun.write(`${dir}/state.json`, `${JSON.stringify(r.state, null, 1)}\n`);
  console.log(r.reports.length ? r.reports.map(([g, report]) => `${g}: ${summary(report)}`).join('\n') : 'nothing is due');
  if (!r.ok) process.exit(1);
}
