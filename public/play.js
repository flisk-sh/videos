// Previews on cards, opening a video that the pointer rests on, autoplay, and noticing a play (docs/adr/0023 and 0024).
// Each source has its own player with its own rules; this file is the one place that knows them. The first part is also
// used by the server (src/watch.js, src/index.js).

export const PREVIEW_AFTER = 600;
export const OPEN_AFTER = 10_000;
export const PLAY_AFTER = 10_000; // ten seconds of playing is a play, half of a video shorter than twenty seconds
export const KEY = 'videos:autoplay'; // 'on' or 'off'; without a choice: see enabled()
const HOVERED = 'videos:hovered'; // the watch page that hovering opened, for that one page view
const OPENED = 'videos:opened'; // the same, for the list: its card does not start again under a pointer that stayed

// The same addresses as embedUrl() in src/watch.js (a test compares them). media.ccc.de and the Internet Archive are not
// here: their previews play the video file itself.
const FRAMES = {
  vimeo: ({ id }) => `https://player.vimeo.com/video/${id}?dnt=1`,
  peertube: ({ host, id }) => `https://${host}/videos/embed/${id}?p2p=0`,
  youtube: ({ id }) => `https://www.youtube-nocookie.com/embed/${id}`,
};

const withParams = (url, params) => `${url}${url.includes('?') ? '&' : '?'}${params}`;

// The address of the player on a watch page. `autoplay: false` is what the server renders: a player that reports what it does
// where it can, and waits. `again` adds the start to such an address.
export function watchUrl(base, src, { autoplay = true, muted = false, again = false } = {}) {
  const p = [];
  if (autoplay && src !== 'ccc') p.push('autoplay=1');
  if (muted && (src === 'vimeo' || src === 'peertube')) p.push('muted=1');
  if (muted && src === 'youtube') p.push('mute=1');
  if (!again && src === 'peertube') p.push('api=1');
  if (!again && src === 'youtube') p.push('enablejsapi=1');
  return p.length ? withParams(base, p.join('&')) : base;
}

// A preview: silent, and as bare as the source allows.
export function previewUrl(target) {
  const base = FRAMES[target.src]?.(target);
  if (!base) return null;
  const extra = {
    vimeo: 'autoplay=1&muted=1&title=0&byline=0&portrait=0',
    peertube: 'autoplay=1&muted=1&controls=0&title=0&warningTitle=0&peertubeLink=0',
    youtube: 'autoplay=1&mute=1&controls=0&playsinline=1',
  }[target.src];
  return withParams(base, extra);
}

// { src, host, id } from the address of a watch page, in any language (docs/adr/0025), or null.
export function parseWatch(path) {
  const m = /^(?:\/de)?\/watch\/(peertube|archive|vimeo|youtube|ccc)\/([^?#]+)$/.exec(path);
  if (!m) return null;
  const parts = m[2].split('/').map((s) => { try { return decodeURIComponent(s); } catch { return ''; } });
  const id = parts.pop();
  const host = m[1] === 'peertube' ? parts.pop() : null;
  if (!/^[\w.-]{1,200}$/.test(id ?? '') || (m[1] === 'peertube' && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host ?? ''))) return null;
  return { src: m[1], host, id };
}

// The video file of a talk of media.ccc.de or of an item of the Internet Archive, from their public lists: the smallest one for
// a preview, and `best` for the talk's own page. A talk has files in other languages too: its own language comes first.
export function videoFile(src, id, data, { best = false } = {}) {
  if (src === 'ccc') {
    let list = (data?.recordings ?? []).filter((r) => r.mime_type === 'video/mp4' && /^https:\/\/cdn\.media\.ccc\.de\//.test(r.recording_url));
    const own = list.filter((r) => data.original_language && r.language === data.original_language);
    if (own.length) list = own;
    list.sort((a, b) => a.size - b.size);
    return (best ? list.at(-1) : list[0])?.recording_url ?? null;
  }
  const list = (data?.result ?? []).filter((f) => /\.mp4$/i.test(f.name) && !f.private);
  const smallest = list.sort((a, b) => Number(a.size) - Number(b.size))[0];
  // A very large file does not start in the seconds a preview has.
  return smallest && !(Number(smallest.size) > LARGEST) ? archiveFile(id, smallest.name) : null;
}
const LARGEST = 150 * 1024 * 1024;
const archiveFile = (id, name) => `https://archive.org/download/${id}/${name.split('/').map(encodeURIComponent).join('/')}`;

// The still frames the Archive takes through an item. For its TV news they are all there is to show: the video is not public.
export function stills(id, data) {
  const list = (data?.result ?? []).filter((f) => /\.thumbs\/[^/]+\.jpg$/i.test(f.name) && !f.private).map((f) => f.name).sort();
  const step = Math.max(1, Math.ceil(list.length / 20));
  return list.filter((_, i) => i % step === 0).map((name) => archiveFile(id, name));
}
const FILE_LISTS = { ccc: (id) => `https://api.media.ccc.de/public/events/${id}`, archive: (id) => `https://archive.org/metadata/${id}/files` };
const fileList = async ({ src, id }) => {
  const res = await fetch(FILE_LISTS[src](id), { referrerPolicy: 'no-referrer' });
  return res.ok ? res.json() : null;
};

// ---- the page ----
const stored = (name, read) => { try { return read(); } catch { return name; } };
export function enabled(choice, { lessMotion = false, saveData = false } = {}) {
  if (choice === 'on' || choice === 'off') return choice === 'on';
  return !lessMotion && !saveData;
}
const asked = (lessMotion) => enabled(stored(null, () => localStorage.getItem(KEY)), { lessMotion, saveData: !!navigator.connection?.saveData });
const previewsOn = () => asked(matchMedia('(prefers-reduced-motion: reduce)').matches);
// Less motion is about pictures that move by themselves between other things. Somebody who opens a video wants it to move.
const autoplayOn = () => asked(false);

// May a video start with sound on this page? Browsers want a click on this site first. Firefox says it; elsewhere an audio
// context that may not make a sound begins suspended. When in doubt: no, because a silent start is always allowed.
export function soundAllowed({ policy = globalThis.navigator?.getAutoplayPolicy?.('mediaelement'), Audio = globalThis.AudioContext } = {}) {
  if (policy) return policy === 'allowed';
  try {
    const a = new Audio();
    const yes = a.state === 'running';
    a.close()?.catch?.(() => {});
    return yes;
  } catch {
    return false;
  }
}
const count = (name) => window.flisk?.(name);

function frame(url, src) {
  const f = document.createElement('iframe');
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-presentation');
  f.setAttribute('allow', 'autoplay; fullscreen');
  f.referrerPolicy = src === 'youtube' ? 'strict-origin-when-cross-origin' : 'no-referrer'; // YouTube wants to know the site
  f.src = url;
  return f;
}
function video(url, muted) {
  const v = document.createElement('video');
  v.muted = muted;
  v.autoplay = true;
  v.playsInline = true;
  // Only the two places our files come from, whatever an address on the page or a list said.
  const u = new URL(url);
  if (u.protocol === 'https:' && (u.hostname === 'cdn.media.ccc.de' || u.hostname === 'archive.org')) v.src = u.href;
  return v;
}

function release(media) {
  if (!media) return;
  if (media.tagName === 'VIDEO') { media.pause(); media.removeAttribute('src'); media.load(); }
  media.remove();
}

function cards() {
  let now = null; // the one preview: { card, link, media, bar, timers }
  let blocked = null; // not again until the pointer has left it
  const stop = (block = false) => {
    if (!now) return;
    for (const t of now.timers) clearTimeout(t);
    release(now.media);
    now.bar.remove();
    now.card.classList.remove('previewing', 'yt');
    if (block) blocked = now.card;
    now = null;
  };
  const start = (card, link, target) => {
    const bar = document.createElement('span');
    bar.className = 'bar';
    bar.setAttribute('aria-hidden', 'true');
    link.after(bar);
    const me = { card, link, media: null, bar, timers: [] };
    now = me;
    const show = async () => {
      const url = previewUrl(target);
      let media = null;
      if (url) {
        media = frame(url, target.src);
        media.tabIndex = -1;
        media.title = '';
      } else {
        const list = await fileList(target).catch(() => null);
        if (now !== me) return; // gone meanwhile
        const file = videoFile(target.src, target.id, list);
        const frames = !file && target.src === 'archive' ? stills(target.id, list) : [];
        if (!file && !frames.length) return; // nothing to show: the picture stays
        if (file) {
          media = video(file, true);
          media.loop = true;
        } else {
          media = document.createElement('img');
          media.alt = '';
          media.referrerPolicy = 'no-referrer';
          media.src = frames[0];
          let n = 0;
          me.timers.push(setInterval(() => { media.src = frames[++n % frames.length]; }, 700));
        }
      }
      media.className = 'preview';
      me.media = media;
      card.classList.add('previewing');
      if (target.src === 'youtube') card.classList.add('yt'); // its rules: nothing in front of the player
      link.append(media);
    };
    me.timers.push(setTimeout(show, PREVIEW_AFTER), setTimeout(() => {
      stored(null, () => { sessionStorage.setItem(HOVERED, link.pathname); sessionStorage.setItem(OPENED, link.pathname); });
      stop(true);
      location.assign(link.href);
    }, OPEN_AFTER));
  };
  // Movement starts it, so a card that only scrolled under a resting pointer does not.
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest?.('.v, .feat') ?? null;
    if (card !== blocked) blocked = null;
    const opened = card && stored(null, () => sessionStorage.getItem(OPENED));
    if (opened) { // back from the page that hovering opened
      stored(null, () => sessionStorage.removeItem(OPENED));
      if (card.querySelector('a.th')?.pathname === opened) blocked = card;
    }
    if (now && card === now.card) return;
    stop();
    if (!card || card === blocked || !previewsOn() || document.hidden) return;
    const link = card.querySelector('a.th');
    const target = link && parseWatch(link.getAttribute('href'));
    if (target) start(card, link, target);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => stop());
  addEventListener('scroll', () => stop(true), { capture: true, passive: true });
  addEventListener('pointerdown', () => stop(true), true);
  addEventListener('keydown', (e) => e.key === 'Escape' && stop(true), true);
  addEventListener('blur', () => stop(true));
  addEventListener('pagehide', () => stop(true));
  document.addEventListener('visibilitychange', () => document.hidden && stop(true));
}

// Adds up the time a video really plays with somebody there, and says so once.
export function playCounter(done, { clock = () => Date.now() } = {}) {
  let total = 0;
  let last = null;
  let said = false;
  return (playing, duration) => {
    const t = clock();
    if (playing && last != null) total += Math.min(t - last, 1500);
    last = playing ? t : null;
    const need = duration > 0 && duration < 20 ? duration * 500 : PLAY_AFTER;
    if (!said && total >= need) { said = true; done(); }
  };
}

function watch(player) {
  const target = parseWatch(location.pathname);
  let shown = player.querySelector('iframe');
  if (!target || !shown) return;
  const hovered = stored(null, () => sessionStorage.getItem(HOVERED)) === location.pathname;
  stored(null, () => sessionStorage.removeItem(HOVERED));
  if (hovered) addEventListener('DOMContentLoaded', () => count('hover_open')); // by then Analytics has run
  const auto = autoplayOn();
  const quiet = auto && (hovered || !soundAllowed());
  let pressed = false;
  let said = false;
  const played = () => {
    if (said) return;
    said = true;
    count('play');
    player.dispatchEvent(new Event('videos:play'));
  };
  const step = playCounter(played);
  // A silent autoplay that nobody touched is not watching.
  const tick = (playing, muted, duration) => step(playing && !document.hidden && (pressed || !muted), duration);
  addEventListener('blur', () => setTimeout(() => {
    if (document.activeElement !== shown) return;
    pressed = true;
    if (target.src === 'peertube') heard(); // its own controls are in use, and it does not say when they turn the sound on
    // These two players tell us nothing (media.ccc.de's only when autoplay is off), so a press is all there is.
    if (target.src === 'archive' || (target.src === 'ccc' && shown.tagName === 'IFRAME')) played();
  }));
  const swap = (node) => { shown.replaceWith(node); shown = node; };
  // A video that started without sound says so, right under the player: `unmute` turns the sound on.
  let sound = null;
  const offerSound = (unmute) => {
    sound = document.createElement('button');
    sound.type = 'button';
    sound.className = 'btn sound';
    sound.textContent = SOUND[document.documentElement.lang] ?? SOUND.en;
    sound.addEventListener('click', () => { pressed = true; heard(); unmute(); });
    player.after(sound);
  };
  const heard = () => { sound?.remove(); sound = null; };

  if (target.src === 'ccc') {
    if (!auto) return;
    fileList(target).then((list) => {
      const file = videoFile('ccc', target.id, list, { best: true });
      if (!file) return; // its own player stays
      const v = video(file, quiet);
      v.controls = true;
      v.poster = player.querySelector('img')?.src ?? '';
      v.addEventListener('timeupdate', () => tick(!v.paused, v.muted, v.duration));
      const player_ = shown;
      v.addEventListener('error', () => { heard(); swap(player_); }); // the file did not come: back to their player
      v.addEventListener('volumechange', () => v.muted || heard());
      swap(v);
      if (quiet) offerSound(() => { v.muted = false; });
    }).catch(() => {});
    return;
  }

  // The page came with a player that waits, so that nothing starts for somebody who turned that off. Start it here.
  const loud = watchUrl(shown.src, target.src, { again: true });
  if (auto) {
    const node = shown.cloneNode();
    node.src = watchUrl(shown.src, target.src, { muted: quiet, again: true });
    swap(node);
  }
  const origin = new URL(shown.src).origin;
  const send = (m) => shown.contentWindow?.postMessage(typeof m === 'string' || target.src === 'vimeo' ? m : JSON.stringify(m), origin);
  const state = { muted: quiet, playing: false, duration: 0, at: 0 };
  const hello = () => {
    if (target.src === 'vimeo') for (const value of ['timeupdate', 'pause', 'volumechange']) send({ method: 'addEventListener', value });
    if (target.src === 'vimeo') send({ method: 'getMuted' });
    if (target.src === 'youtube') send({ event: 'listening', id: 1, channel: 'widget' });
    if (target.src === 'peertube') send({ method: 'peertube::__ready', params: { type: 'publish-request', publish: [] } });
  };
  addEventListener('message', (e) => {
    if (e.source !== shown.contentWindow || e.origin !== origin) return;
    let m = e.data;
    if (typeof m === 'string') { try { m = JSON.parse(m); } catch { return; } }
    if (!m || typeof m !== 'object') return;
    if (target.src === 'vimeo') {
      if (m.event === 'ready') hello();
      if (m.event === 'volumechange') send({ method: 'getMuted' });
      if (m.method === 'getMuted') { state.muted = !!m.value; if (!state.muted) heard(); }
      if (m.event === 'pause') tick(false, state.muted, state.duration);
      if (m.event === 'timeupdate') { state.duration = m.data?.duration ?? 0; tick(true, state.muted, state.duration); }
    } else if (target.src === 'youtube' && m.info) {
      if (typeof m.info.muted === 'boolean') { state.muted = m.info.muted; if (!state.muted) heard(); }
      if (m.info.duration) state.duration = m.info.duration;
      if (m.info.playerState != null) state.playing = m.info.playerState === 1;
      if (m.info.currentTime != null || m.info.playerState != null) tick(state.playing, state.muted, state.duration);
    } else if (target.src === 'peertube') {
      // The player's own protocol (jschannel): greet, then ask for its reports.
      if (m.method === 'peertube::__ready') {
        if (m.params?.type === 'publish-request') send({ method: 'peertube::__ready', params: { type: 'publish-reply', publish: [] } });
        send({ id: 1, method: 'peertube::addEventListener', params: 'playbackStatusUpdate' });
      }
      // Its volume says nothing about mute, so what counts is whether we started it silent.
      if (m.method === 'peertube::playbackStatusUpdate') { state.at = m.params?.position ?? 0; tick(m.params?.playbackState === 'playing', state.muted, m.params?.duration); }
    }
  });
  if (target.src === 'archive') return; // its player has no address for a silent start, and takes no messages
  shown.addEventListener('load', hello);
  hello();
  if (quiet) offerSound(() => {
    if (target.src === 'vimeo') send({ method: 'setMuted', value: false });
    if (target.src === 'youtube') send({ event: 'command', func: 'unMute', args: [] });
    if (target.src === 'peertube') { // it takes no message for this, so it starts again, with sound, where it was
      const node = shown.cloneNode();
      node.src = `${loud}&start=${Math.floor(state.at)}s`;
      node.addEventListener('load', hello);
      state.muted = false;
      swap(node);
    }
  });
}

const SOUND = { en: 'Turn the sound on', de: 'Ton einschalten' };
const SWITCH = {
  en: ['Previews and autoplay: on', 'Previews and autoplay: off', 'Autoplay: on, previews: off'],
  de: ['Vorschau und automatische Wiedergabe: an', 'Vorschau und automatische Wiedergabe: aus', 'Automatische Wiedergabe: an, Vorschau: aus'],
};
function toggle(button) {
  const [on, off, half] = SWITCH[document.documentElement.lang] ?? SWITCH.en;
  // `half`: no choice yet, in a browser that asks for less motion. A press then turns everything off.
  const say = () => { button.textContent = previewsOn() ? on : autoplayOn() ? half : off; button.setAttribute('aria-pressed', String(autoplayOn())); };
  button.hidden = false;
  say();
  button.addEventListener('click', () => { stored(null, () => localStorage.setItem(KEY, autoplayOn() ? 'off' : 'on')); say(); });
}

if (typeof document !== 'undefined') {
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) cards();
  const player = document.querySelector('.player[data-key]');
  if (player) watch(player);
  const button = document.querySelector('button.autoplay');
  if (button) toggle(button);
}
