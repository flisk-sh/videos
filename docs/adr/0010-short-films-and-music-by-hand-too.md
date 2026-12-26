# 0010. Short films and music are picked by hand too, and YouTube is on hold

- Status: accepted, live since 2026-12-25 (YouTube on hold: decided by the owner on 2026-12-25)
- Date: 2026-12-25
- Changed by: [ADR 0012](0012-seven-more-channels.md): music has two channels, and public domain films may come from a collection
- Changed by: [ADR 0022](0022-ai-talks-from-ai-engineers-own-list.md): talks of AI Engineer play in YouTube's player, still without a key
- Changes: ADR 0001 and 0002 (picks were documentaries only), ADR 0005 and 0008 (YouTube channels)

## Context

32 of the 38 channels in `src/feeds.js` are on YouTube and need a key. The owner decided to go on without one, and still wants very good films. Without YouTube, music had no channel at all, so `/latest/music` was empty, and the other pages promised YouTube videos that were not there.

On 25 December 2026 we read what the six working channels bring, and once the public lists of PeerTube:

| Channel | Videos | Last month | Last 12 months | Pass our rules |
| --- | --- | --- | --- | --- |
| The Linux Experiment | 494 | 7 | 86 | 288 |
| Blender Studio | 157 | 3 | 17 | 83 |
| Mind of the Universe | 82 | 0 | 0 | 76 |
| Veronica Explains, old address | 33 | 0 | 0 | 28 |
| Blender Open Movies | 23 | 0 | 7 | 12 |
| VPRO Documentary | 4 | 0 | 0 | 4 |

What the rules skip is mostly weekly news, production logs and clips under five minutes, as they should.

## Decision

**Films.** Our picks now include short films, animation and music films, under the same rules as before (ADR 0002): complete, uploaded by the maker or publisher, vouched for, and played in a real browser. Two new rows, "Short films" and "Music". The first round adds 22 films. Most are Vimeo Staff Picks or on Vimeo's best of the year lists; the others come from The New Yorker, Sundance, the Student Academy Awards and a maker on Vimeo's 2025 list of breakout creators.

**Every kind has something to show.** `/latest` and `/latest/<group>` show our picks together with the catalogue, newest first. A film can be in more than one kind: its topics `science`, `music` and `craft` decide. "Live music" is now called "Music", because we have no concerts.

**PeerTube.** Of 926 channels with English videos in our scan we read the lists of the 180 with the most likes and views, and chose three that make their own videos and that we would recommend whole:

- Veronica Explains at makertube.net. She moved there; we were following the address she left. A video that both addresses have is shown once, from the new one.
- Oh The Urbanity!, about cities, 24 of its newest 25 videos from the last 12 months.
- Ancient, who builds displays and optical machines, 10 videos.

**YouTube is on hold.** The collector keeps the code and the channel list, and leaves them out. The pages name YouTube, its filter and its terms only when a YouTube video is there to be shown.

## Why no automatic feed from Vimeo

Vimeo's Staff Picks channel has an RSS feed, and it would be the best source we know. But Vimeo's `robots.txt` says that automated access without its written permission is strictly prohibited, and it closes addresses with `/videos/`, where that feed is. So films from Vimeo come in by hand. Permission from Vimeo, or its official API with a token, would change this.

## Left out

- Music channels on PeerTube with many views: re-uploads of official music videos.
- Film and documentary collections on PeerTube: other people's films.
- Good channels for a narrower audience, such as programming lectures and repairs of old computers.
- Films with strong sexual content, and films we could not describe from what the maker wrote.

## Consequences

- The best part of the site grows when somebody does a round, about once a month. The channels add a few videos a day between rounds.
- Some picks are now fiction. They have the topic `fiction`, and a search for "documentary" leaves them out.

## Rounds since then

**26 December 2026.** 17 films added, all played in a real browser with the settings of our player. They come from the makers on Vimeo's 2026 list of breakout creators, from Aeon and from the 2026 awards of Short of the Week. The 58 films that were already here still play. "Sandcastles" is over a year old and moved from "New documentaries" to "Nature and science". Looked at and left out: "Medusa" (Vimeo shows it only to members who sign in), "The Veiled City" (its owner does not let other sites see it), "Psycho Killer" (shorter than five minutes), and "Without Kelly" and "A Kind of Testament" (we could not tell from what the makers wrote whether they suit everybody).

A made-up story is now left out of a search for "documentary" in the music row too: until this round, that row had no made-up story.
