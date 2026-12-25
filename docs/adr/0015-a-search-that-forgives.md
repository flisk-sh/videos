# 0015. A search finds what people mean

- Status: accepted by the owner on 2026-12-25
- Date: 2026-12-25

## Context

A search of our own videos wants every word to begin a word of the title, channel or topics. On the catalogue of 2026-12-25 (58 picks and about 100 collected videos):

- "best documentary 2026" and "world war 2" find nothing, although "documentary" alone finds dozens and "war" finds three.
- The descriptions of collected videos are not searched at all.
- "the" finds about 100 videos, because it is treated like any other word.
- Results are not sorted by how well they match: our picks come first, then the newest.

A page with nothing on it sends people away, or to the wider search, which nobody checks.

## Decision

1. Leave out words that say nothing ("the", "of", "about", "best", "video"). A year next to other words helps a video that has it, and none has to have it.
2. Treat singular and plural as one word, in English. The beginning of a longer word is enough in a title or topic, for words of four letters or more, so "art" no longer finds "artificial".
3. Search the descriptions of collected videos too, for whole words.
4. Sort by where the words are: title, then topics and channel, then description. Our picks win a tie, then the newest.
5. When no video has every word, show those that have at least half, under the line "Nothing here has all of these words. These come close." The wider search does not do this: it has other results to show.

All of it happens in memory, with no request, no index and no new dependency.

## Consequences

- Fewer empty pages. Some results will be further from what was meant, so point 5 says so openly.
- The API answers change in the same way, because it uses the same search.
- "Documentary" finds documentaries only, no longer every collected video.
- Each search does more work: 1 to 3 milliseconds with 2,000 videos, on the machine this was built on. The free plan gives ten for a page.

## Alternatives

- **An AI model that understands the question.** Better for long questions, but slower, and it needs a key.
- **Add more topics by hand.** Helps for one channel at a time and never ends.
