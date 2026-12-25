# 0015. A search finds what people mean

- Status: draft, waits for the owner
- Date: 2026-12-25

## Context

A search of our own videos wants every word to begin a word of the title, channel or topics. On the catalogue of 2026-12-25 (58 picks, 97 collected videos):

- "best documentary 2026", "world war 2", "cars", "trains" and "robots" find nothing, although there are three films about war and a whole channel that restores toy cars.
- The descriptions of collected videos are not searched at all.
- "the" finds 97 videos, because it is treated like any other word.
- Results are not sorted by how well they match: our picks come first, then the newest.

A page with nothing on it sends people away, or to the wider search, which nobody checks.

## Decision

1. Leave out words that say nothing ("the", "of", "about", "best", "video", a year next to other words).
2. Treat singular and plural as one word, in English.
3. Search the descriptions of collected videos too.
4. Sort by where the words are: title, then topics and channel, then description. Our picks win a tie.
5. When no video has every word, show those that have some, under the line "Nothing has all of these words. These come close."

All of it happens in memory, with no request, no index and no new dependency.

## Consequences

- Fewer empty pages. Some results will be further from what was meant, so point 5 says so openly.
- The API answers change in the same way, because it uses the same search.
- Each search does more work. The limit is ten milliseconds of Worker time on the free plan: measure it with 2,000 videos before merging.

## Alternatives

- **An AI model that understands the question.** Better for long questions, but slower, and it needs a key.
- **Add more topics by hand.** Helps for one channel at a time and never ends.
