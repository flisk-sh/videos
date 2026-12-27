import { describe, expect, test } from 'bun:test';
import { handle, csp } from '../src/index.js';
import { PICKS } from '../src/picks.js';
import { FEEDS } from '../src/feeds.js';
import { yours } from '../src/recommend.js';
import { because, closeness, readHistory, remember, topicsOf } from '../public/watched.js';
import { fakeCache, fakeFetch, htmlOf } from './fakes.js';

const DAY = 86400000;
const NOW = Date.parse('2026-12-25T12:00:00Z');
const card = (key, topics, channel = key) => ({ key, topics, channel });
const seen = (key, topics, at = NOW) => ({ key, title: `Title of ${key}`, topics, at });
const get = (path, over) => handle(new Request(`https://videos.flisk.si${path}`), { PUBLIC_ORIGIN: 'https://videos.flisk.si', CATALOGUE_URL: 'https://cat.example/c.json' }, { fetch: fakeFetch({ over }), cache: fakeCache(), now: () => NOW });

describe('the history', () => {
  test('keeps the last 50, newest first, each video once', () => {
    let h = [];
    for (let i = 0; i < 60; i++) h = remember(h, seen(`v/${i}`, 'space'), NOW + i);
    h = remember(h, { ...seen('v/30', 'space'), extra: 'x' }, NOW + 99);
    expect(h).toHaveLength(50);
    expect(h[0]).toEqual({ key: 'v/30', title: 'Title of v/30', topics: 'space', at: NOW + 99 });
    expect(h.filter((x) => x.key === 'v/30')).toHaveLength(1);
  });
  test('a page that could not load its video keeps what we knew of it, and adds nothing unknown', () => {
    const h = remember([seen('v/2', 'sea'), seen('v/1', 'space')], { key: 'v/1', title: '', topics: '' }, NOW + 1);
    expect(h[0]).toEqual({ ...seen('v/1', 'space'), at: NOW + 1 });
    expect(remember(h, { key: 'v/9', title: '', topics: '' }, NOW)).toEqual(h);
  });
  test('forgets after 30 days, and leaves out what is not ours', () => {
    const good = seen('v/1', 'space', NOW - 29 * DAY);
    expect(readHistory(JSON.stringify([good, seen('v/2', 'space', NOW - 31 * DAY), null, 5, { key: 'v/3' }]), NOW)).toEqual([good]);
    for (const bad of [null, '', '{', '{}', '5', 'null']) expect(readHistory(bad, NOW)).toEqual([]);
  });
});

describe('the choice', () => {
  const space = [1, 2, 3, 4, 5].map((i) => card(`s/${i}`, 'documentary space'));
  const sea = [1, 2, 3, 4, 5].map((i) => card(`w/${i}`, 'documentary sea'));
  test('no history, no row', () => expect(because([], space)).toBeNull());
  test('is close to the video watched last, and never one that was watched', () => {
    const row = because([seen('s/1', 'documentary space'), seen('w/1', 'documentary sea')], [...sea, ...space]);
    expect(row.title).toBe('Title of s/1');
    expect(row.cards.map((c) => c.key)).toEqual(['s/2', 's/3', 's/4', 's/5']);
  });
  test('tries the one before it when fewer than four are close, and shows nothing rather than filling up', () => {
    const history = [seen('x', 'documentary cheese'), seen('w/1', 'documentary sea')];
    expect(because(history, [...space, ...sea]).title).toBe('Title of w/1');
    expect(because(history, space)).toBeNull();
  });
  test('at most two of one channel, and eight in all', () => {
    const same = [1, 2, 3, 4, 5].map((i) => card(`c/${i}`, 'space', 'one'));
    const row = because([seen('x', 'space')], [...same, ...Array.from({ length: 12 }, (_, i) => card(`o/${i}`, 'space'))]).cards;
    expect(row).toHaveLength(8);
    expect(row.filter((c) => c.channel === 'one')).toHaveLength(2);
  });
  test('a rare topic counts for more than a common one', () => {
    const near = closeness(topicsOf('space sea'), ['space', 'sea', 'sea', 'sea', 'film']);
    expect(near.get('space')).toBeGreaterThan(near.get('sea'));
    expect(near.get('film')).toBe(0);
  });
});

describe('the pages', () => {
  const off = FEEDS.find((f) => f.offHome === true);
  const on = FEEDS.find((f) => !f.offHome);
  const video = (id, feed, more = {}) => ({ src: 'peertube', host: 'tube.example.org', id, title: `Film ${id}`, channel: 'C', topics: feed.topics, feed: feed.key, published: '2026-12-01T00:00:00Z', thumbnail: null, ...more });

  test('what can be chosen is the picks and what is for the home page', () => {
    const list = yours([video('a', on), ...(off ? [video('b', off)] : [])], NOW);
    expect(list).toHaveLength(PICKS.length + 1);
    expect(list.some((v) => v.id === 'b')).toBe(false);
  });
  test('/cards has every card once, the same for everybody', async () => {
    const res = await get('/cards');
    const body = await res.text();
    expect(body.match(/data-key="/g)).toHaveLength(PICKS.length);
    expect(body).toContain('data-flisk-event="because_you_watched"');
    expect(body).toBe(await (await get('/cards')).text());
    expect(await Bun.file(new URL('../public/robots.txt', import.meta.url)).text()).toContain('Disallow: /cards');
  });
  test('the home page has the row empty and hidden, and may show every picture it can get', async () => {
    const res = await get('/');
    const body = await htmlOf(res, expect);
    expect(body).toMatch(/<section class="rowsec" id="because" hidden>/);
    expect(body.match(/class="forget" hidden/g)).toHaveLength(2);
    const policy = res.headers.get('content-security-policy');
    expect(policy).toContain('script-src https://flisk.si https://flisk.sh https://videos.flisk.si/watched.js https://videos.flisk.si/saved.js https://videos.flisk.si/play.js;');
    const hosts = [...(await (await get('/cards')).text()).matchAll(/<img src="(https:\/\/[^/]+)/g)].map((m) => m[1]);
    expect(hosts.length).toBeGreaterThan(0);
    for (const h of new Set(hosts)) expect(policy).toContain(h);
  });
  test('a watch page says which video it is, with the title as text', async () => {
    const pick = PICKS.find((p) => p.src === 'vimeo');
    const first = await get(`/watch?src=vimeo&id=${pick.id}`);
    const res = await get(first.headers.get('location'));
    const body = await htmlOf(res, expect);
    expect(body).toContain(`data-key="vimeo/${pick.id}"`);
    expect(body).toContain(`data-topics="${pick.topics}"`);
    expect(res.headers.get('content-security-policy')).toContain('https://videos.flisk.si/watched.js ');
  });
  test('a video whose source does not answer has no title to remember, not the stand-in on the page', async () => {
    const id = '11111111-2222-4333-8444-555555555555';
    const body = await htmlOf(await get(`/watch/peertube/video/tube.example.org/${id}`), expect);
    expect(body).toContain('<h1>Video on tube.example.org</h1>');
    expect(body).toContain(`data-key="peertube/${id}" data-title="" data-topics=""`);
  });
  test('a page without cards gets no script, and a bad address cannot widen the policy', async () => {
    expect((await get('/nothing-here')).headers.get('content-security-policy')).toContain('script-src https://flisk.si https://flisk.sh;');
    for (const script of ["'unsafe-inline'", 'https://x.example/a.js; img-src *', 'https://x.example/', '*']) expect(csp({ scripts: [script] })).toContain('script-src https://flisk.si https://flisk.sh;');
  });
});
