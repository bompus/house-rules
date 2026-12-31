# Resource efficiency

Disclosed reference for [`hr-perf-simplify`](../SKILL.md) Section 1 and Track 1. Read the
section of each resource the codebase uses, before proposing a fix for it, and
[Repeated scans](#repeated-scans) when time grows faster than the input. Go through
[Named patterns](#named-patterns) in every audit of a whole codebase.

## Ceiling-first design

Design pass one for the ceiling before writing v1; a later audit then checks
the result instead of discovering the waste:

1. **Borrow, do not copy per item.** Work on zero-copy slices (`&[u8]`, `Cow`,
   borrowed fields and keys) and avoid per-item intermediate wrappers such as
   a parsed map value, a `Vec<char>` or a freshly built `String` for every tag,
   field or record; materialize only what an API or caller must own.
2. **Stream in bounded memory.** Process bulk ingest, export and archive
   writes in chunks through hashing or summarizing writers instead of
   accumulating a whole-file `Vec` of parsed structs; spool to a private
   `0o600` temp file only when whole-file pre-validation atomicity requires
   it, and unlink each temp source right after use.
3. **Reuse scratch.** Keep reusable buffers and scratch spaces across items
   and requests instead of allocating per item, and trim oversized buffers
   that outlive the largest request.
4. **Push scope down early.** Thread outer filters and remaining candidate
   scope into compound `OR`/`any` branches, with auto-detected capability
   metadata (bounds, constant-column markers, script flags, populated-field
   masks), so whole partitions and secondary bitmap loads are skipped in
   `O(1)` when a predicate resolves to nothing or everything.
   [Query, filter and ingest shortcuts](#query-filter-and-ingest-shortcuts)
   gives the patterns.
5. **Mind unshrinkable memory.** On `wasm32`, prefer zero-copy
   `Arc<Vec<u8>>` (`Arc::new(vec)`) over `Arc::from(vec)`, which copies into
   a second full-size allocation while the source is live, and `reserve_exact`
   on large ingress buffers.
6. **Use hardware width where it pays.** Reach for SIMD (`memchr` and friends)
   or bounded parallelism with runtime dispatch when the hot loop is large
   enough to repay it, measured on the workload; skip both on tiny inputs
   where their setup costs more than the work. Cap in-flight bytes, not item
   count, when item sizes vary hugely, so a parallel wave cannot overshoot its
   memory budget on count alone.
7. **Benchmark at realistic scale before the first pull request.** Time a
   release build at two sizes ten times apart, keep the growth check with the
   project, and record the figures where the next project will find them.
   Leave performance on the table only for a concrete correctness, API or
   complexity trade-off that needs the user's choice, and surface it at once;
   never plan to get there by iterating after v1.
8. **Check feasibility before pinning lazy state, and prove a cheap path is
   cheapest.** Test emptiness or another cheap feasibility check before
   initializing a lazy static, cache or index a path may never use, so work
   nobody needs is never paid for. Before optimizing a path believed cheapest
   (smallest-first, early-stop), measure the alternatives on the workload: an
   already-optimal path gains nothing, and instinct about which path is
   cheapest is often wrong.

## Repeated scans

1. **Look for a scan inside a loop over the same data.** Code that goes through a
   whole collection once for each of its items, to find the declaration around a
   line or the record with a name, takes four times as long when the input
   doubles. Each scan looks cheap, and a profile often blames the parser or the
   caller. Search for every place that asks such a question; there can be dozens.
2. **Build one index for each file or batch, and share it.** Key it by what the
   callers ask for, such as line and name, and update it when the data changes.
3. **Look for the small forms too:** splitting a text into lines for each question,
   counting a line number from the start of the text for each match, compiling a
   pattern for each name. Keep the line starts while the file is processed, split
   it into lines only when something reads them, and compile a fixed pattern once.
   For a name, search the plain text and match a fixed pattern beside it. In one
   code indexer, replacing about 120 scans by line or name, together with these
   smaller forms, cut the total for 430 large-file cases from 3,545 s to 1,149 s.
4. **Test growth, not seconds.** Time one shape of input at several sizes, such as
   100 KB to 1.6 MB, and compare the ratios. Include shapes that ordinary projects
   lack: everything on one line, and thousands of identical lines.
   For a store or a search engine, time every operation at two sizes, ten times apart,
   and list those whose time grows with the data. Then ask of each whether its answer
   needs all of it. In one search engine the ten best results of most searches took
   2 to 4 times as long, but 10 to 14 times as long when they were sorted by a field or
   left out a word: the first collected every match, and the second listed every
   record with that word.
   Time an exact total apart from the results: with a filter by range the ten best
   took 0.095 ms, and with the total 3.4 ms.
5. **Vary the width too, not only the number of records.** Looking up each field of a
   record in the list of fields is quadratic in the fields, and tests with ten fields
   never show it. In one search engine, writing 24 records of 1,024 fields fell from
   988 to 22 million instructions, matching 960 database columns from 31 to 1, and
   reading 512 columns of a row from 66 to 4. A map or a sorted list with a binary
   search did it, records of 10 to 30 fields gained 5 to 55% as well, and a plain scan
   stayed for the shortest lists. Look also for a map that is built again in every call
   from settings that never change: build it once when the store is opened.
6. **Keep the growth check in the project.** A script that times each operation at two
   sizes and fails when a level one starts to grow finds the next such change. One
   that compares 30,000 with 300,000 records runs in under a second.
7. **Prove that the answers did not change.** Test each new lookup against the scan
   it replaces, including which match wins when several fit, and compare the full
   output on real projects. Keep the plain scan for inputs so small that building
   the index costs more than it saves, and measure where that is.

## Named patterns

Work that grows with use, the worst growth first. Search the code for each sign, then
prove a hit: time four sizes, each twice the last. A ratio near 2 is linear, near 4
quadratic, and one that keeps rising is worse. A request from outside that can
start one of the first three is a security finding too.

| Pattern                                           | Sign                                                                                                                                       | Usual fix                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Exponential expansion, also backtracking (ReDoS)  | nested alternatives, a pattern with repeats inside repeats, recursion that solves the same part again                                      | remember solved parts, use a matcher without backtracking, limit what one request may expand to |
| Multiplied sets (cartesian product, join fan-out) | words times fields times parts; a join over two lists of one parent                                                                        | join or load each list apart, stop at the first match                                           |
| Quadratic work ("accidentally quadratic")         | a search in a list inside a loop, removing from the front, a text built by copying it, paging by `OFFSET` to the end                       | a map, a queue, one buffer, paging by the last key                                              |
| N+1                                               | one query, call, lock, file sync or transaction for each item                                                                              | one for the whole batch                                                                         |
| Work for all to answer for a few                  | every match collected for the first page, an exact total nobody shows, a filter list made anew for each request                            | stop early, order by an index, count only when asked                                            |
| Amplification                                     | one small change that rewrites a file, a whole block read for one field, everything rebuilt after an edit                                  | write only what changed, smaller blocks, merge in levels                                        |
| Repeated work in one operation                    | the same value, object or lookup computed or fetched more than once during one operation                                                   | compute or fetch it once and pass it along; use a cache only when passing it along cannot work  |
| Stampede (thundering herd)                        | a cache entry runs out and every request makes it again; all clients reconnect at once                                                     | one maker while the others wait, random spread of times                                         |
| Retry storm                                       | retries at once or without a limit, on several layers                                                                                      | growing random pauses, a limit, retries on one layer only                                       |
| No limit                                          | a queue, cache, buffer, result or set of connections without a largest size                                                                | a cap, and a slower sender when it is full                                                      |
| Contention                                        | one lock or counter that every thread writes, neighbouring values written by two threads (false sharing); more threads, no more throughput | state for each thread, shorter locks, readers without a lock                                    |
| Busy waiting                                      | a timer or poll while nothing happens                                                                                                      | wait for the event                                                                              |
| Layout thrashing (browser)                        | a loop that changes the page and then reads a size or position, so the browser lays the page out each time                                 | read everything first, then write                                                               |
| Render storm (browser)                            | one change draws a whole list or page again; a new object or function passed down on every render                                          | keep state near its use, stable values, draw only the visible rows                              |

## Query, filter and ingest shortcuts

1. **Auto-detected data and partition capability shortcuts.** Look for zero-config
   build-time summaries stored per segment or partition—numeric, date or ID
   `min..=max` bounds, `single_value` markers for constant filter columns,
   ASCII/script/accent flags, populated-field masks and max multiplicity
   (`max_tf == 1`). Keep summaries strictly over-approximating and
   snapshot-consistent with what queries read: treat missing legacy metadata as
   unknown (disabling shortcuts rather than defaulting to `0`/`false`), let live
   writes only widen bounds, clear `single_value` on a second distinct value,
   set existential flags and raise `max_tf`, and never shrink bounds or clear
   existential flags on deletes until a merge recomputes them. Use them to skip
   whole partitions or skip loading secondary filter bitmaps in `O(1)` when a
   predicate resolves to 0% or 100%, and to specialize the hottest inner loops.
2. **Outer-scope pushdown and remainder short-circuiting into `OR`/`any` branches.**
   When an `OR` or `any` filter runs under an outer `AND` or candidate scope
   `acc`, thread `remaining = acc - group_hits` into each branch (unlocking
   sparse doc-by-doc or span pruning as hits accumulate) and short-circuit
   immediately when `remaining` becomes empty. Keep unscoped match-all `OR`
   results separate from scoped evaluations so a scope-narrowed result never
   pollutes a shared filter cache.
3. **Lazy pre-resolution of large ID inclusion/exclusion sets and filter-cache protection.**
   Defer resolving large external ID lists to internal ordinals until after
   confirming candidate postings exist, then reuse the resolved set across
   prefix or multi-term probes within the same request. Check sortedness once
   per request and clip against each partition's `[min_id, max_id]` bounds
   before scanning. Skip inserting ephemeral large ID lists (for example `> 64`
   IDs) into bounded FIFO or LRU filter caches so one-off list queries do not
   evict reusable low-cardinality filters.
4. **Streaming chunked array imports with a private `0o600` snapshot spool.**
   Stream large JSON, NDJSON or CSV array imports in bounded chunks instead of
   materializing every parsed struct in one `Vec`. When whole-file
   pre-validation atomicity is required before mutating live state (and the
   input cannot be safely re-read), spill validated chunks into a private
   `0o600` temporary snapshot spool on disk, then commit or unlink on success,
   error or cancellation instead of holding the full parsed dataset in RAM.
5. **Sound-superset SQL predicate pushdown.** When an authoritative
   application-level post-filter already enforces exact collation, normalization
   or type semantics, push provably sound typed SQL superset predicates (such as
   `=` or `IN` on indexed scalar columns) so database indexes fire and wire
   transfer drops 10× to 100× with zero false negatives. Verify equivalence
   against the unpushed path across `NULL`, type coercions and case or Unicode
   collation edge cases before shipping.
6. **Per-block zonemaps and sparse marks.** Segment-level summaries skip whole
   segments; per-block `min..=max` marks with sparse entries (offset, count)
   in the segment header skip individual blocks before decompressing them,
   which pays on selective or range probes over large segments. It adds little
   where an index already narrows the probe to one list, so measure both
   before paying the header cost.
7. **Partitioned bloom filters, loaded on demand.** Keep bloom filters per
   partition or block and load only the partition a probe needs; never
   materialize a full filter in memory for one lookup. Partitioning also lets
   a filter be rebuilt or widened per partition as that partition grows.

## Memory

1. **Reconcile live data with the process.** At one moment, add up what the program
   allocated and still uses, and compare it with the process's anonymous resident
   memory. Count mapped files and capacity that is reserved but not yet touched
   apart. Assign the rest to its owner: freed memory the allocator or its threads
   keep, fragmentation, the runtime's heap, stacks. Vary the number of worker
   threads to estimate their effect, and record what stays unexplained. Do this
   before you change a data layout.
2. **Find what exists at the same time at the peak.** Record the high-water mark
   through the merges, flushes and collections that the work starts, not only until
   the last request returns. Name the copies, generations and queues alive at
   that moment, then shorten or stagger them.
3. **Count allocations for each result, apart from what survives.** One set of
   buffers for each item, where a group of items could share one, costs time and
   memory at once. In a garbage-collected runtime, check how long encoded text
   and other short-lived objects stay, on every runtime you support.
4. **Prove that a borrow borrows.** Follow a value through deserializers, adapters
   and language bindings; a field declared as borrowed or zero-copy can still be
   copied. Measure what the copy costs before you add code to avoid it.
5. **Sweep thresholds and thread counts.** Measure on both sides of every flush,
   merge and collection threshold and at two or more data sizes. A smaller buffer
   can start a merge sooner, and giving memory back too often can raise the peak.
6. **Look for limits that count only bytes.** Each record also needs memory of its
   own, so a batch limited by bytes has no real limit when records are tiny. Test
   with millions of them, and with the same record over and over. Limit records and
   bytes, drop what a later record replaces before the buffer grows, and keep only
   the fields that the next step reads. One import went from 729 to 55 MiB this
   way, in half the time.
7. **Pin readers to a generation.** Give each reader an immutable snapshot or
   generation to read from, so background merges and compaction never stall
   or mutate what it sees; reclaim an old generation only when its last pinned
   reader lets go. Count pinned generations in the peak: a long-lived reader
   can pin the very copies a merge is trying to retire.

## Disk

1. **Account for every stored byte.** Compare the user's data with the blocks on
   disk by component: indexes, second copies, logs, old generations, deleted
   records, padding, many small files, temporary files. Test removing the largest
   first, and store repeated keys and small numbers compactly before you tune
   compression. Compress in blocks where a reader needs only a part. Size every
   part before optimizing any of it, optimize the largest part first, and leave
   small parts alone however poor their ratio looks.
2. **Record the peak, not only the size at rest.** Rebuilds, migrations and
   compaction hold the old and the new copy together.
3. **Compare bytes written with bytes changed,** later maintenance included, and
   count durable flushes apart. Write only what changed, and group commits
   without weakening what a caller was promised.
4. **Compare bytes read with bytes used,** with a cold and a warm cache. Read fewer
   columns or records, and put what is read together next to each other.
5. **Pick each block's codec, and size blocks on two axes.** Estimate encoded
   size under the codecs already available, store the smallest, and tag the
   block with its codec and capability bits, so homogeneous blocks never pay
   heterogeneous-feature costs. Widen the tag only when the measured saving
   justifies the format bytes. Choose block size by measuring disk bytes and
   access-path cost (bytes read and decompressed per probe) as separate rows,
   not disk alone.
6. **Trigger maintenance on live ratio, and budget its I/O.** Merge, compact
   or defragment when dead or tombstoned density crosses a measured threshold,
   not on a fixed schedule or size alone, so delete-heavy data is reclaimed
   promptly and clean data is left alone. Cap maintenance bandwidth and
   concurrency so background work cannot spend the foreground's latency
   budget; defer or shed maintenance instead of letting query tails pay for it.
7. **Separate values from handles where values are large.** When maintenance
   rewrites large values repeatedly, store values apart from small handles and
   let merges move only handles, cutting write amplification. Prototype the
   layout and measure the rewrite saved before committing a format to it;
   small values stay inline.
8. **Publish generations redundantly, hash-chained.** Where a manifest or
   directory publishes generations atomically, keep redundant generations and
   chain each one's hash to its predecessor, so a torn or corrupt newest
   generation falls back to the newest valid chain tip.

Say whether a figure is what the program asked for or what reached the device. Give
absolute bytes when nothing was changed or used, since a ratio has no meaning then.

## Data transfer

1. **Follow one result across every hop.** Record useful bytes, encoded bytes and
   compressed bytes in both directions, with headers, retries and traffic between
   your own services. Rank by bytes for each result times how often it is asked.
2. **Find what the receiver throws away.** Compare the fields, rows and repeated
   snapshots sent with those read. Select, filter or total at the sender, and send
   changes instead of full state.
3. **Measure a session, not one request.** Count unchanged bytes that are sent
   again on reuse, after a deploy and after a cache expires.
4. **Compare encodings on your own payloads,** small and large apart: compressed
   size, time to encode and decode, and memory. What is smaller before compression
   can be larger after it.

## Transport and communication

1. **Draw the chain for one result.** Count calls and, apart from them, the round
   trips that must wait for each other. Batch, combine or move the work next to
   the data. Measure with realistic latency, since a local test hides it.
2. **Count crossings between processes and languages:** calls, copies,
   serializations and wake-ups for each result. Pass a batch or a shared buffer
   where a call is made for each item.
3. **Separate setting up a connection from using it.** Count new connections,
   handshakes and waits for a free one before you change the protocol.
4. **Look for work nobody waits for:** retries, duplicate requests in flight,
   queues without a limit and work that goes on after the caller has left.

## Builds

1. **Time three builds apart, for development and for release:** from an empty
   output folder, with nothing changed, and after a change to one often-edited
   file. Say whether shared caches were warm and what else the machine did.
2. **Find the critical path.** From the tool's own timing report, see which steps
   run alone, which wait, and whether one compile, link, bundle or packaging step
   decides the end.
3. **Explain everything that runs again** after no change and after one change:
   timestamps, generated files, environment values, wide dependencies, cache keys
   that differ each time, and the same code compiled again for another target,
   profile, test program, container layer or continuous-integration job.
4. **Measure the build's own peak memory over all its processes,** and its CPU
   time. Tune the number of jobs together with each compiler's own threads, for
   the machine as it is shared and not for an idle one.
5. **List output and cache folders by owner and age.** Check that a cache saves
   more than it costs to look up, restore and upload, and that something limits
   its growth.
6. **Give each profile one job.** The development build is for fast feedback; the
   release build keeps the speed, size and checks of the product. Take product
   figures only from the release build, and never beside a compile.
7. **Run CI the way CI runs it, before pushing.** When the repository names its
   CI invocation, run that exact command locally first, with the same process
   isolation and optimization level, so a green local run means the same thing
   CI will see. For synchronous contracts, assert the effect immediately in the
   test and drive the trigger yourself; a polling loop with a deadline masks a
   trigger that never fires. Regenerate vendored edits into their patch file
   rather than editing vendored copies in place, so the patch stays
   reproducible.
8. **Audit workflow triggers and stress-harness portability.** A job gated off
   `pull_request` never surfaces platform failures on the pull request where
   the change is reviewed; verify a platform-specific job runs on the reviewed
   event. Keep stress and load harnesses portable: probe CPU sets before
   pinning, stay safe under older shells (for example `bash` 3.2 empty-array
   expansion), and pass harness flags after `--` so argument parsing cannot
   reinterpret them.

Settings of one compiler or bundler belong to its own skill or reference, such as
`hr-rust` or [web delivery and toolchain](web-delivery-and-tooling.md).
