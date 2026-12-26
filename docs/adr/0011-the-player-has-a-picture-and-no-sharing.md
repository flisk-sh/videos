# 0011. The player starts with a picture, and PeerTube viewers do not share the video

- Status: accepted, live since 2026-12-25
- Date: 2026-12-25
- Changed by: [ADR 0019](0019-a-calmer-home-page.md): the picture is dark and out of focus

## Context

The player is another site's page in a frame, and it needs a moment to load. Until then the visitor saw a black box. In Chrome on a fast connection, the players of two Vimeo films and two PeerTube videos needed 0.4 to 0.8 seconds. On a slow connection it takes longer.

PeerTube players then opened with the line "Watching this video may reveal your IP address to others". It is true: with PeerTube's default settings, viewers of a video send pieces of it to each other, which spares the server. Somebody who only wants to watch a film should not have to weigh that.

## Decision

- The picture of the video is behind the player, for our picks and the catalogue. It is the same picture as on the card, so the browser often has it already. The player covers it when it has loaded. No script and no timer.
- PeerTube players get `p2p=0`, a [documented setting](https://docs.joinpeertube.org/api/embed-player#p2p). The video then comes from its server only, and the warning goes away because it no longer applies. We do not use `warningTitle=0`, which would hide the warning and leave the sharing on.

## Consequences

- The IP address of a viewer goes to the video's server, as with every embedded player, and no longer to other viewers.
- The PeerTube servers send all of the video themselves. With our number of visitors that is little. If one of them asks us to, we turn sharing on again for its videos.
- A video that is not ours (`/search/<words>/open`) has no picture behind the player: we would have to allow one more host on that page.

## Alternatives

- **A loading sign, and a message when the player does not load.** The page cannot see into another site's frame, so it cannot tell a slow player from a broken one. "Open on ..." is right under the player.
- **A picture with a play button, and load the player on a click.** Faster pages, but a second click for most visitors, because browsers often do not let the player start by itself.
