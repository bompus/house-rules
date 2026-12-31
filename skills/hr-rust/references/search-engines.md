# Search engines and inverted indexes

Disclosed reference for [`hr-rust`](../SKILL.md): methods for word lists, posting lists, ranking, typing mistakes and imports, with those that did not pay. All of it was measured on one Rust full-text search engine, on x86_64 Linux, with 100,000 to 5,000,000 documents. Times are medians of rounds in which the old and the new build took turns. "Instructions" are processor instructions for one search. Results stayed the same unless an item says otherwise.

## Do less for each candidate

Ways that stop early, or that read only candidates, give the page and not all matches. An exact count, facets and any other total need every match, so give those searches a way that reads the positions of every candidate, and compare its page and totals with a full scan in a test.

- **Ask whether a document can still win before you read more of it.** Bound its score from its word counts first, and read positions only when the bound reaches the page. Ask once for each pair of blocks, not for each document (phrases, two words and either of two words: 7% fewer instructions).
- **Skip the common words in windows of 4,096 documents.** Words that together cannot lift a document onto the page are only looked up in the documents that the other words found (whole questions of six words and more, 1,000,000 passages: 3.23 to 0.99 ms; the three commonest words 2.30 to 1.88 ms; two words unchanged).
- **Order equal scores last, and only as many as the page needs.** A search for one word has many equal scores, and making an order key for each cost more than the scoring. Compare them in place, first by what is in memory (together with the next item, one word 42% and a rare word 51% fewer instructions).
- **Keep a short page as a sorted array,** and use a heap only above 64 results. Pack score and document into one integer, so that one comparison decides both. Test the packed order for zero, infinity and NaN.
- **Read each list once.** Sorting that went through every set twice, to count and then to collect, made one search 63% slower than the old build. Reading each set once left 11%.
- **Count matches in a sorted range by blocks.** Where the records are sorted by the field of a range filter, the matches are a few runs. Count whole blocks of a posting list from their headers and unpack only those at the ends of a run (one word with a range filter and an exact total, 10,000,000 documents: 2.6 to 0.08 ms, 4,786 to 150 blocks unpacked).
- **Check a word that is left out only for documents that can reach the page.** Making the set of all documents with that word took 0.24 ms with 1,000,000 documents. Moving a cursor to each candidate took 0.005, the same as with 100,000. For an exact total, count the overlap of the two sets instead (0.89 to 0.42 ms).
- **Read no further ahead in a part than the page needs.** A search for the first 100 IDs merges the parts in the order of the ID, but it had collected a whole block of 4,096 from each first. Capped at the page size for each part, it took 0.23 instead of 0.68 ms. Do not count what other parts gave: with IDs that overlap, a later part can hold a smaller one.
- **Start a page after the last key by seeking.** With the records in the order of their IDs, find the place by binary search and move the list there. Reading 8,000 hits page by page fell from 56 to 12 million instructions, while paging by offset still grew.
- **Look at what the extras of an answer read.** Showing the spelling of similar words unpacked a whole stored document for each of them, 82% of the time of a search in long documents. One document is enough in most cases (0.55 to 0.23 ms).
- **Record zero-config per-segment capability metadata at build time and specialize the hottest inner loops with `const` generics.** Store per-segment summaries that strictly over-approximate the segment and stay snapshot-consistent with what search reads: script, CJK or accent flags, `min..=max` numeric, date or ID bounds, `single_value: Option<T>` markers for constant filter columns, a populated-field bitmask, and `max_tf == 1` (single-occurrence term frequency). Never rely on plain derived `#[serde(default)]` (which yields absence-claiming `0`, `false` and `0..=0`); deserialize missing metadata as `Option::None` (disabling shortcuts) or use explicit unknown defaults (`#[serde(default = "...")]`: full/unknown bounds, `None` `single_value`, all-ones field mask, `true` script flags, `max_tf > 1`). Compute exact summaries for immutable segments at build or merge time; if a segment accepts live updates, writes may only widen bounds, clear `single_value` on a second distinct value, monotonically set existential/populated flags (for example via an atomic flag mask published with the snapshot) and raise `max_tf`, while deletes only add tombstones and never shrink bounds or clear existential flags until merge recomputes them. Use those summaries to skip whole segments or skip loading secondary filter bitmaps in `O(1)` when a predicate resolves to 0% or 100%, monomorphize only the hottest inner loops over active field count (such as `1`, `2`, `4`) and `(FILTER_KIND, HAS_TOMBSTONES)` when code size and instruction counts stay a net win, and test equivalence against a full scan across legacy segments without metadata, out-of-bounds/new-value writes and deletes.

## Word lists and text

- **Search the word list by numbers.** Keep the first bytes of the first word of each block as one integer, and compare words inside a block where they are, without putting them together. Split ASCII text eight bytes at a time (with a cheaper check of stored UTF-8: one word 9%, a search with highlights 19%, a merge 6% fewer instructions).
- **For words with typing mistakes, use that the list is sorted.** What is known about the beginning of one word holds for the next, so read only the bytes that differ, and skip all words that begin with too many mistakes (two mistakes: 0.90 to 0.125 ms). For one mistake, look up the first letters, or the rest of the word.
- **Remember what the words of a page matched.** 64 short words are enough when results are marked (6% fewer instructions).

## Threads and answers

- **Count the cost of waking a thread, and judge by the work, not by the size of the data.** Waking took 0.02 to 0.03 ms, longer than most searches in small parts. A rule by document counts (4,096 beside the largest part) made one search with a filter faster (0.0098 to 0.0058 ms), but it also woke threads for searches that read ten blocks of each part: with 1,000,000 documents in 4 parts instead of 3, a filter went from 0.0078 to 0.017 ms and a typo from 0.0065 to 0.020, although each part took 0.003 ms. Counting the postings that will really be read, and timing the first word-list lookup for patterns and typing mistakes, took 38 to 57% off those searches in 4 parts (part of a word 0.025 to 0.015 ms, filter 0.017 to 0.011, typo 0.020 to 0.009). Timing the first part to decide about the others made phrases 17% slower.
- **Write the JSON of a hot answer directly, and leave rare parts to serde** (13% fewer instructions with documents). Take the struct apart without `..`, so that a new field does not compile until somebody writes it. Compare all combinations of the parts with what serde writes. Looking for characters to escape 64 bytes at a time instead of 16 gave only 1% more, since most values are short.

## Order on disk

- **Order documents by the fields that many filters name, and time the filters together before you leave one out.** Customer, then the first filter field, then the first number or date kept the matches of a filter over all three in one range. Leaving the number out made ordinary searches of two words up to 5% faster, and the filter with a number range about 11 times as slow (0.014 ms with the number in the order, 0.155 without, for one customer). A trial that timed only one filter at a time had not shown it.

## Writes

- **Give one record a way of its own.** A write of one document went through the client's code for batches, which cost most in the first calls. Sending it directly took writing and finding it from 0.0103 to 0.0072 ms in calls 10 to 60, and from 0.0048 to 0.0044 after 2,000.

- **Apply a batch in the order of the disk.** Sorting the changed records by where they are stored lets each block be unpacked once (100 changes 8.3 to 4.9 ms, 10,000 changes 109 to 58 ms). Skip the sort for a small batch, here under 64.

## Imports

- **Limit a part by its records as well as by its bytes.** Each record needs memory beside its text, however short it is. An import that only counted bytes, or lines, took 729 MiB for 20,000,000 tiny records and 777 MiB for 5,000,000 of 100 bytes. A limit of 400,000 records or 160 MiB for a part, together with the next two items, took 55 and 201 MiB, and the import of the tiny records went from 0.8 to 0.4 s. Count the records inside a list too when a line can have one. Smaller parts cost search time: with 10,000,000 documents, 160 MiB instead of 256 for a part went with 406 instead of 556 MiB for the import and searches that took 24 to 63% longer. Time searches on the index as the import leaves it.
- **Drop replaced records while you collect,** each time the buffer is full, before it grows.
- **Keep only what the next step reads.** The sort needs key, ID and place; the reading after it only the place, a fraction of the memory.

## Tried, and not worth it

| Idea                                                       | What happened                                                                                                                                                   |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rank the best 20 to 50 again by reading their stored texts | 0.16 to 0.25 ms more in short texts, 5 to 18 ms in long ones. Keeping the fact in the index cost 1 to 2% of its size and 1 to 6% of the import                  |
| A list of its own for each spelling of a word              | about 5% more size in short texts, and slower writes. Sets of places for all spellings but the most common took 1 to 2%                                         |
| A mark in each posting that is sorted out at the end       | import 7% slower                                                                                                                                                |
| A chain of records for further spellings                   | 18% more processor time, twice the cache misses                                                                                                                 |
| A bonus for documents with more of the words               | made searches a little better, and real questions worse at every strength                                                                                       |
| Cheaper mistakes for vowels and neighbouring keys          | under 0.3 points more right results                                                                                                                             |
| Smaller codings of the lists                               | modelled on the real lists before any code: the best two together 5.2% of the index in made-up data, 2.5% in forum posts, 0.5% in long reports                  |
| Remembering the set of matches of the last word            | the same word again 3 to 5 times as fast when sorted, but nothing reliable when words change, some searches slower, and about 1.2 MiB with 10,000,000 documents |
| Document IDs in 24 bits instead of 32                      | 1.1% smaller index, random reads 23 to 46% slower                                                                                                               |

Real questions and searches made from the documents' own words disagreed about ranking ideas more than once. Judge a ranking change by real, held-out searches with judged results.
