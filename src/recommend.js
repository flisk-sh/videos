// What to watch next (docs/adr/0007). Everything here is chosen from our own picks and the catalogue, which are already in
// memory, so it makes no request. It looks at topics that we wrote ourselves (src/picks.js, src/feeds.js), never at views or likes.
import { closeness, topicsOf } from '../public/watched.js';
import { HOME_CARDS, spread } from './sources.js';
import { channelOf } from './feeds.js';
import { forHome } from './quality.js';
import { PICKS } from './picks.js';

export const NEXT_CARDS = 8;
const DAY_MS = 86400000;
// A PeerTube id means something only on its own host: another server could claim one of our ids.
export const same = (a, b) => a.src === b.src && a.id === b.id && (a.src !== 'peertube' || a.host === b.host);
const wordsOf = (title) => String(title ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(' ');

// FNV-1a: the same text always gives the same number, so an order made with it looks random but stays put.
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}
const shuffled = (videos, seed) => videos.map((v) => [hash(`${seed}|${v.id}`), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

const NEW_DAYS = 365;
const PER_CHANNEL = 2;
const describedFirst = (a, b) => !a.about - !b.about;

// The two rows of the home page that come from the catalogue (newest first). Neither is filled up with a third video of a
// channel or with one that is not for the home page: a short row is better than a weak one.
//   fresh        the newest, and nothing older than a year
//   recommended  a mix of the rest, another one each day (UTC) and the same for everybody. Every channel shows one video
//                before any shows a second, and first the ones that can say what they are about
export function homeRows(catalogue, now, n = HOME_CARDS) {
  const videos = catalogue.filter(forHome);
  const taken = new Map();
  const fresh = [];
  for (const v of videos) {
    const channel = channelOf(v);
    const count = taken.get(channel) ?? 0;
    if (fresh.length === n || count === PER_CHANNEL || Date.parse(v.published) < now - NEW_DAYS * DAY_MS) continue;
    taken.set(channel, count + 1);
    fresh.push(v);
  }
  const mix = shuffled(videos.filter((v) => !fresh.includes(v)), Math.floor(now / DAY_MS)).sort(describedFirst);
  const channels = [...Map.groupBy(mix, channelOf).values()];
  const rounds = Array.from({ length: PER_CHANNEL }, (_, i) => channels.flatMap((list) => list[i] ?? []).sort(describedFirst));
  return { fresh, recommended: rounds.flat().slice(0, n) };
}

// The title and topics of any video: ours are written down, and for another one the words of its title have to do. The title
// is empty when nobody could tell it.
export const titleAndTopics = (target, catalogue, title = '') => [...PICKS, ...catalogue].find((v) => same(v, target)) ?? { title, topics: wordsOf(title) };

const ENOUGH = 4;
// The search behind "More like this". A search wants every one of its words, so the title of one of our videos finds only
// that video: the first of its topics that enough others have is asked for, or else the one that most have. What is not ours
// has only its title, and that finds something only where anybody can upload. null: nothing to ask for.
export function similarSearch(target, catalogue, title = '') {
  const pool = [...PICKS, ...catalogue];
  const own = pool.find((v) => same(v, target));
  if (!own) return title ? { q: title, src: 'open' } : null;
  const shared = [...topicsOf(own.topics)].map((t) => ({ t, n: pool.filter((v) => !same(v, target) && v.topics.split(' ').includes(t)).length }));
  const best = shared.find((x) => x.n >= ENOUGH) ?? shared.sort((a, b) => b.n - a.n)[0];
  return best ? { q: best.t } : null;
}

const YOURS_MAX = 300;
// What "Because you watched" can choose from (public/watched.js): our picks and the newest of the catalogue that is for the
// home page. The same for everybody, because only the visitor's browser knows what was watched. Another order each day, and
// first the ones that can say what they are about: that decides between two videos that are equally close.
export const yours = (catalogue, now) => shuffled([...PICKS, ...catalogue.filter(forHome).slice(0, YOURS_MAX)], Math.floor(now / DAY_MS)).sort(describedFirst);

// The videos to show under `target` ({ src, id }). The more topics two videos share, and the rarer those are, the closer
// they are. A video that is not ours has no topics, so the words of its `title` are used. Ties are broken by a fixed
// shuffle that differs per video, so older videos get their turn too. When too few are related, the mix of the day fills up.
export function watchNext(target, catalogue, { title = '', now = Date.now(), n = NEXT_CARDS } = {}) {
  const pool = [...PICKS, ...catalogue];
  const near = closeness(topicsOf(titleAndTopics(target, catalogue, title).topics), pool.map((v) => v.topics));
  const others = pool.filter((v) => !same(v, target));
  const related = shuffled(others.filter((v) => near.get(v.topics) > 0), target.id).sort((a, b) => near.get(b.topics) - near.get(a.topics));
  const rest = shuffled(others.filter((v) => !near.get(v.topics) && forHome(v)), Math.floor(now / DAY_MS));
  return spread([...related, ...rest], n);
}
