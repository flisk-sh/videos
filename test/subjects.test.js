// What one video is about (src/subjects.js, docs/adr/0017).
import { describe, expect, test } from 'bun:test';
import { PICKS } from '../src/picks.js';
import { FEEDS } from '../src/feeds.js';
import { searchOurs } from '../src/search.js';
import { SUBJECTS, subjectLabel, subjectsOf } from '../src/subjects.js';

const channel = 'science space physics biology documentary interview';
describe('subjects', () => {
  test('two videos of one channel are about different things', () => {
    expect(subjectsOf({ title: 'Sara Seager on finding exoplanets and life in the universe', topics: channel })).toEqual(['space/planets']);
    expect(subjectsOf({ title: 'Math genius Artur Avila about calming chaos', topics: channel })).toEqual(['science/maths']);
  });

  test('the title decides, and the thanks under a video do not', () => {
    expect(subjectsOf({ title: '08 - how Panama happened', text: 'Follow us on Mastodon!', topics: 'history society' })).toEqual(['history/americas']);
    expect(subjectsOf({ title: 'Digital Iris', text: 'Upcycling a phone LCD into an optical contraption.', topics: 'technology' })).toEqual(['making/inventions']);
  });

  test('a video that says nothing gets only the general subject of its channel', () => {
    expect(subjectsOf({ title: 'Episode 00', topics: 'history' })).toEqual(['history']);
    expect(subjectsOf({ title: 'Michel Poulain', topics: channel })).toEqual(['science']);
    expect(subjectsOf({ title: 'Episode 00', topics: '' })).toEqual([]);
  });

  test('the search finds a collected video by the name of its subject', () => {
    const v = { src: 'youtube', id: 'a', host: 'www.youtube.com', title: 'A new black case for the Amiga 500', channel: 'Someone', topics: 'technology', snippet: '', published: '2026-01-01T00:00:00Z', duration: 600 };
    expect(searchOurs('old computers', [v]).videos.map((x) => x.id)).toEqual(['a']);
  });

  test('a word inside another word is not that word', () => {
    expect(subjectsOf({ title: 'Mainland livestock seasons' })).toEqual([]);
  });

  test('every pick and every channel has a subject, and each has a name', () => {
    for (const p of PICKS) expect([p.title, subjectsOf({ ...p, own: true }).length > 0]).toEqual([p.title, true]);
    // Two channels make documentaries about anything, so nothing can be said about a video of theirs without its title.
    expect(FEEDS.filter((f) => !subjectsOf({ title: '', topics: f.topics }).length).map((f) => f.key)).toEqual(['frontline', 'free-documentary']);
    for (const [top, { parts }] of Object.entries(SUBJECTS)) for (const part of Object.keys(parts)) expect(subjectLabel(`${top}/${part}`)).toContain(': ');
    expect(subjectLabel('space')).toBe('Space');
  });
});
