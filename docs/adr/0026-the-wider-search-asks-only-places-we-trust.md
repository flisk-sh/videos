# 0026. The wider search asks only places we trust

- Status: proposed, waits for the owner's merge
- Date: 2026-12-27
- Changed: 2026-12-28, by the ethics gate ([ADR 0174](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0174-an-ethics-gate-for-everything-that-comes-in.md) in flisk-sh/connectors, accepted by the owner): point 1
- Changes: decision 2 of [ADR 0006](0006-only-good-videos-get-in-and-stay-in.md) (what "Everything" and the API ask), and what the watch page plays

## Context

A plain search shows only our own videos. "Everything", "PeerTube", "Internet Archive" and `/api/search` passed on what anybody uploads anywhere in the PeerTube network or the Archive. Nobody checks that, and what an uploader says about a video is often missing or wrong. The watch page played any video of any PeerTube server and any item of the Archive.

This site is for everybody, and other Flisk sites show results of our API. So what the wider search can find has to be chosen by us, as the channels are.

## Decision

1. **A list of places.** Which places are trusted is `ethics/rules.json` in flisk-sh/connectors, one list for all of Flisk. `src/trusted.js` reads it at most every five minutes, and uses a copy when it cannot. For PeerTube, a server also has to be one of the channels we follow (`src/feeds.js`). For the Internet Archive, five collections: `prelinger`, `nasa`, `academic_films`, `us_government_films` and `avgeeks`. On 2026-12-27 these servers had sign-up closed or by approval, and the collections had about 27,000 films together.
2. **The wider search and the API ask only these.** Each PeerTube server is asked itself, for its own videos. The Archive's query names the collections.
3. **The watch page plays only these**, besides our picks and the catalogue. Another address says that the video is not from a place we show, with a search box, and asks nobody.
4. **What a source says about a video counts.** One that its server marks as not for everybody, or only knows from another server, is not listed and does not play. When the source does not answer, a video that is not one of ours has no player until it does.
5. **A search that finds nothing** shows videos of ours and the topics.
6. **One line under a player** says what belongs here and links to a report: a new issue on GitHub with the address of the page. A video that has to go gets a line in `BLOCKED` (ADR 0006).
7. **The browser keeps a page of results for five minutes**, so that Back asks nobody again.

## Consequences

- The wider search finds much less. That is the price of the decision.
- Links to videos of other places, also saved ones, stop playing here. They still play at their source.
- A page of PeerTube results is up to eight requests, one for each server, in place of one to SepiaSearch, which can be limited to one server only and does not know all of ours. Each server is asked for 20 videos, and all pages of one search come from that one answer, kept for ten minutes (one minute when a server did not answer). Once half of the servers gave videos, the others get 0.4 seconds more, and nobody waits for more than two. What comes later is kept for the next one who asks, after what was shown already.
- Pictures of PeerTube results come from those servers, not through SepiaSearch's proxy, so these servers see the visitor's IP address (`PRIVACY.md`).
- To follow a channel on a new PeerTube server is also to trust that server's search, so it needs a line on the list too, which the owner approves. Look at what the server publishes and who may sign up before you add it.
- It is not a guarantee: a trusted place can publish something that does not belong here. The report link and `BLOCKED` are for that.

## Alternatives

- **A list of words** to leave out. It misses other languages and new words, and hides good documentaries.
- **Only what the uploader says** (decision 4 alone). It costs nothing, but it misses every video without a mark.
- **No wider search at all.** The safest, but the servers and collections above have many good films.
