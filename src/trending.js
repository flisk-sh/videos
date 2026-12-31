// What Ranker's daily scanner found trending (docs/adr/0027): videos voted up on Hacker News and new conference talks. They are
// not of our channels and nobody here has watched them, so they stand in their own row. A card is like any other: it previews,
// can be saved and opens our watch page. The answer comes from another server, so every entry is checked again before it can reach a page.
import { cached, clean, getJson } from './sources.js';
import { isBlocked } from './quality.js';

// The only places a card may lead, each with the one host its picture may come from.
const PLACES = [
  { at: /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/, src: 'youtube', host: 'www.youtube.com', picture: 'https://i.ytimg.com/' },
  { at: /^https:\/\/vimeo\.com\/(\d+)$/, src: 'vimeo', host: 'vimeo.com', picture: 'https://i.vimeocdn.com/' },
  { at: /^https:\/\/media\.ccc\.de\/v\/([\w-]+)$/, src: 'ccc', host: 'media.ccc.de', picture: 'https://static.media.ccc.de/' },
];

function entry(x) {
  const title = clean(x?.title, 200).replace(/\[(video|audio)\]$/i, '').trim();
  const url = String(x?.url ?? '');
  const place = PLACES.find((p) => p.at.test(url));
  if (!title || !place || isBlocked({ src: place.src, host: place.host, id: place.at.exec(url)[1], title })) return null;
  const image = String(x.image ?? '');
  const count = (n) => (Number.isInteger(n) && n >= 0 ? n : null);
  const id = place.at.exec(url)[1];
  return {
    src: place.src,
    host: place.host,
    id,
    url,
    title,
    thumbnail: image.startsWith(place.picture) ? image : '',
    channel: clean(x.by, 100),
    snippet: clean(x.about, 240),
    duration: null,
    points: count(x.points),
    views: count(x.views),
    published: /^\d{4}-\d{2}-\d{2}$/.test(x.published ?? '') ? x.published : '',
    found: true,
  };
}

export function parseTrending(j) {
  const list = (v) => (Array.isArray(v) ? v : []).slice(0, 100).map(entry).filter(Boolean);
  return { talked: list(j?.items), talks: list(j?.more) };
}

const NOTHING = { talked: [], talks: [] };

/** Empty when there is no address for the list (tests, a local run) or it did not answer. Kept 10 minutes like the catalogue. */
export async function loadTrending({ trendingUrl, fetch = globalThis.fetch, cache = globalThis.caches?.default } = {}) {
  if (!trendingUrl) return NOTHING;
  try {
    // No answer is null, which is not kept, so the next visit asks again.
    return (await cached(cache, 'trending', {}, async () => { const { data } = await getJson(fetch, trendingUrl); return data ? parseTrending(data) : null; })) ?? NOTHING;
  } catch {
    return NOTHING;
  }
}
