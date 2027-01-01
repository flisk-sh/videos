import { describe, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { fakeFetch, htmlOf } from './fakes.js';

const ORIGIN = 'https://videos.flisk.si';
const get = (path) => handle(new Request(ORIGIN + path), { PUBLIC_ORIGIN: ORIGIN }, { fetch: fakeFetch(), cache: null });

describe('the app', () => {
  test('/app says how to install on each device, in both languages', async () => {
    for (const [path, heading] of [['/app', 'Get the app'], ['/de/app', 'App holen']]) {
      const res = await get(path);
      expect(res.headers.get('content-security-policy')).toContain(`${ORIGIN}/install.js`);
      const page = await htmlOf(res, expect);
      expect(page).toContain(`<h1>${heading}</h1>`);
      for (const device of ['Android', 'iPhone, iPad', 'Windows', 'Mac', 'Linux']) expect(page).toContain(`<th scope="row">${device}</th>`);
    }
  });
  test('every page links to it and may read the manifest', async () => {
    const res = await get('/de/latest');
    expect(res.headers.get('content-security-policy')).toContain("manifest-src 'self'");
    const page = await res.text();
    expect(page).toContain('href="/de/app"');
    expect(page).toContain('<link rel="manifest" href="/manifest.webmanifest">');
  });
  test('the manifest is one a browser can install', async () => {
    const manifest = await Bun.file(new URL('../public/manifest.webmanifest', import.meta.url)).json();
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map((i) => i.sizes)).toContain('512x512');
    for (const icon of manifest.icons) expect(await Bun.file(new URL(`../public${icon.src}`, import.meta.url)).exists()).toBe(true);
  });
});
