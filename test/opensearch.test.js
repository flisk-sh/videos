import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { SEARCH_LINK, OPENSEARCH_TYPE } from '../src/opensearch.js';
import { sitemap } from '../scripts/sitemap.js';
import { watchPage } from '../src/page.js';
import { watchPath } from '../src/paths.js';
import { PICKS } from '../src/picks.js';
import { fakeFetch } from './fakes.js';

const deps = () => ({ fetch: fakeFetch(), cache: null });
const get = (path, init) => handle(new Request(`https://videos.flisk.si${path}`, init), { PUBLIC_ORIGIN: 'https://videos.flisk.si' }, deps());
const file = (name) => Bun.file(new URL(`../public/${name}`, import.meta.url));
const png = async (name) => {
  const b = new Uint8Array(await file(name).arrayBuffer());
  expect(Array.from(b.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(String.fromCharCode(...b.slice(12, 16))).toBe('IHDR');
  const v = new DataView(b.buffer);
  return [v.getUint32(16), v.getUint32(20)];
};

describe('fixed files', () => {
  test('the Worker answers none of them, so Cloudflare does not count them', async () => {
    for (const name of ['icon.svg', 'icon-512.png', 'icon-16.png', 'favicon.ico', 'opensearch.xml', 'robots.txt', 'sitemap.xml', 'watched.js', 'saved.js', 'play.js']) {
      expect([name, await file(name).exists()]).toEqual([name, true]);
      expect([name, (await get(`/${name}`)).status]).toEqual([name, 404]);
    }
    const headers = await file('_headers').text();
    expect(headers).toContain(`/opensearch.xml\n  Cache-Control: public, max-age=86400\n  Content-Type: ${OPENSEARCH_TYPE}`);
  });
  test('opensearch.xml is an OpenSearch description with the search template', async () => {
    const xml = await file('opensearch.xml').text();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/"');
    expect(xml).toContain('<ShortName>flisk videos</ShortName>');
    expect(xml).toContain('<Url type="text/html" method="get" template="https://videos.flisk.si/search?q={searchTerms}"/>');
    expect(xml).toContain('<Image width="16" height="16" type="image/png">https://videos.flisk.si/icon-16.png</Image>');
    expect(xml.trimEnd().endsWith('</OpenSearchDescription>')).toBe(true);
  });
  test('the icon in the descriptor is a real 16x16 PNG (the size Chromium accepts), the product icon is 512x512', async () => {
    expect(await png('icon-16.png')).toEqual([16, 16]);
    expect(await png('icon-512.png')).toEqual([512, 512]);
    expect(await png('favicon.ico')).toEqual([512, 512]);
  });
  test('icon.svg is the delivered icon: one svg, no tile, no script', async () => {
    const svg = await file('icon.svg').text();
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('aria-label="Videos"');
    expect(svg).not.toContain('<script');
  });
  test('the template is a real search: filling it in reaches the result page for that query', async () => {
    const xml = await file('opensearch.xml').text();
    const template = xml.match(/template="([^"]+)"/)[1];
    const to = await handle(new Request(template.replace('{searchTerms}', encodeURIComponent('ljubljana film'))), {}, deps());
    expect([to.status, to.headers.get('location')]).toEqual([302, '/search/ljubljana+film']);
    const r = await get(to.headers.get('location'));
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('value="ljubljana film"');
    expect(h).toContain('action="/search/ljubljana+film/open"');
  });
});

describe('pages advertise the descriptor', () => {
  test('home and result pages carry the relative <link rel="search"> tag', async () => {
    expect(SEARCH_LINK).toBe(`<link rel="search" type="${OPENSEARCH_TYPE}" title="flisk videos" href="/opensearch.xml">`);
    expect(await (await get('/')).text()).toContain(SEARCH_LINK);
    expect(await (await get('/search/ljubljana')).text()).toContain(SEARCH_LINK);
  });
});

describe('what robots may read', () => {
  // The rule of RFC 9309: the longest path that matches decides, and "allow" wins a tie.
  const allowed = async (path) => {
    const rules = (await file('robots.txt').text()).split('\n').map((l) => /^(Allow|Disallow): (.+)$/.exec(l)).filter(Boolean);
    const hits = rules.filter(([, , p]) => (p.endsWith('$') ? path === p.slice(0, -1) : path.startsWith(p))).sort((a, b) => b[2].length - a[2].length || (a[1] === 'Allow' ? -1 : 1));
    return hits[0]?.[1] !== 'Disallow';
  };
  test('the home page, new videos and our own films, and no search or video of others', async () => {
    for (const path of ['/', '/latest/music', watchPath(PICKS[0])].flatMap((p) => [p, `/de${p}`])) expect([path, await allowed(path)]).toEqual([path, true]);
    for (const path of ['/de/?q=x', '/de/search/space', '/de/watch/archive/x/y', '/de/cards', '/?q=x', '/search/space', '/watch?src=vimeo&id=1', '/watch/peertube/x/a.example.org/1', '/watch/archive/x/y', '/cards', '/api/search?q=x']) expect([path, await allowed(path)]).toEqual([path, false]);
  });
  test('the sitemap is up to date (if not: bun scripts/sitemap.js) and lists only pages that are open', async () => {
    const xml = await file('sitemap.xml').text();
    expect(xml).toBe(sitemap());
    const paths = [...xml.matchAll(/<loc>https:\/\/videos\.flisk\.si([^<]*)<\/loc>/g)].map((m) => m[1]);
    expect(paths.length).toBeGreaterThan(50);
    for (const path of paths) expect([path, await allowed(path)]).toEqual([path, true]);
    for (const path of [paths[1], paths.at(-1)]) {
      const r = await get(path);
      expect([path, r.status, (await r.text()).includes('noindex')]).toEqual([path, 200, false]);
    }
  });
  test('a film page describes the film, and text in it cannot end the script', async () => {
    const h = await (await get(watchPath(PICKS[0]))).text();
    const data = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(h)[1]);
    expect(data).toMatchObject({ '@type': 'VideoObject', name: PICKS[0].title, description: PICKS[0].snippet, uploadDate: PICKS[0].published, duration: `PT${PICKS[0].duration}S` });
    const t = watchPage({ src: 'vimeo', host: 'vimeo.com', id: '1', video: { ...PICKS[0], title: '</script><b>', description: '' }, known: PICKS[0] });
    expect(t).toContain('"name":"\\u003c/script>\\u003cb>"');
  });
  test('a video that is not ours stays out of search engines', async () => {
    const h = await (await get('/watch/peertube/x/tube.example.org/11111111-2222-4333-8444-555555555555')).text();
    expect(h).toContain('<meta name="robots" content="noindex">');
    expect(h).not.toContain('ld+json');
  });
});
