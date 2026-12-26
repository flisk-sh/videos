# 0018. Films saved for later stay in the visitor's browser

- Status: accepted by the owner on 2026-12-26
- Date: 2026-12-26
- Changes: [ADR 0007](0007-what-to-watch-next.md): the pages now have two scripts of our own

## Context

Somebody who sees a good film but has no time for it had to remember its name or keep the tab open. The plan of 2026-12-25 gave saving films a score of 180 (impact 5, confidence 6, ease 6) and left it for later.

The site has no accounts and no database, and all Flisk sites share 100,000 free Worker requests a day ([ADR 0016](0016-fixed-files-do-not-run-the-worker.md)).

## Decision

**A button saves a film, and the home page shows what is saved. The list is only in the browser.**

1. **The button** is on every card, next to "Watch" on the documentary of the day, and under the player. Pressing it again removes the film. With a mouse, the one on a card appears when the pointer is over the card; on a touch screen it is always there.
2. **The row "Saved for later"** is on the home page, under the documentary of the day, newest first. It starts with eight films and a button shows the rest. Removing a film there offers "Undo". Without saved films there is no row.
3. **The list is in `localStorage`**, under `videos:saved`: the address, title, channel, length and picture address of up to 500 films. A film stays until the visitor removes it. Past 500, the oldest goes.
4. **No request to our Worker.** Everything a card shows is in the list, so the row is drawn without asking for it. `public/saved.js` is a static file, which Cloudflare does not count.
5. **Nothing about it is counted.** Flisk Analytics notes the text and the link of what is clicked on. The script keeps every click on a save button and in the row from it.

## Consequences

- We cannot tell how many people use it. A number would need an event, and an event on a film's page says which film was saved. Opening a saved film is still an ordinary page view of that film.
- The list does not follow anybody to another browser or device. Clearing the browser's data deletes it, and so can the browser itself: [Safari deletes what a site's scripts stored](https://webkit.org/tracking-prevention/) after seven days of use without a tap or click on that site.
- Somebody who shares a browser shows others what they saved.
- The titles in the list are from the day of saving. A film that we took off or that its source deleted stays in the row, and its page says that it is not found.
- What is read from the list is not trusted: a link may only go to one of our watch pages, texts are put in as text, and a picture must be `https`. The page's policy still decides which hosts it loads from. The home page now always allows `sepiasearch.org` and `archive.org`, because a film from a wider search can be saved. A picture from another host that is not on the page that day is left out.
- The Content-Security-Policy allows `saved.js`, by its full address, on every page with cards.
- YouTube is on hold ([ADR 0010](0010-short-films-and-music-by-hand-too.md)). Before it is used, check its rules on how long a title from its API may be kept.

## Alternatives

- **Keep only the ids and choose the cards from `/cards`,** like "Because you watched". Less is stored, but it is a Worker request on each visit, and it does not have films from a wider search or the older ones of the catalogue.
- **A page of its own, `/saved`.** Another address to find, and a request each time it is opened. The row is on the page where somebody chooses what to watch. Worth it when lists get long.
- **A list on our server, with an account or a secret link.** It would work on several devices, but we would then store what people want to watch.
- **The browser's own bookmarks.** They work already, but not from a card, and they show no picture.
