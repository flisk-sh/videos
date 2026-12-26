# 0019. A calmer home page, and one picture in the player

- Status: accepted by the owner, live since 2026-12-26
- Date: 2026-12-26
- Changes: [ADR 0009](0009-a-card-says-what-the-video-is-about.md) and [ADR 0011](0011-the-player-has-a-picture-and-no-sharing.md)

## Context

The owner said that the site looks somehow off. On the live site, on 2026-12-26:

- On a computer (1440 pixels wide) the home page was 10,300 pixels long, more than eleven screens. A phone showed each row as one line that scrolls sideways, but a computer showed all of its films, up to 19, in up to four lines. Five of the eight rows ended in a line with gaps.
- A card had up to seven lines of text under the picture, and each part had its own line. Cards next to each other ended at different heights. The coloured "Vimeo" or "PeerTube · server" label was the brightest thing in the text and says nothing to somebody who chooses a film.
- The logo, a sentence in two lines, topics in two lines (three on a phone) and "Surprise me" on its own line pushed the first film half off the screen.
- Behind the player was the sharp picture of the film. ADR 0011 expected the player to cover it. The Vimeo player is see-through where the film does not fill the frame, so a film that is not 16:9 showed its picture twice, in two sizes.
- The documentary of the day was in one of the rows under it again.

## Decision

1. Every row is one line that scrolls sideways, on a computer too. Where the browser can draw them with CSS alone (`::scroll-button`), a mouse gets arrows. There is no script for it.
2. A card has the title, at most three lines on what the video is about, and one line with the channel and the date. Where it plays is on the film's page, and on the cards of search results and `/latest`.
3. An award is light text on dark, like the length, not a yellow block on the picture.
4. The top is smaller: one sentence, and the topics in one line with "Surprise me" at its end.
5. The picture behind the player is blurred and dark. It still fills the frame while the player loads, and around a film of another shape it is a quiet edge.
6. The documentary of the day is left out of the rows under it.

## Consequences

- Fewer films are on screen at once, and the later ones in a row take a click or a swipe.
- A browser without `::scroll-button` has no arrows. A trackpad, a touch screen, Shift with the wheel and the Tab key work, and the scrollbar is not hidden there.

## Alternatives

- **Two lines of films and "Show all".** Needs a script or a page for each row, and the page stays twice as long.
- **Remove the picture behind the player.** Brings back the black box while the player loads.
- **Remove it when the player has loaded.** Needs a script, and the load can be over before the script runs.
