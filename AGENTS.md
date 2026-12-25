# AGENTS.md

videos.flisk.si: a Cloudflare Worker (`src/index.js`) that searches open video sources and shows a watch page. No database, no secrets, no dependencies.

- Check before you push: `bun test` and `bunx wrangler@4 deploy --dry-run --outdir dist-worker` (CI runs both). Send the dry-run output outside the repo if you run it from an agent.
- Run locally: `bun run dev` (port 8803, live sources, no cache). `wrangler dev` does not work under Bun.
- `wrangler deploy` is the user's call. Never run it without asking.
- Only good videos: what is skipped and what is taken off is in `src/quality.js` ([ADR 0006](docs/adr/0006-only-good-videos-get-in-and-stay-in.md)). To remove one video for good, add a line to `BLOCKED` there; a weak series of one channel gets a `skip` in `src/feeds.js`.
- Live sources are SepiaSearch (the PeerTube network) and the Internet Archive. No scraping and no private APIs. YouTube only through its official Data API and only for the channels in `src/feeds.js` (the owner's decision, ADR 0005).
- The catalogue grows by itself: `.github/workflows/catalogue.yml` runs `scripts/collect.js` every hour and writes the `catalogue` branch, `src/catalogue.js` reads it. Never edit that branch by hand. To add or remove a channel, change `src/feeds.js`; read [ADR 0005](docs/adr/0005-the-catalogue-grows-by-itself.md) first. The key is the repository secret `YOUTUBE_API_KEY`; it never goes in the repo or the Worker.
- Our own picks are the documentaries in `src/picks.js`, almost all on Vimeo. They cost no request. The decisions are in `docs/adr/`: where the films come from (0001), how one gets in or out (0002), what the home page leads with (0003). Read 0002 before you add a film.
- Be gentle with them: the `user-agent` is `flisk-videos/1.0 (https://videos.flisk.si)` (no personal e-mail), answers stay 10 minutes in the Cache API, one request per source per page view. Tests and scripts use fakes. Do at most a few real requests by hand to check a response shape, never a loop.
- Page addresses are built and read only in `src/paths.js`: what a page shows goes in the path, never in the query, or it is missing from Flisk Analytics ([ADR 0004](docs/adr/0004-page-addresses-say-what-is-on-the-page.md)). A search is reached by a form button, not a link (`searchButton()`).
- The home page (`/`) and a plain search show only our own videos: the picks and the catalogue. They make no request to a live source. PeerTube and the Internet Archive are asked only for `/search/<words>/open`, `/peertube` and `/archive`, and by the API. Keep it that way (ADR 0006).
- Embed and CSP design (the security core of this repo):
  - A Vimeo video plays only when its id is in `src/picks.js`; any other id is a 404. Never open `/watch` to every Vimeo id.
  - `/watch` validates `src`, `host` and `id` strictly (`src/validate.js`): a host is a lowercase public hostname (no port, userinfo, IP literal, `localhost` or internal TLD), an id is a UUID or 22-character short id (PeerTube), an Archive identifier or a Vimeo number. Anything else is a 400, before any request is made.
  - The player is one iframe with `sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"`, `referrerpolicy="no-referrer"`, `allow="fullscreen"`, `loading="lazy"`.
  - The CSP is built per response (`csp()` in `src/index.js`). `frame-src` is `'none'` on every page except `/watch`, where it is exactly the embed origin (`https://<host>`, `https://archive.org` or `https://player.vimeo.com`), never `https:` or a wildcard.
  - Thumbnails are loaded straight from the third party, with no image proxy of ours. `img-src` lists only the exact hosts of the thumbnails on that page (in practice `sepiasearch.org`, the PeerTube network's image proxy, `archive.org` and `i.vimeocdn.com`); thumbnail URLs must be https, plain hostname, no port. Never `img-src https:`.
  - Remote strings are text: titles, channels and descriptions are cleaned, capped and passed through `esc()`. URLs we print (original page, embed) are built from validated parts, not copied from a response.
  - The watch page makes one request to the video's own host (`https://<host>/api/v1/videos/<id>`, redirects not followed) or to the Archive, and none for one of our picks; a bad host cannot be steered to another path or location.
