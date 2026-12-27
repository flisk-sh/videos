# 0024. Counting views across sources

- Status: accepted by the owner on 2026-12-27
- Date: 2026-12-27
- Follows: [ADR 0004](0004-page-addresses-say-what-is-on-the-page.md), [ADR 0007](0007-what-to-watch-next.md), [ADR 0020](0020-technology-is-a-kind-of-its-own.md), [ADR 0023](0023-autoplay-a-preview-on-hover-and-open-after-ten-seconds.md), [Analytics ADR 0013](https://github.com/flisk-sh/analytics/blob/main/docs/adr/0013-the-public-trends-list.md)

## Context

The owner wants views counted. Today Flisk Analytics counts page views, and its public list (`/api/trends`) gives trends.flisk.si the watch pages of our Vimeo films, from 5 different people in 7 days. On 2026-12-27 that list was empty.

One number is harder than it looks:

- **A page view is not a watched video.** With ADR 0023 a resting pointer opens pages.
- **Much of our traffic is robots**: 44 of the first 50 views looked like it on 2026-12-25 (ADR 0020).
- **Five sources tell us different things.** PeerTube's player reports playing [through its embed API](https://docs.joinpeertube.org/support/doc/api/embeds). Vimeo's has a [Player SDK](https://help.vimeo.com/hc/en-us/articles/12427952387601-Overview-Player-SDK). YouTube's needs Google's script in our page. For the Internet Archive and media.ccc.de we know of nothing.
- **The sources' own numbers do not compare**, and Archive counts downloads, not views (ADR 0020).
- The repository is public, so numbers do not go into the `catalogue` branch (ADR 0007).

## Decision

### Three things, never added together

| Name | Means | How |
| --- | --- | --- |
| **Open** | the watch page was shown | the page view, as today |
| **Play** | somebody watched | the event `play`, once per page view |
| **Opened by hovering** | the ten seconds of ADR 0023 ran out | the event `hover_open` |

### When is it a play

| Source | A play is |
| --- | --- |
| Vimeo, YouTube, PeerTube, media.ccc.de in our `<video>` | the player reports 10 seconds of playing (half of a video shorter than 20 seconds), with the tab visible. The messages are read by our own script; nothing of theirs is loaded into our page |
| Internet Archive, and media.ccc.de's own player when autoplay is off | somebody pressed in the player |

PeerTube's reports do not say whether it is muted, so there a page that hovering opened counts only after a press.

A silent autoplay is not a play until the visitor presses in the player or turns the sound on. So a page that opened by itself and was left alone counts as an open only. "Because you watched" uses the same rule, or autoplay would fill it with videos nobody chose.

The two ways are not equal, so they are never ranked against each other: a press says less than ten seconds of playing.

### Which number is shown, and where

1. **People, not presses**, and only from **5 different people in 7 days**. Below that nothing is shown, not "0".
2. Visitors with Do Not Track or Global Privacy Control, and the scrapers Analytics leaves out, are not counted.
3. A card says "12 people this week" only above that line.
4. **"Popular" on `/latest/technology` stays the source's order** (ADR 0020). A second order, "Popular here", appears when at least 12 videos of a page have 5 people. It never mixes with the source's numbers.
5. **Watch next stays by topic** (ADR 0007). Numbers may break ties only when the usual video has about 100 plays a month.

### Where it is kept

In Flisk Analytics, not in a new database here. That needs a change and an ADR there first:

- The public list counts `play` events, with the same mark that says a visitor may be counted (today only page views carry it). Analytics Engine has 20 text fields and all are used, so nothing new is stored per visit beyond that number.
- The list reads `/watch/<source>/...` for all five sources. Only videos of `src/picks.js` and the catalogue get a number. The list cannot know the catalogue, so whoever reads it drops the rest, as Trends does. PeerTube and Archive pages that anybody can open are never shown.
- A search word is never part of it: only the shapes of watch pages are read.

This Worker reads the public list at most once an hour and keeps it in the Cache API. When it does not answer, the pages show no numbers.

Built on 2026-12-27: points 1 to 3. "Popular here" (point 4) waits until there are numbers to order by.

## Consequences

- Each play is one more request to Flisk Analytics, out of the 100,000 a day that all Flisk sites share ([ADR 0016](0016-fixed-files-do-not-run-the-worker.md)). With about 200 people a month that is nothing; it is checked again at 100 times that.
- With today's traffic no video reaches 5 people, so for a long time the site shows no numbers. That is the honest state.
- A robot that runs scripts and presses in players would be counted. Ten seconds of playing is a higher bar than a page view, not a proof.
- Anybody can make a number go up by pressing from five networks. Nothing is paid or ranked for money on it.
- `PRIVACY.md` names the new events and the public numbers when this is built.

## Alternatives

- **Count page views as views.** Robots and hovering would decide the order.
- **Show the source's view counts.** Different meanings, none from our visitors, and some sources have none.
- **A counter of our own (Durable Object).** One more store, one more request per view, and Analytics already leaves out scrapers and people who asked not to be counted.
- **Count every play, also below 5.** A number like "1" says what one person watched.

## Order of work

1. The `play` and `hover_open` events here (done with ADR 0023). 2. An ADR and the list in Analytics. 3. Numbers on the pages.
