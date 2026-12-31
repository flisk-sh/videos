// What the watch page shows about one video: title, description, channel. One request to the video's own source, kept
// 10 minutes in the Cache API.
//   peertube: GET https://<host>/api/v1/videos/<id>   (the host was validated as a plain public hostname, the path is fixed,
//             redirects are not followed, so the request cannot be steered anywhere else). When it does not answer, what the
//             catalogue says, if the video is there
//   picks:    a film from src/picks.js needs no request, and a Vimeo id that is not there is not found: this site does not
//             play any Vimeo video that somebody puts in the address
//   peertube and archive play only from the places in src/trusted.js (docs/adr/0026); another one is 'elsewhere'
//   youtube and ccc: what the catalogue says (src/catalogue.js), and an id that is not there is not found either
//   archive:  the Archive's advanced search for that one identifier (the metadata endpoint can be megabytes for big items)
import { getJson, cached, clean, plain, lines, parseArchive, seconds, archiveUrl } from './sources.js';
import { isTrustedHost, archiveOnly } from './trusted.js';
import { validId } from './validate.js';
import { findPick } from './picks.js';

// dnt=1 asks Vimeo's player not to track the viewer.
// p2p=0 plays a PeerTube video from its server only. Otherwise viewers may send it to each other, see each other's IP address,
// and the player opens with a warning about that (docs/adr/0011).
const PLACES = {
  peertube: { embed: ({ host, id }) => `https://${host}/videos/embed/${id}?p2p=0`, page: ({ host, id }) => `https://${host}/videos/watch/${id}`, origin: ({ host }) => `https://${host}` },
  archive: { embed: ({ id }) => `https://archive.org/embed/${id}`, page: ({ id }) => `https://archive.org/details/${id}`, origin: () => 'https://archive.org' },
  vimeo: { embed: ({ id }) => `https://player.vimeo.com/video/${id}?dnt=1`, page: ({ id }) => `https://vimeo.com/${id}`, origin: () => 'https://player.vimeo.com' },
  // youtube-nocookie.com is YouTube's own address for a player that sets no cookies before somebody presses play.
  youtube: { embed: ({ id }) => `https://www.youtube-nocookie.com/embed/${id}`, page: ({ id }) => `https://www.youtube.com/watch?v=${id}`, origin: () => 'https://www.youtube-nocookie.com' },
  // Its player loads the film from one of several mirrors, so those see the viewer too (PRIVACY.md).
  ccc: { embed: ({ id }) => `https://media.ccc.de/v/${id}/oembed`, page: ({ id }) => `https://media.ccc.de/v/${id}`, origin: () => 'https://media.ccc.de' },
};
export const embedUrl = (t) => PLACES[t.src].embed(t);
export const originalUrl = (t) => PLACES[t.src].page(t);
export const embedOrigin = (t) => PLACES[t.src].origin(t);

const count = (v) => (v != null && v !== '' && Number.isFinite(+v) && +v >= 0 ? Math.round(+v) : null);
const isoDate = (s) => {
  const t = Date.parse(String(s ?? ''));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const DESCRIPTION_MAX = 1500;

export function parsePeerTube(j) {
  if (!j || typeof j !== 'object' || typeof j.name !== 'string') return null;
  return {
    title: clean(j.name, 200),
    description: lines(j.description, DESCRIPTION_MAX),
    channel: clean(j.channel?.displayName || j.account?.displayName || '', 100),
    duration: count(j.duration),
    views: count(j.views),
    published: isoDate(j.publishedAt),
  };
}

export function parseArchiveDetails(j) {
  const docs = parseArchive({ response: { docs: j?.response?.docs } });
  const raw = j?.response?.docs?.[0];
  if (!docs) return null;
  if (!docs.length) return { notFound: true };
  const d = docs[0];
  return { title: d.title, description: plain(raw.description, DESCRIPTION_MAX), channel: d.channel, duration: seconds(raw.runtime), views: d.views, published: d.published };
}

// { status: 'ok', video } | { status: 'notfound' } | { status: 'elsewhere' } (not from a place we show) | { status: 'unavailable' } (the source did not answer, so nobody could check the video)
export async function videoDetails({ src, host, id }, { fetch = globalThis.fetch, cache = globalThis.caches?.default, catalogue = async () => [] } = {}) {
  const pick = findPick(src, id);
  if (pick) return { status: 'ok', video: { title: pick.title, description: pick.snippet, channel: pick.channel, duration: pick.duration, views: null, published: pick.published, badge: pick.badge } };
  const collected = async () => {
    const v = (await catalogue()).find((x) => x.src === src && x.id === id && (src !== 'peertube' || x.host === host));
    return v ? { status: 'ok', video: { title: v.title, description: v.snippet, channel: v.channel, duration: v.duration, views: null, published: v.published, talk: v.talk, found: v.found } } : null;
  };
  // Vimeo only when the daily scanner found it (docs/adr/0027); any other number stays unknown.
  if (src === 'youtube' || src === 'ccc' || src === 'vimeo') return (await collected()) ?? { status: 'notfound' };
  if (src === 'peertube') {
    if (!isTrustedHost(host)) return { status: 'elsewhere' };
    const hit = await cached(cache, 'trusted-watch', { src, host, id }, async () => {
      const { status, data } = await getJson(fetch, `https://${host}/api/v1/videos/${id}`, { redirect: 'manual' });
      if ([401, 403, 404, 410].includes(status)) return { notFound: true };
      // Its server marks it as not for everybody, or only knows it from another server.
      if (data?.nsfw === true || data?.isLocal === false) return { elsewhere: true };
      const video = parsePeerTube(data);
      return video ? { video } : null;
    });
    if (!hit) { // a video we follow has its title also when its server is down, and the page still says that it did not answer
      const known = await collected();
      return known ? { ...known, silent: true } : { status: 'unavailable' };
    }
    return hit.elsewhere ? { status: 'elsewhere' } : hit.notFound ? { status: 'notfound' } : { status: 'ok', video: hit.video };
  }
  if (src === 'archive' && validId('archive', id)) {
    const only = (await catalogue()).some((x) => x.src === src && x.id === id) ? null : archiveOnly();
    if (only === '') return { status: 'elsewhere' };
    const hit = await cached(cache, 'watch', { src, id, only: only ? 1 : 0 }, async () => {
      const { data } = await getJson(fetch, archiveUrl({ query: `identifier:"${id}" AND mediatype:movies${only ?? ''}`, page: 1, per: 1 }));
      const v = parseArchiveDetails(data);
      return v?.notFound ? { notFound: true } : v ? { video: v } : null;
    });
    // Asked for in our collections only, so "not found" can also mean that it is somewhere else in the Archive.
    return !hit ? { status: 'unavailable' } : hit.notFound ? { status: only ? 'elsewhere' : 'notfound' } : { status: 'ok', video: hit.video };
  }
  return { status: 'notfound' };
}
