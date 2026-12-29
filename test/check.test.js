import { expect, test } from 'bun:test';
import { anyPlayerWorks, lateGroups, talksToTry } from '../scripts/check.js';
import { EVERY } from '../scripts/collect.js';

test('a group is late when its last good run is a day ago, unreadable or missing', () => {
  const now = Date.parse('2026-12-25T12:00:00Z');
  const at = (hours) => new Date(now - hours * 3600000).toISOString();
  const all = Object.fromEntries(Object.keys(EVERY).map((g) => [g, at(13)]));
  expect(lateGroups(all, now)).toEqual([]);
  expect(lateGroups({ ...all, music: at(25), films: 'x' }, now)).toEqual(['films', 'music']);
  expect(lateGroups({ ...all, science: undefined }, now)).toEqual(['science']);
  expect(lateGroups(undefined, now)).toEqual(Object.keys(EVERY));
});

test('a talk that was taken down does not count as a broken player, and a player that refuses to be embedded does', async () => {
  const videos = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ src: 'ccc', host: 'media.ccc.de', id }));
  const talks = talksToTry([{ src: 'peertube', id: 'x' }, ...videos]);
  expect(talks.map((t) => t.id)).toEqual(['a', 'c', 'e']);
  expect(talksToTry(videos.slice(0, 1))).toHaveLength(1);
  expect(talksToTry([])).toEqual([]);

  const asked = [];
  const gone = async (url) => { asked.push(url); return url.includes('/a/') ? new Response('', { status: 404 }) : new Response('<video src="x">'); };
  expect(await anyPlayerWorks(talks, gone)).toBe(true);
  expect(asked).toHaveLength(2);
  const refused = async () => new Response('<video src="x">', { headers: { 'x-frame-options': 'SAMEORIGIN' } });
  expect(await anyPlayerWorks(talks, refused)).toBe(false);
});
