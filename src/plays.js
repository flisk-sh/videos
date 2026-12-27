// "12 people this week": how many watched a video, from the public list of Flisk Analytics (docs/adr/0024, Analytics ADR 0020).
// The list has a code in place of each video, and only videos that 5 different people watched in 7 days. When it does not answer,
// the pages show no numbers.
import { cached, getJson } from './sources.js';

const SITE = 'videos.flisk.si';
const MIN = 5;

/** The same 16 signs as codeOf() of Flisk Analytics (a test holds one of them): two 32-bit FNV-1a sums. */
export function codeOf({ src, id }) {
  const sum = (h, text) => { for (const c of new TextEncoder().encode(text)) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
  const text = `${SITE}|${`${src}/${id}`.toLowerCase()}`;
  return sum(0x811c9dc5, text) + sum(0x9747b28c, text);
}

export async function loadPlays({ playsUrl, fetch = globalThis.fetch, cache = globalThis.caches?.default } = {}) {
  if (!playsUrl) return new Map();
  const hit = await cached(cache, 'plays', { playsUrl }, async () => {
    const { data } = await getJson(fetch, playsUrl);
    return Array.isArray(data?.plays) ? { plays: data.plays } : null;
  }, { seconds: 3600 }).catch(() => null);
  return new Map((hit?.plays ?? []).filter((p) => p?.site === SITE && Number.isInteger(p.people) && p.people >= MIN).map((p) => [p.id, p.people]));
}

/** The videos, each with `people` when enough watched it. */
export const withPlays = (videos, plays) => (plays.size ? videos.map((v) => { const people = plays.get(codeOf(v)); return people ? { ...v, people } : v; }) : videos);
