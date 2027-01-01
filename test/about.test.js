// A card says what its video is about (docs/adr/0009).
import { describe, expect, test } from 'bun:test';
import { aboutOf } from '../src/quality.js';
import { parseCatalogue } from '../src/catalogue.js';
import { PICKS } from '../src/picks.js';
import { handle } from '../src/index.js';
import { fakeFetch } from './fakes.js';

const FILE = 'https://data.example.org/catalogue.json';
const video = (n, text) => ({ id: `yt_-${String(n).padStart(7, '0')}`, src: 'youtube', host: 'www.youtube.com', title: `Doc ${n}`, channel: `Channel ${n}`, thumbnail: 'https://i.ytimg.com/vi/x/hqdefault.jpg', duration: 900, published: '2026-12-01T00:00:00Z', topics: 'documentary', text });
// A day of the tests' own: the film of the day changes daily, and it has no card in the rows below it.
const NOW = Date.parse('2027-01-01T12:00:00Z');
const page = async (path, videos = []) => (await handle(new Request(`https://videos.flisk.si${path}`), { CATALOGUE_URL: FILE }, { fetch: fakeFetch({ over: (u) => (u === FILE ? Response.json({ videos }) : null) }), cache: null, now: () => NOW })).text();
const cardOf = (html, title) => html.split('<article').find((a) => a.includes(`>${title}</a></h3>`))?.split('</article>')[0];

describe('aboutOf', () => {
  test('keeps what the video is about, and stops before links, sponsors and pleas for support', () => {
    expect(aboutOf('The first open movie, about two men in a machine. Support us: https://example.org')).toBe('The first open movie, about two men in a machine.');
    for (const text of [
      'Check out Internxt and get 85% off the first month of your annual plan: https://internxt.com/x A look at Mint.',
      'This video is not sponsored by anyone other than you. Members get behind the scenes info.',
      'Support the channel: support.example.org Today we look at Red Hat.',
      'My Patreon: a page with many words in it.',
      'Subscribe for more films about the sea and the sky.',
    ]) expect(aboutOf(text), text).toBe('');
  });
  test('ordinary words that only look like advertising stay', () => {
    for (const text of ['A family gets a letter from the sea and supports an old friend.', 'Two members of a village choir remember the war.', 'A 30-year-old system, explained for beginners.']) expect(aboutOf(text), text).toBe(text);
  });
  test('a long one is cut at a word, and too little says nothing', () => {
    const cut = aboutOf('Word, '.repeat(60));
    expect(cut.length).toBeLessThanOrEqual(121);
    expect(cut).toEndWith('Word…');
    expect(aboutOf(`${'a'.repeat(150)}`)).toEndWith('…');
    for (const none of ['', null, undefined, 'Enjoy!']) expect(aboutOf(none)).toBe('');
  });
});

describe('cards', () => {
  test('every pick on the home page says what it is about', async () => {
    const html = await page('/');
    for (const p of PICKS) {
      expect(p.about.length, p.title).toBeGreaterThan(25);
    }
    expect(cardOf(html, 'Puffling')).toContain(`<p class="about">${Bun.escapeHTML(PICKS.find((p) => p.title === 'Puffling').about).replaceAll('&#x27;', '&#39;')}</p>`);
    expect(html.split('<p class="about">').length - 1).toBe(PICKS.length - 1); // the film of the day is above the rows, with its own text
  });
  test('a catalogue video says it too, as escaped text, and one with only advertising has no empty line', async () => {
    const videos = [video(1, 'How <b>glaciers</b> move & what they leave behind.'), video(2, 'Buy my shirt: https://shop.example.org')];
    expect(parseCatalogue({ videos }).map((v) => v.about)).toEqual(['How <b>glaciers</b> move & what they leave behind.', '']);
    const html = await page('/latest', videos);
    expect(cardOf(html, 'Doc 1')).toContain('<p class="about">How &lt;b&gt;glaciers&lt;/b&gt; move &amp; what they leave behind.</p>');
    expect(cardOf(html, 'Doc 2')).not.toContain('class="about"');
    expect(html).not.toContain('Buy my shirt');
  });
  test('search results and "Watch next" have it, results of the open sources do not', async () => {
    expect(cardOf(await page('/search/animals'), 'Puffling')).toContain('class="about"');
    expect(await page('/watch/vimeo/the-last-repair-shop/900225982')).toContain('<p class="about">');
    expect(await page('/search/ljubljana/open')).not.toContain('<p class="about">');
  });
});
