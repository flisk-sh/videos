import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { homeFeeds, spread, popularUrl, archiveUrl, HOME_SECONDS, CLASSICS, UA } from '../src/sources.js';
import { homePage, TOPICS } from '../src/page.js';
import { SEPIA, ARCHIVE, fakeFetch, fakeCache, htmlOf, expectEscapedTitles } from './fakes.js';

const run = (path = '/', fetch = fakeFetch(), init, cache = null) => handle(new Request(`https://videos.flisk.si${path}`, init), {}, { fetch, cache });
const down = () => new Response('boom', { status: 500 });
const imgSrc = (res) => /img-src ([^;]*);/.exec(res.headers.get('content-security-policy'))[1];

// Twelve distinct videos per source, so a row can be full.
const manySepia = () => Response.json({ total: 30, data: Array.from({ length: 16 }, (_, i) => ({ uuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Popular ${i}`, duration: 120, views: 100 - i, publishedAt: '2026-11-01T00:00:00Z', thumbnailUrl: 'https://sepiasearch.org/images-proxy/p', channel: { displayName: `Chan ${i}`, host: 'tube.example.org' } })) });
const manyArchive = () => Response.json({ response: { numFound: 99, docs: Array.from({ length: 14 }, (_, i) => ({ identifier: `classic-${i}`, title: `Classic ${i}`, creator: 'Someone', date: '1930-01-01T00:00:00Z', downloads: 1000 - i, runtime: '00:10:00' })) } });

describe('Flisk analytics snippet', () => {
  test('every HTML page has the snippet in <head>, and the CSP allows flisk.sh', async () => {
    const snippet = '<script defer data-domain="videos.flisk.si" src="https://flisk.sh/a.js"></script>';
    const home = await (await run('/')).text();
    const head = home.slice(0, home.indexOf('</head>'));
    expect(head).toContain(snippet);
    const res = await run('/');
    expect(res.headers.get('content-security-policy')).toContain('script-src https://flisk.si https://flisk.sh');
    expect(res.headers.get('content-security-policy')).toContain('connect-src \'self\' https://analytics.flisk.si https://flisk.sh');
  });
});

describe('home page', () => {
  test('topic chips, both rows from fixtures, how it works, and the usual home basics', async () => {
    const r = await run('/');
    const h = await htmlOf(r, expect);
    expect(h).toContain('name="q"');
    expect(h).toContain('YouTube API Services');
    expect(h).toContain('https://flisk.si/assets/bar.js');
    expect(h).toContain('https://flisk.si/assets/footer.js');
    expect(r.headers.get('content-security-policy')).toContain("frame-src 'none'");
    for (const t of TOPICS) expect(h).toContain(`<a class="chip" href="/search/${t.toLowerCase()}">${t}</a>`);
    expect(TOPICS).toEqual(['Science', 'Nature', 'Space', 'History', 'Music', 'Documentary', 'Education', 'Technology', 'Art', 'Cooking', 'Sport', 'Travel']);
    expect(h).toContain('Popular on PeerTube');
    expect(h).toContain('Classic films and shorts');
    expect(h).toContain('href="/watch/peertube/short-clip/tube.example.org/11111111-2222-4333-8444-555555555555"');
    expect(h).toContain('href="/watch/archive/ljubljana-film/ljubljana-film"');
    expect(h).toContain('src="https://archive.org/services/img/ljubljana-film"');
    expect(h).toContain('src="https://sepiasearch.org/images-proxy/x/y"');
    // how it works: sources with links, the search engine settings, the API example
    expect(h).toContain('How it works');
    for (const link of ['https://sepiasearch.org', 'https://joinpeertube.org', 'https://archive.org/details/movies']) expect(h).toContain(`href="${link}"`);
    expect(h).toContain('<code>flisk videos</code>');
    expect(h).toContain('<code>v</code>');
    expect(h).toContain('<code>https://videos.flisk.si/?q=%s</code>');
    expect(h).toContain('<pre><code>curl &#39;https://videos.flisk.si/api/search?q=ljubljana&#39;</code></pre>');
  });
  test('"Surprise me" is a search for one of the topics', async () => {
    const h = await (await run('/')).text();
    const m = /<a href="\/search\/([a-z]+)">Surprise me<\/a>/.exec(h);
    expect(TOPICS.map((t) => t.toLowerCase())).toContain(m[1]);
    for (const [random, topic] of [[() => 0, 'science'], [() => 0.999, 'travel']]) expect(homePage({ random })).toContain(`<a href="/search/${topic}">Surprise me</a>`);
  });
  test('remote text in titles and channels is escaped', async () => {
    const h = await (await run('/')).text();
    expectEscapedTitles(h, expect);
    const evil = fakeFetch({ sepia: () => Response.json({ data: [{ uuid: '11111111-2222-4333-8444-555555555555', name: '"><script>alert(1)</script>', channel: { displayName: '<img src=x onerror=1>', host: 'tube.example.org' } }] }) });
    const e = await (await run('/', evil)).text();
    expect(e).not.toContain('<script>alert(1)');
    expect(e).not.toContain('<img src=x');
    expect(e).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  test('the home view makes exactly two upstream requests, one per source, in parallel, with the descriptive user-agent', async () => {
    const f = fakeFetch();
    await run('/', f);
    expect(f.calls).toHaveLength(2);
    expect(f.calls.map((c) => new URL(c.url).host).sort()).toEqual(['archive.org', 'sepiasearch.org']);
    for (const c of f.calls) expect(c.init.headers['user-agent']).toBe(UA);
    // parallel: the second request starts before the first one has answered
    let open = 0, most = 0;
    const slow = fakeFetch({ over: () => { open++; most = Math.max(most, open); return new Promise((res) => setTimeout(() => { open--; res(null); }, 5)).then(() => undefined); } });
    await run('/', slow);
    expect(most).toBe(2);
  });
  test('the request URLs: most viewed of the last 30 days from SepiaSearch, the curated collections by downloads from the Archive', async () => {
    const f = fakeFetch();
    const now = Date.parse('2026-11-29T15:30:00Z');
    await homeFeeds({ fetch: f, cache: null, now: () => now });
    const sepia = new URL(f.calls.find((c) => c.url.includes('sepiasearch')).url);
    expect([sepia.searchParams.get('sort'), sepia.searchParams.get('startDate'), sepia.searchParams.get('nsfw'), sepia.searchParams.get('durationMin')]).toEqual(['-views', '2026-10-30T00:00:00.000Z', 'false', '60']);
    expect(sepia.searchParams.get('search')).toBeTruthy(); // SepiaSearch refuses an empty search
    expect(Number(sepia.searchParams.get('count'))).toBeGreaterThanOrEqual(12);
    expect(Number(new URL(f.calls.find((c) => c.url.includes('archive.org')).url).searchParams.get('rows'))).toBeGreaterThanOrEqual(12);
    const ia = new URL(f.calls.find((c) => c.url.includes('archive.org')).url);
    expect(ia.searchParams.get('q')).toBe('collection:(feature_films OR prelinger) AND mediatype:movies');
    expect(ia.searchParams.get('q')).toBe(CLASSICS.query);
    expect(ia.searchParams.getAll('sort[]')).toEqual(['downloads desc']);
    expect(ia.searchParams.get('output')).toBe('json');
    expect(popularUrl({ since: '2026-01-01T00:00:00.000Z', per: 3 })).toContain('startDate=2026-01-01T00%3A00%3A00.000Z');
    expect(archiveUrl({ query: 'x', page: 1, per: 5 })).not.toContain('sort'); // search pages keep their order
  });
  test('each row shows at most 12 cards', async () => {
    const h = await (await run('/', fakeFetch({ sepia: manySepia, archive: manyArchive }))).text();
    expect((h.match(/href="\/watch\/peertube/g) || []).length).toBe(24); // two links per card
    expect((h.match(/href="\/watch\/archive\/Classic/gi) || []).length).toBe(24);
    expect(h).toContain('Popular 11');
    expect(h).not.toContain('Popular 12');
    expect(h).toContain('Classic 11');
    expect(h).not.toContain('Classic 12');
  });
});

describe('spread', () => {
  const mk = (i, channel) => ({ id: `v${i}`, host: 'h.example.org', channel });
  test('keeps the order, takes at most two per channel first, and tops up a short list with what it skipped', () => {
    const items = [mk(1, 'A'), mk(2, 'A'), mk(3, 'A'), mk(4, 'B'), mk(5, 'A'), mk(6, 'C')];
    expect(spread(items, 4).map((r) => r.id)).toEqual(['v1', 'v2', 'v4', 'v6']);
    expect(spread(items, 5).map((r) => r.id)).toEqual(['v1', 'v2', 'v3', 'v4', 'v6']); // v3 tops it up, order kept
    expect(spread(items, 12).map((r) => r.id)).toEqual(['v1', 'v2', 'v3', 'v4', 'v5', 'v6']);
    expect(spread([], 12)).toEqual([]);
  });
  test('the other channels still make the row when one uploader has a whole series', async () => {
    const series = Response.json({ data: [...Array.from({ length: 10 }, (_, i) => ({ uuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Series ${i}`, channel: { displayName: 'Space', host: 'tube.example.org' } })), ...Array.from({ length: 3 }, (_, i) => ({ uuid: `bbbbbbbb-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `Other ${i}`, channel: { displayName: `Chan ${i}`, host: 'tube.example.org' } }))] });
    const r = await homeFeeds({ fetch: fakeFetch({ sepia: () => series }), cache: null });
    expect(r.popular.map((x) => x.title)).toEqual(['Series 0', 'Series 1', 'Series 2', 'Series 3', 'Series 4', 'Series 5', 'Series 6', 'Series 7', 'Series 8', 'Other 0', 'Other 1', 'Other 2']);
  });
});

describe('home page when a source is down', () => {
  test('PeerTube down: the Archive row, the chips and the search box still render with 200', async () => {
    const r = await run('/', fakeFetch({ sepia: down }));
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).not.toContain('Popular on PeerTube');
    expect(h).toContain('Classic films and shorts');
    expect(h).toContain('Ljubljana film');
    expect(h).toContain('name="q"');
    expect(h).toContain('href="/search/science"');
    expect(imgSrc(r)).toBe("'self' data: https://flisk.si https://archive.org https://i.vimeocdn.com");
    expect(r.headers.get('cache-control')).toBe('no-store'); // an incomplete home is not kept by browsers either
  });
  test('the Archive down: the PeerTube row and the chips still render', async () => {
    for (const archive of [down, () => new Response('<html>', { status: 200 }), () => { throw new Error('network'); }]) {
      const r = await run('/', fakeFetch({ archive }));
      expect(r.status).toBe(200);
      const h = await r.text();
      expect(h).toContain('Popular on PeerTube');
      expect(h).not.toContain('Classic films and shorts');
      expect(h).toContain('Short clip');
      expect(h).toContain('href="/search/nature"');
      expect(imgSrc(r)).toBe("'self' data: https://flisk.si https://archive.org https://i.vimeocdn.com https://sepiasearch.org");
    }
  });
  test('both down: 200, the search box, the chips, how it works and our own picks, but no live rows', async () => {
    const r = await run('/', fakeFetch({ sepia: down, archive: down }));
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('name="q"');
    for (const t of TOPICS) expect(h).toContain(`href="/search/${t.toLowerCase()}"`);
    expect(h).toContain('How it works');
    expect(h).toContain('New documentaries');
    expect(h).not.toContain('Popular on PeerTube');
    expect(h).not.toContain('Classic films and shorts');
    expect(imgSrc(r)).toBe("'self' data: https://flisk.si https://archive.org https://i.vimeocdn.com");
    const thrown = fakeFetch({ over: () => { throw new Error('network'); } });
    expect((await run('/', thrown)).status).toBe(200);
  });
  test('a source that answers with an empty list leaves its row out', async () => {
    const h = await (await run('/', fakeFetch({ sepia: () => Response.json({ data: [] }) }))).text();
    expect(h).not.toContain('Popular on PeerTube');
    expect(h).toContain('Classic films and shorts');
  });
});

describe('home cache and CSP', () => {
  test('the finished home data is cached for 15 minutes: the second view makes no requests', async () => {
    const cache = fakeCache();
    const f = fakeFetch();
    const first = await (await run('/', f, undefined, cache)).text();
    expect(f.calls).toHaveLength(2);
    expect(cache.store.size).toBe(1);
    const [stored] = cache.store.values();
    expect(stored.headers.get('cache-control')).toBe(`public, max-age=${HOME_SECONDS}`);
    expect(HOME_SECONDS).toBe(900);
    const second = await (await run('/', f, undefined, cache)).text();
    expect(f.calls).toHaveLength(2);
    expect(second.replace(/<a href="[^"]*">Surprise me/, '')).toBe(first.replace(/<a href="[^"]*">Surprise me/, ''));
  });
  test('an incomplete home is not cached, so the next view tries again', async () => {
    const cache = fakeCache();
    const f = fakeFetch({ sepia: down });
    await run('/', f, undefined, cache);
    expect(cache.store.size).toBe(0);
    const g = fakeFetch();
    const h = await (await run('/', g, undefined, cache)).text();
    expect(h).toContain('Popular on PeerTube');
    expect(cache.store.size).toBe(1);
  });
  test('a cache that throws or holds garbage never breaks the home', async () => {
    const broken = { match: async () => { throw new Error('x'); }, put: async () => { throw new Error('x'); } };
    expect((await run('/', fakeFetch(), undefined, broken)).status).toBe(200);
    const garbage = { match: async () => new Response('not json'), put: async () => {} };
    expect((await run('/', fakeFetch(), undefined, garbage)).status).toBe(200);
    const odd = { match: async () => Response.json({ popular: 'x', classics: { a: 1 } }), put: async () => {} };
    const r = await run('/', fakeFetch(), undefined, odd);
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).not.toContain('Popular on PeerTube');
    expect(h).not.toContain('Classic films and shorts');
  });
  test('every page kind loads Flisk Sans from flisk.si and the CSP allows exactly that: no old font host, no font files here', async () => {
    const LINK = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
    const pages = ['/', '/search/ljubljana', '/watch/peertube/video/tube.example.org/11111111-2222-4333-8444-555555555555', '/watch?src=bad'];
    for (const path of pages) {
      const r = await run(path);
      const html = await r.text();
      const policy = r.headers.get('content-security-policy');
      expect(html, path).toContain(LINK);
      expect(html, path).toContain("'Flisk Sans'");
      expect(policy, path).toContain("style-src 'self' 'unsafe-inline' https://flisk.si;");
      expect(policy, path).toContain('font-src https://raw.githubusercontent.com;');
      for (const h of ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com', 'fonts/fonts-', 'geist']) {
        expect(html.toLowerCase(), path).not.toContain(h);
        expect(policy, path).not.toContain(h);
      }
    }
    expect(await Bun.file(new URL('../public/fonts', import.meta.url)).exists()).toBe(false);
    expect(await Bun.file(new URL('../PRIVACY.md', import.meta.url)).text()).toContain('Flisk Sans');
  });
  test('img-src lists exactly the thumbnail hosts on the page, never https: in general, and the rest of the policy is unchanged', async () => {
    const r = await run('/');
    expect(imgSrc(r)).toBe("'self' data: https://flisk.si https://archive.org https://i.vimeocdn.com https://sepiasearch.org");
    expect(imgSrc(r)).not.toMatch(/\shttps:(\s|$)/);
    const hosts = [...(await r.clone().text()).matchAll(/<img src="https:\/\/([^/"]+)\//g)].map((m) => m[1]);
    expect([...new Set(hosts)].sort()).toEqual(['archive.org', 'i.vimeocdn.com', 'sepiasearch.org']);
    const policy = r.headers.get('content-security-policy');
    for (const part of ["default-src 'none'", "style-src 'self' 'unsafe-inline' https://flisk.si", 'font-src https://raw.githubusercontent.com', 'script-src https://flisk.si https://flisk.sh', "connect-src 'self' https://analytics.flisk.si https://flisk.sh", "frame-src 'none'", "form-action 'self'", "frame-ancestors 'self' https://analytics.flisk.si", "base-uri 'none'"]) expect(policy).toContain(part);
    expect(policy).not.toContain("frame-ancestors 'none'");
    // a thumbnail on another host makes that host appear, and only that host
    const other = fakeFetch({ sepia: () => Response.json({ data: [{ uuid: '11111111-2222-4333-8444-555555555555', name: 'x', thumbnailUrl: 'https://thumbs.example.org/a.jpg', channel: { host: 'tube.example.org' } }] }), archive: () => Response.json({ response: { docs: [] } }) });
    expect(imgSrc(await run('/', other))).toBe("'self' data: https://flisk.si https://archive.org https://i.vimeocdn.com https://thumbs.example.org");
  });
  test('the home is not cached by browsers longer than five minutes, and the search page behaves as before', async () => {
    expect((await run('/')).headers.get('cache-control')).toBe('public, max-age=300');
    expect((await run('/search/ljubljana')).headers.get('cache-control')).toBe('no-store');
  });
});

describe('home methods', () => {
  test('HEAD has the GET headers and no body, POST is 405 and makes no requests', async () => {
    const get = await run('/');
    const head = await run('/', fakeFetch(), { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    expect(head.headers.get('content-security-policy')).toBe(get.headers.get('content-security-policy'));
    expect(head.headers.get('content-type')).toBe(get.headers.get('content-type'));
    const f = fakeFetch();
    const post = await run('/', f, { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET, HEAD');
    expect(f.calls).toHaveLength(0);
  });
  test('a search (?q=) is not the home: no home requests, the usual two search requests', async () => {
    const f = fakeFetch();
    const h = await (await run('/search/ljubljana', f)).text();
    expect(f.calls).toHaveLength(2);
    expect(h).not.toContain('How it works');
    expect(SEPIA.data.length + ARCHIVE.response.docs.length).toBeGreaterThan(0);
  });
});
