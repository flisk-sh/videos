// Writes public/sitemap.xml: the pages that a search engine may show (docs/adr/0014). Run it after a change to src/picks.js:
//   bun scripts/sitemap.js
import { GROUPS } from '../src/feeds.js';
import { LANGS, inLang, latestPath, watchPath } from '../src/paths.js';
import { PICKS } from '../src/picks.js';

export const sitemap = () => {
  const pages = ['/', latestPath(), ...Object.keys(GROUPS).map((group) => latestPath({ group })), ...PICKS.filter((p) => p.src === 'vimeo').map(watchPath)];
  const paths = LANGS.flatMap((lang) => pages.map((p) => inLang(lang, p)));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>https://videos.flisk.si${p.replace(/&/g, '&amp;')}</loc></url>`).join('\n')}\n</urlset>\n`;
};

if (import.meta.main) await Bun.write(new URL('../public/sitemap.xml', import.meta.url), sitemap());
