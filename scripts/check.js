// Has the collector run lately? Run once a day by .github/workflows/check-catalogue.yml, which fails when it has not, so that
// GitHub tells somebody (docs/adr/0008). It also asks for a player of media.ccc.de: when that stops, our talks do not play, and
// nothing else would show it (docs/adr/0021). Without it a collector that stopped looks like a quiet day.
//   bun scripts/check.js
import { EVERY } from './collect.js';
import { UA } from '../src/sources.js';
import { embedUrl } from '../src/watch.js';

const CATALOGUE = 'https://raw.githubusercontent.com/flisk-sh/videos/catalogue';
const HOURS = 24; // the slowest groups run twice a day

// The groups with no good run in the last day. A run in which no channel of a group answered does not count as one.
export const lateGroups = (ran = {}, now = Date.now()) => Object.keys(EVERY).filter((g) => !(now - Date.parse(ran[g]) < HOURS * 3600000));

// Does the player's page load, and may it be shown on ours?
export async function playerWorks(talk, fetch = globalThis.fetch) {
  const res = await fetch(embedUrl(talk), { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) }).catch(() => null);
  return !!res?.ok && !res.headers.get('x-frame-options') && !/frame-ancestors/.test(res.headers.get('content-security-policy') ?? '') && /<video\b/.test(await res.text());
}

// A talk can be taken down between two runs of the collector, so one that is gone says nothing about the player: three are tried,
// from the newest to the oldest, one at a time.
export function talksToTry(videos) {
  const talks = videos.filter((v) => v.src === 'ccc');
  return [...new Set([talks[0], talks[Math.floor(talks.length / 2)], talks.at(-1)])].filter(Boolean);
}
export async function anyPlayerWorks(talks, fetch = globalThis.fetch) {
  for (const talk of talks) if (await playerWorks(talk, fetch)) return true;
  return false;
}

if (import.meta.main) {
  const res = await fetch(`${CATALOGUE}/state.json`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`state.json did not load: ${res.status}`);
  const { ran = {} } = await res.json();
  const late = lateGroups(ran);
  for (const g of Object.keys(EVERY)) console.log(`${late.includes(g) ? 'LATE' : 'ok  '} ${g}: last run ${ran[g] ?? 'never'}`);
  if (late.length) {
    console.log(`::error::No new videos were looked for in the last ${HOURS} hours: ${late.join(', ')}. Start "Grow: ${late[0]}" by hand and read its log.`);
    process.exitCode = 1;
  }
  const { videos } = await fetch(`${CATALOGUE}/catalogue.json`, { signal: AbortSignal.timeout(20000) }).then((r) => r.json());
  const talks = talksToTry(videos);
  if (talks.length && !(await anyPlayerWorks(talks))) {
    console.log(`::error::The player of media.ccc.de did not load, or no longer wants to be on another site: ${talks.map(embedUrl).join(' ')}`);
    process.exitCode = 1;
  }
}
