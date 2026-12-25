# 0002. A film gets in by hand, and is checked first

- Status: accepted, live since 2026-12-25
- Date: 2026-12-25

## Context

Sorting by views or date is what made the home page poor. Vimeo's search and its Staff Picks feed need a key or are closed to robots, and we do not scrape.

## Decision

The hand-picked part of the catalogue is one static file, `src/picks.js`, in the repository. A person or an agent adds a film in a pull request. The site makes no request for it.

A film gets in when all of these are true:

1. It is a documentary, a short film or a music film ([ADR 0010](0010-short-films-and-music-by-hand-too.md)), complete, and longer than five minutes. No trailers.
2. Its maker or publisher uploaded it. No re-uploads.
3. Something vouches for it: an Oscar nomination, a "best of the year" list, a festival or short-film award, or an editor we trust (Op-Docs, The New Yorker, Field of Vision, Aeon).
4. It plays in our own player settings (sandboxed, no referrer), checked in a real browser and not in a US data centre.
5. We wrote its one-line description ourselves. A film with real violence says so.

How to add one:

1. Open `https://vimeo.com/api/oembed.json?url=https://vimeo.com/<id>&width=640` once, by hand. Take the title, channel, length, upload date and image name from it.
2. Open the film in an iframe with the attributes that `watchPage` uses, and press play. The oEmbed answer is not enough: "We Were the Scenery" has a perfect one, and its player says "This video has been removed in your country".
3. Add the entry to its row in `src/picks.js`. The "New documentaries" and "Short films" rows stay newest first. `bun test` checks the shape, the order and that nothing is listed twice. Then run `bun scripts/sitemap.js`, so that search engines hear of it ([ADR 0014](0014-who-may-read-a-film-page.md)).

Once a month, play every film on our site, one at a time and by hand, and add what came out since. Move films older than about a year to another row or drop them. When a film stops playing, delete its entry.

## Consequences

- Quality no longer depends on what was uploaded today, and a source that is down cannot empty the page.
- This list only gets fresher when somebody does the monthly round. What comes in every day by itself is in [ADR 0005](0005-the-catalogue-grows-by-itself.md). Nothing looks for films that are gone between two rounds ([ADR 0006](0006-only-good-videos-get-in-and-stay-in.md)).
