# Benchmarking and investigation tools

The timing runners for new and extended benchmarks are Hyperfine (whole commands),
Tinybench (JavaScript operations) and oha (HTTP load). The other rows are supplementary
collectors for resource use and contention; they add to a runner's timing and never
replace it, so `/usr/bin/time` around a loop you wrote is not a Hyperfine run. A
project's own runner counts only when it wraps one of the three, as `vitest bench`
wraps Tinybench. A hand-written timing loop is not a runner, however small or old: it
leaves warmup, outlier handling and statistics to the author. Any other project
runner (a language-native one such as Criterion, a browser tracer; not a machine
program named below) stays only with the user's agreement, after the plan names it and what the three runners
cannot measure. When a project has a hand-written loop, name it in the plan before
the first run and either move the timing onto a runner or get that agreement.
Figures from a different runner are not directly comparable, so a move means
rerunning every arm. Check the official version's documentation before relying on
flags or interpreting output.

A question about the machine itself (CPU, memory, disk, a database server, a kernel build)
may instead be timed by the program made for it: kcbench, sysbench, fio, pgbench, Geekbench
or STREAM. Each times itself; name it with its version in the run plan, like a runner. A
hand-written timing loop is still not a runner, and a question about project code still
uses Hyperfine, Tinybench or oha.

Do not add Mitata as a runner; an existing Mitata workload stays a comparison input
until the project authorizes replacing its runner. In a repository on Vitest 5, `vitest
bench` uses Tinybench unless the project configures another `benchmark.provider`; check
that setting before counting it as a runner. Vite's module runner can expose an imported
binding through a getter, which a small operation in a hot loop pays for on every call:
copy a binding that is set before timing and does not change into a local `const` outside
the timed callback, keep the live read for one that changes (and count the getter's cost),
and record how the workload was loaded.

## Timing and resource measurement

| Task                               | Default and reason                                                                                                                                     | Limits to record                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole CLI commands                 | [Hyperfine](https://github.com/sharkdp/hyperfine): repeated runs with wall time, CPU time and peak memory, warmup/preparation and JSON output.         | Works across Linux, macOS and Windows. Declare warm/cold conditions: `--warmup N` makes a warm run; `--prepare` resets the state before every run (clear a cache, restore a database or build) and makes a cold one. Since 2.0 commands run without a shell unless `-S` or `--shell` is given; 1.x needs `-N` for that. Peak memory (which carries a small launcher floor, about 3.7 MiB for `true` vs 1.5 MiB under GNU time, so compare arms launched the same way), `--metrics time` (CPU/user/system time), and `--metrics all` (hardware counters: `instructions`, `cpu_cycles`, `cache_references`, `cache_misses`, `branch_misses`) are measured on Linux and macOS only; on Windows use another tool for memory. Check `schema_version` before reading exported JSON; 2.0 changed its layout. |
| JavaScript operations              | [Tinybench](https://github.com/tinylibs/tinybench), directly or through the project's benchmark runner: warmup and task latency/throughput statistics. | The unit is a task invocation. For 1,000-operation batches, batch p99 divided by 1,000 is the p99 of batch-average costs, not mean operation cost or individual-operation p99.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| HTTP load, including JS/TS servers | [oha](https://github.com/hatoo/oha): a native load generator with concurrency/rate controls, latency distributions and JSON output.                    | Declare protocol, connections, rate, deadlines, keepalive and error handling. Check generator CPU/network limits. For fixed-rate load, `--latency-correction` corrects coordinated omission; it is ignored unless `-q` is set.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Command CPU and memory             | [GNU time](https://www.gnu.org/software/time/manual/time.html), commonly `/usr/bin/time -v`: wall time, CPU and maximum RSS.                           | GNU options differ from shell `time` and BSD/macOS tools. RSS is a lifetime high-water mark for the observed process; it does not isolate retained cache memory.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Host or process contention         | Linux [mpstat/pidstat](https://github.com/sysstat/sysstat): processor utilization and process CPU, memory and I/O observations.                        | Sampling can miss short bursts; some counters need kernel support. These explain interference, not application latency.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

No runner above times a live browser or UI (page load, frame time, interaction
latency over the DevTools protocol). Use the browser's own tracing with repeated
runs and a variation criterion set before the first run; one before/after pair
shows a direction, not a measured difference. Say in the plan that the timing is
a browser measurement and which tool takes it.

On Linux with compressed swap enabled, observe compressed-swap activity as
well as disk swap I/O. Unchanged `pswpin`/`pswpout` counters do not establish
absence of swapping. For [zswap](https://www.kernel.org/doc/html/latest/admin-guide/mm/zswap.html),
record available `zswpin`/`zswpout`/`zswpwb` deltas from the benchmark cgroup's
`memory.stat` over the measured interval. Label host-wide deltas as system-wide;
they cannot attribute activity to the workload.

Host-wide swap page-ins (`pswpin`, `zswpin`) can move by a few pages while CPU,
memory pressure and I/O are quiet. Record them as a diagnostic; do not reject a
run on them alone. Reject a run on swap-outs or writeback (`pswpout`, `zswpout`,
`zswpwb`), on growth of the workload cgroup's own `memory.swap.current` or
`memory.zswap.current`, or on cgroup high, max or OOM events. A stricter
criterion declared in the run plan still applies. The observer enforces the
host swap-out and writeback rejection only with `--storage-phase`; for any other
run, read its recorded per-interval deltas and reject on them yourself.

Use [cgroup swap and zswap accounting](https://www.kernel.org/doc/html/latest/admin-guide/cgroup-v2.html)
(`memory.swap.current`, `memory.zswap.current`) to distinguish the workload
from other jobs. These occupancy values do not measure activity by themselves.
Record missing counters and preserve the run plan's declared pressure criteria.

### Traps in small timings

- **Give a decoder or parser many different inputs.** Repeating a few teaches the processor their branches and makes the candidate look faster. The Bun project times its decoders on frames that all differ for this reason ([#49205](https://github.com/oven-sh/bun/pull/49205)).
- **Suspect code placement when a gain is a few percent.** Any change moves the code after it. Bun saw about 3% from where the linker put a function ([#49118](https://github.com/oven-sh/bun/pull/49118)) and compared 12 link orders for one claim ([#50760](https://github.com/oven-sh/bun/pull/50760)).
- **Time the smallest inputs after adding a check, an index or a lookup table.** What saves time on large inputs often costs time on small ones. Keep the simple path below the size where they meet.
- **Filter by many values, not by one.** Where one customer's records lie in a list is luck, and it moves with the size of the parts. One search engine looked 40% slower with a filter by customer number 7, and at most 1.5% slower as the mean of all 20 customers. Report the mean and the slowest value.
- **Send the bytes that real clients send.** A script that wrote JSON with a space after each colon sent one of two builds down a slower way to read it, for most of a loss of 10 to 13% that no client saw.
- **Give both sides the same number and size of parts** when the question is the code, and time each side's own import result as a second question.
- **Include the plainest installation.** A benchmark with 20 customers in every row said nothing about an index without a customer field, which most users have.
- **Read memory again once the process is idle,** after a success, an error, a close and a cancel. A buffer that is kept on one of them does not show while work goes on.

### Instructions and peak memory as a check

A project can compare a change with the default branch in a minute or two on a busy machine, and fail when a row grows. This finds losses that hide in timed runs; it does not replace them.

**Make it the default for CPU-bound native or library code whose speed matters to its users.** Compare instructions with the default branch on every pull request that can affect speed. At each release, record instructions, time, peak memory and disk size for the same rows, beside those of the release before. Leave counting out where the time goes to the network, a disk, a database or waiting, and for web pages and small scripts; measure time, requests or bytes there.

- **Count around the call, not around the process.** Read the processor's counter in a small loop right before and after each call, in a process that is held to one core and to one thread, and keep the least of several hundred calls. The counter sees only the thread that reads it: work that a pool does on other threads is missing in every run, so an A/A run does not show the gap. Where a call cannot run on one thread, count all threads that take part. Counting a whole process with `perf stat` differed by up to 8% between runs of one build; this way two builds of the same source stay within 0.2%, so a limit of 0.5% works.
- **Give the data every shape the program meets:** a large part, several small ones and data still in memory. With one part alone, work that is done once for each part did not show.
- **Judge every row, not the one the change is for.** One change saved instructions in its own row and cost another row 1.7%, which only the full check showed.
- **Count the work that comes later too.** One storage layout made the first merge 33% cheaper, and the rewrite after a quarter of the records were deleted 66% dearer.
- **Equal counts do not mean equal time.** Two builds with the same count differed by about 10% in time, because a hot loop lay differently in memory. Time what a claim of speed rests on. When the time moves and the count does not, compare branch misses before you blame the change.
- **Find the cause of a row just over the limit before redesigning.** When repeated runs of the same code differ as much, pass that row by name, with its figure and the reason. Fix a loss that repeats, or ask the user to decide.
- **Measure peak memory in a new process for each row** (`VmHWM` on Linux), with a fixed number of threads in every pool, the program's own and global ones. Let the two builds take turns.
- **Compare the upper quarter, not the least or the middle.** On a busy machine threads wait, less is in memory at once, and low values say little; the highest one is chance. Repeat a row that is over its limit with more rounds before it fails.
- **Include an input of millions of tiny records and one with the same record over and over.** Limits in bytes do not hold there.
- **Prove the check both ways:** the same build on both sides several times, some of them on a busy machine, must pass, and a build that uses 10% more on purpose must fail every row. For one library, 5% and 4 MiB was such a limit.
- **When memory grew, ask whether the program needs it.** Mapped file pages can go when room is short; the program's own memory cannot. Find the smallest limit under which the old build still finishes, in steps of the difference you want to notice, with no swap (`MemoryMax=<size>` and `MemorySwapMax=0` on Linux). The new build must finish under it too, in about the same time. A larger limit proves nothing, and `RssAnon` and `memory.stat` show only the present moment, so a reading at the end misses a short peak.

### Arms taking turns in one process

For in-process operations of microseconds, when every arm can load in one process. Other
work on the machine then slows all arms alike, so the run needs no quiet machine and no
admission check; still reject a run that swaps or hits a memory limit. In one comparison of
11 libraries, a method that measured for 8 of 44 minutes was replaced by one that timed every
library in about 6. The evidence is one project on one machine.

1. Check each arm's output, then warm every arm up in turn.
2. Size each arm's block to a few milliseconds, and record how many operations it holds: a
   faster arm needs more of them. Run one block of each arm per pass, for at least 60 passes.
   Rotate and reverse the order between passes. Include an A/A arm.
3. Have the runner time every block. With Tinybench, give each arm its own `Bench` with
   `time: 0`, `iterations: 1`, `warmup: false`, and call `reset()` before each `run()`: a
   finished task does not run again without it and returns its old figure. State `async` in
   the task options, or Tinybench calls the function once more to find out. Stop with an
   error when a block takes no time, and compare one arm with an outside clock first.
4. Divide each block's time by its operation count, and compare only time per operation:
   blocks sized to the same length take about the same time however fast the arm is. Take the
   same low percentile of those figures for every arm, such as the fastest tenth by nearest
   rank, because other work only adds time. Report the median beside it.
5. Repeat in fresh processes spread over the run, and judge gaps by the A/A arm's spread.

Arms that hand each call to another thread (WebCrypto, a thread pool) are slowed more than
the rest by a busy machine: up to 2 times in the median, against 6 to 22% for the worst one
at the low percentile. Compare them with a quiet run before a claim rests on them. Arms
share one heap and one compiler here, so confirm a surprising result in a process of its own.

### Longer arms in alternating blocks

For commands and other work of milliseconds to minutes. Other work still counts against the
declared limits here, because it can slow one arm more than another.

1. Put all arms in one unit: one admission check before it, one observer for the whole of it
   and, where the host has reservations, one of those. Split it by workload when it would hold
   the reservation too long. Record when each block starts and ends, and check the limits on
   each block's own interval too: a mean over the unit hides a burst that hit one arm.
2. Do not give Hyperfine all the commands in one call with several runs: it finishes every run
   of the first command before it starts the second. Call it once per block, with one command,
   a small `--runs` and its own `--export-json` file.
3. Rotate and reverse the order from pass to pass, so that no arm keeps its place: with an A/A
   arm, A1 B A2, then B A2 A1, then A2 A1 B. A block counts as one run of its arm, so the
   skill's default is three passes. Give a short command several executions per block, and a
   long one a single execution.
4. Start every block from the declared warm or cold state, the same way for each arm:
   `--warmup` for a warm run, `--prepare` for a cold one. Otherwise a block profits from the
   cache or files the one before it left.
5. Take the median of each block as its one figure. Divide it by the baseline's block of the
   same pass, since load that changes between passes moves both. Apply the variation criterion
   to these ratios, with the ratios of A2 to A1 as the noise. Report each arm's median and
   range over its blocks beside them.

## Process attribution

Prefer `pidstat -u -r -d -p ALL 1 20` for the standard Linux process view.
For receipts that retain PID birth identity, use the bundled collector:

```sh
python3 scripts/process-attribution.py --seconds 20 --output /disk/path/receipt.json
```

Run from the skill directory. Linux receipts contain raw one-second snapshots
and CPU deltas ranked by busy cores, with process name, parent PID, birth ticks,
RSS pages and unmatched boundary counts. They omit command arguments.

Each row also reports `reapedChildCores`: CPU of children the process reaped
during the interval, attributed to that parent. It shows which process ran
commands too short-lived to appear in a snapshot, not the commands themselves,
and can include CPU the children used before the interval started.

Each interval reports `cpuBusyCores` per logical CPU. Busy CPU excludes idle,
iowait and steal time. A CPU brought online or offline during the interval
reports `null`.
The collector uses its own `/proc/self/status` `VmHWM` for peak RSS;
`ru_maxrss` can retain a launcher's inherited high-water mark.
It records observer CPU and scan duration. Report those costs beside the results; no
negligible-impact claim follows from successful collection.

On Windows, `scripts/process-attribution.ps1` accepts mandatory `OutputPath`
and `StopPath` arguments. It saves process PID, start time, name and cumulative
CPU, plus host activity and observer CPU/working set. Match PID and start time
before computing deltas. It stops when the stop file exists or after 120 samples;
choose a fresh stop path. Use the host's approved PowerShell invocation without
changing execution policy.

Neither collector stops jobs or changes any setting. Boundary samples
miss processes that start and exit between them; unreadable processes are counted
as missing. CPU contributors explain observed activity, not whether it changed
application latency.

## Continuous observer for one unit

`scripts/unit-observer.py` watches one measured unit (a timed run or a phase) that runs inside a
single cgroup and reports whether the host and the unit's own cgroup stayed within the admission
limits throughout. Start the unit in a transient scope, start the observer from a process in that
scope, wait for `<output>.ready`, run the unit, then send the observer SIGTERM and read its exit
status (0 clean, 1 not) and summary:

```sh
systemd-run --user --scope -p MemoryMax=2G bash -c '
  out=/disk/path/unit.json; rm -f "$out" "$out.ready"
  python3 scripts/unit-observer.py --workload-cgroup auto --output "$out" & obs=$!
  while [ ! -e "$out.ready" ]; do
    kill -0 $obs 2>/dev/null || { echo "observer failed"; exit 1; }
    sleep 0.2
  done
  ./run-the-unit; unit=$?
  kill -TERM $obs; wait $obs; clean=$?
  exit $((unit != 0 ? unit : clean))'
```

It samples once a second, takes one more sample the moment it is stopped, and writes every sample to
`<output>.samples.jsonl`. It rejects: available memory under 8 GiB; host or workload memory or I/O
full PSI over 10 ms or 100 ms per observation interval (unreadable PSI also rejects; each measured
interval is scaled to a nominal second by the time between the reads of that total, and PSI reads
more than the gap limit apart also reject, and none counts as shorter than half a second);
a gap over
2.5 s, a sample whose reads took longer than 2.5 s, a non-positive interval or fewer than two samples; competing CPU, the mean over the run of
host busy cores minus the workload cgroup's own CPU, over 4 (`--host-only` has no workload to
subtract, so the unit's own CPU counts); and, comparing every sample with the first, growth of
`memory.swap.current` or `memory.zswap.current`, any change of `zswpin`, `zswpout`, `zswpwb` or of
`memory.events` high, max, oom or oom_kill, a replaced directory, an unreadable required counter, a
changed set of optional counters, or a `memory.current` or `io.stat` that was readable and later is not (one never readable stays `unknown`). A
host or workload CPU counter or a PSI total that goes backward also rejects.

The 10 ms and 100 ms PSI limits are provisional engineering budgets, not calibrated interference
thresholds: no sensitivity study ties a stall of that size to a timing error. The observer applies
them unchanged, and a host with its own calibration passes its limits with `--mem-psi-ms` and
`--io-psi-ms`.

If the first sample
already fails (unreadable PSI, available memory under the floor, an unreadable workload counter, reads
that took longer than 2.5 s, or no `pswpout` in a `--storage-phase` run) the
observer writes no `<output>.ready`, exits 1 and the summary says why, so the unit is not started.

Host-wide swap-out and zswap activity is recorded per interval and rejects only with
`--storage-phase`, which also rejects a run whose `pswpout` (or a zswap counter the first sample had) is
missing from any sample. Observer cost (CPU, resident peak, and the size of the samples file) is recorded and checked against
`--max-observer-cores` (default 0.05) and `--max-observer-rss-mib` (default 128); a protocol declares
its own. The workload's `memory.current` peak and `io.stat` byte deltas are recorded for attribution;
a counter the kernel does not provide is `unknown`.

`--max-gap-s` (default 2.5) takes at least 1.5, a chosen margin: the sampling wait is 1 s, so a limit of
1 s or less rejects every run that lasts a full wait (one stopped sooner has only its stop sample), and
one just above it passes only while reads are fast. The observer refuses a smaller value at start.

A clean summary does not qualify a run by itself. The protocol still declares the observers, budgets,
stop rules and retries beforehand, and keeps every receipt; the cost of the observer is part of the
unit's CPU, so report it beside the results and make no negligible-impact claim from a clean summary.
A unit that spans several transient scopes (one per child) has no single cgroup to watch; put the
whole phase in one scope. `auto` reads the observer's parent's cgroup on a unified cgroup v2 mount, so
it needs the observer to be a direct child of a process inside the workload cgroup (the unit's shell,
as above); when the parent is pid 1 or in the root cgroup it refuses and the summary says so. A parent
that has exited and been replaced by a subreaper in another cgroup is not detected, so pass the path
there too. Per-interval host CPU is not recorded as a figure; derive it from
`<output>.samples.jsonl`: the difference of `busy_ticks` between samples, over the clock ticks per second
and the interval.

## Scheduling controls

These Linux controls change resource allocation under competition; they do not
establish isolation. Check support for the actual kernel, controller and I/O
path. Record effective values and unavailable controls for every arm; requesting
a setting does not prove it took effect.

| Control                                                                          | Effect and limit                                                                                                                                                                                                                               |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Nice level](https://man7.org/linux/man-pages/man2/nice.2.html)                  | Lower numeric values raise fair CPU scheduling priority. Permissions and autogroup policy affect the result. This does not reserve a core.                                                                                                     |
| CPU affinity (`taskset`)                                                         | Restricts available CPUs and can affect worker counts and parallelism. It does not reserve exclusive cores. Use it for a declared CPU configuration or [cores of different speeds](#cores-of-different-speeds), not automatic noise reduction. |
| [CPU and I/O cgroup weights](https://docs.kernel.org/admin-guide/cgroup-v2.html) | Adjust relative shares among active sibling groups. Parent limits and controller/device support still apply; a higher weight is not a capacity guarantee.                                                                                      |
| [Process I/O priority](https://man7.org/linux/man-pages/man2/ioprio_set.2.html)  | Depends on the supporting I/O scheduler and path. Process-specific priority does not cover asynchronous writes.                                                                                                                                |
| [Memory protection](https://docs.kernel.org/admin-guide/cgroup-v2.html)          | `memory.low` and `memory.min` protect against reclaim, not memory-bandwidth competition. Excessive hard protection can cause OOM. Memory caps remain limits, not reservations.                                                                 |

In a virtual machine, guest affinity does not reserve host cores; host
activity, shared cache, memory bandwidth and power limits still apply.

Count CPUs with `nproc --all`, which ignores a cgroup CPU quota. Some other
counters follow the quota and disagree about fractions. Under a quota of 1.5 CPUs on a
16-CPU host, Node 26 and Bun `os.availableParallelism()` read 1, uutils `nproc`
0.10.0 read 2, and GNU `nproc` 9.7 read 16. Record which counter produced a
worker or job count.

Avoid realtime [CPU](https://man7.org/linux/man-pages/man7/sched.7.html) or
[I/O](https://man7.org/linux/man-pages/man1/ionice.1.html) classes for generic
benchmark noise reduction; they can starve dependencies or monitoring.
Preserve the host's scheduling policy unless it authorizes a different regime.

### Cores of different speeds

Some processors mix fast and slow cores, so a single-threaded benchmark can show
two speeds for one build. On one such processor (5.4 and 4.7 GHz cores), the same
search took 1.3 times as long on a slow core. 24 pinned runs and 12 unpinned
ones split exactly by core type, and 11 of the 12 unpinned runs landed on slow
cores.

1. Find the fast cores. On Linux with an Intel hybrid processor,
   `/sys/devices/cpu_core/cpus` lists them and `/sys/devices/cpu_atom/cpus` the
   slow ones. Elsewhere on Linux, treat distinct groups in
   `/sys/devices/system/cpu/cpu*/cpu_capacity` or `cpufreq/cpuinfo_max_freq`
   beside it as clues, and verify the core types before pinning: cores of one
   type can differ slightly. When all cores are alike, change nothing.
2. Allow the timed process every fast core, not one, so its helper threads
   such as a garbage collector do not compete with it:
   `taskset -c "$(cat /sys/devices/cpu_core/cpus)" <command>`. In a process that
   first does multi-threaded work, run `taskset -cp <cores> <tid>` on the thread
   that does the timed work, before timing. Threads and processes that it starts
   later inherit its cores. Existing threads keep theirs.
3. Give a server under test and its client the same treatment in every arm.
4. Record the cores and the reason. When a result may run on slow cores in use,
   measure those as a second, separate arm; never mix the two in one median.
5. For multi-threaded work, keep every core when the figure says how fast the
   work runs on that machine. Slow cores add real capacity: on the processor
   above, an index build took 186 ms with 24 threads on all cores and 293 ms with
   8 threads on the 8 fast ones. To resolve a difference of a few percent, use
   one thread per fast physical core. Across 20 builds per configuration, the
   interquartile range was 1.6% of the median with 8 threads on the fast cores,
   1.5% with 12 on all cores and 5.0% with 24 on all cores. Use the same cores
   and thread count in every arm, and state both.
6. Where affinity is unavailable (macOS), keep the declared run limit. Separate
   results by core type only when you can verify where they ran; otherwise report
   the limitation.

### Fenced-core arm

On a shared host where brief bursts from other sessions repeatedly fail
host-wide admission, a fenced-core arm keeps other work off chosen CPUs for a
finite phase. It is a declared sensitivity arm requiring user authorization
because it changes other sessions' CPU placement:

1. Choose benchmark CPUs as whole physical cores (including SMT siblings) and
   pin every arm, its runtime or browser, and its children to them.
2. Prefer a reversible group-level CPU restriction (such as a cpuset) that
   covers descendants while preserving each thread's own affinity mask. Where
   only per-thread affinity changes are available, limit fencing to workloads
   whose descendant restoration can be established—decline the arm when shared
   services may spawn persistent workers whose original mask cannot be
   recovered—and record each existing thread's PID, TID, birth ticks and
   original affinity without stopping or signaling anything; threads that set
   their own affinity may stay eligible and still count toward foreign CPU.
3. Gate on foreign CPU on the benchmark CPUs (`cpuBusyCores` minus only the
   recorded workload cgroup's interval CPU; do not subtract `reapedChildCores`,
   which can include earlier CPU). Verify every workload thread's affinity at
   batch start and end (or confine with a cpuset if the workload can widen its
   own affinity), reject batches that ran elsewhere, and record unfenced threads
   plus host-wide load as context.
4. At the phase boundary—even on failure—release the group restriction, or
   restore recorded threads after checking birth ticks and verify no tracked
   descendant remains fenced. Report results as constrained to the pinned cores
   and record processes you could not fence.

## Profiling and debugging

Use a separate diagnostic run; instrumentation changes the work it observes.

| Question                                    | Tool and reason                                                                                                                                                                                                                                       | Limits to record                                                                                                                                                                                                                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where does JavaScript CPU time go?          | Runtime CPU profiler: [Node](https://nodejs.org/api/cli.html#--cpu-prof) or [Bun](https://bun.com/docs/project/benchmarking#cpu-profiling).                                                                                                           | Match runtime/version and profile settings. Samples locate hotspots; verify improvements with unprofiled runs.                                                                                                                                                                                            |
| Which JS objects are allocated or retained? | Runtime allocation profiles and heap snapshots: [Node](https://nodejs.org/api/cli.html#--heap-prof), [Bun](https://bun.com/docs/project/benchmarking#heap-profiling).                                                                                 | Matching flags do not guarantee matching metrics; see the distinction below.                                                                                                                                                                                                                              |
| Where does native/kernel CPU work go?       | Linux [perf stat](https://github.com/torvalds/linux/blob/master/tools/perf/Documentation/perf-stat.txt) and [perf record](https://github.com/torvalds/linux/blob/master/tools/perf/Documentation/perf-record.txt): counters, samples and call graphs. | Permissions, hardware/kernel support, symbols and stack unwinding affect evidence. If `perf record -g` reports "Failure to open any events" for a normal user, add `--user-callchains`: newer kernels refuse kernel stacks at `perf_event_paranoid=2`. Frame-pointer unwinding needs compatible binaries. |
| Which system calls fail or wait?            | Linux [strace](https://github.com/strace/strace/blob/master/doc/strace.1.in): syscall results, errors and ordering.                                                                                                                                   | Interception changes execution; summaries are not ordinary throughput. Traces may contain sensitive paths or payloads.                                                                                                                                                                                    |
| Which native allocations churn?             | Linux [heaptrack](https://github.com/KDE/heaptrack): allocation counts, temporary allocations and allocation stacks.                                                                                                                                  | Symbols improve attribution. Pool allocators need annotations; native allocation traces do not identify individual GC-managed JS objects.                                                                                                                                                                 |

### Find the step to speed up

An on-CPU profile adds up processor time over all threads, so a step that keeps one thread
busy while the others wait looks small in it. Before choosing what to optimize:

1. **Add up wall time for each step** with a few timers in a diagnostic build, and
   print the sums once at the end. They show where time goes, and never back a claim. Compare their total with the whole operation.
2. **Take parts away from the outside, one arm for each:** the whole client, the
   client with its request text ready, a plain socket, the library without a server.
   The difference between two arms is the cost of the part.
3. **Put an idle gap in place of a removed part.** In a request loop, one side sleeps
   while the other works, so a part can cost more than its own time. In one run,
   37 ms of client work made the whole 60 ms longer.

Then change the longest step that runs on one thread, and measure the whole
operation without the timers, with a runner from this file.

### A run that is slow now and then

Before you call a slow run an outlier or a defect, record the scheduler's counters
around the measured part. On Linux, `/proc/thread-self/schedstat` gives the calling
thread's time on a processor and its time waiting for one, in nanoseconds. For work on
several threads, read `/proc/self/task/*/schedstat`. `getrusage(RUSAGE_SELF)`, which
`process.resourceUsage()` uses, gives the forced context switches of the whole process.
Equal processor time with more waiting or more forced switches points to too few
processors: other programs, or more busy threads of your own than there are cores. To
tell which, repeat the run alone and beside a known load, in turns.

### Native and JavaScript CPU profiles

Keep native symbols in the diagnostic build. For a Rust release build, use
`CARGO_PROFILE_RELEASE_DEBUG=line-tables-only CARGO_PROFILE_RELEASE_STRIP=none`.
Release Bun binaries carry only dynamic symbols; use the release
`bun-linux-x64-profile.zip` build (or `bunx bun-pr --profile <pr>`) for native
symbols. For Node JIT frames under `perf`, add `--perf-basic-prof`. A runtime
CPU profile may attribute a native addon's work to its JavaScript caller; use
native samples to see inside that call. Node `--cpu-prof` writes separate files
for worker threads; retain them alongside the main-thread profile.

Split waiting from working before relying on on-CPU samples by comparing wall
time with the thread's own CPU time (`/proc/thread-self/stat` fields 14 and 15
in clock ticks) or whole-process CPU (`/proc/self/stat`): wall time far above
CPU time indicates off-CPU time (blocking I/O, lock waits, or runnable time
awaiting scheduling or CPU quota) that on-CPU samples will not explain.

For worker-thread scaling, time 1 worker against N doing the same fixed work and
diff per-function self samples per processing worker
(`perf script -F pid,tid,ip,sym`). Filtering `tid != pid` only excludes the
process leader, so match samples to the actual worker TIDs using recorded worker
identities or verified thread metadata and keep runtime background threads (GC,
I/O, pool helpers) out of processing-worker totals.

If `perf report` stalls while expanding a large binary's inline frames, try
`perf report --stdio --no-inline`. This omits inline-call expansion, so record
that limit when attributing samples.

### Host behaviour probes

To verify how an interactive agent host behaves in a live session (hooks, wake
events, queued input), drive it on a private tmux server:
`tmux -L <name> new-session -d -s <host> -c <scratch>`, then `send-keys` and
`capture-pane -p`. Use a scratch project with its own hooks (leaving user-level
settings alone), gate one-shot hooks on a marker file the hook deletes, and
afterward run `tmux -L <name> kill-server`, remove any trust entries saved for
the scratch directory, and stop any side-effect service started by the probe.

### Viewing profiles

[speedscope](https://github.com/jlfwong/speedscope) opens profiles locally as
interactive flame graphs, including Node CPU profiles and Linux `perf` captures.
It has been used to inspect JavaScript and native stacks across worker threads.
To import a `perf` capture, write `perf script > profile.perf` without a custom
`-F` field list; a partially recognized format can display one stack without an
import error. Check that the expected threads and stacks appear.

The npm CLI opens the default browser with `speedscope <profile>`. When using a
controlled browser, serve its packaged `dist/release/` directory and the profile
over loopback HTTP, then open `index.html#profileURL=<URL-encoded-profile-url>`.
Use `encodeURIComponent(profileUrl)` for the value so query parameters remain
part of the profile URL. Choose a free port and keep private captures on the
local host. Follow the host's browser rules.

### Allocation and waiting-time limits

`heaptrack` unwinds a stack on each native allocation. Start with a small input:
millions of allocations can make instrumentation dominate runtime. Treat that
runtime as diagnostic overhead, and verify improvements with uninstrumented runs.

On-CPU profiles omit time spent off CPU. Use a separate
[bpftrace](https://bpftrace.org/docs) scheduler trace when a thread's wall time
greatly exceeds its CPU time. Track the target and its descendants, and aggregate
time between switch-out and switch-in. Off-CPU time includes both blocked time
and time runnable threads wait for a CPU; sums across threads can exceed wall time.
Kernel tracepoints, PID namespaces and privileges affect attribution, so verify
the target's identity and that probes attached before starting it.

Node `--heap-prof` samples allocation activity. Bun's documentation describes
a full V8-format heap snapshot at exit, not the same sampled allocation history;
its accepted interval flag does not add allocation sampling. Record which kind
of artifact was captured and verify semantics for the version used.

For a concrete crash, hang or event-tracing question, use the available
[debugger](https://www.sourceware.org/gdb/documentation/) or
[system tracing tool](https://bpftrace.org/docs). They are optional diagnostic
tools, not benchmark prerequisites; platform and permissions affect availability.

For hunting JavaScript or TypeScript performance problems (what to count and check first), for TypeScript compiler versus application timing, and for Bun-versus-Node pitfalls, read [the language reference](javascript.md).

### Off-CPU tracing under WSL2

`bpftrace` needs `sudo`. Check available tracepoints before attaching. The
distro's PID namespace differs from the kernel namespace used by scheduler
tracepoints. The `pid` and `tid` builtins can also fail with EINVAL from
`get_ns_current_pid_tgid`, and a `/proc` PID filter can silently match nothing.

Start tracing before the target execs. Seed from a uniquely named executable
symlink and follow `sched_process_fork`, using only tracepoint PIDs. Keep the
symlink's absolute path at most 60 bytes because bpftrace's default string
capture is 64 bytes. Replace `<unique executable path>` below with that path.
Store the script and capture in the task's disk-backed scratch directory.

```bpftrace
tracepoint:sched:sched_process_exec
/ strncmp(str(args->filename), "<unique executable path>", 60) == 0 /
{ if (@main == 0) { @main = args->pid; } @tracked[args->pid] = 1; }

tracepoint:sched:sched_process_fork / @tracked[args->parent_pid] /
{ @tracked[args->child_pid] = 1; }

tracepoint:sched:sched_switch
{
  if (@tracked[args->prev_pid]) {
    @start[args->prev_pid] = nsecs;
    @name[args->prev_pid] = args->prev_comm;
    @stack[args->prev_pid] = kstack(3);
  }
  $next = args->next_pid;
  if (@start[$next]) {
    @off_us[@name[$next], @stack[$next]] = sum((nsecs - @start[$next]) / 1000);
    delete(@start[$next]); delete(@stack[$next]);
  }
}

tracepoint:sched:sched_process_exit / @tracked[args->pid] /
{
  delete(@tracked[args->pid]); delete(@start[args->pid]);
  delete(@name[args->pid]); delete(@stack[args->pid]);
  if (args->pid == @main) { exit(); }
}
interval:s:25 { exit(); }
```

Run `sudo -n bpftrace <script>` and wait for `Attached` on stderr before
starting the target through the unique symlink. `Attaching` on stdout is too
early. Retain stderr and verify that `@main` was set. The script exits when the
main process exits or after 25 seconds; record which limit ended the capture.
bpftrace 0.25 prints "Return value discarded" warnings for the `delete` calls.
They do not change the result.

The totals include runnable time waiting for a CPU as well as blocked time.
They omit intervals still open when tracing stops. Thread-name groups combine
multiple threads, so their sums can exceed wall time. A three-frame kernel stack
shows scheduler wait reasons; use deeper stacks when caller attribution matters.

## Correctness and audit evidence

Use the repository's lint, type checks, focused tests and relevant static or
security analysis. These establish intended behavior and detect defects; passing
them does not establish speed or memory use. State their coverage limits.

Add a tool after using it successfully on a real task. Record the question it
answered, why it helped, its platform and measurement limits, and the official
documentation. Keep untried candidates in research notes until then.
