import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { loadAd, aboutOf } from '../src/ad.js';
import { fakeCache, fakeFetch } from './fakes.js';

const ADS_URL = 'https://ads.flisk.si/api/place/videos-home';
const card = (n, more = {}) => ({ id: n, title: `Site ${n}`, text: 'A line', link: `https://${n}.example.org/`, image: 'https://ads.flisk.si/i/1', by: `${n}.example.org`, label: 'Partner', report: 'https://ads.flisk.si/report?card=1', ...more });
const own = card('own', { label: 'From Flisk', report: undefined });

// ads.flisk.si answers `body`; everything else is the usual fake.
function sources(body, init) {
  const other = fakeFetch();
  const f = async (url, options) => {
    if (String(url).split('?')[0] !== ADS_URL) return other(url, options);
    f.asked++;
    f.urls.push(String(url));
    if (body instanceof Error) throw body;
    return Response.json(body, init);
  };
  f.asked = 0;
  f.urls = [];
  return f;
}
const page = async (path, fetch, cache = null) => {
  const res = await handle(new Request(`https://videos.flisk.si${path}`), { ADS_URL }, { fetch, cache });
  return { html: await res.text(), csp: res.headers.get('content-security-policy') };
};

describe('the card from the ad exchange', () => {
  test('a partner shows on the home page between two rows, labelled, marked as sponsored, and with a report link', async () => {
    const { html, csp } = await page('/', sources({ cards: [card('koi')], own }));
    expect(html.match(/<aside class="ad"/g)).toHaveLength(1);
    const at = html.indexOf('<aside class="ad"');
    expect(html.slice(0, at)).toContain('class="rowsec"');
    expect(html.slice(at)).toContain('class="rowsec"');
    for (const part of ['href="https://koi.example.org/"', 'rel="sponsored noopener"', '<b>Partner</b>', 'https://ads.flisk.si/report?card=1']) expect(html).toContain(part);
    expect(csp).toContain('https://ads.flisk.si');
    expect(csp).toContain("frame-src 'none'");
  });
  test('ours shows when there is no partner', async () => {
    const { html } = await page('/', sources({ cards: [], own }));
    expect(html).toContain('<b>From Flisk</b>');
  });
  test('it is never on a search or a watch page, and they do not ask for it', async () => {
    const f = sources({ cards: [card('koi')], own });
    for (const path of ['/search/ljubljana', '/watch/peertube/video/tube.example.org/11111111-2222-4333-8444-555555555555', '/latest']) expect((await page(path, f)).html).not.toContain('<aside class="ad"');
    expect(f.asked).toBe(0);
  });
  test('without a good answer the home page is the same as before', async () => {
    for (const f of [sources(new Error('down')), sources({}, { status: 500 }), sources(null), sources({ cards: 'x', own: 1 })]) {
      const { html, csp } = await page('/', f);
      expect(html).toContain('How it works');
      expect(html).not.toContain('<aside class="ad"');
      expect(csp).not.toContain('ads.flisk.si');
    }
  });
  test('it asks once and keeps the answer, also a bad one', async () => {
    for (const body of [{ cards: [], own }, new Error('down')]) {
      const f = sources(body);
      const cache = fakeCache();
      await page('/', f, cache);
      await page('/', f, cache);
      expect(f.asked).toBe(1);
    }
  });
  test('text is escaped, and a link or a picture we did not expect is dropped', async () => {
    const { html } = await page('/', sources({ cards: [card('a', { title: '<script>x</script>' })], own }));
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;');
    for (const bad of [{ link: 'javascript:alert(1)' }, { image: 'https://partner.example.org/pixel.png' }, { title: '' }]) {
      expect(await loadAd({ adsUrl: ADS_URL, cache: null, fetch: sources({ cards: [card('a', bad)], own: null }) })).toBeNull();
    }
  });
  test('every partner has the same chance', async () => {
    const fetch = sources({ cards: ['a', 'b', 'c'].map((n) => card(n)), own });
    const by = async (r) => (await loadAd({ adsUrl: ADS_URL, cache: null, fetch, random: () => r })).by;
    expect([await by(0), await by(0.4), await by(0.99)]).toEqual(['a.example.org', 'b.example.org', 'c.example.org']);
  });
});

describe('the subject of the film on screen', () => {
  test('a film becomes its first subject as a topic id, and a film without one gives none', () => {
    expect(aboutOf({ title: 'Apollo and the Moon', topics: 'space' })).toBe('watch:space-moon');
    expect(aboutOf({ title: 'Animation tests', topics: '' })).toBe('watch:art-animation');
    expect(aboutOf({ title: 'Hello', topics: '' })).toBeNull();
    expect(aboutOf(null)).toBeNull();
    expect(aboutOf({ title: 'Apollo and the Moon', topics: 'space war' })).toBeNull();
    expect(aboutOf({ title: 'Murder on the Moon', topics: 'space' })).toBeNull();
  });
  test('the home page asks once, with only that id, and the answer is kept per topic', async () => {
    const f = sources({ cards: [card('koi')], own });
    const cache = fakeCache();
    await page('/', f, cache);
    await page('/', f, cache);
    expect(f.asked).toBe(1);
    expect(f.urls[0]).toMatch(/^https:\/\/ads\.flisk\.si\/api\/place\/videos-home(\?about=watch%3A[a-z-]+-[a-z-]+)?$/);
  });
  test('loadAd sends about and nothing else, and without it the address is the plain one', async () => {
    const f = sources({ cards: [], own });
    await loadAd({ adsUrl: ADS_URL, cache: null, fetch: f, about: 'watch:space-moon' });
    await loadAd({ adsUrl: ADS_URL, cache: null, fetch: f });
    expect(f.urls).toEqual([`${ADS_URL}?about=watch%3Aspace-moon`, ADS_URL]);
  });
});
