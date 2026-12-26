# 0021. Tech talks come from the conferences that record them

- Status: accepted by the owner on 2026-12-26 (media.ccc.de). FOSDEM is not decided
- Date: 2026-12-26
- Builds on: [ADR 0005](0005-the-catalogue-grows-by-itself.md), [ADR 0020](0020-technology-is-a-kind-of-its-own.md)

## Context

We follow PeerTube channels because YouTube's data needs a key, which the owner decided to go without (ADR 0010). On 2026-12-26 we looked for other places with new talks on technology and AI, and checked for each: may a program read it, may we show its player, is it fresh, is it good.

## Decision

### 1. media.ccc.de, first

The video site of the Chaos Computer Club, which also hosts talks of other conferences: Electromagnetic Field, German OWASP Day, Qubes OS Summit, openSUSE, KDE, Matrix and more.

| Question | What we found |
| --- | --- |
| May a program read it? | Yes. It has a public JSON interface without a key, and `robots.txt` closes nothing |
| May we show it? | Yes. Every talk page offers an embed code. Two talks loaded and one was played in Chrome with the attributes of our player |
| Licence | On the page of the talk where there is one (CC BY 4.0 for the 2025 congress). The interface does not give it, and some talks name none. We embed and copy nothing |
| Fresh? | 652 English talks of five minutes or more, held since December 2025 at 37 events, among the 1,600 newest entries. The 40th congress, "Model Citizens", starts on 2026-12-27 with about 200 talks |
| Popular? | It gives a view count. "Agentic ProbLLMs", on attacking AI agents: 67,677. "AI Agent, AI Spy": 31,246 |
| On AI | About 30 of those 652 have it in the title. On MCP one, on RAG none |

How:

- `src/feeds.js` names conferences, not the whole site, by their short name (`39c3`, `emf2026`, `god2026`). We begin with the congress, Electromagnetic Field, German OWASP Day, Qubes OS Summit, All Systems Go! and KDE Akademy. A conference that is new next year needs no new line when its name follows the same pattern.
- English only (`original_language` begins with `eng`). About four in ten talks of the 2025 congress are not, and stay out.
- One request a run for the 100 newest entries (237 KB). When more than ten of them are from one of our conferences, that conference is read whole until all its new talks are in, or those of a big one would be pushed out of the list before their turn. Older talks come most watched first, 25 at most from a conference, one conference a run. Once a day a conference is read again, for its views and for talks that are gone.
- A new source, `ccc`, with its own checks in `src/validate.js`. `/watch/ccc/` plays only what is in the catalogue. `frame-src` on that page is `https://media.ccc.de`, pictures come from `static.media.ccc.de`.
- `PRIVACY.md` has to say that this player fetches the film from mirrors, for example at universities, which see the viewer's IP address.

### 2. FOSDEM, before its next edition

Europe's largest open source conference publishes a schedule file with title, text, language and a link to each film. In 2026: 989 talks with a film, about 60 on AI, among them an MCP server for Go, agents for networks and RAG with a graph. The next edition is on 30 and 31 January 2027.

- The films are under [CC BY 2.0 BE](https://creativecommons.org/licenses/by/2.0/be/), and there is no `robots.txt`. FOSDEM no longer uploads to YouTube.
- There is no player to embed, only files. Our page would need its own `<video>` and a `media-src` in the Content-Security-Policy. One film played that way in Chrome. Its files are also on mirrors, so before building we have to see which hosts the browser really asks: the policy must name them all, and never `https:`.
- We take the tracks on AI, search and the main stage, not all 989. There is no view count and no picture of the talk.
- It is a file of 4 MB that changes for some weeks after the conference: once a day in February and March, then not at all.

That is more work for something that is new once a year, so it comes second.

## Left out

| Source | Why |
| --- | --- |
| Dailymotion | `robots.txt` of its interface closes everything. The newest results for "artificial intelligence" were re-uploaded soap operas |
| TED | Its rules forbid use next to advertising and as the main content of a site. We have a partner's card, and videos are all we have |
| InfoQ | Does not allow its presentations to be posted elsewhere, only a summary and a link |
| WeAreDevelopers | Has talks on MCP, but the page we read offers no way to embed them |
| TIB AV-Portal | Allowed, with open data, but as one download of 600 MB, too much for a small job. We did not check how fresh it is |
| PeerTube channels on AI | 159 videos of five minutes or more on "LLM" and 53 on "MCP server" from 2026 in the whole network. Most have under 30 views; many are in other languages, by a company about its product, or copies of AI Engineer's films |
| AI talks on Vimeo | Allowed only by hand (ADR 0010). What a search shows is mostly companies about their product. A good one can come in with the monthly round |

## Consequences

- Technology gets new talks nearly every week, and many at once after a big conference. A run still adds ten at most.
- Security and open source are strong here. AI is there with a critical eye. How to build with AI is not, and that is what ADR 0022 is for.
- Talks are longer and plainer than films. They stay off the home page, except the congress and Electromagnetic Field.
- If the interface stops, the talks we have stay and nothing new comes. If the player stops, they do not play: the daily check has to ask for one.
