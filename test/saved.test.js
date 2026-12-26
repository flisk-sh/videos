import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { PICKS } from '../src/picks.js';
import { watchPath } from '../src/paths.js';
import { KEEP, isSaved, keyOf, readSaved, withVideo, without } from '../public/saved.js';
import { fakeCache, fakeFetch, htmlOf } from './fakes.js';

const get = (path) => handle(new Request(`https://videos.flisk.si${path}`), { PUBLIC_ORIGIN: 'https://videos.flisk.si' }, { fetch: fakeFetch(), cache: fakeCache() });
const video = (id, at = 1, more = {}) => ({ path: `/watch/vimeo/a-film/${id}`, title: `Film ${id}`, channel: 'C', length: '4:05', image: 'https://i.vimeocdn.com/x', at, ...more });

describe('the list', () => {
  test('knows a video by its source, server and id, not by the title in its address', () => {
    expect(keyOf('/watch/vimeo/a-film/1')).toBe('vimeo/1');
    expect(isSaved([video(1)], '/watch/vimeo/another-title/1')).toBe(true);
    expect(isSaved([video(1)], '/watch/archive/a-film/1')).toBe(false);
    expect(keyOf('/watch/peertube/a/one.example/7')).not.toBe(keyOf('/watch/peertube/a/two.example/7'));
  });
  test('is newest first, has each video once, and puts one that was removed back in its place', () => {
    const list = [video(3, 30), video(2, 20), video(1, 10)];
    expect(withVideo(list, video(1, 40)).map((v) => v.title)).toEqual(['Film 1', 'Film 3', 'Film 2']);
    const less = without(list, video(2).path);
    expect(less).toHaveLength(2);
    expect(withVideo(less, list[1])).toEqual(list);
  });
  test('has a limit, and the oldest goes first', () => {
    const full = Array.from({ length: KEEP }, (_, i) => video(i, KEEP - i));
    const list = withVideo(full, video('new', KEEP + 1));
    expect(list).toHaveLength(KEEP);
    expect(list[0].title).toBe('Film new');
    expect(isSaved(list, full.at(-1).path)).toBe(false);
  });
  test('leaves out what is not ours, and never links anywhere but to a watch page', () => {
    expect(readSaved(JSON.stringify([video(1)]))).toEqual([video(1)]);
    for (const path of ['javascript:alert(1)', 'https://x.example/watch/vimeo/a/1', '//x.example', '/watch/other/a/1', '/watch/vimeo/a/1?x', '/', 5, null]) expect(readSaved(JSON.stringify([video(1, 1, { path })]))).toEqual([]);
    expect(readSaved(JSON.stringify([video(1, 1, { image: 'data:x', channel: 5 })]))[0]).toMatchObject({ image: '', channel: '' });
    for (const bad of [null, '', '{', '{}', '5', 'null', '[null,5]']) expect(readSaved(bad)).toEqual([]);
  });
});

describe('the pages', () => {
  const pick = PICKS.find((p) => p.src === 'vimeo');
  test('every page with cards loads the script before the one of Flisk Analytics, and may run it', async () => {
    for (const path of ['/', '/latest', '/search/space', watchPath(pick)]) {
      const res = await get(path);
      const body = await htmlOf(res, expect);
      expect(res.headers.get('content-security-policy')).toContain(' https://videos.flisk.si/saved.js;');
      expect(body.indexOf('src="/saved.js"')).toBeGreaterThan(0);
      expect(body.indexOf('src="/saved.js"')).toBeLessThan(body.indexOf('flisk.sh/a.js'));
    }
  });
  test('the home page has the row empty and hidden, and may show the pictures of a wider search', async () => {
    const res = await get('/');
    expect(await htmlOf(res, expect)).toMatch(/<section class="rowsec" id="saved" hidden>.*<div class="row"><\/div><\/section>/);
    // public/watched.js takes every .forget on the page for a "Clear history" button.
    expect((await (await get('/')).text()).match(/<section[^>]* id="saved".*?<\/section>/)[0]).not.toContain('forget');
    for (const host of ['https://sepiasearch.org', 'https://archive.org']) expect(res.headers.get('content-security-policy')).toContain(host);
  });
  test('a watch page has a hidden button that says which video it is', async () => {
    const body = await htmlOf(await get(watchPath(pick)), expect);
    const button = /<button[^>]* class="btn save" hidden[^>]*>/.exec(body)[0];
    expect(button).toContain(`data-path="${watchPath(pick)}"`);
    expect(button).toContain(`data-image="${pick.thumbnail}"`);
  });
  test('a video that nobody could tell the title of cannot be saved', async () => {
    const body = await htmlOf(await get('/watch/peertube/video/tube.example.org/11111111-2222-4333-8444-555555555555'), expect);
    expect(body).not.toContain('class="btn save"');
  });
});
