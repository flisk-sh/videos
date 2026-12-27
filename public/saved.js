// "Saved for later" (docs/adr/0018): the button that saves a video, on every card and under the player, and the row on the
// home page. The list lives in this browser only and is never sent anywhere. All that a card shows is kept in it, so the row
// needs no request to our server.

export const KEY = 'videos:saved';
export const KEEP = 500;
const FIRST = 8; // the row starts with this many, or a long list would push the rest of the home page away

// The words that this script writes, by the language of the page, and where its pages are (docs/adr/0025). What is kept has the
// address without a language, so one list serves both.
const WORDS = {
  en: { save: 'Save for later', saved: 'Saved for later', watch: (title) => `Watch ${title}`, all: (n) => `Show all ${n}`, removed: 'Removed.' },
  de: { save: 'Für später merken', saved: 'Für später gemerkt', watch: (title) => `${title} ansehen`, all: (n) => `Alle ${n} zeigen`, removed: 'Entfernt.' },
};
const lang = globalThis.document?.documentElement.lang === 'de' ? 'de' : 'en';
const T = WORDS[lang];
const HERE = lang === 'en' ? '' : `/${lang}`;
export const plainPath = (path) => path.replace(/^\/de(?=\/)/, '');

// A video whose title changed has another address, so what counts is the source, the server (PeerTube) and the id.
export function keyOf(path) {
  const [src, ...rest] = path.split('/').slice(2);
  return [src, ...rest.slice(src === 'peertube' ? -2 : -1)].join('/');
}

const text = (s) => (typeof s === 'string' ? s : '');
// What is in the storage, newest first: [{ path, title, channel, length, image, at }]. The path becomes a link, so anything but
// one of our watch pages is left out.
export function readSaved(stored) {
  let list;
  try {
    list = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((v) => v && /^\/watch\/(peertube|archive|vimeo|youtube|ccc)\/[^?#\\]+$/.test(v.path) && text(v.title))
    .map((v) => ({ path: v.path, title: v.title, channel: text(v.channel), length: text(v.length), image: /^https:\/\//.test(v.image) ? v.image : '', at: Number(v.at) || 0 }));
}
export const isSaved = (list, path) => list.some((v) => keyOf(v.path) === keyOf(path));
export const without = (list, path) => list.filter((v) => keyOf(v.path) !== keyOf(path));
// By the time of saving, so that a video that is put back returns to its place.
export const withVideo = (list, video) => [video, ...without(list, video.path)].sort((a, b) => b.at - a.at).slice(0, KEEP);

// ---- the page ----
const load = () => readSaved(localStorage.getItem(KEY));
const store = (list) => (list.length ? localStorage.setItem(KEY, JSON.stringify(list)) : localStorage.removeItem(KEY));
// A browser can refuse storage altogether. Then there are no buttons.
const canStore = () => {
  try {
    localStorage.setItem(`${KEY}:try`, '1');
    localStorage.removeItem(`${KEY}:try`);
    return true;
  } catch {
    return false;
  }
};

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

// The video that a button is for: written on the button by the server, or read from the card that the button is on.
function videoOf(button) {
  const { path, title, channel = '', length = '', image = '' } = button.dataset;
  if (path) return { path, title, channel, length, image };
  const card = button.closest('.v');
  const link = card.querySelector('h3 a');
  const words = (selector) => card.querySelector(selector)?.textContent ?? '';
  return { path: plainPath(link.getAttribute('href')), title: link.textContent, channel: words('.ch'), length: words('.dur'), image: card.querySelector('.th img')?.getAttribute('src') ?? '' };
}

const ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4.5L6 20z"/></svg>';
function addButtons(root) {
  for (const card of root.querySelectorAll('.v')) {
    if (card.querySelector('.save')) continue;
    const button = el('button', { type: 'button', className: 'save mini', title: T.save, innerHTML: ICON });
    button.setAttribute('aria-label', `${T.save}: ${card.querySelector('h3 a').textContent}`);
    card.append(button);
  }
}

function drawCard({ path, title, channel, length, image }) {
  const href = HERE + path;
  const picture = el('a', { className: 'th', href });
  picture.setAttribute('aria-label', T.watch(title));
  if (image) {
    // The page allows the pictures of the places that our videos come from. A card without a picture is fine.
    const img = el('img', { alt: '', loading: 'lazy', referrerPolicy: 'no-referrer', onerror: () => img.remove() });
    img.src = image;
    picture.append(img);
  }
  if (length) picture.append(el('span', { className: 'dur' }, length));
  return el('article', { className: 'v' }, picture, el('h3', {}, el('a', { href }, title)), ...(channel ? [el('p', { className: 'ch' }, channel)] : []));
}

function start() {
  const section = document.getElementById('saved');
  const row = section?.querySelector('.row');
  const more = section?.querySelector('.more');
  const undo = section?.querySelector('.undo');
  let all = false;
  let removed = null; // the video that was just taken out of the row

  const show = () => {
    const list = load();
    if (section) {
      section.hidden = !list.length && !removed;
      row.replaceChildren(...(all ? list : list.slice(0, FIRST)).map(drawCard));
      addButtons(row);
      more.hidden = all || list.length <= FIRST;
      more.textContent = T.all(list.length);
      undo.hidden = !removed;
      section.querySelector('[role=status]').textContent = removed ? T.removed : '';
    }
    const saved = new Set(list.map((v) => keyOf(v.path)));
    for (const button of document.querySelectorAll('.save')) {
      const on = saved.has(keyOf(videoOf(button).path));
      button.hidden = false;
      button.setAttribute('aria-pressed', String(on));
      const words = button.querySelector('span');
      if (words) words.textContent = on ? T.saved : T.save;
    }
  };

  const press = (button) => {
    const video = videoOf(button);
    const list = load();
    const inRow = !!section?.contains(button);
    const kept = list.find((v) => keyOf(v.path) === keyOf(video.path));
    store(kept ? without(list, video.path) : withVideo(list, { ...video, at: Date.now() }));
    removed = inRow && kept ? kept : null;
    if (inRow) {
      show();
      if (kept) undo.focus({ preventScroll: true });
      return;
    }
    // The row above can grow or go: what was pressed stays under the finger. The browser's own correction would come on top.
    const page = document.documentElement;
    const top = button.getBoundingClientRect().top;
    page.style.overflowAnchor = 'none';
    show();
    scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
    requestAnimationFrame(() => requestAnimationFrame(() => page.style.removeProperty('overflow-anchor')));
  };

  // Flisk Analytics notes what is clicked on, with its text. What somebody saved is not for it, so it does not get to see a
  // click on one of these buttons or anywhere in the row: this comes first, because our script is before it in the page.
  addEventListener('click', (e) => {
    const button = e.target.closest?.('.save');
    if (!button && !section?.contains(e.target)) return;
    e.stopImmediatePropagation();
    if (button) press(button);
    else if (more?.contains(e.target)) {
      all = true;
      show();
      row.children[FIRST]?.querySelector('a').focus({ preventScroll: true });
    } else if (undo?.contains(e.target)) {
      const { path } = removed;
      store(withVideo(load(), removed));
      removed = null;
      show();
      [...row.querySelectorAll('.save')].find((b) => keyOf(videoOf(b).path) === keyOf(path))?.focus({ preventScroll: true });
    }
  }, true);
  addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) show(); }); // saved or removed in another tab
  addEventListener('pageshow', (e) => { if (e.persisted) show(); }); // back to a page that the browser kept

  addButtons(document);
  show();
  // The cards of "Because you watched" arrive later (public/watched.js).
  const later = document.querySelector('#because .row');
  if (later) new MutationObserver(() => { addButtons(later); show(); }).observe(later, { childList: true });
}

if (typeof document !== 'undefined' && canStore()) start();
