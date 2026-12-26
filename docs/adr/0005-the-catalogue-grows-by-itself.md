# 0005. The catalogue grows by itself, from channels we trust

- Status: accepted, live since 2026-12-25 (YouTube as a source: accepted by the owner, now on hold, see [ADR 0010](0010-short-films-and-music-by-hand-too.md))
- Date: 2026-12-25
- Changed by: [ADR 0006](0006-only-good-videos-get-in-and-stay-in.md): older videos come most watched first, and weak titles are skipped
- Changed by: [ADR 0008](0008-each-kind-of-video-grows-on-its-own-schedule.md) (groups, schedules and limits)
- Changed by: [ADR 0022](0022-ai-talks-from-ai-engineers-own-list.md): YouTube videos also from a list that their organiser publishes, without asking YouTube
- Changes: the "no YouTube" rule in ADR 0001, and "the catalogue only gets fresher by hand" in ADR 0002

## Context

ADR 0002 gave us 36 good films and no way to get the next 1,000. Somebody has to find, check and type in each one. People come back to a video site for what is new, and ours was new only when a person had time.

We do not want everything either. An open search of PeerTube or the Internet Archive brings spam, re-uploads and propaganda: we tried it, and that is what made the old home page bad.

## Decision

**We choose channels, not videos.** `src/feeds.js` is a list of channels that we would recommend as a whole. A machine does the rest.

```
every hour                       `catalogue` branch              videos.flisk.si
GitHub Action  ── collect.js ──▶ catalogue.json, state.json ──▶  "Latest" row, /latest, search, watch pages
```

1. `.github/workflows/catalogue.yml` runs `scripts/collect.js` every hour. The run asks each channel for its newest videos.
2. A new video is added in that run. Besides that, each channel gives one older video per run, and all channels together at most 10 videos. So the site grows by up to 240 videos a day and nothing is dumped on it at once. The first run may add 72, or the page would start bare.
3. Left out by rule: shorter than five minutes, live, adult, trailers, not embeddable, limited to some countries or blocked in more than ten, and videos that YouTube marks as made for children (its rules forbid tracking there, and we have analytics).
4. Every run also asks again about the videos it has not checked for the longest time. One that is gone in two checks in a row leaves the site. A server that is down does not count as gone.
5. The result is a JSON file on the `catalogue` branch. The Worker reads it from raw.githubusercontent.com and keeps it for ten minutes. Adding a video needs no deploy, no database and no person. If the file cannot be read, the site is what it was before.

This is the pattern of `places.yml` in flisk-sh/maps: a scheduled job, a data branch, a Worker that reads it.

### Sources

| Source | How | State |
| --- | --- | --- |
| YouTube | The official Data API, with a free key in the repository secret `YOUTUBE_API_KEY` | 15 channels: DW Documentary, ARTE, FRONTLINE, NOVA, BBC Earth, Timeline and others |
| PeerTube | Each server's public API, no key | 6 channels |
| Vimeo | Its API needs a token, and its robots.txt closes the channel pages to robots | Not now. The hand-picked films stay |
| Internet Archive | Collections are archives, not channels: old and unsorted | Not collected. Still searched live |

YouTube also has a feed per channel that needs no key. We do not use it: YouTube's robots.txt closes `/feeds/videos.xml` to robots, and the feed has no length, so we could not filter. Without the key the run leaves YouTube out and says so in its summary.

What YouTube's rules ask, and where we do it:

- What the API told us is refreshed or deleted within 30 days: 100 videos are asked about per run, and one that was not refreshed for 25 days is dropped. The branch holds one commit that is replaced each time, so old data does not stay in its history.
- The page says that it uses YouTube API Services and links the terms and Google's privacy policy.
- Its own player, nothing over it, and the referrer it asks for. We use youtube-nocookie.com.
- `/api/search` leaves YouTube out, because its data may not be passed on to others as data.
- `/watch/youtube/` plays only videos that are in the catalogue.

### Limits

- A run uses about 32 units of the YouTube quota when all 15 channels answer, and up to 62 with older pages. That is under 1,500 of the 10,000 free units a day.
- The catalogue holds 2,000 videos; after that, a new one pushes the oldest out. Reading and searching the file at that size takes a few milliseconds of Worker time, and the free plan gives ten. For more than that, move it to D1, as flisk-sh/ranker does.
- "Every hour" is the best case. GitHub starts scheduled runs late when it is busy.

## How to add a channel

1. Watch some of it. Would we recommend everything it publishes? Is it the maker or the rights holder, not a re-uploader?
2. Add a line to `src/feeds.js` with a new `key`. For YouTube, use the channel id (`UC...`), not the name.
3. Merge. The next run starts collecting. To remove a channel, delete the line, and its videos leave at the next run.

## Consequences

- The site is new every day without work. Quality rests on the list of channels, so that list is what a review should look at.
- videos.flisk.si is no longer "not YouTube". That was the owner's decision. We still do not scrape and use no private API.
- No person sees a video before it is on the site. The hand-picked films keep the top of the home page for that reason (ADR 0003).
- The key belongs to a Google account. If it is withdrawn, YouTube videos leave after 25 days and the rest goes on.

## Next

Flisk Analytics now counts views per video (ADR 0004). When there is enough of it, give more room to the channels that people really watch.
