import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { loadAd, topicsOf } from '../src/ad.js';
import { pickOfTheDay } from '../src/picks.js';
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
    expect(csp).not.toContain('frame-src https://ads.flisk.si');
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

test('the whole card is the link, and Report stays above it', async () => {
  const html = await (await handle(new Request('https://videos.flisk.si/'), { ADS_URL }, { fetch: sources({ cards: [card('a')], own }), cache: null })).text();
  expect(html).toContain('.ad{position:relative;');
  expect(html).toContain('.ad h3 a::after{content:"";position:absolute;inset:0}');
  expect(html).toContain('.ad .who a{position:relative;z-index:1;');
});

describe('the partner that fits the film on screen', () => {
  test('a film gives its subjects and the shared ones, and a held-back or unknown film gives none', () => {
    expect(topicsOf({ title: 'Apollo and the Moon', topics: 'space' })).toEqual(['watch:space-moon', 'about:space']);
    expect(topicsOf({ title: 'Sea birds and the ocean', topics: '' })).toEqual(expect.arrayContaining(['watch:nature-sea', 'about:sea', 'about:nature']));
    expect(topicsOf({ title: 'Apollo and the Moon', topics: 'space war' })).toEqual([]);
    expect(topicsOf({ title: 'Hello', topics: '' })).toEqual([]);
    expect(topicsOf(null)).toEqual([]);
  });
  // A day on which the film of the day has topics.
  const day = [...Array(400).keys()].map((i) => 1.8e12 + i * 86400000).find((t) => topicsOf(pickOfTheDay(t)).length);
  const mine = topicsOf(pickOfTheDay(day))[0];
  const withTopics = (n, topics) => card(n, { topics });
  test('on the home page a matching card wins for every draw, and the address stays plain', async () => {
    const body = { cards: [withTopics('a', ['x:y']), withTopics('b', [mine]), withTopics('c', [])], own };
    for (const r of [0, 0.5, 0.99]) {
      const f = sources(body);
      const html = (await (await handle(new Request('https://videos.flisk.si/'), { ADS_URL }, { fetch: f, cache: null, now: () => day, random: () => r })).text());
      expect(html).toContain('href="https://b.example.org/"');
      expect(html).not.toContain('a.example.org');
      expect(f.urls).toEqual([ADS_URL]);
    }
  });
  test('without a match every partner has a chance, and an old answer without topics works', async () => {
    const fetch = sources({ cards: ['a', 'b', 'c'].map((n) => withTopics(n, ['x:y'])), own });
    const by = async (r) => (await loadAd({ adsUrl: ADS_URL, cache: null, fetch, random: () => r, film: pickOfTheDay(day) })).by;
    expect([await by(0), await by(0.4), await by(0.99)]).toEqual(['a.example.org', 'b.example.org', 'c.example.org']);
    const old = sources({ cards: ['a', 'b'].map((n) => card(n)), own });
    expect((await loadAd({ adsUrl: ADS_URL, cache: null, fetch: old, random: () => 0.9, film: pickOfTheDay(day) })).by).toBe('b.example.org');
    expect((await loadAd({ adsUrl: ADS_URL, cache: null, fetch: sources({ cards: [], own }), film: pickOfTheDay(day) })).by).toBe('own.example.org');
  });
  test('bad topics are harmless', async () => {
    for (const topics of ['watch:space-moon', [1, 2], ['a', 'b', 'c', 'd'], [{}], ['x'.repeat(500)], null]) {
      const ad = await loadAd({ adsUrl: ADS_URL, cache: null, fetch: sources({ cards: [card('a', { topics })], own }), film: { title: 'Apollo Moon', topics: 'space' } });
      expect(ad.by).toBe('a.example.org');
      expect(ad.topics).toEqual([]);
    }
  });
});
