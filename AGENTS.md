# AGENTS.md

videos.flisk.si: a Cloudflare Worker (`src/index.js`) that searches open video sources and shows a watch page. No database, no secrets, no dependencies.

- Check before you push: `bun test` and `bunx wrangler@4 deploy --dry-run --outdir dist-worker` (CI runs both). Send the dry-run output outside the repo if you run it from an agent.
- Run locally: `bun run dev` (port 8803, live sources, no cache). `wrangler dev` does not work under Bun.
- `wrangler deploy` is the user's call. Never run it without asking.
- Live sources are SepiaSearch (the PeerTube network) and the Internet Archive. No YouTube, no scraping, no private APIs. Keep it that way; the README says so too.
- Our own picks are the documentaries in `src/picks.js`, almost all on Vimeo. They cost no request. The decisions are in `docs/adr/`: where the films come from (0001), how one gets in or out (0002), what the home page leads with (0003). Read 0002 before you add a film.
- Be gentle with them: the `user-agent` is `flisk-videos/1.0 (https://videos.flisk.si)` (no personal e-mail), answers stay 10 minutes in the Cache API, one request per source per page view. Tests and scripts use fakes. Do at most a few real requests by hand to check a response shape, never a loop.
- Page addresses are built and read only in `src/paths.js`: what a page shows goes in the path, never in the query, or it is missing from Flisk Analytics ([ADR 0004](docs/adr/0004-page-addresses-say-what-is-on-the-page.md)). A search is reached by a form button, not a link (`searchButton()`).
- The home page (`/`) shows a film of the day and four rows of our own picks (static, no request), then two live rows (`homeFeeds()` in `src/sources.js`): popular on PeerTube and Internet Archive classics. At most 2 upstream requests per home view (one per source, parallel), the finished data cached 15 minutes under one key and only when both rows loaded; a failed source just drops its row, never the page. Tests: `test/home.test.js` (count the calls in the fake fetch). SepiaSearch needs a non-empty `search`, so the popular row uses one broad word (`POPULAR.query`); do not loop real requests to tune it. The home's `img-src` is built from the thumbnails on the page like the results page's.
- Embed and CSP design (the security core of this repo):
  - A Vimeo video plays only when its id is in `src/picks.js`; any other id is a 404. Never open `/watch` to every Vimeo id.
  - `/watch` validates `src`, `host` and `id` strictly (`src/validate.js`): a host is a lowercase public hostname (no port, userinfo, IP literal, `localhost` or internal TLD), an id is a UUID or 22-character short id (PeerTube), an Archive identifier or a Vimeo number. Anything else is a 400, before any request is made.
  - The player is one iframe with `sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"`, `referrerpolicy="no-referrer"`, `allow="fullscreen"`, `loading="lazy"`.
  - The CSP is built per response (`csp()` in `src/index.js`). `frame-src` is `'none'` on every page except `/watch`, where it is exactly the embed origin (`https://<host>`, `https://archive.org` or `https://player.vimeo.com`), never `https:` or a wildcard.
  - Thumbnails are loaded straight from the third party, with no image proxy of ours. `img-src` lists only the exact hosts of the thumbnails on that page (in practice `sepiasearch.org`, the PeerTube network's image proxy, `archive.org` and `i.vimeocdn.com`); thumbnail URLs must be https, plain hostname, no port. Never `img-src https:`.
  - Remote strings are text: titles, channels and descriptions are cleaned, capped and passed through `esc()`. URLs we print (original page, embed) are built from validated parts, not copied from a response.
  - The watch page makes one request to the video's own host (`https://<host>/api/v1/videos/<id>`, redirects not followed) or to the Archive, and none for one of our picks; a bad host cannot be steered to another path or location.
