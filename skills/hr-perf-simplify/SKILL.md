---
name: hr-perf-simplify
description: "Audit and iterate a codebase toward its real ceilings for speed, memory, disk, data transfer, communication and build cost while cutting over-engineering, tuning web delivery (bundles, Lighthouse) and improving dev/agent workflows. Not for diff reviews, standalone benchmarks or structure-only audits."
---

# Performance ceilings and simplification

Push a codebase toward its real hardware and algorithmic ceilings for time,
memory, disk, data transfer, communication and build cost alike, while cutting
over-engineering and improving
developer experience and agent experience. Keep every gain proven by
measurements and equivalence checks; never trade away correctness, safety or
clarity without explicit approval.

**Aim for 1000x, and past it where the work allows.** On every tracked factor,
look first for a 1000x gain and for whole subsystems, formats, services or
dependencies to remove, then 100x, then 10x, and only then incremental tuning.
Work out the limit from the least work the result needs, never from the current
design, and aim for the highest performance and efficiency it allows. Where the
numbers rule out 1000x, show them, and look for a design that avoids the work
altogether before settling for less. Reaching 100x or 1000x is not a reason to
stop: keep going until a stopping condition in Section 5 holds. These sizes
direct the search and are never a result to claim: report measured gains.

Before building, sketch at least three different designs, such as: remove a layer
or step, keep the data in another shape, or move the work to a faster runtime or
all cores. Estimate each, and when experiments are authorized, prototype the best
two.

Make the work itself fast before storing its answers. A cache or stored answer
leaves the slow path in place for the first call, a changed input and every
rebuild. Add one only where it still pays on top of the fast path, and report
what it costs: slower writes, memory, stale answers and the first call.

Never leave the biggest idea as a remark. Before stopping, prototype the largest
design you would list under "what is left", or rule it out with a measurement; an
estimate alone does not. If it wins but has a cost, such as slower writes or a
build per platform, show both results and let the user choose. When experiments
are not authorized, or a Section 5 blocker prevents them, name the one that would
decide it instead.

**Design ceiling-first, on the first pass.** Treat hardware and algorithmic
ceiling discipline as a design-time gate before writing v1, not a post-hoc
audit: the audit stays as a backstop, not the plan. On a new parser, hot loop,
query or filter path, bulk ingest or export, or a worker brief for one, design
pass one as [Ceiling-first design](references/resource-efficiency.md#ceiling-first-design)
sets out, and run a realistic-scale release benchmark before the first pull
request.

Leave performance on the table in v1 only when a concrete correctness, API or
complexity trade-off genuinely requires the user's choice. Surface that
trade-off at once, with what it costs, rather than shipping a slower first
version and iterating toward the ceiling later.

When asked to look, audit or find opportunities, keep the repository read-only
and report the verified findings and ceiling table. Implement changes only when
authorized. Core reply rules decide whether the report ends with an offer.

**Standard cadence:** as the release-batching reference sets out, run a
read-only `hr-perf-simplify` audit before every initial, minor or major release
(skipping routine patch bug-fix releases unless performance, resource use or
bundle or binary size regressed), and on continuously deployed or untagged
repositories after a multi-PR feature wave or build, publish or runtime
pipeline burst before calling the wave done. Land verified zero-tradeoff fixes
through normal authorization and review before cutting the release commit or
closing the wave, or record an explicit user-approved deferral; leave
tradeoff-bearing options for explicit user selection.

Delegate specialist rules rather than restating them here, respecting each
skill's availability, authorization and invocation policy (suggest explicit-only
skills rather than invoking them unasked): `hr-benchmarking` for measurement
rigor, controls, noise floors and charts; `hr-maintainability-review` for
structure-only deep dives; `hr-dependency-audit` for package and
vendored-library weight; `hr-test-audit` for bloated or duplicate test suites;
`hr-multi-model-panel` for cross-family blind spots; and stack checklists such
as `hr-rust`, `hr-sqlite`, `hr-api-exposure-check` or `hr-better-*` when the
codebase uses those technologies.

## 1. Pin scope and measure the baseline

Record the revision, scope (whole repository, subsystem or package) and all
tracked factors before proposing or editing code. Check existing repository
benchmarks, profiling scripts, ADRs and git history first so you reuse existing
harnesses and do not re-test already-settled dead ends. When the user, host or
project keeps a record of past measurements, read its entries for this stack
first: what paid, what did not, and which figures were measuring mistakes.

If no released version or benchmark harness exists yet, establishing the
baseline-versus-release rows is part of the first metric-affecting change
itself (ceiling-first); state the absence in the report rather than skipping
it silently. Once a released version exists, frame the baseline against it,
not only the immediate pre-change tree.

Measure with inputs that real users send: several values for each filter, the
bytes a real client writes, and the plainest installation as well as the largest.

- **Speed and scaling:** hot-path latency (median and tail across distinct
  query or request shapes, cold vs warm), main-thread or event-loop stalls
  (responsiveness vs raw wall time), throughput, startup time, total CPU time per
  operation and realistic-scale behavior (not tiny fixtures alone).
- **Memory and disk:** steady and peak process memory (RSS vs heap vs
  file-backed cache), stored size, peak disk use and bytes written.
- **Transfer and communication:** compressed bytes, round trips, connections and
  copies between processes or languages, for each result.
- **Builds:** time, CPU time and peak memory of a clean, an unchanged and a
  one-file build, and the size and reuse of outputs and caches.
- **Web delivery (when the repo ships browser assets):** initial and total
  compressed/uncompressed bundle size, chunk count, critical-path waterfall and
  Lighthouse / Core Web Vitals (LCP, FCP, INP, CLS, TBT).
- **Complexity and ergonomics:** size and structure of hot subsystems,
  test edit-loop time and CLI, API or documentation friction.

Measure through the background work that the workload starts, at two or more data
sizes and on every runtime you support: a peak or a cost often comes after the
last result. State what ends the measurement (an empty queue, or a fixed time) and
what was still pending.

Profile where time, memory and bytes actually go (phase timings, per-file or
per-chunk byte breakdown, CPU/allocation profile or browser trace) and identify
what limits elapsed time (CPU, memory bandwidth, disk IOPS/fsync, network
RTT, lock or event-loop contention) before hypothesizing fixes. A time profile
does not account for the other factors: for each one that applies, read its
section in [Resource efficiency](references/resource-efficiency.md), say which
part of the program owns the bytes, calls or build steps, and name what stays
unexplained.

Then estimate each factor's **ceiling**, the best any design could reach, from
the least work the result requires: bytes that must be read, compared, stored
or sent, plus the syscalls, durable commits, round trips and browser layout that
cannot be avoided. For time and throughput, apply the rate of the physical
resource that bounds that minimum work, which may differ from today's
bottleneck. For memory, disk and transfer size, the ceiling is the minimum bytes
themselves.

The **gap** is how many times worse than the ceiling the factor is today
(`current / ceiling` for costs, `ceiling / current` for throughput). A factor
whose ceiling is zero, such as blocking time, has no multiple: record the
removable amount with its unit. A gap is **wide** when it is 10x or more or,
with a zero ceiling, when users or agents would notice the removable amount.
Compare required work with work done today in rows, bytes, calls, allocations
and round trips to see where the gap comes from. Rank factors by how much users
or agents would feel the gap closing, then by its size, and send the audit to
the top of that list first.

In read-only audits, inspect existing build outputs or run non-mutating
measurements in an isolated scratch copy so the working tree, `dist/`, caches
and lockfiles stay clean.

Done when every applicable factor has a baseline figure (or an explicit note
explaining why it could not be measured), an estimated gap and its largest owners,
and what limits elapsed time is named. Mark qualitative factors `N/A`, and mark a gap or
resource `unknown` with the missing profile or evidence identified.

## 2. Run parallel read-only audit tracks

When the host supports subagents and delegation is authorized, fan out
independent read-only audit tracks in parallel against the same pinned
revision. Otherwise run each applicable track in turn before editing anything.

Give every track the same brief context: the pinned revision, scope, Section 1's
baseline profile, byte breakdown, limiting resource and ranked gaps, the
read-only boundary (no edits, no user offers), and one required finding shape
(`path:line`, measured workload share or static evidence, caller/contract
impact, and zero-tradeoff vs tradeoff classification). This keeps every track
focused on measured hot paths and surfaces cross-track conflicts cleanly.

1. **Algorithmic cliffs and resource waste:** hunt the largest multiples before
   micro-optimizing—`O(N)` or `O(N^2)` scans, unindexed lookups, default-on
   unused work (per-request diagnostics, tracing built before level checks, eager
   serialization of unread fields, heavy startup imports), I/O and network
   waterfalls, whole-buffer materialization instead of streaming, missing early
   pruning or filter pushdown, lock or event-loop contention, fixed thread pools
   on tiny batches and scale cliffs at production cardinality.

   Two checks are required, also when nothing seems slow:
   - **Growth sweep.** Time every main operation at two data sizes, ten times
     apart. Do the same with the width of the data: fields in a record, columns in
     a table, rules or synonyms in a setting. List each one whose time grows with the data, and say whether its
     answer needs all of that data. Without data at both sizes, trace the loops in
     the source and mark the result as not measured.
   - **Named patterns.** Go through every row of
     [Named patterns](references/resource-efficiency.md#named-patterns), from
     exponential growth and N+1 to retry storms. Give each row one verdict: found
     (`path:line` and growth), clean (what you searched or measured) or not
     applicable (why).

   When either one finds growth, read
   [Repeated scans](references/resource-efficiency.md#repeated-scans). Search
   memory, disk, transfer, communication and builds each by its section in
   [Resource efficiency](references/resource-efficiency.md), and check
   [Query, filter and ingest shortcuts](references/resource-efficiency.md#query-filter-and-ingest-shortcuts)
   for partition capability metadata, `OR` outer-scope pushdown, lazy ID-set
   resolution, streaming chunked imports and sound-superset SQL pushdown, also
   when another factor limits elapsed time: the waste found there often pays
   for speed too.

   For every factor with a wide
   gap, also propose at least one **redesign** that would close most of
   it, even when it replaces the current format, algorithm, storage layout,
   process model or protocol: do the work once ahead of time, index it, update
   only what changed, skip it, move it next to the data, or answer from a far
   smaller representation. Rank candidates by measured
   share of the factor's total and plausible end-to-end gain, distinguishing a 100x
   better component from a 100x better total.

2. **Simplification and anti-overengineering:** hunt dead code, pass-through
   wrappers, competing copies of one job, speculative flags, modes or caches,
   redundant defensive checks on trusted internal data and complexity-adding
   optimizations (custom caches, pools or fast-paths) that fail to beat a
   simpler shape. Start at the largest unit: for each subsystem, service,
   storage format, protocol, build step and major dependency, state the current
   requirement it serves and what would break without it, then sketch the
   smallest design that meets today's requirements and compare it with what
   exists. Look for one mechanism that can replace several. Report removable
   lines, files, concepts, modes and dependencies, largest first. Inspect
   callers, public contracts and live usage before proposing removal; report
   behavior-preserving simplification candidates (and test ablation in an
   isolated copy only when authorized) rather than deleting a feature on speed
   alone. Note obvious heavy or duplicate runtime dependencies and suggest
   `hr-dependency-audit` when a deep dependency audit is warranted.

   Before proposing to remove or weaken a check, trace where its input comes
   from, and read the repository's threat model and latest security audit when
   they exist. Keep a check that untrusted input can reach, or replace it with a
   cheaper one that refuses the same inputs. A wave that changes such a check
   gets a security review of its diff before it lands.

3. **Developer experience and agent experience:** evaluate choices for users
   first, then agents, then developers. Check zero-config defaults, per-file test
   startup overhead, single-command
   verification, stale-build or artifact-stamp guards, clean types and exports,
   fail-closed boundary validation, non-interactive CLI flags,
   machine-parseable and bounded/filterable output, actionable errors naming
   the bad field and next step without echoing values that may carry secrets, and concise `AGENTS.md`, `llms.txt` or README
   guidance. Drop cosmetic naming or prose nits; keep only findings with
   concrete edit-loop time, failure-rate or agent-context cost.
4. **Delivery, bundling and toolchain currency:** inspect installed toolchain
   versions, configs and manifests. When the project ships browser/web assets or
   uses JS/TS build tooling, first read
   [Web delivery and toolchain currency](references/web-delivery-and-tooling.md).
   For other stacks, audit compiler/linker profiles, runtime flags,
   allocator/compression defaults and current stable toolchain releases against
   official docs and release notes—never from stale memory. On Rust codebases,
   check `hr-rust` and its `oven-sh/bun` reference for prior-art patterns, Cargo
   profiles, lints and allocator or codec choices, verifying stable-Rust
   applicability and measuring before adopting. Skip web delivery on
   non-web repos and state why.

Done when every applicable track has file-and-line findings or an explicit
clean result, every main operation and every named pattern has its verdict, every factor with a wide gap has a candidate that would
close most of it or a corrected ceiling naming the constraint the estimate
missed, and every major subsystem has a keep, shrink, merge or remove verdict
with its reason.

## 3. Verify findings and build the ceiling table

Check every candidate finding against the live source before planning edits;
drop unverified or speculative claims. Before presenting a redesign or a claimed
gain of 10x or more, recompute its baseline, workload share and multiple from the
raw measurements, and check history for why the current code is that way. Label a
multiple that no prototype has measured as a projection. When delegation is
authorized and available, give this recheck to a fresh agent with the raw data
and source, not your report's reasoning; otherwise do it yourself.

When rejecting an imported pattern, name the constraint it violates—the
deployment class it cannot fit, such as embedded, memory-mapped, WASM or
zero-dependency—not only the verdict, so the next reader can tell whether the
same rejection applies to their project.

Then combine the tracks: check which layers each redesign would make
unnecessary, and which removals would close a performance gap.

Build one **factor-by-factor ceiling table** covering every tracked factor.
Never call a codebase "at the ceiling" when only the current format, transport
or architecture has been micro-optimized: separate the **current design floor**
(naming the architectural constraint that sets it, such as JSON-over-HTTP per
call, a single-threaded loop, a full scan or CSR shell hydration before data
fetch) from the **true hardware or algorithmic ceiling**.

Refine Section 1's estimates into the table. Anchor each bound with its limiting
physical or information-theoretic resource and a back-of-the-envelope derivation
or minimal bare-metal/no-op floor measurement, never an ungrounded peak hardware
figure. Mark unmeasured bounds `unknown` (with why) rather than inventing a
floor, and keep real remaining headroom visible.

In the headroom column, name the largest candidate for that factor, its expected
multiple and the arithmetic behind it. Bound every end-to-end claim by the share
of the total the change touches: removing 90% of the time gives at most 10x, so
a 100x total needs a design that removes at least 99%, often by several changes
together.

| Factor | Current | Current design floor (constraint) | True hardware / algorithmic ceiling (basis & math) | Remaining headroom (largest candidate, expected multiple & share math) | Trade-off |
| ------ | ------- | --------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------- | --------- |

Sort candidate work into two explicit groups, noting relative complexity and
reversibility so small safe wins stay distinct from large rewrites. Order each
group by expected gain or code removed, and never drop or bury a large candidate
because it is a rewrite: present it with its cost, its risk and the cheapest
experiment that would prove or kill it.

- **Zero-tradeoff wins:** pure waste or cliff removal, behavior-preserving
  simplifications with verified caller compatibility, batching,
  parallelism whose total CPU time and memory stay within `hr-benchmarking`'s
  run-to-run variation, lazy loading of unused code and verified config fixes
  that improve metrics without hurting another factor.
- **Tradeoff-bearing options:** changes that improve one factor at the cost of
  another, whichever it is, or that cost added processes or machines, code
  complexity, compatibility or format/API stability.

When an optimization hypothesis has an uncertain payoff or trade-off (such as
compression levels, dictionary sizing, chunking thresholds or compiler flags),
test it with a small isolated scratch A/B run under `hr-benchmarking`. Test a
redesign with a throwaway prototype of the hot path before planning its rollout:
use realistic data, produce the same output as the current code, and keep the
validation, authorization, locking and durability work the real path must do.
Compare it with the same portion of the current path, never with the full
workload. Run either only when authorized to run experiments, in a scratch copy;
otherwise describe the experiment in the report. Carry only measured winners
into Section 4.

**Get independent attempts for the hot paths that matter most.** When experiments
and delegation are authorized, give about three fresh agents the same starting
code, goal and checks, each in its own copy, without showing them each other's
work, an existing fix or the gain you expect. Compare them on checks they did not
see, combine the best ideas in a scratch copy, and carry only measured winners
into Section 4. Do this also for a path that already had a large win: start from
the code before that win and compare with today's. Skip it for ordinary paths,
because it takes about three times the work.

Done when every tracked factor appears in the ceiling table with every column
filled, every proposed change is classified as zero-tradeoff or
tradeoff-bearing with concrete evidence, and every redesign states its cost,
risk and cheapest deciding experiment.

## 4. Execute in waves with zero-regression checks

Skip this section in report-only runs. When implementation is authorized:

1. **Wave 1 — Prerequisites, simplifications and zero-tradeoff cliffs:** fix
   only defects introduced or worsened by the optimization work or genuine
   prerequisites that block it; report newly discovered security or production
   risks immediately and park unrelated pre-existing bugs or independent
   hardening under core rules. Execute in order so you never optimize code you
   are about to remove: (a) delete dead/redundant work and apply verified
   behavior-preserving simplifications, (b) remove zero-tradeoff algorithmic
   and I/O cliffs, including by zero-tradeoff redesign, then (c) apply delivery
   and toolchain config wins. When a Wave 2 redesign would replace some code,
   get the user's decision on it before tuning that code. Keep
   simplifications, algorithmic/hot-path changes and build/delivery config
   changes in separable commits (and separate PRs when landing large sweeps) so
   regressions bisect and review cleanly.
2. **Wave 2 — Approved trade-offs and redesigns that carry them:** take the
   largest approved candidate first and benchmark each on realistic workloads
   before adopting it permanently. Land a redesign in steps that each pass the
   equivalence checks (or the approved new contract where behavior changes).
   Delete a replaced internal design in the same wave. For a stored format,
   protocol or deployed service, keep the old path only until its data and
   callers have migrated, and record its removal as an open step.
3. **Post-wave simplification pass:** after an algorithmic or architectural
   wave lands, check whether caches, flags, adapters or tuning knobs built for
   the old bottleneck are now obsolete and delete them once verified unused.
4. **Verify at wave milestones across all factors:** screen individual edits
   cheaply with targeted runs or deterministic work counters (allocations,
   queries, emitted bytes, bundle bytes), then run the repository's tests,
   output-equivalence or golden checks and full repeated `hr-benchmarking`
   measurements at each wave milestone across _all_ tracked factors, against both
   the prior wave and the original baseline so cumulative drift stays visible. Prove equivalence two ways: old
   build against new over thousands of generated inputs, and each fast path
   against the full path in the same build. The second finds bugs both builds
   share. Before relying on either comparison, put a temporary fault in one side of
   it and show that it reports the fault, then remove the fault. If it misses the
   fault, widen the inputs or fix the comparison; equivalence stays unproven until
   it reports one. Include inputs that end exactly at, one below and one above each buffer,
   page and batch limit. Vary options and data shape, measure every shape at two
   data sizes, and widen the set of shapes before calling a wave clean: one change
   held or improved all 29 timed shapes and made an untimed one 45% slower. After
   a win, check its neighbours: the same operation after updates and deletes, its
   first and last page, with a filter, and every other place in that code with the
   same cause. A
   better figure counts only when it answers the same question, with the same
   ranking, completeness and durability; check that for a competitor's figure too.
   Keep the tests, golden outputs and benchmark inputs that judge a change fixed
   while making it. Changing one so it checks less needs the evidence in
   `hr-test-audit`'s audit-mode step 2. For test files, also run
   `bun <hr-test-audit's directory>/scripts/floor-guard.ts --base <baseline>`, and
   review golden outputs and benchmark inputs in the diff yourself. Keep the
   metric families separate: instruction counts are deterministic at fixed
   input, so even a few instructions per entry is real signal on that gate, but
   it is not latency, memory or disk evidence, and one blended "faster" number
   proves nothing. Waive known-variance rows by name in the report instead of
   dropping them quietly, and where a test is flaky prefer a deterministic floor
   derived from the input over an empirical threshold.
5. **When factors conflict, look for the design that needs no trade.** An edit
   that improves one factor and makes another worse beyond noise is not finished.
   Find what causes the regression, test a design without that cause, recover the
   loss on the same factor and workload, and measure again. Prefer a candidate
   that matches another on every factor and beats it on one, but keep the choices
   the user asked for visible, as `hr-benchmarking` requires. Aim for one good
   default: do not add a mode or setting to avoid the choice. If a worthwhile
   trade-off remains, show the measured alternatives beside the original baseline
   and ask. Revert any regression the user has not explicitly approved before
   landing.
6. **For durable state, test crash safety by simulation.** Where the work
   touches manifests, merges, compaction or other publish-and-recover machinery,
   add a deterministic simulation with fault injection—seeded schedules, crash
   points between steps, torn or corrupt generations—so recovery to a valid
   generation is proven repeatedly at test cost, not argued once.

Done when every authorized wave passes tests, equivalence checks and all-factor
milestone verification with no unapproved regression.

## 5. Iterate, escalate and stop cleanly

When the user asks to iterate toward performance ceilings, repeat
**profile -> re-rank gaps -> change -> simplify obsolete scaffolding -> verify
all factors**.

Small gains running out on the current design is a reason to move to a redesign,
not to stop. Before stopping, account for every redesign candidate for a wide
gap and every shrink, merge or remove verdict: landed, disproved (by a
prototype, arithmetic or live callers), waiting on the user's approval, or
declined or deferred by the user. A declined or deferred candidate is settled
for this run: keep its measured headroom and the user's reason in the report and
do not ask again. If a wide gap never had a feasible candidate, look for another
or correct the ceiling. With that done, stop when one of these conditions holds
for every tracked factor:

- remaining measured gains fall inside `hr-benchmarking`'s run-to-run variation
  floor or show diminishing returns relative to the stated goal;
- the factor reaches its verified hardware or information-theoretic bound (or
  the user's stated target);
- the next marginal gain would cost disproportionate code complexity, fragility
  or maintenance burden (a candidate that would close a wide gap goes to the
  user to decide);
- a genuine measurement, access or environment blocker prevents further
  verification (report it explicitly); or
- further headroom requires an unapproved or declined trade-off (disk, RAM,
  complexity, dependency, breaking format/API change or major upgrade).

When single-model iterations plateau on a complex or high-stakes codebase—and
`hr-multi-model-panel` is available and authorized—propose or run one read-only
panel pass fed with the exact phase timings, byte/bundle breakdown, current
ceiling table and already-tried/rejected experiments (with why they failed) to
surface missed cliffs, simplifications and hidden regressions without repeating
dead ends.

Done when every remaining gap and simplification verdict is accounted for as
above, with remaining headroom stated explicitly.

## 6. Report with evidence

Lead with the largest gains and removals, landed or proposed, and say plainly
which factors still have a wide gap and what would close each. Include all of
the following in the final report:

- **Before/after table and chart:** every tracked factor before and after,
  each row showing both absolute values with units (before -> after), the
  delta, and the delta %—never a percentage alone—for every metric family
  reported, framed against the previously released version of the package or project,
  not only the immediate pre-change tree; when both framings exist, show
  both—the pre-change tree for this change's own effect and the released
  version for cumulative progress or regression—plus a chart by
  `hr-benchmarking`'s chart and fallback rules when one moved outside noise.
  Keep metric families separate (instructions are not latency, memory or disk
  evidence), waive known-variance rows by name with the reason recorded, and
  give a regressed row an explicit ceiling and reason, never silent passage.
- **Release-over-release delta:** at each release, diff the
  benchmarks/results record against the previous release and produce a
  per-release version-delta summary (artifact or table) of per-change bench
  rows versus the last released version, each as absolute values with units
  (before -> after) plus delta and delta %; show it to the owner with the release
  report. Publishing chart embeds in public docs stays the project's call.
- **Simplifications and ergonomics:** deleted layers, modes, obsolete
  scaffolding or lines of code, developer and agent experience fixes and
  verified toolchain/config updates (naming exact versions checked).
- **Rejected and null experiments:** every discarded hypothesis or reverted
  experiment with its observed result and why it was dropped, so later sessions
  do not repeat dead ends.
- **Growth and named patterns:** the operations whose time grows with the data,
  and the verdict for each pattern, clean ones included.
- **Updated ceiling table:** per-factor distance from both the current design
  floor and the true hardware/algorithmic ceiling (with basis, `N/A` or
  `unknown` where appropriate).
- **Verification and limits:** exact commands, test/equivalence checks,
  unmeasured factors and any skipped non-applicable tracks.
- **Lessons and propagation:** record what worked, what did not and which
  measurements were wrong, each with its figure, in the record Section 1 reads
  when this run may write there (otherwise list them in the report).
  Automatically propagate every verified, generalizable performance, memory,
  build and simplification pattern and trap discovered on any project back into
  the owning shared skills and checklists (such as `hr-perf-simplify`, stack
  skills like `hr-rust` and any local findings record) after verification,
  without waiting to be reminded—using judgment to keep out narrow one-off
  project specifics, which belong only in the local record—or hand them up to
  the shared-rules or portfolio owner when working inside a product repository.
- **Peer sharing, live:** when several threads are actively working the same
  domain, also share each verified finding directly, queue-mode, with the
  concerned threads and the manager or coordinator thread. Send it at its
  terminal verified state—landed or measured, batch-complete, not a stage
  stream—with before/after figures, the exact commands, profiles and fixture
  scale to reproduce it, and what was tried and did not work. Queue-mode only:
  never steer a running turn that has a question pending. Peer sharing
  informs; ownership, priority and acceptance of ledger or record changes
  stay with the coordinator, and it never reroutes work. Name the recipients
  in the share's header and send one direct queue message to each—never assume
  a hub will fan it out. Each recipient acks briefly, which may ride its next
  terminal `done:` naming the batch; that ack is the peer-share exception to
  the usual no-reply `informs` contract. The sender records the open share,
  its recipients and a `recheck:` date in its own ledger, and re-sends once to
  a recipient whose ack is still missing after that recipient's terminal
  boundary or the `recheck:` date—never duplicating on an unrelated
  wake—noting the resend on its item. The coordinator records the batch,
  recipients and acks on its own coordinating ledger line.
- **Next step:** continue already-authorized work, or offer the next wave,
  remaining trade-offs, a panel or stopping, as core reply rules say.
