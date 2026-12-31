# Privacy

This page says what this site stores and who it talks to. It started as a page that GEL wrote from the code. It is now kept by hand, because GEL cannot tell what the stored list is for or which sites the videos come from.

## What is stored

We have no database. Your browser keeps two lists and one choice for this site, in `localStorage`. Both stay in your browser and are never sent to us or to Flisk Analytics.

- `videos:watched`: the last 50 videos you pressed play on, for 30 days, to suggest others like them on the home page. "Clear history" on the home page deletes it.
- `videos:saved`: the videos you saved for later, at most 500, with their address, title, channel, length and the address of their picture. A video stays in it until you press its button again, or clear this site's data in your browser.

- `videos:autoplay`: whether you turned previews and autoplay on or off.

Flisk Analytics is told the address of each page, when you played a video for ten seconds (`play`) and when a page opened because your pointer rested on its card (`hover_open`).

"Report this video" under a player opens a new issue on GitHub with the address of that page filled in. Nothing is sent before you press it there, and an issue is public.

A card says how many people watched a video this week once 5 different people did. Our server reads that number from Flisk Analytics; nothing about you goes with the request.

Flisk Analytics keeps a random number in `sessionStorage` (`_fa`), to know that two page views belong to one visit. It is gone when you close the tab.

## The microphone

Press the microphone and talk, and your words are typed into the box. Nothing is sent by itself. A small frame of inference.flisk.si listens, only after you press it. It writes the words in your browser where it can, and then your voice stays on your device; the mic says so. Where it cannot, or while the model still loads, the sound goes to Flisk, which writes it down and does not keep it. Videos never gets the sound.

## Cookies

The code of this site sets none. The bar at the top, which all Flisk sites share, keeps small cookies for a year, readable by every flisk.si site, and only after you use it: the look you chose, whether you turned its map off, and the tools you pinned or opened last. The players of other sites, listed below, may set their own.

## Other services

The code calls or loads these hosts:

- analytics.flisk.si
- flisk.sh (a script: flisk.sh/a.js)
- flisk.si (a script: flisk.si/assets/bar.js, flisk.si/assets/footer.js)

The typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.

The pictures and players of videos come from the sites that host them, and each of those sites receives your IP address when a page shows its picture or its player. With a mouse, resting on a card for a moment starts a silent preview from that site, and on a video's page the player starts by itself. "Previews and autoplay" at the bottom of the home page turns both off.

- Vimeo: pictures from i.vimeocdn.com, players from player.vimeo.com, with its "do not track" setting on.
- ranker.flisk.si: our server asks it for the list of what is trending, for all visitors together. The row "Trending today" loads pictures from i.ytimg.com (YouTube), i.vimeocdn.com (Vimeo) and static.media.ccc.de, so they receive your IP address, and its cards open on those sites.
- PeerTube servers: only the servers whose channels we follow: the server of the video that you open or whose card is on the page, also in wider searches. Players run with peer-to-peer sharing off, so other viewers do not see your IP address.
- The Internet Archive (archive.org): pictures, players, and for a preview the item's file list and video file.
- media.ccc.de, the video site of the Chaos Computer Club: pictures from static.media.ccc.de, players from media.ccc.de. Its player, or a preview, loads the film from one of several mirrors, for example at a university, and that one receives your IP address too. For that file your browser asks api.media.ccc.de.
- YouTube (Google): pictures from i.ytimg.com, players from youtube-nocookie.com, YouTube's player for embedding. A preview or an autoplay starts it without a press, and YouTube may then set cookies. Only for talks of AI Engineer, on the pages of Technology, in searches, under other videos in "Watch next", and among what you saved.
- ads.flisk.si: the picture of the partner's card on the home page.

What you search for is sent to the PeerTube servers whose channels we follow and to the Internet Archive only when you choose "Everything", "PeerTube" or "Internet Archive", or press "More like this" under a video that is not ours. Our server asks them, so they do not see your IP address in that request. The words are also part of the page's address, which Flisk Analytics counts.

## Signing in

There are no accounts.

## What is public

Nothing about you. The videos and the search are public, also through `/api/search`.

## Contact

Questions or a request to remove your data: open an issue at https://github.com/flisk-sh/videos/issues.

Last changed: 2026-12-27
