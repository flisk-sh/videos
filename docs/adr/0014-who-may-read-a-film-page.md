# 0014. Search engines and link previews may read the pages of our own films

- Status: accepted by the owner on 2026-12-25
- Date: 2026-12-25

## Context

The site has about 200 visitors and nobody can find a film of ours through a search engine: `robots.txt` closes every address under `/watch`, and each of those pages also says `noindex`. Apps that obey `robots.txt` for previews, [Facebook's among them](https://developers.facebook.com/docs/sharing/webmasters/web-crawlers), show no picture for a shared film either.

The door was closed for a reason. Links from a video to a search and on to more videos made an endless walk that ran the Worker at each step (flisk-sh/gel ADR 0019). On 2026-12-25 a scraper on this site alone used most of the account's 100,000 free requests of the day.

## Decision

Open only what is ours and finite.

1. `robots.txt` allows `/watch/vimeo/`, our hand-picked films, for everybody. The one pick that plays from the Internet Archive stays closed with the rest of that source. PeerTube, Internet Archive and YouTube pages and all searches stay closed.
2. Those film pages lose `noindex` and get a `VideoObject` description (title, text, picture, length, date), which search engines read.
3. `/sitemap.xml` lists them. It is a fixed file, so reading it costs no Worker request (ADR 0016). `bun scripts/sitemap.js` writes it from `src/picks.js`, and a test fails when it is out of date.

## Consequences

- About 60 pages can be found, each with a text that we wrote. A robot that reads all of them makes about 60 requests.
- "Watch next" on those pages links to PeerTube videos too. They stay closed, so an obedient robot stops there.
- A robot that ignores `robots.txt` is not stopped by this, and was not before. That needs a limit in Cloudflare, which is looked after elsewhere.
- Undo: put the line back in `robots.txt` and take `/watch/vimeo/` out of `crawl_trap` in `docs/gel.json`. That entry tells GEL these pages are few; without it GEL closed them again on the same day (#78).

## Alternatives

- **Open all of `/watch`.** Anybody's upload would be on our name in a search engine, and the walk would be endless again.
- **Open it only for preview robots, by name.** Shared links get their pictures, but nobody finds the site.
