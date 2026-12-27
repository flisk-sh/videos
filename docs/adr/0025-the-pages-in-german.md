# 0025. The pages in German, under /de/

- Status: proposed, waits for the owner's merge
- Date: 2026-12-27

## Context

The owner asked for German on this site, under `/de/`, with `hreflang` links and English as the default. Flisk Analytics (Visitor languages) shows four visitors in the last 30 days whose browser is in German.

[ADR-0016 of flisk-sh/.github](https://github.com/flisk-sh/.github/blob/main/docs/adr/0016-the-browser-picks-the-language-the-country-picks-the-cities.md) says that the first address follows the browser's language. The home page and `/latest` here are kept for five minutes by caches (`public, max-age=300`), and a page that follows the browser has to be `private`, so more visits would run the Worker ([ADR 0016](0016-fixed-files-do-not-run-the-worker.md)).

## Decision

1. **The address decides the language, and nothing else.** `/` and every address without a prefix is English. `/de/` and `/de/...` is the same page in German. No guess from the browser, no redirect, no cookie. For this site the owner's request goes before point 1 of ADR-0016.
2. **Pages that search engines may keep** (home, `/latest`, our own films) name themselves as `canonical` and carry `hreflang` for `en`, `de` and `x-default`, which is English. They are in `sitemap.xml` in both languages, and `robots.txt` has the same rules under `/de/`.
3. **A link "Deutsch" or "English" at the top** opens the same page in the other language. On a search and on a video that is not ours it is a button, so that no link starts the endless walk of [ADR 0014](0014-who-may-read-a-film-page.md).
4. **What we wrote is translated:** the texts of the pages, and the descriptions, row names and prizes of our 75 films. Titles, and what channels wrote about their videos, stay as they are.
5. **A German topic is looked up in English.** Our topics are English words, so `/de/search/natur` searches our own videos for "natur" and for "nature". PeerTube and the Internet Archive get the words as they were typed.
6. **Saved and watched videos are one list for both languages.** The list keeps the address without its language.

## Consequences

- A new film needs a German line in `src/picks.de.js`, and a new text needs both languages in `src/words.js`. Tests fail without them.
- Robots may read twice as many pages: about 160 in place of 80.
- Flisk Analytics counts `/de/...` as pages of their own. The views of a film are the sum of two rows. "12 people this week" on a card ([ADR 0024](0024-counting-views-across-sources.md)) counts only plays on English pages, until flisk-sh/analytics also reads `/de/watch/...` (`src/trends.js` there). How many people use German can be read from the paths that start with `/de/`.
- A visitor with a German browser sees English first, and has to press "Deutsch".
- Only words on our list are looked up in English. Another German word finds a video only when it is in a title or an English description.
- The shared bar and footer show some of their own texts in English.
- German pages do not advertise `opensearch.xml`, because it leads to the English search. "So funktioniert es" on the home page has the German address.
- Undo: take `de` out of `LANGS` in `src/paths.js`, run `bun scripts/sitemap.js`, and take the `/de/` lines out of `robots.txt` and `docs/gel.json`.

## Alternatives

- **Follow the browser's language at `/`** (ADR-0016 of flisk-sh/.github). It reaches German visitors without a click, but the pages could no longer be kept by shared caches, and the owner asked for English as the default. It can be added later: the German pages stay as they are.
- **Translate the descriptions of the channels by machine.** They change through the day, and nobody would check the result.
