# 0008. Each kind of video grows on its own schedule

- Status: accepted, live since 2026-12-25 (the five groups: chosen by the owner on 2026-12-25). YouTube is on hold: [ADR 0010](0010-short-films-and-music-by-hand-too.md)
- Date: 2026-12-25
- Changed by: [ADR 0020](0020-technology-is-a-kind-of-its-own.md): a sixth group, technology, four runs a day, and science two in place of four
- Builds on: ADR 0005 (the collector) and ADR 0006 (which videos are good enough)

## Context

The collector of ADR 0005 knew one kind of video and ran every hour. We want more kinds than documentaries, from more places, in separate CI jobs, without spending more minutes, and only good videos.

Kinds differ. Documentary channels publish every day. A channel that builds things publishes once a month, and asking it 24 times a day is waste.

## Decision

Each channel in `src/feeds.js` belongs to a group. Each group has a small workflow with its own schedule. All of them call one shared workflow, `collect.yml`, so there is one collector to maintain.

| Group | Workflow | Runs a day | Channels |
| --- | --- | --- | --- |
| Documentaries | `grow-documentaries.yml` | 12 | DW, ARTE, FRONTLINE, NOVA, BBC Earth, Timeline and others |
| Science and ideas | `grow-science.yml` | 4 | Veritasium, Kurzgesagt, TED-Ed, Royal Institution, 3Blue1Brown and others |
| Short films | `grow-films.yml` | 2 | Omeleto, DUST, Short of the Week, Blender |
| Music | `grow-music.yml` | 2 | NPR Music (Tiny Desk), KEXP full sessions, Cercle |
| How things are made | `grow-making.yml` | 2 | Practical Engineering, Primitive Technology, The B1M and others |

- **Minutes.** 22 runs a day, where the single hourly job had 24. The first run took 35 seconds. A test fails if the schedules add up to more than 24 or two start in the same minute.
- **Runs that GitHub does not start.** The table is what we ask for, not what we get. On 2026-12-25 GitHub started none of these schedules in their first seven hours, and in flisk-sh/ranker an hourly schedule really runs about every six hours. So `catalogue`'s `state.json` notes when each group last ran, and any run that does start also does every group that is behind (`dueGroups` in `scripts/collect.js`). One start is enough to bring all five up to date. A run that finds nothing due ends at once; one started by hand always does its own group.
- **Somebody hears when it stops.** `check-catalogue.yml` looks once a day at when each group last ran and fails when one had no good run in 24 hours, and GitHub mails whoever last changed its schedule. It asks about runs, not about new videos: a day on which no channel published anything is normal. If GitHub starts no schedules at all, it does not start this one either.
- **One writer at a time.** All groups write the one `catalogue` branch, so they share a concurrency lock, and the push is refused if the branch changed meanwhile.
- **Fair room.** A group holds 400 videos. When it is full, its own oldest make room, so daily documentaries cannot push out the music. Five full groups are 2,000 videos, the size that ADR 0005 found safe for one file.
- **Steady growth.** A run adds at most 10 videos. Which older ones, and how many per channel, is in ADR 0006. Only the first run of a group adds more (48), so that its page does not start bare.
- **Quality comes first from the list.** Each channel was opened by hand, for who runs it, what it published last and how long its videos are. A channel that also publishes clips gets a `skip` rule: from KEXP only full performances come in. The rules that judge a single video are ADR 0006, and they hold for every group, because every video passes the same check in the collector.
- **YouTube's search limit.** Looking up a channel's most watched videos is limited to 100 calls a day for all groups together. 22 runs with 3 each make 66, and at the shortest distance between runs that the rule allows, still under 100. Tests guard both.
- The films we picked by hand are checked in the runs of `grow-documentaries.yml` only, one each time.
- `/latest/<group>` shows one kind. It is in the path, so analytics can tell which kinds people open (ADR 0004).

## Left out

- CGMeetup: it collects other people's films.
- COLORS: nearly everything is a single song, shorter than our five minutes.
- Mahogany Sessions: the address we tried belongs to somebody else.
- Internet Archive classics as a sixth group: the owner chose five. Old films are still found by the live search.

## How to add a group

Add it to `GROUPS` in `src/feeds.js`, give it channels, and copy a `grow-*.yml` with a free minute. `bun test` checks the rest.

## Consequences

- Something new in documentaries takes two hours to appear at best, and about six when GitHub skips runs. So a timer outside GitHub, the hourly Worker in flisk-sh/flisk-cli, starts `grow-documentaries.yml` every two hours.
- Music has two channels outside YouTube ([ADR 0012](0012-seven-more-channels.md)), shown together with our picks (ADR 0010). The runs without the key are green and say what they left out.
