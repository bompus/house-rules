# Evidence behind the checklist

Measured on Linux, WSL and Windows hosts between 2026-09-01 and 2026-10-14.
Three rows were measured again on 2026-11-12; [Rerun on Node 26.13.1](#rerun-on-node-26131)
gives those figures and how the runs differ from the first ones.

[Reconstruction on Node 26.14.0, Node 24.23.0 and Bun 1.4.5](#reconstruction-on-node-26140-node-24230-and-bun-145)
rebuilds the driver, covering-index and full-text shapes on synthetic data and
measures old and new runtimes with one harness.
[Rerun on Bun 1.5.0, Node 24.24.0 and Node 26.15.1](#rerun-on-bun-150-node-24240-and-node-26151)
measures those shapes again with a rebuilt harness, with Bun 1.4.5 and the earlier
Node releases as controls.

Every figure names its workload and its count where the source recorded them.
Rates per second for single queries, rows and commits are computed from the measured
times, one operation at a time; they are not load tests.
[Tested versions](#tested-versions) lists the SQLite, driver, runtime and operating
system versions recovered from the records of each measurement. Where a version
could not be recovered, the table says "Not recorded".
**M** means measured here, **D** means read from the SQLite documentation,
**U** means unconfirmed. Treat a figure as one workload's result, not a
benchmark.

## Measured findings

| Setting or pattern                                  | Result                                                                                                                                                                                                                                                                                                            | Workload and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Missing planner statistics                          | One query 10.3 to 12.5 ms became under 0.01 ms after `PRAGMA optimize` (about 1,400 to 1,700 times as fast). Rerun: [Node 26.13.1](#rerun-on-node-26131)                                                                                                                                                          | Two 15 GB copies of an application database, one cold run each. First copy: median of 5 processes by 20 passes, 15 of 183 query plans changed, first optimize 72.3 s, repeats 0.5 to 1.2 s. Second copy: 80.5 s with the cache dropped. During a cold run 1,598 of 1,602 writer probes with `busy_timeout` 0 failed and all reads succeeded                                                                                                                                                                  |
| `synchronous` FULL to NORMAL (microbenchmark)       | About 855 to 74,600 commits per second, one at a time (87 times as fast). Rerun: [Node 26.13.1](#rerun-on-node-26131)                                                                                                                                                                                             | 1,000 commits per run of one 3,000-character row plus one index, 5 runs per arm alternating, each in a fresh process and database on the live database's disk. Taken while online `discard` was mounted, so the FULL figure includes those stalls and was not re-measured after remounting                                                                                                                                                                                                                   |
| `synchronous` FULL to NORMAL (application write)    | 1.81 to 0.43 ms per event write (4.2 times as fast), p99 29% worse; 318 to 18 added `fsync` calls per 300 writes; end-to-end median 4.18 to 2.93 ms (30% lower), p95 unchanged                                                                                                                                    | 4 to 8 runs, synthetic load; the `fsync` counts are one `strace` count each. A review panel found that effects outside the file do not roll back, so after an operating-system crash a retry could run an effect again, and nothing shown made them idempotent. The author had not checked                                                                                                                                                                                                                   |
| `synchronous` NORMAL on a small local message store | Message send 3.09 to 0.52 ms; p99 about 5 ms unchanged. Rerun: [Bun 1.5.0](#message-store-synchronous-full-and-normal-on-bun-150)                                                                                                                                                                                 | 3 interleaved rounds. NORMAL was chosen over a keep-FULL recommendation                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `temp_store=MEMORY`, `mmap_size=256MB`              | No difference beyond noise                                                                                                                                                                                                                                                                                        | 3 rounds by 4 arms on a 560 KB database. Not adopted. Untested on large databases                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Online `discard` on ext4                            | Main-thread disk wait 26.8% and 16.8% became 0.6% and 0.8%; waits of 1 s or more went from 17 and 4 to 0 and 0                                                                                                                                                                                                    | Two 240 s samples per arm and a 158 minute follow-up with 0 stalls. 2.4 TiB was discarded in about 2,290 s. Lowering the kernel's dirty-page limits did not help and was reverted. The remedy chosen was `nodiscard` plus a weekly `fstrim`                                                                                                                                                                                                                                                                  |
| Two SQLite builds in one process                    | Committed rows reappeared and the WAL index's `mxFrame` regressed mid-run, then SIGBUS                                                                                                                                                                                                                            | A runtime's built-in SQLite and a native module's bundled SQLite (a separate compilation) on one live WAL, in one process. About a third of runs on one corpus failed; sequential runs were clean 3 of 3 and pool-only runs were clean. Failures reproduced with checkpoints suppressed and with worker recycling off. Giving workers a checkpointed copy still produced one SIGBUS in five runs until connections were closed deterministically. The lock-registry mechanism is asserted from this evidence |
| `TRUNCATE` checkpoint racing a WAL backfill         | About one run in three was much slower than the rest; after the fix 8 of 8 runs were normal. Timings omitted: tested versions not recorded                                                                                                                                                                        | A `TRUNCATE` checkpoint with a 2 s busy timeout lost to the WAL valve's backfill of a 420 MB WAL and the resolver pool was dropped. The fix drains the valve first and accepts a complete `PASSIVE` backfill when `TRUNCATE` is still busy (an idle reader's WAL mark also blocks it), since a copy only needs every frame in the database file                                                                                                                                                              |
| Zero or late `busy_timeout`                         | Two documented failures: a server's first start (`journal_mode` ran with no wait) and a small probe program (`busy_timeout` 0)                                                                                                                                                                                    | Server start: a test whose child held an exclusive lock for 300 ms failed in 5 ms with `journal_mode` first and passed with `busy_timeout` first. Probe program: both starters failed with `SQLITE_BUSY` at 0; changing it to 250 ms passed five consecutive two-order runs. Other incidents were reported in transcripts and are not in the records. Two call sites in that server still use 0 with no comment; one fails with an ownership message                                                         |
| Fresh-file WAL conversion                           | 105 of 120 concurrent runs failed before a pull request's concurrency fixes and 11 of 120 at its head; every remaining failure was `PRAGMA journal_mode=WAL`. Retrying on `database is locked` and `disk I/O error`: 0 of 480 against 22 of 300 for the head                                                      | Windows host, several processes opening a new file together; three arms round-robined over 300 runs, then two samples. Ignoring the failure did not work: the failed connection broke later statements                                                                                                                                                                                                                                                                                                       |
| FTS5 delete by an unindexed column                  | Refresh logical reads 79.9 to 18.2 MiB                                                                                                                                                                                                                                                                            | Session-search index; the change deleted through an indexed source-to-rowid map instead of an unindexed column. The wall-clock gap on refresh was inconclusive. A service reached its 1,500 MiB cgroup cap at 1,492 MiB of file cache and 15 MiB resident; the cause of the kill is unresolved                                                                                                                                                                                                               |
| FTS5 hit and context lookups                        | 18 native hit and context calls 5,741.6 to 133.6 ms (43 times); logical reads 21,902.88 to 118.52 MiB                                                                                                                                                                                                             | The same index after a later change: indexed source rowids and bounded rowid lookups for reads, with a context join order that no longer scans FTS metadata. Confirmation wall-time variation 0.77% and 1.92%; 144 outputs hash-matched                                                                                                                                                                                                                                                                      |
| Covering index and rank-first FTS                   | `LIKE` 7 to 10 ms became 1 to 2.4 ms; rank-first FTS 84 to 37 ms                                                                                                                                                                                                                                                  | Code-search explore calls, output byte-identical. 80 to 92% of call time was inside SQLite. A separate change that passed an edge kind to the query and cached a name list cut rows read in 12 explores from 1.38 million to 313 thousand                                                                                                                                                                                                                                                                    |
| Driver swap                                         | No clear difference between three drivers: 1,330 to 1,810 ms across them                                                                                                                                                                                                                                          | A 500,000-edge indexing workload: better-sqlite3 about 1,400 ms, bun:sqlite about 1,500 ms, node:sqlite 1,330 to 1,810 ms. An isolated in-memory insert arm: node:sqlite and bun:sqlite about 2 million rows per second, better-sqlite3 about 1.8 times slower. On the explore read path better-sqlite3 was 0.8% faster and both Bun drivers 8% to 11% slower than Node                                                                                                                                      |
| Micro-win that did not transfer                     | Foreign keys off ran 7.6 times faster alone and 32.9 to 32.8 s in the real loop                                                                                                                                                                                                                                   | One indexing workload                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Live-database copy                                  | `sqlite3 .backup` restarted until stopped after reading 2.8 TB; `VACUUM INTO` took 54 s for 14 GB; driver `backup()` took 36.4 s for 15.2 GB. Rerun: [Node 26.13.1](#rerun-on-node-26131)                                                                                                                         | One sample each. Copying the files while a transaction is active can capture old and new content together (SQLite documentation). A restic restore of three live databases (14.6 GiB) with their WAL files passed `quick_check` and `integrity_check` in one drill                                                                                                                                                                                                                                           |
| Polling a live database                             | Per-query page reads fell when the filter was made once per row. Figures omitted: tested versions not recorded                                                                                                                                                                                                    | The cut in rescans by checking `PRAGMA data_version` first is modeled, not measured on the deployed service                                                                                                                                                                                                                                                                                                                                                                                                  |
| Big database boot                                   | Booting with the database took several times longer than with an empty one. Figures omitted: tested versions not recorded                                                                                                                                                                                         | 14 GB database, 6 runs per arm. The default `cache_size`, `mmap_size` 0 and no `synchronous` setting were read from the code; the boot cost's cause is unproven                                                                                                                                                                                                                                                                                                                                              |
| Reads on a worker connection                        | Longest event-loop stall median 165 ms (97 to 308) became 2.5 ms (2 to 4); wall time 165 and 157 ms, no clear change                                                                                                                                                                                              | Text search over 86,163 messages in a WAL file, 12 runs per arm at `nice -n 10`, 2 ms timer probe. One workload; no test in this repository covers it; item 23 of `SKILL.md` gives the proof to run                                                                                                                                                                                                                                                                                                          |
| Text ids replaced by row numbers                    | Table of unresolved references with its indexes 841 to 287 MB; table of links with its indexes 747 to 270 MB; whole file 2,443 to 1,889 to 1,412 MB. First change: full index 65.9 to 61.2 s, one-file update level. Both: graph search 1,127 to 930 ms, or 1,780 ms when the new build reads an unconverted file | Code index of 30,843 TypeScript files, 1.8 million references and 1.55 million links. Index 3 rounds, update 5 rounds, search 15 runs per arm. Same rows by hash. Converting in place took about 10 s and 5 s; the file does not shrink, later writes reuse the space                                                                                                                                                                                                                                        |
| Redundant indexes dropped                           | Files 6.8% to 8.1% smaller; 184 MiB freed in a 2.6 GB file                                                                                                                                                                                                                                                        | Four projects. Two indexes were the leading part of another; the third became a partial index on the pending rows. Same rows; one query that named a dropped index with `INDEXED BY` needed an explicit order                                                                                                                                                                                                                                                                                                |
| zstd with a dictionary for text columns             | About 4% of the file                                                                                                                                                                                                                                                                                              | The 1.4 GB code index above: 119 MB of text in short rows. Estimated from the columns, not built                                                                                                                                                                                                                                                                                                                                                                                                             |
| Virtual table that decodes a row once               | All columns of one row, 64 / 128 / 256 / 512 columns: 1.36 / 4.80 / 17.39 / 66.09 to 0.40 / 0.93 / 1.90 / 3.94 million processor instructions; one column 0.035 / 0.052 / 0.083 / 0.144 to 0.033 / 0.049 / 0.075 / 0.127. With 10 to 30 columns, all 22 to 55% fewer                                              | One row of a search engine's virtual table, a made-up record, returned values checked. Instructions, not time; no plain table measured                                                                                                                                                                                                                                                                                                                                                                       |
| WAL on `/mnt/<drive>` under WSL                     | A database on `/mnt/<drive>` failed with `disk I/O error`                                                                                                                                                                                                                                                         | WSL. The cause was not isolated; a `-shm` locking cause was suspected and not confirmed. A separate failure reading Windows-side databases from WSL Python was not diagnosed, while a native read-only open succeeded                                                                                                                                                                                                                                                                                        |

## Tested versions

Recovered from the records of each measurement session. A version counts
only when the record of that session states it. "Not recorded" means the records
do not state it, so treat that row as a historical result whose versions are
unknown.

| Setting or pattern                                  | Versions and environment                                                                                                                                                           | Notes                                                                                                                                                                                        |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing planner statistics                          | Node 26.11.1 with its bundled SQLite 3.53.4 (`node:sqlite`); Linux x86-64 under WSL2; 2026-10-11                                                                                   | Filesystem of the copies not recorded                                                                                                                                                        |
| `synchronous` FULL to NORMAL (microbenchmark)       | Node's bundled SQLite 3.53.4, WAL mode; local ext4 disk under WSL2; 2026-10-10                                                                                                     | Node patch version not recorded                                                                                                                                                              |
| `synchronous` FULL to NORMAL (application write)    | ext4 disk under WSL2; about 2026-10-10                                                                                                                                             | SQLite and runtime versions not recorded                                                                                                                                                     |
| `synchronous` NORMAL on a small local message store | Bun 1.4.2 with `bun:sqlite`; 2026-09-28                                                                                                                                            | Bun version is from the plan that records the run, not printed with the measurement. SQLite version not recorded. Rerun on Bun 1.4.5 and 1.5.0 with SQLite 3.54.1, native Linux, 2026-12-19. |
| `temp_store=MEMORY`, `mmap_size=256MB`              | Same as the row above                                                                                                                                                              | Same limits                                                                                                                                                                                  |
| Online `discard` on ext4                            | ext4 root filesystem under WSL2; 2026-10-11 and 2026-10-12                                                                                                                         | The measured wait is disk time, not SQLite time, so no SQLite version applies                                                                                                                |
| Two SQLite builds in one process                    | `node:sqlite` with SQLite 3.53.4; a Rust binding (rusqlite 0.40.2) bundling SQLite 3.53.x; Bun 1.4.2 and Node 26.8.2 were both used in the investigation; 2026-09-15 to 2026-09-16 | Which runtime ran the failing corpus runs, and the bundled SQLite patch digits, are not recorded                                                                                             |
| `TRUNCATE` checkpoint racing a WAL backfill         | Not recorded                                                                                                                                                                       |                                                                                                                                                                                              |
| Zero or late `busy_timeout`                         | Not recorded                                                                                                                                                                       |                                                                                                                                                                                              |
| Fresh-file WAL conversion                           | Windows 11; Bun 1.4.2 running a `node:sqlite` shim; 2026-09-06                                                                                                                     | SQLite version not recorded                                                                                                                                                                  |
| FTS5 delete by an unindexed column                  | Not recorded                                                                                                                                                                       | A later assessment of the same work reports SQLite 3.46.1; the measurement receipt does not state it                                                                                         |
| FTS5 hit and context lookups                        | Not recorded                                                                                                                                                                       | The measurement receipt does not state the SQLite version; the index is the one in the row above                                                                                             |
| Covering index and rank-first FTS                   | Node 24.21.0 with SQLite 3.53.4 and Bun 1.4.2 with SQLite 3.53.2; 2026-09-27 to 2026-10-03                                                                                         | Versions are for the benchmark campaign; the figures were not matched to one run                                                                                                             |
| Driver swap                                         | Indexing arms: Bun 1.4.2, Node 26.8.2, SQLite 3.53.4 for `node:sqlite`; 2026-09-16. Explore arms: Node 24.21.0, SQLite 3.53.2 for `bun:sqlite` and 3.53.4 for the others           | `better-sqlite3` package version not recorded                                                                                                                                                |
| Micro-win that did not transfer                     | Same session as the indexing arms of the row above; 2026-09-16                                                                                                                     | Runtime of the loop run not printed separately                                                                                                                                               |
| Driver reconstruction                               | Node 24.21.0 and 26.8.2 (SQLite 3.53.4) and Bun 1.4.2 (3.53.2) as controls; Node 24.23.0, Node 26.14.0 and Bun 1.4.5 (3.54.1); better-sqlite3 13.2.0 (3.54.1); 2026-12-01          | Synthetic data on native Linux; see the reconstruction section                                                                                                                               |
| Text ids replaced by row numbers                    | Node 24.24.0 with SQLite 3.54.1, native Linux; 2026-12-25                                                                                                                          |                                                                                                                                                                                              |
| Redundant indexes dropped                           | Node 24.24.0 with SQLite 3.54.1, native Linux; 2026-12-24                                                                                                                          |                                                                                                                                                                                              |
| zstd with a dictionary for text columns             | Same as the first of these three rows                                                                                                                                              |                                                                                                                                                                                              |
| Virtual table that decodes a row once               | Python 3.14.4 with SQLite 3.46.1, native Linux; 2026-12-28                                                                                                                         | Versions read from the same interpreter on the same day                                                                                                                                      |
| Rerun on Bun 1.5.0                                  | Bun 1.4.5 and 1.5.0; Node 24.23.0, 24.24.0, 26.14.0 and 26.15.1; all SQLite 3.54.1 with one source id; better-sqlite3 13.2.0 (3.54.1); 2026-12-19                                  | Synthetic data on native Linux; see the Bun 1.5.0 section                                                                                                                                    |
| Live-database copy                                  | `backup()`: Node 26.11.1, SQLite 3.53.4; 2026-10-11                                                                                                                                | Versions of `VACUUM INTO` and the `sqlite3` shell not recorded                                                                                                                               |
| Polling a live database                             | Not recorded                                                                                                                                                                       |                                                                                                                                                                                              |
| Big database boot                                   | Not recorded                                                                                                                                                                       |                                                                                                                                                                                              |
| Reads on a worker connection                        | Not recorded                                                                                                                                                                       | Other runs of the same campaign used Node 26.11.1 on Linux under WSL2; the record does not tie that to this run. SQLite version not recorded                                                 |
| WAL on `/mnt/<drive>` under WSL                     | Not recorded                                                                                                                                                                       |                                                                                                                                                                                              |

## Rerun on Node 26.13.1

Three rows above were measured again on 2026-11-12 with Node 26.13.1, whose bundled
SQLite is 3.54.1 (read with `select sqlite_version()` in every run). The first runs
were on Linux under WSL2 (ext4 on a virtual disk). Where the records state them, they used
Node 26.11.1 and SQLite 3.53.4 (planner statistics and `backup()`); the Node patch version
of the first synchronous run and the versions of the first `VACUUM INTO` run, made in the
`sqlite3` shell, were not recorded. The first planner run used a 15.2 GB copy of an
application database, made by the first `backup()`; the first `VACUUM INTO` copied that
application's live file (14 GB); the first synchronous run used a fresh benchmark
database.

The rerun was on native Linux (xfs on an NVMe disk): the planner on a
`backup()` copy of the live file of the same application (13.9 GB), both copy arms on
the live file with a writer running, and the synchronous run on a fresh benchmark
database on the live file's disk.

Host, disk, file system and data all changed with the versions, so a gap between a first
figure and a rerun figure cannot be assigned to Node or SQLite. No run on Node 26.11.1
was made on the new host. Hyperfine 2.0.0 timed whole commands and
Tinybench 6.2.2 timed operations. Variation is (maximum minus minimum) over the median
of the runs, and above 25% counts as flagged. **M** applies to every figure below.

| Row                                           | First run                                                                                                                | Rerun on Node 26.13.1                                                                                                                                                                                                                                                                                                                        | Reading                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Missing planner statistics                    | One query 10.3 to 12.5 ms on the three largest threads, under 0.01 ms after `PRAGMA optimize`; first optimize 72 to 80 s | The same query text on the three largest threads and one of 40 nodes: 20.4, 6.7, 8.3 and 0.010 ms with no statistics, 0.006 ms on all four after `PRAGMA optimize` (130 rows in `sqlite_stat1`). Median of 5 fresh processes per cell, variation 1% to 5%. First `PRAGMA optimize` with the copy's file cache dropped: 9.57, 9.38 and 9.40 s | Statistics made the query faster on all four threads, with the same row and row hash in every process. Whether 3.54.1 changed the no-statistics time is untested. The plan changed from a search by thread index to a search by primary key                                                                                             |
| `synchronous` FULL to NORMAL (microbenchmark) | About 855 to 74,600 commits per second, one at a time                                                                    | 8,370 commits per second (range 8,310 to 8,410, variation 1.2%) to 63,100 (61,300 to 64,000, 4.3%), one at a time; the slowest 1% of batches ran at 7,600 to 8,200 and 53,000 to 59,000                                                                                                                                                      | NORMAL is still about 7.5 times as fast, not 87 times (this phase was rejected by the observer, see Admission below, so read the ratio as indicative): FULL is about 10 times as fast on this disk and NORMAL takes 18% longer per commit, which is inside the flag and not attributable to a version. The disk is the likely cause (U) |
| Live-database copy                            | `VACUUM INTO` 54 s for 14 GB (the `sqlite3` shell); driver `backup()` 36.4 s for 15.2 GB; one sample each                | `backup()` 5.03, 5.17 and 5.27 s (variation 4.6%); `VACUUM INTO` 6.80, 6.89 and 6.93 s (1.9%); both through `node:sqlite` from a read-only connection to the live file; peak resident memory 59 MB                                                                                                                                           | `VACUUM INTO` took about 1.3 times as long as `backup()` (first run about 1.5 times); this phase was rejected by the observer (see Admission below), so read the ratio as indicative. Times fall with the disk and a warm file cache (U)                                                                                                |

Workloads, in the order of the table:

- **Planner.** The old turn-start node query of the application, a reused prepared
  statement on a read-only connection to a `backup()` copy of the live file, with
  statistics deleted from the copy for the first arm. Each cell is the median of 5
  fresh processes (Tinybench, 300 ms after 100 ms of warmup). The threads were the
  three with the most nodes (44,057, 16,831 and 14,916) and one with 40, each with its
  last run by run id. The first run's plan used `orchestration_v2_projection_nodes_thread_run_idx`;
  the no-statistics plan now uses `orchestration_v2_projection_nodes_settled_leaf_idx`,
  so the application's schema differs from the first run's. The live file has an
  empty `sqlite_stat1`. SQLite 3.54.1 has a reported regression in which a query with
  many common table expressions fails the expression-depth check (workerd pull request
  8347); this query has no such expression, so the row does not test it.
- **Synchronous.** Batches of 1,000 commits (`BEGIN IMMEDIATE`, one 3,000-character row
  and one index entry, `COMMIT`) in WAL mode, on the disk that holds the live file. One
  fresh process and database per run, one warmup batch and 10 timed batches, 5 runs per
  arm, alternating. The commit rate is 1,000 commits divided by the batch time; the figure
  is the median of the run medians. Tinybench reports batch statistics, so the slowest 1%
  is of whole batches, not of single commits.
- **Copy.** Whole commands, 3 rounds with the order alternating, one run per arm per
  round, each output deleted after its run. `backup()` ran in one step. The file cache
  was not dropped, so after the first read the source came from memory (770 KB read from
  disk in the last attempt). The `backup()` copy made for the planner row passed
  `quick_check`; the timed outputs were deleted after each run and not checked.

Admission: each phase ran under the host benchmark lock, in its own cgroup, with the
continuous observer. The planner arms passed. The synchronous and copy phases and the cold
optimize were rejected by the observer only for the workload's own I/O pressure; the ratios drawn from them are indicative, not admitted measurements, (385, 123
and 647 ms of full stall in an interval, against 100 ms; the host's was no higher than the
workload's), which a unit made of fsyncs or a 14 GB write produces by itself. Two earlier
attempts, rejected for 54 MB of host swap-out (copy) and 13.8 ms of host memory pressure
(first optimize), were rerun and their receipts kept.

## Reconstruction on Node 26.14.0, Node 24.23.0 and Bun 1.4.5

The first driver, covering-index and full-text measurements ran on a code-search
index whose database, queries, build and driver switch were not kept (the switch
was never merged), so they cannot be run again. On 2026-12-01 the documented shapes
were rebuilt on seeded synthetic data and run with one harness on the old runtimes
(Node 24.21.0, Node 26.8.2, Bun 1.4.2, unpacked from the official release archives
with their SHA-256 sums checked, as controls) and on the new ones as installed (Node
24.23.0, Node 26.14.0, Bun 1.4.5). The figures below do not replace the first ones and
cannot be compared with them; the rows above stay as they were. **M** applies to every
figure below.

The runtimes' SQLite builds, read with `select sqlite_version()` and
`sqlite_source_id()`: Node 24.21.0 and 26.8.2 3.53.4, Bun 1.4.2 3.53.2, and Node 24.23.0,
Node 26.14.0 and Bun 1.4.5 3.54.1 (the same source id, 2026-10-16). better-sqlite3 13.2.0
bundles its own 3.54.1 on every runtime, so its figures are a control for the runtime.

Workloads. Native Linux, xfs on an NVMe disk, Tinybench 6.2.2. Five fresh processes per
cell, the six runtimes in a rotated order in each of five rounds. The file insert wrote
500,000 rows into a WAL database (`synchronous=NORMAL`, two secondary indexes, 5,000-row
transactions, a fresh database per iteration; 1 warmup and 5 timed iterations). The
in-memory insert wrote 500,000 rows into a temporary table of a `:memory:` database in one
transaction.

The read arms ran on 200,000 nodes and 800,000 edges after `ANALYZE`, each
a round of 8 fixed questions (Tinybench, 300 ms after 100 ms of warmup): a
case-insensitive prefix `LIKE` with `ORDER BY id LIMIT 50` before and after
`CREATE INDEX` on `(name, kind, id)` (the plan then reads the covering index), an FTS5
external-content search joined to the table first or after a `rank`-ordered subquery,
a recursive common table expression (CTE) to depth 4, a CTE read three times, and a
count of edges by kind per source.

The output digest of every arm was equal across all
drivers, runtimes and rounds, and the two `LIKE` arms (without and with the covering
index) had the same digest. The two FTS arms did not: they return different rows
(join first orders every match by kind and id and keeps 20; rank first keeps the
20 best by rank), so their times are not the cost of two ways to get the same hits. Each cell is the median of the five process medians;
variation is (maximum minus minimum) over the median, at most 19.5% (flagged above
25%). A difference counts when the ranges do not overlap and the medians differ by more
than 10%.

Median and (minimum-maximum) of the five process medians per runtime, with `node:sqlite` on Node and `bun:sqlite` on Bun:

| Arm                                 | Node 24.21.0              | Node 24.23.0              | Node 26.8.2               | Node 26.14.0              | Bun 1.4.2                 | Bun 1.4.5                 |
| ----------------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| File insert, 500,000 rows (ms)      | 2,359.5 (2,348.1-2,368.9) | 2,368.4 (2,332.4-2,436.5) | 2,413.0 (2,371.6-2,557.2) | 2,361.9 (2,346.8-2,438.2) | 2,328.7 (2,286.5-2,378.2) | 2,301.7 (2,271.4-2,328.8) |
| In-memory insert, 500,000 rows (ms) | 107.2 (102.1-107.9)       | 99.8 (99.4-101.7)         | 111.7 (109.9-116.5)       | 107.3 (105.1-108.6)       | 88.5 (87.5-90.2)          | 66.1 (65.0-66.6)          |
| `LIKE` round, no index (ms)         | 3.38 (3.31-3.48)          | 2.76 (2.75-2.78)          | 3.04 (3.01-3.04)          | 3.02 (3.01-3.03)          | 2.92 (2.91-2.92)          | 2.91 (2.89-2.92)          |
| `LIKE` round, covering index (ms)   | 0.37 (0.37-0.38)          | 0.33 (0.33-0.34)          | 0.34 (0.34-0.34)          | 0.36 (0.35-0.36)          | 0.33 (0.33-0.33)          | 0.29 (0.29-0.30)          |
| FTS5, join first (ms)               | 24.8 (24.7-25.6)          | 23.4 (23.3-24.0)          | 24.6 (24.5-25.1)          | 23.8 (23.7-24.1)          | 24.8 (24.6-24.9)          | 23.8 (23.6-23.8)          |
| FTS5, rank first (ms)               | 43.3 (43.3-43.4)          | 40.9 (40.7-41.2)          | 46.0 (45.8-46.1)          | 44.3 (44.2-45.3)          | 47.6 (47.1-47.8)          | 42.5 (42.4-42.6)          |
| Recursive CTE round (ms)            | 2.37 (2.35-2.37)          | 2.22 (2.21-2.29)          | 2.34 (2.34-2.36)          | 2.33 (2.30-2.41)          | 2.37 (2.36-2.37)          | 2.37 (2.36-2.44)          |

Tiny queries, in queries per second, one at a time (higher is better):

| Arm                   | Node 24.21.0              | Node 24.23.0              | Node 26.8.2               | Node 26.14.0              | Bun 1.4.2                 | Bun 1.4.5                 |
| --------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| CTE read three times  | 435,000 (435,000-440,000) | 104,000 (102,000-105,000) | 460,000 (457,000-462,000) | 473,000 (468,000-479,000) | 497,000 (494,000-500,000) | 114,000 (113,000-115,000) |
| Edge count per source | 650,000 (650,000-661,000) | 315,000 (311,000-317,000) | 727,000 (721,000-734,000) | 684,000 (678,000-684,000) | 909,000 (889,000-909,000) | 364,000 (354,000-369,000) |

Drivers on the new runtimes (file insert and in-memory insert, ms; same form):

| Driver and runtime             | File insert               | In-memory insert    |
| ------------------------------ | ------------------------- | ------------------- |
| `node:sqlite` on Node 24.23.0  | 2,368.4 (2,332.4-2,436.5) | 99.8 (99.4-101.7)   |
| better-sqlite3 on Node 24.23.0 | 1,901.1 (1,881.3-1,969.2) | 165.1 (162.3-165.8) |
| `node:sqlite` on Node 26.14.0  | 2,361.9 (2,346.8-2,438.2) | 107.3 (105.1-108.6) |
| better-sqlite3 on Node 26.14.0 | 1,899.2 (1,898.3-1,916.7) | 169.3 (166.4-199.4) |
| `bun:sqlite` on Bun 1.4.5      | 2,301.7 (2,271.4-2,328.8) | 66.1 (65.0-66.6)    |
| `node:sqlite` on Bun 1.4.5     | 2,335.2 (2,324.7-2,434.3) | 83.4 (83.1-86.3)    |
| better-sqlite3 on Bun 1.4.5    | 1,868.3 (1,862.7-1,877.8) | 144.9 (142.9-145.2) |

The Bun figures that the text cites for `node:sqlite` and better-sqlite3, in the same
form:

| Arm                                 | `node:sqlite` on Bun 1.4.2 | `node:sqlite` on Bun 1.4.5 | better-sqlite3 on Bun 1.4.2 | better-sqlite3 on Bun 1.4.5 |
| ----------------------------------- | -------------------------- | -------------------------- | --------------------------- | --------------------------- |
| In-memory insert, 500,000 rows (ms) | 110.2 (108.0-111.4)        | 83.4 (83.1-86.3)           | 143.6 (142.5-145.3)         | 144.9 (142.9-145.2)         |
| FTS5, rank first (ms)               | 49.6 (49.5-50.2)           | 42.6 (42.5-42.7)           | 38.5 (38.1-38.6)            | 38.6 (38.5-38.9)            |

Tiny queries, in queries per second, one at a time (higher is better):

| Arm                   | `node:sqlite` on Bun 1.4.2 | `node:sqlite` on Bun 1.4.5 | better-sqlite3 on Bun 1.4.2 | better-sqlite3 on Bun 1.4.5 |
| --------------------- | -------------------------- | -------------------------- | --------------------------- | --------------------------- |
| CTE read three times  | 402,000 (398,000-404,000)  | 114,000 (114,000-115,000)  | 88,800 (87,300-89,100)      | 89,500 (89,200-89,600)      |
| Edge count per source | 708,000 (702,000-714,000)  | 367,000 (365,000-367,000)  | 261,000 (256,000-262,000)   | 261,000 (259,000-264,000)   |

Reading:

- **SQLite 3.54.1 and CTEs.** A CTE read three times took 4.2 times as long on Node 24.23.0
  as on Node 24.21.0, 4.4 times as long on Bun 1.4.5 (`bun:sqlite`) as on Bun 1.4.2, and
  3.5 times as long through `node:sqlite` on Bun; the edge count took 2.1, 2.5 and 1.9
  times as long. Node 26.14.0's medians stayed close to Node 26.8.2's (473,000 and 460,000 queries per second;
  684,000 and 727,000); those cells are below the floor, so that is not a no-change finding. Its SQLite
  has the same source id and compile options as Node 24.23.0's apart from the compiler
  (`clang-20.1.8` against `gcc-12.2.1`). The cause (3.54.1, the build or the compiler) is
  untested (U) and the plans were not compared. On Node 24 the three-times CTE went from 435,000 to 104,000 queries per second
  and the edge count from 650,000 to 315,000. The controls' cells are below the floor of 0.05 ms per
  round of 8 (above 160,000 queries per second), set before the run for interpreting a cell, so read the ratios
  as observed in five processes each (variation under 3%), not as established (U). The recursive CTE did not change, and this is not the expression-depth
  failure reported for 3.54.1 above.
- **Runtimes.** Bun 1.4.5 was 24% to 25% faster on the in-memory insert (`bun:sqlite` 88.5
  to 66.1 ms, `node:sqlite` on Bun 110.2 to 83.4 ms) and 11% to 14% faster on rank-first
  FTS. better-sqlite3 on Bun did not change (143.6 to 144.9 ms), but its SQLite is the
  same on both Bun versions while the runtimes' SQLite changed with the version, so the
  gain cannot be assigned to Bun or to its SQLite build (U). Node 24.23.0 took 18% less
  time than Node 24.21.0 on the `LIKE` round without an index, and the covering-index
  round was 10% to 12% faster on Node 24.23.0 and on Bun 1.4.5 against their controls.
  The file insert, join-first FTS and the recursive CTE stayed within the noise on every
  runtime. Node 26.14.0 against Node 26.8.2 was within the noise on every arm above the
  floor; on the two arms below it (the CTE read three times and the edge count) the medians were close, which the floor does not
  let this section call no change.
- **Drivers.** better-sqlite3 took 19% to 20% less time than `node:sqlite` and `bun:sqlite`
  on the file insert on every new runtime, and 1.6 to 2.2 times as long on the in-memory
  insert; `node:sqlite` and `bun:sqlite` were 1% to 2% apart on the file insert. This
  is one synthetic workload and does not show a difference on the first record's indexing
  workload (1,330 to 1,810 ms across three drivers). better-sqlite3's build
  differs from the runtimes' (a different compiler and different defaults), so its gap
  cannot be assigned to the driver alone (U).
- **Covering index and full text.** The covering index cut the `LIKE` round from 2.8 to 3.4 ms
  to 0.29 to 0.37 ms on every runtime, the direction of the first record. The first record's
  rank-first FTS gain (84 to 37 ms) is not tested here: the two FTS arms return different
  rows, so their times cannot be compared.

The checklist items on swapping a driver and on reading rank first rest on the first
record's workload and are unchanged: this reconstruction is a different workload.

Admission: each round ran under the host benchmark lock, in its own cgroup, with the
continuous observer. Two attempts (rounds 3 and 4) were rejected for host pressure (in round 4
also workload pressure) in an interval and rerun; the five rounds used here passed. Limits: synthetic
data, a different host and no same-SQLite control for better-sqlite3; the tiny-query
cells above 160,000 queries per second (under 0.05 ms per round) are near the timer's floor.

## Rerun on Bun 1.5.0, Node 24.24.0 and Node 26.15.1

On 2026-12-19 the shapes of the reconstruction above were measured again on Bun 1.5.0
and the current Node releases. The 2026-12-01 harness was not kept, so the shapes were
rebuilt from the description above, and the earlier releases ran again in the same
harness as controls: Bun 1.4.5 (unpacked from the official release archive with its
SHA-256 sum checked), Node 24.23.0 and Node 26.14.0. Figures in this section are not
comparable with the reconstruction's. **M** applies to every figure below.

Every runtime here reports SQLite 3.54.1 with one source id (2026-10-16). Bun 1.4.5 and
1.5.0 report identical `PRAGMA compile_options`. The builds differ in compiler (Bun
clang-23.1.1, Node 26 clang-20.1.8, Node 24 gcc-12.2.1) and in `DEFAULT_MEMSTATUS=0`,
which both Node builds set and Bun's does not.

Workloads. Native Linux, xfs on an NVMe disk, Tinybench 6.2.2. The read fixture is
seeded: 200,000 nodes, 800,000 edges with skewed sources, FTS5 external content on name
and text, `ANALYZE`, opened read-only. The arms are the reconstruction's, with three
differences: the `LIKE` arm binds the pattern (`name LIKE ?` with `prefix%`), the covering
index is `(name COLLATE NOCASE, kind, id)` so its plan is a covering-index range search,
and the eight prefixes match 24 to 46 rows each, so the no-index arm scans the table.
The insert arms are the reconstruction's.

Fourteen arms (each runtime with its built-in driver, `node:sqlite` on both Bun releases,
better-sqlite3 13.2.0 on four runtimes, and a second Bun 1.5.0 and Node 26.15.1 arm as
A/A controls), 5 rounds in a rotated order. Each arm ran as two units, one for the reads
and the in-memory insert and one for the file insert. Each cell is the median of the five
unit medians.

All arms returned the same output digests and the same `EXPLAIN QUERY PLAN` steps; the
better-sqlite3 build differs only in one opcode address. The largest A/A gap was 2.1% and
variation was at most 15.6%. The two cells marked \* are the median of the four admitted
units: the observer rejected the fifth for the arm's own I/O pressure, and it is left out.
A difference counts when the ranges do not overlap and the medians differ by more than 10%.
Cells above 160,000 queries per second (under 0.05 ms per round of 8) are below the floor set before the run, so a gap between them is an
observation, not a counted difference, unless a separate run confirms it.

Median and (minimum-maximum) in ms, built-in driver (`node:sqlite` on Node, `bun:sqlite` on Bun):

| Arm                            | Node 24.23.0          | Node 24.24.0          | Node 26.14.0        | Node 26.15.1        | Bun 1.4.5           | Bun 1.5.0           |
| ------------------------------ | --------------------- | --------------------- | ------------------- | ------------------- | ------------------- | ------------------- |
| File insert, 500,000 rows      | 2,597 (2,584-2,632)\* | 2,584 (2,527-2,639)\* | 2,591 (2,582-2,629) | 2,579 (2,569-2,633) | 2,553 (2,528-2,603) | 2,521 (2,499-2,533) |
| In-memory insert, 500,000 rows | 210.0 (207.8-212.6)   | 177.7 (175.6-179.8)   | 188.7 (187.0-189.2) | 187.4 (187.2-189.0) | 132.3 (131.7-132.8) | 131.2 (130.3-133.0) |
| `LIKE` round, no index         | 40.26 (40.00-40.79)   | 39.88 (39.81-40.32)   | 42.47 (42.15-44.26) | 42.93 (42.24-43.85) | 43.02 (41.68-43.58) | 42.08 (41.63-43.24) |
| FTS5, join first               | 48.72 (48.66-48.82)   | 48.68 (48.60-48.93)   | 50.18 (50.04-50.64) | 49.38 (49.16-50.36) | 49.87 (49.77-50.39) | 49.60 (49.56-49.89) |
| FTS5, rank first               | 121.2 (121.0-121.4)   | 121.3 (121.2-121.8)   | 131.6 (130.4-131.8) | 131.7 (130.7-132.6) | 126.4 (126.3-128.2) | 126.0 (125.6-126.5) |
| Recursive CTE round            | 9.95 (9.90-10.26)     | 9.95 (9.94-10.47)     | 10.27 (10.25-10.38) | 10.35 (10.31-10.45) | 10.50 (10.41-10.62) | 10.35 (10.31-10.72) |

Tiny queries, in queries per second, one at a time (higher is better):

| Arm                    | Node 24.23.0              | Node 24.24.0              | Node 26.14.0              | Node 26.15.1              | Bun 1.4.5                 | Bun 1.5.0                 |
| ---------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- | ------------------------- |
| `LIKE`, covering index | 66,500 (65,800-66,600)    | 66,200 (65,900-66,400)    | 58,900 (58,700-59,000)    | 58,400 (58,000-58,600)    | 114,000 (113,000-114,000) | 114,000 (112,000-114,000) |
| CTE read three times   | 91,400 (90,600-93,500)    | 91,300 (89,900-92,600)    | 226,000 (224,000-227,000) | 226,000 (224,000-226,000) | 118,000 (118,000-118,000) | 115,000 (114,000-115,000) |
| Edge count per source  | 215,000 (210,000-215,000) | 214,000 (213,000-215,000) | 342,000 (342,000-344,000) | 342,000 (334,000-343,000) | 390,000 (387,000-390,000) | 395,000 (392,000-395,000) |

Other drivers, same form:

| Arm                            | `node:sqlite` on Bun 1.4.5 | `node:sqlite` on Bun 1.5.0 | better-sqlite3 on Bun 1.4.5 | better-sqlite3 on Bun 1.5.0 | better-sqlite3 on Node 24.24.0 | better-sqlite3 on Node 26.15.1 |
| ------------------------------ | -------------------------- | -------------------------- | --------------------------- | --------------------------- | ------------------------------ | ------------------------------ |
| File insert, 500,000 rows      | 2,589 (2,562-2,647)        | 2,542 (2,526-2,576)        | 2,389 (2,366-2,408)         | 2,390 (2,375-2,430)         | 2,412 (2,399-2,428)            | 2,398 (2,362-2,432)            |
| In-memory insert, 500,000 rows | 161.3 (160.0-161.8)        | 150.5 (148.5-150.7)        | 280.0 (279.2-281.8)         | 275.1 (273.5-275.3)         | 288.9 (287.3-330.2)            | 287.5 (283.7-328.6)            |
| `LIKE` round, no index         | 42.25 (41.75-43.57)        | 42.10 (41.87-43.66)        | 45.47 (45.02-47.05)         | 44.98 (44.92-47.34)         | 45.34 (44.87-46.73)            | 45.04 (44.89-45.78)            |
| FTS5, join first               | 50.21 (49.96-50.87)        | 49.44 (49.39-49.69)        | 54.40 (54.24-55.09)         | 54.83 (54.28-56.19)         | 54.39 (54.14-54.89)            | 54.35 (54.23-54.49)            |
| FTS5, rank first               | 125.7 (125.5-126.2)        | 126.2 (125.7-126.3)        | 119.1 (116.8-120.0)         | 118.5 (118.4-119.4)         | 118.6 (116.7-119.0)            | 118.5 (118.3-119.2)            |
| Recursive CTE round            | 10.51 (10.46-10.55)        | 10.37 (10.36-10.42)        | 8.69 (8.68-8.82)            | 8.68 (8.66-8.90)            | 8.73 (8.70-8.88)               | 8.73 (8.70-9.29)               |

Tiny queries, in queries per second, one at a time (higher is better):

| Arm                    | `node:sqlite` on Bun 1.4.5 | `node:sqlite` on Bun 1.5.0 | better-sqlite3 on Bun 1.4.5 | better-sqlite3 on Bun 1.5.0 | better-sqlite3 on Node 24.24.0 | better-sqlite3 on Node 26.15.1 |
| ---------------------- | -------------------------- | -------------------------- | --------------------------- | --------------------------- | ------------------------------ | ------------------------------ |
| `LIKE`, covering index | 97,400 (96,300-97,700)     | 96,500 (96,200-97,100)     | 75,900 (73,900-76,500)      | 77,200 (76,400-77,300)      | 77,500 (77,300-77,700)         | 78,900 (78,200-79,400)         |
| CTE read three times   | 99,700 (98,700-100,000)    | 98,200 (97,700-98,600)     | 84,200 (83,400-85,900)      | 84,700 (83,800-85,400)      | 80,800 (79,500-81,700)         | 79,500 (78,900-80,500)         |
| Edge count per source  | 250,000 (249,000-251,000)  | 250,000 (249,000-252,000)  | 195,000 (193,000-196,000)   | 194,000 (193,000-195,000)   | 180,000 (178,000-182,000)      | 182,000 (180,000-184,000)      |

Reading:

- **Bun 1.5.0 against Bun 1.4.5.** No arm differed by the counted criterion. On the CTE read
  three times through `bun:sqlite`, 1.5.0 was 2.7% slower with ranges that did not overlap;
  a reduced script run in 10 alternating rounds did not reproduce it (1.5.0 was 0.5% faster,
  and faster in 8 of the 10 rounds). `node:sqlite` on Bun 1.5.0 was 7% faster on the
  in-memory insert (161.3 to 150.5 ms), below the criterion.
- **Bun against Node, counted.** `bun:sqlite` on Bun 1.5.0 took 26% to 30% less time than
  `node:sqlite` on Node 24.24.0 and 26.15.1 on the in-memory insert, and 42% to 49% less on
  the covering-index `LIKE`.
- **Bun against Node, confirmed separately.** These were reported upstream as
  [oven-sh/bun#51334](https://github.com/oven-sh/bun/issues/51334):
  - The CTE read three times. In the main runs Node 26.15.1 ran 226,000 queries per
    second against 115,000 on Bun 1.5.0, with Node's cell below the floor. A reduced script on an
    in-memory table, 10 alternating rounds, confirmed it: 448,000 queries per second, one at a
    time, on Node 26.15.1 against 145,000 on Bun 1.5.0 (3.1 times as fast) and 144,000 on
    Bun 1.4.5, Node ahead in all 10.
  - The recursive CTE. Node 24.24.0's range overlapped Bun 1.5.0's in the main runs; the
    reduced script put Node 24.24.0 4.2% ahead in 10 of 10 rounds (10.20 against 10.63 ms).

  Splitting the CTE query showed the gap in `max()`, `count(DISTINCT)` and `GROUP BY` over
  an index range (diagnostic, one process each). Node 24.24.0, built with gcc, was as slow
  as Bun there. better-sqlite3, which bundles its own SQLite, was within 1% across runtimes
  on these reads and faster on Bun for the CTE read three times, so the gaps sit in the
  runtimes' SQLite builds, not in their JavaScript. A plain `clang -O2` build of the same
  amalgamation ran the reduced query about 530,000 times per second with or without `SQLITE_DEFAULT_MEMSTATUS=0`,
  so that option does not explain the single-thread gap. The cause in Bun's build is
  untested (U).

- **Bun against Node, observed only.** Node 24.24.0 was 2% to 5% ahead of Bun 1.5.0 on the
  `LIKE` table scan and both FTS5 arms, with ranges that did not overlap; these are below
  the criterion and listed in the upstream report as observations. Bun 1.5.0 was 1% to 3%
  ahead on the file insert, below the criterion, and ahead on the edge count, whose cells
  are below the floor.
- **Node releases.** Node 24.24.0 took 15% less time than Node 24.23.0 on the in-memory
  insert (210.0 to 177.7 ms), a counted difference. Node 26.15.1 against Node 26.14.0 was
  within the spreads on every arm. Between the two Node lines, Node 24 was 12% faster on
  the covering-index `LIKE` (counted) and 8% faster on rank-first FTS5 (below the
  criterion); Node 26 was 2.5 times faster on the CTE read three times and 1.6 times on the
  edge count, both cells below the floor.
- **Drivers and indexes.** better-sqlite3 took 1.5 to 2.1 times as long as the built-in
  drivers on the in-memory insert on every runtime (counted). It was 5% to 7% faster on the
  file insert, below the criterion. The covering index cut the `LIKE` round from about 40 to
  43 ms to 0.07 to 0.14 ms on every runtime.

The checklist items on swapping a driver and on reading rank first are unchanged: like the
reconstruction, this is one synthetic workload.

Admission: each unit ran under the host benchmark lock with the continuous observer.
The first attempt, with the file insert in the same unit as the reads, was rejected twice for
the insert's own I/O pressure (workload 135 ms and host 121 ms of full stall in an interval,
against 100 ms), so the file insert moved to its own unit before any admitted run. Of 140
units, 138 passed and 2 file-insert units (one each for Node 24.23.0 and 24.24.0) were
rejected for the same reason; they are kept as receipts and left out of the figures. The 50
confirmation units all passed.

### Message store, `synchronous` FULL and NORMAL on Bun 1.5.0

The small local message store's row above (3.09 to 0.52 ms per send, Bun 1.4.2 on Linux
under WSL2) was measured again on 2026-12-19 on the native Linux host with Bun 1.4.5 and
Bun 1.5.0 (`bun:sqlite`, SQLite 3.54.1). The server code, host and disk all differ from the
first run, so the two are not a paired comparison. Six arms (NORMAL and FULL on each Bun
release, plus an A/A arm of each on Bun 1.5.0), 5 rotated rounds, one arm per host benchmark lock
hold; no unit was refused or rejected. Each run made 300 sequential sends and fetches, then
300 sends over 8 clients, on a fixed fixture of 12 agents and 250 messages. Median and
(minimum-maximum) of the 5 runs:

| Metric         | NORMAL, Bun 1.4.5 | NORMAL, Bun 1.5.0 | FULL, Bun 1.4.5  | FULL, Bun 1.5.0  |
| -------------- | ----------------- | ----------------- | ---------------- | ---------------- |
| Send p50 (ms)  | 0.09 (0.09-0.09)  | 0.09 (0.06-0.09)  | 0.23 (0.21-0.29) | 0.27 (0.20-2.70) |
| Fetch p50 (ms) | 0.10              | 0.09              | 0.20             | 0.19             |

Over 8 clients at once, NORMAL handled 11,100 sends per second on Bun 1.4.5 and 11,600 on
1.5.0; FULL handled 4,800 and 4,970.

NORMAL was about 2.6 to 3.2 times as fast per send as FULL at the median and 2.3 times as fast over
8 clients, on both releases; the p99 ranges overlapped on Bun 1.5.0. Bun
1.5.0 against 1.4.5 showed no clear change in either setting (the A/A arms gave 0.09 ms NORMAL and 0.22 ms FULL). One FULL run on Bun 1.5.0 had a 2.70 ms median, one slow-fsync
run that the protocol kept; it sets the top of that range and not the median. No Node arm
was run, because the store uses `bun:sqlite`.

## Claims that did not hold

These appeared in transcripts or records and were withdrawn, disproved or never
confirmed. Do not repeat them without re-measuring.

- **"`busy_timeout` does not cover `journal_mode`."** A 400 ms hold was waited
  out in 429 ms. The failures came from a zero timeout, or from several
  processes converting a new file at once.
- **"A database-is-locked failure was fixed with a busy timeout and
  `BEGIN IMMEDIATE`."** One indexer's case was a checkpoint racing a
  background backfill.
- **"The server sets `wal_autocheckpoint=0` and checkpoints by hand."** No
  server code did; the claim was withdrawn.
- **"A runtime's missing `SQLITE_DEFAULT_MEMSTATUS=0` explains its slower
  concurrent reads."** The compile option is absent from that build (checked
  with `PRAGMA compile_options` against another runtime's build of the same
  SQLite version). A plain C program shows the flag matters for threaded reads.
  No build of that runtime with the flag was run. Suspected only (U).
- **"The slow query needs rewriting."** The cause was missing statistics.
- **Ratios between stores of 84 to 563 times.** The comparison set one store at
  `synchronous=NORMAL` against stores whose setting was not recorded.

## Never measured here

- `mmap_size`, `cache_size` or `temp_store` on a database of several gigabytes.
- How long the WAL window of lost commits is under `synchronous=NORMAL`.
- How long `ANALYZE` holds locks inside a live server.
- A benchmarked connection pool, Turso or libSQL, or `sqlite-multiwriter`.
