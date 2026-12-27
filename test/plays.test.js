import { describe, expect, test } from 'bun:test';
import { codeOf, loadPlays, withPlays } from '../src/plays.js';
import { handle } from '../src/index.js';

const video = { src: 'youtube', id: '8DEN90VhnRo' };

describe('view numbers', () => {
  test('the code is the one Flisk Analytics makes', () => {
    expect(codeOf(video)).toBe('93f3424dcf556456');
  });

  test('only our own numbers from five people on are used, and none when the list does not answer', async () => {
    const list = { plays: [{ site: 'videos.flisk.si', id: codeOf(video), people: 7 }, { site: 'videos.flisk.si', id: 'x', people: 4 }, { site: 'evil.example', id: 'y', people: 99 }] };
    const plays = await loadPlays({ playsUrl: 'https://a.example/api/trends', fetch: async () => Response.json(list), cache: null });
    expect([...plays]).toEqual([[codeOf(video), 7]]);
    expect(withPlays([video, { src: 'vimeo', id: '1' }], plays)).toEqual([{ ...video, people: 7 }, { src: 'vimeo', id: '1' }]);
    expect((await loadPlays({ playsUrl: 'https://a.example/', fetch: async () => { throw new Error('down'); }, cache: null })).size).toBe(0);
    expect((await loadPlays({})).size).toBe(0);
  });

  test('a card says how many people watched this week', async () => {
    const { PICKS } = await import('../src/picks.js');
    const list = { plays: PICKS.map((v) => ({ site: 'videos.flisk.si', id: codeOf(v), people: 12 })) };
    const res = await handle(new Request('https://videos.flisk.si/latest'), { PLAYS_URL: 'https://a.example/api/trends' }, { fetch: async () => Response.json(list), cache: null });
    expect(await res.text()).toContain('12 people this week');
  });
});
