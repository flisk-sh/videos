// How many API calls may ask another service in a day (UTC): one address, and everybody together. One Durable Object counts both.
// It stores a date and a number; the addresses stay in its memory for the running day and are never written down.
export const CALLS_A_DAY = 20000;
export const CALLS_PER_ADDRESS = 1000;
const DAY_MS = 86400000;

export class DailyCalls {
  constructor(state) {
    this.storage = state.storage;
    this.day = '';
    this.byAddress = new Map();
  }

  // Counts one call. Answers {"wait": 0}, or the seconds until 00:00 UTC and whose limit it is.
  async fetch(request) {
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.byAddress.clear();
    }
    const wait = Math.ceil((DAY_MS - (now % DAY_MS)) / 1000);
    const who = new URL(request.url).searchParams.get('who');
    const mine = this.byAddress.get(who) ?? 0;
    if (who && mine >= CALLS_PER_ADDRESS) return Response.json({ wait, limit: 'address' });
    const kept = await this.storage.get('today');
    const n = kept?.day === day ? kept.n : 0;
    if (n >= CALLS_A_DAY) return Response.json({ wait, limit: 'all' });
    if (who) this.byAddress.set(who, mine + 1);
    await this.storage.put('today', { day, n: n + 1 });
    if (n + 1 === CALLS_A_DAY) console.error(`All ${CALLS_A_DAY} calls of ${day} are used up; more are refused until 00:00 UTC.`);
    return Response.json({ wait: 0 });
  }
}

// One person can have a whole /64 of IPv6 addresses, so those count as one. A call from another Flisk Worker has
// no address: it counts only for everybody.
export function addressKey(ip) {
  if (!ip?.includes(':')) return ip || '';
  const [left, right] = ip.toLowerCase().split('::');
  const head = left ? left.split(':') : [];
  const tail = right ? right.split(':') : [];
  const fill = right === undefined ? 0 : Math.max(0, 8 - head.length - tail.length);
  return [...head, ...Array(fill).fill('0'), ...tail].slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

// A counter that fails or is slow lets the call go on.
async function take(namespace, who, patienceMs) {
  let timer;
  try {
    const answer = await Promise.race([
      namespace.get(namespace.idFromName('calls')).fetch(new Request(`https://daily/?who=${encodeURIComponent(who)}`)),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('The daily counter did not answer in time.')), patienceMs);
      }),
    ]);
    return await answer.json();
  } catch (error) {
    console.error(error);
    return { wait: 0 };
  } finally {
    clearTimeout(timer);
  }
}

const REFUSED = {
  address: `One address may ask for ${CALLS_PER_ADDRESS} new answers a day. They start again at 00:00 UTC.`,
  all: 'Everybody together has used up the new answers of today. They start again at 00:00 UTC.',
};

// Gives `answer` a way to make fetches that count one call before the first one leaves, so an answer from the cache is free.
// When the limit is reached nothing leaves, and the answer is a 429 instead of what `answer` made without its source.
export async function withinLimit(request, namespace, answer, patienceMs = 1000) {
  if (!namespace) return answer((fetch) => fetch);
  let taken;
  let refused = null;
  const counted = (fetch) => async (...args) => {
    taken ??= take(namespace, addressKey(request.headers.get('cf-connecting-ip')), patienceMs);
    const { wait, limit } = await taken;
    if (wait) {
      refused = { wait, limit };
      throw new Error('The limit is reached.');
    }
    return fetch(...args);
  };
  const res = await answer(counted);
  if (!refused) return res;
  return new Response(JSON.stringify({ error: REFUSED[refused.limit] }), {
    status: 429,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'access-control-allow-origin': '*', 'cache-control': 'no-store', 'retry-after': String(refused.wait) },
  });
}
