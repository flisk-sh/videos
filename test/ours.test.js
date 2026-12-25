// The search of our own videos (src/search.js, docs/adr/0015).
import { describe, expect, test } from 'bun:test';
import { searchOurs } from '../src/search.js';
import { handle } from '../src/index.js';
import { fakeFetch } from './fakes.js';

const v = (title, topics = '', snippet = '', more = {}) => ({ src: 'peertube', id: title, title, topics, snippet, channel: 'C', published: '2025-01-01T00:00:00.000Z', ...more });
const titles = (q, all) => searchOurs(q, all).videos.map((x) => x.title);

describe('searchOurs', () => {
  test('a word in the title comes before one in the topics, and that before one in the description', () => {
    const all = [v('A', '', 'All about volcanoes.'), v('B', 'volcanoes'), v('The volcano'), v('D')];
    expect(titles('volcano', all)).toEqual(['The volcano', 'B', 'A']);
  });
  test('singular and plural are the same word, both ways', () => {
    const all = [v('One city, two boxes'), v('Cities of the train'), v('A movie series')];
    expect(titles('cities', all)).toEqual(['One city, two boxes', 'Cities of the train']);
    expect(titles('city', all)).toEqual(['One city, two boxes', 'Cities of the train']);
    expect(titles('trains', all)).toEqual(['Cities of the train']);
    expect(titles('box', all)).toEqual(['One city, two boxes']);
    expect(titles('series', all)).toEqual(['A movie series']);
  });
  test('words that only look like a plural stay whole, and a short word does not find longer ones', () => {
    const all = [v('A new market'), v('Mars, the news'), v('Artificial light'), v('Bus art')];
    expect(titles('mars', all)).toEqual(['Mars, the news']);
    expect(titles('news', all)).toEqual(['Mars, the news']);
    expect(titles('art', all)).toEqual(['Bus art']);
    expect(titles('bus', all)).toEqual(['Bus art']);
  });
  test('the beginning of a word is enough in a title, not in a description', () => {
    expect(titles('volc', [v('Volcano'), v('B', '', 'A volcano.')])).toEqual(['Volcano']);
  });
  test('filler words are left out, unless there is nothing else', () => {
    const all = [v('Birds'), v('The Who')];
    expect(titles('the best videos about birds', all)).toEqual(['Birds']);
    expect(titles('the who', all)).toEqual(['The Who']);
  });
  test('a year helps, and nothing has to have it', () => {
    const old = v('Space one', 'documentary');
    const now = v('Space two', 'documentary', '', { published: '2026-02-01T00:00:00.000Z' });
    expect(titles('best documentary 2026', [old, now])).toEqual(['Space two', 'Space one']);
    expect(titles('space 2026', [old, now])).toEqual(['Space one', 'Space two']);
    expect(titles('leipzig 1989', [v('Leipzig'), v('Leipzig, 1989')])).toEqual(['Leipzig, 1989', 'Leipzig']);
  });
  test('"documentary" finds documentaries, and "film" finds everything', () => {
    const all = [v('A', 'documentary'), v('B', 'linux')];
    expect(titles('documentary', all)).toEqual(['A']);
    expect(titles('films', all)).toEqual(['A', 'B']);
  });
  test('when nothing has every word, those with at least half are given and said to be close', () => {
    const all = [v('War and peace'), v('World war story'), v('Birds')];
    expect(searchOurs('world war 2', all)).toMatchObject({ close: true, videos: [{ title: 'World war story' }] });
    expect(searchOurs('war', all).close).toBe(false);
    expect(searchOurs('zzz yyy', all)).toEqual({ videos: [], close: false });
    for (const q of ['', '?!', null]) expect(searchOurs(q, all).videos).toEqual([]);
  });
});

test('the page says when the results are only close, and a wider search does not mix them in', async () => {
  const run = async (path) => (await handle(new Request(`https://videos.flisk.si${path}`), {}, { fetch: fakeFetch(), cache: null })).text();
  expect(await run('/search/repair+shop+zzz')).toContain('Nothing here has all of these words. These come close.');
  expect(await run('/search/repair+shop')).not.toContain('come close');
  expect(await run('/search/repair+shop+zzz/open')).not.toContain('The Last Repair Shop');
});
