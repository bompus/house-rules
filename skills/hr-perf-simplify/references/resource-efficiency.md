# Resource efficiency

Disclosed reference for [`hr-perf-simplify`](../SKILL.md) Section 1 and Track 1. Read the
section of each resource the codebase uses, before proposing a fix for it, and
[Repeated scans](#repeated-scans) when time grows faster than the input.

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
5. **Prove that the answers did not change.** Test each new lookup against the scan
   it replaces, including which match wins when several fit, and compare the full
   output on real projects. Keep the plain scan for inputs so small that building
   the index costs more than it saves, and measure where that is.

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

## Disk

1. **Account for every stored byte.** Compare the user's data with the blocks on
   disk by component: indexes, second copies, logs, old generations, deleted
   records, padding, many small files, temporary files. Test removing the largest
   first, and store repeated keys and small numbers compactly before you tune
   compression. Compress in blocks where a reader needs only a part.
2. **Record the peak, not only the size at rest.** Rebuilds, migrations and
   compaction hold the old and the new copy together.
3. **Compare bytes written with bytes changed,** later maintenance included, and
   count durable flushes apart. Write only what changed, and group commits
   without weakening what a caller was promised.
4. **Compare bytes read with bytes used,** with a cold and a warm cache. Read fewer
   columns or records, and put what is read together next to each other.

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

Settings of one compiler or bundler belong to its own skill or reference, such as
`hr-rust` or [web delivery and toolchain](web-delivery-and-tooling.md).
