# 0006. Only good videos get in, and bad ones leave

- Status: accepted by the owner on 2026-12-25
- Date: 2026-12-25
- Changed by: [ADR 0008](0008-each-kind-of-video-grows-on-its-own-schedule.md): one run a group in place of one an hour, 66 searches a day in place of 72
- Changed on 2026-12-25: decision 6. The collector no longer asks Vimeo about our picks
- Changed on 2026-12-25: decision 7 added, what is good enough for the home page
- Changed by: [ADR 0026](0026-the-wider-search-asks-only-places-we-trust.md): the wider search of decision 2, and the API, ask only places we trust
- Changes: the live rows and live search results of ADR 0003, and which older videos ADR 0005 takes

## Context

The site should show only high-quality videos. On 2026-12-25 it did not:

- "Popular on PeerTube" on the home page was led by a video with 45 views. One film was there five times, from five uploaders.
- A search for "space" gave ten Internet Archive results, and all ten were recordings of video game streams.
- Of the first 64 videos the collector brought in, 19 were weak: 12 production diaries, 6 weekly news shows and a channel update.

So most of the bad videos came from places where anybody can upload anything. The rest were weak series on good channels.

## Decision

1. **The home page shows only our own videos**: the picks and the channels we follow. The "Popular on PeerTube" and "Classic films" rows are gone.
2. **So does a search.** A button and the "Everything" filter (`/search/<words>/open`) also ask PeerTube and the Internet Archive, and say that nobody checked those. The public API keeps its old meaning of `all`, so nothing that uses it breaks.
3. **Weak titles are skipped**: trailers, Q&As, live streams, channel updates, for every channel, in `src/quality.js`. A weak series of one channel is a `skip` in `src/feeds.js`. The rules are asked again on every run, so a new rule also removes what is already in.
4. **A block list** (`BLOCKED` in `src/quality.js`) takes one video off for good: one line with a reason. It works everywhere from the moment it is deployed, the watch page included.
5. **Older videos come most watched first**, not newest first, and only the first 100 of a channel. A channel that we start to follow begins with its three newest.
6. **Our own picks are checked by hand**, in the monthly round of [ADR 0002](0002-a-film-gets-in-by-hand.md): open each film's page on our site, one at a time, and press play. Until 2026-12-25 the collector asked Vimeo's oEmbed about one film a run. [Vimeo's robots.txt](https://vimeo.com/robots.txt) forbids automated access without written permission, so that check is gone.
7. **The home page asks for more than the site.** A video can be good and still be of no use to somebody who comes for the first time. So on the home page:
   - Videos for people who already use a program, and films about the making of a film, stay off: `offHome` in `src/feeds.js`, for a whole channel or by title. They stay in `/latest`, in search and under "Watch next". A second version of a film that we already have stays off too.
   - "Latest" has nothing older than a year.
   - "Recommended today" shows one video of every channel before a second of any, and first the ones whose card says what they are about ([ADR 0009](0009-a-card-says-what-the-video-is-about.md)).
   - Two videos of a channel is the most a row shows, also when that leaves the row short. A channel at two addresses counts as one.

   `homeRows()` in `src/recommend.js` does this. It uses no views and no likes, asks nobody anything, and removes nothing from the catalogue.

Decisions 3 and 5 run in the hourly run of ADR 0005. There is no new schedule.

### Decision 7 on the catalogue of 2026-12-25

75 videos, of which 28 stay off the home page: all 11 of The Linux Experiment (software releases and opinions, and none says what it is about), all 4 of Blender Studio (add-ons and features of Blender), 9 of 19 of Veronica Explains (Linux commands and distributions) and 4 of 12 Blender Open Movies (three making-ofs and a second Big Buck Bunny).

| The two rows | Before | After |
| --- | --- | --- |
| Cards | 24 | 19 |
| Cards for people who already use a program, or about a making-of | 11 | 0 |
| Cards that say what the video is about | 14 | 16 |
| Oldest video in "Latest" | December 2024 | May 2026 |

### YouTube

- We compute no quality score from views or likes. [YouTube's rules](https://developers.google.com/youtube/terms/developer-policies) forbid new metrics made from its data (III.E.4.h). The "most watched" order is YouTube's own (`order=viewCount`), and we store no view counts.
- That call has [its own limit](https://developers.google.com/youtube/data/determine_quota_cost) of 100 a day. So 3 YouTube channels are asked per run, 72 calls a day, with up to 3 older videos from each.
- `length` in `src/feeds.js` says whether to look for videos over 20 minutes or for 4 to 20 minutes. Without it a channel's shorts would fill the answer.

## Considered and not done

Scored by impact, confidence and ease, 1 to 10 each, and multiplied. The six decisions scored 120 to 800.

| Idea | Score | Why not now |
| --- | --- | --- |
| An AI model judges each video | 72 | It would see a title and a description, not the video. It costs money and can be wrong in ways that are hard to see |
| Remove what few visitors watch | 63 | About 200 visitors are too few to tell a bad video from an unseen one |

| Leave a video off the home page when its card cannot say what it is about | 80 | It would lose good videos of channels that open with a plea for support, such as "Why Spanish Suburbs Look Nothing Like North American Sprawl" |

## Consequences

- Whoever adds a channel decides whether all of it is for the home page. A new video of a channel without `offHome` gets there by itself.

- A search finds less until the catalogue is larger, above all until the YouTube key exists (ADR 0005). A topic with fewer than four videos has no chip on the home page (since 2026-12-25; before, one was enough, and "Cooking" opened a page with one film). It comes back by itself when there are four.
- Title rules are blunt. They miss a weak video with a good title, and could skip a good film with an unlucky one. Both are fixed with one line.
- "Most watched" favours what is old and popular. The new videos of every channel still come in first.
- A pick that Vimeo takes down can show a dead player until the next monthly round. A film that is blocked only in some countries is found only by somebody there.
