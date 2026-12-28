// The places whose videos the live search shows and the watch page plays (docs/adr/0026): the PeerTube servers of the channels
// we follow, and a few collections of the Internet Archive. Which places are trusted is one list for all of Flisk,
// connectors.flisk.si/ethics/rules.json (flisk-sh/connectors ADR 0174), and only the owner approves a change to it. Look at what a
// place publishes, and who may upload there, before you ask for it. `ethics-rules.json` is a copy for when the list cannot be read.
// The check, `ethics.js`, comes from flisk-sh/gel (templates/shared/ethics): never edit it here.
import COPY from './ethics-rules.json';
import { judge, loadRules } from './ethics.js';
import { FEEDS } from './feeds.js';

let rules = COPY;
/** Reads the list, at most once in five minutes for each running Worker. It never fails. */
export async function readRules(fetchImpl, cache = globalThis.caches?.default) {
  rules = await loadRules(async (url, init) => {
    const kept = await cache?.match(new Request(url)).catch(() => null);
    if (kept) return kept;
    const r = await fetchImpl(url, init);
    if (!r.ok) return r;
    const body = await r.text();
    await cache?.put(new Request(url), new Response(body, { headers: { 'cache-control': 'public, max-age=60' } })).catch(() => {});
    return new Response(body);
  }, COPY);
}

const FOLLOWED = [...new Set(FEEDS.filter((f) => f.type === 'peertube').map((f) => f.host))];
export const isTrustedHost = (host) => FOLLOWED.includes(host) && judge(`https://${host}/`, rules) === 'trusted';
export const peertubeHosts = () => FOLLOWED.filter(isTrustedHost);

/** For a query of the Archive: in a trusted collection, and not one that the Archive itself shows without a picture or further down. '' when none is trusted. */
export const archiveOnly = () => {
  const names = rules.trusted.archive.filter((name) => /^[\w.-]+$/.test(name) && judge(`archive:${name}`, rules) === 'trusted');
  return names.length ? ` AND collection:(${names.join(' OR ')}) AND NOT collection:(no-preview OR deemphasize)` : '';
};
