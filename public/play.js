// Previews on cards, opening a video that the pointer rests on, autoplay, and noticing a play (docs/adr/0023 and 0024).
// Each source has its own player with its own rules; this file is the one place that knows them. The first part is also
// used by the server (src/watch.js, src/index.js).

export const PREVIEW_AFTER = 600;
export const OPEN_AFTER = 10_000;
export const PLAY_AFTER = 10_000; // ten seconds of playing is a play, half of a video shorter than twenty seconds
export const KEY = 'videos:autoplay'; // 'on' or 'off'; without a choice: on, unless the browser asks for less
const HOVERED = 'videos:hovered'; // the watch page that hovering opened, for that one page view

// The same addresses as embedUrl() in src/watch.js (a test compares them). media.ccc.de and the Internet Archive are not
// here: their previews play the video file itself.
const FRAMES = {
  vimeo: ({ id }) => `https://player.vimeo.com/video/${id}?dnt=1`,
  peertube: ({ host, id }) => `https://${host}/videos/embed/${id}?p2p=0`,
  youtube: ({ id }) => `https://www.youtube-nocookie.com/embed/${id}`,
};

const withParams = (url, params) => `${url}${url.includes('?') ? '&' : '?'}${params}`;

// The address of the player on a watch page: it starts by itself, and reports what it does where it can.
export function watchUrl(base, src, { autoplay = true, muted = false } = {}) {
  const p = [];
  if (autoplay && src !== 'ccc') p.push('autoplay=1');
  if (muted && src === 'vimeo') p.push('muted=1');
  if (muted && src === 'peertube') p.push('muted=1');
  if (muted && src === 'youtube') p.push('mute=1');
  if (src === 'peertube') p.push('api=1');
  if (src === 'youtube') p.push('enablejsapi=1');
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

// { src, host, id } from the address of a watch page, or null.
export function parseWatch(path) {
  const m = /^\/watch\/(peertube|archive|vimeo|youtube|ccc)\/([^?#]+)$/.exec(path);
  if (!m) return null;
  const parts = m[2].split('/').map((s) => { try { return decodeURIComponent(s); } catch { return ''; } });
  const id = parts.pop();
  const host = m[1] === 'peertube' ? parts.pop() : null;
  if (!/^[\w.-]{1,200}$/.test(id ?? '') || (m[1] === 'peertube' && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(host ?? ''))) return null;
  return { src: m[1], host, id };
}

// The smallest video file of a talk of media.ccc.de or of an item of the Internet Archive, from their public lists.
export function smallestFile(src, id, data) {
  if (src === 'ccc') {
    const list = (data?.recordings ?? []).filter((r) => r.mime_type === 'video/mp4' && /^https:\/\/cdn\.media\.ccc\.de\//.test(r.recording_url));
    return list.sort((a, b) => a.size - b.size)[0]?.recording_url ?? null;
  }
  const list = (data?.result ?? []).filter((f) => /\.mp4$/i.test(f.name) && !f.private);
  const name = list.sort((a, b) => Number(a.size) - Number(b.size))[0]?.name;
  return name ? `https://archive.org/download/${id}/${name.split('/').map(encodeURIComponent).join('/')}` : null;
}
const FILE_LISTS = { ccc: (id) => `https://api.media.ccc.de/public/events/${id}`, archive: (id) => `https://archive.org/metadata/${id}/files` };
const findFile = async ({ src, id }) => {
  const res = await fetch(FILE_LISTS[src](id), { referrerPolicy: 'no-referrer' });
  return res.ok ? smallestFile(src, id, await res.json()) : null;
};

// ---- the page ----
const stored = (name, read) => { try { return read(); } catch { return name; } };
export function enabled(choice, { lessMotion = false, saveData = false } = {}) {
  if (choice === 'on' || choice === 'off') return choice === 'on';
  return !lessMotion && !saveData;
}
const isOn = () => enabled(stored(null, () => localStorage.getItem(KEY)), { lessMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, saveData: !!navigator.connection?.saveData });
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
  v.src = url;
  return v;
}

function cards() {
  let now = null; // the one preview: { card, link, media, bar, timers }
  let blocked = null; // not again until the pointer has left it
  const stop = (block = false) => {
    if (!now) return;
    for (const t of now.timers) clearTimeout(t);
    now.media?.remove();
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
        const file = await findFile(target).catch(() => null);
        if (now !== me || !file) return; // gone meanwhile, or no file: the picture stays
        media = video(file, true);
        media.loop = true;
      }
      media.className = 'preview';
      me.media = media;
      card.classList.add('previewing');
      if (target.src === 'youtube') card.classList.add('yt'); // its rules: nothing in front of the player
      link.append(media);
    };
    me.timers.push(setTimeout(show, PREVIEW_AFTER), setTimeout(() => {
      stored(null, () => sessionStorage.setItem(HOVERED, link.pathname));
      stop(true);
      location.assign(link.href);
    }, OPEN_AFTER));
  };
  // Movement starts it, so a card that only scrolled under a resting pointer does not.
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest?.('.v, .feat') ?? null;
    if (card !== blocked) blocked = null;
    if (now && card === now.card) return;
    stop();
    if (!card || card === blocked || !isOn() || document.hidden) return;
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
  const auto = isOn();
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
    // These two players tell us nothing (media.ccc.de's only when autoplay is off), so a press is all there is.
    if (target.src === 'archive' || (target.src === 'ccc' && shown.tagName === 'IFRAME')) played();
  }));
  const swap = (node) => { shown.replaceWith(node); shown = node; };

  if (target.src === 'ccc') {
    if (!auto) return;
    findFile(target).then((file) => {
      if (!file) return; // its own player stays
      const v = video(file, hovered);
      v.controls = true;
      v.poster = player.querySelector('img')?.src ?? '';
      v.addEventListener('timeupdate', () => tick(!v.paused, v.muted, v.duration));
      swap(v);
    }).catch(() => {});
    return;
  }

  // The page came with a player that starts by itself. Changed only when that is not wanted, or has to be silent.
  if (!auto || hovered) {
    const node = shown.cloneNode();
    const bare = shown.src.replace(/([?&])autoplay=1&?/, '$1').replace(/[?&]$/, '');
    node.src = auto ? withParams(shown.src, target.src === 'youtube' ? 'mute=1' : 'muted=1') : bare;
    swap(node);
  }
  const origin = new URL(shown.src).origin;
  const send = (m) => shown.contentWindow?.postMessage(typeof m === 'string' || target.src === 'vimeo' ? m : JSON.stringify(m), origin);
  const state = { muted: hovered, playing: false, duration: 0 };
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
    if (target.src === 'vimeo') {
      if (m.event === 'ready') hello();
      if (m.event === 'volumechange') send({ method: 'getMuted' });
      if (m.method === 'getMuted') state.muted = !!m.value;
      if (m.event === 'pause') tick(false, state.muted, state.duration);
      if (m.event === 'timeupdate') { state.duration = m.data?.duration ?? 0; tick(true, state.muted, state.duration); }
    } else if (target.src === 'youtube' && m.info) {
      if (typeof m.info.muted === 'boolean') state.muted = m.info.muted;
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
      if (m.method === 'peertube::playbackStatusUpdate') tick(m.params?.playbackState === 'playing', hovered, m.params?.duration);
    }
  });
  if (target.src !== 'archive') {
    shown.addEventListener('load', hello);
    hello();
  }
}

function toggle(button) {
  const say = () => { button.textContent = isOn() ? 'Previews and autoplay: on' : 'Previews and autoplay: off'; button.setAttribute('aria-pressed', String(isOn())); };
  button.hidden = false;
  say();
  button.addEventListener('click', () => { stored(null, () => localStorage.setItem(KEY, isOn() ? 'off' : 'on')); say(); });
}

if (typeof document !== 'undefined') {
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) cards();
  const player = document.querySelector('.player[data-key]');
  if (player) watch(player);
  const button = document.querySelector('button.autoplay');
  if (button) toggle(button);
}
