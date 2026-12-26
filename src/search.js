// The search of our own videos, the picks and the catalogue: in memory, no request (docs/adr/0015-a-search-that-forgives.md).
import { PICKS } from './picks.js';
import { subjectLabel, subjectsOf } from './subjects.js';

const fold = (s) => (/^[\x00-\x7f]*$/.test(s) ? s : s.normalize('NFD').replace(/\p{M}+/gu, '')).toLowerCase();
const wordsOf = (s) => fold(String(s ?? '')).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Words that say nothing about a video. A search made only of these is taken as it is ("The Who").
const EMPTY = new Set('a an the and or of in on at to for from with about by is are was how what why who best top good great video videos watch'.split(' '));
// Nearly everything here is one of these, so they say nothing next to other words. Alone they ask for a kind of video.
const DOCUMENTARY = new Set(['documentary', 'documentaries']);
const FILM = new Set(['film', 'films', 'movie', 'movies']);
const isYear = (w) => /^(19|20)\d\d$/.test(w);
// These end in an s and are not a plural.
const SINGULAR = new Set(['news', 'gas', 'always', 'mars', 'texas', 'paris', 'lens']);

const START = '(?<![\\p{L}\\p{N}])';
const END = '(?![\\p{L}\\p{N}])';
// Two tests for one word: `whole` finds it in the singular and the plural, `start` also finds longer words that begin with it.
// That is good for a title ("volcan"), but in a description it finds too much. A word of three letters or fewer is never a start.
function tests(w) {
  const plural = w.length > 3 && /[^su]s$/.test(w) && !/is$/.test(w) && !SINGULAR.has(w);
  const one = !plural ? w : /(x|z|ch|sh)es$/.test(w) ? w.slice(0, -2) : /[^aeiou]ies$/.test(w) ? `${w.slice(0, -3)}y` : w.slice(0, -1);
  const forms = /[^aeiou]y$/.test(one) && one.length > 2 ? `${one.slice(0, -1)}(?:y|ies?)` : one.length > 2 && !SINGULAR.has(one) ? `${one}(?:e?s)?` : one;
  const whole = `${START}${forms}${END}`;
  return { whole: new RegExp(whole, 'u'), start: new RegExp(w.length > 3 ? `${whole}|${START}${w}` : whole, 'u') };
}

const IN_TITLE = 4;
const IN_TOPICS = 2;
const IN_TEXT = 1;
// The folded text of each video (a collected one with the names of its subjects; a pick has words of its own), kept as long as the video is: the home page asks for twelve topics in a row.
const folded = new WeakMap();
const textOf = (v) => {
  if (!folded.has(v)) folded.set(v, { title: fold(v.title), topics: fold(`${v.channel} ${v.topics} ${v.groups ? '' : subjectsOf({ ...v, text: v.snippet }).map(subjectLabel).join(' ')}`), text: fold(v.snippet ?? '') });
  return folded.get(v);
};
// A made-up story is no documentary, in the music row either.
const isDocumentary = (v) => (v.groups ? v.groups[0] !== 'films' && !v.topics.split(' ').includes('fiction') : /\bdocumentary\b/.test(v.topics));

// { videos, close } for the words of `q`, best first: a word in the title counts for more than one in the topics or the name of
// the channel, and that for more than one in the description. Equal ones stay in the order of `all`. When no video has every
// word, those that have at least half of them are given, and `close` is true.
export function searchOurs(q, all = PICKS) {
  const asked = [...new Set(wordsOf(q))];
  if (!asked.length) return { videos: [], close: false };
  const kind = asked.some((w) => DOCUMENTARY.has(w)) ? isDocumentary : () => true;
  const said = asked.filter((w) => !EMPTY.has(w) && !DOCUMENTARY.has(w) && !FILM.has(w));
  // A year is often only a wish for something new, so next to other words it helps a video but none has to have it.
  const needed = said.some((w) => !isYear(w)) ? said.filter((w) => !isYear(w)) : said;
  const onlyKind = !said.length && asked.some((w) => DOCUMENTARY.has(w) || FILM.has(w));
  if (onlyKind || (asked.length > said.length && said.every(isYear) && said.length)) {
    const videos = all.filter(kind);
    return { videos: said.length ? byYear(videos, said) : videos, close: false };
  }
  const words = (needed.length ? [...needed, ...said.filter((w) => !needed.includes(w))] : asked).map(tests);
  const must = needed.length || asked.length;
  const found = [];
  for (const v of all) {
    if (!kind(v)) continue;
    const { title, topics, text } = textOf(v);
    let have = 0;
    let score = 0;
    words.forEach(({ whole, start }, i) => {
      const s = start.test(title) ? IN_TITLE : start.test(topics) ? IN_TOPICS : whole.test(text) ? IN_TEXT : 0;
      if (s && i < must) have++;
      score += s;
    });
    if (have * 2 >= must && have) found.push({ v, have, score });
  }
  const full = found.filter((f) => f.have === must);
  const best = full.length ? full : found;
  return { videos: best.sort((a, b) => b.have - a.have || b.score - a.score).map((f) => f.v), close: !full.length && best.length > 0 };
}
// "best documentary 2026": those of that year first.
const byYear = (videos, years) => {
  const of = (v) => years.includes(v.published.slice(0, 4));
  return [...videos.filter(of), ...videos.filter((v) => !of(v))];
};
