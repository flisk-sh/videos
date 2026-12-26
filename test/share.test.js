// What a shared link shows, and the headings and names that a screen reader needs (docs/adr/0013).
import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { PICKS, findPick } from '../src/picks.js';
import { watchPath } from '../src/paths.js';
import { fakeFetch, PEERTUBE_VIDEO } from './fakes.js';

const run = async (path, fetch = fakeFetch()) => (await handle(new Request(`https://videos.flisk.si${path}`), {}, { fetch, cache: null })).text();
const tag = (h, name) => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)">`).exec(h)?.[1];

describe('a shared link', () => {
  test('to one of our films shows its title, what it is about and its picture', async () => {
    const film = findPick('vimeo', '1242476309');
    const h = await run(watchPath(film));
    expect(tag(h, 'og:title')).toBe('Stalin Boys');
    expect(tag(h, 'og:description')).toBe(film.snippet);
    expect(tag(h, 'og:image')).toBe(film.thumbnail.replace(/_640$/, '_1280'));
    expect(tag(h, 'og:url')).toBe(`https://videos.flisk.si${watchPath(film)}`);
    expect(tag(h, 'twitter:card')).toBe('summary_large_image');
  });
  test('to a video that is not ours is escaped, short, and has our icon', async () => {
    const h = await run('/watch/peertube/a-script-alert-1-script-video/video.igem.org/ea93f187-4ac1-4d1a-acdb-5d9ff733563f', fakeFetch({ peertube: () => Response.json({ ...PEERTUBE_VIDEO, description: `"><b>${'x '.repeat(400)}` }) }));
    expect(tag(h, 'og:title')).toBe('A &lt;script&gt;alert(1)&lt;/script&gt; video');
    expect(tag(h, 'og:description')).toStartWith('&quot;&gt;&lt;b&gt;x x');
    expect(tag(h, 'og:description').length).toBeLessThan(230);
    expect(tag(h, 'og:image')).toBe('https://videos.flisk.si/icon-512.png');
    expect(tag(h, 'twitter:card')).toBe('summary');
  });
  test('names its own address for search engines, unless they may not keep the page', async () => {
    const canonical = async (path) => /<link rel="canonical" href="([^"]*)">/.exec(await run(path))?.[1];
    const film = findPick('vimeo', '1242476309');
    expect(await canonical('/')).toBe('https://videos.flisk.si/');
    expect(await canonical('/latest/music')).toBe('https://videos.flisk.si/latest/music');
    expect(await canonical(watchPath(film))).toBe(`https://videos.flisk.si${watchPath(film)}`);
    expect(await canonical('/search/space')).toBeUndefined();
    expect(await canonical('/nope')).toBeUndefined();
  });
  test('to the home page or to new videos has a picture', async () => {
    expect(tag(await run('/'), 'og:image')).toContain('https://i.vimeocdn.com/');
    const h = await run('/latest/music');
    expect(tag(h, 'og:url')).toBe('https://videos.flisk.si/latest/music');
    expect(tag(h, 'og:image')).toContain('https://i.vimeocdn.com/');
  });
});

test('every page has one main heading, and the filters have names', async () => {
  for (const path of ['/', '/latest', '/search/music', '/nope', '/watch', watchPath(PICKS[0])]) expect([path, (await run(path)).match(/<h1/g)?.length]).toEqual([path, 1]);
  const h = await run('/search/music');
  expect(h).toContain('role="group" aria-label="Length"');
  expect(h).toContain('role="group" aria-label="Source"');
  expect(h).not.toContain('<label>');
});
