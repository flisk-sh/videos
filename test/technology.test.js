// Technology: talks from media.ccc.de and AI Engineer, the narrower pages and the order "Popular" (docs/adr/0020 to 0022).
import { describe, expect, test } from 'bun:test';
import { collect, collectDue, LIMITS } from '../scripts/collect.js';
import { playerWorks } from '../scripts/check.js';
import { latestPage, LATEST_PAGE_SIZE, parseCatalogue } from '../src/catalogue.js';
import { FEEDS, laneOf } from '../src/feeds.js';
import { handle } from '../src/index.js';
import { parseLatestPath } from '../src/paths.js';
import { isAbout } from '../src/subjects.js';
import { fakeFetch } from './fakes.js';

const NOW = Date.parse('2026-12-26T10:00:00Z');
const HOUR = 3600000;
const [CONGRESS, QUBES, AIE] = ['ccc-congress', 'ccc-qubes', 'ai-engineer'].map((key) => FEEDS.find((f) => f.key === key));
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const talk = (conference, n, more = {}) => ({ slug: `${conference}-${n}`, title: `Talk ${n} of ${conference}`, original_language: 'eng', duration: 1800, view_count: n, release_date: '2026-02-03T00:00:00.000+01:00', poster_url: `https://static.media.ccc.de/${conference}/${n}.jpg`, description: 'About', conference_title: conference.toUpperCase(), conference_url: `https://api.media.ccc.de/public/conferences/${conference}`, ...more });
const film = (n, more = {}) => ({ videoId: `aie${String(n).padStart(8, '0')}`, title: `Film ${String(n).padStart(4, '0')}`, event: 'AI Engineer New York 2026', durationMs: 1200500, topics: [], url: `https://ai.engineer/talks/aie-${n}`, summary: 'long', ...more });

// `conferences`: { name: [talks] }, `recent`: the talks in the list of the newest, `films`: AI Engineer's list.
function world({ conferences = {}, recent = [], films = [], version = 'v1', down = () => false } = {}) {
  const w = { conferences, recent, films, version, down, calls: [] };
  w.fetch = async (url) => {
    w.calls.push(String(url));
    if (w.down(String(url))) return new Response('', { status: 503 });
    const path = String(url).replace('https://api.media.ccc.de/public/', '').replace('https://ai.engineer/api/data/', '');
    if (path === 'events/recent?page=1') return Response.json({ events: w.recent });
    if (path === 'conferences') return Response.json({ conferences: Object.entries(w.conferences).map(([acronym, events]) => ({ acronym, event_last_released_at: events[0]?.release_date ?? null })) });
    if (path === 'status') return Response.json({ corpusVersion: w.version });
    if (path === 'talks?format=json') return Response.json({ ...w.films });
    const events = w.conferences[path.replace('conferences/', '')];
    return events ? Response.json({ events }) : new Response('', { status: 404 });
  };
  return w;
}
const run = (w, before, { feeds = [CONGRESS, QUBES], now = NOW } = {}) => collect({ ...before, feeds, now, fetch: w.fetch });
const titles = (r) => r.catalogue.videos.map((v) => v.title);

describe('media.ccc.de', () => {
  test('the most watched talks of a conference first, English only, and the catalogue gets a place and no number', async () => {
    const w = world({ conferences: { '39c3': [...range(1, 40).map((n) => talk('39c3', n)), talk('39c3', 99, { original_language: 'deu' }), talk('39c3', 98, { original_language: 'eng-deu' })], '38c3': [talk('38c3', 1, { release_date: '2025-01-02T00:00:00Z' })], x39c3: [talk('x39c3', 5)] } });
    const r = await run(w);
    const best = r.catalogue.videos.toSorted((a, b) => a.place - b.place);
    expect(best.slice(0, 3).map((v) => [v.id, v.place])).toEqual([['39c3-98', 1], ['39c3-39', 2], ['39c3-38', 3]]);
    expect(best[0]).toMatchObject({ src: 'ccc', host: 'media.ccc.de', feed: 'ccc-congress', channel: '39C3', conference: '39c3' });
    expect(titles(r).some((t) => /38c3|x39c3|Talk 99/.test(t))).toBe(false);
    expect(JSON.stringify(r.catalogue)).not.toContain('count');
    expect(r.state.counts['39c3-39']).toBe(39);
  });

  test('every talk of a big conference comes in, also when the list of the newest is too short for it', async () => {
    const w = world();
    let r = await run(w);
    const all = range(1, 40).map((n) => talk('40c3', n, { release_date: '2026-12-27T00:00:00.000+01:00' }));
    w.conferences = { '40c3': all };
    w.recent = all.slice(-15);
    for (let h = 1; h < 8; h++) r = await run(w, r, { now: NOW + (24 + h) * HOUR });
    expect(titles(r)).toHaveLength(39);
  });

  test('none is lost when the conference leaves the list of the newest, and another one of the same kind is not overlooked', async () => {
    const w = world();
    let r = await run(w);
    const released = { release_date: '2026-12-27T00:00:00.000+01:00' };
    w.conferences = { '40c3': range(1, 121).map((n) => talk('40c3', n, released)) };
    w.recent = [...w.conferences['40c3'].slice(-30), talk('39c3', 1, released)];
    r = await run(w, r, { now: NOW + 25 * HOUR });
    w.recent = w.recent.slice(-1);
    for (let h = 1; h < 15; h++) r = await run(w, r, { now: NOW + (25 + h) * HOUR });
    expect(titles(r)).toHaveLength(121);
    expect(r.state.open).toEqual({});
  });

  test('a conference that does not answer does not hold up the check of the others', async () => {
    const w = world({ conferences: { '39c3': [talk('39c3', 1), talk('39c3', 2)], qubesos26: [talk('qubesos26', 1), talk('qubesos26', 2)] } });
    let r = await run(w);
    w.down = (u) => u.endsWith('/39c3');
    w.conferences.qubesos26.pop();
    for (let h = 0; h < 48; h += 5) r = await run(w, r, { now: NOW + (24 + h) * HOUR });
    expect(titles(r).sort()).toEqual(['Talk 1 of 39c3', 'Talk 1 of qubesos26', 'Talk 2 of 39c3']);
  });

  test('the views are read again, and a talk that is gone leaves after two checks', async () => {
    const w = world({ conferences: { qubesos26: [talk('qubesos26', 1), talk('qubesos26', 2), talk('qubesos26', 3)] } });
    let r = await run(w);
    w.calls.length = 0;
    r = await run(w, r, { now: NOW + HOUR });
    expect(w.calls.filter((u) => u.includes('/conferences/'))).toEqual([]); // once a day is enough
    w.conferences.qubesos26 = [talk('qubesos26', 1, { view_count: 500 }), talk('qubesos26', 3)];
    r = await run(w, r, { now: NOW + 24 * HOUR });
    expect(r.catalogue.videos.find((v) => v.place === 1).id).toBe('qubesos26-1');
    expect(titles(r)).toHaveLength(3);
    r = await run(w, r, { now: NOW + 48 * HOUR });
    expect(titles(r).sort()).toEqual(['Talk 1 of qubesos26', 'Talk 3 of qubesos26']);
    w.down = () => true;
    r = await run(w, r, { now: NOW + 72 * HOUR });
    expect([titles(r).length, r.report.failed.length]).toEqual([2, 2]);
  });

  test('the daily check of the player', async () => {
    const answer = (body, init) => async (url) => { expect(url).toBe('https://media.ccc.de/v/39c3-1/oembed'); return new Response(body, init); };
    const works = (body, init) => playerWorks({ src: 'ccc', id: '39c3-1' }, answer(body, init));
    expect(await works('<video controls>')).toBe(true);
    expect(await works('<p>gone</p>')).toBe(false);
    expect(await works('<video>', { status: 404 })).toBe(false);
    expect(await works('<video>', { headers: { 'x-frame-options': 'SAMEORIGIN' } })).toBe(false);
    expect(await works('<video>', { headers: { 'content-security-policy': "frame-ancestors 'self'" } })).toBe(false);
  });
});

describe('AI Engineer', () => {
  const many = () => [film(900, { title: 'Zebra' }), film(901, { title: 'Yak', event: 'AI Engineer Europe 2026' }), film(902, { title: 'Xylophone' }), ...range(1, 300).map((n) => film(n))];
  const go = (w, before, hours = 0) => run(w, before, { feeds: [AIE], now: NOW + hours * HOUR });

  test('begins with a shelf, grows a little each run, and asks for the list only when it changed', async () => {
    const w = world({ films: many() });
    let r = await go(w);
    expect(titles(r)).toHaveLength(LIMITS.fromList.first);
    expect(titles(r)).toContain('Zebra');
    expect(r.catalogue.videos.find((v) => v.title === 'Zebra')).toEqual({ feed: 'ai-engineer', src: 'youtube', id: 'aie00000900', host: 'www.youtube.com', title: 'Zebra', channel: 'AI Engineer New York 2026', thumbnail: 'https://i.ytimg.com/vi/aie00000900/hqdefault.jpg', duration: 1201, published: '2026-10-12T00:00:00.000Z', topics: 'ai technology', text: '', page: 'aie-900', checked: new Date(NOW).toISOString(), place: 1 });
    r = await go(w, r, 1);
    expect(r.report.added).toHaveLength(LIMITS.fromList.later);
    expect(w.calls).toEqual(['https://ai.engineer/api/data/status', 'https://ai.engineer/api/data/talks?format=json']);
    for (let h = 2; h < 70; h++) r = await go(w, r, h);
    expect(titles(r)).toHaveLength(LIMITS.listSize);
    expect(w.calls.filter((u) => u.endsWith('format=json'))).toHaveLength(1);
    expect(w.calls.some((u) => /youtube|googleapis/.test(u))).toBe(false);
  });

  test('a talk that leaves the list leaves the site, and a broken answer changes nothing', async () => {
    const w = world({ films: many() });
    let r = await go(w);
    for (const [films, down] of [[[], false], [many(), true]]) {
      Object.assign(w, { films, version: `broken-${down}`, down: () => down });
      r = await go(w, r, 24);
      expect(r.report.failed).toEqual(['ai-engineer']);
      expect(titles(r)).toContain('Zebra');
    }
    Object.assign(w, { films: many().slice(1), version: 'v2', down: () => false });
    r = await go(w, r, 25);
    expect(titles(r)).not.toContain('Zebra');
  });

  test('a big new conference takes the place of old talks one for one, and does not empty the pages', async () => {
    const w = world({ films: many() });
    let r = await go(w);
    for (let h = 1; h < 60; h++) r = await go(w, r, h);
    Object.assign(w, { version: 'v2', films: [...w.films, ...range(1000, 1300).map((n) => film(n, { event: 'AI Engineer Europe 2027' }))] });
    r = await go(w, r, 90);
    expect([titles(r).length, r.report.added.length, r.report.removed]).toEqual([LIMITS.listSize, 5, 5]);
    for (let h = 1; h < 60; h++) r = await go(w, r, 90 + h);
    expect(r.catalogue.videos.filter((v) => v.channel === 'AI Engineer Europe 2027').length).toBeGreaterThan(200);
    expect(titles(r)).toHaveLength(LIMITS.listSize);
  });

  test('a talk that is no longer among the first of the list loses its place', async () => {
    const w = world({ films: many() });
    let r = await go(w);
    Object.assign(w, { version: 'v2', films: [...many().slice(3, 40).toReversed(), ...many().slice(0, 3)] });
    r = await go(w, r, 24);
    expect(r.catalogue.videos.find((v) => v.title === 'Zebra')).not.toHaveProperty('place');
    const places = r.catalogue.videos.filter((v) => v.place).map((v) => v.place);
    expect(new Set(places).size).toBe(places.length);
  });

  test('a conference without a date: old in the first list, and new when it appears later', async () => {
    const w = world({ films: [film(1), film(2, { event: 'AI Engineer Summit 2023' })] });
    let r = await go(w);
    expect(titles(r)).toEqual(['Film 0001']);
    Object.assign(w, { version: 'v2', films: [...w.films, film(3, { event: 'AI Engineer Europe 2027' })] });
    r = await go(w, r, 24);
    expect(titles(r)).toEqual(['Film 0003', 'Film 0001']);
    expect(r.catalogue.videos[0].published).toBe(new Date(NOW + 24 * HOUR).toISOString());
  });

  test('MCP and RAG have a page from the first run, with the talks that say so in their title first', async () => {
    const about = (from, slug) => range(from, from + 60).map((n) => film(n, { event: 'AI Engineer Europe 2026', topics: [{ slug }] }));
    const w = world({ films: [...many(), ...about(400, 'model-context-protocol'), ...about(500, 'rag-and-knowledge'), film(600, { title: 'The Future of MCP', event: 'AI Engineer Europe 2026' })] });
    let r = await go(w);
    const videos = parseCatalogue(r.catalogue);
    expect(videos.map((v) => v.title)).toContain('The Future of MCP');
    for (const part of ['mcp', 'rag']) expect(videos.filter((v) => isAbout(v, part)).length).toBeGreaterThanOrEqual(5);
    for (let h = 1; h < 60; h++) r = await go(w, r, h);
    expect(titles(r)).toHaveLength(LIMITS.listSize);
  });

  test('its topics become ours, and a list that is all sorted by title gives no talk a place', async () => {
    const w = world({ films: range(1, 40).map((n) => film(n, { topics: [{ slug: 'model-context-protocol' }, { slug: 'coding-agents' }, { slug: 'evals' }] })) });
    const r = await go(w);
    expect(r.catalogue.videos[0].topics).toBe('mcp agents ai technology');
    expect(r.catalogue.videos.some((v) => 'place' in v)).toBe(false);
  });

  test('a group that already has videos gets a shelf at its first run', async () => {
    const w = world({ films: many() });
    const old = { feed: 'linux-experiment', src: 'peertube', id: '00000000-0000-4000-8000-000000000001', host: 'tilvids.com', title: 'Linux', channel: 'T', thumbnail: '', duration: 900, published: '2026-12-01T00:00:00Z', topics: 't', text: '', checked: new Date(NOW).toISOString() };
    const linux = FEEDS.find((f) => f.key === 'linux-experiment');
    const r = await collectDue({ catalogue: { videos: [old] }, state: { ran: { science: new Date(NOW).toISOString() } }, feeds: [linux, AIE], now: NOW, fetch: w.fetch });
    expect(titles(r)).toHaveLength(1 + LIMITS.fromList.first);
  });
});

describe('the pages of Technology', () => {
  const v = (feed, n, published, more = {}) => ({ feed, src: feed === 'ai-engineer' ? 'youtube' : 'ccc', id: `${feed.slice(0, 3)}${String(n).padStart(8, '0')}`, host: feed === 'ai-engineer' ? 'www.youtube.com' : 'media.ccc.de', title: `${feed} ${n}`, channel: 'C', thumbnail: feed === 'ai-engineer' ? 'https://i.ytimg.com/vi/x/hqdefault.jpg' : 'https://static.media.ccc.de/x.jpg', duration: 900, published, topics: 'technology', text: '', ...more });
  const videos = [
    ...range(1, 9).map((n) => v('ai-engineer', n, '2026-11-10T00:00:00.000Z', { topics: `${n < 5 ? 'mcp ' : ''}ai technology`, page: `talk-${n}`, ...(n < 4 && { place: n }) })),
    ...range(1, 5).map((n) => v('ccc-congress', n, `2026-02-0${n}T00:00:00.000Z`, { place: 5 - n })),
    v('ccc-congress', 9, '2025-01-01T00:00:00.000Z', { place: 9 }),
  ];
  const all = parseCatalogue({ videos });
  const URL_ = 'https://raw.example.org/catalogue.json';
  const get = (path) => handle(new Request(`https://videos.flisk.si${path}`), { CATALOGUE_URL: URL_ }, { fetch: fakeFetch({ over: (u) => (u === URL_ ? Response.json({ videos }) : null) }), cache: null, now: () => NOW });
  const text = async (path) => (await get(path)).text();

  test('newest first, with at most two in a row from one source while another has something from the last year', () => {
    const { results } = latestPage(all, { group: 'technology', page: 1 }, NOW);
    expect(results).toHaveLength(all.length);
    expect(results.slice(0, 9).map((r) => laneOf(r).slice(0, 2)).join(' ')).toBe('ai ai cc ai ai cc ai ai cc');
    expect(results.at(-1).title).toBe('ccc-congress 9');
  });

  test('popular: the first of each source, then the second, and nothing older than a year or without a place', () => {
    const { results } = latestPage(all, { group: 'technology', popular: true, page: 1 }, NOW);
    expect(results.map((r) => r.title)).toEqual(['ai-engineer 1', 'ccc-congress 4', 'ai-engineer 2', 'ccc-congress 3', 'ai-engineer 3', 'ccc-congress 2', 'ccc-congress 1']);
  });

  test('a page is about its subject, and a subject or an order with too few videos has no button', async () => {
    const h = await text('/latest/technology/mcp');
    expect(h).toContain('<h1>MCP<small>newest first');
    expect(h.match(/<article/g)).toHaveLength(4);
    expect(h).toContain('class="pill on" aria-current="page" href="/latest/technology/mcp"');
    expect(h).not.toContain('/latest/technology/rag');
    expect(h).not.toContain('/latest/technology/mcp/popular');
    const popular = await text('/latest/technology/popular');
    expect(popular).toContain('Each site has its own order');
    expect(popular).toContain('href="/latest/technology"');
    expect(popular).not.toContain('Broken Orchestra');
    expect(await text('/latest/music')).not.toContain('Order');
  });

  test('the addresses, and what is not one', () => {
    expect(parseLatestPath('/latest/technology/ai/popular/page-2')).toEqual({ group: 'technology', about: 'ai', popular: true, page: 2 });
    expect(parseLatestPath('/latest/technology/popular')).toEqual({ group: 'technology', popular: true, page: 1 });
    for (const bad of ['/latest/popular', '/latest/music/popular', '/latest/music/ai', '/latest/technology/linux', '/latest/technology/constructor', '/latest/technology/popular/ai', '/latest/technology/ai/page-1']) expect([bad, parseLatestPath(bad)]).toEqual([bad, null]);
  });

  test('the home page has a chip for both, and allows the pictures of what somebody saved', async () => {
    const res = await get('/');
    const h = await res.text();
    expect(h).toContain('<a class="chip" href="/latest/technology">Technology</a><a class="chip" href="/latest/technology/ai">AI</a>');
    expect(h).not.toContain('/watch/youtube/'); // talks of AI Engineer are not for the home page
    expect(res.headers.get('content-security-policy')).toContain('https://i.ytimg.com');
  });

  test('a talk of media.ccc.de plays on our page only when it is in the catalogue', async () => {
    const res = await get('/watch/ccc/ccc-congress-1/ccc00000001');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain('frame-src https://media.ccc.de;');
    const h = await res.text();
    expect(h).toContain('src="https://media.ccc.de/v/ccc00000001/oembed"');
    expect(h).toContain('Open on media.ccc.de');
    expect((await get('/watch/ccc/x/another-talk')).status).toBe(404);
    expect((await get('/watch/ccc/x/..%2Fabout')).status).toBe(400);
  });

  test('a talk of AI Engineer links to its page there, and only to there', async () => {
    expect(await text('/watch/youtube/ai-engineer-1/ai-00000001')).toContain('href="https://ai.engineer/talks/talk-1"');
    for (const page of ['../evil', 'a/b', 'x?y', undefined, 7]) expect(parseCatalogue({ videos: [{ ...videos[0], page }] })[0].talk).toBe(null);
  });

  test('the search finds them, one source at a time too, and the API does not hand on the ones from YouTube', async () => {
    expect((await text('/search/mcp')).match(/<article/g)).toHaveLength(4);
    const h = await text('/search/technology/ccc');
    expect(h).toContain('/watch/ccc/');
    expect(h).not.toContain('/watch/youtube/');
    expect(await text('/api/search?q=technology')).not.toContain('"youtube"');
  });

  test('what a title is about', () => {
    const about = (title) => ['ai', 'agents', 'mcp', 'rag'].filter((p) => isAbout({ title, topics: 'security' }, p));
    expect(about('Agentic ProbLLMs: Exploiting AI Computer-Use and Coding Agents')).toEqual(['ai', 'agents']);
    expect(about('Qubes MCP Server')).toEqual(['ai', 'mcp']);
    expect(about('GraphRAG in Go')).toEqual(['ai', 'rag']);
    for (const other of ['North Korean agent looking for a job', 'A rag doll', 'Said and done', 'Asahi Linux']) expect([other, about(other)]).toEqual([other, []]);
  });

  test('a page holds a page', () => expect(latestPage(Array.from({ length: 70 }, (_, i) => ({ ...all[0], id: `x${i}` })), { group: 'technology', page: 1 }, NOW).results).toHaveLength(LATEST_PAGE_SIZE));
});
