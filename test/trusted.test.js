// The live sources follow the list of all Flisk sites (docs/adr/0026, flisk-sh/connectors ADR 0174).
import { afterEach, expect, test } from 'bun:test';
import RULES from '../src/ethics-rules.json';
import { forgetRules } from '../src/ethics.js';
import { archiveOnly, isTrustedHost, peertubeHosts, readRules } from '../src/trusted.js';
import { searchVideos } from '../src/sources.js';
import { videoDetails } from '../src/watch.js';
import { fakeFetch } from './fakes.js';

const use = async (change = {}) => { forgetRules(); await readRules(async () => Response.json({ ...RULES, ...change }), null); };
afterEach(() => use());

test('a server that is blocked or no longer trusted is not asked and does not play', async () => {
  const [first, second, ...rest] = peertubeHosts();
  await use({ blocked: { ...RULES.blocked, domains: [first] }, trusted: { ...RULES.trusted, domains: RULES.trusted.domains.filter((d) => d !== second) } });
  expect(peertubeHosts()).toEqual(rest);
  const f = fakeFetch();
  await searchVideos({ q: 'river', src: 'peertube' }, { fetch: f, cache: null });
  expect(f.calls.map((c) => new URL(c.url).host).sort()).toEqual([...rest].sort());
  expect(await videoDetails({ src: 'peertube', host: first, id: 'ea93f187-4ac1-4d1a-acdb-5d9ff733563f' }, { fetch: f, cache: null })).toEqual({ status: 'elsewhere' });
});

test('trust alone adds no server: we have to follow a channel there', async () => {
  await use({ trusted: { ...RULES.trusted, domains: [...RULES.trusted.domains, 'new.example'] } });
  expect(isTrustedHost('new.example')).toBe(false);
});

test('without a trusted collection the Archive is asked nothing', async () => {
  await use({ trusted: { ...RULES.trusted, archive: ['nasa'] } });
  expect(archiveOnly()).toContain('collection:(nasa)');
  await use({ trusted: { ...RULES.trusted, archive: [] } });
  const f = fakeFetch();
  expect((await searchVideos({ q: 'river', src: 'archive' }, { fetch: f, cache: null })).results).toEqual([]);
  expect(await videoDetails({ src: 'archive', id: 'ljubljana-film' }, { fetch: f, cache: null })).toEqual({ status: 'elsewhere' });
  expect(f.calls).toEqual([]);
});
