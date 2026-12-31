# 0027. What is trending has its own row

Status: Accepted (2026-12-31)

## Context

The owner asked to see something new in Videos every day: Ranker scans for what is trending, and the finds show up here. Until now the home page held only our picks and the channels we follow ([ADR 0006](0006-only-good-videos-get-in-and-stay-in.md)).

## Decision

- A row **Trending today** on the home page, and all of it on `/trending`: videos voted up on Hacker News and new conference talks, from [`ranker.flisk.si/api/v1/videos`](https://ranker.flisk.si/api/v1/videos) (Ranker's ADR 0014).
- It is read like the catalogue: by our server, for all visitors together, kept 10 minutes. No video site is asked anything, and YouTube's API is not used.
- A card leads to the video's own site. It has no watch page, no preview and no saving here, so the rules of who plays here do not change.
- Only addresses of YouTube, Vimeo and media.ccc.de videos, with pictures from their own picture hosts. What `src/quality.js` takes off is left out.
- The videos never join the catalogue, the search or the recommendations. Robots may not read `/trending`.

## Considered options

- **Add them to the catalogue.** Rejected: nobody chose these channels, and a YouTube video from anyone would play in our page.
- **Link to Ranker.** Rejected: the owner wants them in Videos.

## Consequences

- Something here may not be to our taste. The page says it was not picked by us.
- Without an answer from Ranker the row is left out and the page is as before.

## Changed on 2026-12-31: they play here

The owner: a card only linked out, without the preview on hover and the rest. So a trending video is now an ordinary card: preview, save, and our own watch page, for as long as the scan lists it. This replaces what is above about a card leading to the video's own site. It is still in its own row, is never recommended beside another video, and its watch page is kept out of search.
