import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { inLang, splitLang, watchPath } from '../src/paths.js';
import { BADGES_DE, FILMS_DE, ROWS_DE } from '../src/picks.de.js';
import { PICKS, pickRows } from '../src/picks.js';
import { TOPICS } from '../src/page.js';
import { searchOurs } from '../src/search.js';
import { WORDS } from '../src/words.js';
import { plainPath } from '../public/saved.js';
import { fakeFetch, htmlOf } from './fakes.js';

const ORIGIN = 'https://videos.flisk.si';
const get = (path, fetch = fakeFetch()) => handle(new Request(ORIGIN + path), { PUBLIC_ORIGIN: ORIGIN }, { fetch, cache: null });
const page = async (path) => htmlOf(await get(path), expect);
const film = PICKS.find((p) => p.src === 'vimeo');

describe('the words', () => {
  test('both languages have the same ones, of the same kind', () => {
    const shape = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === 'object' && k !== 'topics' ? shape(v) : typeof v]));
    expect(shape(WORDS.de)).toEqual(shape(WORDS.en));
  });
  test('every film of ours, row and topic has its German text, and there is none left over', () => {
    expect(Object.keys(FILMS_DE).sort()).toEqual(PICKS.map((p) => p.id).sort());
    expect(Object.keys(ROWS_DE).sort()).toEqual(pickRows.map((r) => r.key).sort());
    expect(Object.keys(WORDS.de.topics)).toEqual(TOPICS);
    const badges = new Set(PICKS.map((p) => p.badge));
    for (const b of Object.keys(BADGES_DE)) expect([b, badges.has(b)]).toEqual([b, true]);
  });
  test('numbers and dates are written the German way', () => {
    const { de } = WORDS;
    expect([de.views(1), de.views(1500), de.views(2500000), de.views(null), de.downloads(3)].map((s) => s.replace(/\s/g, ' '))).toEqual(['1 Aufruf', '1500 Aufrufe', '2,5 Mio. Aufrufe', '', '3 Downloads']);
    expect([de.date('2006-12-08T06:23:59Z'), de.date('x'), de.date(null)]).toEqual(['8. Dez. 2006', '', '']);
  });
});

describe('the addresses', () => {
  test('German has a prefix, English has none', () => {
    expect([inLang('en', '/latest'), inLang('de', '/latest'), inLang('de', '/')]).toEqual(['/latest', '/de/latest', '/de/']);
    expect(splitLang('/de/watch/a')).toEqual({ lang: 'de', path: '/watch/a' });
    for (const path of ['/', '/latest', '/dex', '/de']) expect(splitLang(path)).toEqual({ lang: 'en', path });
  });
  test('English stays the default, whatever the browser asks for', async () => {
    const res = await handle(new Request(`${ORIGIN}/`, { headers: { 'accept-language': 'de' } }), {}, { fetch: fakeFetch(), cache: null });
    expect(await htmlOf(res, expect)).toContain('<html lang="en">');
  });
  test('a redirect stays in German and keeps the source of the visit', async () => {
    for (const [from, to] of [
      ['/de', '/de/'],
      ['/de?utm_source=x', '/de/?utm_source=x'],
      ['/de/search?q=Natur&utm_source=x', '/de/search/natur?utm_source=x'],
      ['/de/latest/', '/de/latest'],
      [`/de/watch?src=vimeo&id=${film.id}`, `/de${watchPath(film)}`],
    ]) {
      const res = await get(from);
      expect([from, res.status, res.headers.get('location')]).toEqual([from, 302, to]);
    }
  });
  test('a page that does not exist says so in German', async () => {
    for (const path of ['/de/nope', '/de/de/', '/de//x.example', '/de/latest/nope']) {
      const res = await get(path);
      expect([path, res.status]).toEqual([path, 404]);
      expect(await res.text()).toContain('Seite nicht gefunden.');
    }
  });
});

describe('what search engines read', () => {
  const tags = (path) => `<link rel="alternate" hreflang="en" href="${ORIGIN}${path}"><link rel="alternate" hreflang="de" href="${ORIGIN}/de${path}"><link rel="alternate" hreflang="x-default" href="${ORIGIN}${path}">`;
  test('a page they may keep names itself and the same page in both languages, on both sides', async () => {
    for (const path of ['/', '/latest', '/latest/music', watchPath(film)]) {
      const [en, de] = [await page(path), await page(`/de${path}`)];
      for (const [lang, h, own] of [['en', en, path], ['de', de, `/de${path}`]]) {
        expect(h).toContain(`<html lang="${lang}">`);
        expect(h).toContain(`<link rel="canonical" href="${ORIGIN}${own}">${tags(path)}`);
        expect(h).toContain(`<meta property="og:url" content="${ORIGIN}${own}">`);
        expect(h).not.toContain('noindex');
      }
      expect(en).toContain(`<a class="lang" href="/de${path}" hreflang="de" lang="de"`);
      expect(de).toContain(`<a class="lang" href="${path}" hreflang="en" lang="en"`);
    }
  });
  test('a page they may not keep has no such tags, and its other language is behind a button', async () => {
    for (const path of ['/de/search/natur', '/de/watch/peertube/x/tube.example.org/11111111-2222-4333-8444-555555555555']) {
      const h = await page(path);
      expect(h).toContain('noindex');
      expect(h).not.toContain('rel="alternate"');
      expect(h).not.toContain('<a class="lang"');
      expect(h).toContain('<button class="lang" type="submit" lang="en"');
    }
  });
});

describe('the German pages', () => {
  test('every link and form of ours leads to a German page', async () => {
    for (const path of ['/de/', '/de/latest/technology', '/de/search/natur', `/de${watchPath(film)}`, '/de/cards']) {
      const h = (await page(path)).replace(/<a class="lang".*?<\/a>|<form class="go"[^>]*><button class="lang".*?<\/form>/g, '');
      const ours = [...h.matchAll(/<(?:a|form)\b[^>]*? (?:href|action)="(\/[^"]*)"/g)].map((m) => m[1]);
      expect([path, ours.length > 3]).toEqual([path, true]);
      expect([path, ours.filter((x) => !x.startsWith('/de/'))]).toEqual([path, []]);
    }
  });
  test('a film of ours is described in German, for people and for search engines', async () => {
    const h = await page(`/de${watchPath(film)}`);
    expect(h).toContain(`<div class="desc">${FILMS_DE[film.id]}</div>`);
    expect(JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(h)[1])).toMatchObject({ name: film.title, description: FILMS_DE[film.id] });
    expect(h).toContain('Als Nächstes ansehen');
    expect(h).not.toContain(film.snippet);
  });
  test('a German topic finds what the English one finds', async () => {
    for (const topic of TOPICS) expect([topic, searchOurs(WORDS.de.search(WORDS.de.topics[topic].toLowerCase())).videos.length]).toEqual([topic, searchOurs(topic).videos.length]);
    const h = await page('/de/search/natur');
    expect(h).toContain('Videos zu „natur“');
    expect(h.match(/<article/g).length).toBe((await page('/search/nature')).match(/<article/g).length);
    expect(await page('/search/natur')).not.toContain('value="nature"');
  });
  test('a video of ours with the typed word itself in its title is found too', async () => {
    const url = 'https://data.example.org/catalogue.json';
    const videos = [['1', 'Klima und Netze'], ['2', 'Climate and grids'], ['3', 'Klima']].map(([n, title]) => ({ src: 'peertube', id: `11111111-2222-4333-8444-55555555555${n}`, host: 'tube.example.org', title, channel: 'C', duration: 600, published: '2026-12-01T00:00:00.000Z', topics: 'x' }));
    const fetch = fakeFetch({ over: (u) => (u === url ? Response.json({ videos }) : null) });
    const found = async (path) => [...(await (await handle(new Request(ORIGIN + path), { CATALOGUE_URL: url }, { fetch, cache: null })).text()).matchAll(/<h3><a[^>]*>([^<]*)/g)].map((m) => m[1]);
    const all = await found('/de/search/klima');
    for (const [, title] of [['1', 'Klima und Netze'], ['2', 'Climate and grids'], ['3', 'Klima']]) expect(all.filter((x) => x === title)).toEqual([title]);
    expect(await found('/de/search/klima+und+netze')).toEqual(['Klima und Netze']);
  });
  test('the button for the other language takes the words along in that language', async () => {
    expect(await page('/de/search/natur/vimeo')).toContain('action="/search/nature/vimeo"');
    expect(await page('/search/nature/vimeo')).toContain('action="/de/search/natur/vimeo"');
    expect(await page('/de/search/berlin')).toContain('action="/search/berlin"');
  });
  test('another site gets the words as they were typed, and our own films stay above its videos', async () => {
    const fetch = fakeFetch();
    const h = await (await get('/de/search/musik/open', fetch)).text();
    expect(fetch.calls.find((c) => c.url.includes('sepiasearch')).url).toContain('search=musik&');
    expect(h).toContain('class="srcb vimeo"');
  });
  test('what is saved has the address without a language, so one list serves both', async () => {
    expect([plainPath('/de/watch/vimeo/a/1'), plainPath('/watch/vimeo/a/1')]).toEqual(['/watch/vimeo/a/1', '/watch/vimeo/a/1']);
    expect(await page(`/de${watchPath(film)}`)).toContain(`data-path="${watchPath(film)}"`);
  });
});
