---
name: hr-perf-simplify
description: "Audit and iterate a codebase toward hardware and algorithmic performance ceilings while cutting over-engineering, tuning web delivery (bundles, Lighthouse) and toolchain configs, and improving dev/agent workflows. Not for diff reviews, standalone benchmarks or structure-only audits."
---

# Performance ceilings and simplification

Push a codebase toward its real hardware and algorithmic performance ceilings
across every tracked factor while cutting over-engineering and improving
developer experience and agent experience. Keep every gain proven by
measurements and equivalence checks; never trade away correctness, safety or
clarity without explicit approval.

Respect the user's authorization boundary and core reply rules. When asked to
look, audit or find opportunities, keep the repository read-only and report the
verified findings and ceiling table (ending with an offer only when core rules
call for one; delegated workers return choices to their parent and never offer
to the user). Implement changes only when authorized.

Delegate specialist rules rather than restating them here, respecting each
skill's availability, authorization and invocation policy (suggest explicit-only
skills rather than invoking them unasked): `hr-benchmarking` for measurement
rigor, controls, noise floors and charts; `hr-maintainability-review` for
structure-only deep dives; `hr-dependency-audit` for package and vendored-library
weight; `hr-test-audit` for bloated or duplicate test suites;
`hr-multi-model-panel` for cross-family blind spots; and stack checklists such
as `hr-rust`, `hr-sqlite`, `hr-api-exposure-check` or `hr-better-*` when the
codebase uses those technologies.

## 1. Pin scope and measure the baseline

Record the revision, scope (whole repository, subsystem or package) and all
tracked factors before proposing or editing code. Check existing repository
benchmarks, profiling scripts, ADRs and git history first so you reuse existing
harnesses and do not re-test already-settled dead ends.

- **Speed and scaling:** hot-path latency (median and tail across distinct
  query or request shapes, cold vs warm), main-thread or event-loop stalls
  (responsiveness vs raw wall time), throughput, build/compile/startup time and
  realistic-scale behavior (not tiny fixtures alone).
- **Footprint:** steady and peak process memory (RSS vs heap vs file-backed
  cache), on-disk or index size and wire/transfer size.
- **Web delivery (when the repo ships browser assets):** initial and total
  compressed/uncompressed bundle size, chunk count, critical-path waterfall and
  Lighthouse / Core Web Vitals (LCP, FCP, INP, CLS, TBT).
- **Complexity and ergonomics:** size and structure of hot subsystems,
  build/test edit-loop time and CLI, API or documentation friction.

Profile where time, memory and bytes actually go (phase timings, per-file or
per-chunk byte breakdown, CPU/allocation profile or browser trace) and identify
the dominant limiting resource (CPU, memory bandwidth, disk IOPS/fsync, network
RTT, lock or event-loop contention) before hypothesizing fixes. In read-only
audits, inspect existing build outputs or run non-mutating measurements in an
isolated scratch copy so the working tree, `dist/`, caches and lockfiles stay
clean.

Done when every applicable factor has a baseline figure (or an explicit note
explaining why it could not be measured) and the dominant limiting resource is
named—or marked `unknown` with the missing profile or evidence identified.

## 2. Run parallel read-only audit tracks

When the host supports subagents and delegation is authorized, fan out
independent read-only audit tracks in parallel against the same pinned
revision. Otherwise run each applicable track sequentially in read-only mode
before editing anything.

Give every track the same brief context: the pinned revision, scope, Section 1's
baseline profile, byte breakdown and limiting resource, the read-only boundary
(no edits, no user offers), and one required finding shape (`path:line`,
measured workload share or static evidence, caller/contract impact, and
zero-tradeoff vs tradeoff classification). This keeps every track focused on
measured hot paths and surfaces cross-track conflicts cleanly.

1. **Algorithmic cliffs and hardware ceilings (10x-100x+):** hunt
   order-of-magnitude bottlenecks before micro-optimizing—`O(N)` or `O(N^2)`
   scans, unindexed lookups, default-on unused work (per-request diagnostics,
   query `explain`, tracing built before level checks, eager serialization of
   unread fields, heavy startup imports), I/O and network waterfalls (N+1
   queries, unbatched per-row commits/fsyncs, serial independent `await`s,
   full-state IPC instead of deltas), data-layout and allocation churn (buffer
   copies, boxing/GC pressure, missing zero-copy paths), whole-buffer
   materialization instead of streaming, missing early pruning or filter
   pushdown, lock or event-loop contention, fixed thread pools on tiny batches
   and scale cliffs at production cardinality. Rank candidates by measured
   workload share and plausible end-to-end gain, distinguishing a 100x faster
   component from a 100x faster total workload.
2. **Simplification and anti-overengineering:** hunt dead code, pass-through
   wrappers, competing copies of one job, speculative flags, modes or caches,
   redundant defensive checks on trusted internal data and complexity-adding
   optimizations (custom caches, pools or fast-paths) that fail to beat a
   simpler shape. Inspect callers, public contracts and live usage before
   proposing removal; report behavior-preserving simplification candidates (and
   test ablation in an isolated copy only when authorized) rather than deleting
   a feature on speed alone. Note obvious heavy or duplicate runtime
   dependencies and suggest `hr-dependency-audit` when a deep dependency audit
   is warranted.
3. **Developer experience and agent experience:** evaluate choices for users
   first, then agents, then developers. Check zero-config defaults, fast
   dev/edit-test build profiles, per-file test startup overhead, single-command
   verification, stale-build or artifact-stamp guards, clean types and exports,
   fail-closed boundary validation, non-interactive CLI flags,
   machine-parseable and bounded/filterable output, actionable errors naming
   the bad value and next step, and concise `AGENTS.md`, `llms.txt` or README
   guidance. Drop cosmetic naming or prose nits; keep only findings with
   concrete edit-loop time, failure-rate or agent-context cost.
4. **Delivery, bundling and toolchain currency:** inspect installed toolchain
   versions, configs and manifests across the repo's actual stack. When the
   project ships browser/web assets or uses JS/TS build tooling (Vite/Vite+,
   Rolldown, Oxc, TypeScript, CSS or asset bundlers), read
   [Web delivery and toolchain currency](references/web-delivery-and-tooling.md)
   before auditing lazy loading, splitting/inlining, bundle/Lighthouse metrics
   and bundler/compiler performance options. For non-web stacks (Rust, Go,
   Python, SQL, native services), audit compiler/linker profiles, runtime
   flags, allocator/compression defaults and current stable toolchain releases
   against official docs and release notes—never from stale memory. Skip web
   delivery on non-web repos and state why.

Done when every applicable track has verified file-and-line findings or an
explicit clean result.

## 3. Verify findings and build the ceiling table

Check every candidate finding against the live source before planning edits;
drop unverified or speculative claims.

Build one **factor-by-factor ceiling table** covering every tracked factor.
Never call a codebase "at the ceiling" when only the current format, transport
or architecture has been micro-optimized: separate the **current design floor**
(naming the architectural constraint that sets it, such as JSON-over-HTTP per
call, a single-threaded loop, a full scan or CSR shell hydration before data
fetch) from the **true hardware or algorithmic ceiling**.

Anchor each hardware or algorithmic bound with its limiting physical or
information-theoretic resource and a back-of-the-envelope derivation or minimal
bare-metal/no-op floor measurement—never an ungrounded peak hardware figure
that ignores mandatory syscalls, durability fsyncs, network RTT or browser
layout. Mark qualitative factors `N/A` and unmeasured bounds `unknown` (with
why) rather than inventing a floor, and keep real remaining headroom visible.

| Factor | Current | Current design floor (constraint) | True hardware / algorithmic ceiling (basis & math) | Remaining headroom and concrete mechanism | Trade-off |
| ------ | ------- | --------------------------------- | -------------------------------------------------- | ----------------------------------------- | --------- |

Sort candidate work into two explicit groups, noting relative complexity and
reversibility so small safe wins stay distinct from large rewrites:

- **Zero-tradeoff wins:** pure waste or cliff removal, behavior-preserving
  simplifications with verified caller compatibility, better parallelism or
  batching, lazy loading of unused code and verified config fixes that improve
  metrics without hurting another factor.
- **Tradeoff-bearing options:** changes that trade speed against disk, RAM,
  bundle size, caching granularity, build time, code complexity, compatibility
  or format/API stability.

When an optimization hypothesis has an uncertain payoff or trade-off (such as
compression levels, dictionary sizing, chunking thresholds or compiler flags),
run a small isolated scratch A/B test under `hr-benchmarking` (when authorized
to run benchmarks) and keep only measured winners.

Done when every tracked factor appears in the ceiling table and every proposed
change is classified as zero-tradeoff or tradeoff-bearing with concrete
evidence.

## 4. Execute in waves with zero-regression checks

Skip this section in report-only runs. When implementation is authorized:

1. **Wave 1 — Prerequisites, simplifications and zero-tradeoff cliffs:** fix
   only defects introduced or worsened by the optimization work or genuine
   prerequisites that block it; report newly discovered security or production
   risks immediately and park unrelated pre-existing bugs or independent
   hardening under core rules. Execute in order so you never optimize code you
   are about to remove: (a) delete dead/redundant work and apply verified
   behavior-preserving simplifications, (b) remove zero-tradeoff algorithmic
   and I/O cliffs, then (c) apply delivery and toolchain config wins. Keep
   simplifications, algorithmic/hot-path changes and build/delivery config
   changes in separable commits (and separate PRs when landing large sweeps) so
   regressions bisect and review cleanly.
2. **Wave 2 — Approved trade-off experiments:** benchmark each approved
   trade-off candidate on realistic workloads before adopting it permanently.
3. **Post-wave simplification pass:** after an algorithmic or architectural
   wave lands, check whether caches, flags, adapters or tuning knobs built for
   the old bottleneck are now obsolete and delete them once verified unused.
4. **Verify at wave milestones across all factors:** screen individual edits
   cheaply with targeted runs or deterministic work counters (allocations,
   queries, emitted bytes, bundle bytes), then run the repository's tests,
   output-equivalence or golden checks and full repeated `hr-benchmarking`
   before/after measurements at each wave milestone across _all_ tracked
   factors—comparing against both the prior wave and the original pinned
   baseline so cumulative drift stays visible.
   Prove equivalence two ways: old build against new over thousands of generated
   inputs, and each fast path against the full path in the same build. The second
   finds bugs both builds share. In a search engine it showed that asking for an
   exact count changed which results ranked first. Vary options and data shape
   (filters, counts, paging, several segments, deletions), time every shape at two
   data sizes, and widen the set of shapes before calling a wave clean: one
   change held or improved all 29 timed shapes and made an untimed one 45% slower.
5. **Zero-regression rule:** if an edit improves one factor while regressing
   another (latency, memory, disk/bundle size, build time or Lighthouse),
   recover the regression or revert the edit unless the user explicitly
   approved that trade-off.

Done when every authorized wave passes tests, equivalence checks and all-factor
milestone verification with no unapproved regression.

## 5. Iterate, escalate and stop cleanly

When the user asks to iterate toward performance ceilings, repeat
**profile -> change -> simplify obsolete scaffolding -> verify all factors**
until one of these stopping conditions holds for every tracked factor:

- remaining measured gains fall inside `hr-benchmarking`'s run-to-run variation
  floor or show diminishing returns relative to the stated goal;
- the factor reaches its verified hardware or information-theoretic bound (or
  the user's stated target);
- the next marginal gain would cost disproportionate code complexity, fragility
  or maintenance burden;
- a genuine measurement, access or environment blocker prevents further
  verification (report it explicitly); or
- further headroom requires an unapproved trade-off (disk, RAM, complexity,
  dependency, breaking format/API change or major upgrade).

When single-model iterations plateau on a complex or high-stakes codebase—and
`hr-multi-model-panel` is available and authorized—propose or run one read-only
panel pass fed with the exact phase timings, byte/bundle breakdown, current
ceiling table and already-tried/rejected experiments (with why they failed) to
surface missed cliffs, simplifications and hidden regressions without repeating
dead ends.

Done when every remaining gap is accounted for by one of the stopping
conditions above, with remaining headroom stated explicitly.

## 6. Report with evidence

Include all of the following in the final report:

- **Before/after table and chart:** numeric baseline vs after metrics across
  all tracked factors, plus a visual chart per `hr-benchmarking` whenever at
  least one tracked factor moved outside noise and the host can display visuals
  (following `hr-benchmarking`'s chart and fallback rules).
- **Simplifications and ergonomics:** deleted layers, modes, obsolete
  scaffolding or lines of code, developer and agent experience fixes and
  verified toolchain/config updates (naming exact versions checked).
- **Rejected and null experiments:** every discarded hypothesis or reverted
  experiment with its observed result and why it was dropped, so later sessions
  do not repeat dead ends.
- **Updated ceiling table:** per-factor distance from both the current design
  floor and the true hardware/algorithmic ceiling (with basis, `N/A` or
  `unknown` where appropriate).
- **Verification and limits:** exact commands, test/equivalence checks,
  unmeasured factors and any skipped non-applicable tracks.
- **Next step:** follow core reply rules—continue already-authorized work, or
  present an offer covering the next wave, remaining tradeoff-bearing levers,
  optional multi-model panel escalation or stopping cleanly when goals are met.
