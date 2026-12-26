# 0009. A card says what the video is about

- Status: accepted, live since 2026-12-25
- Date: 2026-12-25
- Changed by: [ADR 0019](0019-a-calmer-home-page.md): the text is at most three lines

## Context

Somebody who comes for the first time knows none of our films. A card showed a picture, a title, a channel and a date. "Puffling", "Listen", "SLOMO" or "Unravel" does not say what there is to see, so the only way to find out was to open each page. We already had one written sentence for every hand-picked film, but only the film of the day showed it.

## Decision

- Every card of our own videos shows what the video is about, between the title and the channel: on the home page, in search, on `/latest` and under "Watch next".
- For a hand-picked film it is our own sentence from `src/picks.js`.
- For a video of the catalogue it is the start of the channel's description. Many channels open with a sponsor, a link or a plea for support, so `aboutOf()` in `src/quality.js` keeps only the sentences before the first one of that kind, and at most 120 characters.
- When nothing useful is left, the card has no such line. An advertisement is worse than nothing.

On the catalogue of 2026-12-25 this gives a line to 42 of 60 videos. The 18 without one are mostly from two channels that start with sponsors or links.

## Consequences

- Cards are up to four lines taller, so fewer fit on a screen.
- Nothing is fetched or stored that was not there already.
- The rule looks for English words. A plea in another language gets through until its words are added.
- Results of the open sources (`/search/<words>/open`) stay as they were: nobody checked their descriptions.

## Alternatives

- **Show the text only on hover.** A phone has no hover, and a visitor has to know it is there.
- **Let an AI model write a line for each video.** Better lines for the 18, but it needs a model and a key, and it would describe videos that it has not seen.
- **Reorder or add rows.** It moves the same titles around. The visitor still cannot tell what they are.
