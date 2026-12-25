import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { openSearchXml, SEARCH_LINK, OPENSEARCH_TYPE } from '../src/opensearch.js';
import { fakeFetch } from './fakes.js';

const deps = () => ({ fetch: fakeFetch(), cache: null });
const get = (path, init) => handle(new Request(`https://videos.flisk.si${path}`, init), { PUBLIC_ORIGIN: 'https://videos.flisk.si' }, deps());
const png = async (path) => {
  const r = await get(path);
  expect(r.status).toBe(200);
  expect(r.headers.get('content-type')).toBe('image/png');
  const b = new Uint8Array(await r.arrayBuffer());
  expect(Array.from(b.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(String.fromCharCode(...b.slice(12, 16))).toBe('IHDR');
  const v = new DataView(b.buffer);
  return [v.getUint32(16), v.getUint32(20)];
};

describe('OpenSearch descriptor', () => {
  test('/opensearch.xml is an OpenSearch description with the search template', async () => {
    const r = await get('/opensearch.xml');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe(OPENSEARCH_TYPE);
    const xml = await r.text();
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/"');
    expect(xml).toContain('<ShortName>flisk videos</ShortName>');
    expect(xml).toContain('<Url type="text/html" method="get" template="https://videos.flisk.si/?q={searchTerms}"/>');
    expect(xml).toContain('<Image width="16" height="16" type="image/png">https://videos.flisk.si/icon-16.png</Image>');
    expect(xml.trimEnd().endsWith('</OpenSearchDescription>')).toBe(true);
  });

  test('the icon in the descriptor is a real 16x16 PNG (the size Chromium accepts), the product icon is 512x512', async () => {
    expect(await png('/icon-16.png')).toEqual([16, 16]);
    expect(await png('/icon-512.png')).toEqual([512, 512]);
    expect(await png('/favicon.ico')).toEqual([512, 512]);
  });

  test('/icon.svg is the delivered icon: one svg, no tile, no script', async () => {
    const r = await get('/icon.svg');
    expect(r.headers.get('content-type')).toBe('image/svg+xml');
    const svg = await r.text();
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('aria-label="Videos"');
    expect(svg).not.toContain('<script');
  });

  test('HEAD answers with the headers and no body', async () => {
    const r = await get('/opensearch.xml', { method: 'HEAD' });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe(OPENSEARCH_TYPE);
    expect(await r.text()).toBe('');
  });

  test('the template follows PUBLIC_ORIGIN, so a local copy advertises itself', () => {
    const xml = openSearchXml('http://localhost:8803/');
    expect(xml).toContain('template="http://localhost:8803/?q={searchTerms}"');
    expect(xml).toContain('<moz:SearchForm>http://localhost:8803/</moz:SearchForm>');
  });

  test('the template is a real search: filling it in reaches the result page for that query', async () => {
    const xml = await (await get('/opensearch.xml')).text();
    const template = xml.match(/template="([^"]+)"/)[1];
    const to = await handle(new Request(template.replace('{searchTerms}', encodeURIComponent('ljubljana film'))), {}, deps());
    expect([to.status, to.headers.get('location')]).toEqual([302, '/search/ljubljana+film']);
    const r = await get(to.headers.get('location'));
    expect(r.status).toBe(200);
    const h = await r.text();
    expect(h).toContain('value="ljubljana film"');
    expect(h).toContain('Ljubljana film'); // a result from the fake Internet Archive answer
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
    expect(await (await get('/robots.txt')).text()).toBe('User-agent: *\nAllow: /$\nDisallow: /?\nDisallow: /search\nDisallow: /watch\nDisallow: /api/\n');
  });
});
