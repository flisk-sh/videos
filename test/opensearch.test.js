import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { SEARCH_LINK, OPENSEARCH_TYPE } from '../src/opensearch.js';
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
    for (const name of ['icon.svg', 'icon-512.png', 'icon-16.png', 'favicon.ico', 'opensearch.xml', 'robots.txt', 'watched.js']) {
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
    expect(xml).toContain('<Url type="text/html" method="get" template="https://videos.flisk.si/?q={searchTerms}"/>');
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

describe('robots.txt', () => {
  test('allows the home page only', async () => {
    expect(await file('robots.txt').text()).toBe('User-agent: *\nAllow: /$\nDisallow: /?\nDisallow: /search\nDisallow: /watch\nDisallow: /cards\nDisallow: /api/\n');
  });
});
