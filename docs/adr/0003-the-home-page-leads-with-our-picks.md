# 0003. The home page and search lead with our picks

- Status: accepted, live since 2026-12-25; the two live rows and the live search results were taken out by [ADR 0006](0006-only-good-videos-get-in-and-stay-in.md)
- Date: 2026-12-25
- Changed by: [ADR 0020](0020-technology-is-a-kind-of-its-own.md): the chips Technology and AI open a page of their own

## Context

The first thing a visitor saw was the weakest content on the site (ADR 0001). The live rows are still useful for exploring, and the home page may make at most two upstream requests.

## Decision

- The home page opens with one large "Documentary of the day", then four rows of our picks: new documentaries, award winners, nature and science, people and stories. The film of the day comes from the "new" and "nature" rows and changes at midnight UTC, the same for everybody.
- The two live rows stay below. The PeerTube row shows a long film once even when several servers have it: two videos over ten minutes with exactly the same length count as the same film.
- A search over all sources starts its first page with up to 8 matching picks. The source filter "Our picks" (`src=vimeo`) searches only them.

## Consequences

- The number of requests does not change: two for the home page, one per live source for a search.
- When both live sources are down, the home page is still full.
- Two different films with the same length to the second would hide one another in the PeerTube row. That is rare and costs one card.
