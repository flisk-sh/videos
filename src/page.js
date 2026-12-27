// The pages of videos.flisk.si: home, results, watch. Server-rendered HTML, no framework, no build step. Every remote
// string (titles, channels, descriptions, hosts) goes through esc(); nothing remote is ever put in as markup.
import { SEARCH_LINK } from './opensearch.js';
import { SOURCE_NAMES, archiveImage } from './sources.js';
import { embedUrl, originalUrl } from './watch.js';
import { watchUrl } from '../public/play.js';
import { GROUPS, NARROWER, channelOf } from './feeds.js';
import { latestPath, searchPath, watchPath } from './paths.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const countOf = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const svg = (d, size = 20, extra = '') => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const ICON = {
  search: (s) => svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', s),
  play: (s) => svg('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>', s),
  external: (s) => svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', s),
  save: (s) => svg('<path d="M6 4h12v16l-6-4.5L6 20z"/>', s),
  similar: (s) => svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8.5 11h5M11 8.5v5"/>', s),
};

// ---- small formatters ----
export const fmtDuration = (s) => {
  if (!Number.isFinite(s) || s < 0) return '';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
export const fmtViews = (n, word = 'view') => {
  if (!Number.isFinite(n)) return '';
  const short = n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K` : String(n);
  return `${short} ${word}${n === 1 ? '' : 's'}`;
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso) => {
  const d = new Date(iso || Number.NaN);
  return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

// ---- links ----
export { watchPath, searchPath };

// A search as a form button, not a link: a crawler follows links, so links from a watch page to a search and from a search to
// its filters and pages made an endless walk that ran the Worker for each step (flisk-sh/gel ADR 0019, Dec 23). The form
// has no fields: its action is the address itself. `event` names the click in Flisk Analytics.
// `on` marks the filter that is in use, for a screen reader too.
export const searchButton = (cls, search, inner, event = '', on = false) =>
  `<form class="go" action="${esc(searchPath(search))}" method="get"><button${cls ? ` class="${cls}"` : ''} type="submit"${on ? ' aria-current="true"' : ''}${event ? ` data-flisk-event="${esc(event)}"` : ''}>${inner}</button></form>`;

// Flisk Sans: one stylesheet from flisk.si, its font files come from raw.githubusercontent.com (allowed in csp()). No font files live in this repo.
export const FONTS = '<link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">';
const BAR = '<script src="https://flisk.si/assets/bar.js" data-product="Videos" data-icon="videos" data-accent="#e11d48" data-text="Search open video sources and watch the result." defer></script><script src="https://flisk.si/assets/footer.js" defer></script>';
// Flisk analytics: one deferred script from flisk.sh (allowed by script-src and connect-src in csp()).
export const WATCHED_JS = '/watched.js'; // public/watched.js
export const SAVED_JS = '/saved.js'; // public/saved.js
export const PLAY_JS = '/play.js'; // public/play.js
// Before ANALYTICS: they wait for the page and then run in this order, and ours have to see a click first.
const scriptTags = (files) => files.map((f) => `<script type="module" src="${f}"></script>`).join('');
const ANALYTICS = '<script defer data-domain="videos.flisk.si" src="https://flisk.sh/a.js"></script>';

const CSS = `
*{box-sizing:border-box}html,body{margin:0}h1,h2,h3{font-weight:450;letter-spacing:-.016em}body{font:15px/1.5 'Flisk Sans',system-ui,-apple-system,Segoe UI,sans-serif;color:#1f2328;background:#fff}
a{color:#be123c;text-decoration:none}a:hover{text-decoration:underline}
.box{display:flex;align-items:center;gap:6px;border:1px solid #dfe1e5;border-radius:24px;padding:0 6px 0 16px;height:46px;background:#fff;box-shadow:0 1px 6px rgba(32,33,36,.08)}
.box:focus-within{box-shadow:0 1px 8px rgba(32,33,36,.2);border-color:transparent}
.box input{flex:1;min-width:0;border:0;outline:0;font:inherit;font-size:16px;background:transparent;color:inherit}
.ib{display:inline-grid;place-items:center;width:36px;height:36px;border-radius:50%;border:0;background:transparent;color:#4d5156;cursor:pointer;flex:none}
.ib:hover{background:#f1f3f4;text-decoration:none}.ib.go{color:#e11d48}
.logo{font-weight:700;font-size:22px;letter-spacing:-.02em;color:#1f2328;display:inline-flex;align-items:center;gap:8px}.logo b{font-weight:inherit}.logo span{color:#e11d48}.logo:hover{text-decoration:none}
.logo img{display:block}
.home{display:flex;flex-direction:column;align-items:center;padding:28px 24px 8px}
.home .logo{font-size:36px;margin-bottom:18px}.home form{width:min(620px,100%)}
.home .tag{color:#4d5156;margin:12px 0 0;text-align:center;max-width:680px;text-wrap:balance;font-size:14px}
.chips{display:flex;gap:8px;align-items:center;justify-content:safe center;margin-top:16px;max-width:100%;overflow-x:auto;scrollbar-width:none}.chips a{flex:none}.chips a:not(.chip){padding:7px 8px;font-size:14px}
.chip{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:18px;background:#f8f9fa;border:1px solid #f1f3f4;color:#3c4043;font-size:14px}.chip:hover{border-color:#dadce0;text-decoration:none}
header.top{display:flex;align-items:center;gap:20px;padding:18px 24px 0;flex-wrap:wrap}header.top form{flex:1;max-width:690px;min-width:260px}
.filters{display:flex;gap:6px 22px;flex-wrap:wrap;padding:14px 24px 0;align-items:center;font-size:14px}
.filters div{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.filters .of{color:#5a5f64;font-size:13px;margin-right:2px}
.pill{display:inline-block;padding:4px 12px;border-radius:16px;border:1px solid #e1e3e6;color:#3c4043;white-space:nowrap}
.pill:hover{text-decoration:none;border-color:#c4c7cc}.pill.on{background:#fff1f2;border-color:#fda4af;color:#9f1239}
main{padding:18px 24px 60px}.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.meta{color:#5a5f64;font-size:13px;margin:0 0 16px}
.note{margin:0 0 16px;padding:10px 14px;border-radius:10px;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:22px 18px}
.v .th{position:relative;display:block;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#eceff1 center/36px no-repeat url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M9 6.8v10.4L17.4 12z" fill="#c5cbd1"/></svg>')}")}
.v .th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.v .dur{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.78);color:#fff;font-size:12px;font-weight:500;padding:1px 6px;border-radius:5px}
.v h3{margin:8px 0 2px;font-size:15px;font-weight:450;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.v h3 a{color:#1f2328}.v p{margin:0;color:#4d5156;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.v .about{color:#3c4043;margin:0 0 4px;line-height:1.4;white-space:normal;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.v .by{display:flex}.v .by .ch{overflow:hidden;text-overflow:ellipsis}.v .by span+span{flex:none}.v .by .ch+span:not(:empty)::before{content:'·';margin:0 5px}
.srcb{display:inline-block;margin-top:5px;padding:1px 8px;border-radius:10px;background:#f1f3f4;color:#4d5156;font-size:12px}
.srcb.archive{background:#eff6ff;color:#1e40af}.srcb.peertube{background:#fff1f2;color:#9f1239}.srcb.vimeo{background:#ecfeff;color:#155e75}.srcb.youtube{background:#fef2f2;color:#991b1b}
.pager{display:flex;gap:10px;margin-top:28px}.pager button{padding:8px 18px;border:1px solid #e1e3e6;border-radius:20px;color:#1f2328;font-weight:500}.pager button:hover{border-color:#c4c7cc}
form.go{display:contents}
:where(form.go button){font-family:inherit;font-size:inherit;line-height:inherit;background:transparent;cursor:pointer}
.wider{display:flex;gap:8px 14px;align-items:center;flex-wrap:wrap;margin:28px 0 0;color:#5a5f64;font-size:13px}
.empty{color:#4d5156}.empty b{color:#202124}
footer.f{padding:0 24px 40px;color:#5a5f64;font-size:12px;max-width:720px}
.watch{max-width:1080px;margin:0 auto}
.player{position:relative;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden}.player iframe,.player video,.player img{position:absolute;inset:0;width:100%;height:100%;border:0}.player iframe{color-scheme:light}.player img{object-fit:cover;filter:blur(28px) brightness(.35);transform:scale(1.12)}
.watch h1{font-size:22px;line-height:1.3;margin:16px 0 6px;overflow-wrap:anywhere}
.watch section.rowsec{margin:28px 0 0}.watch .by{color:#4d5156;font-size:14px;margin:0 0 12px}.watch .by b{color:#1f2328;font-weight:600}
.acts{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0 18px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:8px 16px;border-radius:20px;border:1px solid #e1e3e6;color:#1f2328;font-weight:500;font-size:14px}.btn:hover{border-color:#c4c7cc;text-decoration:none}
.btn.main{background:#e11d48;border-color:#e11d48;color:#fff}.btn.main:hover{background:#be123c}
.save{font-family:inherit;line-height:inherit;background:none;cursor:pointer}.save[hidden]{display:none}.feat .save{margin-left:6px}.save[aria-pressed=true] svg{fill:currentColor}
.th .preview{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none;object-fit:cover;background:#000}.previewing .th .dur,.previewing .th .badge{visibility:hidden}.yt .mini{visibility:hidden}.bar{display:block;height:3px;margin:2px 0 -5px;background:#e11d48;transform-origin:left;animation:fill 10s linear forwards}@keyframes fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.v{position:relative}.mini{position:absolute;top:6px;right:6px;display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:rgba(0,0,0,.65);color:#fff}.mini[aria-pressed=true]{background:#e11d48}
.mini:focus-visible{outline:2px solid #fff;outline-offset:-4px}
@media (hover:hover){.mini[aria-pressed=false]{opacity:0}.v:hover .mini,.v:focus-within .mini{opacity:1}}
.desc{white-space:pre-line;background:#f8f9fa;border-radius:12px;padding:14px 16px;color:#3c4043;font-size:14px;overflow-wrap:anywhere}
section.feat{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:0 28px;align-items:center;margin:0 0 34px}
.feat .th{position:relative;display:block;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#111}.feat .th img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.feat .dur{position:absolute;right:10px;bottom:10px;background:rgba(0,0,0,.78);color:#fff;font-size:13px;font-weight:500;padding:2px 8px;border-radius:6px}
.feat h2{font-size:30px;line-height:1.2;margin:0 0 10px;overflow-wrap:anywhere}.feat h2 a{color:inherit}.feat p{margin:0 0 12px}.feat .who{color:#5a5f64;font-size:14px;margin-bottom:18px}.feat .eyebrow{color:#be123c;font-size:13px;font-weight:600;margin-bottom:6px}
.badge{display:inline-block;padding:2px 8px;border-radius:6px;background:#fde68a;color:#422006;font-size:12px;font-weight:600}.th .badge{position:absolute;left:6px;top:6px;background:rgba(0,0,0,.78);color:#fde68a;font-weight:500}.by .badge{margin-left:6px}
section.rowsec{margin:0 0 30px}#because .last::after{content:attr(data-title)}.mine{margin:-6px 0 12px;color:#5a5f64;font-size:13px}.forget,.plain{border:0;padding:0;background:none;color:#be123c;font:inherit;font-size:13px;text-decoration:underline;cursor:pointer}section.rowsec h1,section.rowsec h2,.how h2{font-size:18px;line-height:1.3;margin:0 0 12px;letter-spacing:-.01em}section.rowsec h1 small,section.rowsec h2 small{font-weight:400;font-size:13px;color:#5a5f64;margin-left:6px}
.ad{position:relative;display:grid;grid-template-columns:220px minmax(0,1fr);gap:18px;align-items:center;max-width:680px;margin:0 0 30px;padding:14px;border:1px solid #e1e3e6;border-radius:14px}
.ad .th{display:block;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:#eceff1}.ad img{display:block;width:100%;height:100%;object-fit:cover}
.ad h3{font-size:17px;line-height:1.3;margin:0 0 4px;overflow-wrap:anywhere}.ad h3 a{color:#1f2328}.ad h3 a::after{content:"";position:absolute;inset:0}.ad p{margin:0 0 6px;color:#3c4043;font-size:14px}.ad .who{margin:0;color:#5a5f64;font-size:13px}.ad .who a{position:relative;z-index:1;color:inherit;text-decoration:underline}
.rowsec h2 .all{font-size:14px;margin-left:12px}
.row{display:grid;grid-auto-flow:column;grid-auto-columns:min(78%,280px);gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-padding:0 16px;margin:0 -16px;padding:0 16px 10px;overscroll-behavior-x:contain}
.row>.v{scroll-snap-align:start;min-width:0}
.how{border:1px solid #e1e3e6;border-radius:14px;padding:18px 20px;background:#f8f9fa;margin-top:8px}
.how .cols{display:grid;grid-template-columns:repeat(4,1fr);gap:18px 28px}.how .cols>div{min-width:0}.how h3{font-size:15px;margin:0 0 6px}.how p{margin:0 0 8px;color:#3c4043;font-size:14px}
.how code{font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:#eceff1;border-radius:5px;padding:1px 5px;overflow-wrap:anywhere}
.how pre{margin:6px 0 0;padding:10px 12px;border-radius:8px;background:#eceff1;overflow-x:auto;font-size:13px}.how pre code{background:none;padding:0;overflow-wrap:normal}
@media (min-width:900px){.row{grid-auto-columns:280px;gap:18px;margin:0 -24px;padding:0 24px 10px;scroll-padding:0 24px}}
@media (min-width:900px) and (max-width:1199px){.how .cols{grid-template-columns:repeat(2,1fr)}}
@media (hover:hover){@supports selector(::scroll-button(left)){.rowsec{position:relative}.row{scrollbar-width:none;anchor-name:--row;anchor-scope:--row}
.row::scroll-button(*){position:absolute;position-anchor:--row;top:calc(anchor(top) + 58px);width:40px;height:40px;border:1px solid rgba(255,255,255,.35);border-radius:50%;background:rgba(0,0,0,.78);color:#fff;font:22px/1 system-ui;cursor:pointer}
.row::scroll-button(left){content:'\\2039' / 'Back';left:8px}.row::scroll-button(right){content:'\\203A' / 'More';right:8px}
.row::scroll-button(*):disabled{visibility:hidden}.row::scroll-button(*):focus-visible{outline:2px solid #fff;outline-offset:-4px}}}
@media (prefers-reduced-motion:no-preference){.row{scroll-behavior:smooth}}
@media (max-width:760px){section.feat{grid-template-columns:1fr;gap:16px}.feat h2{font-size:24px}}
@media (max-width:520px){.ad{grid-template-columns:1fr;gap:10px}}
@media (max-width:899px){.how .cols{grid-template-columns:1fr}}
@media (max-width:700px){header.top,.filters,main,footer.f{padding-left:16px;padding-right:16px}header.top{padding-top:14px}.home{padding:20px 16px 4px}.home .logo{font-size:30px}.chips{justify-content:flex-start;align-self:stretch;margin-inline:-16px;padding:0 16px;max-width:none}.rowsec h2 small{display:none}}
:root{color-scheme:light dark}
@media (prefers-color-scheme:dark){
body{color:#e6e8eb;background:#0f1115}a{color:#fb7185}
.box{background:#171a20;border-color:#2a2e35;box-shadow:none}.box:focus-within{border-color:#fb7185;box-shadow:none}
.ib{color:#b4bac0}.ib:hover{background:#23272e}.ib.go{color:#fb7185}
.logo,.v h3 a,.watch .by b,.pager button,.btn{color:#e6e8eb}.empty b{color:#f1f3f4}
.wider,.home .tag,.v p,.watch .by,.empty,.meta,.filters .of,footer.f,section.rowsec h1 small,section.rowsec h2 small{color:#b4bac0}
.chip{background:#171a20;border-color:#2a2e35;color:#d2d5d9}.chip:hover{border-color:#4a4f58}
.pill{border-color:#2a2e35;color:#d2d5d9}.pill:hover{border-color:#4a4f58}.pill.on{background:#3b1220;border-color:#9f1239;color:#fecdd3}
.note{background:#2a1a0c;border-color:#7c3a12;color:#fdba74}
.mine{color:#b4bac0}.forget,.plain{color:#fb7185}.v .about{color:#d2d5d9}.v .th,.ad .th{background-color:#23272e}.ad{border-color:#2a2e35}.ad h3 a{color:#e6e8eb}.ad p{color:#c4c8cd}.ad .who{color:#b4bac0}
.srcb{background:#23272e;color:#c0c5ca}.srcb.archive{background:#13233f;color:#93c5fd}.srcb.peertube{background:#3b1220;color:#fda4af}.srcb.vimeo{background:#0c2f3a;color:#a5e4f3}.srcb.youtube{background:#3f1515;color:#fca5a5}.feat .eyebrow{color:#fb7185}.feat .who{color:#b4bac0}
.pager button,.btn{border-color:#2a2e35}.pager button:hover,.btn:hover{border-color:#4a4f58}
.btn.main{background:#e11d48;border-color:#e11d48;color:#fff}.btn.main:hover{background:#be123c}
.desc{background:#171a20;color:#d2d5d9}
.how{background:#171a20;border-color:#2a2e35}.how p{color:#c4c8cd}.how code,.how pre{background:#23272e}
}
`;

const ORIGIN = 'https://videos.flisk.si';
const ABOUT_US = 'videos.flisk.si: hand-picked documentaries, and a search of open video sources (PeerTube and the Internet Archive).';
// What a chat or a social network shows when somebody shares the page (docs/adr/0013). An app reads the picture from its own
// host, so it needs no place in the page's policy. Vimeo has the same picture in a larger size.
const shareTags = ({ title, about, image, path }) =>
  `<meta property="og:site_name" content="videos.flisk.si"><meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}">${path ? `<meta property="og:url" content="${esc(ORIGIN + path)}">` : ''}<meta property="og:image" content="${esc(image ? largeImage(image) : `${ORIGIN}/icon-512.png`)}"><meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`;
const largeImage = (url) => (url.startsWith('https://i.vimeocdn.com/') ? url.replace(/_640$/, '_1280') : url);
// One line of a description, short enough for a preview.
const oneLine = (text) => {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > 200 ? `${s.slice(0, 199).toWellFormed()}…` : s;
};

// What a search engine reads about a film: https://developers.google.com/search/docs/appearance/structured-data/video
// It is data, not a script that runs, so the page's policy has no place for it. "<" is written so that no text can end it.
const filmData = (target, video, image) =>
  `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'VideoObject', name: video.title, description: oneLine(video.description), thumbnailUrl: largeImage(image), uploadDate: video.published, duration: `PT${video.duration}S`, embedUrl: embedUrl(target) }).replace(/</g, '\\u003c')}</script>`;

// `share` is what a shared link shows: { title, about, image, path }, each with a fallback. `path` is also the page's own address
// for search engines, on the pages they may keep.
const shell = (title, body, { bar = true, noindex = false, scripts = [], share = {} } = {}) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(share.about || ABOUT_US)}">${shareTags({ title, ...share, about: share.about || ABOUT_US })}${noindex ? '<meta name="robots" content="noindex">' : share.path ? `<link rel="canonical" href="${esc(ORIGIN + share.path)}">` : ''}<link rel="icon" href="/icon.svg"><link rel="apple-touch-icon" href="/icon-512.png">${bar ? SEARCH_LINK : ''}${FONTS}<style>${CSS}</style>${scriptTags(scripts)}${ANALYTICS}</head><body>${BAR}${body}</body></html>`;

const logo = (size) => `<a class="logo" href="/"><img src="/icon.svg" width="${size}" height="${size}" alt=""><b>videos<span>.</span>flisk</b></a>`;

// The filters (source, length) ride along as hidden fields, so a new search keeps them. A form can only write a query, so
// /search answers with a redirect to the address in the path.
const searchBox = (q, { src, dur } = {}, autofocus = false) => `<form class="box" action="/search" method="get" role="search"><input name="q" value="${esc(q)}" aria-label="Search videos" placeholder="Search open videos" autocomplete="off" maxlength="200"${autofocus ? ' autofocus' : ''}>${src && src !== 'all' ? `<input type="hidden" name="src" value="${esc(src)}">` : ''}${dur ? `<input type="hidden" name="dur" value="${esc(dur)}">` : ''}<button class="ib go" type="submit" aria-label="Search">${ICON.search(20)}</button></form>`;

// The topic chips on the home page, each a plain search link, or a page of its own where a topic has one (docs/adr/0020).
// "Surprise me" picks one of them.
export const TOPICS = ['Science', 'Nature', 'Space', 'History', 'Music', 'Documentary', 'Education', 'Technology', 'AI', 'Art', 'Cooking', 'Sport', 'Travel'];
export const TOPIC_PAGES = { Technology: { group: 'technology' }, AI: { group: 'technology', about: 'ai' } };
const topicPath = (t) => (TOPIC_PAGES[t] ? latestPath(TOPIC_PAGES[t]) : searchPath({ q: t.toLowerCase() }));
const ext = (href, text) => `<a href="${esc(href)}" rel="noopener noreferrer">${esc(text)}</a>`;

// YouTube asks every site that uses its API to say so and to link these two. Only pages that show something of YouTube say it.
const YOUTUBE_TERMS = `This site uses YouTube API Services: ${ext('https://www.youtube.com/t/terms', 'YouTube Terms of Service')}, ${ext('https://policies.google.com/privacy', 'Google Privacy Policy')}.`;

// `event` names a click on one of the cards in Flisk Analytics.
const isYouTube = (r) => r.src === 'youtube';
const rowSection = (title, note, results, { more = '', event = '' } = {}) =>
  Array.isArray(results) && results.length ? `<section class="rowsec"><h2>${esc(title)}${note ? `<small>${esc(note)}</small>` : ''}${more ? `<a class="all" href="${esc(more)}">See all</a>` : ''}</h2><div class="row">${results.map((r) => card(r, event)).join('')}</div></section>` : '';

const howItWorks = () =>
  `<section class="how" aria-labelledby="how"><h2 id="how">How it works</h2><div class="cols">` +
  `<div><h3>Where results come from</h3><p>The documentaries, short films and music are chosen by hand from publishers such as The New York Times Op-Docs, The New Yorker and Aeon, and play in their own ${ext('https://vimeo.com', 'Vimeo')} player. A search looks through these and the videos of the channels we chose, collected through the day. If you ask for more, it also looks in ${ext('https://joinpeertube.org', 'PeerTube')}, found through ${ext('https://sepiasearch.org', 'SepiaSearch')}, and in the ${ext('https://archive.org/details/movies', 'Internet Archive')}.</p></div>` +
  `<div><h3>Add it as a search engine</h3><p>In Dia, Chrome or Edge: Settings, Search engine, Manage search engines, Add. Name <code>flisk videos</code>, shortcut <code>v</code>, URL <code>${esc(`${ORIGIN}/search?q=%s`)}</code>. Then type <code>v</code>, a space and your search in the address bar.</p></div>` +
  `<div><h3>Use the API</h3><p>Public JSON, no key, CORS open.</p><pre><code>${esc(`curl '${ORIGIN}/api/search?q=ljubljana'`)}</code></pre></div>` +
  `<div><h3>What you watched</h3><p>When you press play, this browser remembers the video for 30 days, to suggest others like it. The list stays in this browser and is never sent to us. The same goes for what you save for later, which stays until you remove it.</p>${forget}</div>` +
  `<div><h3>Previews and autoplay</h3><p>With a mouse, resting on a picture plays it without sound, and after ten seconds its page opens. Videos start by themselves where their source allows it. The video's site sees you as soon as its preview starts.</p><button type="button" class="plain autoplay" hidden></button></div>` +
  `</div></section>`;

// Hidden until the script has seen that this browser can keep a list. The cards get a smaller one from the script itself. What
// the list keeps about the video is written on it (docs/adr/0018).
const saveButton = (r) =>
  `<button type="button" class="btn save" hidden data-path="${esc(watchPath(r))}" data-title="${esc(r.title)}" data-channel="${esc(r.channel)}" data-length="${esc(fmtDuration(r.duration ?? Number.NaN))}" data-image="${esc(r.thumbnail)}">${ICON.save(16)}<span>Save for later</span></button>`;

// The film of the day, large, above the rows.
const featuredCard = (r) =>
  r ? `<section class="feat" aria-labelledby="feat"><a class="th" href="${esc(watchPath(r))}" aria-label="Watch ${esc(r.title)}"><img src="${esc(r.thumbnail)}" alt="" referrerpolicy="no-referrer"><span class="dur">${esc(fmtDuration(r.duration))}</span></a><div><p class="eyebrow">Documentary of the day</p><h2 id="feat"><a href="${esc(watchPath(r))}">${esc(r.title)}</a></h2><p>${esc(r.snippet)}</p><p class="who">${esc([r.channel, fmtDate(r.published)].filter(Boolean).join(' · '))}</p><a class="btn main" href="${esc(watchPath(r))}">${ICON.play(16)}Watch</a> ${saveButton(r)}</div></section>` : '';

// A partner's card from the ad exchange, or ours (src/ad.js). It is on the home page only, never by somebody's video.
const adCard = (c) =>
  c ? `<aside class="ad" aria-label="${esc(c.label)}"><a class="th" href="${esc(c.link)}" target="_blank" rel="sponsored noopener" tabindex="-1" aria-hidden="true"><img src="${esc(c.image)}" alt="" loading="lazy"></a><div><h3><a href="${esc(c.link)}" target="_blank" rel="sponsored noopener">${esc(c.title)}</a></h3><p>${esc(c.text)}</p><p class="who"><b>${esc(c.label)}</b> · ${esc(c.by)}${c.report ? ` · <a href="${esc(c.report)}" target="_blank" rel="noopener">Report</a>` : ''}</p></div></aside>` : '';

const pickSections = (rows) => rows.map((r) => rowSection(r.title, r.note, r.results)).join('');

// `fresh` are the newest videos of the catalogue that grows by itself (src/catalogue.js), empty when it could not be read.
// `recommended` is a daily mix of the rest of that catalogue. homeRows() in src/recommend.js chooses both.
// `picks` are our own rows (src/picks.js), always there. `topics` are the chips. `random` is injected so a test can pin the "Surprise me" link.
// One card for each video that "Because you watched" can choose from, for the script on the home page (public/watched.js).
export const videoKey = ({ src, id }) => `${src}/${id}`;
export const cardsPage = (videos) => videos.map((v) => `<div data-key="${esc(videoKey(v))}" data-topics="${esc(v.topics)}" data-channel="${esc(channelOf(v))}">${card(v, 'because_you_watched')}</div>`).join('\n');

const forget = '<button type="button" class="forget" hidden>Clear history</button>';
// Empty and hidden until the script has something to show, so somebody without history sees nothing of it.
const becauseSection = `<section class="rowsec" id="because" hidden><h2>Because you watched <span class="last"></span></h2><p class="mine">Only this browser knows what you watched, for 30 days. ${forget}</p><div class="row"></div></section>`;

// Also empty and hidden until there is something in it (public/saved.js).
const savedSection = '<section class="rowsec" id="saved" hidden><h2>Saved for later</h2><p class="mine">Only this browser knows what you saved. <button type="button" class="plain more" hidden></button> <span role="status"></span> <button type="button" class="plain undo" hidden>Undo</button></p><div class="row"></div></section>';

export const homePage = ({ picks = [], fresh = [], recommended = [], yours = [], featured = null, topics = TOPICS, ad = null, random = Math.random } = {}) => {
  const rows = picks.map((r) => ({ ...r, results: r.results.filter((v) => v.id !== featured?.id) })); // the film of the day is above them
  return shell(
    'videos.flisk.si: search and watch open videos',
    `<div class="home"><h1 class="sr">Documentaries, short films and music worth your time</h1>${logo(44)}${searchBox('', {}, true)}<p class="tag">Hand-picked documentaries and short films, and new videos from channels we trust.</p><nav class="chips" aria-label="Topics">${topics.map((t) => `<a class="chip" href="${esc(topicPath(t))}">${esc(t)}</a>`).join('')}<a href="${esc(topicPath(topics[Math.floor(random() * topics.length)]))}">Surprise me</a></nav></div>` +
      `<main>${featuredCard(featured)}${savedSection}${becauseSection}${pickSections(rows.slice(0, 1))}${rowSection('Latest from channels we follow', 'updated through the day', fresh, { more: latestPath() })}${rowSection('Recommended today', 'a new mix every day', recommended, { event: 'recommended', more: fresh.length ? '' : latestPath() })}${adCard(ad)}${pickSections(rows.slice(1))}${howItWorks()}</main>${[...fresh, ...recommended, ...yours].some(isYouTube) ? `<footer class="f">${YOUTUBE_TERMS}</footer>` : ''}`,
    { scripts: [WATCHED_JS, SAVED_JS, PLAY_JS], share: { image: featured?.thumbnail, path: '/' } },
  );
};

const DUR_FILTERS = [[null, 'Any length'], ['short', 'Short (under 4 min)'], ['medium', 'Medium (4 to 20 min)'], ['long', 'Long (over 20 min)']];
const SRC_FILTERS = [['all', 'Our videos'], ['vimeo', 'Our picks'], ['youtube', 'YouTube'], ['ccc', 'media.ccc.de'], ['peertube', 'PeerTube'], ['archive', 'Internet Archive'], ['open', 'Everything']];
const siteName = (r) => (r.src === 'peertube' ? `PeerTube · ${r.host}` : SOURCE_NAMES[r.src]);
const badge = (r) => (r?.badge ? `<span class="badge">${esc(r.badge)}</span>` : '');

// `about` says what the video is about. Only our own videos have it (src/picks.js, aboutOf() in src/quality.js).
// `site` names where it plays: in a list that can mix our videos with ones that nobody checked, not in our own rows.
const card = (r, event = '', site = false) => {
  const tag = event ? ` data-flisk-event="${esc(event)}"` : '';
  return `<article class="v"><a class="th" href="${esc(watchPath(r))}"${tag} aria-label="Watch ${esc(r.title)}">${r.thumbnail ? `<img src="${esc(r.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${r.duration != null ? `<span class="dur">${esc(fmtDuration(r.duration))}</span>` : ''}${badge(r)}</a><h3><a href="${esc(watchPath(r))}"${tag}>${esc(r.title)}</a></h3>${r.about ? `<p class="about">${esc(r.about)}</p>` : ''}<p class="by">${[r.people ? `<span>${esc(`${r.people} people this week`)}</span>` : '', r.channel ? `<span class="ch">${esc(r.channel)}</span>` : '', `<span>${esc([fmtViews(r.views, r.src === 'archive' ? 'download' : 'view'), fmtDate(r.published)].filter(Boolean).join(' · '))}</span>`].join('')}</p>${site || r.src === 'youtube' ? `<span class="srcb ${esc(r.src)}">${esc(siteName(r))}</span>` : ''}</article>`;
};

export function resultsPage({ q, src, dur, page, results, sources, hasMore, close = false, followed = new Set() }) {
  const f = { q, src, dur };
  const pill = (on, search, label) => searchButton(`pill${on ? ' on' : ''}`, search, esc(label), '', on);
  const filters = `<div class="filters"><div role="group" aria-label="Length"><span class="of" aria-hidden="true">Length</span>${DUR_FILTERS.map(([k, label]) => pill((dur || null) === k, { q, src, dur: k }, label)).join('')}</div><div role="group" aria-label="Source"><span class="of" aria-hidden="true">Source</span>${SRC_FILTERS.filter(([k]) => !['youtube', 'ccc'].includes(k) || followed.has(k) || src === k).map(([k, label]) => pill(src === k, { q, src: k, dur }, label)).join('')}</div></div>`;
  const failed = Object.keys(sources).filter((s) => sources[s] === 'failed');
  const alive = Object.keys(sources).filter((s) => sources[s] === 'ok');
  let note = '';
  if (failed.length && alive.length) note = `<p class="note">${esc(failed.map((s) => SOURCE_NAMES[s]).join(' and '))} did not answer, so these are ${esc(alive.map((s) => SOURCE_NAMES[s]).join(' and '))} results only. Try again in a minute.</p>`;
  else if (failed.length) note = `<p class="note">${esc(failed.map((s) => SOURCE_NAMES[s]).join(' and '))} did not answer. Try again in a minute.</p>`;
  const body = results.length
    ? `<p class="meta">${esc(countOf(results.length, 'video'))}${page > 1 ? `, page ${page}` : ''}</p>${close ? '<p class="empty">Nothing here has all of these words. These come close.</p>' : ''}<div class="grid">${results.map((r) => card(r, '', true)).join('')}</div>`
    : failed.length && !alive.length
      ? ''
      : `<p class="empty"><b>No videos for “${esc(q)}”.</b> Try other words${dur || src !== 'all' ? ', or <a href="' + esc(searchPath({ q })) + '">clear the filters</a>' : ''}.</p>`;
  const pager = page > 1 || hasMore ? `<nav class="pager" aria-label="Pages">${page > 1 ? searchButton('', { ...f, page: page - 1 }, 'Previous') : ''}${hasMore ? searchButton('', { ...f, page: page + 1 }, 'More videos') : ''}</nav>` : '';
  const open = src === 'all' ? `<div class="wider">${searchButton('btn', { q, src: 'open', dur }, `${ICON.search(16)}Search PeerTube and the Internet Archive too`, 'search_open')}<span>Anybody can upload there, and we do not check it.</span></div>` : '';
  return shell(`${q} - videos.flisk.si`, `<header class="top">${logo(30)}${searchBox(q, f)}</header>${filters}<main><h1 class="sr">Videos for “${esc(q)}”</h1>${note}${body}${pager}${open}</main><footer class="f">Our videos are our own picks and the channels we follow. Wider searches also ask PeerTube (through SepiaSearch) and the Internet Archive.${results.some(isYouTube) ? ` ${YOUTUBE_TERMS}` : ''}</footer>`, { noindex: true, scripts: [SAVED_JS, PLAY_JS] });
}

// Everything in the catalogue, newest first, a page at a time. The pager is buttons, for the reason given at searchButton().
// A group in NARROWER has a second line: what to narrow it to (`narrower`) and the order, each only when enough videos are behind it.
export function latestVideosPage({ results, hasMore, group, about = null, popular = false, page, narrower = [], hasPopular = false }) {
  const link = (on, to, name) => `<a class="pill${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''} href="${esc(latestPath(to))}">${esc(name)}</a>`;
  const parts = NARROWER[group];
  const more = parts
    ? `<nav class="filters" aria-label="${esc(GROUPS[group])}">${narrower.length ? `<div><span class="of" aria-hidden="true">About</span>${link(!about, { group, popular }, 'All')}${narrower.map((k) => link(about === k, { group, about: k, popular }, parts[k])).join('')}</div>` : ''}${hasPopular || popular ? `<div><span class="of" aria-hidden="true">Order</span>${link(!popular, { group, about }, 'Newest')}${link(popular, { group, about, popular: true }, 'Popular')}</div>` : ''}</nav>`
    : '';
  const kinds = `<nav class="filters" aria-label="Kinds of videos"><div>${[[null, 'Everything'], ...Object.entries(GROUPS)].map(([k, name]) => link(group === k, { group: k }, name)).join('')}</div></nav>${more}`;
  const name = about ? parts[about] : group ? GROUPS[group] : '';
  const to = (n, text) => `<form class="go" action="${esc(latestPath({ group, about, popular, page: n }))}" method="get"><button type="submit">${text}</button></form>`;
  const pager = page > 1 || hasMore ? `<nav class="pager" aria-label="Pages">${page > 1 ? to(page - 1, popular ? 'Previous' : 'Newer videos') : ''}${hasMore ? to(page + 1, popular ? 'More videos' : 'Older videos') : ''}</nav>` : '';
  const body = results.length ? `<div class="grid">${results.map((r) => card(r, '', true)).join('')}</div>` : '<p class="empty"><b>Nothing to show here right now.</b> Try again in a few minutes.</p>';
  const how = popular ? '<p class="meta">Popular where they come from, in the last 12 months. Each site has its own order, and the sites take turns.</p>' : '';
  return shell(
    `${name ? `${name}: ${popular ? 'popular' : 'latest'} videos` : 'Latest videos'} - videos.flisk.si`,
    `<header class="top">${logo(30)}${searchBox('')}</header>${kinds}<main><section class="rowsec"><h1>${esc(name || 'Latest videos')}<small>${popular ? 'most popular first' : 'newest first'}</small></h1></section>${how}${body}${pager}</main><footer class="f">These videos are our own picks and the channels we chose, and play in their own players.${results.some(isYouTube) ? ` ${YOUTUBE_TERMS}` : ''}</footer>`,
    { share: { about: `The ${popular ? 'most popular' : 'newest'} videos of the channels we chose${popular ? '' : ', and our own picks'}${name ? `: ${about ? name : name.toLowerCase()}` : ''}.`, image: results.find((r) => r.thumbnail)?.thumbnail, path: latestPath({ group, about, popular, page }) }, scripts: [SAVED_JS, PLAY_JS] },
  );
}

// The watch page: the player is one sandboxed iframe on the video's own host (the CSP for this page allows exactly that
// origin). Behind it is the picture of the video, if it is one of ours, which shows until the player has loaded (docs/adr/0011).
// Then the text we know about it, a search for `similar` videos and what to watch `next` (src/recommend.js). `video` is null when the source did not answer and
// we know nothing of it ourselves; `silent` says that the source did not answer.
export function watchPage({ src, host, id, video, next = [], known = { title: '', topics: '' }, similar = null, silent = !video }) {
  const target = { src, host, id };
  const title = video?.title || (src === 'peertube' ? `Video on ${host}` : id);
  const site = host;
  const film = src === 'vimeo' && !!video; // our own picks, the only pages of videos that robots may read (docs/adr/0014)
  const meta = video ? [video.views != null ? fmtViews(video.views, src === 'archive' ? 'download' : 'view') : '', fmtDate(video.published), video.duration != null ? fmtDuration(video.duration) : ''].filter(Boolean).join(' · ') : '';
  return shell(
    `${title} - videos.flisk.si`,
    `${film ? filmData(target, video, known.thumbnail) : ''}<header class="top">${logo(30)}${searchBox('')}</header><main><div class="watch"><div class="player" data-key="${esc(videoKey(target))}" data-title="${esc(known.title)}" data-topics="${esc(known.topics)}">${known.thumbnail ? `<img src="${esc(known.thumbnail)}" alt="" referrerpolicy="no-referrer">` : ''}<iframe src="${esc(watchUrl(embedUrl(target), src, { autoplay: false }))}" title="${esc(title)}" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" referrerpolicy="${src === 'youtube' ? 'strict-origin-when-cross-origin' : 'no-referrer'}" allow="autoplay; fullscreen" loading="lazy"></iframe></div><h1>${esc(title)}</h1><p class="by">${video?.channel ? `<b>${esc(video.channel)}</b> · ` : ''}${esc(meta ? `${meta} · ` : '')}<span class="srcb ${esc(src)}">${esc(siteName(target))}</span>${badge(video)}</p><div class="acts"><a class="btn main" href="${esc(originalUrl(target))}" rel="noopener noreferrer" target="_blank">${ICON.external(16)}Open on ${esc(site)}</a>${video?.talk ? `<a class="btn" href="${esc(video.talk.url)}" rel="noopener noreferrer" target="_blank">${ICON.external(16)}More on ${esc(video.talk.name)}</a>` : ''}${similar ? searchButton('btn', similar, `${ICON.similar(16)}More like this`, 'more_like_this') : ''}${video ? saveButton({ ...target, title: video.title, channel: video.channel, duration: video.duration, thumbnail: known.thumbnail ?? (src === 'archive' ? archiveImage(id) : '') }) : ''}</div>${video?.description ? `<div class="desc">${esc(video.description)}</div>` : ''}${silent ? `<p class="note">${esc(site)} did not answer, so the player may not work right now. Try again in a minute.</p>` : ''}${rowSection('Watch next', '', next, { event: 'watch_next' })}</div></main><footer class="f">The player is embedded from ${esc(site)} and runs in a sandbox.${[src, ...next.map((r) => r.src)].includes('youtube') ? ` ${YOUTUBE_TERMS}` : ''}</footer>`,
    { noindex: !film, scripts: [WATCHED_JS, SAVED_JS, PLAY_JS], share: { title, about: oneLine(video?.description), image: known.thumbnail, path: watchPath({ ...target, title: video?.title }) } },
  );
}

export const messagePage = (title, text) => shell(`${title} - videos.flisk.si`, `<header class="top">${logo(30)}${searchBox('')}</header><main><h1 class="sr">${esc(title)}</h1><p class="empty"><b aria-hidden="true">${esc(title)}</b> ${esc(text)}</p><p><a href="/">See what is on today</a></p></main>`, { noindex: true });
