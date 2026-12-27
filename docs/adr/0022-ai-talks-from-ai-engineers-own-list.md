# 0022. AI talks come from AI Engineer's own list, and play in YouTube's player

- Status: accepted by the owner on 2026-12-26
- Date: 2026-12-26
- Builds on: [ADR 0020](0020-technology-is-a-kind-of-its-own.md)
- Changes: [ADR 0005](0005-the-catalogue-grows-by-itself.md) and [ADR 0010](0010-short-films-and-music-by-hand-too.md) ("YouTube only through its Data API")

## Context

The sources of [ADR 0021](0021-tech-talks-from-the-conferences-that-record-them.md) have few talks on building with AI: at media.ccc.de one on MCP and none on RAG among the talks we read. The people who make these things speak at conferences whose films are on YouTube. Without a key we cannot ask YouTube what is new, and its feeds are closed to programs (ADR 0005).

But showing a YouTube video needs no key. Only finding it does. So we looked for an organiser that publishes its own list.

**AI Engineer does.** It runs the largest conferences on the subject, and its site has a [page of public data](https://ai.engineer/data) made for programs, without a key:

- 1,569 talks with title, speakers, event, length, topics and the number of the YouTube video.
- 985 of them from 2026: Anthropic, OpenAI, Google DeepMind, Microsoft and others. 23 of those have MCP in the title and 11 RAG or retrieval. By the organiser's own topics, over all years, it is 377 on MCP and 515 on RAG.
- The last conference was in November 2026, the next are in February and April 2027.
- `robots.txt` allows everything but the search for speakers.

## Decision

1. **A new kind of feed, a list that an organiser publishes about its own films.** The first is AI Engineer. We ask nothing of YouTube, use no key and do not need one.
2. **We take title, speakers, event, length, topics and the video's number.** Not the summaries and transcripts: those are the organiser's texts. Each watch page links to the talk on ai.engineer and to YouTube.
3. **The popular ones, the newest, and the newest about MCP and RAG, in turns.** The first live run had taken in only three talks on each of those two, too few for a button, because the organiser has not filed most of its newest talks under a topic yet (changed on 2026-12-27). Of those two, talks with the word in their title come first. Only talks of the last 12 months, 250 at most: 24 in the first run, then five a run. The file has no dates of its own, so a talk has the date of its event. A conference that appears later gets the day on which we first see it, and its talks take the places of the oldest ones, one for one.
4. **"Popular" is only the first 30 of the file.** Nothing documents its order. When we planned this we compared its start with the "Popularity" order on their site (23 of the first 25 there are among the first 30 here) and took the whole file for sorted that way. It is not: after about 30 talks it goes on by title, and then come later additions. So only the first 30 have a place, 13 of them from 2026, and none has when the start of the file is sorted by title too. Their site says that its order was last refreshed in August 2026 from YouTube's public numbers, so talks from the autumn are missing there. YouTube's [rules](https://developers.google.com/youtube/terms/developer-policies) forbid scores made from its data (III.E.4.h). We make none, but the order rests on YouTube's numbers, so if that is ever a problem this source is left out of "Popular".
5. **Once a day at most.** A small status file has a version. Only when that has changed do we fetch the list: 13 MB, which is why not more often.
6. **YouTube's player as ADR 0005 has it**: youtube-nocookie.com, its referrer, nothing over it, its terms and Google's privacy policy linked on the page. `/watch/youtube/` still plays only what is in the catalogue. Pictures come from `i.ytimg.com`. Two talks loaded in Chrome with our sandbox, and one was pressed.

## Not settled: may we use the list this way?

The site offers the data to everybody but names no licence for it. Its [terms](https://ai.engineer/tos), written for people who attend, forbid distributing "Event Content" without written consent. We think that showing the organiser's own public player, with a title and a link back, is not that: the owner of a YouTube video decides whether others may embed it, and here it is allowed. We are not lawyers.

So we take as little as we can, and leave at once if they object: one line out of `src/feeds.js` removes all of it at the next run. A short mail to hello@ai.engineer would settle it. Only the owner can send that, and we do not wait for it.

## Consequences

- AI, agents, MCP and RAG have a page with something on it from the first day.
- They stay off the home page (`offHome`), like most conference talks.
- This is one organiser, and many of its speakers talk about their own company's product. At most two in a row from one source, on every page of the group.
- YouTube sees the IP address of everybody who opens one of these pages or a list with their pictures. `PRIVACY.md` must say so.
- Nobody tells us when a talk is taken down or blocked in a country. One that leaves the list leaves the site.
- YouTube channels without such a list (ADR 0005) stay on hold. Nothing here needs the key.

## Alternatives

- **YouTube's Data API.** Would add every channel, fresh within hours. The owner decided against a key.
- **YouTube talks by hand**, like our picks on Vimeo. Works without a list and can fill gaps, but it is as fresh as the last round.
- **The conferences of the Agentic AI Foundation (MCP Dev Summit).** They have a list too, also on YouTube, but most of it has no dates. The next one to try.
- **AI Engineer's data on Hugging Face.** Closed, and not for this use.
