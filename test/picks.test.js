import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { PICKS, pickRows, pickOfTheDay, searchPicks, findPick } from '../src/picks.js';
import { dropReposts, homeFeeds, searchVideos, PICKS_FIRST } from '../src/sources.js';
import { validHost, validId, httpsImage } from '../src/validate.js';
import { watchPath } from '../src/paths.js';
import { fakeFetch } from './fakes.js';

const run = (path, fetch = fakeFetch(), deps = {}) => handle(new Request(`https://videos.flisk.si${path}`), {}, { fetch, cache: null, ...deps });
const down = () => new Response('boom', { status: 500 });
const LISTEN = '1251800528';

describe('the catalogue', () => {
  test('every film is complete and valid, and is listed once', () => {
    expect(new Set(PICKS.map((p) => `${p.src}:${p.id}`)).size).toBe(PICKS.length);
    for (const p of PICKS) {
      expect([p.id, validId(p.src, p.id)]).toEqual([p.id, true]);
      expect(validHost(p.host)).toBe(true);
      expect(httpsImage(p.thumbnail)).toBe(p.thumbnail);
      expect(p.duration).toBeGreaterThan(300); // whole films, no trailers
      expect(Number.isNaN(Date.parse(p.published))).toBe(false);
      for (const k of ['title', 'channel', 'snippet', 'topics']) expect([p.id, k, p[k].trim() !== '']).toEqual([p.id, k, true]);
    }
  });
  test('the new row is newest first', () => {
    const dates = pickRows.find((r) => r.key === 'new').results.map((r) => r.published);
    expect(dates).toEqual([...dates].sort().reverse());
  });
});

describe('home page', () => {
  test('shows every film and one film of the day, and asks the sources nothing extra', async () => {
    const f = fakeFetch();
    const now = Date.parse('2026-12-25T10:00:00Z');
    const h = await (await run('/', f, { now: () => now })).text();
    expect(f.calls).toHaveLength(2);
    for (const p of PICKS) expect(h).toContain(`href="${watchPath(p)}"`);
    expect(h).toContain('Documentary of the day');
    expect(h).toContain(pickOfTheDay(now).thumbnail);
    expect(pickOfTheDay(now + 86400000).id).not.toBe(pickOfTheDay(now).id);
  });
  test('the same long film from several PeerTube servers is shown once; short videos are left alone', async () => {
    const at = (id, duration) => ({ id, duration });
    expect(dropReposts([at('a', 4674), at('b', 4674), at('c', 60), at('d', 60), at('e', null), at('f', null)]).map((r) => r.id)).toEqual(['a', 'c', 'd', 'e', 'f']);
    const copies = Array.from({ length: 5 }, (_, i) => ({ uuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Copy ${i}`, duration: 4674, channel: { displayName: `Chan ${i}`, host: 'tube.example.org' } }));
    const r = await homeFeeds({ fetch: fakeFetch({ sepia: () => Response.json({ data: copies }) }), cache: null });
    expect(r.popular.map((x) => x.title)).toEqual(['Copy 0']);
  });
});

describe('search', () => {
  test('matches whole words or their beginnings, without accents, in title, channel and topics', () => {
    expect(searchPicks('ramon').map((p) => p.title)).toEqual(['Ramón Who Speaks to Ghosts']);
    expect(searchPicks('polar bears').map((p) => p.title)).toEqual(['Nuisance Bear']);
    expect(searchPicks('nature documentary').length).toBe(searchPicks('nature').length);
    expect(searchPicks('documentary')).toHaveLength(PICKS.length);
    for (const q of ['', '?!', 'ljubljana']) expect(searchPicks(q)).toEqual([]);
  });
  test('picks lead page 1 of a search over everything, and only that page', async () => {
    const one = await searchVideos({ q: 'nature' }, { fetch: fakeFetch(), cache: null });
    const picks = one.results.filter((r) => r.src === 'vimeo');
    expect(picks.length).toBeGreaterThan(0);
    expect(picks.length).toBeLessThanOrEqual(PICKS_FIRST);
    expect(one.results.slice(0, picks.length)).toEqual(picks);
    expect(one.sources.vimeo).toBe('ok');
    const two = await searchVideos({ q: 'nature', page: 2 }, { fetch: fakeFetch(), cache: null });
    expect(two.results.some((r) => r.src === 'vimeo')).toBe(false);
  });
  test('src=vimeo searches only the picks, with paging and length, and makes no request', async () => {
    const f = fakeFetch();
    const j = await (await run('/api/search?q=documentary&src=vimeo', f)).json();
    expect(f.calls).toHaveLength(0);
    expect([j.results.length, j.hasMore]).toEqual([20, true]);
    const rest = await searchVideos({ q: 'documentary', src: 'vimeo', page: 2 }, { fetch: f });
    expect([rest.results.length, rest.hasMore]).toEqual([PICKS.length - 20, false]);
    const long = await searchVideos({ q: 'documentary', src: 'vimeo', dur: 'long' }, { fetch: f });
    expect(long.results.every((r) => r.duration > 1200)).toBe(true);
  });
  test('when both live sources are down, matching picks are still shown, and no match is still a failure', async () => {
    const f = () => fakeFetch({ sepia: down, archive: down });
    expect((await run('/api/search?q=nature', f())).status).toBe(200);
    expect((await run('/api/search?q=ljubljana', f())).status).toBe(502);
  });
  test('a film that the Archive also returns is listed once', async () => {
    const id = 'TheInternetsOwnBoyTheStoryOfAaronSwartz';
    const archive = () => Response.json({ response: { docs: [{ identifier: id, title: 'Same film' }] } });
    const r = await searchVideos({ q: 'aaron swartz' }, { fetch: fakeFetch({ archive }), cache: null });
    expect(r.results.filter((x) => x.id === id)).toHaveLength(1);
  });
});

describe('/watch', () => {
  test('a pick plays in the Vimeo player, sandboxed, and needs no request', async () => {
    const f = fakeFetch();
    const r = await run(`/watch/vimeo/listen/${LISTEN}`, f);
    expect(r.status).toBe(200);
    expect(f.calls).toHaveLength(0);
    expect(r.headers.get('content-security-policy')).toContain('frame-src https://player.vimeo.com;');
    const h = await r.text();
    expect(h).toContain(`<iframe src="https://player.vimeo.com/video/${LISTEN}?dnt=1"`);
    expect(h).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"');
    expect(h).toContain(`<h1>${findPick('vimeo', LISTEN).title}</h1>`);
    expect(h).toContain(`href="https://vimeo.com/${LISTEN}"`);
  });
  test('a Vimeo id that is not in the catalogue is 404, a malformed one is 400, and neither frames anything', async () => {
    for (const [id, status] of [['999999999', 404], ['12', 400], ['abc', 400], [`${LISTEN}/x`, 400], ['0123456789', 400]]) {
      const f = fakeFetch();
      const r = await run(`/watch?src=vimeo&id=${encodeURIComponent(id)}`, f);
      expect([id, r.status]).toEqual([id, status]);
      expect(f.calls).toHaveLength(0);
      expect(r.headers.get('content-security-policy')).toContain("frame-src 'none'");
    }
  });
});
