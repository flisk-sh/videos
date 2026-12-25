// One card from the ad exchange (flisk-sh/ads) on the home page: a partner's, or ours when there is no partner. The answer is
// the same for every visitor and stays 10 minutes in the Cache API, also when it was no good, so a home page never waits twice.
import { cached, clean, UA } from './sources.js';
import { httpsImage } from './validate.js';

const WAIT = 1000;

// The answer comes from another server, so each card is checked again before it can reach a page. The picture must come from
// the exchange itself, which keeps a copy: a partner's own server never sees our visitors.
function parseCard(c, origin) {
  const image = httpsImage(c?.image);
  const card = { title: clean(c?.title, 60), text: clean(c?.text, 140), by: clean(c?.by, 100), label: clean(c?.label, 20), link: httpsImage(c?.link), image, report: httpsImage(c?.report) };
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

/** Every partner has the same chance. Null: no card. */
export async function loadAd({ adsUrl, fetch = globalThis.fetch, cache = globalThis.caches?.default, random = Math.random } = {}) {
  if (!adsUrl) return null;
  const { cards, own } = await cached(cache, 'ad', {}, () => ask(adsUrl, fetch));
  return cards[Math.floor(random() * cards.length)] ?? own;
}
