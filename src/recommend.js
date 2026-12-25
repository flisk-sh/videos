// What to watch next (docs/adr/0007). Everything here is chosen from our own picks and the catalogue, which are already in
// memory, so it makes no request. It looks at topics that we wrote ourselves (src/picks.js, src/feeds.js), never at views or likes.
import { HOME_CARDS, spread } from './sources.js';
import { channelOf } from './feeds.js';
import { forHome } from './quality.js';
import { PICKS } from './picks.js';

export const NEXT_CARDS = 8;
const DAY_MS = 86400000;
// Nearly everything here is one of these, so sharing them says nothing.
const GENERIC = new Set(['documentary', 'film']);

const same = (a, b) => a.src === b.src && a.id === b.id;
const topicsOf = (list) => new Set(list.split(' ').filter((t) => t && !GENERIC.has(t)));
const wordsOf = (title) => new Set(String(title ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));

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

// The videos to show under `target` ({ src, id }). The more topics two videos share, and the rarer those are, the closer
// they are. A video that is not ours has no topics, so the words of its `title` are used. Ties are broken by a fixed
// shuffle that differs per video, so older videos get their turn too. When too few are related, the mix of the day fills up.
export function watchNext(target, catalogue, { title = '', now = Date.now(), n = NEXT_CARDS } = {}) {
  const pool = [...PICKS, ...catalogue];
  const current = pool.find((v) => same(v, target));
  const wanted = current ? topicsOf(current.topics) : wordsOf(title);
  // All videos of a channel have the same topics, so work with the few different lists of topics and not with each video.
  const lists = new Map();
  for (const v of pool) lists.set(v.topics, (lists.get(v.topics) ?? 0) + 1);
  const having = new Map();
  for (const [list, videos] of lists) for (const t of topicsOf(list)) having.set(t, (having.get(t) ?? 0) + videos);
  const closeness = new Map([...lists.keys()].map((list) => [list, [...topicsOf(list)].reduce((sum, t) => (wanted.has(t) ? sum + Math.log(1 + pool.length / having.get(t)) : sum), 0)]));
  const others = pool.filter((v) => !same(v, target));
  const related = shuffled(others.filter((v) => closeness.get(v.topics) > 0), target.id).sort((a, b) => closeness.get(b.topics) - closeness.get(a.topics));
  const rest = shuffled(others.filter((v) => !closeness.get(v.topics)), Math.floor(now / DAY_MS));
  return spread([...related, ...rest], n);
}
