import { PEERTUBE_HOSTS } from '../src/trusted.js';
import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { spread } from '../src/sources.js';
import { homePage, TOPICS } from '../src/page.js';
import { fakeFetch, htmlOf } from './fakes.js';

const run = (path = '/', fetch = fakeFetch(), init, cache = null) => handle(new Request(`https://videos.flisk.si${path}`, init), {}, { fetch, cache });
const imgSrc = (res) => /img-src ([^;]*);/.exec(res.headers.get('content-security-policy'))[1];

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
  test('topic chips, no rows of videos nobody checked, how it works, and the usual home basics', async () => {
    const r = await run('/');
    const h = await htmlOf(r, expect);
    expect(h).toContain('name="q"');
    expect(h).not.toContain('YouTube'); // only pages that show something of YouTube name it
    expect(h).toContain('https://flisk.si/assets/bar.js');
    expect(h).toContain('https://flisk.si/assets/footer.js');
    expect(r.headers.get('content-security-policy')).not.toMatch(/frame-src[^;]*(\*|https:[ ;])/);
    for (const t of ['Science', 'History', 'Art']) expect(h).toContain(`<a class="chip" href="/search/${t.toLowerCase()}">${t}</a>`);
    expect(TOPICS).toEqual(['Science', 'Nature', 'Space', 'History', 'Music', 'Documentary', 'Education', 'Technology', 'AI', 'Art', 'Cooking', 'Sport', 'Travel']);
    expect(h).not.toContain('/search/space'); // none of our own films matches it, so the chip would open an empty page
    expect(h).not.toContain('Popular on PeerTube');
    expect(h).not.toContain('Classic films and shorts');
    expect(h).not.toContain('/watch/peertube/');
    // how it works: sources with links, the search engine settings, the API example
    expect(h).toContain('How it works');
    for (const link of ['https://joinpeertube.org', 'https://archive.org/details/movies']) expect(h).toContain(`href="${link}"`);
    expect(h).toContain('<code>flisk videos</code>');
    expect(h).toContain('<code>v</code>');
    expect(h).toContain('<code>https://videos.flisk.si/search?q=%s</code>');
    expect(h).toContain('<pre><code>curl &#39;https://videos.flisk.si/api/search?q=ljubljana&#39;</code></pre>');
  });
  test('a topic has a chip only when it opens at least four videos, and gets it back by itself', async () => {
    expect(await (await run('/')).text()).not.toContain('/search/cooking'); // one film
    const url = 'https://data.example.org/catalogue.json';
    const home = async (n) => {
      const videos = Array.from({ length: n }, (_, i) => ({ src: 'peertube', id: `11111111-2222-4333-8444-55555555555${i}`, host: 'tube.example.org', title: `Dish ${i}`, channel: 'C', duration: 600, published: '2026-12-01T00:00:00.000Z', topics: 'cooking' }));
      const fetch = fakeFetch({ over: (u) => (u === url ? Response.json({ videos }) : null) });
      return (await handle(new Request('https://videos.flisk.si/'), { CATALOGUE_URL: url }, { fetch, cache: null })).text();
    };
    expect(await home(2)).not.toContain('/search/cooking');
    expect(await home(3)).toContain('<a class="chip" href="/search/cooking">Cooking</a>');
  });
  test('"Surprise me" is a search for one of the topics', async () => {
    const h = await (await run('/')).text();
    expect(h).toMatch(/<a href="\/(search|latest\/technology)[a-z/]*">Surprise me<\/a>/);
    for (const [random, topic] of [[() => 0, 'science'], [() => 0.999, 'travel']]) expect(homePage({ random })).toContain(`<a href="/search/${topic}">Surprise me</a>`);
  });
  test('the film of the day is not in the rows again, and only a list of results names where a video plays', async () => {
    let h;
    for (const day of ['2026-12-26', '2027-01-03']) { // one from "New documentaries", one from "Nature and science"
      h = await (await handle(new Request('https://videos.flisk.si/'), {}, { fetch: fakeFetch(), cache: null, now: () => Date.parse(day) })).text();
      const [, path] = /<section class="feat"[^>]*><a class="th" href="([^"]+)"/.exec(h);
      expect(h).not.toContain(`<h3><a href="${path}"`);
    }
    expect(h).not.toContain('class="srcb');
    expect(await (await run('/search/history')).text()).toContain('<span class="srcb vimeo">Vimeo</span>');
  });
  test('the home view asks no live source at all', async () => {
    const f = fakeFetch();
    await run('/', f);
    expect(f.calls).toHaveLength(0);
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
});

describe('home cache and CSP', () => {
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
    expect(imgSrc(r)).toBe(`'self' data: https://flisk.si ${['archive.org', 'i.vimeocdn.com', 'sepiasearch.org', ...PEERTUBE_HOSTS].sort().map((h) => `https://${h}`).join(' ')} https://*.archive.org`);
    expect(imgSrc(r)).not.toMatch(/\shttps:(\s|$)/);
    const hosts = [...(await r.clone().text()).matchAll(/<img src="https:\/\/([^/"]+)\//g)].map((m) => m[1]);
    expect([...new Set(hosts)].sort()).toEqual(['archive.org', 'i.vimeocdn.com']);
    const policy = r.headers.get('content-security-policy');
    for (const part of ["default-src 'none'", "style-src 'self' 'unsafe-inline' https://flisk.si", 'font-src https://raw.githubusercontent.com', 'script-src https://flisk.si https://flisk.sh', "connect-src 'self' https://analytics.flisk.si https://flisk.sh", 'frame-src https://player.vimeo.com', "form-action 'self'", "frame-ancestors 'self' https://analytics.flisk.si", "base-uri 'none'"]) expect(policy).toContain(part);
    expect(policy).not.toContain("frame-ancestors 'none'");
  });
  test('neither a home page without the catalogue nor a search page is kept by browsers', async () => {
    expect((await run('/')).headers.get('cache-control')).toBe('no-store');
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
  test('a search (?q=) is not the home: it has no home content and asks no live source', async () => {
    const f = fakeFetch();
    const h = await (await run('/search/ljubljana', f)).text();
    expect(f.calls).toHaveLength(0);
    expect(h).not.toContain('How it works');
  });
});
