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
