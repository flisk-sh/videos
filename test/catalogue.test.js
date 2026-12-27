// The catalogue that grows by itself: the collector (scripts/collect.js) and the pages that show what it found.
import { LATEST_PAGE_SIZE } from '../src/catalogue.js';
import { describe, expect, test } from 'bun:test';
import { collect, collectDue, dueGroups, EVERY, isoSeconds, LIMITS, peertubePicture, summary } from '../scripts/collect.js';
import { handle } from '../src/index.js';
import { parseLatestPath } from '../src/paths.js';
import { FEEDS, GROUPS } from '../src/feeds.js';
import { PICKS } from '../src/picks.js';
import { BLOCKED, goodEnough, weakTitle } from '../src/quality.js';
import { validHost, validId } from '../src/validate.js';
import { fakeFetch } from './fakes.js';

const NOW = Date.parse('2026-12-25T10:00:00Z');
const HOUR = 3600000;
const PT = { key: 'pt', type: 'peertube', host: 'tube.example.org', channel: 'films', topics: 'science', skip: /studio log/i };
const YT = { key: 'yt', type: 'youtube', channel: 'UCaaaaaaaaaaaaaaaaaaaaaa', topics: 'documentary history' };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ytId = (n) => `yt_-${String(n).padStart(7, '0')}`;
const day = (n) => new Date(Date.parse('2026-01-01T00:00:00Z') + n * 86400000).toISOString();

// Two channels whose video `n` came out on day n, and the older it is the more it was watched. `pt` and `yt` list the numbers that exist, `edit` changes a video.
function world({ pt = [], yt = [], edit = {}, down = () => false } = {}) {
  const w = { pt, yt, edit, down, calls: [] };
  w.fetch = async (url, init) => {
    const u = new URL(url);
    w.calls.push({ url: String(url), init });
    if (w.down(u)) return new Response('', { status: 503 });
    const newest = (list) => [...list].sort((a, b) => b - a);
    if (u.host === PT.host) {
      const one = /\/videos\/(.+)$/.exec(u.pathname);
      if (one && !u.pathname.includes('video-channels')) {
        const n = w.pt.find((x) => uuid(x) === one[1]);
        return Response.json({ previewPath: `/p/${n}.jpg`, ...w.edit[n] }, { status: n == null ? 404 : 200 });
      }
      const start = +u.searchParams.get('start');
      return Response.json({ total: w.pt.length, data: (u.searchParams.get('sort') === '-views' ? newest(w.pt).reverse() : newest(w.pt)).slice(start, start + +u.searchParams.get('count')).map((n) => ({ uuid: uuid(n), name: `Film ${n}`, duration: 900, publishedAt: day(n), isLocal: true, nsfw: false, previewPath: `/p/${n}.jpg`, channel: { displayName: 'Films' }, ...w.edit[n] })) });
    }
    if (u.pathname.endsWith('/search')) {
      const start = +(u.searchParams.get('pageToken') ?? 0);
      const per = +u.searchParams.get('maxResults');
      const ids = newest(w.yt).reverse();
      return Response.json({ items: ids.slice(start, start + per).map((n) => ({ id: { videoId: ytId(n) } })), ...(start + per < ids.length ? { nextPageToken: String(start + per) } : {}) });
    }
    if (u.pathname.endsWith('/playlistItems')) {
      const start = +(u.searchParams.get('pageToken') ?? 0);
      const per = +u.searchParams.get('maxResults');
      const ids = newest(w.yt);
      return Response.json({ items: ids.slice(start, start + per).map((n) => ({ contentDetails: { videoId: ytId(n) } })), ...(start + per < ids.length ? { nextPageToken: String(start + per) } : {}) });
    }
    if (u.pathname.endsWith('/videos')) {
      const items = u.searchParams.get('id').split(',').map((id) => w.yt.find((n) => ytId(n) === id)).filter((n) => n != null);
      return Response.json({ items: items.map((n) => ({ id: ytId(n), snippet: { title: `Doc ${n}`, channelTitle: 'Docs', publishedAt: day(n), description: 'About', liveBroadcastContent: 'none', thumbnails: { high: { url: `https://i.ytimg.com/vi/${ytId(n)}/hqdefault.jpg` } }, ...w.edit[n]?.snippet }, contentDetails: { duration: 'PT42M10S', ...w.edit[n]?.contentDetails }, status: { embeddable: true, privacyStatus: 'public', madeForKids: false, ...w.edit[n]?.status } })) });
    }
    return new Response('', { status: 404 });
  };
  return w;
}
const run = (w, before, { feeds = [PT, YT], group, now = NOW, key = 'k' } = {}) => collect({ ...before, feeds, group, now, key, fetch: w.fetch });
const titles = (r) => r.catalogue.videos.map((v) => v.title);
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

describe('the collector', () => {
  test('starts with a shelf, then adds a little each hour until it has everything', async () => {
    const w = world({ pt: range(0, 60), yt: range(100, 160) });
    let r = await run(w, {});
    expect(r.report.added.length).toBeLessThanOrEqual(LIMITS.firstRun);
    expect(r.report.added.length).toBeGreaterThan(20);
    for (let h = 1; h < 80; h++) {
      const next = await run(w, r, { now: NOW + h * HOUR });
      expect(next.report.added.length).toBeLessThanOrEqual(LIMITS.olderPerFeed.peertube + LIMITS.olderPerFeed.youtube);
      r = next;
    }
    expect(titles(r)).toHaveLength(120);
    expect(new Set(r.catalogue.videos.map((v) => v.id)).size).toBe(120);
    expect(r.state.top).toEqual({ pt: 'done', yt: 'done' });
    expect(r.catalogue.videos.map((v) => v.published)).toEqual(r.catalogue.videos.map((v) => v.published).sort().reverse());
  });

  test('a new video comes in at the next run, and more than one run has room for are not lost', async () => {
    const w = world({ pt: range(0, 5), yt: range(100, 105) });
    let r = await run(w, {});
    w.yt.push(200);
    r = await run(w, r, { now: NOW + HOUR });
    expect(r.catalogue.videos[0]).toMatchObject({ title: 'Doc 200', src: 'youtube', host: 'www.youtube.com', duration: 2530, topics: YT.topics });
    w.pt.push(...range(300, 315));
    r = await run(w, r, { now: NOW + 2 * HOUR });
    expect(r.report.added).toHaveLength(LIMITS.perRun);
    r = await run(w, r, { now: NOW + 3 * HOUR });
    for (const n of range(300, 315)) expect(titles(r)).toContain(`Film ${n}`);
  });

  test('leaves out what is short, live, adult, made for children, not embeddable, region-locked or skipped', async () => {
    const w = world({
      pt: range(0, 6), yt: range(100, 109),
      edit: {
        0: { duration: 60 }, 1: { nsfw: true }, 2: { isLive: true }, 3: { name: 'Studio Log 3' }, 4: { isLocal: false },
        100: { contentDetails: { duration: 'PT59S' } }, 101: { status: { madeForKids: true } }, 102: { status: { embeddable: false } }, 103: { status: { privacyStatus: 'unlisted' } },
        104: { contentDetails: { regionRestriction: { allowed: ['US'] } } }, 105: { contentDetails: { regionRestriction: { blocked: range(0, 11).map(String) } } }, 106: { snippet: { liveBroadcastContent: 'upcoming' } },
        107: { contentDetails: { regionRestriction: { blocked: ['RU'] } } },
      },
    });
    expect(titles(await run(w, {})).sort()).toEqual(['Doc 107', 'Doc 108', 'Film 5']);
  });

  test('the picture of a PeerTube video: from the list of newer servers, or the path of older ones', () => {
    const of = (...sizes) => ({ previewPath: null, thumbnailPath: null, thumbnails: sizes.map(([width, height]) => ({ width, height, fileUrl: `https://media.example.org/${width}x${height}.png` })) });
    const picture = (x) => peertubePicture('tube.example.org', x);
    expect(picture(of([1400, 1400], [1920, 1080], [280, 157], [850, 480]))).toBe('https://media.example.org/850x480.png');
    expect(picture(of([280, 157], [560, 315], [1400, 1400]))).toBe('https://media.example.org/560x315.png'); // all wide ones are small
    expect(picture(of([1400, 1400]))).toBe('https://media.example.org/1400x1400.png');
    expect(picture({ previewPath: '/p/1.jpg', thumbnails: [] })).toBe('https://tube.example.org/p/1.jpg');
    expect(picture({ thumbnails: [{ width: 850, height: 480, fileUrl: 'http://media.example.org/a.png' }, null], thumbnailPath: '/t/1.jpg' })).toBe('https://tube.example.org/t/1.jpg');
    for (const none of [null, {}, of(), { thumbnails: 'x' }]) expect(picture(none)).toBe('');
  });
  test('a video that came in without a picture gets one when it is checked', async () => {
    const w = world({ pt: [1, 2], edit: { 1: { previewPath: null } } });
    const first = await run(w);
    const pictures = (r) => Object.fromEntries(r.catalogue.videos.map((v) => [v.title, v.thumbnail]));
    expect(pictures(first)).toEqual({ 'Film 1': '', 'Film 2': 'https://tube.example.org/p/2.jpg' });
    w.edit = { 1: { previewPath: null, thumbnails: [{ width: 850, height: 480, fileUrl: 'https://media.example.org/1.png' }] }, 2: { previewPath: '/other.jpg' } };
    expect(pictures(await run(w, first, { now: NOW + HOUR }))).toEqual({ 'Film 1': 'https://media.example.org/1.png', 'Film 2': 'https://tube.example.org/p/2.jpg' });
  });
  test('a video that is gone leaves after two checks, not after one or when its server is down', async () => {
    const w = world({ pt: range(0, 5), yt: range(100, 105) });
    let r = await run(w, {});
    w.down = () => true;
    r = await run(w, r, { now: NOW + HOUR });
    expect(titles(r)).toHaveLength(10);
    expect(r.report.failed).toEqual(['pt', 'yt']);
    w.down = () => false;
    w.pt = w.pt.filter((n) => n !== 2);
    w.edit[103] = { status: { embeddable: false } };
    r = await run(w, r, { now: NOW + 2 * HOUR });
    expect(titles(r)).toHaveLength(10);
    r = await run(w, r, { now: NOW + 3 * HOUR });
    expect(r.report.removed).toBe(2);
    expect(titles(r)).not.toContain('Film 2');
    expect(titles(r)).not.toContain('Doc 103');
    expect(r.state.strikes).toEqual({});
  });

  test('older videos come most watched first, and only the top of a channel', async () => {
    const w = world({ pt: range(0, 200) });
    let r = await run(w, {}, { feeds: [PT] });
    const own = titles(r);
    for (const n of [199, 198, 197, 0, 1, 2]) expect(own).toContain(`Film ${n}`); // the three newest, then the most watched
    expect(own).not.toContain('Film 196');
    for (let h = 1; h < 90; h++) r = await run(w, r, { feeds: [PT], now: NOW + h * HOUR });
    expect(r.state.top).toEqual({ pt: 'done' });
    expect(titles(r)).toHaveLength(3 + LIMITS.olderPages * LIMITS.list);
  });

  test('YouTube is asked for most watched videos at most 100 times a day, and every channel has its turn', async () => {
    const feeds = Array.from({ length: 15 }, (_, i) => ({ ...YT, key: `yt${i}`, channel: `UC${String(i).padStart(22, 'a')}` }));
    const w = world({ yt: range(100, 160) });
    let r = await run(w, {}, { feeds });
    w.calls.length = 0;
    for (let h = 1; h <= 24; h++) r = await run(w, r, { feeds, now: NOW + h * HOUR });
    const asked = w.calls.filter((c) => c.url.includes('/search?')).map((c) => new URL(c.url).searchParams);
    expect(asked.length).toBeLessThanOrEqual(100);
    expect(new Set(asked.map((p) => p.get('channelId'))).size).toBe(15);
    expect([asked[0].get('order'), asked[0].get('videoDuration')]).toEqual(['viewCount', 'long']);
  });

  test('what is already in and breaks a rule leaves at the next run, and does not come back', async () => {
    const w = world({ pt: range(0, 5), edit: { 3: { name: 'Studio Log 3' } } });
    let r = await run(w, {}, { feeds: [{ ...PT, skip: undefined }] });
    expect(titles(r)).toContain('Studio Log 3');
    BLOCKED.push({ src: 'peertube', id: uuid(1), why: 'test' });
    try {
      for (let h = 1; h < 4; h++) {
        r = await run(w, r, { feeds: [PT], now: NOW + h * HOUR });
        expect([h, r.report.removed, titles(r)]).toEqual([h, h === 1 ? 2 : 0, ['Film 4', 'Film 2', 'Film 0']]);
      }
    } finally { BLOCKED.pop(); }
  });

  test('a channel that moved is shown from its new address, once, and a blocked video does not return from there', async () => {
    const [old, moved] = [{ ...PT, movedTo: 'moved' }, { ...PT, key: 'moved', host: 'new.example.org' }];
    const w = world({ pt: range(0, 8) });
    const other = w.fetch; // the new server gives the same videos ids of its own
    w.fetch = async (u, o) => (String(u).includes(moved.host) ? new Response((await (await other(String(u).replace(moved.host, PT.host), o)).text()).replace(/"uuid":"./g, '"uuid":"f')) : other(u, o));
    let r = await run(w, {}, { feeds: [old] });
    expect(titles(r)).toHaveLength(8);
    BLOCKED.push({ src: 'peertube', id: r.catalogue.videos.find((v) => v.title === 'Film 3').id, why: 'test' });
    try {
      for (let h = 1; h < 12; h++) {
        r = await run(w, r, { feeds: [old, moved], now: NOW + h * HOUR });
        expect(r.report.failed).toEqual([]);
        expect(new Set(titles(r)).size).toBe(titles(r).length);
      }
    } finally { BLOCKED.pop(); }
    expect(titles(r)).toHaveLength(7);
    expect(titles(r)).not.toContain('Film 3');
    expect(new Set(r.catalogue.videos.map((v) => v.feed))).toEqual(new Set(['moved'])); // so nothing is lost when the old address closes
  });

  test('Vimeo is never asked: it forbids automated access', async () => {
    const w = world({ pt: [1], yt: [100] });
    await collectDue({ feeds: [{ ...PT, group: 'documentaries' }, { ...YT, group: 'science' }], now: NOW, key: 'k', fetch: w.fetch });
    expect(w.calls.length).toBeGreaterThan(0);
    expect(w.calls.filter((c) => new URL(c.url).host.endsWith('vimeo.com'))).toEqual([]);
  });

  test('one channel that does not answer does not hold up the other', async () => {
    const w = world({ pt: [1], yt: [100], down: (u) => u.host === PT.host });
    const r = await run(w, {});
    expect(titles(r)).toEqual(['Doc 100']);
    expect(summary(r.report)).toBe('1 added, 0 removed, 1 in all\nno answer: pt');
  });

  test('without a key YouTube is not asked, and what it told us is dropped before 30 days', async () => {
    const w = world({ pt: [1], yt: [100] });
    let r = await run(w, {});
    w.calls.length = 0;
    r = await run(w, r, { key: '', now: NOW + 24 * 24 * HOUR });
    expect(titles(r)).toEqual(['Doc 100', 'Film 1']);
    expect(w.calls.some((c) => c.url.includes('googleapis'))).toBe(false);
    expect(summary(r.report)).toContain('1 YouTube channels left out');
    expect(titles(await run(w, r, { key: '', now: NOW + 26 * 24 * HOUR }))).toEqual(['Film 1']);
  });

  test('the key travels in a header to Google only, never in an address', async () => {
    const w = world({ pt: [1], yt: [100] });
    await run(w, await run(w, {}, { key: 'sekret' }), { key: 'sekret' });
    for (const { url, init } of w.calls) {
      expect(url).not.toContain('sekret');
      expect(init.headers['x-goog-api-key']).toBe(url.startsWith('https://www.googleapis.com/') ? 'sekret' : undefined);
    }
  });

  test('a channel taken off the list takes its videos along', async () => {
    const w = world({ pt: [1], yt: [100] });
    expect(titles(await run(w, await run(w, {}), { feeds: [PT] }))).toEqual(['Film 1']);
  });

  test('a run for one group asks only its channels, and leaves the videos of the others alone', async () => {
    const feeds = [{ ...PT, group: 'science' }, { ...YT, group: 'music' }];
    const w = world({ pt: range(0, 5), yt: range(100, 105) });
    let r = await run(w, {}, { feeds, group: 'science' });
    expect(titles(r)).toHaveLength(5);
    expect(w.calls.some((c) => c.url.includes('googleapis'))).toBe(false);
    r = await run(w, r, { feeds, group: 'music', now: NOW + HOUR });
    expect(r.report.added).toHaveLength(5); // a new group starts with a shelf too
    expect(titles(r)).toHaveLength(10);
    expect(Object.keys(r.state.top).sort()).toEqual(['pt', 'yt']);
  });

  test('a group that is full drops its own oldest, never another group’s', async () => {
    const feeds = [{ ...PT, group: 'science' }, { ...YT, group: 'music' }];
    const w = world({ pt: [1], yt: range(100, 100 + LIMITS.perGroup) });
    const old = (n) => ({ feed: 'yt', src: 'youtube', id: ytId(n), host: 'www.youtube.com', title: `Doc ${n}`, channel: 'Docs', thumbnail: '', duration: 900, published: day(n), topics: 't', text: '', checked: new Date(NOW).toISOString() });
    let r = await run(w, { catalogue: { videos: w.yt.map(old) } }, { feeds, group: 'science' });
    expect(titles(r)).toHaveLength(LIMITS.perGroup + 1);
    w.yt.push(900);
    r = await run(w, r, { feeds, group: 'music', now: NOW + HOUR });
    expect(titles(r)).toHaveLength(LIMITS.perGroup + 1);
    expect(titles(r)).toContain('Doc 900');
    expect(titles(r)).toContain('Film 1');
    expect(titles(r)).not.toContain('Doc 100');
  });

  test('every group has channels and a workflow that names it, at a minute of its own', async () => {
    const crons = [];
    for (const g of Object.keys(GROUPS)) {
      expect(FEEDS.some((f) => f.group === g)).toBe(true);
      const yml = await Bun.file(`${import.meta.dir}/../.github/workflows/grow-${g}.yml`).text();
      expect(yml).toContain(`group: ${g}\n`);
      const [minute, hours] = /cron: '(\d+) (\S+) /.exec(yml).slice(1);
      const list = hours.startsWith('*/') ? range(0, 24).filter((h) => h % +hours.slice(2) === 0) : hours.split(',').map(Number);
      expect(list).toHaveLength(24 / EVERY[g]);
      crons.push(...list.map((h) => h * 60 + +minute));
    }
    expect(new Set(crons).size).toBe(crons.length);
    expect(crons.length).toBeLessThanOrEqual(24); // runs a day
    expect(FEEDS.every((f) => Object.hasOwn(GROUPS, f.group))).toBe(true);
  });

  test('a run does every group that is behind, because GitHub starts only some of the schedules', async () => {
    const feeds = [{ ...PT, group: 'science' }, { ...YT, group: 'music' }];
    const w = world({ pt: range(0, 5), yt: range(100, 105) });
    const go = (before, now, more) => collectDue({ ...before, feeds, now, key: 'k', fetch: w.fetch, ...more });
    let r = await go({}, NOW);
    expect(r.reports.map(([g]) => g)).toEqual(Object.keys(EVERY));
    expect(titles(r)).toHaveLength(10);
    r = await go(r, NOW + 5 * HOUR);
    expect(r.reports.map(([g]) => g)).toEqual(['documentaries', 'technology']);
    r = await go(r, NOW + 5 * HOUR + 60000);
    expect(r.reports).toEqual([]);
    expect(r.ok).toBe(true);
    expect(titles(r)).toHaveLength(10);
    r = await go(r, NOW + 5 * HOUR + 60000, { force: 'music' });
    expect(r.reports.map(([g]) => g)).toEqual(['music']);
  });

  test('several groups in one run give a video that is gone one strike, and a group nobody answered for stays due', async () => {
    const feeds = [{ ...PT, group: 'documentaries' }, { ...YT, group: 'science' }];
    const w = world({ pt: range(0, 5), yt: range(100, 105) });
    const go = (before, now) => collectDue({ ...before, feeds, now, key: 'k', fetch: w.fetch });
    let r = await go({}, NOW);
    w.pt = w.pt.filter((n) => n !== 2);
    r = await go(r, NOW + 24 * HOUR);
    expect(titles(r)).toContain('Film 2');
    w.down = () => true;
    r = await go(r, NOW + 48 * HOUR);
    expect(r.ok).toBe(false); // the groups with no channels here do not count
    expect(dueGroups(r.state.ran, NOW + 48 * HOUR)).toEqual(['documentaries', 'science']);
  });

  test('the most runs that can be due in a day stay under YouTube’s 100 searches', () => {
    let ran = {}, runs = 0;
    for (let m = 0; m < 1440; m += 5) for (const g of dueGroups(ran, NOW + m * 60000)) {
      ran = { ...ran, [g]: new Date(NOW + m * 60000).toISOString() };
      if (FEEDS.some((f) => f.group === g && f.type === 'youtube')) runs++; // the others do not search YouTube
    }
    expect(runs * LIMITS.searches).toBeLessThan(100);
    expect(Object.keys(EVERY)).toEqual(Object.keys(GROUPS));
  });

  test('isoSeconds', () => expect(['PT1H2M3S', 'PT45S', 'P1DT1H', 'P0D', 'x', null].map(isoSeconds)).toEqual([3723, 45, 90000, 0, 0, 0]));

  test('weak titles, and films that only sound like them', () => {
    for (const t of ['The Teaser', 'Official Trailer', 'Coming soon: Mars', 'Q&A with the director', 'Live stream: launch', 'Where have I been and what\'s next?', 'A cat #shorts']) expect([t, weakTitle(t)]).toEqual([t, true]);
    for (const t of ['Life in a trailer park', 'The news that changed the world', 'Fake news in history', 'Living next to a volcano', 'Making Of Sintel - Blender Open Movie']) expect([t, weakTitle(t)]).toEqual([t, false]);
    expect(goodEnough({ src: 'peertube', id: uuid(1), feed: 'blender-studio', title: 'Raising the Steaks - Blender Studio Log 32' })).toBe(false);
    expect(goodEnough({ src: 'peertube', id: uuid(1), feed: 'linux-experiment', title: 'KDE gets big donations - Linux Weekly News' })).toBe(false);
  });

  test('from NHAM only live music gets in, and from Graham Dunning no progress reports', () => {
    const good = (feed, title) => goodEnough({ src: 'peertube', id: uuid(1), feed, title });
    for (const t of ['NHAM in Concert presents Ash Noodle', 'Johann Bourquenez live at NHAMFEST26', 'KNOBIL - A moi - Knobilive in Cully Jazz 2025']) expect([t, good('nham', t)]).toEqual([t, true]);
    for (const t of ['Negative Players - Inevitable Me', 'NHAM Sound Table ep00 (Pilot Episode)']) expect([t, good('nham', t)]).toEqual([t, false]);
    expect(good('graham-dunning', 'Introduction To The Mammoth Beat Organ')).toBe(true);
    expect(good('graham-dunning', 'PhD progress 2023 - Graham Dunning Res3 Video')).toBe(false);
  });

  test('every blocked video is well-formed and has a reason', () => {
    for (const b of BLOCKED) expect([b.id, validId(b.src, b.id), b.why?.trim().length > 0]).toEqual([b.id, true, true]);
  });

  test('the list of channels is well-formed', () => {
    expect(new Set(FEEDS.map((f) => f.key)).size).toBe(FEEDS.length);
    expect(new Set(FEEDS.map((f) => f.channel)).size).toBe(FEEDS.length);
    for (const f of FEEDS) {
      expect(f.topics).toMatch(/^[a-z ]+$/);
      if (f.type === 'youtube') expect(f.channel).toMatch(/^UC[\w-]{22}$/);
      else if (f.type === 'ccc') expect(f.channel.source).toMatch(/^\^.+\$$/); // the whole name, or another conference could match
      else if (f.type !== 'ai-engineer') expect(f.type === 'peertube' && validHost(f.host)).toBe(true);
    }
  });
});

describe('the pages', () => {
  const URL_ = 'https://raw.example.org/catalogue.json';
  const site = async (catalogue) => {
    const f = fakeFetch({ over: (u) => (u === URL_ ? (catalogue ? Response.json(catalogue) : new Response('', { status: 404 })) : null) });
    return { f, get: (path) => handle(new Request(`https://videos.flisk.si${path}`), { CATALOGUE_URL: URL_ }, { fetch: f, cache: null, now: () => NOW }) };
  };
  const filled = async () => {
    const w = world({ pt: range(0, 45), yt: range(100, 145) });
    let r = await run(w, {});
    for (let h = 1; h < 21; h++) r = await run(w, r, { now: NOW + h * HOUR });
    return site(r.catalogue);
  };

  test('the home page shows the newest ones, and allows exactly their image hosts', async () => {
    const res = await (await filled()).get('/');
    const h = await res.text();
    expect(h).toContain('Latest from channels we follow');
    expect(h).toContain(`href="/watch/youtube/doc-144/${ytId(144)}"`);
    expect(h).toContain('href="/latest"');
    expect(res.headers.get('content-security-policy')).toContain('https://i.ytimg.com');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(h).toContain('Latest from channels we follow');
  });

  test('no file: the home page is as before, and the page of new videos has our picks', async () => {
    const s = await site(null);
    expect(await (await s.get('/')).text()).not.toContain('Latest from channels');
    const res = await s.get('/latest');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.text()).toContain('Listen');
    for (const g of Object.keys(GROUPS)) expect([g, (await (await s.get(`/latest/${g}`)).text()).match(/<article/g)?.length > 1]).toEqual([g, true]); // no kind is an empty page
  });

  test('/latest goes back in time a page at a time', async () => {
    const s = await filled();
    const one = await (await s.get('/latest')).text();
    expect(one).toContain('Doc 144');
    expect(one).toContain('action="/latest/page-2"');
    const two = await (await s.get('/latest/page-2')).text();
    expect(two).not.toContain('Doc 144');
    expect(two).toContain('action="/latest"');
    for (const bad of ['/latest/page-02', '/latest/page-99', '/latest/x']) expect((await s.get(bad)).status).toBe(404);
    for (const [typed, path] of [['/latest/', '/latest'], ['/latest/page-1', '/latest'], ['/latest/music/', '/latest/music'], ['/latest/music/page-1/?utm_source=x', '/latest/music?utm_source=x']]) {
      const r = await s.get(typed);
      expect([typed, r.status, r.headers.get('location')]).toEqual([typed, 302, path]);
    }
    expect(parseLatestPath('/latest/page-50')).toEqual({ group: null, page: 50 });
    expect(parseLatestPath('/latest/music/page-2')).toEqual({ group: 'music', page: 2 });
    for (const bad of ['/latest/music/page-1', '/latest/constructor', '/latest/music/x']) expect(parseLatestPath(bad)).toBe(null);
  });

  test('/latest/<group> shows one kind, and names it', async () => {
    const v = (feed, n) => ({ feed, src: 'youtube', id: ytId(n), host: 'www.youtube.com', title: `Doc ${n}`, channel: 'c', thumbnail: '', duration: 900, published: day(n), topics: 't', text: '' });
    const s = await site({ videos: [v('cercle', 1), v('nova', 2)] });
    const h = await (await s.get('/latest/music')).text();
    expect(h).toContain('<h1>Music');
    expect(h).toContain('Doc 1');
    expect(h).not.toContain('Doc 2');
    expect(h).toContain('Broken Orchestra');
    expect(h).not.toContain('Nuisance Bear');
    expect(h).toContain('class="pill on" aria-current="page" href="/latest/music"');
    expect((await s.get('/latest/nope')).status).toBe(404);
  });

  test('a YouTube video of the catalogue plays in the cookie-free player, which gets the referrer it asks for', async () => {
    const res = await (await filled()).get(`/watch/youtube/doc-140/${ytId(140)}`);
    const h = await res.text();
    expect(res.status).toBe(200);
    expect(h).toContain(`src="https://www.youtube-nocookie.com/embed/${ytId(140)}?autoplay=1&amp;enablejsapi=1"`);
    expect(h).toContain('referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; fullscreen"');
    expect(h).toContain('YouTube Terms of Service');
    expect(res.headers.get('content-security-policy')).toContain('frame-src https://www.youtube-nocookie.com');
  });

  test('any other YouTube video is not found', async () => {
    expect((await (await filled()).get('/watch/youtube/x/dQw4w9WgXcQ')).status).toBe(404);
  });

  test('a search leads with them, and one over YouTube looks only there', async () => {
    const s = await filled();
    // Our own picks about history fill the first page, the newest of the collected ones come right after them.
    expect(await (await s.get('/search/history/page-2')).text()).toContain('Doc 144');
    s.f.calls.length = 0;
    const h = await (await s.get('/search/history/youtube')).text();
    expect(h).toContain('Doc 144');
    expect(h).not.toContain('Film 44');
    expect(s.f.calls.map((c) => c.url)).toEqual([URL_]);
  });

  test('the public API has the PeerTube ones and hands nothing of YouTube on', async () => {
    const s = await filled();
    const j = await (await s.get('/api/search?q=science')).json();
    expect(j.results.some((r) => r.title === 'Film 44')).toBe(true);
    expect(JSON.stringify(await (await s.get('/api/search?q=history')).json())).not.toContain('youtube');
    expect((await s.get('/api/search?q=x&src=youtube')).status).toBe(400);
  });

  test('a blocked video is nowhere, whatever address is used', async () => {
    const s = await filled();
    const [yt, pt] = [`/watch/youtube/doc-144/${ytId(144)}`, `/watch/peertube/film-44/tube.example.org/${uuid(44)}`];
    BLOCKED.push({ src: 'youtube', id: ytId(144), why: 'test' }, { src: 'peertube', id: uuid(44), why: 'test' });
    try {
      for (const path of ['/', '/latest', '/search/history', '/search/science/open']) expect(await (await s.get(path)).text()).not.toMatch(/Doc 144|Film 44/);
      for (const path of [yt, pt]) expect((await s.get(path)).status).toBe(404);
    } finally { BLOCKED.splice(-2); }
    expect((await s.get(yt)).status).toBe(200);
  });

  test('a poisoned file cannot put a bad address or markup on a page', async () => {
    const good = { src: 'youtube', id: ytId(1), host: 'www.youtube.com', title: '<script>x</script>', channel: 'c', thumbnail: 'javascript:1', duration: 900, published: day(1), topics: 't', text: '' };
    const s = await site({ videos: [good, { ...good, id: '../../x' }, { ...good, src: 'evil' }, { ...good, src: 'peertube', id: uuid(1), host: '127.0.0.1' }, null] });
    const pages = Math.ceil((PICKS.length + 1) / LATEST_PAGE_SIZE);
    let h = await (await s.get('/latest')).text();
    for (let page = 2; page <= pages; page++) h += await (await s.get(`/latest/page-${page}`)).text();
    expect(h.match(/<article/g)).toHaveLength(PICKS.length + 1);
    expect(h).toContain('&lt;script&gt;x');
    expect(h).not.toContain('javascript:1');
  });
});
