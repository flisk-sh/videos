import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { parsePeerTubeSearch, parseArchive, seconds, plain, interleave, searchVideos, UA } from '../src/sources.js';
import { fmtDuration, fmtViews, fmtDate } from '../src/page.js';
import { MAX_PAGE } from '../src/validate.js';
import { SERVERS, ARCHIVE, fakeFetch, fakeCache, htmlOf, expectEscapedTitles } from './fakes.js';
import { FEEDS } from '../src/feeds.js';
import { peertubeHosts, isTrustedHost, archiveOnly } from '../src/trusted.js';

// The films of the day change with the date, and so do the hosts in the policy: these tests have a day of their own.
const now = () => Date.parse('2026-12-27T12:00:00Z');
const run = (path, fetch = fakeFetch(), init, cache = null) => handle(new Request(`https://videos.flisk.si${path}`, init), {}, { fetch, cache, now });

const SEARCH = '/api/v1/search/videos';
const ALL = peertubeHosts().length + 1; // each trusted server and the Archive
// Servers that each answer with `n` videos, and the Archive with as many as it was asked for.
const fullPage = (n = 10) => fakeFetch({
  servers: (u) => Response.json({
    data: Array.from({ length: n }, (_, i) => ({
      uuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`,
      name: `Video ${i} of ${new URL(u).host}`,
      channel: { host: new URL(u).host },
    })),
  }),
  archive: (u) => Response.json({ response: { docs: Array.from({ length: +new URL(u).searchParams.get('rows') }, (_, i) => ({ identifier: `film-${i}`, title: `Film ${i}` })) } }),
});

describe('parsing the search of a PeerTube server', () => {
  test('a good answer becomes results; entries of another host, live and marked ones are dropped', () => {
    const out = parsePeerTubeSearch(SERVERS, 'tilvids.com');
    expect(out.map((r) => r.title)).toEqual(['Ljubljana <b>iGEM</b> 2006']);
    expect(out[0]).toMatchObject({
      id: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f',
      src: 'peertube',
      host: 'tilvids.com',
      channel: '2006 <i>Jamboree</i>',
      thumbnail: 'https://tilvids.com/thumbnails/abc/def',
      duration: 1071,
      views: 3,
      published: '2006-12-08T06:23:59.019Z',
      url: 'https://tilvids.com/videos/watch/ea93f187-4ac1-4d1a-acdb-5d9ff733563f',
    });
  });
  test('an empty answer is an empty list, not a failure', () => expect(parsePeerTubeSearch({ total: 0, data: [] }, 'a.example.org')).toEqual([]));
  test('malformed answers are null (a failure), never a throw', () => {
    for (const bad of [null, undefined, 'x', 42, {}, { data: 'no' }, { data: { a: 1 } }]) expect(parsePeerTubeSearch(bad, 'a.example.org')).toBeNull();
    expect(parsePeerTubeSearch({ data: [null, 5, 'x', {}, { uuid: 'nope', name: 'x', channel: { host: 'a.example.org' } }] }, 'a.example.org')).toEqual([]);
  });
  test('a thumbnail that is not a plain https image is dropped', () => {
    const one = (fileUrl) => parsePeerTubeSearch({ data: [{ uuid: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f', name: 'x', thumbnails: [{ width: 640, height: 360, fileUrl }], channel: { host: 'a.example.org' } }] }, 'a.example.org')[0].thumbnail;
    expect(one('http://a.example.org/x.jpg')).toBeNull();
    expect(one('javascript:alert(1)')).toBeNull();
    expect(one('https://user:pw@a.example.org/x.jpg')).toBeNull();
    expect(one('https://a.example.org:8443/x.jpg')).toBeNull();
    expect(one('https://127.0.0.1/x.jpg')).toBeNull();
    expect(one('https://a.example.org/x.jpg')).toBe('https://a.example.org/x.jpg');
  });
  test('a video that the server only knows from another one is dropped', () => {
    const one = (more) => parsePeerTubeSearch({ data: [{ uuid: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f', name: 'x', ...more }] }, 'a.example.org');
    expect(one({ channel: { host: 'a.example.org' } })).toHaveLength(1);
    expect(one({ isLocal: false })).toEqual([]);
    expect(one({ channel: { host: 'b.example.org' } })).toEqual([]);
  });
});

describe('parsing the Internet Archive', () => {
  test('a good answer becomes results with creator, runtime, downloads and our own thumbnail URL', () => {
    const out = parseArchive(ARCHIVE);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: 'N1SLV_20250929_040000', src: 'archive', host: 'archive.org', channel: 'N1 Slovenija, Other', duration: 1860, views: 1, published: '2025-09-29T00:00:00.000Z', thumbnail: 'https://archive.org/services/img/N1SLV_20250929_040000', url: 'https://archive.org/details/N1SLV_20250929_040000' });
    expect(out[0].snippet).toBe('News & weather alert(1)'); // tags removed; what is left is text and is escaped when printed
    expect(out[1].duration).toBe(200);
  });
  test('empty and malformed answers', () => {
    expect(parseArchive({ response: { numFound: 0, docs: [] } })).toEqual([]);
    for (const bad of [null, {}, { response: {} }, { response: { docs: 'x' } }, 'html']) expect(parseArchive(bad)).toBeNull();
  });
  test('runtime formats', () => {
    expect([seconds('00:31:00'), seconds('12:34'), seconds('754'), seconds(754.5), seconds(['01:00:01']), seconds('soon'), seconds(undefined)]).toEqual([1860, 754, 754, 755, 3601, null, null]);
  });
  test('plain() keeps text and line breaks, drops tags', () => expect(plain('<p>a &lt;b&gt;</p><p>c<br>d</p>', 100)).toBe('a <b>\nc\nd'));
});

describe('merging', () => {
  const mk = (src, id, title, channel = '') => ({ src, id, host: src === 'archive' ? 'archive.org' : 'h.example.org', title, channel });
  test('interleaves fairly and lets the longer list finish', () => {
    const out = interleave([[mk('peertube', 'a1', 'A1'), mk('peertube', 'a2', 'A2'), mk('peertube', 'a3', 'A3')], [mk('archive', 'b1', 'B1')]]);
    expect(out.map((r) => r.id)).toEqual(['a1', 'b1', 'a2', 'a3']);
  });
  test('dedupes the same video and the same title from the same channel, and honours the limit', () => {
    const out = interleave([[mk('peertube', 'a1', 'Same Title!', 'Chan'), mk('peertube', 'a1', 'Other')], [mk('archive', 'b1', 'same title', 'chan'), mk('archive', 'b2', 'Another')]], 2);
    expect(out.map((r) => r.id)).toEqual(['a1', 'b2']);
  });
});

describe('searchVideos', () => {
  test('asks each trusted server and the Archive once, in parallel, with a descriptive user-agent and no personal data', async () => {
    const f = fakeFetch();
    const r = await searchVideos({ q: 'ljubljana', src: 'open' }, { fetch: f, cache: null });
    expect(f.calls.map((c) => new URL(c.url).host).sort()).toEqual(['archive.org', ...peertubeHosts()].sort());
    for (const c of f.calls) {
      expect(c.init.headers['user-agent']).toBe(UA);
      expect(UA).toBe('flisk-videos/1.0 (https://videos.flisk.si)');
      expect(UA).not.toMatch(/@/);
    }
    expect(r.sources).toEqual({ peertube: 'ok', archive: 'ok', vimeo: 'skipped', youtube: 'skipped' });
    expect(r.results.map((x) => x.src)).toEqual(['peertube', 'archive', 'peertube', 'archive']);
    expect(r.results).toHaveLength(4);
  });
  test('the request URLs: 20 of their own videos from each server, 10 of the Archive on "open" and 20 alone, movies of our collections only', async () => {
    const f = fakeFetch();
    await searchVideos({ q: 'a "b" +c', src: 'open', page: 3 }, { fetch: f, cache: null });
    const server = new URL(f.calls.find((c) => c.url.includes(SEARCH)).url);
    expect(['search', 'count', 'start', 'nsfw', 'searchTarget', 'isLocal'].map((k) => server.searchParams.get(k))).toEqual(['a "b" +c', '20', '0', 'false', 'local', 'true']);
    const ia = new URL(f.calls.find((c) => c.url.includes('archive.org')).url);
    expect(ia.searchParams.get('q')).toBe(`(a b c) AND mediatype:movies${archiveOnly()}`); // Lucene operators are not passed on
    expect(ia.searchParams.getAll('fl[]')).toEqual(['identifier', 'title', 'creator', 'description', 'date', 'downloads', 'runtime']);
    expect([ia.searchParams.get('rows'), ia.searchParams.get('page'), ia.searchParams.get('output')]).toEqual(['10', '3', 'json']);
    const one = fakeFetch();
    await searchVideos({ q: 'x', src: 'archive' }, { fetch: one, cache: null });
    expect(one.calls).toHaveLength(1);
    expect(new URL(one.calls[0].url).searchParams.get('rows')).toBe('20');
  });
  test('one source failing still shows the other, and says so', async () => {
    for (const [bad, good] of [['servers', 'archive'], ['archive', 'servers']]) {
      const r = await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch({ [bad]: () => new Response('boom', { status: 500 }) }), cache: null });
      expect(r.sources[bad === 'servers' ? 'peertube' : 'archive']).toBe('failed');
      expect(r.sources[good === 'servers' ? 'peertube' : 'archive']).toBe('ok');
      expect(r.results.length).toBeGreaterThan(0);
    }
    const throws = await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch({ servers: () => { throw new Error('network'); } }), cache: null });
    expect(throws.sources.peertube).toBe('failed');
    const garbled = await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch({ archive: () => new Response('<html>', { status: 200 }) }), cache: null });
    expect(garbled.sources.archive).toBe('failed');
  });
  test('the length filter goes to the servers and is applied to the Archive runtime', async () => {
    const f = fakeFetch();
    const r = await searchVideos({ q: 'x', src: 'open', dur: 'long' }, { fetch: f, cache: null });
    const server = new URL(f.calls.find((c) => c.url.includes(SEARCH)).url);
    expect([server.searchParams.get('durationMin'), server.searchParams.get('durationMax')]).toEqual(['1201', null]);
    expect(r.results.map((x) => x.id)).toEqual(['N1SLV_20250929_040000']); // 1071s is medium, 1860s is long
    const short = await searchVideos({ q: 'x', src: 'open', dur: 'short' }, { fetch: fakeFetch(), cache: null });
    expect(short.results.map((x) => x.id)).toEqual(['11111111-2222-4333-8444-555555555555', 'ljubljana-film']); // 90s and 200s
    const med = await searchVideos({ q: 'x', src: 'open', dur: 'medium' }, { fetch: fakeFetch(), cache: null });
    expect(med.results.map((x) => x.id)).toEqual(['ea93f187-4ac1-4d1a-acdb-5d9ff733563f']); // 1071s
  });
  test('a query with nothing but operators does not hit the Archive at all', async () => {
    const f = fakeFetch();
    await searchVideos({ q: '+-()', src: 'archive' }, { fetch: f, cache: null });
    expect(f.calls).toHaveLength(0);
  });
});

describe('the wider search asks trusted places only', () => {
  test('the trusted servers are those of the channels we follow', () => {
    expect(peertubeHosts()).toEqual([...new Set(FEEDS.filter((f) => f.type === 'peertube').map((f) => f.host))]);
    expect(isTrustedHost(peertubeHosts()[0])).toBe(true);
    expect(isTrustedHost('other.example.org')).toBe(false);
  });
  test('pages of several servers follow each other without a gap or a repeat', async () => {
    // one server has many, another has three, the rest have none
    const have = { 'tilvids.com': 20, 'makertube.net': 20, 'fedi.video': 3 };
    const servers = (u) => {
      const { host, searchParams } = new URL(u);
      const n = Math.min(have[host] ?? 0, +searchParams.get('count'));
      return Response.json({ data: Array.from({ length: n }, (_, i) => ({ uuid: `aaaaaaaa-0000-4000-${{ 'tilvids.com': 8000, 'makertube.net': 9000 }[host] ?? 'a000'}-${String(i).padStart(12, '0')}`, name: `${host} ${i}`, isLive: host === 'tilvids.com' && i < 5 })) }); // the first five are left out
    };
    const page = (n) => searchVideos({ q: 'x', src: 'peertube', page: n }, { fetch: fakeFetch({ servers }), cache: null });
    const [one, two, three] = [await page(1), await page(2), await page(3)];
    expect([one, two, three].map((r) => [r.results.length, r.hasMore])).toEqual([[20, true], [18, false], [0, false]]);
    expect(new Set([...one.results, ...two.results].map((r) => r.id)).size).toBe(38);
  });
  test('one server that does not answer is left out, and that answer is kept only for a minute', async () => {
    const cache = fakeCache();
    const servers = (u) => (u.startsWith('https://video.blender.org') ? new Response('', { status: 500 }) : Response.json(SERVERS));
    const r = await searchVideos({ q: 'x', src: 'peertube' }, { fetch: fakeFetch({ servers }), cache });
    expect([r.sources.peertube, r.results.length]).toEqual(['ok', 2]);
    expect([...cache.store.values()].map((x) => x.headers.get('cache-control'))).toEqual(['public, max-age=60']);
    expect((await run('/api/search?q=x', fakeFetch({ servers }))).headers.get('cache-control')).toBe('no-store');
  });
  test('a slow server does not hold up the page, and its videos are there for the next one', async () => {
    const cache = fakeCache();
    let answer;
    const slow = new Promise((resolve) => { answer = resolve; });
    const servers = async (u) => { if (u.startsWith('https://makertube.net')) await slow; return Response.json(SERVERS); };
    const later = [];
    const ask = () => searchVideos({ q: 'x', src: 'peertube' }, { fetch: fakeFetch({ servers }), cache, waitUntil: (p) => later.push(p) });
    const first = await ask();
    expect([first.partial, first.results.map((r) => r.host)]).toEqual([true, ['tilvids.com']]);
    answer();
    await Promise.all(later);
    const next = await ask();
    expect([next.partial, next.results.map((r) => r.host)]).toEqual([false, ['tilvids.com', 'makertube.net']]); // what was shown stays in front
  });
  test('servers that find nothing at once do not hurry the others', async () => {
    const servers = async (u) => {
      if (new URL(u).host !== 'tilvids.com') return Response.json({ total: 0, data: [] });
      await new Promise((r) => setTimeout(r, 500));
      return Response.json(SERVERS);
    };
    expect((await searchVideos({ q: 'x', src: 'peertube' }, { fetch: fakeFetch({ servers }), cache: null })).results).toHaveLength(1);
  });
  test('servers that fail at once do not hurry the others', async () => {
    const good = ['tilvids.com', 'makertube.net'];
    const servers = async (u) => {
      if (!good.includes(new URL(u).host)) return new Response('', { status: 500 });
      await new Promise((r) => setTimeout(r, 500)); // longer than the others get once half have a list
      return Response.json(SERVERS);
    };
    expect((await searchVideos({ q: 'x', src: 'peertube' }, { fetch: fakeFetch({ servers }), cache: null })).results).toHaveLength(2);
  });
  test('a search that finds nothing shows videos of ours and the topics', async () => {
    const none = fakeFetch({ servers: () => Response.json({ data: [] }), archive: () => Response.json({ response: { docs: [] } }) });
    for (const path of ['/search/zzzz', '/search/zzzz/open']) {
      const h = await (await run(path, none)).text();
      expect(h).toContain('No videos for “zzzz”.');
      expect(h).toContain('/watch/vimeo/');
      expect(h).toContain('class="chip"');
    }
    expect(await (await run('/search/nature')).text()).not.toContain('class="chip"');
  });
  test('the browser keeps a results page five minutes, unless a source failed', async () => {
    const file = 'https://data.example.org/catalogue.json';
    const over = (u) => (u === file ? Response.json({ videos: [{ src: 'peertube', id: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f', host: 'tilvids.com', title: 'One of ours', channel: 'C', topics: 'documentary', duration: 600, published: '2026-01-02T00:00:00.000Z' }] }) : null);
    const page = (f, env = { CATALOGUE_URL: file }) => handle(new Request('https://videos.flisk.si/search/x/open'), env, { fetch: f, cache: null });
    expect((await page(fakeFetch({ over }))).headers.get('cache-control')).toBe('private, max-age=300');
    expect((await page(fakeFetch({ over, archive: () => new Response('', { status: 500 }) }))).headers.get('cache-control')).toBe('no-store');
  });
});

describe('caching', () => {
  test('a repeated search is answered from the cache with no requests; failures are not cached', async () => {
    const cache = fakeCache();
    const f = fakeFetch();
    await searchVideos({ q: 'Ljubljana', src: 'open' }, { fetch: f, cache });
    expect(f.calls).toHaveLength(ALL);
    const again = await searchVideos({ q: 'ljubljana', src: 'open' }, { fetch: f, cache });
    expect(f.calls).toHaveLength(ALL);
    expect(again.results).toHaveLength(4);
    for (const res of cache.store.values()) expect(res.headers.get('cache-control')).toBe('public, max-age=600');
    const c2 = fakeCache();
    const bad = fakeFetch({ servers: () => new Response('x', { status: 500 }) });
    await searchVideos({ q: 'x', src: 'open' }, { fetch: bad, cache: c2 });
    expect([...c2.store.keys()].some((k) => k.includes('/peertube/'))).toBe(false);
    expect([...c2.store.keys()].some((k) => k.includes('/trusted-archive/'))).toBe(true);
  });
  test('a cache that throws never breaks a search', async () => {
    const broken = { match: async () => { throw new Error('x'); }, put: async () => { throw new Error('x'); } };
    expect((await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch(), cache: broken })).results).toHaveLength(4);
  });
});

describe('a search shows our own videos unless you ask for more', () => {
  test('it asks no live source, and offers to', async () => {
    const f = fakeFetch();
    const h = await (await run('/search/nature', f)).text();
    expect(f.calls).toHaveLength(0);
    expect(h).toContain('/watch/vimeo/nuisance-bear/');
    expect(h).toContain('<form class="go" action="/search/nature/open" method="get">');
    expect(h).toContain('Search PeerTube and the Internet Archive too');
    const none = await (await run('/search/ljubljana', f)).text();
    expect(none).toContain('No videos for “ljubljana”.');
    expect(none).toContain('action="/search/ljubljana/open"');
    expect(await (await run('/search/nature/open', f)).text()).not.toContain('Search PeerTube and the Internet Archive too');
    expect(f.calls).toHaveLength(ALL);
  });
  test('it has pages', async () => {
    const one = await searchVideos({ q: 'documentary' });
    const two = await searchVideos({ q: 'documentary', page: 2 });
    expect([one.results.length, one.hasMore, two.hasMore]).toEqual([20, true, true]);
    expect(one.results.some((r) => two.results.includes(r))).toBe(false);
  });
});

describe('result page', () => {
  test('shows thumbnail, title, channel, duration, views or date and the source; remote text is escaped', async () => {
    const r = await run('/search/ljubljana/open');
    const h = await htmlOf(r, expect);
    expectEscapedTitles(h, expect);
    expect(h).toContain('src="https://tilvids.com/thumbnails/abc/def"');
    expect(h).toContain('src="https://archive.org/services/img/ljubljana-film"');
    expect(h).toContain('17:51'); // 1071 s
    expect(h).toContain('12K views');
    expect(h).toContain('8 Dec 2006');
    expect(h).toContain('PeerTube · tilvids.com');
    expect(h).toContain('Internet Archive');
    expect(h).toContain('href="/watch/peertube/ljubljana-b-igem-b-2006/tilvids.com/ea93f187-4ac1-4d1a-acdb-5d9ff733563f"');
    expect(h).toContain('href="/watch/archive/ljubljana-film/ljubljana-film"');
    expect(h).toContain('2.5K downloads'); // the Archive has downloads, not views
  });
  test('a query that tries to break out of an attribute stays text', async () => {
    const h = await (await run('/search/%22%3E%3Cscript%3Ealert(1)%3C%2Fscript%3E/open')).text();
    expect(h).not.toContain('<script>alert(1)');
    expect(h).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  test('the CSP lists exactly the thumbnail hosts on the page, and frames only the players of its cards', async () => {
    const policy = (await run('/search/ljubljana/open')).headers.get('content-security-policy');
    expect(policy).toContain("img-src 'self' data: https://flisk.si https://archive.org https://tilvids.com https://*.archive.org;");
    expect(policy).not.toMatch(/frame-src[^;]*(\*|https:[ ;])/);
    expect(policy).not.toMatch(/img-src[^;]*\shttps:(\s|;)/);
    expect(policy).toContain("frame-ancestors 'self' https://analytics.flisk.si");
    const empty = (await run('/search/ljubljana/open', fakeFetch({ servers: () => Response.json({ data: [] }), archive: () => Response.json({ response: { docs: [] } }) }))).headers.get('content-security-policy');
    expect(empty).toMatch(/img-src 'self' data: https:\/\/flisk\.si https:\/\/\S*vimeo\S*;/); // nothing found: videos of ours, and only their pictures
  });
  test('filters are form buttons, not links a crawler can follow, and keep the query', async () => {
    const h = await (await run('/search/ljubljana/archive/short')).text();
    const button = (path, on, label) => `<form class="go" action="${path}" method="get"><button class="pill${on ? ' on' : ''}" type="submit"${on ? ' aria-current="true"' : ''}>${label}</button></form>`;
    expect(h).toContain(button('/search/ljubljana/archive', false, 'Any length')); // keeps the source
    expect(h).toContain(button('/search/ljubljana/archive/long', false, 'Long (over 20 min)'));
    expect(h).toContain(button('/search/ljubljana/short', false, 'Our videos')); // "All" is the default, so it is left out
    expect(h).toContain(button('/search/ljubljana/peertube/short', false, 'PeerTube'));
    expect(h).toContain(button('/search/ljubljana/archive/short', true, 'Short (under 4 min)'));
    expect(h).toContain(button('/search/ljubljana/archive/short', true, 'Internet Archive'));
    // the only links on a results page lead to a video, the home page or another site: never to another search
    expect(h).not.toMatch(/href="\/(\?|search)/);
  });
  test('"More videos" appears when a source returned a full page, and page 2 asks the sources for page 2', async () => {
    const f = fullPage();
    const h = await (await run('/search/x/open/page-2', f)).text();
    expect(h).toContain('<form class="go" action="/search/x/open/page-3" method="get"><button type="submit">More videos</button></form>');
    expect(h).toContain('<form class="go" action="/search/x/open" method="get"><button type="submit">Previous</button></form>');
    expect(new URL(f.calls.find((c) => c.url.includes('archive.org')).url).searchParams.get('page')).toBe('2');
    const last = await (await run('/search/x/open')).text();
    expect(last).not.toContain('More videos');
  });
  test('a full last page keeps Previous and a page number, without linking outside the supported range', async () => {
    const response = await run(`/search/x/open/page-${MAX_PAGE}`, fullPage());
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(`page ${MAX_PAGE}`);
    expect(html).toContain(`action="/search/x/open/page-${MAX_PAGE - 1}" method="get"><button type="submit">Previous</button>`);
    expect(html).not.toContain('More videos');
  });
  test('one source down: a note and the other source\'s results; both down: a message, no crash', async () => {
    const one = await (await run('/search/x/open', fakeFetch({ servers: () => new Response('', { status: 502 }) }))).text();
    expect(one).toContain('PeerTube did not answer, so these are Internet Archive results only');
    expect(one).toContain('Ljubljana film');
    const both = await run('/search/x/open', fakeFetch({ servers: () => new Response('', { status: 502 }), archive: () => new Response('', { status: 500 }) }));
    expect(both.status).toBe(200);
    expect(await both.text()).toContain('PeerTube and Internet Archive did not answer');
  });
  test('no results says so; words that look like bad filters are searched for', async () => {
    const f = fakeFetch({ servers: () => Response.json({ data: [] }), archive: () => Response.json({ response: { docs: [] } }) });
    expect(await (await run('/search/zzz/open', f)).text()).toContain('No videos for “zzz”.');
    const h = await run('/search/x+youtube+forever/open');
    expect(h.status).toBe(200);
  });
  test('the query is capped and control characters removed', async () => {
    const f = fakeFetch();
    await run(`/search/${'a'.repeat(200)}/open`, f);
    const sent = new URL(f.calls.find((c) => c.url.includes(SEARCH)).url).searchParams.get('search');
    expect(sent).toBe(`${'a'.repeat(200)}`); // capped to 200 characters
    for (const c of f.calls) expect(c.url.length).toBeLessThan(1000);
    const f2 = fakeFetch();
    await run('/search/a+b/open', f2);
    expect(new URL(f2.calls.find((c) => c.url.includes(SEARCH)).url).searchParams.get('search')).toBe('a b'); // control characters become spaces
  });
});

describe('API /api/search', () => {
  test('hasMore respects the public page limit even when the source returns a full page', async () => {
    for (const [page, hasMore] of [[MAX_PAGE - 1, true], [MAX_PAGE, false]]) {
      const fetch = fullPage();
      const response = await run(`/api/search?q=x&page=${page}`, fetch);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ page, hasMore });
      expect(fetch.calls).toHaveLength(ALL);
    }
  });

  test('returns { q, results } with the documented fields, CORS open and no cookies', async () => {
    const r = await run('/api/search?q=ljubljana');
    expect(r.status).toBe(200);
    expect(r.headers.get('access-control-allow-origin')).toBe('*');
    expect(r.headers.get('set-cookie')).toBeNull();
    const j = await r.json();
    expect(j.q).toBe('ljubljana');
    expect(j.results).toHaveLength(4);
    expect(Object.keys(j.results[0]).sort()).toEqual(['channel', 'duration', 'host', 'id', 'published', 'src', 'thumbnail', 'title', 'url', 'views', 'watch']);
    expect(j.results[0].watch).toBe('https://videos.flisk.si/watch/peertube/ljubljana-b-igem-b-2006/tilvids.com/ea93f187-4ac1-4d1a-acdb-5d9ff733563f');
    expect(j.results[1].watch).toBe('https://videos.flisk.si/watch/archive/n1slv-september-29-2025/N1SLV_20250929_040000');
    expect(j.results[0].title).toBe('Ljubljana <b>iGEM</b> 2006'); // JSON is data; only HTML output is escaped
  });
  test('proper errors', async () => {
    for (const [path, status] of [['/api/search', 400], ['/api/search?q=%20', 400], ['/api/search?q=x&src=youtube', 400], ['/api/search?q=x&dur=forever', 400], ['/api/search?q=x&page=0', 400], ['/api/search?q=x&page=51', 400], ['/api/search?q=x&page=1.5', 400]]) {
      const r = await run(path);
      expect(r.status).toBe(status);
      expect(r.headers.get('content-type')).toContain('application/json');
      expect((await r.json()).error).toBeTruthy();
    }
    const down = await run('/api/search?q=x', fakeFetch({ servers: () => new Response('', { status: 500 }), archive: () => new Response('', { status: 500 }) }));
    expect(down.status).toBe(502);
    expect(down.headers.get('cache-control')).toBe('no-store');
  });
  test('a partial answer is 200 but not cached downstream', async () => {
    const r = await run('/api/search?q=x', fakeFetch({ servers: () => new Response('', { status: 500 }) }));
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect((await r.json()).sources).toEqual({ peertube: 'failed', archive: 'ok', vimeo: 'skipped' });
  });
  test('src filters to one source', async () => {
    const j = await (await run('/api/search?q=x&src=archive')).json();
    expect(j.results.every((x) => x.src === 'archive')).toBe(true);
    expect(j.sources.peertube).toBe('skipped');
  });
});

describe('methods and routes', () => {
  test('POST is 405, HEAD has the GET headers and no body, unknown paths are 404', async () => {
    const f = fakeFetch();
    const post = await run('/search/x', f, { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET, HEAD');
    expect(await run('/api/search?q=x', f, { method: 'POST' }).then((r) => r.status)).toBe(405);
    expect(await run('/watch', f, { method: 'DELETE' }).then((r) => r.status)).toBe(405);
    expect(f.calls).toHaveLength(0);
    const get = await run('/search/ljubljana');
    const head = await run('/search/ljubljana', fakeFetch(), { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe('');
    expect(head.headers.get('content-security-policy')).toBe(get.headers.get('content-security-policy'));
    const none = await run('/nope');
    expect(none.status).toBe(404);
    expect(await none.text()).toContain('<a href="/">'); // a page with a way on, not two bare words
    const api = await run('/api/nope');
    expect([api.status, (await api.json()).error]).toEqual([404, 'not found, the API is /api/search?q=']);
  });
});

describe('formatting', () => {
  test('durations, views and dates', () => {
    expect([fmtDuration(0), fmtDuration(59), fmtDuration(754), fmtDuration(3725), fmtDuration(null)]).toEqual(['0:00', '0:59', '12:34', '1:02:05', '']);
    expect([fmtViews(1), fmtViews(999), fmtViews(1500), fmtViews(12000), fmtViews(2500000), fmtViews(null)]).toEqual(['1 view', '999 views', '1.5K views', '12K views', '2.5M views', '']);
    expect([fmtDate('2006-12-08T06:23:59Z'), fmtDate('x'), fmtDate(null)]).toEqual(['8 Dec 2006', '', '']);
  });
});
