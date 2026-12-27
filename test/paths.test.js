import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { slug, watchPath, searchPath, parseSearchPath, parseWatchPath } from '../src/paths.js';
import { PICKS } from '../src/picks.js';
import { fakeFetch, PEERTUBE_VIDEO } from './fakes.js';

const UUID = 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f';
const run = (path, fetch = fakeFetch({ peertube: () => Response.json(PEERTUBE_VIDEO) })) => handle(new Request(`https://videos.flisk.si${path}`), {}, { fetch, cache: null });
// What Flisk Analytics keeps of an address: the path, its first 200 characters.
const counted = (address) => new URL(address, 'https://videos.flisk.si').pathname.slice(0, 200);
const FILM = '/watch/archive/n1slv-september-29-2025/N1SLV_20250929_040000';
const TUBE = `/watch/peertube/a-script-alert-1-script-video/tilvids.com/${UUID}`;

describe('slug', () => {
  test('is the title in lowercase words; accents go, other alphabets stay, nothing usable is "video"', () => {
    expect(slug('From the Ground Up (1954)')).toBe('from-the-ground-up-1954');
    expect(slug("Größe & Café: it's Žižek")).toBe('grosse-cafe-its-zizek');
    expect(slug('Київ 2024')).toBe('київ-2024');
    for (const t of ['', null, undefined, '!!! ... /']) expect(slug(t)).toBe('video');
  });
  test('stays short enough that the id after it is inside the 200 characters analytics keeps', () => {
    for (const t of ['word '.repeat(60), 'x'.repeat(200), 'документальний фільм про космос і людей', '宇宙'.repeat(100), '🎬'.repeat(100)]) {
      expect(encodeURIComponent(slug(t)).length).toBeLessThanOrEqual(80);
      expect(counted(watchPath({ src: 'peertube', title: t, host: 'a-long-host-name.video.example.org', id: UUID }))).toEndWith(UUID);
      expect(counted(watchPath({ src: 'archive', title: t, id: 'x'.repeat(100) }))).toEndWith('x'.repeat(100));
    }
  });
});

describe('addresses survive a round trip', () => {
  test('watch, with or without the title', () => {
    expect(parseWatchPath(FILM)).toEqual({ src: 'archive', host: null, id: 'N1SLV_20250929_040000' });
    expect(parseWatchPath('/watch/archive/FromtheG1954')).toEqual({ src: 'archive', host: null, id: 'FromtheG1954' });
    expect(parseWatchPath(TUBE)).toEqual({ src: 'peertube', host: 'tilvids.com', id: UUID });
    expect(parseWatchPath(`/watch/peertube/tilvids.com/${UUID}`)).toEqual({ src: 'peertube', host: 'tilvids.com', id: UUID });
  });
  test('search, with every kind of character, filter names as words, and the filters', () => {
    for (const q of ['world war', 'a/b', 'a/..', 'c++', '100%', '?q=#x', 'short', 'page-2', 'archive', "l'été", 'žaba', '宇宙', 'a\\b', '%2e%2e', '"><script>', 'news/short', "!'()*~|^`{}[]@:;,=&$"]) {
      for (const f of [{ src: 'all', dur: null, page: 1 }, { src: 'archive', dur: 'long', page: 3 }]) {
        const { pathname } = new URL(searchPath({ q, ...f }), 'https://videos.flisk.si');
        expect(pathname).toBe(searchPath({ q, ...f })); // a browser does not rewrite it, so it cannot redirect to itself
        expect(parseSearchPath(pathname)).toEqual({ q, ...f });
      }
    }
    expect(searchPath({ q: 'World War', src: 'archive', dur: 'long', page: 2 })).toBe('/search/world+war/archive/long/page-2');
    expect([searchPath(), searchPath({ q: ' ' }), searchPath({ q: '..' })]).toEqual(['/', '/', '/?q=..']);
  });
});

describe('old, typed and changed addresses redirect once to the address analytics can count', () => {
  const cases = [
    ['/watch?src=archive&id=N1SLV_20250929_040000', FILM],
    [`/watch?src=peertube&host=tilvids.com&id=${UUID}`, TUBE],
    ['/watch?src=archive&id=N1SLV_20250929_040000&utm_source=x', `${FILM}?utm_source=x`],
    ['/watch/archive/N1SLV_20250929_040000', FILM],
    ['/watch/archive/another-title/N1SLV_20250929_040000?utm_source=x', `${FILM}?utm_source=x`],
    ['/?q=World%20War', '/search/world+war'],
    ['/?q=x&src=archive&dur=long&page=2&utm_source=hn', '/search/x/archive/long/page-2?utm_source=hn'],
    ['/?q=x&src=tiktok&dur=constructor&page=abc', '/search/x'],
    ['/search?q=c%2B%2B&src=peertube', '/search/c%2B%2B/peertube'],
    ['/search/World%20War/', '/search/world+war'],
    ['/search/a/b/page-1', '/search/a+b'],
    [`/?q=${'a'.repeat(5000)}%0A%00b`, `/search/${'a'.repeat(200)}`],
    ['/?q=a%0A%00%09b', '/search/a+b'],
    ['/search', '/'],
    ['/search/', '/'],
    ['/search/%E0%A4%A', '/'],
  ];
  for (const [from, to] of cases) {
    test(from.slice(0, 80), async () => {
      const r = await run(from);
      expect([r.status, r.headers.get('location'), r.headers.get('cache-control')]).toEqual([302, to, 'no-store']);
      expect((await run(to)).status).toBe(200);
    });
  }
  test('a source that does not answer: no redirect to an address without a title, and our own films still open', async () => {
    const down = fakeFetch({ archive: () => new Response('', { status: 503 }) });
    expect((await run('/watch?src=archive&id=abc', down)).status).toBe(503);
    expect((await run('/watch/archive/video/abc', down)).status).toBe(503);
    expect((await run(watchPath(PICKS[0]), down)).status).toBe(200);
  });
  test('"." and ".." cannot be a path, so they are answered where they are', async () => {
    for (const q of ['.', '..']) expect((await run(`/?q=${q}`)).status).toBe(200);
  });
});

test('no page links to an address with a query', async () => {
  for (const path of ['/', '/search/ljubljana', '/search/ljubljana/archive/short', FILM, TUBE]) {
    const h = await (await run(path)).text();
    expect(h.match(/(?:href|action)="\/[^"]*\?[^"]*"/g)).toBeNull();
  }
});
