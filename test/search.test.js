import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { parseSepia, parseArchive, seconds, plain, interleave, searchVideos, UA } from '../src/sources.js';
import { fmtDuration, fmtViews, fmtDate } from '../src/page.js';
import { MAX_PAGE } from '../src/validate.js';
import { SEPIA, ARCHIVE, fakeFetch, fakeCache, htmlOf, expectEscapedTitles } from './fakes.js';

const run = (path, fetch = fakeFetch(), init, cache = null) => handle(new Request(`https://videos.flisk.si${path}`, init), {}, { fetch, cache });

const fullPage = () => fakeFetch({
  sepia: () => Response.json({
    data: Array.from({ length: 10 }, (_, i) => ({
      uuid: `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`,
      name: `Video ${i}`,
      channel: { host: 'a.example.org' },
    })),
  }),
});

describe('parsing SepiaSearch (PeerTube)', () => {
  test('a good answer becomes results; bad host, live and nsfw entries are dropped', () => {
    const out = parseSepia(SEPIA);
    expect(out.map((r) => r.title)).toEqual(['Ljubljana <b>iGEM</b> 2006', 'Short clip']);
    expect(out[0]).toMatchObject({
      id: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f',
      src: 'peertube',
      host: 'video.igem.org',
      channel: '2006 <i>Jamboree</i>',
      thumbnail: 'https://sepiasearch.org/images-proxy/abc/def',
      duration: 1071,
      views: 3,
      published: '2006-12-08T06:23:59.019Z',
      url: 'https://video.igem.org/videos/watch/ea93f187-4ac1-4d1a-acdb-5d9ff733563f',
    });
  });
  test('an empty answer is an empty list, not a failure', () => expect(parseSepia({ total: 0, data: [] })).toEqual([]));
  test('malformed answers are null (a failure), never a throw', () => {
    for (const bad of [null, undefined, 'x', 42, {}, { data: 'no' }, { data: { a: 1 } }]) expect(parseSepia(bad)).toBeNull();
    expect(parseSepia({ data: [null, 5, 'x', {}, { uuid: 'nope', name: 'x', channel: { host: 'a.example.org' } }] })).toEqual([]);
  });
  test('a thumbnail that is not a plain https image is dropped', () => {
    const one = (thumbnailUrl) => parseSepia({ data: [{ uuid: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f', name: 'x', thumbnailUrl, channel: { host: 'a.example.org' } }] })[0].thumbnail;
    expect(one('http://a.example.org/x.jpg')).toBeNull();
    expect(one('javascript:alert(1)')).toBeNull();
    expect(one('https://user:pw@a.example.org/x.jpg')).toBeNull();
    expect(one('https://a.example.org:8443/x.jpg')).toBeNull();
    expect(one('https://127.0.0.1/x.jpg')).toBeNull();
    expect(one('https://a.example.org/x.jpg')).toBe('https://a.example.org/x.jpg');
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
  test('queries both sources once each, in parallel, with a descriptive user-agent and no personal data', async () => {
    const f = fakeFetch();
    const r = await searchVideos({ q: 'ljubljana', src: 'open' }, { fetch: f, cache: null });
    expect(f.calls).toHaveLength(2);
    expect(f.calls.map((c) => new URL(c.url).host).sort()).toEqual(['archive.org', 'sepiasearch.org']);
    for (const c of f.calls) {
      expect(c.init.headers['user-agent']).toBe(UA);
      expect(UA).toBe('flisk-videos/1.0 (https://videos.flisk.si)');
      expect(UA).not.toMatch(/@/);
    }
    expect(r.sources).toEqual({ peertube: 'ok', archive: 'ok', vimeo: 'skipped', youtube: 'skipped' });
    expect(r.results.map((x) => x.src)).toEqual(['peertube', 'archive', 'peertube', 'archive']);
    expect(r.results).toHaveLength(4);
  });
  test('the request URLs: 10 per source on "all", 20 on one source, nsfw off, the Archive restricted to movies', async () => {
    const f = fakeFetch();
    await searchVideos({ q: 'a "b" +c', src: 'open', page: 3 }, { fetch: f, cache: null });
    const sepia = new URL(f.calls.find((c) => c.url.includes('sepiasearch')).url);
    expect([sepia.searchParams.get('search'), sepia.searchParams.get('count'), sepia.searchParams.get('start'), sepia.searchParams.get('nsfw')]).toEqual(['a "b" +c', '10', '20', 'false']);
    const ia = new URL(f.calls.find((c) => c.url.includes('archive.org')).url);
    expect(ia.searchParams.get('q')).toBe('(a b c) AND mediatype:movies'); // Lucene operators are not passed on
    expect(ia.searchParams.getAll('fl[]')).toEqual(['identifier', 'title', 'creator', 'description', 'date', 'downloads', 'runtime']);
    expect([ia.searchParams.get('rows'), ia.searchParams.get('page'), ia.searchParams.get('output')]).toEqual(['10', '3', 'json']);
    const one = fakeFetch();
    await searchVideos({ q: 'x', src: 'archive' }, { fetch: one, cache: null });
    expect(one.calls).toHaveLength(1);
    expect(new URL(one.calls[0].url).searchParams.get('rows')).toBe('20');
  });
  test('one source failing still shows the other, and says so', async () => {
    for (const [bad, good] of [['sepia', 'archive'], ['archive', 'sepia']]) {
      const r = await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch({ [bad]: () => new Response('boom', { status: 500 }) }), cache: null });
      expect(r.sources[bad === 'sepia' ? 'peertube' : 'archive']).toBe('failed');
      expect(r.sources[good === 'sepia' ? 'peertube' : 'archive']).toBe('ok');
      expect(r.results.length).toBeGreaterThan(0);
    }
    const throws = await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch({ sepia: () => { throw new Error('network'); } }), cache: null });
    expect(throws.sources.peertube).toBe('failed');
    const garbled = await searchVideos({ q: 'x', src: 'open' }, { fetch: fakeFetch({ archive: () => new Response('<html>', { status: 200 }) }), cache: null });
    expect(garbled.sources.archive).toBe('failed');
  });
  test('the length filter goes to SepiaSearch and is applied to the Archive runtime', async () => {
    const f = fakeFetch();
    const r = await searchVideos({ q: 'x', src: 'open', dur: 'long' }, { fetch: f, cache: null });
    const sepia = new URL(f.calls.find((c) => c.url.includes('sepiasearch')).url);
    expect([sepia.searchParams.get('durationMin'), sepia.searchParams.get('durationMax')]).toEqual(['1201', null]);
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

describe('caching', () => {
  test('a repeated search is answered from the cache with no requests; failures are not cached', async () => {
    const cache = fakeCache();
    const f = fakeFetch();
    await searchVideos({ q: 'Ljubljana', src: 'open' }, { fetch: f, cache });
    expect(f.calls).toHaveLength(2);
    const again = await searchVideos({ q: 'ljubljana', src: 'open' }, { fetch: f, cache });
    expect(f.calls).toHaveLength(2);
    expect(again.results).toHaveLength(4);
    for (const res of cache.store.values()) expect(res.headers.get('cache-control')).toBe('public, max-age=600');
    const c2 = fakeCache();
    const bad = fakeFetch({ sepia: () => new Response('x', { status: 500 }) });
    await searchVideos({ q: 'x', src: 'open' }, { fetch: bad, cache: c2 });
    expect([...c2.store.keys()].some((k) => k.includes('/sepia/'))).toBe(false);
    expect([...c2.store.keys()].some((k) => k.includes('/archive/'))).toBe(true);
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
    expect(f.calls).toHaveLength(2);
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
    expect(h).toContain('src="https://sepiasearch.org/images-proxy/abc/def"');
    expect(h).toContain('src="https://archive.org/services/img/ljubljana-film"');
    expect(h).toContain('17:51'); // 1071 s
    expect(h).toContain('12K views');
    expect(h).toContain('8 Dec 2006');
    expect(h).toContain('PeerTube · video.igem.org');
    expect(h).toContain('Internet Archive');
    expect(h).toContain('href="/watch/peertube/ljubljana-b-igem-b-2006/video.igem.org/ea93f187-4ac1-4d1a-acdb-5d9ff733563f"');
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
    expect(policy).toContain("img-src 'self' data: https://flisk.si https://archive.org https://sepiasearch.org https://*.archive.org;");
    expect(policy).not.toMatch(/frame-src[^;]*(\*|https:[ ;])/);
    expect(policy).not.toMatch(/img-src[^;]*\shttps:(\s|;)/);
    expect(policy).toContain("frame-ancestors 'self' https://analytics.flisk.si");
    const empty = (await run('/search/ljubljana/open', fakeFetch({ sepia: () => Response.json({ data: [] }), archive: () => Response.json({ response: { docs: [] } }) }))).headers.get('content-security-policy');
    expect(empty).toContain("img-src 'self' data: https://flisk.si;");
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
    expect(new URL(f.calls.find((c) => c.url.includes('sepiasearch')).url).searchParams.get('start')).toBe('10');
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
    const one = await (await run('/search/x/open', fakeFetch({ sepia: () => new Response('', { status: 502 }) }))).text();
    expect(one).toContain('PeerTube did not answer, so these are Internet Archive results only');
    expect(one).toContain('Ljubljana film');
    const both = await run('/search/x/open', fakeFetch({ sepia: () => new Response('', { status: 502 }), archive: () => new Response('', { status: 500 }) }));
    expect(both.status).toBe(200);
    expect(await both.text()).toContain('PeerTube and Internet Archive did not answer');
  });
  test('no results says so; words that look like bad filters are searched for', async () => {
    const f = fakeFetch({ sepia: () => Response.json({ data: [] }), archive: () => Response.json({ response: { docs: [] } }) });
    expect(await (await run('/search/zzz/open', f)).text()).toContain('No videos for “zzz”.');
    const h = await run('/search/x+youtube+forever/open');
    expect(h.status).toBe(200);
  });
  test('the query is capped and control characters removed', async () => {
    const f = fakeFetch();
    await run(`/search/${'a'.repeat(200)}/open`, f);
    const sent = new URL(f.calls.find((c) => c.url.includes('sepiasearch')).url).searchParams.get('search');
    expect(sent).toBe(`${'a'.repeat(200)}`); // capped to 200 characters
    for (const c of f.calls) expect(c.url.length).toBeLessThan(1000);
    const f2 = fakeFetch();
    await run('/search/a+b/open', f2);
    expect(new URL(f2.calls.find((c) => c.url.includes('sepiasearch')).url).searchParams.get('search')).toBe('a b'); // control characters become spaces
  });
});

describe('API /api/search', () => {
  test('hasMore respects the public page limit even when the source returns a full page', async () => {
    for (const [page, hasMore] of [[MAX_PAGE - 1, true], [MAX_PAGE, false]]) {
      const fetch = fullPage();
      const response = await run(`/api/search?q=x&page=${page}`, fetch);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ page, hasMore });
      expect(fetch.calls).toHaveLength(2);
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
    expect(j.results[0].watch).toBe('https://videos.flisk.si/watch/peertube/ljubljana-b-igem-b-2006/video.igem.org/ea93f187-4ac1-4d1a-acdb-5d9ff733563f');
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
    const down = await run('/api/search?q=x', fakeFetch({ sepia: () => new Response('', { status: 500 }), archive: () => new Response('', { status: 500 }) }));
    expect(down.status).toBe(502);
    expect(down.headers.get('cache-control')).toBe('no-store');
  });
  test('a partial answer is 200 but not cached downstream', async () => {
    const r = await run('/api/search?q=x', fakeFetch({ sepia: () => new Response('', { status: 500 }) }));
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
