# Changelog

Notable changes to house-rules. Versions follow [semantic versioning](https://semver.org).

## Unreleased

### Changed

- After an upgrade, agents propose each new feature worth adopting as a trial: where it would go, what to measure, and which result would adopt it. They start one only when you pick it.

## 0.39.0 - 2027-01-02

### Changed

- With `release-batching`, agents measure time, memory, sizes and build time against the last release before every version bump, patch releases too. They show you the table, and nothing ships worse without your approval.
- `hr-rust` gives the settings that Bun's Mordant needs before its lints for lost errors report anything.
- For anything new, such as a dependency, tool, driver or runtime, agents look up the newest version and use it. They take a beta or release candidate when it brings a gain they can name, and go back a version only when something named does not work with it.
- Eight skill descriptions are shorter, by 472 bytes in all, so the skill list takes less room in every session. In a side-by-side test they were picked for the same requests.

### Fixed

- The open-work and handoff checks report a plan line whose mark only starts like a date or a number, such as `[0/3]` or `[2026-11-09 pending]`, which they used to skip.
- The ledger clean-up in `hr-what-next` no longer closes an item that waits on a line whose mark it cannot read.

## 0.38.0 - 2027-01-01

### Changed

- Agents build a feature for the whole kind of case, not only the example in the request: they list what the request leaves unsaid, cover it, test it and time it at the largest expected size. In blind tests this left 27% fewer hidden cases failing.
- `hr-perf-simplify` makes the work itself fast before it stores answers, and reports what a cache costs in writes, memory, stale answers and the first call.
- `hr-handoff` is well under half as long. Its seven-part outline stays in the skill, and the steps for low quota, pending waits, a full check and a move to another thread open only when they apply. In blind tests, sessions resumed from its handoffs answered more questions correctly.
- Agents give a large download a minimum speed, so one that slows to a crawl reconnects and resumes by itself.
- `hr-code-review` aims for every defect in a change: it first lists all the ways the change can fail, then works through the whole list. In blind tests on 15 merged pull requests it found 52 instead of 46 of 74 known defects.
- After a trial that makes pictures, clips, audio or pages, agents show the outputs in the reply before they give verdicts, after every batch.

### Fixed

- `merge-pr.sh` refuses a draft pull request. Where a repository lands by fast-forward push, it used to land one.
- `merge-pr.sh` no longer asks for a rebase when another fetch runs at the same time, and it says when it could not read the reviews instead of calling them open.
- The handoff check counts checklist lines written as `- []`, `- [wip]` or `- [ ]x`, which it used to skip while it reported complete coverage.
- The handoff check ignores examples in code blocks and numbered citations, and it accepts a plan kept as JSON.
- The command `setup` prints after a save runs on Windows under the default script policy, and it always applies the configuration you just saved.
- The open-work check reads `[x ]` as done and `[]` as open, and it reports a plan line with another mark, such as `[wip]`, which it used to skip.
- A personal rule can target a section whose heading starts and ends with quoted words.

## 0.37.0 - 2027-01-01

### Changed

- An action that must happen only once, such as a charge, reuses one request ID, and an unclear reply counts as unknown, not failed. A write that depends on a condition carries the condition and checks how many rows changed.
- Agents run the affected CI checks locally before each push where possible, batch fixes and report what only remote CI can check.
- When stuck, agents search saved records first, and they save a reusable fix as soon as they find it.
- To wait for another T3 Code thread, agents arrange a wake-up message instead of watching a whole folder tree.
- `hr-diagnosing-bugs` aims each fix at every way the code can cause that kind of failure, not only the reported case, and reports any case that still fails.
- `hr-perf-simplify` looks for a 1000x gain first. It compares at least three designs, and where experiments are allowed it prototypes the biggest remaining idea before it stops.
- `hr-perf-simplify` checks the cases around each win: after updates and deletes, the first and last page, with a filter, and other code with the same cause.
- `hr-perf-simplify` reports every metric with both values, the difference and the percentage, compared with the last released version too.
- `hr-perf-simplify` has more patterns for storage formats, background maintenance, parallel work and crash tests.
- `hr-perf-simplify` shares measured findings with other active threads that work on the same kind of problem.
- `hr-benchmarking` counts instructions by default for CPU-bound native and library code, and says where that does not help.
- `hr-rust` packs often-used structs when that measures smaller, and keeps fields that depend on each other private.
- `hr-test-audit` turns a fixed bug into a test over generated inputs where that fits, and looks for unstated assumptions.
- `hr-tdd` and `hr-test-audit` ask that a mock behave only in ways the real dependency can.
- `hr-audit-choices` names the principle behind a choice and the alternative it ruled out.
- `hr-better-accessibility`, `hr-better-layout` and `hr-better-typography` follow newer upstream advice: an invalid field keeps its error color while focused, repeated actions in their own table column need no border, and text width starts at `55ch`.

### Fixed

- **Security:** `hr-pr-followup`'s `merge-pr.sh --explain` no longer installs dependencies or runs the check of a pull request from a fork or with open review feedback.
- The `hr-pr-followup` landing check keeps counting an answer to findings in a review's summary after later pushes, and a refusal prints the comment to post.
- `hr-agent-guidance-audit`'s link check reads headings, anchors and links written as HTML, whatever their quotes and attributes.

## 0.36.0 - 2026-12-31

### Added

- `hr-browser-extensions` skill covering vanilla vs WXT/Vite+ Manifest V3 extension architecture, non-debug `manifest.json` self-auto-reload, CDP reload and tab refresh, zero-jank popup UI, native messaging and bundling/testing traps.
- `HR_PRIVATE_REVIEW_WAIVED` lets the landing check accept one commit without the private reviewer's review, while that reviewer's unanswered findings on earlier commits still stop the landing.
- `acp-panel-client.mjs` logs per-turn ACP `usage` objects to stderr (`[client] turn <n> usage <json>`) when a `session/prompt` response includes them.

### Changed

- Landing guidance requires verifying newly created or rerouted DNS hostnames against the serving authoritative nameserver for the expected record type and target before probing through recursive or local resolvers, preventing negative-TTL cache poisoning and stale-route checks.
- The `design-audiences` modifier moves its detailed MCP and agent-tool rules into a reference that asks tools to name the bad field, rule, accepted form and next step without echoing values that may carry secrets, judge MCP tools by their served compact schema and opening preview, and separate hard admission limits from inline delivery budgets.
- Agents are told to ask only what is yours to decide, to say how each option works and what it costs or interrupts, and to leave routine run settings and internal names out of questions.
- `hr-benchmarking` compares speed only at the same memory speed, repeats runs slowed by heat, tells mapped file pages from a program's own memory, and stops counting held-out cases that were used to choose a setting.
- `hr-rust` says how to compare a new stable Rust version with the old one, and how to add an optional feature that costs nothing while it is not used.
- The references cover safe `bunfig.toml` install settings, checking for outdated dependencies without changing anything, access logs before deleting a served file, and Bash array keys that `shfmt` changes.
- `hr-domain-modeling` starts only when you call it by name, and `hr-grilling` asks you to call it when you want ADRs or a glossary.
- `hr-plain-prose` keeps measurements and links to temporary files out of comments and error messages.
- The release procedure starts with a pre-release checklist (README, supporting docs, benchmarks, dependencies and tooling, documentation site, and a read-only `hr-perf-simplify` audit before initial, minor and major releases or after multi-PR feature or pipeline bursts on continuously deployed or untagged repositories) to finish before the release commit or wave close.
- Agents also compare peak memory when a change can move it, and ask again when a cost turns out larger than the figures you accepted.
- `hr-rust` has a reference on search engines and inverted indexes: what made them faster or smaller, and what did not pay.
- `hr-benchmarking` says how to shape made-up data like real data, and how to compare instructions and peak memory with the default branch as a check.
- `hr-benchmarking` warns of filters with one value, requests that no real client sends and sides with different parts, and `hr-perf-simplify` times every operation at two sizes to find work that an answer does not need.
- Agents look for patterns worse than N+1 by name, such as quadratic and exponential growth, amplification, stampedes and retry storms, when they write, review or audit code.
- `hr-perf-simplify` checks in every audit how each main operation grows and whether each named pattern occurs, reads past measurements first and records what it learned.
- `hr-perf-simplify` also checks how work grows with the number of fields, columns and settings, and `hr-rust` and `hr-sqlite` say how a search engine and a virtual table stopped such growth.
- `hr-perf-simplify` looks for limits that count only bytes, and for records that are kept although a later one replaces them.
- Agents record what performance work teaches at the end of each step, failed attempts included, where the next project will find it.
- Agents embed permitted local images in saved portable HTML reports where practical, keep external references as links, avoid relative or machine-specific paths and verify rendered images across views and script-driven states after moving or copying the file.
- `hr-perf-simplify` flags values, objects or lookups computed or fetched more than once in one operation, favoring computing once and passing them along over caching.
- `hr-perf-simplify` designs new parsers, hot loops, query paths and bulk ingest ceiling-first on the first pass instead of leaving speed to a later audit, and implementation and worker-brief guidance carries the same gate; verified generalizable patterns propagate automatically every time, with narrow one-off project specifics kept in the local record.
- `hr-rust` designs new parsers, hot loops, query paths and bulk ingest ceiling-first on the first pass, and propagates verified generalizable patterns automatically every time, keeping narrow one-off project specifics in the local record.
- Cross-session relay guidance covers proactive, batched `informs` updates to active threads when findings change shared assumptions or save substantial work, without routine chatter or private-to-public leaks.
- Agents check already-owned resources and their reuse or license rights, free alternatives and independent implementation before recommending a paid resource, and get explicit approval before spending.
- `hr-rust` adds seeded hostile-caller differential fuzzing for ports, secret-buffer zeroing and FFI `unsafe` isolation, and updates Bun's Rust component table through `webcrypto` and `StringDecoder`.
- Durable notes guidance puts reusable catalogs, inventories, structured research and lasting decisions in remote-backed repositories, keeps large binaries, licensed third-party assets, secrets and live databases in encrypted backups, reserves the local notes directory for ephemeral work and checks remote push or backup coverage before closing or handing off.
- End-of-reply checks explicitly reapply after completing an approved or selected option rather than ending on a prose next step, and `question-cards` stays immediately after `Offers` under `coreFirst`.
- GitHub Actions and `hr-rust` add a CI speedup checklist covering `[profile.test]`, PR builds without cross-crate LTO, path-filtered and targeted PR matrices, SHA-pinned caching, uncached releases, public self-hosted runner bans, consolidated test binaries, nextest test groups and configurable timers.
- `hr-rust` adds WebAssembly and binary-size rules for unstripped section profiling, compile-time dead-code gating, Brotli-11 wire-size checks, `opt-level = "z"` versus `"s"`, sort monomorphization and no-op clock guards.
- GitHub Actions guidance adds digest-pinned Playwright containers with `ubuntu-latest` versus `ubuntu-24.04` ABI guidance, and cached, time-boxed `apt-get` with mirror fallback.
- `hr-lessons-sweep` checks whether a lesson candidate would change an action on a different task and folds duplicates into existing lessons instead of staging new ones.
- `hr-lessons-sweep` prunes by a quality bar (high-signal, high-frequency or high-impact; everything else is noise), distills new principles only from two or more independent, actionable cases, still processes the verified items in a small sweep instead of manufacturing work to fill it, and adds an end-of-session Reflect step that routes learnings structural-first into checks, skills, durable notes or backlog items.
- `hr-sqlite` guards virtual-table `LIMIT` and `OFFSET` pushdown behind SQLite `>= 3.46.0` so older builds do not drop rows before residual `WHERE` predicates.
- GitHub Actions guidance adds parallel Linux Rust CI job splitting and scopes `cargo-nextest` retries to named timing- or residency-sensitive overrides instead of suite-wide `--retries`.
- `hr-rust` adds traps for missing `cargo:rerun-if-changed` paths, optional-codec benchmark guards, `cargo fmt --all` with excluded vendored crates, and `bun_malloc` debug residency flakes under `mold`.
- `hr-perf-simplify` and GitHub Actions guidance point Rust performance and CI work at `hr-rust`'s Bun-first checks, and GitHub Actions adds host-only `RUSTUP_TOOLCHAIN` pinning, guarded `actions/cache/restore` + `save` for built CI tools, native problem matchers and zero-install source lints.
- `hr-test-audit`, `hr-code-review` and `hr-writing-for-agents` guard against hidden test failures, subprocess deadlocks, incomplete sibling-site bug fixes, unverified refactors and mid-edit import-pruning hooks.
- `hr-rust` broadens its Bun-first check across Rust builds, profiles, lints, Miri, CI and hot-path idioms, and refreshes `references/bun-components.md` with verified compiler flags, pointer-cast lints, Miri, Mordant and workspace patterns.
- GitHub Actions guidance gates `pull_request` on fast Linux and regression checks, moves slow cross-platform matrices to default-branch pushes, manual dispatch and release tags, and aligns required status checks with `pull_request` jobs.
- GitHub Actions, `hr-rust` and repository-work guidance add trusted default-branch baseline cache seeding, overlapped digest-pinned container pulls, nextest slow-test prioritization, single-file test splitting, per-worktree `CARGO_TARGET_DIR` isolation, `[profile.quick]` functional loops and hot-file PR sequencing.
- `hr-rust` adds build profiling before linker or cache tuning, opt-in `sccache` worktree tradeoffs, `rust-lld` and `--no-fork` linker measurement, local `cargo-nextest` runs, artifact-identity trial checks, cross-worktree native-addon caching, isolated build-wrapper tests, and mixed-crate LTO, buffer-transfer and main-thread profiler rules.
- Release batching requires checking and updating pinned CI workflows, container images, runtimes, toolchains and build tools alongside package dependencies before every release commit, and re-running affected benchmarks when compiler, runtime or linker updates change measured behavior.
- `hr-rust` adds non-downgrading `--prefer-quick` build-mode and release-guard rules and the `cc-rs` `RUSTC_WRAPPER` dummy-compiler cross-check trap, splits source-indexing and native JS/TS binding notes into `references/` to keep `SKILL.md` under 38 KB, and repository-work guidance caps concurrent independent PR workers per repository at 3 to 5.
- Offer and question-card guidance mentions price only when an option spends money or changes billing, omitting `$0`, `free` and `no cost` filler when money is not a factor.
- `hr-rust` adds WASM zero-copy `Arc<Vec<u8>>` and `reserve_exact` buffer rules, cursor/`VecDeque` pagination over front `Vec::drain`, two-pass streaming archive writes with progressive temp-file unlinking, auto-detected per-segment capability metadata with `const`-generic inner loops, and automatic cross-project pattern propagation.
- `hr-perf-simplify` adds query, filter and ingest shortcut checklists (partition capability metadata, `OR` outer-scope remainder pushdown, lazy ID-set pre-resolution with cache-pollution guards, streaming chunked imports with `0o600` spools and sound-superset SQL pushdown).

### Fixed

- In a Codex session, the stop hooks check only a plan the session changed, not another project's plan that it only read.
- The landing check no longer stops on another reviewer's note that quotes a CodeRabbit section name.
- `acp-panel-client.mjs` waits briefly for a killed server to exit before terminating, and private-folder cleanup retries transient lock errors instead of overwriting the exit status on Windows.
- `hr-usage-report`'s `usage-by-model.ts` scans sibling `~/.codex_*` and `~/.codex-*` directories and `archived_sessions/` (with `--codex-sessions` override and rollout deduplication) and reads OpenCode v2 `session_v2`/`session_message` tables alongside legacy `message` tables, deduplicated by message ID.
- `acp-panel-client.mjs` treats Git's filesystem-boundary mount-point error (`not a git repository (or any parent up to mount point ...)`) as a non-git directory instead of failing launch.

## 0.35.0 - 2026-12-27

### Added

- The documentation has an overview, a first-steps page and a troubleshooting page, and is also a website: [docs.bompus.com/house-rules](https://docs.bompus.com/house-rules/).
- Opt-in `documentation-pages` modifier with a standard for the pages in `docs/`: which pages, one topic each, and how to write tables, charts and figures.

### Changed

- Agents open each pull request as soon as its own tests and review pass, instead of holding it until an earlier one is timed, tested or merged. Dependent changes open as a stack, and the full test suite runs once per stack before it lands.
- Agents have steps for work that goes slowly: find what everything waits for, drop repeated work, wait for events instead of fixed times, and check and land finished changes in groups. Confirmed review findings go back to the worker that wrote the code.
- Agents compare every change that can add cost, features included, with the default branch before it lands. They repair a loss first and ask you when one remains. A feature costs next to nothing for those who do not use it.
- A security fix must not slow ordinary use: agents measure it, check whether real uses need the safeguard, look for a design without the cost, and ask you when a cost remains.
- When a feature would repeat configuration or add special cases, agents first simplify the config, hook, plugin or library it builds on, and drop that change if the result is not simpler.
- Changelog entries compare with the last stable release that users could get, or, in a fork without releases, with the newest upstream release it contains. Before the first release, the changelog lists what the project does.
- The `skill-routing` modifier tells agents to load every skill that covers part of the work, even when the first skill they load names no other.
- The multi-agent reference tells agents to cancel a T3 delegate that failed on a usage limit and is no longer needed, because T3 can restart it when the limit resets.
- A review panel can skip models that are out of quota with `panel-plan.mjs --unavailable <alias>`, and a panel that allows fewer seats is planned with the seats it can fill instead of being blocked.
- The review panel recommendations list Claude Opus 5.6 and Sonnet 5.6, and mark the 5.5 versions as replaced.
- `hr-benchmarking` lets commands and other longer work take turns in short blocks, says what a disturbed run can still show, refuses versions that were not built alike, and keeps tests, builds and merges from reserving the machine.
- `hr-benchmarking` checks the test before it calls a model better or worse: it rereads disputed cases, has doubtful labels judged blind, gives each model its own cut-off and counts failed runs.
- `hr-benchmarking` explains how to find the step to speed up, how to tell a slow run caused by other programs from one caused by your code, and what to do when `perf record -g` fails for a normal user.
- `hr-perf-simplify` looks for waste in memory, disk, data transfer, communication and builds as thoroughly as in speed, finds lookups that go through a whole file or list for every item, and looks for a design without a trade-off before it asks you to choose.
- `hr-perf-simplify` tests each output comparison with a temporary fault before it trusts it, and keeps the checks that untrusted input can reach.
- `hr-rust` covers write paths and memory: finding the step that runs on one thread, handing it flat data, locks and Rayon, flushing and merging without extra copies, and finding memory that threads keep.
- `hr-rust` covers programs that analyze many source files, and Node and Bun addons: which mimalloc version is safe in one, and how to send batches from JavaScript.
- `hr-sqlite` has a section on smaller databases: row numbers instead of long text ids, redundant indexes and when compression is not worth it.
- `hr-design-exploration` loads the layout, typography, color, accessibility and writing skills before it draws, and `hr-stock-ui-audit` loads the matching ones before it makes or proposes a replacement.
- `hr-writing-for-agents` explains how a skill names the other skills its output depends on.
- `hr-writing-pr` gives a pull request without a template one layout: what changes, then `## Verification`, then `## Known limits` when needed.
- `hr-domain-modeling` names a generic noun such as "action" or "status" after the concept that owns it when it would mean two things in one context.
- `hr-read-reddit` reads a thread with a browser or from a cached copy when Reddit's feeds and the archive both fail.

### Fixed

- `hr-rust` lists the right C++ files for each of Bun's compression, image and text crates, and says which ones cannot be linked outside Bun without extra work.

## 0.34.0 - 2026-12-24

### Added

- Optional Claude Code hook, `scripts/reference-reminder.mjs`: the first time a session edits code, delegates work or opens a pull request, it names the reference to read. It never blocks.
- `hr-agent-guidance-audit` has a checker that lists links to headings that do not exist.
- `hr-agent-guidance-audit` has a checker that lists lines citing an upstream issue or pull request that closed after the line was last changed.

### Changed

- The npm page has search keywords and opens with the same description as the GitHub page.
- When you ask for a set of replacements or ideas to be evaluated, `hr-benchmarking` brings each one with a measured gain back to you as a choice instead of rejecting it on its own.
- `hr-rust` explains how to use Bun's Rust crates in your own project, with speeds measured outside Bun: zstd is as fast as the C library or up to 3 times as fast, and CRC-32 is slower than `crc32fast`.
- `hr-perf-simplify` counts CPU time as a cost, rechecks claimed gains of 10x or more from the raw measurements, and keeps the tests that judge a change fixed.
- `hr-extract-shared-steps` explains how to find copied functions with jscpd and which copies to leave alone.
- `hr-code-review` explains how a Claude Code reviewer subagent can skip your global rules, and which rules it then needs in its own definition.
- The repository-work reference warns that `set -e` does not stop a command in Claude Code's shell tool, and that a check started from a git hook can read the wrong repository.
- The implementation economy reference is grouped by kind of work, so an agent can read only the parts its change touches.
- **Check this if you use `land-when-done`:** it now says plainly that a pull request merges once its required checks pass and its review findings are answered. Before, its last line could be read as waiting for your word.
- `hr-writing-pr` asks before closing a pull request that a new one replaces, as `hr-pr-followup` already did.
- `hr-maintainability-review` and `hr-plain-prose` give the same test for a code comment, and `hr-plain-prose` leaves dashes in interface text to `hr-better-typography`.
- The T3 Code guidance on steering a waiting thread says which cases T3 Code has fixed.
- `hr-read-reddit` says that Reddit's feeds and the archive can now both fail, and what to do then.
- The review panel client accepts a `--timeout-min` below one minute, and names the argument it refuses.
- `hr-usage-report` reads each Claude transcript once for turns per task, not up to three times. Both of its scripts skip a transcript deleted while they read, and stop with an error on one they may not read.
- `hr-what-next` applies a ledger consolidation in one write, so a run that stops early leaves the plan unchanged. Its summary no longer has a `failed` count.

### Removed

- **Action needed if you list it:** `hr-ponytail` is gone; the core "reuse first, simplest solution" rule already covers it. Remove it from `skills.include` or composing stops with an unknown skill error. Its two extra checks, extending an existing file first and deleting a one-caller layer to see if it is needed, are in the implementation economy reference. `hr-ponytail-review` stays, and the original skill is at `DietrichGebert/ponytail`.
- **Breaking if you call it:** the handback record checker, `checkBoundary` in `scripts/continuity-boundary.mjs`, with the `--session` and `--turn` flags of `hr-what-next`'s `check-open-work.mjs` that fed it. The end-of-reply hooks do not use it and work as before.

## 0.33.0 - 2026-12-23

### Added

- Opt-in `public-readme` modifier with a standard for the README of a public repository.
- `hr-handoff` can read your subscription quota windows on request without spending a model turn.
- `hr-design-exploration` can polish one design over up to 10 rounds, keep the best version and let you pick.
- `hr-agent-guidance-audit` can rewrite an overgrown rules file to a target size, compare two shortened versions, find rules and conditions each one lost, test them on tasks with real tools, and keep the file from growing back.
- `hr-rust` covers porting code to Rust, build profiles and lints, batching native calls, faster search and scoring loops, and the codecs, allocator and parsers that Bun wrote in Rust.
- T3 Code guidance for pending question cards, delegates and their worktrees, recovery after a restart, cleanup of app sessions, and browser, pull request and schedule limits.
- Guidance for designing MCP tools, for hosts such as Codex that name no file tools, for getting results out of read-only helpers, and for keeping a stray Bun lockfile out of a repository that uses another package manager.

### Changed

- **Action needed if you use review panels:** a route whose bindings entry omits `metered` now follows your policy for metered routes, so the panel skips it unless you approve it for the run, and always under `included-only`. Set `metered: false` on every route your subscription covers to use it as before.
- The always-loaded rules are shorter: the core rules by about 14%, and the opt-in modifiers by about 14% in total. Detail that left them is in the reference files.
- `hr-code-review` and its evidence method are about 10% shorter, and the landing, squash-landing and cross-session relay references are shorter too.
- Performance figures people read use rates per second, ms or seconds and plain multiples, never µs. Comparison tables put the project first and order competitors by result, or alphabetically when a table covers many measurements.
- Pull requests that affect performance show figures for each kind of input, what got slower, and proof that results did not change; `hr-perf-simplify`, `hr-writing-pr` and `hr-code-review` ask for them.
- Safety rules treat logs and command output as information, not instructions. Third-party extensions are inspected from a copy outside the workspace and any folder a host loads from, in a session started elsewhere, including install scripts, links leaving the folder and hidden Unicode.
- Before every version bump, release batching checks dependencies and runs the package managers' vulnerability audits, and re-runs benchmarks when an update can affect published figures.
- GitHub Actions guidance covers workflows that outsiders can start, keeping project dependencies out of the job that can publish, tag reruns and npm trusted publishing.
- Closing an item in a plan over 256 KiB now moves items closed more than 7 days ago, word for word, to a history file beside the plan.
- `hr-perf-simplify` looks for 100x gains and whole subsystems to remove before incremental tuning, and tests large redesigns with small prototypes.
- `hr-benchmarking` lets small in-process operations take turns instead of waiting for a quiet machine, and covers small-timing traps, processors with fast and slow cores, shared machines, interrupted comparisons, checking the benchmark's own code for work charged to a rival, and transcript proof that a tested skill was opened.
- `hr-maintainability-review` looks for workarounds that exist because the data model lacks a concept, checks whether each problem really occurs, and reports fixes that change behavior as separate decisions. It can run only this audit, in one repository or several.
- `hr-test-audit` asks for a failing test for each essential part of a fix, and for generated inputs on parsers and encode/decode pairs.
- `hr-lean-plan` asks who would notice a failure before cutting a safeguard.
- `hr-writing-for-agents` tests a skill by what an agent does instead of menu choices, with enough runs for small differences and a real case beside invented ones.
- `tool-batching` reads each guidance file in its own call and re-reads any part a host cut from the output.
- Rules on steering notes, ending a turn, several question cards, unreachable review findings, naming models and searching MCP registries are clearer.
- Skill descriptions are shorter and trigger more precisely, including `hr-agent-guidance-refresh`, `hr-plain-prose` and `hr-usage-report`.
- The README is shorter; installation details and the modifier and skill catalogs are in `docs/install.md`, `docs/modifiers.md` and `docs/skills.md`.
- The README banner, social preview and overview diagram use larger text and plainer words.

### Fixed

- If you installed from `main` on 2026-12-23, sync again. The first shorter rules dropped some conditions, which are back: a landing offer counts only when you pick it, a worktree stays when a cleanup check cannot run, a mixed batch of live-data changes rolls back as a whole, and an upstream pull request is reviewed on its final diff.
- The merge check in `hr-pr-followup` no longer passes while your private reviewer has a finding only in its review summary; fix or answer it, then acknowledge that review.
- `hr-rust` warns that Bun can move small typed arrays that native code still points at, which returns wrong results.
- Bun guidance explains why `spawnSync` can wait for a background child.
- `compose.mjs` skips `__pycache__` directories when copying skills into `--skills-out`.

## 0.32.0 - 2026-12-21

### Added

- `hr-perf-simplify` skill for finding major performance gains and removing over-engineering across code, developer and agent workflows, browser delivery, and build-tool configs.
- `hr-rust` skill covering Rust release profiles, PGO trade-offs, memory/RSS control, on-disk encoding, and zero-dependency Bun/Node.js native bindings.
- `tool-batching` opt-in modifier for batching independent reads and edits, reading full files or large ranges, and avoiding redundant re-reads.
- Simplified changelog guidance for writing short, user-facing one-line entries grouped by category while keeping breaking changes and upgrade steps clear.
- Zero-dependency SVG generator (`scripts/make-banners.mjs`) producing accessible dual-theme README banners, overview diagrams, and the GitHub social preview.

### Changed

- `README.md` uses dual-theme accessible SVGs while retaining legacy PNG paths for published npm READMEs.
- `hr-ponytail` loads only on explicit `/hr-ponytail`, Ponytail, YAGNI, or over-engineering requests rather than every coding task.
- `hr-code-review` panel recommendations add OpenAI GPT-6.3 Astra and DeepSeek V4.1 Flash 1214 and mark `gpt-6.2-astra` superseded.
- `hr-sqlite` evidence notes add Bun 1.5.0, Node 24.24.0, and Node 26.15.1 reruns with unchanged checklist guidance.

## 0.31.0 - 2026-12-17

### Added

- Query, network, and growth-bound checks across implementation, code review, and benchmarking guidance.
- Explicit ban on tautological unit tests across authoring, test-suite audits, and code review.
- Requirement to verify both live deployment state and recorded inventories before deleting or retiring deployed services, routes, or scripts.
- Requirement to use distinct error codes for distinct failure branches when a codebase or API defines error codes.
- Requirement to include both a numeric before/after table and a visual chart directly in user-facing performance reports.
- Real-engine `EXPLAIN`, full role-by-caller authorization, and post-deploy error/slow-query verification rules.
- `hr-ponytail` turn-discipline guidance and contract-preservation guard.

### Changed

- Mid-task parking bans fixing or filing issues for unrelated findings during active work and presents remaining parked items in one grouped offer after the session finishes.
- Dependency and helper selection weighs performance alongside correctness and security, preferring fast maintained libraries for complex domains and small tested helpers for narrow utilities.
- Implementation economy and `hr-ponytail-review` ban redundant defensive checks and hot-path regressions on internal or trusted objects while keeping untrusted-input guards intact.
- `hr-better-*`, `hr-break`, and `hr-explain-interface` updated to upstream `jakubkrehel/skills` `f8457b0`.
- README image cache-busting (`?v=N`) rule extended to repository-relative image paths.

### Fixed

- `hr-code-review` recommendation refresh recomputes `task` and `rationale` for preserved superseded entries so offline `--check` passes when board metadata changes.

## 0.30.0 - 2026-12-13

### Added

- Post-landing stopping and goal-reassessment rules across core rules, offers, `hr-what-next`, and `hr-maintainability-review`.
- Upfront concern splitting and feature-first ordering so requested changes land before unrelated pre-existing hardening.
- Boundary-value testing checks in `hr-code-review`, central CSRF gate guidance, and workflow-comparison checks in `hr-maintainability-review`.
- `hr-pr-followup` `merge-pr.sh` fallback to executable `scripts/check.sh` when `package.json` has no `scripts.check`.

### Changed

- `hr-code-review` separates diff-caused blocking defects from non-blocking pre-existing hardening notes.
- Implementation economy and review rules scale validation to trust boundaries, skip speculative internal-corruption guards, and apply the two-round scope check when non-risky PRs grow over 50%.
- `hr-code-review` panel recommendations add Meta Muse Ember 1.1, mark `muse-wonder-full-1.0` superseded, and simplify refresh tooling to `--fetch` and `--check`.
- Guided setup selects `hr-benchmarking` when enabling `shared-host-load`, restores prior skill choices when undoing rules, and reuses one selection report per screen.
- `hr-agent-guidance-audit` and `evals/end-of-reply` tighten pruning checks so all-pass `--screen` ties are not prematurely marked for removal.
- `hr-ponytail` and `hr-ponytail-review` updated to upstream `DietrichGebert/ponytail` v5.4.0 (`4b36f09`), and `hr-grilling` updated to `mattpocock/skills` `1fffdf0`.
- `hr-pr-followup` leaves declined human reviewer threads open so the reviewer can reply.

### Fixed

- Direct composition rejects malformed or duplicate `skills.exclude` entries, `question-cards` without `coded-offers`, and conflicting `model-default-questions` settings.
- Review panel planner accepts JSON files with a leading UTF-8 BOM.
- npm package and composed skills exclude `hr-lessons-sweep` test files.

## 0.29.0 - 2026-12-09

### Added

- `data-writes` opt-in modifier requiring explicit approval, dry-run previews, exact record enumeration, and atomic pre-commit verification for live data mutations.
- Pull-request sizing targets (`<= 300` authored lines; `<= 150–200` for risky code), upfront risky-code isolation, round-1 `Known limits`, and two-round scope-cut stops.
- Duplicate-offer and in-flight release collision checks in `cross-session-relay`.
- Vue component/composable split guidance in `hr-maintainability-review` and behavior-vs-structure testing guidance in `hr-test-audit`.

### Changed

- Process hygiene, Bun runtime, and PR/bug-reporting references add port-owner verification, `nice -n 10` background builds, `gh pr checks` diagnosis, and browser upload fallbacks.
- `hr-agent-guidance-refresh` directs rereading governing references after compaction or resume, and `cross-session-relay` documents when guidance changes take effect.
- `hr-ponytail` and `hr-ponytail-review` require readable variable names and extending existing files; `hr-explain-interface` and `hr-diagnosing-bugs` stop live-state verification on browser attach failures.

## 0.28.0 - 2026-12-08

### Added

- Core and `hr-writing-for-agents` rules banning release-note blocks and copied live tool schemas or harness text inside operational guidance, backed by `test/doc-rules.test.mjs`.
- Direct-push allowlist verification pattern and fresh-worktree dependency/tool preflight rules in `rules/references/repository-work.md`.
- Bun command/flag verification (`--no-script` for `bun fmt`/`bun check`) and `vm.workingset_protection` memory-cap notes in runtime and host-load references.

### Changed

- Core Reporting requires local timezone conversion for every date and time shown to the user, including quoted logs, API outputs, ledgers, and question cards.
- `hr-better-*`, `hr-break`, and `hr-explain-interface` updated to upstream `jakubkrehel/skills` `185cb53`; `hr-domain-modeling` and `hr-grilling` updated to `mattpocock/skills` `72188b2`.
- `hr-code-review` panel recommendations refreshed for Google Gemini 4 Neon (5 runs per effort at high and xhigh).
- `hr-pr-followup`, `hr-writing-pr`, and `upstream-contributions` check PR open status before rebasing, search open PRs by touched files, and handle maintainer-closed PRs cleanly.
- Safety and privacy names `claude plugin validate <dir>` as a static extension-vetting example.

## 0.27.0 - 2026-12-04

### Added

- `hr-dependency-audit` manual report-only skill for inventorying and evaluating packages and vendored libraries before removal or replacement.
- Upstream input-contract checks before building code, metrics, or conclusions on an API, log stream, dataset, or telemetry feed.
- Verification rule requiring checks to be rerun after the last edit to what they cover, or reported as not rerun.

### Changed

- `hr-sqlite` evidence notes add synthetic driver, covering-index, and full-text comparisons across Node 24/26 and Bun 1.4.2/1.4.5.
- `hr-domain-modeling` updated to `mattpocock/skills` `fe3b143`, replacing ADR `Status` frontmatter with replace-and-delete guidance.
- `hr-lean-plan`, `multi-agent`, and reporting references tighten constraint definitions and deduplicate repeated workspace figures.

### Fixed

- `hr-pr-followup` `merge-pr.sh` reads the PR base commit from the REST API instead of `gh pr view --json baseRefOid` so older `gh` versions work.

## 0.26.0 - 2026-11-30

### Added

- `hr-read-x-links` `--replies` support (with `--max-replies`) for full conversations, self-threads, quoted posts, and multi-source fallback.
- `hr-read-reddit` mobile share-link resolution, subreddit-less `/comments/<id>` URLs, and keyless Arctic Shift archive fallback (`--archive`) when RSS feeds fail.
- Structural checks in `hr-maintainability-review` for competing implementations and circular or unowned shared state, plus boundary-lock steps in `hr-extract-shared-steps`.

### Changed

- `hr-benchmarking` requires reproducing published vendor claims on local baselines or labeling them as vendor claims, and labels observer PSI limits as provisional engineering budgets.
- `hr-domain-modeling` updated to `mattpocock/skills` `bbadaa6` to bold cross-referenced glossary terms.

### Fixed

- `hr-pr-followup` `verify-landed.sh` avoids exit `141` (`SIGPIPE`) in repositories with hundreds of worktrees.

## 0.25.0 - 2026-11-22

### Added

- Generated `hr-code-review` panel recommendations catalog (`refresh-recommendations.mjs --fetch`/`--check`) and weekly refresh workflow.
- `hr-read-x-links` browser-assisted reply reading with coverage reporting.
- `hr-handoff` wake-up and exact-access requirements for every pending wait.
- `hr-code-review` impact questions for file-mutating scripts and operator procedures.
- `hr-benchmarking` support for domain-specific machine benchmarks (`kcbench`, `sysbench`, `fio`, `pgbench`, Geekbench, STREAM).
- Per-run temporary directory isolation (`test/tmp-guard.mjs`) for `bun test`.

### Changed

- `hr-better-*`, `hr-better-interface`, `hr-break`, and `hr-explain-interface` updated to `jakubkrehel/skills` `672ae44` with contrast, form validation, and monospace width fixes.
- Implementation economy adds contract-trust vs boundary-validation rules, explicit approval before adding stored state or per-request work, rare-case rate sizing, and raising materially simpler alternatives once before starting.
- `hr-test-audit` flags copy, CSS class, constant-echo, library-behavior, and call-count assertions for deletion when touched unless they are the contract.
- `hr-pr-followup` `merge-pr.sh` and `check-pr-review.ts --expect-head` pin the reviewed head and base across the entire review and check sequence.
- `hr-what-next` and `stop-ready-work-check.mjs` share one `recheckField` parser so punctuated dates, latest-note precedence, and due re-checks behave consistently.

## 0.24.0 - 2026-11-15

### Added

- Core and `hr-what-next` tracking for approved unbuilt stages (`Approved, not built:` open ledger lines with `trigger:` and `recheck:`).
- Core and `multi-agent` rule barring delegated workers from sending offers or question cards directly to the user.
- Cause-chain evidence labeling, causal-link testing, and root-cause stop rules in `hr-diagnosing-bugs`.

### Changed

- `hr-better-*` and `hr-explain-interface` updated to `jakubkrehel/skills` `a72290d`.
- `hr-sqlite` evidence notes add Node 26.13.1 / SQLite 3.54.1 reruns for `PRAGMA optimize`, `synchronous`, and `backup()` vs `VACUUM INTO`.
- `multi-agent` and `hr-handoff` specify explicit pagination bounds for thread reads and clarify that a timed-out wait does not mean a worker finished.
- `hr-read-reddit` and `README.md` note the November 13, 2026 Reddit RSS cutoff and partial search fallback; `web-image-formats` clarifies `?v=N` parameter ownership.

### Fixed

- `hr-code-review` seat client passes `MODEL_PROVIDER` to Codex seats and instructs parents to omit secrets from saved review diffs.
- `multi-agent` thread read-back clamps start positions to `0`.

## 0.23.0 - 2026-11-11

### Added

- `acp-panel-client.mjs` version-file adapter resolution (`~/.config/seat-adapters.json` or `--adapters`) for `codex` and `claude` seats with integrity and path checks.
- `multi-agent` rule to fix the whole defect class in scope rather than one instance per review round.
- Enforced direct-push exemption from local review in Repository work for repositories whose push path proves commits touch only listed records or user-chosen values.
- `hr-handoff` rules for launching successor threads directly and settling/archiving outgoing threads once bindings transfer.
- Hand-off commit-SHA checks, read-first verification, and rejected-ideas tracking in `multi-agent` and `hr-agent-guidance-audit`.

### Changed

- **Breaking:** `acp-panel-client.mjs` replaces positional `<server-cmd-json>` with typed flags (`--seat-agent`, `--server-exe`, `--server-arg`, `--bin-dir`), refuses `PATH` lookup and package runners (`bunx`/`npx`; preinstall adapters and pass an absolute `--server-exe`), starts non-`agy` seats in empty private directories with `BUN_OPTIONS` hardening (`agy` still starts in the review root), and requires all six companion script modules beside the client.
- **Breaking:** Claude review seats now receive only `ANTHROPIC_*` and twelve allowlisted `CLAUDE_*` variables; pass other allowed variables via `ACP_PANEL_PASS_ENV` (`*_COMMAND`, `*_SHELL_PREFIX`, `*_HELPER`, and `*_AUTH_REFRESH` are always blocked; see `acp-client.md`).
- Core rules, modifiers, and skills tightened for direct error recovery, non-redundant landing guidance, and clearer approval wording.
- `hr-grilling` examples updated to lowercase coded option lists.

### Fixed

- `hr-pr-followup` `merge-pr.sh` continues landing verification when `git ls-remote` fails after merge instead of aborting early.

## 0.22.3 - 2026-11-09

### Changed

- `shared-host-load` sizes memory caps from live `memory.stat` (`anon` + `shmem`, swap, and working set) instead of reported peak plus 20%.

## 0.22.2 - 2026-11-09

### Fixed

- **Security:** Isolated Codex, Devin, and Antigravity (`agy acp`) review seats from user hooks and MCP servers (requires `seat-hooks.mjs` beside `acp-panel-client.mjs`; refuses Devin and `agy` on Windows and unrecognized `agy` invocations unless `--policy-option hooks-masked` declares the caller already isolated hooks and MCP servers independently); upgrade if reviewing untrusted checkouts.

## 0.22.1 - 2026-11-09

### Fixed

- **Security:** Started Claude ACP review seats with empty `settingSources` so hooks in reviewed checkouts' `.claude/settings.json` cannot run; upgrade if reviewing untrusted checkouts.
- Extended the npm publish visibility wait to 30 minutes to accommodate registry propagation delays.

## 0.22.0 - 2026-11-09

### Added

- Ten new skills: `hr-codebase-design`, `hr-domain-modeling`, `hr-grilling`, `hr-better-interface`, `hr-break`, `hr-explain-interface`, `hr-ponytail`, `hr-ponytail-review`, `hr-lessons-sweep`, and `hr-multi-model-panel`.
- `design-audiences` opt-in modifier ranking design trade-offs by users, agents, and developers.
- `skills/hr-code-review/scripts/opencode-seat.mjs` for running sandboxed read-only OpenCode review seats under bubblewrap on Linux.
- Allowlisted seat environments, `--no-web`, `--allow-reads`, `--policy`, and checkout-outside binary checks in `acp-panel-client.mjs`; launch from a trusted directory outside the checkout and mask Antigravity checkout agent folders before passing `--policy-option agy-masked`.
- Bulk-fetch parallelism, timeout, and rate-limit rules plus interface-simplification guidance in Implementation economy.

### Changed

- `hr-better-*` skills updated to `jakubkrehel/skills` `157da62` with WCAG 2 contrast defaults, logical properties, and copy patterns.
- Core test-gate rule treats zero-executed or all-skipped test runs as failures even on exit `0`.
- `hr-diagnosing-bugs` distinguishes legitimate inputs from invalid internal states; `hr-code-review` adds idempotency, lock-staleness, and cleanup-registration checks, and switches large-diff briefs from shell commands to diff files inside the review root.
- Legacy unprefixed skill checks apply only to skills shipped before this release so personal skills matching newly added names need no `skills.independent` entry.

## 0.21.0 - 2026-11-06

### Changed

- Upgrade rule covers apps, providers, and ACP agents as well as dependencies and toolchains, requiring release-note review before installing or landing upgrades.
- `multi-agent` prefers fresh worker briefs over conversation forks and forbids forking reviewers or panel seats.
- `hr-ordering-tests` directs enumerating code states and transitions before deriving invariants.

### Fixed

- `hr-benchmarking` `unit-observer.py` catches slow final-sample reads, missing storage counters, rounded budget overruns, and `--max-gap-s` below `1.5`.

## 0.20.0 - 2026-11-06

### Added

- `skill-routing` opt-in modifier for picking the best-fitting skills at task start and updating selection on new goals.
- `merge-pr.sh --wait [--timeout <minutes>]` polling for running PR checks and reviews.
- Pre-code contract checks, parallel multi-family first-pass reviews, and residual hand-forward rules in `multi-agent`.
- Bare test-gate execution rule (no piping into `head`/`tail`/`grep`) and README `?v=N` image cache-busting guidance.

### Changed

- `question-cards` sends a card beside the complete text offer on every offer when supported, referencing text-only material from the card question.
- `hr-code-review` independent review briefs name all contributing author models; `hr-maintainability-review` and `hr-plain-prose` add coupling and comment-history rules.
- Condensed always-on `periodic-updates` and `squash-landing` text with unchanged requirements.

### Fixed

- `acp-panel-client.mjs` ignores untracked `skills/system/` files written by Codex at session start while still failing on other Git status changes.

## 0.19.0 - 2026-11-03

### Added

- `text-only-questions` modifier (`--questions plain`) and `--questions core` setup preset.
- Core section markers (`core:` frontmatter and `"coreFirst": true`) and `compose.mjs --sizes` byte breakdown.
- Deferred procedure references for 12 core and modifier sections so `--out` keeps always-on rules compact while stdout stays inline.
- Supervisor requirement for long-running jobs so background work survives session restarts.
- Review-bot round limits in `solo-operator`, scheduled-task rules in `periodic-updates`, and CPU/memory cap sizing in `shared-host-load`.

### Changed

- **Behavior change:** Core rules no longer forbid host question-card tools by default; add `text-only-questions` (or preview `config set --questions plain`, save with `--apply --expect <revision>`, and recompose or reinstall) to keep text-only questions.
- `effort-estimates` and `periodic-updates` allow time figures only when backed by a named comparable finished run.
- `hr-benchmarking` and `hr-code-review` add serial-await/default-diagnostic hunting, shared-login usage caps, and evidence-backed review thresholds.
- Generalized owner-specific phrasing in `hr-sqlite` and `hr-handoff`.

### Fixed

- `merge-pr.sh` isolates its review gate from checkout `.env`/`bunfig.toml` files and resolves relative `PATH`/`GH_CONFIG_DIR` entries safely.
- `unit-observer.py` normalizes PSI rates per interval, fails closed on unreadable initial counters, and exposes admission limits as CLI flags.

## 0.18.0 - 2026-11-01

### Added

- Five new opt-in modifiers: `maintainer-edits`, `bun-runtime`, `compact-status`, `compact-reviews`, and `code-over-stale-docs`.
- Core rules for local pre-PR/pre-push review, ready-for-review PRs, self-claim drift searches, deploy-until-live tracking, automatic task cleanup, and single-paragraph replies.
- `hr-what-next` ledger consolidation (`consolidate-ledger.mjs`), in-place closure (`close-ledger-line.mjs`), and machine-checkable `done-when:` clauses (`done-when.mjs`).
- Opt-in Claude Code Stop hooks (`scripts/stop-claim-check.mjs` and `scripts/stop-ready-work-check.mjs`).
- `hr-benchmarking` `unit-observer.py`, runner-choice and pilot/short-run rules, and `hr-usage-report` `turns-per-task.ts`.
- `merge-pr.sh` direct `HR_PUSH_LANDED` pushes, detached-worktree head `scripts.check` execution, fork-remote support, `--explain`, required-check gating, and no-capacity bot skipping.
- `docs/assets/build-assets.ts` banner/social-preview generator and npm publish registry-visibility check.

### Changed

- **Breaking:** Folded `hr-split-to-prs` into `hr-writing-pr`; replace `hr-split-to-prs` with `hr-writing-pr` in `skills.include` (or remove it when already listed), confirm `hr-writing-pr` is not in `skills.exclude`, and update or remove any personal `hr-writing-pr` override.
- **Breaking:** `merge-pr.sh` now requires an explicit repository (`owner/repo#<n>`, PR URL, or `<n> --repo owner/repo`), and `merge-pr.sh` / `verify-landed.sh` reject the removed `--idle-primary` and `--preflight` flags.
- **Behavior change:** `check-pr-review.ts` no longer hardcodes a private reviewer or advisory check; export `HR_PRIVATE_REVIEWER` and `HR_ADVISORY_CHECKS` (JSON array of check names), verify the App login against actual reviews, and confirm the current head manually if discovery fails.
- **Behavior change:** Close-out `All done` no longer drops unasked items, and `shared-host-load` gates only performance measurements rather than ordinary work.
- `npm run check` now uses `bun fmt --no-script --check`, `bun --check`, oxlint, ruff, shfmt, and shellcheck (requires Bun 1.4.4+ for contributors).
- Excluded `docs/assets/` from the npm tarball and switched `coded-offers` to lowercase option codes (`1a`, `1b`).
- Expanded `hr-code-review`, `hr-maintainability-review`, `hr-test-audit`, `hr-plain-prose`, `hr-diagnosing-bugs`, and `hr-navigation-retro`.

## 0.17.0 - 2026-10-17

### Added

- `hr-what-next` `check-open-work.mjs` reports open or deferred items possibly resolved by a later done line (`resolvedLater` in `--json`).

## 0.16.0 - 2026-10-17

### Added

- `periodic-updates` requires arming status watchers at job launch and reporting total ETA updates.
- Repository eval additions: `periodic-launch` screening scenario and `EOR_KEEP_ENV` support in `claude.sh`.

### Changed

- `check-pr-review.ts` and `merge-pr.sh` block landing while any check on the head commit is unfinished, failed, cancelled, or timed out.
- Updated `docs/assets/overview.png` headline to "Working rules for coding agents".

### Fixed

- End-of-reply eval grader retains opening prose before leading read-only calls when grading `allowRead` scenarios.

## 0.15.2 - 2026-10-17

### Changed

- Split a long paragraph in the `hr-handoff` reconciliation reference to stay within the 900-character limit.

## 0.15.1 - 2026-10-17

### Changed

- `hr-handoff` reconciliation checker flags item lines outside `## Ledger` instead of ignoring them.
- `hr-what-next` open-work check runs text-only plan checks alongside lint errors instead of stopping early.
- Clarified empty offer lists in `hr-handoff` and deprecated flag comments in `merge-pr.sh` and `verify-landed.sh`.

## 0.15.0 - 2026-10-17

### Added

- `compression-codecs` opt-in modifier preferring zstd, brotli, then gzip with `Accept-Encoding` negotiation and starting levels.
- Repository work rule to verify and fetch the target repository's default branch before creating a branch or worktree.

### Changed

- **Behavior change:** Landing fast-forwards clean behind default-branch checkouts directly instead of waiting on other sessions, exiting `3` (`sync skipped`) when a local checkout is dirty or diverged.
- Deprecated `--idle-primary` and `--preflight` flags in `verify-landed.sh` and `merge-pr.sh`.

## 0.14.2 - 2026-10-17

### Added

- `SECURITY.md` security policy and private vulnerability reporting guidance.

### Changed

- Removed "Always-on" from README banner images to match the alt text and repository description.

## 0.14.1 - 2026-10-17

### Changed

- GitHub Actions reference adds pull-request concurrency cancellation and draft-PR skip guidance.
- Squash-landing procedure checks generic review-check completion instead of quoting CodeRabbit status text.

## 0.14.0 - 2026-10-16

### Added

- `hr-pr-followup` `check-pr-review.ts` gates on `cubic · AI code reviewer` checks alongside CodeRabbit.
- Release batching rule to check every package for unreleased commits before publishing.

### Changed

- Switched README release and npm badges to badgen and added header links matching the banner chips.

## 0.13.0 - 2026-10-16

### Added

- `web-image-formats` opt-in modifier preferring WebP where it saves bytes at acceptable quality.
- `hr-handoff` successor-thread reference for `v<N>` naming, binding transfers, and retirement.
- `hr-benchmarking` 3-to-5 alternating-run stopping rule, newest-stable candidate check, component-to-integration workflow, and JavaScript/profiling guidance.
- `hr-code-review` panel recommendations entry for Muse Wonder Full 1.0.

### Changed

- **Breaking:** `benefit-chart.py` now requires an explicit top-level `band` value in saved chart specs instead of defaulting to `0.03`.
- **Breaking:** `scripts/continuity-boundary.mjs` `checkBoundary(reply, state, context)` now requires version-2 handback records, host `context` (plan text, session id, turn id), and `hr-what-next` open-work receipts (`--json --session <id> --turn <id>`).
- Decision questions explain what changes and why it matters before recommending an option, and `hr-benchmarking` replaces its 3% default band with a declared variation criterion.

## 0.12.0 - 2026-10-14

Note: 0.12.0 was never published to npm (`ENEEDAUTH`); install `0.13.0` or later.

### Added

- Four new skills: `hr-sqlite`, `hr-usage-report`, `hr-forgotten-work-audit`, and `hr-research-shared-links`.
- Six new opt-in modifiers: `backlog-visual`, `backlog-outline`, `model-default-questions`, `periodic-updates`, `upstream-contributions`, and `cross-session-relay`.
- `hr-what-next` `check-open-work.mjs`, `hr-pr-followup` landing helpers (`merge-pr.sh`, `verify-landed.sh`, `check-landing.py`), `hr-code-review` review-panel tooling, `hr-writing-pr` `benefit-chart.py`, and pre-publish changelog/public-materials audits.

### Changed

- **Upgrade note:** Cross-session relay and update-notice rules moved out of core into the opt-in `cross-session-relay` modifier; enable it if you want them back.
- Core rules condensed ~5% while adding session-purpose parking, close-out summaries, and inline-reference parity.
- Improved installer validation and unchanged-skills handling (`install.sh`, `install.ps1`) and interactive `setup` skill auto-selection.

### Removed

- **Breaking:** Removed the `swarmail` modifier; remove it from `house-rules.json` via `config set --disable-modifier swarmail` followed by `--apply --expect <revision>`, or `house-rules setup`.
- **Breaking:** Removed the `hr-change-impact` skill (covered by `hr-code-review`); replace it with `hr-code-review` in `skills.include`.

## 0.11.0 - 2026-10-09

### Added

- First npm release of `@bompus/house-rules` with the `house-rules` CLI, bundled rules, skills, and docs.
- Interactive dependency-free `house-rules setup` CLI, versioned `panel` config preferences, and explicit `skills.include` selection.
- Eight new skills: `hr-what-next`, `hr-tdd`, `hr-design-exploration`, `hr-pr-followup`, `hr-split-to-prs`, `hr-manual-qa`, `hr-navigation-retro`, and `hr-issue-tracker-setup`.
- Bundled ACP v1 review client (`acp-panel-client.mjs`), `hr-pr-followup` review-feedback helpers, local-reference audit (`guidance-links.mjs`), and Linux/Windows benchmark attribution collectors.
- Core `GitHub Actions` section and exported `house-rules-references/` files beside `--out` output.

### Changed

- **Upgrade note:** `--out` now writes a sibling `house-rules-references/` directory that must stay beside the composed rules file; stdout remains inline.
- **Upgrade note:** Fresh starter config (`examples/person/house-rules.json`) selects eight skills and no modifiers; existing configs keep all shipped skills.
- **Upgrade note:** Core gained `## GitHub Actions`; personal layers defining that heading must add `replaces: GitHub Actions` frontmatter.
- Expanded `hr-benchmarking`, `hr-code-review`, `hr-maintainability-review`, `hr-agent-guidance-audit`, `hr-agent-guidance-refresh`, `hr-plain-prose`, and end-of-reply eval coverage.

## 0.10.0 - 2026-10-05

### Added

- `hr-progress-report` skill and `release-batching` opt-in modifier.
- `house-rules config` CLI for browsing, toggling, previewing, and safely saving modifiers, skills, and question preferences.

### Changed

- Preferred benchmark isolation over elevated priority and adopted release-batched `Unreleased` changelog entries.

## 0.9.2 - 2026-10-05

### Changed

- Made text-only questions explicit unless `question-cards` is enabled, keeping complete text offers alongside cards.

## 0.9.1 - 2026-10-05

### Changed

- Added compressed-swap and cgroup-ownership checks to Linux benchmark pressure guidance.

## 0.9.0 - 2026-10-05

### Changed

- **Breaking:** Renamed all shipped skills with the `hr-` prefix with no legacy aliases; update `skills.exclude`, personal overrides, and host links per [docs/skill-names.md](docs/skill-names.md).
- Composition refuses legacy exclusion and ambiguous personal override names; added `skills.independent` for generic personal skills kept beside `hr-` skills.

## 0.8.0 - 2026-10-05

### Added

- Five web UI skills (`hr-better-accessibility`, `hr-better-colors`, `hr-better-layout`, `hr-better-typography`, and `hr-better-writing`) with MIT notices and upstream provenance.

## 0.7.3 - 2026-10-05

### Changed

- Aligned benchmark resource-counter boundaries with measured work and required confirming unknown local resource limits before launch.

## 0.7.2 - 2026-10-05

### Changed

- Scoped shared-machine reservations to heavy local phases and isolated local benchmarks, excluding remote inference and light CLI waits.

## 0.7.1 - 2026-10-05

### Changed

- Clarified how message priority guides pausing vs continuing work without granting new authority.

## 0.7.0 - 2026-10-05

### Added

- Offline handoff reconciliation checker (`check-reconciliation.mjs`) verifying transcript and ledger coverage receipts.

## 0.6.5 - 2026-10-05

### Changed

- Required attributing own CPU, load, and memory in benchmarks before rejecting runs for competing work.

## 0.6.4 - 2026-10-05

### Changed

- Standardized benchmark starting runs and alternating repetitions for performance claims, plus benchmark-backed model fallback ordering for bug hunts.

## 0.6.3 - 2026-10-05

### Added

- Task closeout check to record reusable lessons with condition, action, and evidence.

## 0.6.2 - 2026-10-05

### Changed

- Required opening a new linked issue or PR and superseding the old one on major scope changes while keeping routine edits in place.

## 0.6.1 - 2026-10-05

### Added

- Portable bug-reporting guide (`diagnosing-bugs/references/reporting.md`) requiring minimal self-contained reproductions before filing issues.

### Changed

- Directed pull requests to start with the simplest adequate fix and justify complex performance changes with measurements.

## 0.6.0 - 2026-10-05

### Added

- `benchmarking` skill with portable comparison methodology and tool references.

### Changed

- Updated `shared-host-load` to allow light concurrent work and pause competing jobs instead of whole sessions.

## 0.5.20 - 2026-10-05

### Added

- Requirement to read repository templates and contribution guidelines before opening GitHub issues or pull requests.

## 0.5.19 - 2026-10-04

### Added

- Implementation economy replace-rather-than-wrap rule, reporting of silent choices, and readability/30-word sentence checks in `plain-prose`.

## 0.5.18 - 2026-10-04

### Added

- `diagnosing-bugs` premise-check rule requiring rerunnable falsifying evidence after two failed fixes on the same assumption.

## 0.5.17 - 2026-10-04

### Added

- Implementation economy rule to write an idempotent script when a change or analysis repeats across more than three targets.

## 0.5.16 - 2026-10-04

### Changed

- Split the `multi-agent` review-rounds paragraph to stay under the 900-character limit.

## 0.5.15 - 2026-10-04

### Changed

- Restricted follow-up model reviews in `multi-agent` to logic fixes, letting docs, comment, changelog, and test-only fixes ship on local checks.

## 0.5.14 - 2026-10-04

### Fixed

- Reduced false positives in `plain-prose` `scripts/check.mjs` across word tables, wrapped quotes, list labels, code spans, and elevation terms.

## 0.5.13 - 2026-10-04

### Fixed

- Kept existing hook-registered session names in the `swarmail` modifier instead of registering duplicate names.

## 0.5.12 - 2026-10-04

### Added

- `plain-prose` automated draft checker (`scripts/check.mjs`) flagging em dashes, colon reveals, curly quotes, filler phrases, and cue words.

## 0.5.11 - 2026-10-04

### Added

- Pre-naming registry and GitHub collision check in Core Writing before settling public package, command, repo, or MCP server names.

## 0.5.10 - 2026-10-04

### Added

- `writing-for-agents` rule to move mechanical constraints into automated checks and `read-x-links` source-vs-claim separation step.

## 0.5.9 - 2026-10-04

### Changed

- Updated `LICENSE` copyright holder name to Aaron Queen with unchanged MIT terms.

## 0.5.8 - 2026-10-04

### Added

- Initial seven-model `--baseline` end-of-reply eval results linked from `README.md`.

## 0.5.7 - 2026-10-04

### Added

- `--baseline` control arms (one-sentence and no-rules) to the end-of-reply eval runner.

## 0.5.6 - 2026-10-04

### Added

- Implementation economy rule to encode repeated mistakes in types, lint rules, tests, or helpers before prose.

## 0.5.5 - 2026-10-04

### Changed

- Required putting user-facing answers after the last tool call (or immediately before a closing question card).

## 0.5.4 - 2026-10-04

### Changed

- Required self-contained card option descriptions and text-only fallback when choices depend on images, tables, or code.

## 0.5.3 - 2026-10-04

### Changed

- Required complete text offers and coded card labels even when the user explicitly asked for questions.

## 0.5.2 - 2026-10-04

### Changed

- Split the first `effort-estimates` paragraph to stay under the 900-character limit.

## 0.5.1 - 2026-10-04

### Changed

- Required `effort-estimates` updates to show prior quotes alongside new evidence and label running job ETAs separately.

## 0.5.0 - 2026-10-04

### Added

- `question-cards` opt-in modifier for sending multiple-choice cards right after complete text offers.

### Changed

- Updated `coded-offers` to send question cards in the same reply as the text offer, and updated `house-rules-setup` to prompt for offer format early.

## 0.4.2 - 2026-10-03

### Changed

- Extended `effort-estimates` to cover all prose and worker estimates in session wall-clock time without quoting human developer days.

## 0.4.1 - 2026-10-03

### Added

- Core security vetting rule to inspect third-party plugins, hooks, script skills, and MCP servers locally before installing or enabling them.

## 0.4.0 - 2026-10-03

### Added

- `install.ps1` one-line Windows PowerShell installer, `.gitattributes` LF normalization, and Windows CI test runs.

### Fixed

- Prevented same-second installer reruns from nesting skill backups, and normalized Windows paths in `stock-ui-audit` findings.

## 0.3.0 - 2026-10-03

### Added

- `install.sh` one-line installer for Linux and macOS with Bun 1.4+ / Node.js 22+ selection and dated backups of prior skills.

## 0.2.10 - 2026-10-03

### Changed

- Tightened `effort-estimates` wording to stay under the 900-character paragraph limit.

## 0.2.9 - 2026-10-03

### Changed

- Required searching logs, plans, PRs, and transcripts for comparable finished runs before marking an effort estimate unmeasured.

## 0.2.8 - 2026-10-03

### Fixed

- Scoped end-of-task checkout checks to the session's own branches and kept app-managed checkouts out of cleanup reports.

## 0.2.7 - 2026-10-03

### Changed

- Broadened `plain-prose` description to trigger on short human-facing messages and replies.

## 0.2.6 - 2026-10-03

### Changed

- Updated `plain-prose` description to trigger on final task reports.

## 0.2.5 - 2026-10-03

### Changed

- Added multi-checkout tracking, unreachable-channel text handoff, and clarifications to `coded-offers`, `plan-files`, `scratch-on-disk`, and `writing-for-agents`.

## 0.2.4 - 2026-10-03

### Added

- `multi-agent` opt-in modifier for delegated worker checkpoints, reviewer standards, and cross-host cleanup checks.

## 0.2.3 - 2026-10-03

### Changed

- Updated `squash-landing` to handle review-body findings, avoid modifying the session's own checkout during integration, and update task records before retiring worktrees.

## 0.2.2 - 2026-10-03

### Changed

- Expanded `plain-prose` rules covering punctuation, cue-word tables, figurative language, unnamed authorities, and over-editing habits.

## 0.2.1 - 2026-10-03

### Fixed

- Fixed `stock-ui-audit` scanner comment/gradient edge cases, linear-time scanning on large files, and piped `--json` truncation.

## 0.2.0 - 2026-10-03

### Added

- Eight new skills (`api-exposure-check`, `change-impact`, `explain-code`, `extract-shared-steps`, `lean-plan`, `maintainability-review`, `plain-prose`, and `stock-ui-audit` with `scripts/scan.mjs`).

## 0.1.7 - 2026-10-03

### Changed

- Consolidated end-of-task checkout inspection to one command per checkout.

## 0.1.6 - 2026-10-03

### Changed

- Documented Node.js 22+ and Bun 1.4+ support and added Bun CI runs.

## 0.1.5 - 2026-10-02

### Added

- `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1) with private reporting.

## 0.1.4 - 2026-10-02

### Added

- GitHub issue forms for misread rules and script bugs, plus a pull request checklist.

## 0.1.3 - 2026-10-02

### Added

- `CONTRIBUTING.md`, GitHub Actions CI, and `v<version>` GitHub releases from `0.1.0` onward.

### Fixed

- Listed explicit test files in the README Node 22 test command.

## 0.1.2 - 2026-10-02

### Changed

- Clarified `swarmail` decline replies and safe between-step task pausing.

## 0.1.1 - 2026-10-02

### Changed

- Expanded `test-audit` authoring-gate examples for failure cases tests should catch.

## 0.1.0 - 2026-10-02

First public release.

### Added

- Core rules (`rules/core.md`) led by the end-of-reply check.
- Eleven opt-in modifiers (`coded-offers`, `effort-estimates`, `land-when-done`, `low-quota-handoff`, `no-attribution`, `plan-files`, `scratch-on-disk`, `shared-host-load`, `solo-operator`, `squash-landing`, and `swarmail`).
- `compose.mjs` (Node.js 22+) for composing core rules, enabled modifiers, and personal layers into one rules file and skills directory.
- Thirteen skills including `house-rules-setup`, plus the end-of-reply eval and example layers.
