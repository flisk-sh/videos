import { describe, expect, test } from 'bun:test';
import { csp } from '../src/index.js';
import { embedUrl } from '../src/watch.js';
import { watchPath } from '../src/paths.js';
import { enabled, parseWatch, playCounter, previewUrl, soundAllowed, stills, videoFile, watchUrl } from '../public/play.js';

const targets = [
  { src: 'vimeo', host: 'vimeo.com', id: '1251800528' },
  { src: 'peertube', host: 'video.example.org', id: 'uY4UNAootBt25BeiVyf8tn' },
  { src: 'youtube', host: 'www.youtube.com', id: '8DEN90VhnRo' },
];

describe('previews', () => {
  test('a preview is the same player as the watch page, silent', () => {
    for (const t of targets) {
      const url = previewUrl(t);
      expect(url.startsWith(embedUrl(t))).toBe(true);
      expect(url).toMatch(/autoplay=1&mute(d)?=1/);
    }
    for (const src of ['archive', 'ccc']) expect(previewUrl({ src, id: 'x' })).toBeNull();
  });

  test('a card link says what to play, and nothing else passes', () => {
    for (const t of [...targets, { src: 'archive', host: 'archive.org', id: 'Big_City_The' }, { src: 'ccc', host: 'media.ccc.de', id: 'emf2026-1' }]) {
      const path = watchPath({ ...t, title: 'A title' });
      expect(parseWatch(`/de${path}`)).toEqual(parseWatch(path)); // a German page (docs/adr/0025)
      expect(parseWatch(path)).toEqual({ src: t.src, id: t.id, host: t.src === 'peertube' ? t.host : null });
    }
    for (const bad of ['/', '/latest', '/watch/vimeo/a/..%2F..', '/watch/peertube/a/localhost/x', '/watch/peertube/a/evil.example%2F%40x/y', '/watch/dailymotion/a/1']) expect(parseWatch(bad)).toBeNull();
  });

  test('the file of a talk or an Archive item is the smallest mp4 of that source', () => {
    const rec = (url, size, mime = 'video/mp4') => ({ recording_url: url, size, mime_type: mime });
    expect(videoFile('ccc', 'x', { recordings: [rec('https://cdn.media.ccc.de/hd.mp4', 300), rec('https://cdn.media.ccc.de/sd.mp4', 90), rec('https://evil.example/a.mp4', 1), rec('https://cdn.media.ccc.de/a.mp3', 2, 'audio/mpeg')] })).toBe('https://cdn.media.ccc.de/sd.mp4');
    expect(videoFile('archive', 'item', { result: [{ name: 'big.mp4', size: '900' }, { name: 'a b.mp4', size: '40' }, { name: 'a.ogv', size: '1' }] })).toBe('https://archive.org/download/item/a%20b.mp4');
    const talk = { original_language: 'deu', recordings: [{ ...rec('https://cdn.media.ccc.de/de-sd.mp4', 90), language: 'deu' }, { ...rec('https://cdn.media.ccc.de/de-hd.mp4', 300), language: 'deu' }, { ...rec('https://cdn.media.ccc.de/en.mp4', 10), language: 'eng' }] };
    expect(videoFile('ccc', 'x', talk)).toBe('https://cdn.media.ccc.de/de-sd.mp4');
    expect(videoFile('ccc', 'x', talk, { best: true })).toBe('https://cdn.media.ccc.de/de-hd.mp4');
    expect(videoFile('ccc', 'x', {})).toBeNull();
    expect(videoFile('archive', 'x', null)).toBeNull();
  });

  test('an Archive item without a video for us is shown by its still frames', () => {
    const data = { result: [{ name: 'big.mp4', size: String(300 * 1024 * 1024) }, { name: 'tv.mp4', size: '10', private: 'true' }, ...Array.from({ length: 61 }, (_, i) => ({ name: `x.thumbs/x_${String(i).padStart(3, '0')}.jpg` }))] };
    expect(videoFile('archive', 'item', data)).toBeNull();
    const frames = stills('item', data);
    expect(frames.length).toBeLessThanOrEqual(20);
    expect(frames[0]).toBe('https://archive.org/download/item/x.thumbs/x_000.jpg');
    expect(stills('item', null)).toEqual([]);
  });

  test('the policy of a page with cards allows their players and files, and no wildcard frame', () => {
    const policy = csp({ previews: [...targets, { src: 'ccc' }, { src: 'archive' }, { src: 'peertube', host: 'localhost' }] });
    expect(policy).toContain('frame-src https://player.vimeo.com https://video.example.org https://www.youtube-nocookie.com;');
    expect(policy).toContain('media-src https: https://*.archive.org https://archive.org;');
    expect(policy).toContain('https://api.media.ccc.de');
    expect(csp()).toContain("frame-src 'none'");
    expect(csp()).not.toContain('media-src');
  });
});

describe('the watch page', () => {
  test('the player starts by itself, where the source can', () => {
    expect(watchUrl('https://player.vimeo.com/video/1?dnt=1', 'vimeo')).toBe('https://player.vimeo.com/video/1?dnt=1&autoplay=1');
    expect(watchUrl('https://media.ccc.de/v/x/oembed', 'ccc')).toBe('https://media.ccc.de/v/x/oembed');
    expect(watchUrl('https://player.vimeo.com/video/1?dnt=1', 'vimeo', { muted: true })).toContain('muted=1');
    // The server renders a player that waits.
    expect(watchUrl('https://player.vimeo.com/video/1?dnt=1', 'vimeo', { autoplay: false })).toBe('https://player.vimeo.com/video/1?dnt=1');
    expect(watchUrl('https://x.example/videos/embed/1?p2p=0', 'peertube', { autoplay: false })).toBe('https://x.example/videos/embed/1?p2p=0&api=1');
  });

  test('the choice wins; without one, less motion or less data turns it off', () => {
    expect(enabled(null)).toBe(true);
    expect(enabled(null, { lessMotion: true })).toBe(false);
    expect(enabled(null, { saveData: true })).toBe(false);
    expect(enabled('on', { lessMotion: true })).toBe(true);
    expect(enabled('off')).toBe(false);
  });

  test('a video starts with sound only where the browser surely allows it', () => {
    const audio = (state) => class { state = state; close() { return Promise.resolve(); } };
    expect(soundAllowed({ Audio: audio('running') })).toBe(true);
    expect(soundAllowed({ Audio: audio('suspended') })).toBe(false);
    expect(soundAllowed({ policy: 'allowed', Audio: audio('suspended') })).toBe(true);
    expect(soundAllowed({ policy: 'allowed-muted', Audio: audio('running') })).toBe(false);
    expect(soundAllowed({ Audio: class { constructor() { throw new Error('no'); } } })).toBe(false);
  });

  test('a play is ten seconds of playing, counted once; a pause and a jump add nothing', () => {
    let t = 0, plays = 0;
    const step = playCounter(() => plays++, { clock: () => t });
    for (let i = 0; i < 9; i++) { step(true, 600); t += 1000; }
    step(false, 600);
    t += 60_000;
    step(true, 600);
    expect(plays).toBe(0);
    for (let i = 0; i < 5; i++) { t += 1000; step(true, 600); }
    expect(plays).toBe(1);
  });

  test('half of a video shorter than twenty seconds is enough', () => {
    let t = 0, plays = 0;
    const step = playCounter(() => plays++, { clock: () => t });
    for (let i = 0; i <= 5; i++) { step(true, 10); t += 1000; }
    expect(plays).toBe(1);
  });
});
