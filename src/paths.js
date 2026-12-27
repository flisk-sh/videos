// The addresses of our pages. Everything that says what is on the page is in the path, never in the query: Flisk Analytics
// stores the path of a page view and drops what follows the "?" (docs/adr/0004-page-addresses-say-what-is-on-the-page.md).
//   /watch/<source>/<title-slug>/<id>             /watch/archive/from-the-ground-up/FromtheG1954
//   /watch/peertube/<title-slug>/<host>/<id>      a PeerTube id only means something on its own host
//   /search/<words>[/<source>|/open][/<length>][/page-<n>]   /search/world+war/archive/long/page-2
//   /latest[/<group>[/<about>][/popular]][/page-<n>]   videos from the channels we follow, newest first: /latest/technology/mcp/popular
//   /de/...                                       any of these in German; English has no prefix (docs/adr/0025)
// Nothing here touches the network, and nothing parsed here is trusted: the caller validates src, host and id.
import { GROUPS, NARROWER } from './feeds.js';
import { cleanQuery, pageNumber, DURATIONS, SEARCH_FILTERS } from './validate.js';

// The languages of the pages. The first one is the default and has the addresses without a prefix.
export const LANGS = ['en', 'de'];
export const inLang = (lang, path) => (lang === LANGS[0] ? path : `/${lang}${path}`);
// { lang, path }: which language an address asks for, and the address without it. '/de' alone is no page: that is '/de/'.
export function splitLang(pathname) {
  const lang = LANGS.slice(1).find((l) => pathname.startsWith(`/${l}/`));
  return lang ? { lang, path: pathname.slice(lang.length + 1) } : { lang: LANGS[0], path: pathname };
}

// Analytics keeps the first 200 characters of a path. A slug of at most 80 (as encoded) leaves room for the id after it.
const SLUG_MAX = 80;

// "Größe & Raum: 1954" -> "grosse-raum-1954". Letters of other alphabets are kept, accents are dropped from Latin ones.
export function slug(title) {
  const words = String(title ?? '').toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
    .replace(/['’]/g, '').split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  let out = '';
  for (const w of words) {
    const next = out ? `${out}-${w}` : w;
    if (encodeURIComponent(next).length > SLUG_MAX) break;
    out = next;
  }
  // A first word that is too long on its own is cut by whole characters.
  if (!out && words.length) for (const c of words[0]) { if (encodeURIComponent(out + c).length > SLUG_MAX) break; out += c; }
  return out || 'video';
}

export const watchPath = (r) =>
  `/watch/${[r.src, slug(r.title), ...(r.src === 'peertube' ? [r.host] : []), r.id].map(encodeURIComponent).join('/')}`;

export const latestPath = ({ group = null, about = null, popular = false, page = 1 } = {}) =>
  `/latest${[group, about, popular && 'popular', page > 1 && `page-${page}`].filter(Boolean).map((p) => `/${p}`).join('')}`;
// { group, about, popular, page } in such an address, or null when it is not one (page 1 has only the short address). Only the
// groups in NARROWER have `about` and `popular`.
export function parseLatestPath(pathname) {
  const m = /^\/latest(?:\/([a-z]+))?(?:\/(?!popular)([a-z]+))?(\/popular)?(?:\/page-(\d+))?$/.exec(pathname);
  if (!m) return null;
  const [, group = null, about, popular, n] = m;
  const page = pageNumber(n);
  if (!page || (group && !Object.hasOwn(GROUPS, group))) return null;
  if ((about || popular) && !Object.hasOwn(NARROWER, group ?? '')) return null;
  if (about && !Object.hasOwn(NARROWER[group], about)) return null;
  const asked = { group, ...(about && { about }), ...(popular && { popular: true }), page };
  return latestPath(asked) === pathname ? asked : null;
}

const segments = (pathname) => {
  try {
    return pathname.split('/').slice(2).filter(Boolean).map((s) => decodeURIComponent(s));
  } catch {
    return null; // a broken % escape
  }
};

// { src, host, id } as written in the address (not validated), or null when it does not have the shape of a watch address.
export function parseWatchPath(pathname) {
  const [src, ...rest] = segments(pathname) ?? [];
  const id = rest.pop();
  const host = src === 'peertube' ? rest.pop() : null;
  if (!id || host === undefined || rest.length > 1) return null; // what is left is the title, and it may be missing
  return { src, host, id };
}

// Words are lowercased, so "Space" and "space" are one page in the numbers (the sources do not tell them apart either).
export function searchPath({ q, src, dur, page } = {}) {
  const words = cleanQuery(q).toLowerCase();
  if (!words) return '/';
  // A browser reads "." and ".." in a path as "this folder" and "the one above", so these two stay in the query.
  if (words === '.' || words === '..') return `/?q=${words}`;
  const p = [encodeURIComponent(words.toWellFormed()).replace(/%20/g, '+')];
  if (SEARCH_FILTERS.includes(src)) p.push(src);
  if (DURATIONS[dur]) p.push(dur);
  if (page > 1) p.push(`page-${page}`);
  return `/search/${p.join('/')}`;
}

// { q, src, dur, page } from a search address. Filters are read from the end and the first part is always words, so
// /search/short searches for "short". null for a broken escape or no words.
export function parseSearchPath(pathname) {
  const s = segments(pathname.replace(/\+/g, '%20'));
  if (!s) return null;
  const last = (test) => (s.length > 1 && test(s.at(-1)) ? s.pop() : null);
  const page = pageNumber(last((x) => /^page-\d+$/.test(x))?.slice(5)) ?? 1;
  const dur = last((x) => Object.hasOwn(DURATIONS, x));
  const src = last((x) => SEARCH_FILTERS.includes(x)) ?? 'all';
  const q = cleanQuery(s.join(' '));
  return q ? { q, src, dur, page } : null;
}
