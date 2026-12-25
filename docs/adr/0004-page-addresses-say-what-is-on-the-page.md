# 0004. Page addresses say what is on the page

- Status: accepted
- Date: 2026-12-25

## Context

We want to see which videos and topics people open, so that what we recommend can follow what they watch.

Flisk Analytics stores the path of a page view and drops everything after the `?` (`cleanPath` in `src/ingest.js` and "What is stored" in `PRIVACY.md` of flisk-sh/analytics). All our pages kept their content in the query: `/watch?src=archive&id=FromtheG1954`, `/?q=space`. In the cabinet every video was the one page `/watch`, and every search was counted as the home page `/`.

## Decision

What a page shows is in its path.

| Page | Address |
| --- | --- |
| Internet Archive video | `/watch/archive/<title>/<identifier>` |
| PeerTube video | `/watch/peertube/<title>/<host>/<id>` |
| Search | `/search/<words>[/<source>][/<length>][/page-<n>]` |

- **Kind, source, title, then id.** The cabinet lists pages as plain text, so the readable part comes before the id. Only the id (and host) finds the video. The title is for people.
- **One address per video.** A missing or different title redirects to the current one, so views of a video are not spread over several rows. If the source does not answer, the address is left as it is.
- **Titles are cut to 80 encoded characters.** Analytics keeps the first 200 characters of a path, and the id has to be among them.
- **Search words are lowercase**, so "Space" and "space" are one row. The sources do not tell them apart.
- **Old addresses keep working** and redirect: `/watch?src=&host=&id=`, `/?q=`, and the search box itself, because an HTML form can only write a query. The browser search engine entry is `/search?q=%s`, like the search box (Dec 25, 2026). It was `/?q=%s`, which still works for the people who already added it, but a scraper comes in through that address, so it may get a browser check.
- **302, not 301.** Titles change, and a browser keeps a 301 for good. These pages are `noindex`, so there is no ranking to pass on.
- **Other parameters go along** in a redirect, so `utm_source` still names where a visit came from.
- `/api/search` keeps its query: it is not a page and nobody's visit.
- "More like this" sends the event `more_like_this`, with the page it was pressed on. "Open on ..." is already counted as a link click.

## How to read it in the cabinet

- Top pages, `/watch/...`: which videos are opened. `/search/...`: what people look for, topic chips included.
- Events, `more_like_this`: which videos made somebody want another one. It is a better sign of a good video than a view.
- Scroll depth and visits per page are there for each video, because each now has its own page.

A recommendation can start from these: show more of the topics searched for most, and rank a video by `more_like_this` per view and not by views alone, since views mostly repeat what the home page already shows.

## Consequences

- Words typed in the search box are now stored in Flisk Analytics as part of the path (kept three months, no cookie, no account). A visitor can type something personal there. If that becomes a problem, count only the topic chips and send other searches to one shared address.
- The numbers say how many, from which country and on what device. They do not say who: visitors are anonymous.
- A view means that the page was opened. Whether the video was played, and for how long, is unknown, because the player is another site's page in a sandboxed frame.
- Numbers from before this change cannot be split by video. They stay under `/watch` and `/`.
- Titles in other alphabets are percent-encoded in a path, and the cabinet shows them that way until it decodes them.
- A search from the search box costs one more Worker request, for the redirect.

## Alternatives

- **Let Flisk Analytics store the query.** It promises visitors and all its sites that it does not, and queries often hold tokens and email addresses.
- **Send a custom event per video.** It counts, but heatmaps, scroll depth, top pages and entry pages are all per path and would still see one page.
- **`/watch/archive/<identifier>` without the title.** Enough for the Archive, whose identifiers are often readable, but a PeerTube id is a random UUID.
