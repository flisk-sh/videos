# 0023. Autoplay, a preview on hover, and the video opens after ten seconds

- Status: accepted by the owner on 2026-12-27, who asked for it for all five sources, against the first proposal to leave YouTube without previews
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

**Every source gets a preview, autoplay where it can, and opening after ten seconds. One script knows how each does it** (`public/play.js`).

| Source | Preview on a card | Starts on its page |
| --- | --- | --- |
| Vimeo | its player, `muted=1` | its player |
| PeerTube | its player, `muted=1`, `controls=0` | its player |
| YouTube | its player, `mute=1`, `controls=0` | its player |
| Internet Archive | the smallest MP4 of the item, in our own silent `<video>` | its player |
| media.ccc.de | the smallest MP4 of the talk, in our own silent `<video>` | our `<video>` with the talk's file, because its player cannot be told to start |

The two files come from the sources' public lists (`api.media.ccc.de`, `archive.org/metadata`), asked by the visitor's browser. When a list does not answer, the picture or the source's own player stays.

For YouTube, only one player ever plays at a time, it takes no clicks, and the length, award and save button are hidden while it plays, because [its rules](https://developers.google.com/youtube/terms/required-minimum-functionality) want nothing in front of a player. What stays open: the same rules say not to use the mouse resting on a player to start an action. Ours rests on our card, over a player that takes no input. If YouTube objects, its previews go.

### On the watch page

1. The page comes with a player that waits. The script adds `autoplay=1`, so nothing starts for somebody who turned it off.
2. **It starts with sound where the browser allows that, and silently where it does not** (changed on 2026-12-27, see below). A click on a card counts as a press, so the next page has sound. An address opened directly, from a link or in a new tab, has had no press. Under a silent player stands a button, "Turn the sound on".
3. When hovering opened the page, the player is silent too (`muted=1`, `mute=1` for YouTube), with the same button.
4. The Internet Archive has no address for a silent start. There the browser decides, and the player may wait for a press.

### On a card

1. **Only with a mouse or trackpad**: `(hover: hover) and (pointer: fine)`. A touch screen keeps the picture. Keyboard focus starts nothing.
2. **After 0.6 seconds** on the card, one player is put over the picture: silent, no controls where the source allows, `dnt=1` for Vimeo, `p2p=0` for PeerTube. It takes no clicks, so a click still opens the page.
3. **One at a time.** Leaving the card removes the frame. The picture stays under it until the player has drawn.
4. **A thin line** under the picture fills from left to right. It is full after ten seconds, and the page opens.
5. **Anything else stops it**: the pointer leaves, the page scrolls, Escape, a press anywhere, the tab or window loses focus. A card that scrolled under a still pointer does not start: the pointer must move on it first.
6. **The browser's Back button** returns to the same place, and the same card does not open again until the pointer has left it.

### It can be turned off

One switch on the home page, "Previews and autoplay", kept in `localStorage` (`videos:autoplay`), on by default. Without a choice, both are off when the browser asks to save data. When it asks for less motion (`prefers-reduced-motion`), only the previews are off: a video that somebody opened is what they came for.

## How it is built

- `public/preview.js`, a static file, so no Worker request ([ADR 0016](0016-fixed-files-do-not-run-the-worker.md)). It reads the card's link (`/watch/<source>/...`), which saved films and "Because you watched" have too, and builds the player's address from it. A test compares these addresses with `embedUrl()` in `src/watch.js`, so there is no second list to forget.
- **The page policy opens a little.** `frame-src` is `'none'` today on every page with cards. It gets the players of the cards on that page: Vimeo, YouTube and those PeerTube hosts, never `https:`. A page with a media.ccc.de card also gets `media-src https:`, because the Club sends a file from one of many mirrors. The frame keeps the same `sandbox`.
- `PRIVACY.md` changes with the code: resting the pointer on a card now tells Vimeo or that PeerTube server your IP address and starts their player.

## Tried on 2026-12-27, in Chrome

Previews of Vimeo, PeerTube, YouTube and media.ccc.de start silently on a card and the page opens after ten seconds. Not tried: Safari, Firefox, and whether Vimeo counts a silent preview as a view.

In a search of the open sources, a PeerTube video is previewed only when its server is one we follow: a resting pointer does not call a server nobody checked.

## Changed on 2026-12-27: videos did not start

The owner opened a video and it waited. There were two reasons:

1. **The computer was set to less motion**, and we read that as no autoplay at all. Nothing on the site said so. Now it turns off only the previews, and the switch says "Autoplay: on, previews: off".
2. **The page was opened from a link.** We asked for a start with sound, the browser refused, and the player waited. Now the page asks the browser first (`navigator.getAutoplayPolicy` in Firefox, the state of a new `AudioContext` elsewhere) and starts silently when the answer is not a clear yes.

The button sends Vimeo and YouTube a message. PeerTube has none for this, so its player loads again with sound at the same second. In Chrome, the real players of Vimeo, YouTube and PeerTube were seen to start silently; the messages turned the sound on, and PeerTube started again at the given second. The Archive's player only loaded, with and without autoplay, in the time we waited. Not tried: Safari and Firefox.

## Consequences

- Somebody who leaves the pointer on a card while reading is taken to another page. That is what was asked for; the line warns, the switch turns it off, and Back returns.
- Video sites are asked for players that nobody pressed. A visitor on a slow line downloads video they did not ask for.
- A speaker on YouTube gets no view from a preview or an autoplay: [YouTube counts neither](https://support.google.com/youtube/answer/171780).
- YouTube may set cookies once a preview or autoplay runs. The privacy page no longer says it waits for a press.
- Some Archive items have no public video file (its TV news), and some only one very large one. Their preview is the Archive's still frames, one after another.
- A source can change its player or its rules. A preview that does not load leaves the picture, so nothing breaks.
- How many previews open a page is counted: [ADR 0024](0024-counting-views-across-sources.md).

## Alternatives

- **No previews for YouTube, the Archive and media.ccc.de.** The first proposal. The owner wants all of them.
- **Our own `<video>` for every source.** It goes around the players the publishers chose, and Vimeo and YouTube give no files of other people's films.
- **A moving picture made by us** (a GIF or short clip). We would copy and host other people's films.
- **Vimeo's `background=1`.** The clean preview, only for films whose maker pays Vimeo. Two looks on one page.
- **Ask before opening after ten seconds.** A question over a moving picture is one more thing to close. The line and Back do the same.
