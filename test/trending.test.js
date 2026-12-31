import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { parseTrending } from '../src/trending.js';
import { fakeFetch } from './fakes.js';

const URL_ = 'https://ranker.flisk.si/api/v1/videos';
const answer = {
  items: [
    { title: 'A camera that works like an eye [video]', url: 'https://www.youtube.com/watch?v=abcdefghijk', image: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', by: 'YouTube', points: 180, published: '2026-12-30' },
    { title: '<script>x</script>', url: 'https://vimeo.com/987654321', image: 'https://evil.example/i.png', points: 9 },
    { title: 'Elsewhere', url: 'https://evil.example/watch?v=abcdefghijk' },
  ],
  more: [{ title: 'A talk', url: 'https://media.ccc.de/v/40c3-1-a-talk', image: 'https://static.media.ccc.de/a.jpg', views: 500, by: '40C3' }],
};

test('only videos of the three places get in, with pictures from their own hosts', () => {
  const { talked, talks } = parseTrending(answer);
  expect(talked.map((v) => v.url)).toEqual(['https://www.youtube.com/watch?v=abcdefghijk', 'https://vimeo.com/987654321']);
  expect(talked[0].title).toBe('A camera that works like an eye');
  expect(talked[1].thumbnail).toBe('');
  expect(talks).toHaveLength(1);
});

test('the home page has the row and /trending has all of it, in both languages', async () => {
  const fetch = fakeFetch({ over: (u) => (u === URL_ ? Response.json(answer) : null) });
  const get = (path) => handle(new Request(`https://videos.flisk.si${path}`), { TRENDING_URL: URL_ }, { fetch, cache: null });
  const home = await get('/');
  const page = await home.text();
  expect(page).toContain('Trending today');
  expect(page).toContain('href="/trending"');
  expect(page).not.toContain('<script>x');
  expect(home.headers.get('content-security-policy')).toContain('https://i.ytimg.com');
  expect(await (await get('/trending')).text()).toContain('New conference talks');
  expect(await (await get('/de/trending')).text()).toContain('Neue Konferenzvorträge');
});

test('without an answer the home page is as before', async () => {
  const fetch = fakeFetch({ over: (u) => (u === URL_ ? new Response('', { status: 503 }) : null) });
  const res = await handle(new Request('https://videos.flisk.si/'), { TRENDING_URL: URL_ }, { fetch, cache: null });
  expect(await res.text()).not.toContain('Trending today');
});

test('a trending video is an ordinary card that opens and plays on our watch page', async () => {
  const fetch = fakeFetch({ over: (u) => (u === URL_ ? Response.json(answer) : null) });
  const get = (path) => handle(new Request(`https://videos.flisk.si${path}`), { TRENDING_URL: URL_ }, { fetch, cache: null });
  const list = await (await get('/trending')).text();
  expect(list).toContain('<article class="v"><a class="th" href="/watch/youtube/a-camera-that-works-like-an-eye/abcdefghijk"');
  for (const [path, frame] of [['/watch/youtube/a-camera-that-works-like-an-eye/abcdefghijk', 'youtube-nocookie.com/embed/abcdefghijk'], ['/watch/ccc/a-talk/40c3-1-a-talk', 'media.ccc.de/v/40c3-1-a-talk/oembed'], ['/watch/vimeo/script-x-script/987654321', 'player.vimeo.com/video/987654321']]) {
    const res = await get(path);
    expect([path, res.status]).toEqual([path, 200]);
    const page = await res.text();
    expect(page).toContain(frame);
    expect(page).toContain('noindex');
  }
  expect((await get('/watch/vimeo/x/99999999')).status).toBe(404);
});
