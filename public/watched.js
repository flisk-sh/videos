// "Because you watched" (docs/adr/0007): the row on the home page from what this visitor watched. The list of watched videos
// lives in this browser only. It is never sent anywhere: the server hands everybody the same cards (/cards), and the choice
// is made here. The first part is also used by src/recommend.js, so both rows mean the same by "related".

// Nearly everything here is one of these, so sharing them says nothing.
const GENERIC = new Set(['documentary', 'film']);
export const topicsOf = (list) => new Set(list.split(' ').filter((t) => t && !GENERIC.has(t)));

// How close each list of topics (one per video) is to the `wanted` ones: the more they share, and the rarer those are, the
// closer. All videos of a channel have the same list, so this works with the few different lists: Map of list -> closeness.
export function closeness(wanted, all) {
  const lists = new Map();
  for (const list of all) lists.set(list, (lists.get(list) ?? 0) + 1);
  const having = new Map();
  for (const [list, videos] of lists) for (const t of topicsOf(list)) having.set(t, (having.get(t) ?? 0) + videos);
  return new Map([...lists.keys()].map((list) => [list, [...topicsOf(list)].reduce((sum, t) => (wanted.has(t) ? sum + Math.log(1 + all.length / having.get(t)) : sum), 0)]));
}

export const KEY = 'videos:watched';
const DAYS = 30;
const KEEP = 50;
const CARDS = 8;
const LEAST = 4; // fewer than this is not worth a row
const PER_CHANNEL = 2;

// What is in the storage, newest first: [{ key, title, topics, at }]. Anything that is not ours, or too old, is left out.
export function readHistory(text, now) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.filter((h) => h && [h.key, h.title, h.topics].every((s) => typeof s === 'string') && h.at > now - DAYS * 86400000);
}
// A page without a title could not load the details of its video: then what we knew of it stays, and an unknown one is left out.
export function remember(history, { key, title, topics }, now) {
  const seen = title ? { title, topics } : history.find((h) => h.key === key);
  return seen ? [{ key, title: seen.title, topics: seen.topics, at: now }, ...history.filter((h) => h.key !== key)].slice(0, KEEP) : history;
}

// The row for this history out of `cards` ({ key, topics, channel }): what is close to the video watched last, without
// anything watched already. When too little is close to that one, the one watched before it is tried. null: no row.
export function because(history, cards) {
  const watched = new Set(history.map((h) => h.key));
  for (const { title, topics } of history) {
    const close = closeness(topicsOf(topics), cards.map((c) => c.topics));
    const taken = new Map();
    const row = cards
      .filter((c) => !watched.has(c.key) && close.get(c.topics) > 0)
      .sort((a, b) => close.get(b.topics) - close.get(a.topics))
      .filter((c) => {
        taken.set(c.channel, (taken.get(c.channel) ?? 0) + 1);
        return taken.get(c.channel) <= PER_CHANNEL;
      })
      .slice(0, CARDS);
    if (row.length >= LEAST) return { title, cards: row };
  }
  return null;
}

// ---- the page ----
// A browser can refuse storage altogether. Then nothing is remembered and there is no row.
const load = () => {
  try {
    return readHistory(localStorage.getItem(KEY), Date.now());
  } catch {
    return [];
  }
};
const save = (history) => {
  try {
    if (history.length) localStorage.setItem(KEY, JSON.stringify(history));
    else localStorage.removeItem(KEY);
  } catch { /* nothing is remembered */ }
};

// The player is another site's page, so we cannot see it play. But it starts only when somebody presses in it, and then it
// has the focus. Opening a page is not watching.
function watchPage(player) {
  let done = false;
  const look = () => {
    if (document.activeElement !== player.querySelector('iframe, video')) return;
    keep();
  };
  const keep = () => {
    done = true;
    save(remember(load(), player.dataset, Date.now()));
  };
  // A video that started by itself with sound is watched too, and nobody pressed in it (public/play.js).
  player.addEventListener('videos:play', keep);
  const last = () => done || look(); // for a browser that does not tell when the player gets the focus
  addEventListener('blur', () => setTimeout(look));
  addEventListener('pagehide', last);
  document.addEventListener('visibilitychange', last);
  // Back on a page that the browser kept: only a new press counts.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    player.querySelector('iframe, video')?.blur();
    done = false;
  });
}

function homePage(section) {
  const buttons = document.querySelectorAll('.forget');
  const show = async () => {
    save(load()); // what is too old goes now, also when there is no row
    const any = load().length > 0;
    for (const b of buttons) b.hidden = !any;
    if (!any) {
      section.hidden = true;
      section.querySelector('.row').replaceChildren();
      delete section.querySelector('.last').dataset.title;
      return;
    }
    const text = await fetch(document.documentElement.lang === 'de' ? '/de/cards' : '/cards').then((res) => (res.ok ? res.text() : '')).catch(() => '');
    if (!text) return;
    const page = new DOMParser().parseFromString(text, 'text/html');
    const cards = [...page.querySelectorAll('[data-key]')].map((el) => ({ ...el.dataset, card: el.firstElementChild }));
    const row = because(load(), cards); // read again: it may have been cleared meanwhile
    section.hidden = !row;
    if (!row) return;
    // The title is drawn by the style sheet, so it is not in the text of the page: Flisk Analytics notes the text that somebody clicks on.
    section.querySelector('.last').dataset.title = row.title;
    section.querySelector('.row').replaceChildren(...row.cards.map((c) => c.card));
    // The page allows the pictures it knew of when it was made, and the cards can be newer. A card without a picture is fine.
    for (const img of section.querySelectorAll('img')) img.addEventListener('error', () => img.remove());
  };
  // Flisk Analytics notes the text of what is clicked on, also beside a link. Which cards are here says something about the
  // visitor, so it does not get to see a click in the row that opens nothing.
  addEventListener('click', (e) => section.contains(e.target) && !e.target.closest('a,button') && e.stopImmediatePropagation(), true);
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) void show(); }); // watched or cleared in another tab
  for (const b of buttons) b.addEventListener('click', () => { save([]); void show(); });
  addEventListener('pageshow', (e) => { if (e.persisted) void show(); }); // back from a video, to a page the browser kept
  void show();
}

if (typeof document !== 'undefined') {
  const player = document.querySelector('.player[data-key]');
  const section = document.getElementById('because');
  if (player) watchPage(player);
  if (section) homePage(section);
}
