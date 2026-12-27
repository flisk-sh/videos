// public/openapi.json says what the API answers.
import { expect, test } from 'bun:test';
import { CALLS_A_DAY, DailyCalls } from '../src/daily.js';
import { handle } from '../src/index.js';
import { expectDescribed, undescribed } from './described.js';
import { fakeFetch } from './fakes.js';

const get = (path, fetch = fakeFetch(), env = {}) => handle(new Request(`https://videos.flisk.si${path}`), env, { fetch, cache: null });
const down = async () => new Response('', { status: 500 });

test('every address is described', () => expect(undescribed(['src/index.js'], [])).toEqual([]));

test('the answers fit their descriptions', async () => {
  const body = await expectDescribed(await get('/api/search?q=ljubljana'), '/api/search', 200);
  expect(body.results.length).toBeGreaterThan(0);
  await expectDescribed(await get('/api/search?q=stalin&src=vimeo'), '/api/search', 200);
  await expectDescribed(await get('/api/search'), '/api/search', 400);
  await expectDescribed(await get('/api/search?q=ljubljana', down), '/api/search', 502);
});

test('a used-up day refuses new answers, and reading our own catalogue does not count', async () => {
  let kept;
  const object = new DailyCalls({ storage: { get: async () => kept, put: async (_, v) => (kept = v) } });
  const env = { DAILY: { idFromName: (n) => n, get: () => object }, CATALOGUE_URL: 'https://catalogue.test/c.json' };
  await get('/api/search?q=nothing-of-ours&src=vimeo', fakeFetch(), env);
  expect(kept).toBeUndefined();
  await expectDescribed(await get('/api/search?q=ljubljana', fakeFetch(), env), '/api/search', 200);
  expect(kept.n).toBe(1);
  kept.n = CALLS_A_DAY;
  const refused = await get('/api/search?q=ljubljana', fakeFetch(), env);
  expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
  await expectDescribed(refused, '/api/search', 429);
});
