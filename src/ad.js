// One card from the ad exchange (flisk-sh/ads) on the home page: a partner's, or ours when there is no partner. The answer is
// the same for every visitor and stays 10 minutes in the Cache API, also when it was no good, so a home page never waits twice.
import { cached, clean, UA } from './sources.js';
import { httpsImage } from './validate.js';
import { SUBJECTS, subjectsOf } from './subjects.js';

const WAIT = 1000;

// Films about these are held back, as in Trends (flisk-sh/trends scripts/subjects.ts): no topic is sent for them.
const HOLD_BACK = /\b(health|politic\w*|relig\w*|justice|war|horror|iran|sex\w*|suicide|murder\w*)\b/i;

/** The topic of a film for the exchange ("space/moon" -> "watch:space-moon"): its first subject, nothing of the visitor. Null when it has none. */
export function aboutOf(film) {
  if (!film || HOLD_BACK.test(`${film.title} ${film.topics}`)) return null;
  const [top, part] = (subjectsOf({ title: film.title, text: film.snippet, topics: film.topics, own: true })[0] ?? '').split('/');
  return SUBJECTS[top]?.parts[part] ? `watch:${top}-${part}` : null;
}

// The answer comes from another server, so each card is checked again before it can reach a page. The picture must come from
// the exchange itself, which keeps a copy: a partner's own server never sees our visitors.
function parseCard(c, origin) {
  const image = httpsImage(c?.image);
  const card = { title: clean(c?.title, 60), text: clean(c?.text, 140), by: clean(c?.by, 100), label: clean(c?.label, 20), link: httpsImage(c?.link), image, report: httpsImage(c?.report) };
  return card.title && card.text && card.by && card.label && card.link && image && new URL(image).origin === origin ? card : null;
}

async function ask(adsUrl, fetch, about) {
  try {
    const r = await fetch(about ? `${adsUrl}?about=${encodeURIComponent(about)}` : adsUrl, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(WAIT) });
    const { cards, own } = r.ok ? await r.json() : {};
    const { origin } = new URL(adsUrl);
    return { cards: (Array.isArray(cards) ? cards : []).slice(0, 20).map((c) => parseCard(c, origin)).filter(Boolean), own: parseCard(own, origin) };
  } catch {
    return { cards: [], own: null };
  }
}

/** `about`: the topic of the film on screen, see aboutOf(). Every partner has the same chance. Null: no card. */
export async function loadAd({ adsUrl, fetch = globalThis.fetch, cache = globalThis.caches?.default, random = Math.random, about = null } = {}) {
  if (!adsUrl) return null;
  const { cards, own } = await cached(cache, 'ad', about ? { about } : {}, () => ask(adsUrl, fetch, about));
  return cards[Math.floor(random() * cards.length)] ?? own;
}
