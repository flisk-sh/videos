# 0012. Seven more channels, picked for how often they publish

- Status: proposed
- Date: 2026-12-25
- Changes: [ADR 0010](0010-short-films-and-music-by-hand-too.md) (music had no channel; collections of other people's films were left out)

## Context

On 2026-12-25 the catalogue held videos from eight PeerTube channels (one of them at two addresses). Only three had a video from the last month, and music had no channel at all.

## Decision

Follow seven more. We read each list by hand on 2026-12-25, through SepiaSearch or the channel's own server.

| Channel | Kind | What it is | Newest video of five minutes or more |
| --- | --- | --- | --- |
| Vecinos | Science and ideas | Latin American history, about every two weeks | 13 December 2026 |
| Shifter | Science and ideas | Tom Babin on cities and cycling, two or so long videos a month | 10 December 2026 |
| Premodernist | Science and ideas | Long talks on history. Slow: one in 2026, two in 2025, 25 in all | 4 July 2026 |
| Space, at fedi.video | Documentaries | Documentaries NASA made, Apollo above all | 28 November 2026 |
| NHAM | Music | Whole live sets of independent musicians, about monthly | 17 December 2026 |
| Graham Dunning makes | Music | Techno from turntables and machines he builds | 8 December 2026 |
| Belgian Diecast Restorations | How things are made | Old toy cars restored, every two weeks until October | 4 October 2026 |

- **NHAM** also publishes music videos, talks and samples of albums. A `skip` lets only live music in.
- **Graham Dunning**: reports on his PhD are skipped.
- **Shifter**: shopping and gear advice stays off the home page (`offHome`). Its many short clips are under our five minutes.

### A collection of public domain films

ADR 0005 asks for the maker or the rights holder, and ADR 0010 left collections out. The Space channel is a collection, run by fedi.video. We make an exception because all 33 are films by or about NASA, marked as public domain or free of known copyright, and named with their year. The exception is for this channel, not for collections in general.

## Not checked

The machine this was done on cannot open the video servers, so nobody has watched these videos for this decision. We judged titles, lengths, dates, descriptions and licences. Watch one of each before this goes live (ADR 0005, "How to add a channel").

## Left out

- Ewen Bell (photography): mostly reviews of lenses.
- David Revoy: Krita lessons and tablet reviews, for people who already draw with it.
- Joel Kalich: good trips, but mixed with car repairs and personal vlogs.
- Pottery by Osa: few videos, some over two hours long.
- RMTransit: in 2026 only three talks of up to an hour; its good short films are older. Worth another look.
- Documentaries at fedi.video: films by many makers under many licences.
- Kurzgesagt, Applied Science, Ben Eater and others on small servers: we could not tell that the makers put them there.

## Consequences

- The two channels at makertube.net show no pictures until the collector reads the new picture list of PeerTube (pull request 66).
- A channel that we start to follow begins with its three newest videos, then adds one older one a run (ADR 0006).
