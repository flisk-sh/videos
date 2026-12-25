// Has the collector run lately? Run once a day by .github/workflows/check-catalogue.yml, which fails when it has not, so that
// GitHub tells somebody (docs/adr/0008). Without it a collector that stopped looks like a quiet day.
//   bun scripts/check.js
import { EVERY } from './collect.js';

const STATE_URL = 'https://raw.githubusercontent.com/flisk-sh/videos/catalogue/state.json';
const HOURS = 24; // the slowest groups run twice a day

// The groups with no good run in the last day. A run in which no channel of a group answered does not count as one.
export const lateGroups = (ran = {}, now = Date.now()) => Object.keys(EVERY).filter((g) => !(now - Date.parse(ran[g]) < HOURS * 3600000));

if (import.meta.main) {
  const res = await fetch(STATE_URL, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`state.json did not load: ${res.status}`);
  const { ran = {} } = await res.json();
  const late = lateGroups(ran);
  for (const g of Object.keys(EVERY)) console.log(`${late.includes(g) ? 'LATE' : 'ok  '} ${g}: last run ${ran[g] ?? 'never'}`);
  if (late.length) {
    console.log(`::error::No new videos were looked for in the last ${HOURS} hours: ${late.join(', ')}. Start "Grow: ${late[0]}" by hand and read its log.`);
    process.exit(1);
  }
}
