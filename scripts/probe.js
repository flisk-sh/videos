import { FEEDS } from '../src/feeds.js';
import { weakTitle } from '../src/quality.js';
const H = { 'user-agent': 'flisk-videos/1.0 (https://videos.flisk.si)', accept: 'application/json' };
const get = async (u) => { try { const r = await fetch(u, { headers: H, signal: AbortSignal.timeout(12000) }); return r.ok ? await r.json() : { err: r.status }; } catch (e) { return { err: String(e).slice(0, 80) }; } };
const now = Date.now(), ago = (d) => new Date(now - d * 864e5).toISOString();
const pct = (v) => ({ n: v.name.slice(0, 80), p: v.publishedAt?.slice(0, 10), o: v.originallyPublishedAt?.slice(0, 10), m: Math.round(v.duration / 60), v: v.views, l: v.likes });
console.log('## our channels');
await Promise.all(FEEDS.filter((f) => f.type === 'peertube').map(async (f) => {
  const all = []; let total = 0;
  for (let s = 0; s < 1000; s += 100) { const d = await get(`https://${f.host}/api/v1/video-channels/${f.channel}/videos?sort=-publishedAt&start=${s}&count=100&nsfw=false`); if (!d.data) { console.log(f.key, 'ERR', d.err); break; } total = d.total; all.push(...d.data); if (all.length >= total || !d.data.length) break; }
  const short = all.filter((v) => v.duration < 300), weak = all.filter((v) => v.duration >= 300 && weakTitle(v.name, f.skip));
  console.log(JSON.stringify({ key: f.key, total, newest: all[0]?.publishedAt, d30: all.filter((v) => v.publishedAt > ago(30)).length, d365: all.filter((v) => v.publishedAt > ago(365)).length, short: short.length, weak: weak.length, remote: all.filter((v) => v.isLocal === false).length, pass: all.length - short.length - weak.length, weakTitles: weak.slice(0, 6).map((v) => v.name) }));
}));
const ch = new Map();
const add = (v) => {
  const k = `${v.channel.name}@${v.channel.host}`;
  const c = ch.get(k) ?? { k, dn: v.channel.displayName, ids: new Set(), views: 0, likes: 0 };
  if (!c.ids.has(v.uuid)) { c.ids.add(v.uuid); c.views += v.views; c.likes += v.likes; ch.set(k, c); }
};
for (const [days, sort, pages] of [[30, '-likes', 10], [30, '-views', 10], [30, '-publishedAt', 15], [365, '-likes', 10], [365, '-views', 10]]) {
  for (let s = 0; s < pages * 100; s += 100) {
    const d = await get(`https://sepiasearch.org/api/v1/search/videos?start=${s}&count=100&sort=${sort}&durationMin=300&nsfw=false&startDate=${ago(days)}&languageOneOf[]=en`);
    if (!d.data) { console.log('ERR', days, sort, s, JSON.stringify(d)); break; }
    if (!s) console.log('## scan', days, sort, 'total', d.total);
    d.data.forEach(add);
    if (s + 100 >= d.total || !d.data.length) break;
  }
}
const n = (c) => c.ids.size, score = (c) => c.likes / n(c) + c.views / n(c) / 100;
const short = [...ch.values()].sort((a, b) => score(b) - score(a)).slice(0, 180);
console.log('## channels seen', ch.size, 'read', short.length);
for (let i = 0; i < short.length; i += 12) await Promise.all(short.slice(i, i + 12).map(async (c) => {
  const [name, host] = c.k.split('@');
  const [info, list, top] = await Promise.all([get(`https://${host}/api/v1/video-channels/${name}`), get(`https://${host}/api/v1/video-channels/${name}/videos?sort=-publishedAt&count=25&nsfw=false`), get(`https://${host}/api/v1/video-channels/${name}/videos?sort=-views&count=6&nsfw=false`)]);
  if (!list.data) return console.log('- ', c.k, 'ERR', list.err);
  const long = list.data.filter((v) => v.duration >= 300 && !weakTitle(v.name));
  console.log(JSON.stringify({ k: c.k, dn: c.dn, fol: info.followersCount, total: list.total, of25: long.length, d30: long.filter((v) => v.publishedAt > ago(30)).length, d365: long.filter((v) => v.publishedAt > ago(365)).length, cat: [...new Set(list.data.map((v) => v.category?.label))].slice(0, 3), lic: [...new Set(list.data.map((v) => v.licence?.label))].slice(0, 2), about: (info.description ?? '').replace(/\s+/g, ' ').slice(0, 140), new: long.slice(0, 4).map(pct), top: (top.data ?? []).slice(0, 3).map(pct) }));
}));
