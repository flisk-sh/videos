import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { mixOfTheDay, NEXT_CARDS, watchNext } from '../src/recommend.js';
import { PICKS } from '../src/picks.js';
import { watchPath } from '../src/paths.js';
import { fakeFetch } from './fakes.js';

const NOW = Date.parse('2026-12-25T10:00:00Z');
const DAY = 86400000;
const URL_OF_FILE = 'https://data.example.org/catalogue.json';
// Entries as the collector writes them: `channels` channels with `each` videos.
const entries = (channels, each, topics = 'documentary volcano') => Array.from({ length: channels * each }, (_, i) => ({
  id: `yt_-${String(i).padStart(7, '0')}`, src: 'youtube', host: 'www.youtube.com', title: `Doc ${i}`, channel: `Channel ${i % channels}`,
  thumbnail: 'https://i.ytimg.com/vi/x/hqdefault.jpg', duration: 900, published: new Date(NOW - i * DAY).toISOString(), topics, text: 'About',
}));
const perChannel = (videos) => Math.max(...Object.values(Object.groupBy(videos, (v) => `${v.host}|${v.channel}`)).map((x) => x.length));
const ids = (videos) => videos.map((v) => v.id);

const pick = (title) => PICKS.find((p) => p.title === title);
const run = (path, videos = [], fetch = fakeFetch({ over: (u) => (u === URL_OF_FILE ? Response.json({ videos }) : null) })) =>
  handle(new Request(`https://videos.flisk.si${path}`), { CATALOGUE_URL: URL_OF_FILE }, { fetch, cache: null, now: () => NOW });
const section = (html, title) => new RegExp(`<section class="rowsec"><h2>${title}.*?</section>`, 's').exec(html)?.[0] ?? '';
const cards = (html) => html.split('<article').length - 1;

describe('watchNext', () => {
  test('shared topics come first, and a rare one counts for more than a common one', () => {
    const next = watchNext(pick('The Last Repair Shop'), [], { now: NOW }); // music education craft
    expect(next[0].title).toBe('Broken Orchestra'); // shares music, education and craft
    expect(next[1].title).toBe('Instruments of a Beating Heart'); // shares music and education
    expect(next).toHaveLength(NEXT_CARDS);
    const common = entries(20, 1, 'science').map((v) => ({ ...v, host: 'a.example.org' }));
    const rare = { ...entries(1, 1, 'volcano')[0], id: 'rare0000000', channel: 'Rare' };
    const current = { ...rare, id: 'current0000', topics: 'science volcano' };
    expect(watchNext(current, [current, ...common, rare], { now: NOW }).map((v) => v.id)).toContain('rare0000000');
  });
  test('never the video itself, nothing twice, at most two from one channel', () => {
    const catalogue = entries(3, 20);
    for (const v of [...PICKS, ...catalogue]) {
      const next = watchNext(v, catalogue, { now: NOW });
      expect(next).toHaveLength(NEXT_CARDS);
      expect(ids(next)).not.toContain(v.id);
      expect(new Set(ids(next)).size).toBe(NEXT_CARDS);
      expect(perChannel(next)).toBeLessThanOrEqual(2);
    }
  });
  test('the same video always gets the same list, and the videos of one channel do not all get the same one', () => {
    const catalogue = entries(8, 20);
    const lists = catalogue.slice(0, 20).map((v) => ids(watchNext(v, catalogue, { now: NOW })).join());
    expect(ids(watchNext(catalogue[0], catalogue, { now: NOW + 9 * DAY })).join()).toBe(lists[0]);
    expect(new Set(lists).size).toBeGreaterThan(15);
  });
  test('a video that is not ours goes by the words of its title, and without a match it still gets a full row', () => {
    const stranger = { src: 'archive', id: 'some-film' };
    expect(watchNext(stranger, [], { title: 'The Education of a Dancer: Music!', now: NOW })[0].topics).toContain('music');
    for (const title of ['', 'Zzz', undefined]) expect(watchNext(stranger, [], { title, now: NOW })).toHaveLength(NEXT_CARDS);
  });
});

test('mixOfTheDay is the same all day, another one tomorrow, and spreads the channels', () => {
  const videos = entries(10, 10);
  const today = mixOfTheDay(videos, NOW, 12);
  expect(today).toHaveLength(12);
  expect(perChannel(today)).toBeLessThanOrEqual(2);
  expect(ids(mixOfTheDay(videos, NOW + 3600000, 12))).toEqual(ids(today));
  expect(ids(mixOfTheDay(videos, NOW + DAY, 12))).not.toEqual(ids(today));
  expect(mixOfTheDay([], NOW, 12)).toEqual([]);
});

describe('the pages', () => {
  test('the watch page of a pick has eight cards with a counted click, and its only request is for the catalogue', async () => {
    const f = fakeFetch({ over: (u) => (u === URL_OF_FILE ? Response.json({ videos: entries(4, 5, 'music') }) : null) });
    const res = await run(watchPath(pick('The Last Repair Shop')), [], f);
    const row = section(await res.text(), 'Watch next');
    expect(cards(row)).toBe(NEXT_CARDS);
    expect(row.match(/href="\/watch\/[^"]+" data-flisk-event="watch_next"/g)).toHaveLength(NEXT_CARDS * 2);
    expect(row).toContain('/watch/youtube/');
    expect(f.calls.map((c) => c.url)).toEqual([URL_OF_FILE]);
    const policy = res.headers.get('content-security-policy');
    expect(policy).toContain("img-src 'self' data: https://flisk.si https://i.vimeocdn.com https://i.ytimg.com;");
    expect(policy).toContain('frame-src https://player.vimeo.com;');
  });
  test('the row is there when neither the catalogue nor the source of the video answers', async () => {
    const res = await run('/watch/peertube/x/tube.example.org/11111111-2222-4333-8444-555555555555', [], fakeFetch({ over: () => new Response('', { status: 503 }) }));
    expect(res.status).toBe(200);
    expect(cards(section(await res.text(), 'Watch next'))).toBe(NEXT_CARDS);
  });
  test('YouTube cards bring the YouTube terms along, also on the page of another video', async () => {
    const path = watchPath(pick('The Last Repair Shop'));
    expect(await (await run(path, entries(4, 5, 'music'))).text()).toContain('YouTube API Services');
    expect(await (await run(path)).text()).not.toContain('YouTube API Services');
  });
  test('the home row shows only what "Latest" does not, and is left out when there is no more', async () => {
    const home = await (await run('/', entries(10, 5))).text();
    const paths = (title) => [...section(home, title).matchAll(/<h3><a href="([^"]+)"/g)].map((m) => m[1]);
    const recommended = paths('Recommended today');
    expect(recommended).toHaveLength(12);
    expect(recommended.filter((p) => paths('Latest from channels we follow').includes(p))).toEqual([]);
    expect(section(home, 'Recommended today')).toContain('data-flisk-event="recommended"');
    expect(section(home, 'Latest from channels we follow')).not.toContain('data-flisk-event');
    expect(await (await run('/', entries(10, 1))).text()).not.toContain('Recommended today');
  });
});
