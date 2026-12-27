# 0023. Autoplay, a preview on hover, and the video opens after ten seconds

- Status: proposed (the owner asked for this ADR on 2026-12-27; nothing is built)
- Date: 2026-12-27
- Changes, when built: [ADR 0011](0011-the-player-has-a-picture-and-no-sharing.md) (the player may start by itself), [ADR 0018](0018-saved-films-stay-in-the-browser.md) (a third script of our own), [ADR 0007](0007-what-to-watch-next.md) (what "watched" means, see [ADR 0024](0024-counting-views-across-sources.md))

## Context

The owner wants three things: a video starts by itself on its page, a video plays when the pointer rests on its card, and a video opens when the pointer has stayed for more than ten seconds.

We do not have one player. We have five sources, each with another site's player in a frame, and each with its own rules. Read on 2026-12-27:

| Source | Starts by itself | Without sound | What stands in the way |
| --- | --- | --- | --- |
| Vimeo (our picks) | `autoplay=1` | `muted=1` | Hiding the controls (`controls=0`, `background=1`) [needs the film's owner to have a paid plan](https://help.vimeo.com/hc/en-us/articles/12426260232977-About-Player-Parameters). The films are not ours |
| PeerTube | [`autoplay=1`](https://docs.joinpeertube.org/support/doc/api/embeds) | `muted=1`, `controls=0` | The server learns of every preview |
| YouTube (AI Engineer) | `autoplay=1` | no documented address parameter | See below |
| Internet Archive | [`autoplay=1`](https://archive.org/help/video.php) | none documented | A preview with sound |
| media.ccc.de | none found | none found | Cannot be started |

[YouTube's rules](https://developers.google.com/youtube/terms/required-minimum-functionality) allow one autoplaying player on a page, more than half of it visible, with nothing in front of it, and say "You must not use mouseovers or touch events on a YouTube player to initiate any action". [Autoplayed embeds do not count as views](https://support.google.com/youtube/answer/171780), so the speaker gets nothing. And [our privacy page](../../PRIVACY.md) says that the player sets no cookies before somebody presses play.

Browsers [always allow a start without sound](https://developer.chrome.com/blog/autoplay). With sound they want a click first, and [hovering is not a click](https://developer.mozilla.org/en-US/docs/Web/Security/User_activation). So a preview is silent, and a page that hovering opened may not be able to play with sound.

## Decision

**One script, one table of what each source can do. A source that cannot do a thing keeps today's behaviour: the picture stays, and the player waits for a press.**

| Source | Preview on a card | Starts on its page | Opens after 10 s |
| --- | --- | --- | --- |
| Vimeo | yes | yes | yes |
| PeerTube | yes | yes | yes |
| YouTube | no, the picture stays | no | yes |
| Internet Archive | no, the picture stays | yes | yes |
| media.ccc.de | no, the picture stays | no | yes |

### On the watch page

1. The player gets `autoplay=1` and `allow="autoplay; fullscreen"`, where the table says yes. The browser decides about sound. When it refuses, the player shows its play button.
2. When hovering opened the page, the player also gets `muted=1` (Vimeo, PeerTube), so it moves at once.

### On a card

1. **Only with a mouse or trackpad**: `(hover: hover) and (pointer: fine)`. A touch screen keeps the picture. Keyboard focus starts nothing.
2. **After 0.6 seconds** on the card, one player is put over the picture: silent, no controls where the source allows, `dnt=1` for Vimeo, `p2p=0` for PeerTube. It takes no clicks, so a click still opens the page.
3. **One at a time.** Leaving the card removes the frame. The picture stays under it until the player has drawn.
4. **A thin line** under the picture fills from left to right. It is full after ten seconds, and the page opens.
5. **Anything else stops it**: the pointer leaves, the page scrolls, Escape, a press anywhere, the tab or window loses focus. A card that scrolled under a still pointer does not start: the pointer must move on it first.
6. **The browser's Back button** returns to the same place, and the same card does not open again until the pointer has left it.

### It can be turned off

One switch on the home page, "Previews and autoplay", kept in `localStorage` (`videos:autoplay`), on by default. It is off without a choice when the browser asks for less motion (`prefers-reduced-motion`) or to save data.

## How it is built

- `public/preview.js`, a static file, so no Worker request ([ADR 0016](0016-fixed-files-do-not-run-the-worker.md)). It reads the card's link (`/watch/<source>/...`), which saved films and "Because you watched" have too, and builds the player's address from it. A test compares these addresses with `embedUrl()` in `src/watch.js`, so there is no second list to forget.
- **The page policy opens a little.** `frame-src` is `'none'` today on every page with cards. It gets `https://player.vimeo.com` and the PeerTube hosts of the cards on that page, never `https:`. The frame keeps the same `sandbox`.
- A Vimeo film of the list in `src/picks.js` only, as today: a link to any other id gets no preview.
- `PRIVACY.md` changes with the code: resting the pointer on a card now tells Vimeo or that PeerTube server your IP address and starts their player.

## Before it is built

Try by hand in Chrome, Safari and Firefox, and write the result here:

1. How a Vimeo preview looks with its controls and title, since we cannot hide them. If it looks broken, Vimeo gets no preview.
2. Whether Vimeo and PeerTube start by themselves in Safari.
3. Whether Vimeo counts a silent preview as a view for the film's maker.

## Consequences

- Somebody who leaves the pointer on a card while reading is taken to another page. That is what was asked for; the line warns, the switch turns it off, and Back returns.
- Video sites are asked for players that nobody pressed. A visitor on a slow line downloads video they did not ask for.
- The AI talks, the newest thing on the site, get no preview and no autoplay.
- A source can change its player or its rules. A preview that does not load leaves the picture, so nothing breaks.
- How many previews open a page is counted: [ADR 0024](0024-counting-views-across-sources.md).

## Alternatives

- **Preview every source.** YouTube: its rules, its cookies and our promise. Internet Archive: it would start with sound. media.ccc.de: nothing to start it with.
- **Our own `<video>` with the source's files.** One player and full control, but it goes around the players the publishers chose, and Vimeo gives no files of other people's films.
- **A moving picture made by us** (a GIF or short clip). We would copy and host other people's films.
- **Vimeo's `background=1`.** The clean preview, only for films whose maker pays Vimeo. Two looks on one page.
- **Ask before opening after ten seconds.** A question over a moving picture is one more thing to close. The line and Back do the same.
