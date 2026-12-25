# 0013. A shared link shows the video, and "More like this" finds more

- Status: accepted by the owner on 2026-12-25
- Date: 2026-12-25

## Context

A look through the whole site on 2026-12-25 found faults that no test and no person had reported:

- A link shared in Slack, WhatsApp or iMessage showed text only: the pages had no picture, no title and no description for it. Every page, also of a film, described itself as "hand-picked documentaries, and a search of open video sources".
- "More like this" searched for the full title of the video. A search wants every word, so 96 of the 97 collected videos found only themselves, and a video of the Internet Archive found nothing.
- When the server of a collected video did not answer, its page said "Video on makertube.net", although we know its title.

## Decision

1. **Each page says what it is about** in Open Graph tags: title, one line, address and picture. A video of ours has its own picture, the home page the film of the day, a page of new videos the first one. Anything else has our icon: we do not take a picture from an upload that nobody checked.
2. **"More like this" asks for a topic**: the first topic of the video that at least four others have. For a video that is not ours it asks for the title, but in the wider search. Without a title there is no button.
3. **The catalogue answers when a PeerTube server does not**, with the title and the first lines, and the page still says that the server did not answer. Only for the same id on the same server: another server could claim one of our ids.

## Consequences

- The app that shows a preview reads the picture from Vimeo or a PeerTube server. Our own server is not involved.
- `robots.txt` still closes `/watch` to robots. Apps that obey it for previews show no picture for a film. Opening it is a decision of its own.
- `more_like_this` in the analytics now leads to pages of topics, so searches for whole titles disappear from the top searches.

## Alternatives

- **Draw a picture for each page.** It looks more like us, but needs an image service in the Worker, and the still of the film says more.
- **Loosen the search so that a title finds related videos.** That changes every search. It is a separate decision.
