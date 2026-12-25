// What is not good enough for the site, in one place: the collector skips it (scripts/collect.js), and the pages leave it
// out even when it is already in the catalogue. Why these rules: docs/adr/0006-only-good-videos-get-in-and-stay-in.md
import { FEEDS } from './feeds.js';

// Videos that must not be on the site, whatever finds them. A merged line takes effect with the deploy, everywhere: rows,
// search, watch page. The id is the last part of the watch address. One of our own picks is removed in src/picks.js instead.
//   { src: 'youtube', id: 'dQw4w9WgXcQ', why: 'a re-upload' },
export const BLOCKED = [];

// Titles of what a channel publishes next to its films. Words that a real film uses too ("news", "announcement", "trailer
// park") are not here; when one channel has a weak series, its line in src/feeds.js gets a `skip`.
const WEAK = [
  /\b(teaser|trailer(?!\s+park)|promo|preview|coming soon)s?\b/i,
  /\b(livestream|live stream|q\s?&\s?a|ask me anything|giveaway)\b/i,
  /\b(channel (update|news|trailer)|where have i been|weekly news|news roundup)\b/i,
  /#shorts?\b/i,
];

const skips = new Map(FEEDS.map((f) => [f.key, f.skip]));
export const weakTitle = (title, skip) => WEAK.some((r) => r.test(title)) || !!skip?.test(title);
export const isBlocked = ({ src, id }, list = BLOCKED) => list.some((b) => b.src === src && b.id === id);
// For an entry of the catalogue, which knows its channel by `feed`.
export const goodEnough = (v) => !isBlocked(v) && !weakTitle(v.title, skips.get(v.feed));

// Good enough for the site, but is it for somebody who comes to the home page and knows none of these channels? A software
// release or a making-of is not. Which ones: `offHome` in src/feeds.js.
const offHome = new Map(FEEDS.map((f) => [f.key, f.offHome]));
export const forHome = (v) => {
  const off = offHome.get(v.feed);
  return off !== true && !off?.test(v.title);
};

// Channels like to open a description with a sponsor, a link or a plea for support. Those words do not help anybody choose.
const NOT_ABOUT = [
  /https?:|www\.|\b[\w-]+\.(com|org|net|io|tv|xyz|sh|mom)\b/i,
  /\b(sponsor(s|ed)?|patreon|patrons?|discount|coupon|merch|subscribe|sign up|buy|donat(e|ions?)|affiliate)\b|\d%/i,
  /\b(check out|try out|grab a|help us|support (the|my|us|this)|get (a|access|the))\b/i,
];
const ABOUT_MAX = 120;
// What a video is about, for its card: the sentences of the description before the first that is not about the video,
// cut at a word. '' when it starts with one of those, or when too little is left to say anything.
export function aboutOf(text) {
  const sentences = String(text ?? '').trim().split(/(?<=[.!?])\s+/);
  const end = sentences.findIndex((s) => NOT_ABOUT.some((r) => r.test(s)));
  const about = sentences.slice(0, end < 0 ? undefined : end).join(' ');
  if (about.length < 25) return '';
  if (about.length <= ABOUT_MAX) return about;
  const start = about.slice(0, ABOUT_MAX);
  const space = start.lastIndexOf(' ');
  const cut = (space < 0 ? start : start.slice(0, space)).replace(/[\s,;:–-]$/, '');
  return /[.!?]$/.test(cut) ? cut : `${cut}…`;
}
