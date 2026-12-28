import { describe, expect, test } from 'bun:test';
import { handle, csp } from '../src/index.js';
import { validHost, validId, httpsImage, pageNumber } from '../src/validate.js';
import { embedUrl, embedOrigin, videoDetails } from '../src/watch.js';
import { watchPath } from '../src/paths.js';
import { similarSearch, titleAndTopics } from '../src/recommend.js';
import { PICKS } from '../src/picks.js';
import { searchOurs } from '../src/search.js';
import { fakeFetch, fakeCache, ARCHIVE, SERVERS, PEERTUBE_VIDEO } from './fakes.js';
import { archiveOnly } from '../src/trusted.js';

const UUID = 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f';
const SHORT = 'uY4UNAootBt25BeiVyf8tn';
const peertube = () => Response.json(PEERTUBE_VIDEO);
// The films of the day change with the date, and so do the hosts in the policy: these tests have a day of their own.
const now = () => Date.parse('2026-12-27T12:00:00Z');
const run = (path, fetch = fakeFetch({ peertube }), init) => handle(new Request(`https://videos.flisk.si${path}`, init), {}, { fetch, cache: null, now });
const directive = (policy, name) => policy.split('; ').find((d) => d.startsWith(`${name} `));

describe('host validation', () => {
  test('accepts plain public hostnames', () => {
    for (const h of ['tilvids.com', 'peertube.example.co.uk', 'tube-1.example.org', 'a.bc', 'xn--80ak6aa92e.xn--p1ai', 'x'.repeat(63) + '.org']) expect(validHost(h)).toBe(true);
  });
  test('rejects paths, userinfo, ports, IP literals, localhost, internal names, uppercase and oversized names', () => {
    const bad = [
      'evil.com/x', 'evil.com?x=1', 'evil.com#x', 'evil.com\\x', 'a@b.com', 'user:pw@b.com', 'b.com:8443', 'b.com:80',
      '127.0.0.1', '10.0.0.1', '0.0.0.0', '1.2.3.4', '0x7f.0.0.1', '2130706433', '[::1]', '::1', '[2001:db8::1]',
      'localhost', 'LOCALHOST', 'foo.localhost', 'localhost.example.com', 'intranet', 'printer.local', 'db.internal', 'a.test', 'a.example', 'a.invalid', 'a.onion', '1.0.0.127.in-addr.arpa', 'router.lan',
      'EVIL.com', 'Video.igem.org', 'video.IGEM.org', 'ǝvil.com',
      'a'.repeat(64) + '.org', ('a'.repeat(60) + '.').repeat(5) + 'org', 'a'.repeat(300) + '.com',
      '', ' ', ' a.com', 'a.com ', 'a.com.', '.a.com', 'a..com', '-a.com', 'a-.com', 'a.c', 'a.c0m', 'a.com\n', 'a b.com', 'a_b.com', 'http://a.com', null, undefined, 42, ['a.com'],
    ];
    for (const h of bad) expect([h, validHost(h)]).toEqual([h, false]);
  });
});

describe('id validation', () => {
  test('PeerTube: a UUID or a 22-character short id', () => {
    for (const id of [UUID, SHORT, '0123abcd-0123-4abc-8def-0123456789ab']) expect(validId('peertube', id)).toBe(true);
    for (const id of ['', '123', 'ea93f187-4ac1-4d1a-acdb-5d9ff733563', `${UUID}x`, `${UUID}/../x`, 'uY4UNAootBt25BeiVyf8t', 'uY4UNAootBt25BeiVyf8tn0', 'uY4UNAootBt25BeiVyf8t0', '../../etc/passwd', `${UUID}?a=1`, `${UUID}\n`, UUID.toUpperCase(), null, undefined]) expect([id, validId('peertube', id)]).toEqual([id, false]);
  });
  test('Archive: letters, digits, dot, underscore, hyphen; starts with a letter or digit; at most 100 characters', () => {
    for (const id of ['N1SLV_20250929_040000', 'ljubljana-film', 'a', 'A.b_c-1', '0abc', 'x'.repeat(100)]) expect(validId('archive', id)).toBe(true);
    for (const id of ['', '_a', '-a', '.a', '..', 'a/b', 'a b', 'a?b', 'a#b', 'a%2Fb', 'a\\b', 'a:b', '"x', 'x'.repeat(101), 'é', 'a\n', null]) expect([id, validId('archive', id)]).toEqual([id, false]);
  });
  test('an unknown source has no valid ids', () => expect(validId('tiktok', 'dQw4w9WgXcQ')).toBe(false));
  test('page numbers', () => {
    expect([pageNumber(null), pageNumber(''), pageNumber('1'), pageNumber('50')]).toEqual([1, 1, 1, 50]);
    for (const p of ['0', '51', '-1', '1.5', 'x', '1e2', '1000']) expect(pageNumber(p)).toBeNull();
  });
});

describe('/watch (old and new addresses) rejects anything unvalidated with 400, before any request is made', () => {
  const cases = [
    '/watch',
    '/watch?src=tiktok&id=dQw4w9WgXcQ',
    `/watch?src=peertube&id=${UUID}`,
    `/watch?src=peertube&host=evil.com/x&id=${UUID}`,
    `/watch?src=peertube&host=127.0.0.1&id=${UUID}`,
    `/watch?src=peertube&host=localhost&id=${UUID}`,
    `/watch?src=peertube&host=a%40b.com&id=${UUID}`,
    `/watch?src=peertube&host=tilvids.com:8443&id=${UUID}`,
    `/watch?src=peertube&host=VIDEO.IGEM.ORG&id=${UUID}`,
    `/watch?src=peertube&host=${'a'.repeat(300)}.com&id=${UUID}`,
    `/watch?src=peertube&host=tilvids.com&id=${UUID}/../../x`,
    '/watch?src=peertube&host=tilvids.com&id=short',
    '/watch?src=archive',
    '/watch?src=archive&id=a/b',
    '/watch?src=archive&id=..',
    `/watch?src=archive&id=${'x'.repeat(101)}`,
    '/watch?src=archive&id=%0Ax',
    '/watch/',
    '/watch/archive',
    '/watch/archive/a/b/c',
    '/watch/archive/title/%E0%A4%A',
    '/watch/archive/title/a%2Fb',
    '/watch/tiktok/title/dQw4w9WgXcQ',
    `/watch/peertube/title/${UUID}`,
    `/watch/peertube/title/127.0.0.1/${UUID}`,
    `/watch/peertube/title/evil.com%2Fx/${UUID}`,
    `/watch/peertube/title/a%40b.com/${UUID}`,
    '/watch/peertube/title/tilvids.com/short',
  ];
  for (const path of cases) {
    test(path.slice(0, 80), async () => {
      const f = fakeFetch({ peertube });
      const r = await run(path, f);
      expect(r.status).toBe(400);
      expect(f.calls).toHaveLength(0);
      expect(directive(r.headers.get('content-security-policy'), 'frame-src')).toBe("frame-src 'none'");
      expect(await r.text()).not.toContain('<iframe');
    });
  }
});

describe('/watch for a PeerTube video', () => {
  const path = `/watch/peertube/a-script-alert-1-script-video/tilvids.com/${UUID}`; // the title of PEERTUBE_VIDEO
  test('fetches only the fixed details URL of that host, without following redirects', async () => {
    const f = fakeFetch({ peertube });
    await run(path, f);
    expect(f.calls).toHaveLength(1);
    expect(f.calls[0].url).toBe(`https://tilvids.com/api/v1/videos/${UUID}`);
    expect(f.calls[0].init.redirect).toBe('manual');
    expect(f.calls[0].init.headers['user-agent']).toBe('flisk-videos/1.0 (https://videos.flisk.si)');
  });
  test('the CSP allows framing exactly that one origin and nothing wider', async () => {
    const r = await run(path);
    expect(r.status).toBe(200);
    const policy = r.headers.get('content-security-policy');
    expect(directive(policy, 'frame-src')).toBe('frame-src https://tilvids.com https://player.vimeo.com');
    expect(policy).not.toContain('*');
    expect(policy).not.toMatch(/frame-src[^;]*https:(\s|;|$)/);
    expect(policy).not.toContain('child-src');
    expect(directive(policy, 'default-src')).toBe("default-src 'none'");
    expect(directive(policy, 'frame-ancestors')).toBe("frame-ancestors 'self' https://analytics.flisk.si");
    expect(directive(policy, 'img-src')).toBe("img-src 'self' data: https://flisk.si https://i.vimeocdn.com"); // the cards under "Watch next"
    expect(policy.split('tilvids.com')).toHaveLength(2); // the host appears once, in frame-src
  });
  test('the player is one sandboxed, lazy, no-referrer iframe on the embed URL', async () => {
    const h = await (await run(path)).text();
    expect(h.match(/<iframe/g)).toHaveLength(1);
    expect(h).toContain(`<iframe src="https://tilvids.com/videos/embed/${UUID}?p2p=0&amp;api=1"`);
    expect(h).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"');
    expect(h).toContain('referrerpolicy="no-referrer"');
    expect(h).toContain('allow="autoplay; fullscreen"');
    expect(h).toContain('loading="lazy"');
  });
  test('title, channel, description are escaped text; links to the original and to similar videos', async () => {
    const h = await (await run(path)).text();
    expect(h).toContain('<h1>A &lt;script&gt;alert(1)&lt;/script&gt; video</h1>');
    expect(h).not.toContain('<script>alert(1)');
    expect(h).toContain('<b>Chan &lt;x&gt;</b>');
    expect(h).toContain('Line one\nLine &lt;b&gt;two&lt;/b&gt; &amp; more');
    expect(h).toContain('1.2K views');
    expect(h).toContain('6 May 2020');
    expect(h).toContain('12:34');
    expect(h).toContain(`href="https://tilvids.com/videos/watch/${UUID}" rel="noopener noreferrer" target="_blank"`);
    expect(h).toContain('Open on tilvids.com');
    expect(h).toContain('More like this');
    // a form button: a link here sent crawlers from every video to a search and on to twenty more videos, without end
    expect(h).toContain('<form class="go" action="/search/a+%3Cscript%3Ealert(1)%3C%2Fscript%3E+video/open" method="get"><button class="btn" type="submit" data-flisk-event="more_like_this">');
    expect(h).not.toMatch(/href="\/(\?|search)/);
    expect(h).toContain('<meta name="robots" content="noindex">');
  });
  test('a long description is capped', async () => {
    const f = fakeFetch({ peertube: () => Response.json({ ...PEERTUBE_VIDEO, description: 'x'.repeat(50000) }) });
    const h = await (await run(path, f)).text();
    expect(h.match(/<div class="desc">(x+)/)[1].length).toBe(1500);
  });
  test('the short id works too', async () => {
    const r = await run(`/watch/peertube/a-script-alert-1-script-video/tilvids.com/${SHORT}`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain(`/videos/embed/${SHORT}?p2p=0&amp;api=1"`);
  });
  test('404 from the host is a 404 page with no player; after other failures nobody checked the video, so it says to try again', async () => {
    for (const status of [404, 403, 401, 410]) {
      const r = await run(path, fakeFetch({ peertube: () => new Response('', { status }) }));
      expect(r.status).toBe(404);
      expect(await r.text()).not.toContain('<iframe');
      expect(directive(r.headers.get('content-security-policy'), 'frame-src')).toBe("frame-src 'none'");
    }
    for (const bad of [() => new Response('', { status: 500 }), () => new Response('<html>', { status: 200 }), () => new Response('', { status: 302, headers: { location: 'http://127.0.0.1/' } }), () => { throw new Error('dns'); }]) {
      const r = await run(path, fakeFetch({ peertube: bad }));
      expect([r.status, r.headers.get('cache-control')]).toEqual([503, 'no-store']);
      const h = await r.text();
      expect(h).toContain('tilvids.com did not answer');
      expect(h).not.toContain('<iframe');
      expect(directive(r.headers.get('content-security-policy'), 'frame-src')).toBe("frame-src 'none'");
    }
  });
  test('details are cached for 10 minutes', async () => {
    const cache = fakeCache();
    const f = fakeFetch({ peertube });
    const target = { src: 'peertube', host: 'tilvids.com', id: UUID };
    await videoDetails(target, { fetch: f, cache });
    const again = await videoDetails(target, { fetch: f, cache });
    expect(f.calls).toHaveLength(1);
    expect(again.status).toBe('ok');
    expect([...cache.store.values()][0].headers.get('cache-control')).toBe('public, max-age=600');
  });
});

describe('/watch for an Internet Archive video', () => {
  const path = '/watch/archive/n1slv-september-29-2025/N1SLV_20250929_040000';
  test('embeds archive.org/embed, with the CSP framing exactly https://archive.org', async () => {
    const r = await run(path);
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('<iframe src="https://archive.org/embed/N1SLV_20250929_040000"');
    expect(h).toContain('sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"');
    expect(directive(r.headers.get('content-security-policy'), 'frame-src')).toBe('frame-src https://archive.org https://player.vimeo.com');
    expect(h).toContain('href="https://archive.org/details/N1SLV_20250929_040000"');
    expect(h).toContain('Open on archive.org');
    expect(h).toContain('N1SLV : September 29, 2025');
    expect(h).toContain('News &amp; weather'); // description: tags removed, text escaped
    expect(h).not.toContain('<script>alert');
    expect(h).toContain('N1 Slovenija, Other');
  });
  test('looks the identifier up in the Archive search (movies only), one request', async () => {
    const f = fakeFetch();
    await run(path, f);
    expect(f.calls).toHaveLength(1);
    const u = new URL(f.calls[0].url);
    expect(u.host).toBe('archive.org');
    expect(u.searchParams.get('q')).toBe(`identifier:"N1SLV_20250929_040000" AND mediatype:movies${archiveOnly()}`);
    expect(u.searchParams.get('rows')).toBe('1');
  });
  test('an identifier the Archive does not know is a 404; after an Archive failure it says to try again', async () => {
    const none = await run(path, fakeFetch({ archive: () => Response.json({ response: { numFound: 0, docs: [] } }) }));
    expect(none.status).toBe(404);
    expect(await none.text()).not.toContain('<iframe');
    const down = await run(path, fakeFetch({ archive: () => new Response('', { status: 503 }) }));
    expect(down.status).toBe(503);
    expect(await down.text()).not.toContain('<iframe');
  });
  test('a host parameter is ignored for the Archive: the embed origin is always archive.org', async () => {
    const r = await run(`${path}?host=evil.example.org`);
    expect(directive(r.headers.get('content-security-policy'), 'frame-src')).toBe('frame-src https://archive.org https://player.vimeo.com');
    expect(await r.text()).not.toContain('evil.example.org');
  });
});

describe('the CSP is per response', () => {
  test('a page frames only the players it shows or can preview, and an error page none', async () => {
    for (const path of ['/watch?src=bad', '/watch?src=archive&id=missing-video']) {
      const f = path.includes('missing') ? fakeFetch({ archive: () => Response.json({ response: { docs: [] } }) }) : undefined;
      expect(directive((await run(path, f)).headers.get('content-security-policy'), 'frame-src')).toBe("frame-src 'none'");
    }
    const a = await run(`/watch/peertube/a-script-alert-1-script-video/tilvids.com/${UUID}`);
    const b = await run(`/watch/peertube/a-script-alert-1-script-video/makertube.net/${UUID}`);
    expect(directive(a.headers.get('content-security-policy'), 'frame-src')).toBe('frame-src https://tilvids.com https://player.vimeo.com');
    expect(directive(b.headers.get('content-security-policy'), 'frame-src')).toBe('frame-src https://makertube.net https://player.vimeo.com');
  });
  test('csp() never widens: an invalid frame origin or image host is ignored', () => {
    for (const frameOrigin of ['https:', '*', 'https://*.example.org', 'http://a.example.org', 'https://a.example.org/x', 'https://127.0.0.1', 'https://a.example.org:8443', "'self'", null, undefined]) {
      expect([frameOrigin, directive(csp({ frameOrigin }), 'frame-src')]).toEqual([frameOrigin, "frame-src 'none'"]);
    }
    const p = csp({ imgHosts: ['a.example.org', 'a.example.org', 'evil.com/x', '*', 'localhost', '127.0.0.1', 'b.example.org'] });
    expect(directive(p, 'img-src')).toBe("img-src 'self' data: https://flisk.si https://a.example.org https://b.example.org");
    expect(p).not.toContain('script-src \'unsafe-inline\'');
    expect(directive(p, 'script-src')).toBe('script-src https://flisk.si https://flisk.sh');
  });
  test('embedUrl and embedOrigin are built from validated parts', () => {
    expect(embedUrl({ src: 'peertube', host: 'tilvids.com', id: UUID })).toBe(`https://tilvids.com/videos/embed/${UUID}?p2p=0`);
    expect(embedUrl({ src: 'archive', host: 'archive.org', id: 'abc' })).toBe('https://archive.org/embed/abc');
    expect(embedOrigin({ src: 'archive' })).toBe('https://archive.org');
    expect(embedOrigin({ src: 'peertube', host: 'tilvids.com' })).toBe('https://tilvids.com');
  });
});

describe('only videos of the trusted places play', () => {
  const at = (host) => `/watch/peertube/a-script-alert-1-script-video/${host}/${UUID}`; // the title of PEERTUBE_VIDEO
  const answer = (more) => fakeFetch({ peertube: () => Response.json({ ...PEERTUBE_VIDEO, ...more }) });
  const refused = async (path, f) => {
    const r = await run(path, f);
    const h = await r.text();
    expect([r.status, h.includes('<iframe'), h.includes('Search')]).toEqual([404, false, true]);
  };
  test('a server we do not follow is not asked', async () => {
    const f = answer();
    await refused(at('other.example.org'), f);
    expect(f.calls).toHaveLength(0);
  });
  test('a video that its server marks, or only knows from another server, does not play', async () => {
    await refused(at('tilvids.com'), answer({ nsfw: true }));
    await refused(at('tilvids.com'), answer({ isLocal: false }));
    expect((await run(at('tilvids.com'), answer({ nsfw: false, isLocal: true }))).status).toBe(200);
  });
  test('the page links to the report form, with its address and nothing else', async () => {
    const h = await (await run(at('tilvids.com'), answer())).text();
    const link = h.match(/https:\/\/github\.com\/flisk-sh\/videos\/issues\/new[^"]*/)[0].replaceAll('&amp;', '&');
    expect(link).toContain(encodeURIComponent('https://videos.flisk.si/watch/peertube/'));
    expect(h).toContain('Report this video');
  });
});

describe('an address with our own address pasted into it', () => {
  test('goes to the page that was meant, on this site only', async () => {
    for (const [path, to] of [['/https://videos.flisk.si/', '/'], ['/https://videos.flisk.si/search/nature', '/search/nature'], ['/de/https://videos.flisk.si/latest', '/de/latest'], ['/de/https://videos.flisk.si/de/latest', '/de/latest'], ['/https://videos.flisk.si/de/latest', '/de/latest']]) {
      const r = await run(path);
      expect([path, r.status, new URL(r.headers.get('location'), 'https://videos.flisk.si').href]).toEqual([path, 302, `https://videos.flisk.si${to}`]);
    }
    for (const path of ['/https://other.example.org/', '/https://videos.flisk.si.example.org/', '/https://videos.flisk.si//other.example.org/']) {
      const r = await run(path);
      const to = r.headers.get('location');
      expect([path, to === null || new URL(to, 'https://videos.flisk.si').host === 'videos.flisk.si']).toEqual([path, true]);
    }
  });
});

describe('a result from a hostile source cannot reach the page as markup or widen the CSP', () => {
  test('hosts, ids and thumbnails that do not validate never appear', async () => {
    const pic = (fileUrl) => [{ width: 640, height: 360, fileUrl }];
    const channel = { host: 'tilvids.com' };
    const evil = { data: [
      { uuid: UUID, name: 'ok', thumbnails: pic('https://img.example.org/a.jpg'), channel },
      { uuid: UUID, name: 'bad host', thumbnails: pic('https://a.example.org/a.jpg'), channel: { host: 'evil.com/x' } },
      { uuid: '"><img src=x onerror=alert(1)>', name: 'bad id', channel },
      { uuid: '55555555-2222-4333-8444-555555555555', name: 'bad thumb', thumbnails: pic('https://*.evil.com; script-src *'), channel },
      { uuid: '66666666-2222-4333-8444-555555555555', name: 'bad thumb 2', thumbnails: pic('https://127.0.0.1/a.jpg'), channel },
    ] };
    const r = await run('/search/x/peertube', fakeFetch({ servers: () => Response.json(evil) }));
    const h = await r.text();
    const policy = r.headers.get('content-security-policy');
    expect(directive(policy, 'img-src')).toBe("img-src 'self' data: https://flisk.si https://img.example.org");
    expect(h).not.toContain('evil.com');
    expect(h).not.toContain('onerror');
    expect(h).toContain('bad thumb'); // the video is kept, just without a thumbnail
    expect(h).not.toContain('127.0.0.1');
    expect(policy).not.toContain('script-src *');
  });
  test('httpsImage', () => {
    expect(httpsImage('https://a.example.org/x.jpg?y=1')).toBe('https://a.example.org/x.jpg?y=1');
    for (const u of ['', null, 'x', 'http://a.example.org/x', 'data:image/png;base64,AAA', 'https://a.example.org:444/x', 'https://u@a.example.org/x', `https://a.example.org/${'x'.repeat(2100)}`]) expect(httpsImage(u)).toBe('');
  });
});

describe('"More like this"', () => {
  const id = '11111111-2222-4333-8444-555555555555';
  const others = Array.from({ length: 5 }, (_, i) => ({ src: 'peertube', id: `22222222-2222-4333-8444-55555555555${i}`, host: 'makertube.net', title: `Other ${i}`, channel: 'C', topics: 'documentary trains' }));
  const own = { src: 'peertube', id, host: 'makertube.net', title: 'A long title that only this video has', channel: 'C', topics: 'documentary oddity trains' };
  test('asks for a topic that others have, because the title of a video finds only that video', () => {
    expect(similarSearch(own, [own, ...others])).toEqual({ q: 'trains' });
    for (const film of PICKS) {
      const { q } = similarSearch(film, []);
      expect([film.title, q, searchOurs(q).videos.filter((p) => p.id !== film.id).length > 3]).toEqual([film.title, q, true]);
    }
  });
  test('a video that is not ours is searched for by its title, everywhere', () => {
    expect(similarSearch({ src: 'archive', id: 'x' }, [], 'A Fox in Space')).toEqual({ q: 'A Fox in Space', src: 'open' });
  });
  test('a video we follow keeps its title when its server does not answer', async () => {
    const v = { ...own, snippet: 'About it.', duration: 600, published: '2026-01-02T00:00:00.000Z' };
    const d = await videoDetails({ src: 'peertube', host: own.host, id }, { fetch: fakeFetch(), cache: null, catalogue: async () => [v] });
    expect([d.status, d.silent, d.video.title, d.video.description]).toEqual(['ok', true, own.title, 'About it.']);
    // another server that claims the id of our video gets neither its title nor its picture and topics
    const other = { src: 'peertube', host: 'evil.example.org', id };
    expect((await videoDetails(other, { fetch: fakeFetch(), cache: null, catalogue: async () => [v] })).status).toBe('elsewhere');
    expect(titleAndTopics(other, [v]).title).toBe('');
    expect(similarSearch(other, [v])).toBe(null);
  });
  test('the page of a video we follow says when its server did not answer', async () => {
    const file = 'https://data.example.org/catalogue.json';
    const v = { ...own, text: 'About it.', duration: 600, published: '2026-01-02T00:00:00.000Z' };
    const fetch = fakeFetch({ over: (u) => (u === file ? Response.json({ videos: [v] }) : null) });
    const h = await (await handle(new Request(`https://videos.flisk.si${watchPath(v)}`), { CATALOGUE_URL: file }, { fetch, cache: null })).text();
    expect(h).toContain(`<h1>${own.title}</h1>`);
    expect(h).toContain('makertube.net did not answer');
  });
});
