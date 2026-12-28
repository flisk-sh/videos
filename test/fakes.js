import { RULES_URL } from '../src/ethics.js';
// Shared fakes for the tests: a fetch that answers like the PeerTube servers and the Archive, and an in-memory Cache API.
export const SERVERS = {
  total: 3,
  data: [
    { uuid: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f', shortUUID: 'uY4UNAootBt25BeiVyf8tn', name: 'Ljubljana <b>iGEM</b> 2006', truncatedDescription: 'About "Ljubljana" & friends', duration: 1071, views: 3, publishedAt: '2006-12-08T06:23:59.019Z', thumbnails: [{ width: 640, height: 360, fileUrl: 'https://tilvids.com/thumbnails/abc/def' }], isLive: false, nsfw: false, channel: { name: 'jamboree', displayName: '2006 <i>Jamboree</i>', host: 'tilvids.com' }, account: { displayName: 'iGEM', host: 'tilvids.com' } },
    { uuid: '11111111-2222-4333-8444-555555555555', shortUUID: 'aaaaaaaaaaaaaaaaaaaaaa', name: 'Short clip', duration: 90, views: 12000, publishedAt: '2024-01-02T00:00:00Z', thumbnails: [{ width: 640, height: 360, fileUrl: 'https://tilvids.com/thumbnails/x/y' }], channel: { displayName: 'Clipper', host: 'makertube.net' } },
    { uuid: '22222222-2222-4333-8444-555555555555', name: 'Evil host', duration: 10, channel: { displayName: 'x', host: '127.0.0.1' } },
    { uuid: '33333333-2222-4333-8444-555555555555', name: 'Live stream', duration: 0, isLive: true, channel: { displayName: 'x', host: 'live.example.org' } },
    { uuid: '44444444-2222-4333-8444-555555555555', name: 'Adult', duration: 10, nsfw: true, channel: { displayName: 'x', host: 'adult.example.org' } },
  ],
};
export const ARCHIVE = {
  response: {
    numFound: 1264,
    start: 0,
    docs: [
      { identifier: 'N1SLV_20250929_040000', title: 'N1SLV : September 29, 2025', creator: ['N1 Slovenija', 'Other'], description: '<p>News &amp; weather</p><script>alert(1)</script>', date: '2025-09-29T00:00:00Z', downloads: 1, runtime: '00:31:00' },
      { identifier: 'ljubljana-film', title: 'Ljubljana film', creator: 'A Director', date: '1950-01-01T00:00:00Z', downloads: 2500, runtime: '00:03:20' },
      { identifier: 'bad id/with slash', title: 'Skipped' },
    ],
  },
};

// A fetch that answers for both sources and records what it was asked. `over` replaces an answer by a (url) => Response.
export function fakeFetch({ servers = () => Response.json(SERVERS), archive = () => Response.json(ARCHIVE), peertube, over } = {}) {
  const calls = [];
  const f = async (url, init) => {
    const u = String(url);
    if (u === RULES_URL) return new Response('no', { status: 503 }); // the copy of the list is used
    calls.push({ url: u, init });
    if (over) {
      const r = over(u, init);
      if (r) return r;
    }
    if (/^https:\/\/[^/]+\/api\/v1\/search\/videos\?/.test(u)) return servers(u);
    if (u.startsWith('https://archive.org/advancedsearch.php')) return archive(u);
    if (peertube && /^https:\/\/[^/]+\/api\/v1\/videos\//.test(u)) return peertube(u);
    return new Response('no', { status: 503 });
  };
  f.calls = calls;
  return f;
}

export function fakeCache() {
  const store = new Map();
  return {
    store,
    match: async (req) => store.get(req.url)?.clone(),
    put: async (req, res) => void store.set(req.url, res.clone()),
  };
}

export const PEERTUBE_VIDEO = { name: 'A <script>alert(1)</script> video', description: 'Line one\nLine <b>two</b> & more', channel: { displayName: 'Chan <x>' }, account: { displayName: 'Acct' }, duration: 754, views: 1234, publishedAt: '2020-05-06T07:08:09Z' };

// Shared checks of the page tests: a 200 HTML answer (returns its text), and the escaped fixture titles of SERVERS and ARCHIVE.
export async function htmlOf(res, expect) {
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toContain('text/html');
  return res.text();
}
export function expectEscapedTitles(h, expect) {
  expect(h).toContain('Ljubljana &lt;b&gt;iGEM&lt;/b&gt; 2006');
  expect(h).toContain('2006 &lt;i&gt;Jamboree&lt;/i&gt;');
  expect(h).not.toContain('<b>iGEM</b>');
  expect(h).not.toContain('<i>Jamboree</i>');
}
