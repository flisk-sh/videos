// The catalogue that grows by itself: scripts/collect.js writes catalogue.json to the `catalogue` branch many times a day, and
// the site reads it from there (docs/adr/0005). No deploy when a video is added, and no page depends on it: when the
// file cannot be read, the row, the matches and the page of new videos are simply empty.
import { cached, clean, getJson, interleave } from './sources.js';
import { httpsImage, validHost, validId } from './validate.js';
import { originalUrl } from './watch.js';
import { groupOf, laneOf, talkPage } from './feeds.js';
import { aboutOf, goodEnough } from './quality.js';
import { isAbout } from './subjects.js';

export const LATEST_PAGE_SIZE = 60; // times MAX_PAGE is more than the collector keeps (LIMITS.total)

// The file is made from what other servers answered, so each entry is checked again before it can reach a page.
export function parseCatalogue(j) {
  if (!Array.isArray(j?.videos)) return null;
  const out = [];
  for (const v of j.videos) {
    const title = clean(v?.title, 200);
    if (!title || !['peertube', 'youtube', 'ccc'].includes(v.src) || !validHost(v.host) || !validId(v.src, v.id) || !Number.isFinite(v.duration) || Number.isNaN(Date.parse(v.published)) || !goodEnough({ ...v, title })) continue;
    out.push({
      id: v.id,
      src: v.src,
      host: v.host,
      title,
      channel: clean(v.channel, 100),
      thumbnail: httpsImage(v.thumbnail) || null,
      duration: v.duration,
      views: null,
      published: v.published,
      url: originalUrl(v),
      snippet: clean(v.text, 200),
      about: aboutOf(clean(v.text, 200)),
      topics: clean(v.topics, 200),
      feed: v.feed,
      group: groupOf(v.feed),
      place: Number.isInteger(v.place) && v.place > 0 ? v.place : null,
      talk: talkPage(v.feed, v.page),
    });
  }
  return out;
}

// Newest first. An empty list when there is no address for the file (tests, a local run) or it did not answer.
export async function loadCatalogue({ catalogueUrl, fetch = globalThis.fetch, cache = globalThis.caches?.default } = {}) {
  if (!catalogueUrl) return [];
  try {
    return (await cached(cache, 'catalogue', {}, async () => parseCatalogue((await getJson(fetch, catalogueUrl)).data))) ?? [];
  } catch {
    return [];
  }
}

const YEAR_MS = 365 * 86400000;
const IN_A_ROW = 2;
// A conference puts a hundred talks online with one date. So no source has more than two in a row while another one still has
// something from the last year; that one's next video moves up.
function takeTurns(videos, since) {
  const recent = videos.filter((v) => v.published >= since);
  const out = [];
  while (recent.length) {
    const last = out.slice(-IN_A_ROW).map(laneOf);
    const full = last.length === IN_A_ROW && last.every((l) => l === last[0]);
    const i = full ? recent.findIndex((v) => laneOf(v) !== last[0]) : 0;
    out.push(...recent.splice(Math.max(i, 0), 1));
  }
  return [...out, ...videos.filter((v) => v.published < since)];
}
// What was published in the last year and has a place in the order of its own site. The first of each site, then the second of each.
const mostPopular = (videos, since) =>
  interleave([...Map.groupBy(videos.filter((v) => v.place && v.published >= since), laneOf).values()].map((lane) => lane.sort((a, b) => a.place - b.place)));

// `all` is newest first. `about` narrows a group (NARROWER in src/feeds.js), `popular` shows it in the other order (docs/adr/0020).
export const ofGroup = (all, group, about = null) => all.filter((v) => (v.groups ?? [v.group]).includes(group) && (!about || isAbout(v, about)));
export function latestPage(all, { group = null, about = null, popular = false, page }, now = Date.now()) {
  const since = new Date(now - YEAR_MS).toISOString();
  const found = group ? ofGroup(all, group, about) : all;
  const videos = popular ? mostPopular(found, since) : group === 'technology' ? takeTurns(found, since) : found;
  const from = (page - 1) * LATEST_PAGE_SIZE;
  return { results: videos.slice(from, from + LATEST_PAGE_SIZE), hasMore: videos.length > from + LATEST_PAGE_SIZE, group, about, popular, page };
}
