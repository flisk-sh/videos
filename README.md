# videos.flisk.si

[![Mac](https://img.shields.io/badge/Mac-Download-555555?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-macOS.dmg)
[![Windows](https://img.shields.io/badge/Windows-Download-0078D6?style=for-the-badge)](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-Windows.exe)
[![Linux](https://img.shields.io/badge/Linux-Download-FCC624?style=for-the-badge&logo=linux&logoColor=black)](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-Linux.AppImage)
[![Linux_.deb](https://img.shields.io/badge/Linux_.deb-Download-A81D33?style=for-the-badge&logo=debian&logoColor=white)](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-Linux.deb)

**[⬇ Get the app](#get-the-app)**

Hand-picked documentaries, short films and music, and a search of open video sources, from the browser's address bar. A Cloudflare Worker with no database, no keys and no dependencies.

Nothing is scraped. YouTube is used only through its official API, for a list of channels we chose, or for talks that their organiser lists itself.

- **Our picks**: documentaries, short films and music films chosen by hand from publishers such as The New York Times Op-Docs, The New Yorker, Field of Vision and Aeon, in `src/picks.js`. They play in the publisher's own Vimeo player. Why these, and how a film gets in: [docs/adr](docs/adr).
- **Channels we follow**: six small GitHub Actions (documentaries, science, technology, short films, music, making) look at the PeerTube channels, the conferences on [media.ccc.de](https://media.ccc.de) and [AI Engineer's list of talks](https://ai.engineer/data) in `src/feeds.js` through the day, and add what is new and a little of what is older to `catalogue.json` on the `catalogue` branch, which the site reads. They fill the "Latest" row and `/latest`, and are in search results. [ADR 0005](docs/adr/0005-the-catalogue-grows-by-itself.md) says why and how to add a channel, [ADR 0008](docs/adr/0008-each-kind-of-video-grows-on-its-own-schedule.md) how the groups and schedules work.
- **Trending today**: what Flisk Ranker's daily scanner found, in its own row on the home page and on `/trending`. Cards open on the video's own site ([ADR 0027](docs/adr/0027-what-is-trending-has-its-own-row.md)).
- **One card from the ad exchange** ([flisk-sh/ads](https://github.com/flisk-sh/ads)) between two rows of the home page: a partner's, or ours. It is labelled and is never on a watch page. `src/ad.js`.
- **PeerTube**: the search of each server whose channels we follow, for that server's own videos ([ADR 0026](docs/adr/0026-the-wider-search-asks-only-places-we-trust.md)).
- **Internet Archive**, the films of the collections in `src/trusted.js`, through its [advanced search](https://archive.org/advancedsearch.php).

A search shows our own videos: the picks, then the channels we follow. It asks nobody else. "Everything" (`/search/<words>/open`) also asks PeerTube and the Internet Archive, in parallel, one request to each server and one to the Archive per page view, with answers cached 10 minutes. Only the places in `src/trusted.js` are asked, and only their videos play here; we do not check each one. If one does not answer, the other one's results are shown with a small note. Results are interleaved and de-duplicated. Filters are part of the address: length (short under 4 minutes, medium, long over 20 minutes) and source. The Internet Archive cannot filter by length, so for it the filter is applied to the runtime it reports, and items with no runtime are left out of a length-filtered search.

The home page (`/`) has something to watch right away: a documentary of the day, six rows of our picks (new, award winners, nature and science, people, short films, music), the newest videos of the channels we follow, topic chips (links to `/search/<topic>`, or for Technology and AI to their pages, only topics with at least four videos, plus "Surprise me") and a "How it works" card. It makes no request to PeerTube or the Internet Archive.

What is not good enough is skipped, and leaves if it is already in: [ADR 0006](docs/adr/0006-only-good-videos-get-in-and-stay-in.md). To take one video off for good, add a line to `BLOCKED` in `src/quality.js`.

The watch page (`/watch/peertube/<title>/<host>/<id>` `/watch/archive/<title>/<identifier>`, or `/watch/vimeo/<title>/<number>` for a film in our picks) embeds the source's own player in a sandboxed iframe, over the picture of the video while it loads ([ADR 0011](docs/adr/0011-the-player-has-a-picture-and-no-sharing.md)), with the title, description, channel, a link to the original page and a "More like this" search (by a topic that enough of our other videos share; for a video that is not ours, by its title, everywhere). Under it, "Watch next" shows eight related videos from our picks and the catalogue, and the home page has a "Recommended today" row and, for somebody who has watched something, "Because you watched", from a history that stays in their browser ([ADR 0007](docs/adr/0007-what-to-watch-next.md)). A film can be saved for later, in a list that stays there too ([ADR 0018](docs/adr/0018-saved-films-stay-in-the-browser.md)). Each card of our own videos says what the video is about ([ADR 0009](docs/adr/0009-a-card-says-what-the-video-is-about.md)). See AGENTS.md for how the host and id are validated and how the Content-Security-Policy is built.

A shared link shows the title, a line of text and the picture of the page ([ADR 0013](docs/adr/0013-a-shared-link-shows-the-video.md)).

## Get the app

| Platform | Download | Notes |
|---|---|---|
| macOS | [.dmg](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-macOS.dmg) | Drag Flisk Videos into Applications, then follow First run on a Mac below. Or, with no warning: `brew tap flisk-sh/videos https://github.com/flisk-sh/videos && brew trust flisk-sh/videos && brew install --cask flisk-videos` |
| Windows | [.exe](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-Windows.exe) | Open it. On "Windows protected your PC", press More info, then Run anyway |
| Linux | [AppImage](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-Linux.AppImage) · [.deb](https://github.com/flisk-sh/videos/releases/latest/download/Flisk-Videos-Linux.deb) | AppImage: `chmod +x Flisk-Videos-Linux.AppImage`, then open it. .deb: `sudo apt install ./Flisk-Videos-Linux.deb` |
| Android, iPhone, iPad | no app file yet | Open https://videos.flisk.si/app and add it to the home screen |

**First run on a Mac.** The app is not signed by Apple, because we pay no fee, so the Mac stops it the first time. You do this once:

1. Open the `.dmg` and drag **Flisk Videos** into **Applications**.
2. Open Flisk Videos from Applications. The Mac says it could not verify the app. Press **Done**, not Move to Bin.
3. Open the Apple menu, **System Settings**, **Privacy & Security**, and scroll down. Press **Open Anyway** next to Flisk Videos.
4. When the warning comes back, press **Open Anyway** again, and use your password or Touch ID if asked.

No **Open Anyway** button? Open the app once more, then look again. Or skip all of this with one line in Terminal after step 1:

```sh
xattr -dr com.apple.quarantine "/Applications/Flisk Videos.app" && open "/Applications/Flisk Videos.app"
```

The Homebrew command in the table shows no warning at all.

Only download Flisk Videos from this page or GitHub Releases.

## Addresses

What is on a page is in the path of its address, because Flisk Analytics counts paths and drops the query ([ADR 0004](docs/adr/0004-page-addresses-say-what-is-on-the-page.md)).

- `/watch/archive/<title>/<identifier>`, `/watch/vimeo/<title>/<number>`, `/watch/peertube/<title>/<host>/<id>`
- `/watch/youtube/<title>/<id>`, only for videos in the catalogue
- `/watch/ccc/<title>/<id>`, a talk from media.ccc.de, only when it is in the catalogue
- `/latest`, `/latest/music`, `/latest/music/page-2`
- `/latest/technology`, narrower `/latest/technology/ai` (`agents`, `mcp`, `rag`), and by popularity `/latest/technology/ai/popular`
- `/search/<words>`, then optionally the source (or `open`), the length and the page: `/search/world+war/archive/long/page-2`

Each page is also there in German, under `/de/`: `/de/`, `/de/latest/music`, `/de/search/natur`. English is the default. The API has one address for both ([ADR 0025](docs/adr/0025-the-pages-in-german.md)).

The older `/?q=`, `/watch?src=&id=` and a title that is missing or out of date redirect to these. `src/paths.js` is the only place that builds and reads them.

## API

`GET /api/search?q=&src=all|peertube|archive|vimeo&dur=short|medium|long&page=` returns

```json
{ "q": "ljubljana", "page": 1, "hasMore": true, "sources": { "peertube": "ok", "archive": "ok" },
  "results": [{ "id": "...", "src": "peertube", "host": "video.example.org", "title": "...", "channel": "...",
                "thumbnail": "https://...", "duration": 1071, "views": 3, "published": "2006-12-08T06:23:59.019Z",
                "url": "https://video.example.org/videos/watch/...", "watch": "https://videos.flisk.si/watch/peertube/<title>/video.example.org/..." }] }
```

`duration` is in seconds. For the Internet Archive `views` is its download count and `host` is `archive.org`. The API's `all` includes the live sources, limited to the places in `src/trusted.js`; only the search page starts with our own videos. `src=vimeo` searches only our picks; their `views` is null. Videos from YouTube are not in the API. Talks from media.ccc.de are, with `src` `ccc`. Public JSON, CORS open, no cookies. Errors are JSON: 400 for a bad parameter, 405 for anything but GET and HEAD, 502 when no source answers.

## Make it a search engine in Dia/Chrome/Edge/Firefox

The site publishes an OpenSearch descriptor at `https://videos.flisk.si/opensearch.xml` and the home and result pages advertise it with a `<link rel="search">` tag.

- **Dia, Chrome, Edge**: Settings, Search engine, Manage search engines, Add. Name `flisk videos`, shortcut `v`, URL `https://videos.flisk.si/search?q=%s`. Then type `v`, a space, and your search in the address bar. (Visiting the site first may also list it under "Inactive shortcuts" for one-click activation.)
- **Firefox**: open the site and use the address bar's "Add flisk videos" entry, or add it under Settings, Search, Search Shortcuts.

## Develop

```bash
bun test
bun run dev        # http://localhost:8803, live sources, no cache
bun run check      # wrangler dry-run bundle
bun scripts/collect.js <folder> music   # one run of the collector, asks the channels of every group that is due
```

The YouTube channels in `src/feeds.js` are on hold: the owner decided on 2026-12-25 to go on without a YouTube key ([ADR 0010](docs/adr/0010-short-films-and-music-by-hand-too.md)). The collector leaves them out, and the pages do not name YouTube.
