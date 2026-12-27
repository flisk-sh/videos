// The limits of the API calls that ask another service (src/daily.js).
import { afterEach, expect, setSystemTime, spyOn, test } from 'bun:test';
import { CALLS_A_DAY, CALLS_PER_ADDRESS, DailyCalls, addressKey, withinLimit } from '../src/daily.js';

function namespace() {
  const kept = new Map();
  const object = new DailyCalls({ storage: { get: async (k) => kept.get(k), put: async (k, v) => void kept.set(k, v) } });
  return { kept, idFromName: (name) => name, get: () => object };
}
const from = (ip) => new Request('https://x.test/', { headers: { 'cf-connecting-ip': ip } });
const asks = (counted) => counted(async () => Response.json({ ok: true }))('https://source.test/');
const call = (ns, ip = '1.1.1.1') => withinLimit(from(ip), ns, (counted) => asks(counted).catch(() => Response.json({ error: 'upstream' }, { status: 502 })));

afterEach(() => setSystemTime());

test('one address gets so many calls a day, others and our own Workers go on', async () => {
  setSystemTime(new Date('2026-12-27T23:59:00Z'));
  const ns = namespace();
  for (let i = 0; i < CALLS_PER_ADDRESS; i++) expect((await call(ns)).status).toBe(200);
  const refused = await call(ns);
  expect([refused.status, refused.headers.get('retry-after')]).toEqual([429, '60']);
  expect((await refused.json()).error).toContain('One address');
  expect(ns.kept.get('today').n).toBe(CALLS_PER_ADDRESS); // a refused call is not counted
  expect((await call(ns, '2.2.2.2')).status).toBe(200);
  for (let i = 0; i < CALLS_PER_ADDRESS + 1; i++) expect((await withinLimit(new Request('https://x.test/'), ns, asks)).status).toBe(200);
  setSystemTime(new Date('2026-12-28T00:00:00Z'));
  expect((await call(ns)).status).toBe(200);
});

test('everybody together gets so many calls a day', async () => {
  setSystemTime(new Date('2026-12-27T23:59:00Z'));
  const ns = namespace();
  ns.kept.set('today', { day: '2026-12-27', n: CALLS_A_DAY });
  const refused = await call(ns);
  expect([refused.status, refused.headers.get('retry-after')]).toEqual([429, '60']);
  setSystemTime(new Date('2026-12-28T00:00:00Z'));
  expect((await call(ns)).status).toBe(200);
  expect(ns.kept.get('today')).toEqual({ day: '2026-12-28', n: 1 });
});

test('an answer that asks nobody is free, and several requests for one answer count once', async () => {
  const ns = namespace();
  await withinLimit(from('1.1.1.1'), ns, async () => Response.json({ kept: true }));
  expect(ns.kept.size).toBe(0);
  await withinLimit(from('1.1.1.1'), ns, async (counted) => (await Promise.all([asks(counted), asks(counted)]))[0]);
  expect(ns.kept.get('today').n).toBe(1);
});

test('a counter that fails or hangs does not stop a call', async () => {
  const said = spyOn(console, 'error').mockImplementation(() => {});
  const broken = { idFromName: (n) => n, get: () => ({ fetch: () => Promise.reject(new Error('down')) }) };
  const slow = { idFromName: (n) => n, get: () => ({ fetch: () => new Promise(() => {}) }) };
  expect((await call(broken)).status).toBe(200);
  expect((await withinLimit(from('1.1.1.1'), slow, asks, 5)).status).toBe(200);
  expect(said).toHaveBeenCalledTimes(2);
  said.mockRestore();
});

test('one IPv6 network is one address', () => {
  expect(addressKey('2001:db8:1:2:aaaa::1')).toBe(addressKey('2001:0db8:1:2:bbbb::2'));
  expect(addressKey('2001:db8:1:3::1')).not.toBe(addressKey('2001:db8:1:2::1'));
  expect(addressKey('1.2.3.4')).toBe('1.2.3.4');
  expect(addressKey(null)).toBe('');
});
