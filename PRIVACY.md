# Privacy

This page says what this site stores and who it talks to. It started as a page that GEL wrote from the code. It is now kept by hand, because GEL cannot tell what the stored list is for or which sites the videos come from.

## What is stored

We have no database. Your browser keeps two lists for this site, in `localStorage`. Both stay in your browser and are never sent to us or to Flisk Analytics.

- `videos:watched`: the last 50 videos you pressed play on, for 30 days, to suggest others like them on the home page. "Clear history" on the home page deletes it.
- `videos:saved`: the videos you saved for later, at most 500, with their address, title, channel, length and the address of their picture. A video stays in it until you press its button again, or clear this site's data in your browser.

Flisk Analytics keeps a random number in `sessionStorage` (`_fa`), to know that two page views belong to one visit. It is gone when you close the tab.

## Cookies

The code of this site sets none. The bar at the top, which all Flisk sites share, keeps small cookies for a year, readable by every flisk.si site, and only after you use it: the look you chose, whether you turned its map off, and the tools you pinned or opened last. The players of other sites, listed below, may set their own.

## Other services

The code calls or loads these hosts:

- analytics.flisk.si
- flisk.sh (a script: flisk.sh/a.js)
- flisk.si (a script: flisk.si/assets/bar.js, flisk.si/assets/footer.js)

The typeface, Flisk Sans, loads from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address.

The pictures and players of videos come from the sites that host them, and each of those sites receives your IP address when a page shows its picture or its player:

- Vimeo: pictures from i.vimeocdn.com, players from player.vimeo.com, with its "do not track" setting on.
- PeerTube servers: the server of the video that you open or whose card is on the page. Pictures in wider searches come through sepiasearch.org. Players run with peer-to-peer sharing off, so other viewers do not see your IP address.
- The Internet Archive (archive.org): pictures and players.
- ads.flisk.si: the picture of the partner's card on the home page. Our server asks it for the card with the subject of the film shown at the top of the home page (for example `watch:space-moon`). That is the same for everybody and says nothing about you; your IP address is not passed on.

What you search for is sent to SepiaSearch and the Internet Archive only when you choose "Everything", "PeerTube" or "Internet Archive", or press "More like this" under a video that is not ours. Our server asks them, so they do not see your IP address in that request. The words are also part of the page's address, which Flisk Analytics counts.

## Signing in

There are no accounts.

## What is public

Nothing about you. The videos and the search are public, also through `/api/search`.

## Contact

Questions or a request to remove your data: open an issue at https://github.com/flisk-sh/videos/issues.

Last changed: 2026-12-26
