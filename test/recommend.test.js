import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { homeRows, NEXT_CARDS, watchNext } from '../src/recommend.js';
import { PICKS } from '../src/picks.js';
import { parseCatalogue } from '../src/catalogue.js';
import { forHome } from '../src/quality.js';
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

describe('homeRows', () => {
  const video = (id, channel, days, over = {}) => ({ id, src: 'peertube', host: 'a.example.org', channel, title: `Film ${id}`, published: new Date(NOW - days * DAY).toISOString(), about: 'What it is about.', ...over });

  test('the mix is the same all day, another one tomorrow, and at most two of a channel are in a row', () => {
    const videos = entries(10, 10);
    const { fresh, recommended } = homeRows(videos, NOW);
    expect([fresh.length, recommended.length]).toEqual([12, 12]);
    expect(perChannel(fresh)).toBeLessThanOrEqual(2);
    expect(perChannel(recommended)).toBeLessThanOrEqual(2);
    expect(recommended.filter((v) => fresh.includes(v))).toEqual([]);
    expect(ids(homeRows(videos, NOW + 3600000).recommended)).toEqual(ids(recommended));
    expect(ids(homeRows(videos, NOW + DAY).recommended)).not.toEqual(ids(recommended));
    expect(homeRows([], NOW)).toEqual({ fresh: [], recommended: [] });
  });
  test('"Latest" has nothing older than a year, and a row stays short before it shows a third video of a channel', () => {
    const { fresh, recommended } = homeRows([video('a', 'A', 1), video('b', 'A', 2), video('c', 'A', 3), video('d', 'B', 364), video('e', 'B', 366)], NOW);
    expect(ids(fresh)).toEqual(['a', 'b', 'd']);
    expect(ids(recommended).sort()).toEqual(['c', 'e']);
  });
  test('every channel shows one before any shows a second, and first the ones that say what they are about', () => {
    const old = (id, channel, about) => video(id, channel, 500, { about });
    const videos = [old('a1', 'A', ''), old('a2', 'A', ''), old('a3', 'A', 'Yes.'), old('b1', 'B', 'Yes.'), old('b2', 'B', 'Yes.'), old('c1', 'C', '')];
    for (let day = 0; day < 9; day++) {
      const row = homeRows(videos, NOW + day * DAY).recommended;
      expect(row.map((v) => v.channel).slice(0, 3).sort()).toEqual(['A', 'B', 'C']);
      expect(row[2].id).toBe('c1');
      expect(ids(row)).toContain('a3');
      expect(row).toHaveLength(5);
    }
  });
  test('a second video that says nothing does not take the place of one that does', () => {
    const videos = Array.from({ length: 11 }, (_, c) => [1, 2].map((n) => video(`${c}-${n}`, `Channel ${c}`, 500, { about: c === 0 && n === 2 ? '' : 'Yes.' }))).flat();
    for (let day = 0; day < 30; day++) expect(homeRows(videos, NOW + day * DAY).recommended.every((v) => v.about)).toBe(true);
  });
  test('a channel that moved is one channel', () => {
    const videos = ['veronica-explains-makertube', 'veronica-explains'].flatMap((feed, i) => [1, 2].map((n) => video(`${feed}${n}`, `Name ${i}`, i * 2 + n, { feed })));
    expect(homeRows(videos, NOW).fresh).toHaveLength(2);
  });
  test('what is for people who already use the software stays off, and is still in the catalogue', () => {
    const of = (feed, title) => forHome({ feed, title });
    for (const [feed, title] of [
      ['linux-experiment', 'Is Firefox getting GOOD again?'], ['blender-studio', 'cowboi_featurette'], ['veronica-explains', 'Learn the "ls" command!'], ['veronica-explains', '5 commands I use every day'], ['veronica-explains', 'Newsboat RSS reader: fight the algorithm from the terminal!'],
      ['veronica-explains-makertube', "Linux on a Mac (it's not going back)"], ['blender-open-movies', 'Making of CHARGE - Blender Open Movie'], ['blender-open-movies', 'Big Buck Bunny 60fps 4K'],
    ]) expect([title, of(feed, title)]).toEqual([title, false]);
    for (const [feed, title] of [
      ['veronica-explains', 'Someone trashed this Bondi Blue iMac G3... can I fix it?'], ['veronica-explains', 'Restoring a 1983 VT220 terminal'], ['blender-open-movies', 'Big Buck Bunny'], ['vpro-documentary', 'California Dreaming'], [undefined, 'Making of a city'],
    ]) expect([title, of(feed, title)]).toEqual([title, true]);
    const parsed = parseCatalogue({ videos: [{ ...entries(1, 1)[0], feed: 'linux-experiment', title: 'Is Firefox getting GOOD again?' }] });
    expect(parsed).toHaveLength(1);
    expect(homeRows(parsed, NOW)).toEqual({ fresh: [], recommended: [] });
  });
});

describe('the pages', () => {
  test('the watch page of a pick has eight cards with a counted click, and its only request is for the catalogue', async () => {
    const f = fakeFetch({ over: (u) => (u === URL_OF_FILE ? Response.json({ videos: entries(4, 5, 'music education craft') }) : null) });
    const res = await run(watchPath(pick('The Last Repair Shop')), [], f);
    const row = section(await res.text(), 'Watch next');
    expect(cards(row)).toBe(NEXT_CARDS);
    expect(row.match(/href="\/watch\/[^"]+" data-flisk-event="watch_next"/g)).toHaveLength(NEXT_CARDS * 2);
    expect(row).toContain('/watch/youtube/');
    expect(f.calls.map((c) => c.url)).toEqual([URL_OF_FILE]);
    const policy = res.headers.get('content-security-policy');
    expect(policy).toContain("img-src 'self' data: https://flisk.si https://i.vimeocdn.com https://i.ytimg.com;");
    expect(policy).toContain('frame-src https://player.vimeo.com');
  });
  test('the picture of one of our videos is behind its player, and the page allows it', async () => {
    const film = pick('The Last Repair Shop');
    const h = await (await run(watchPath(film))).text();
    expect(h).toContain(`<img src="${film.thumbnail}" alt="" referrerpolicy="no-referrer"><iframe`);
    const id = '11111111-2222-4333-8444-555555555555';
    const entry = { ...entries(1, 1)[0], id, src: 'peertube', host: 'makertube.net', thumbnail: 'https://pictures.example.org/a.jpg' };
    const path = watchPath(entry);
    const ours = await run(path, [entry]);
    expect(await ours.text()).toContain('<img src="https://pictures.example.org/a.jpg" alt="" referrerpolicy="no-referrer"><iframe');
    expect(ours.headers.get('content-security-policy')).toMatch(/img-src [^;]*https:\/\/pictures\.example\.org/);
    const other = fakeFetch({ peertube: () => Response.json({ name: entry.title, isLocal: true }) });
    expect(await (await run(path, [], other)).text()).toMatch(/data-topics="[^"]*"><iframe/); // not ours: no picture
  });
  test('the row is there when the catalogue does not answer', async () => {
    const res = await run('/watch/peertube/x/makertube.net/11111111-2222-4333-8444-555555555555', [], fakeFetch({ peertube: () => Response.json({ name: 'x' }) }));
    expect(res.status).toBe(200);
    expect(cards(section(await res.text(), 'Watch next'))).toBe(NEXT_CARDS);
  });
  test('YouTube cards bring the YouTube terms along, also on the page of another video', async () => {
    const path = watchPath(pick('The Last Repair Shop'));
    expect(await (await run(path, entries(4, 5, 'music education craft'))).text()).toContain('YouTube API Services');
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
  test('the way to /latest stays when nothing is newer than a year', async () => {
    const old = entries(3, 2).map((v) => ({ ...v, published: '2020-01-01T00:00:00Z' }));
    const home = await (await run('/', old)).text();
    expect(home).not.toContain('Latest from channels we follow');
    expect(section(home, 'Recommended today')).toContain('href="/latest"');
  });
});
