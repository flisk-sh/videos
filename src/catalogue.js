// The catalogue that grows by itself: scripts/collect.js writes catalogue.json to the `catalogue` branch many times a day, and
// the site reads it from there (docs/adr/0005). No deploy when a video is added, and no page depends on it: when the
// file cannot be read, the row, the matches and the page of new videos are simply empty.
import { cached, clean, getJson } from './sources.js';
import { cleanQuery, httpsImage, validHost, validId } from './validate.js';
import { originalUrl } from './watch.js';
import { groupOf } from './feeds.js';
import { matcher } from './picks.js';
import { aboutOf, goodEnough } from './quality.js';

export const LATEST_PAGE_SIZE = 60; // times MAX_PAGE is more than the collector keeps (LIMITS.total)

// The file is made from what other servers answered, so each entry is checked again before it can reach a page.
export function parseCatalogue(j) {
  if (!Array.isArray(j?.videos)) return null;
  const out = [];
  for (const v of j.videos) {
    const title = clean(v?.title, 200);
    if (!title || !['peertube', 'youtube'].includes(v.src) || !validHost(v.host) || !validId(v.src, v.id) || !Number.isFinite(v.duration) || Number.isNaN(Date.parse(v.published)) || !goodEnough({ ...v, title })) continue;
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

export function searchCatalogue(q, videos) {
  const matches = matcher(cleanQuery(q));
  return videos.filter((v) => matches(`${v.title} ${v.channel} ${v.topics}`));
}

export function latestPage(all, { group = null, page }) {
  const videos = group ? all.filter((v) => (v.groups ?? [v.group]).includes(group)) : all;
  const from = (page - 1) * LATEST_PAGE_SIZE;
  return { results: videos.slice(from, from + LATEST_PAGE_SIZE), hasMore: videos.length > from + LATEST_PAGE_SIZE, group, page };
}
