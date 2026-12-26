// Everything that comes from the address bar or from a third-party response is checked here before it is used to
// build a URL, an iframe or a CSP. Nothing in this file touches the network.

export const MAX_QUERY = 200;
export const MAX_PAGE = 50;

export const cleanQuery = (q) => String(q ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY);

// A plain public hostname: lowercase letters, digits and hyphens in dot-separated labels, at least two labels, a
// letters-only (or punycode) last label. That alone rules out a port, userinfo, a path, an IP literal (the last label
// would be a number), "localhost" and any single-label internal name. Uppercase is refused rather than folded, so what
// we validate is byte for byte what we use.
const HOST_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;
// Names that only mean something on a private network, or are reserved and never public.
const INTERNAL_TLDS = new Set(['local', 'localhost', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'corp', 'private', 'test', 'example', 'invalid', 'onion', 'arpa', 'workgroup']);

export function validHost(host) {
  if (typeof host !== 'string' || host.length > 253 || !HOST_RE.test(host)) return false;
  const labels = host.split('.');
  return !INTERNAL_TLDS.has(labels.at(-1)) && !labels.includes('localhost');
}

// PeerTube: a UUID, or the 22-character base58 short id.
const PEERTUBE_ID = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[1-9A-HJ-NP-Za-km-z]{22})$/;
// Internet Archive identifiers: letters, digits, underscore, hyphen and dot, starting with a letter or digit.
const ARCHIVE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

// Vimeo: the number in the address. Being valid is not enough to be played: /watch also wants it in src/picks.js.
const VIMEO_ID = /^[1-9]\d{5,11}$/;
// YouTube: 11 characters. /watch also wants the video in the catalogue.
const YOUTUBE_ID = /^[\w-]{11}$/;

// media.ccc.de: the last part of a talk's address. /watch also wants it in the catalogue.
const CCC_ID = /^[A-Za-z0-9][\w-]{0,199}$/;

export const SOURCES = ['peertube', 'archive', 'vimeo', 'youtube', 'ccc'];
// What a search can be narrowed or widened to: one source, or 'open', everything of ours plus the live sources.
export const SEARCH_FILTERS = [...SOURCES, 'open'];
const ID_PATTERNS = { peertube: PEERTUBE_ID, archive: ARCHIVE_ID, vimeo: VIMEO_ID, youtube: YOUTUBE_ID, ccc: CCC_ID };
export const validId = (src, id) => typeof id === 'string' && Object.hasOwn(ID_PATTERNS, src) && ID_PATTERNS[src].test(id);

// "short" under 4 minutes, "medium" 4 to 20 minutes, "long" over 20 minutes (seconds, inclusive bounds).
export const DURATIONS = { short: { min: 0, max: 239 }, medium: { min: 240, max: 1200 }, long: { min: 1201, max: Infinity } };
export const inBucket = (seconds, dur) => {
  const b = DURATIONS[dur];
  return !b || (Number.isFinite(seconds) && seconds >= b.min && seconds <= b.max);
};

// A page number, 1..MAX_PAGE; null when it is not one.
export const pageNumber = (v) => {
  if (v == null || v === '') return 1;
  return /^\d{1,3}$/.test(v) && +v >= 1 && +v <= MAX_PAGE ? +v : null;
};

// https only, a plain hostname, no credentials, no port: the only kind of third-party image we will put on a page.
export function httpsImage(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === 'https:' && !x.username && !x.password && !x.port && validHost(x.hostname) && x.href.length <= 2000 ? x.href : '';
  } catch {
    return '';
  }
}
