# 0020. Technology is a kind of its own, newest first or most popular first

- Status: accepted by the owner on 2026-12-26 (the plan)
- Date: 2026-12-26
- Changes: [ADR 0008](0008-each-kind-of-video-grows-on-its-own-schedule.md) (a sixth group), [ADR 0003](0003-the-home-page-leads-with-our-picks.md) and [ADR 0015](0015-a-search-that-forgives.md) (what the Technology chip opens)

## Context

The owner clicked "Technology" and saw nothing new or popular, and nothing about AI, MCP or RAG. On the catalogue of 2026-12-26 (75 picks and 180 collected videos) we found three reasons:

1. **The chip is a word search.** It opens `/search/technology`, which sorts by how well the word fits, not by date or views. The first result is an interview from 2021. It finds 81 videos, among them NASA films from the 1960s and 1970s, because their channel has the topic "technology".
2. **Hardly any channel is about technology today.** What comes in is Linux on the desktop (The Linux Experiment, Veronica Explains) and home-made displays (Ancient).
3. **The words find nothing.** "AI" finds 3 videos. "MCP", "RAG", "LLM" and "agents" find none.

New sources are in [ADR 0021](0021-tech-talks-from-the-conferences-that-record-them.md) and [ADR 0022](0022-ai-talks-from-ai-engineers-own-list.md). This one is about the page.

## Decision

1. **A sixth group, `technology`**, with its own `grow-technology.yml`, four runs a day. The Linux Experiment, Veronica Explains and the new sources belong to it, and those of our own picks that are about AI or the internet. NASA's films and Ancient stay where they are. To keep the 24 runs a day of ADR 0008, `science` goes from four runs to two: its channels publish a few times a month.
2. **The Technology chip opens `/latest/technology`**, newest first. A second chip, "AI", opens `/latest/technology/ai`.
3. **Four narrower pages**: AI, AI agents, MCP, and RAG and search. `src/subjects.js` gets these subjects, and a video is in one when its own title says so, or the topics that its organiser gave it. The organiser files generously: a talk under MCP may only touch on it. A page with fewer than four videos has no button, as in ADR 0006, and neither has an order.
4. **Two orders on the page, "Newest" and "Popular".** The order is in the path (`/latest/technology/popular`), so analytics can count it (ADR 0004).
5. **What "Popular" means.** Videos of the last 12 months, in the order of the site they come from:
   - media.ccc.de publishes a view count for each talk. We sort by it.
   - AI Engineer's list begins with about 30 of its most popular talks (see ADR 0022). Those keep that order, the rest is only under "Newest".
   - A PeerTube server can sort a channel by views, which the collector already asks for.
   - A source without an order (FOSDEM) is only under "Newest".

   So "Popular" for MCP or RAG alone has few talks at first, and gets its button when there are four.

   The sources take turns: the first of each, then the second of each. Their numbers do not compare, so we never put them on one scale. The catalogue has a place in the order, not a number. The views of media.ccc.de and PeerTube are in the collector's own file, `state.json`, to work that place out again.
6. **"Newest" takes turns too.** A conference puts a hundred talks online with one date. So no source has more than two in a row while another one still has something from the last year.
7. **The whole file stays at 2,000 videos**, the size that ADR 0005 found safe. The new group has the same 400 as the others. If all of them were full, the fullest would make room.

## Why not our own view counts

They are mostly robots: 44 of the first 50 views looked like it on 2026-12-25, and about 200 people a month would not settle an order either.

## Consequences

- "Popular" is popular where the video lives, not on our site. The page says so in one line.
- The home page changes little: "Latest" may show two videos of a channel at most (ADR 0006), and most talks are not for the home page at all.
- The first run of the group adds a shelf of up to 48, later ones ten at most.
- Old addresses keep working. `/search/technology` stays a search.

## Alternatives

- **Sort every search by date.** It would put a new video that only mentions a word before the one that is about it.
- **"Trending", by how fast views grow.** Needs numbers kept over time for every video. Worth another look when "Popular" is used.
- **One list by view count.** AI Engineer's list has no counts, and a talk on media.ccc.de with 500 views is a good one there and a weak one on YouTube.
