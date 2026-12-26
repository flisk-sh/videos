# AGENTS.md

videos.flisk.si: a Cloudflare Worker (`src/index.js`) that searches open video sources and shows a watch page. No database, no secrets, no dependencies.

- Check before you push: `bun test` and `bunx wrangler@4 deploy --dry-run --outdir dist-worker` (CI runs both). Send the dry-run output outside the repo if you run it from an agent.
- Run locally: `bun run dev` (port 8803, live sources, no cache). `wrangler dev` does not work under Bun.
- `wrangler deploy` is the user's call. Never run it without asking.
- Only good videos: what is skipped and what is taken off is in `src/quality.js` ([ADR 0006](docs/adr/0006-only-good-videos-get-in-and-stay-in.md)). To remove one video for good, add a line to `BLOCKED` there; a weak series of one channel gets a `skip` in `src/feeds.js`. What is fine but not for a first-time visitor (software releases, tutorials, making-ofs) gets an `offHome` there and stays off the home page only.
- Live sources are SepiaSearch (the PeerTube network) and the Internet Archive. No scraping and no private APIs. YouTube only through its official Data API and only for the channels in `src/feeds.js` (the owner's decision, ADR 0005).
- The catalogue grows by itself: the `.github/workflows/grow-*.yml` schedules call `collect.yml`, which runs `scripts/collect.js` for one group and writes the `catalogue` branch, `src/catalogue.js` reads it. Never edit that branch by hand. To add or remove a channel, change `src/feeds.js`; read ADRs [0005](docs/adr/0005-the-catalogue-grows-by-itself.md) and [0008](docs/adr/0008-each-kind-of-video-grows-on-its-own-schedule.md) first. YouTube is on hold, by the owner's decision (ADR 0010): do not ask for a key.
- Our own picks are the documentaries, short films and music films in `src/picks.js`, almost all on Vimeo. Vimeo forbids automated access, so look a film up by hand, one at a time, never with a script or a feed (ADR 0010). The topics `science`, `music` and `craft` also put a film on that page of `/latest`; `fiction` marks a made-up story. They cost no request. The decisions are in `docs/adr/`: where the films come from (0001), how one gets in or out (0002), what the home page leads with (0003). Read 0002 before you add a film.
- Be gentle with them: the `user-agent` is `flisk-videos/1.0 (https://videos.flisk.si)` (no personal e-mail), answers stay 10 minutes in the Cache API, one request per source per page view. Tests and scripts use fakes. Do at most a few real requests by hand to check a response shape, never a loop.
- The icons, `robots.txt` and `opensearch.xml` are files in `public/`, because Cloudflare does not count those as Worker requests ([ADR 0016](docs/adr/0016-fixed-files-do-not-run-the-worker.md)). The icons are drawn in flisk-sh/flisk-emoji: do not edit them here.
- `PRIVACY.md` is kept by hand and nothing updates it: a change to what the site stores, sends or loads from others must change it too.
- Robots may read the home page, `/latest` and our own films on `/watch/vimeo/`, nothing else ([ADR 0014](docs/adr/0014-who-may-read-a-film-page.md)). After a change to `src/picks.js`, run `bun scripts/sitemap.js`.
- The search of our own videos is `searchOurs()` in `src/search.js`, in memory ([ADR 0015](docs/adr/0015-a-search-that-forgives.md)). The topics in `src/feeds.js` and `src/picks.js` count for more than descriptions.
- Page addresses are built and read only in `src/paths.js`: what a page shows goes in the path, never in the query, or it is missing from Flisk Analytics ([ADR 0004](docs/adr/0004-page-addresses-say-what-is-on-the-page.md)). A search is reached by a form button, not a link (`searchButton()`).
- The home page (`/`) and a plain search show only our own videos: the picks and the catalogue. They make no request to a live source; the home page also reads the card of the ad exchange, kept 10 minutes. PeerTube and the Internet Archive are asked only for `/search/<words>/open`, `/peertube` and `/archive`, and by the API. Keep it that way (ADR 0006).
- Recommendations ("Watch next", "Recommended today") are chosen in `src/recommend.js` from our picks and the catalogue only, by the topics we wrote, with no request and no view numbers. Read [ADR 0007](docs/adr/0007-what-to-watch-next.md) before you change the order. The topics in `src/picks.js` and `src/feeds.js` decide what is related, so choose them with care.
- "Because you watched" runs in the browser (`public/watched.js`). What somebody watched must never leave it: not in a request, an event, an address or a text that can be clicked. The server only gives everybody the same cards (`/cards`).
- "Saved for later" runs in the browser too (`public/saved.js`, [ADR 0018](docs/adr/0018-saved-films-stay-in-the-browser.md)), with the same rule: the list never leaves it, and Flisk Analytics sees no click on a save button. It reads a card's link, title, length (`.dur`), channel (`.ch`) and picture from the page, so keep those when you change `card()`. These two are the only scripts of our own.
- Embed and CSP design (the security core of this repo):
  - A Vimeo video plays only when its id is in `src/picks.js`; any other id is a 404. Never open `/watch` to every Vimeo id.
  - `/watch` validates `src`, `host` and `id` strictly (`src/validate.js`): a host is a lowercase public hostname (no port, userinfo, IP literal, `localhost` or internal TLD), an id is a UUID or 22-character short id (PeerTube), an Archive identifier or a Vimeo number. Anything else is a 400, before any request is made.
  - The player is one iframe with `sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"`, `referrerpolicy="no-referrer"`, `allow="fullscreen"`, `loading="lazy"`. A PeerTube player always gets `p2p=0`, so viewers do not see each other's IP address ([ADR 0011](docs/adr/0011-the-player-has-a-picture-and-no-sharing.md)).
  - The CSP is built per response (`csp()` in `src/index.js`). `frame-src` is `'none'` on every page except `/watch`, where it is exactly the embed origin (`https://<host>`, `https://archive.org` or `https://player.vimeo.com`), never `https:` or a wildcard.
  - Thumbnails are loaded straight from the third party, with no image proxy of ours. `img-src` lists only the exact hosts of the thumbnails on that page (in practice `sepiasearch.org`, the PeerTube network's image proxy, `archive.org` and `i.vimeocdn.com`); thumbnail URLs must be https, plain hostname, no port. Never `img-src https:`.
  - The home page has one card from the ad exchange (`src/ad.js`, [flisk-sh/ads](https://github.com/flisk-sh/ads)). Its picture may come only from the exchange's own host. Never put it on `/watch`: the videos and players are not ours.
  - Remote strings are text: titles, channels and descriptions are cleaned, capped and passed through `esc()`. URLs we print (original page, embed) are built from validated parts, not copied from a response.
  - The watch page makes one request to the video's own host (`https://<host>/api/v1/videos/<id>`, redirects not followed) or to the Archive, and none for one of our picks (besides the catalogue file, kept ten minutes); a bad host cannot be steered to another path or location.

<!-- gel:principles:start -->
## Flisk principles

These hold for every Flisk repository. This repository's own documents win where they differ.

- Before you change what a person sees, or decide what to build: [product principles](https://github.com/flisk-sh/.github/blob/main/docs/PRODUCT.md) and [design principles](https://github.com/flisk-sh/.github/blob/main/docs/DESIGN.md).
- Before you add or judge a security measure: the [threat model](https://github.com/flisk-sh/.github/blob/main/docs/SECURITY.md). It says what we accept, too.
- Before you open a pull request: run `/code-review` on the change and check the result in the running product ([why](https://github.com/flisk-sh/.github/blob/main/docs/adr/0009-claude-reviews-and-the-merge-job-approves.md)).
- A pull request that waits for the owner stays a draft and says for what, on a line of its own in its description: `Waits for: the owner, to say if it goes live`. Without that line it counts as forgotten after three hours ([why](https://github.com/flisk-sh/gel/blob/main/docs/adr/0057-a-draft-that-waits-for-the-owner-is-told-from-a-forgotten-one.md)).

GEL writes this block. Change it [in flisk-sh/gel](https://github.com/flisk-sh/gel/blob/main/lib/batch/principles.mjs).
<!-- gel:principles:end -->
