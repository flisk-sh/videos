# videos.flisk.si

Hand-picked documentaries, and a search of open video sources, from the browser's address bar. A Cloudflare Worker with no database, no keys and no dependencies.

Nothing is scraped. YouTube is used only through its official API, for a list of channels we chose.

- **Our picks**: documentaries chosen by hand from publishers such as The New York Times Op-Docs, The New Yorker, Field of Vision and Aeon, in `src/picks.js`. They play in the publisher's own Vimeo player. Why these, and how a film gets in: [docs/adr](docs/adr).
- **Channels we follow**: five small GitHub Actions (documentaries, science, short films, music, making) look at the YouTube and PeerTube channels in `src/feeds.js` through the day, and add what is new and a little of what is older to `catalogue.json` on the `catalogue` branch, which the site reads. They fill the "Latest" row and `/latest`, and lead search results. [ADR 0005](docs/adr/0005-the-catalogue-grows-by-itself.md) says why and how to add a channel, [ADR 0008](docs/adr/0008-each-kind-of-video-grows-on-its-own-schedule.md) how the groups and schedules work.
- **PeerTube**, through [SepiaSearch](https://sepiasearch.org), the search engine of the federated PeerTube network.
- **Internet Archive**, the `movies` collection, through its [advanced search](https://archive.org/advancedsearch.php).

PeerTube and the Internet Archive are queried in parallel (one request each per page view, answers cached 10 minutes). If one does not answer, the other one's results are shown with a small note. Results are interleaved and de-duplicated. Matching picks lead the first page. Filters are part of the address: length (short under 4 minutes, medium, long over 20 minutes) and source. The Internet Archive cannot filter by length, so for it the filter is applied to the runtime it reports, and items with no runtime are left out of a length-filtered search.

The home page (`/`) has something to watch right away: a documentary of the day, four rows of our picks (new, award winners, nature and science, people), topic chips (links to `/search/<topic>`, plus "Surprise me"), a "Popular on PeerTube" row (SepiaSearch, `sort=-views`, published in the last 30 days, at least a minute long, a broad `documentary` search because SepiaSearch refuses an empty one), a "Classic films and shorts" row (the Archive's `feature_films` and `prelinger` collections, most downloaded first) and a "How it works" card. 12 cards per row, at most one channel twice while others are waiting, and a long film that was uploaded to several servers only once. That is at most 2 upstream requests per home view, run in parallel, and the finished home data is kept 15 minutes in the Cache API. Every block is optional: a source that does not answer only leaves its row out, the page is still a 200 with the search box and the chips.

The watch page (`/watch/peertube/<title>/<host>/<id>` `/watch/archive/<title>/<identifier>`, or `/watch/vimeo/<title>/<number>` for a film in our picks) embeds the source's own player in a sandboxed iframe, with the title, description, channel, a link to the original page and a "More like this" search. See AGENTS.md for how the host and id are validated and how the Content-Security-Policy is built.

## Addresses

What is on a page is in the path of its address, because Flisk Analytics counts paths and drops the query ([ADR 0004](docs/adr/0004-page-addresses-say-what-is-on-the-page.md)).

- `/watch/archive/<title>/<identifier>`, `/watch/vimeo/<title>/<number>`, `/watch/peertube/<title>/<host>/<id>`
- `/watch/youtube/<title>/<id>`, only for videos in the catalogue
- `/latest`, `/latest/music`, `/latest/music/page-2`
- `/search/<words>`, then optionally the source, the length and the page: `/search/world+war/archive/long/page-2`

The older `/?q=`, `/watch?src=&id=` and a title that is missing or out of date redirect to these. `src/paths.js` is the only place that builds and reads them.

## API

`GET /api/search?q=&src=all|peertube|archive|vimeo&dur=short|medium|long&page=` returns

```json
{ "q": "ljubljana", "page": 1, "hasMore": true, "sources": { "peertube": "ok", "archive": "ok" },
  "results": [{ "id": "...", "src": "peertube", "host": "video.example.org", "title": "...", "channel": "...",
                "thumbnail": "https://...", "duration": 1071, "views": 3, "published": "2006-12-08T06:23:59.019Z",
                "url": "https://video.example.org/videos/watch/...", "watch": "https://videos.flisk.si/watch/peertube/<title>/video.example.org/..." }] }
```

`duration` is in seconds. For the Internet Archive `views` is its download count and `host` is `archive.org`. `src=vimeo` searches only our picks; their `views` is null. Videos from YouTube are not in the API. Public JSON, CORS open, no cookies. Errors are JSON: 400 for a bad parameter, 405 for anything but GET and HEAD, 502 when no source answers.

## Make it a search engine in Dia/Chrome/Edge/Firefox

The site publishes an OpenSearch descriptor at `https://videos.flisk.si/opensearch.xml` and the home and result pages advertise it with a `<link rel="search">` tag.

- **Dia, Chrome, Edge**: Settings, Search engine, Manage search engines, Add. Name `flisk videos`, shortcut `v`, URL `https://videos.flisk.si/?q=%s`. Then type `v`, a space, and your search in the address bar. (Visiting the site first may also list it under "Inactive shortcuts" for one-click activation.)
- **Firefox**: open the site and use the address bar's "Add flisk videos" entry, or add it under Settings, Search, Search Shortcuts.

## Develop

```bash
bun test
bun run dev        # http://localhost:8803, live sources, no cache
bun run check      # wrangler dry-run bundle
bun scripts/collect.js <folder> [group]   # one run of the collector, asks every channel (of the group) once
```

The YouTube channels need a free YouTube Data API key in the repository secret `YOUTUBE_API_KEY` ([ADR 0005](docs/adr/0005-the-catalogue-grows-by-itself.md)). Without it the collector leaves them out.
