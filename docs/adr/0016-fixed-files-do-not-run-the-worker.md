# 0016. Fixed files do not run the Worker

- Status: accepted by the owner on 2026-12-25
- Date: 2026-12-25

## Context

All Flisk sites share 100,000 free Worker requests a day. What one visit to this site costs, read from the code:

| Step | Worker requests of this site |
| --- | --- |
| Home page, first visit of the day | 2: the page, `/icon.svg` |
| The same, for somebody who has watched something | 3: also `/cards` |
| Home page again within five minutes | 0: the browser keeps it |
| A search from the box | 2: the redirect, the page |
| A video | 1, or 2 when its address has an old title |
| Each robot that asks for `/robots.txt` or `/favicon.ico` | 1 each |

[Cloudflare does not count static files](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/). `public/watched.js` is one already. The icons, `robots.txt` and `opensearch.xml` never change between two deploys, yet the Worker makes them each time.

## Decision

Put `icon.svg`, `icon-512.png`, `icon-16.png`, `favicon.ico`, `robots.txt` and `opensearch.xml` into `public/`, with their headers in `public/_headers`, and take their code out of the Worker. The pages point to `/icon.svg` for their icon and no longer carry a copy each.

## Consequences

- A first visit costs one request in place of two, and a robot that only reads `robots.txt` costs none.
- The icons are drawn in flisk-sh/flisk-emoji. A new one now goes into `public/`, not into `src/icon.js`.
- About 110 KB of pictures written as text leave the Worker's code.
- The local server (`scripts/dev.js`) has to serve the whole folder.
- It does not stop a scraper. Each page that it asks for still runs the Worker.

## Alternatives

- **[Workers Cache](https://developers.cloudflare.com/workers/cache/).** It saves computing time, not requests: Cloudflare counts each hit, and with it on, static files count as well. It would make this worse.
- **Make the film pages and the home page at deploy time, as files.** Then a scraper of those pages costs nothing. But the home page shows videos that arrive every two hours without a deploy. Worth another look if the daily limit is hit again.
- **A limit per visitor in the Worker.** The request is already counted when our code sees it. A limit has to be in Cloudflare, in front of the Worker.
