# 0001. Documentaries come from their publishers, on Vimeo

- Status: accepted, live since 2026-12-25
- Date: 2026-12-25

## Context

The site only had live results from PeerTube and the Internet Archive, and neither is a good place to find a great recent documentary. On 25 December 2026 the "popular this month" row held videos with 1 to 45 views, one film five times over, and re-uploads of other people's broadcasts. The "classics" row led with 1930s to 1950s classroom films. An Archive search for documentaries under a Creative Commons licence returned, among its 50 most downloaded, Holocaust denial and Nazi propaganda, adult films, and commercial films uploaded with a false public-domain mark.

We need films that are excellent, recent, free to watch in full, put online by the people who own them, and allowed to be embedded. The house rule stays: no YouTube, no scraping, no keys.

## Options

| Source | Quality and freshness | May we embed it | Verdict |
| --- | --- | --- | --- |
| Vimeo, publishers' own channels (NYT Op-Docs, The New Yorker, Field of Vision, Aeon, Breakwater) | Oscar winners and nominees, new films every month | Yes: the owner decides per video, the player and oEmbed are public and need no key | **Chosen** |
| National Film Board of Canada | Superb features, new ones monthly | The terms allow embedding, but only for personal, non-commercial use | Rejected: "7 Beats Per Minute" (2026) answered "not available for free viewing in your location" when we tested it |
| Internet Archive | One or two real gems, a lot of mislabelled uploads | Yes | Only single films whose licence comes from the maker |
| PeerTube | Mostly re-uploads, few views | Yes | Stays as a live row and in search, not a source of picks |
| NASA | Excellent, for example "Cosmic Dawn" (2025) | Not checked | Left for later: NASA's science page offered only the trailer as a file, and we have no player of our own |
| ARTE | Excellent | Not confirmed | Left for later: we found no clear embedding terms |
| YouTube (DW Documentary, FRONTLINE, ARTE and others) | The largest supply of full-length films | Yes, with its player | Rejected here by the house rule. The owner changed that rule: see [ADR 0005](0005-the-catalogue-grows-by-itself.md) |

## Decision

Our picks are films that their maker or publisher put on Vimeo, played in Vimeo's own player. The one exception today is "The Internet's Own Boy", on the Internet Archive, which its director released under a Creative Commons licence.

- The player is `player.vimeo.com` with `dnt=1`, which asks Vimeo not to track the viewer, in the same sandboxed iframe as every other source.
- Only the films in `src/picks.js` can be played. `/watch` answers 404 for any other Vimeo id, so nobody can use the site to show an arbitrary Vimeo video under our name.
- The Content-Security-Policy adds `https://player.vimeo.com` on the watch page of such a film and `https://i.vimeocdn.com` for the images, and nothing wider.

## Consequences

- Visitors' browsers now load images from Vimeo on the home page, and its player on a watch page.
- Most films run 10 to 40 minutes. Full-length recent features are rare in sources that allow this. YouTube is where most of them are.
- An owner can remove a film or block a country at any time. ADR 0002 says how we deal with that.
