# 0007. What to watch next comes from topics, not from popularity

- Status: accepted (steps 1 to 3 approved by the owner on 2026-12-25)
- Date: 2026-12-25
- Changed by: [ADR 0006](0006-only-good-videos-get-in-and-stay-in.md), decision 7: which videos "Recommended today" takes, and in what order. [ADR 0018](0018-saved-films-stay-in-the-browser.md): there is a second script of our own, on more pages

## Context

A visitor who finished a video had one way on: the button "More like this", which opens a search. The home page shows the newest videos of the catalogue and our own picks, so a video of the catalogue that is no longer new was found only by searching or paging through `/latest`.

We want recommendations to follow what people watch (ADR 0004). The site is still small. Its visits are spread over a hundred or so videos, with more every day, so a handful of clicks would decide the order.

## Decision

**Recommend by topic now, count the clicks, and let the numbers in when there are enough.**

1. **"Watch next" on every watch page.** Eight videos from our picks and the catalogue, chosen in `src/recommend.js`:
   - The more topics two videos share, and the rarer those topics are, the closer they are. The topics are the ones we wrote ourselves in `src/picks.js` and `src/feeds.js`.
   - At most two videos from one channel. Without that limit, a video from Blender recommended only videos from Blender.
   - Ties are broken by a shuffle that is fixed for each video. All videos of a channel have the same topics, so ties are common, and "newest first" would show the same few everywhere.
   - A video found by searching PeerTube or the Internet Archive has no topics. The words of its title are used instead.
   - When too few are related, a mix of other videos fills the row. It changes daily.
2. **"Recommended today" on the home page.** Up to twelve videos of the catalogue that are not in the "Latest" row, another mix each day (UTC), the same for everybody. Our picks are not in it, because the home page already shows all of them.
3. **Clicks are counted** as the events `watch_next`, `recommended` and `because_you_watched`, with the page they were made on.
4. **"Because you watched" on the home page**, from the visitor's own history, which stays in their browser:
   - `public/watched.js` remembers a video when somebody presses in the player. Opening the page is not enough. The player is another site's page, so we see that it got the focus, not that it plays. Somebody who only moves the keyboard focus into it counts too.
   - It keeps the source, id, title and topics of the last 50 videos in `localStorage`, for 30 days. Nothing in it is ever put in a request.
   - The server gives everybody the same cards at `/cards`: our picks and the 300 newest videos of the catalogue that are for the home page ([ADR 0006](0006-only-good-videos-get-in-and-stay-in.md), decision 7). The script chooses from those: up to eight videos, close by the same rule as "Watch next", at most two from one channel, none watched already.
   - The row is about the video watched last. When fewer than four are close to it, the one before it is tried. When none has four, there is no row, and nothing else fills it up. Somebody without history sees no row and their browser does not ask for the cards.
   - "Clear history" is in the row, and under "How it works" for when there is no row.

"More like this" stays: it lists everything we have on a topic, with a way on to the open sources.

Only our picks and the catalogue are recommended, never a live search result. So a video that the quality rules take out of the catalogue is no longer recommended either.

## How to read it in the cabinet

- `watch_next` on a page, divided by the views of that page: how well the row works there. The event is counted once per page view.
- `recommended`, divided by the views of `/`: whether the home row earns its place.
- Which card was clicked is not in the event. The next page view, `/watch/...`, says which video was opened.

## Consequences

- No extra request to a video source, and nothing personal is stored or received by us. A watch page also reads the catalogue file, which is kept for ten minutes.
- With 2,000 videos in the catalogue, choosing takes about 1.5 ms, measured on a development machine. The free plan gives a request ten milliseconds of processor time.
- Recommendations are as good as the topics. A channel has one list of topics for all its videos, so a channel about many subjects is described badly.
- Watch pages now link to each other. That is a closed set (picks and catalogue), not the endless walk of searches that made us use buttons there, and robots.txt closes `/watch`.
- The thumbnail hosts of the eight cards are in the `img-src` of the watch page. The home page allows those of every video that "Because you watched" can show.
- The Content-Security-Policy allows one script of our own, by its full address, on the home page and the watch pages only.
- What can still be noticed: a request for `/cards` says that this browser has some history, not what is in it. Opening a video from the row is counted like any other click and page view. The title in the heading is drawn by the style sheet, because Flisk Analytics notes the text that somebody clicks on, and a click in the row that opens nothing is kept from it.
- Somebody who shares a browser with others shows them the title of the last video. That is why the button to clear it is in the row.

## Next

- **Rank by what people watch.** Worth it when the usual video has about 100 views a month. It needs an analytics key in the repository secrets, and Flisk Analytics has to give out more than the ten most viewed pages. This repository is public, so view numbers must not be written to the `catalogue` branch. Check YouTube's API policies on derived metrics first.

## Alternatives

- **Rank by views or likes from the sources.** It favours what is already famous, and the numbers of different sources do not compare.
- **Text embeddings from an AI model.** Better matches for channels about many subjects, but it needs a model, a key and storage for a catalogue of this size that topics already serve.
- **YouTube's own related videos.** Its API no longer offers them, and they would lead away from the channels we chose.
- **Ask the server for videos like the ones watched.** Smaller than sending all the cards, but the request would tell us the history.
