import { expect, test } from 'bun:test';
import { lateGroups } from '../scripts/check.js';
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
