// One card from the ad exchange (flisk-sh/ads) on the home page: a partner's, or ours when there is no partner. The answer is
// the same for every visitor and stays 10 minutes in the Cache API, also when it was no good, so a home page never waits twice.
import { cached, clean, UA } from './sources.js';
import { httpsImage } from './validate.js';
import { SUBJECTS, subjectsOf } from './subjects.js';

const WAIT = 1000;

// Films about these are held back, as in Trends (flisk-sh/trends scripts/subjects.ts): they match no keyword.
const HOLD_BACK = /\b(health|politic\w*|relig\w*|justice|war|horror|iran|sex\w*|suicide|murder\w*)\b/i;

// The shared subjects of Trends and Ads: a whole subject, or one part of it.
const SHARED = { space: 'about:space', computers: 'about:computers', cities: 'about:city', history: 'about:history', nature: 'about:nature', 'nature/animals': 'about:animals', 'nature/sea': 'about:sea', 'life/food': 'about:food' };

/** The topics of the film on screen: `watch:<top>-<part>` for each subject and the shared one where there is one. Only the film is read, nothing of the visitor, and nothing is sent anywhere. [] for a held-back film. */
export function topicsOf(film) {
  if (!film || HOLD_BACK.test(`${film.title} ${film.topics}`)) return [];
  const ids = subjectsOf({ title: film.title, text: film.snippet, topics: film.topics, own: true });
  const out = new Set();
  for (const id of ids) {
    const [top, part] = id.split('/');
    if (part && SUBJECTS[top]?.parts[part]) out.add(`watch:${top}-${part}`);
    for (const k of [id, top]) if (SHARED[k]) out.add(SHARED[k]);
  }
  return [...out];
}

// The answer comes from another server, so each card is checked again before it can reach a page. The picture must come from
// the exchange itself, which keeps a copy: a partner's own server never sees our visitors.
// What the partner chose, as Ads says it: at most 3 short strings, else none.
const topicList = (t) => (Array.isArray(t) && t.length <= 3 && t.every((x) => typeof x === 'string' && x.length <= 40) ? t : []);

function parseCard(c, origin) {
  const image = httpsImage(c?.image);
  const card = { title: clean(c?.title, 60), text: clean(c?.text, 140), by: clean(c?.by, 100), label: clean(c?.label, 20), link: httpsImage(c?.link), image, report: httpsImage(c?.report), topics: topicList(c?.topics) };
  return card.title && card.text && card.by && card.label && card.link && image && new URL(image).origin === origin ? card : null;
}

async function ask(adsUrl, fetch) {
  try {
    const r = await fetch(adsUrl, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(WAIT) });
    const { cards, own } = r.ok ? await r.json() : {};
    const { origin } = new URL(adsUrl);
    return { cards: (Array.isArray(cards) ? cards : []).slice(0, 20).map((c) => parseCard(c, origin)).filter(Boolean), own: parseCard(own, origin) };
  } catch {
    return { cards: [], own: null };
  }
}

/** `film`: the film on screen. A card that shares a topic with it wins, else every partner has the same chance; with no partner, ours. Null: no card. The order of the cards counts for nothing. */
export async function loadAd({ adsUrl, fetch = globalThis.fetch, cache = globalThis.caches?.default, random = Math.random, film = null } = {}) {
  if (!adsUrl) return null;
  const { cards, own } = await cached(cache, 'ad', {}, () => ask(adsUrl, fetch));
  const topics = topicsOf(film);
  const match = cards.filter((c) => c.topics?.some((t) => topics.includes(t)));
  const from = match.length ? match : cards;
  return from[Math.floor(random() * from.length)] ?? own;
}
