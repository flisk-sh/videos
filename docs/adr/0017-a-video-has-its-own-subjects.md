# 0017. A video has its own subjects

Status: Accepted (2026-12-26)

## Context

A collected video took its topics from its channel (`src/feeds.js`). On December 26, 2026 the catalogue had 131 collected videos and only 16 different lists of topics. All 18 films of "The mind of the universe" were "science space physics biology documentary interview", the one about mathematics too. Our 58 picks have their own words, but those are flat: 49 words, 19 of them used once, with kinds ("fiction"), subjects ("sea") and places ("iceland") side by side.

So nobody could go from Space to The Moon to one film, and [Flisk Trends](https://github.com/flisk-sh/trends) could only say "science".

## Decision

`src/subjects.js` has a fixed list of two levels (`space/moon`) and a function that gives one video up to three of them:

1. For a pick, the words we wrote for it, then its title.
2. For a collected video, its title. Its description only when the title says nothing, because many descriptions end with links and thanks.
3. When both say nothing, the first level of its channel's topics: "science", and no guess about which.

It is a list of words, so it runs in memory with no request and gives the same answer each time. The search of collected videos reads the names too, so "old computers" finds the Amiga. Topics stay as they are, and so do the recommendations.

Sensitive words in picks (health, politics, religion) are not subjects here. Trends decides what it holds back in its own ADR.

## Considered options

- **Write subjects by hand for each video.** Better, but the catalogue grows by itself many times a day.
- **Ask a model for each new video.** It would understand more titles. It needs a key and can answer differently tomorrow. The place to add it is one function, if the list stops being enough.
- **More topics for each channel.** Does not separate two videos of one channel.

## Consequences

- On that day all 189 videos had a subject, and most had one of the second level.
- It reads English. A title in another language falls back to its channel.
- A wrong word gives a wrong subject. A new channel may need new words in the list; a test fails when a new channel says nothing at all (two that film anything, Frontline and Free Documentary, are known).
