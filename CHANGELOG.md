# Changelog

Notable changes to house-rules. Versions follow [semantic versioning](https://semver.org).

## Unreleased

- Added `hr-rust` (`skills/hr-rust/SKILL.md`), a measured checklist for Rust release profiles, PGO trade-offs, allocator/mmap RSS control, compact storage/indexing patterns, and zero-dependency Bun/Node.js native `cdylib` bindings.
- Switched `README.md` from raster banner/overview PNGs and the Playwright-dependent `docs/assets/build-assets.ts` to a zero-dependency SVG generator (`scripts/make-banners.mjs`) producing dual-theme accessible SVGs (`docs/assets/banner-{dark,light}.svg`, `docs/assets/overview-{dark,light}.svg`, `docs/assets/social-preview.svg`) and `docs/assets/social-preview.png` (`--png`), verified by `test/visuals.test.mjs` (retaining legacy `banner-dark.png`, `banner-light.png`, and `overview.png` for previously published npm READMEs referencing `HEAD`).

- `hr-code-review`'s `references/panel-recommendations.json` and `panel-recommendations.sources.json` are refreshed from the Bug Hunt board (fetched `2026-12-20`), adding OpenAI GPT-6.3 Astra (`gpt-6.3-astra` at `medium`, `high`, and `xhigh`) as the current Codex CLI seat, marking `gpt-6.2-astra` superseded, and adding DeepSeek V4.1 Flash 1214 (`deepseek-v4.1-flash-1214` at `low`, `high`, and `max`).
- New opt-in modifier `tool-batching` (`rules/modifiers/tool-batching.md`, off by default): batches independent search, read and edit calls in the same turn, reads whole files within the read tool's limit (or large ranges when larger) instead of small sequential slices, and avoids re-reading unchanged files already in context.
- `hr-sqlite`'s `references/evidence.md` adds a rerun of the driver, covering-index and full-text shapes on Bun 1.5.0, Node 24.24.0 and Node 26.15.1, with Bun 1.4.5 and the earlier Node releases as controls in a rebuilt harness. Bun 1.5.0 shows no confirmed regression against 1.4.5; `node:sqlite` on Node 26.15.1 runs a CTE read three times 3.1 times faster than `bun:sqlite` in a reduced script (reported as oven-sh/bun#51334), and the checklist advice is unchanged. It also reruns the small message store's `synchronous` FULL and NORMAL row on Bun 1.4.5 and 1.5.0: FULL about 3 times as slow per send at the median and 57% less throughput, with no change between the two releases.
- `hr-ponytail` now loads only when the user invokes `/hr-ponytail` or asks for Ponytail, YAGNI or less over-engineering, not on every coding task; the always-on `§ Implementation economy` rule still covers reuse and the simplest adequate solution. Invoked without a level, it runs at full. `evals/skill-descriptions/cases.json` adds three explicit requests and three near-misses (a bug fix, a small feature, a rename). In an isolated catalog with the skill-routing modifier, 3 runs per case, the near-misses picked it 7/9 times on Opus 5.5 and 5/9 on Sonnet 5.5 with the old wording and 0/9 on both with the new one; the explicit requests picked it 9/9 with both.

### Added

- Simplified changelog guidance for writing short, user-facing one-line entries grouped by category while keeping breaking changes and upgrade steps clear.

## 0.31.0 - 2026-12-17

- `rules/core.md` (`§ End of every reply`, `§ Finishing work`, `§ Session purpose`), `rules/modifiers/coded-offers.md`, and `skills/hr-what-next/SKILL.md` tighten mid-task parking to explicitly ban fixing or filing issues for unrelated findings during active work, keep parked items out of mid-task offers, and add one grouped post-completion follow-up offer for remaining unmoved parked items once the session's purpose is finished and any owned changes are landed (spin off into new top-level conversation(s), handle next in this conversation, file issues or drop, without investigating, acting on or dropping them first, keeping each parked ledger line separate); `evals/end-of-reply` adds `maxQuestions` and `requiredInOffer` and updates `scenarios/parked-after-purpose.md` and `grade.mjs` to check the grouped offer.
- `rules/references/implementation-economy.md`, `hr-code-review`'s `references/evidence.md`, and `hr-benchmarking` add query, network, and growth-bound checks across authoring, code review, and benchmarking: avoid added or duplicate calls on hot paths (N+1 queries, avoidable request waterfalls, `COUNT(*)` followed by loading the same rows, reloading in-memory records), bound queries, writes, queues, growing loops, and outbound or subprocess calls (`LIMIT`/pagination, batched writes, queue caps, timeouts/output caps, debouncing or cancelling superseded live-input fetches), verify query plans and index fit for new `WHERE`/`ORDER BY` clauses against write overhead (with real-engine `EXPLAIN` on large tables), and check worst-case input and deep-pagination scaling rather than small fixtures alone.
- `hr-ponytail` adds turn discipline (parallelizing independent lookups, targeted reads and cross-file edits, skipping re-reads of code already in context, grouping same-file edits when practical, and running targeted checks before the full required suite once edits settle) and a contract-preservation guard (keeping public field, parameter, key and error names unless changed by the task and covering every required case when minimizing diffs).
- `rules/references/implementation-economy.md`, `hr-test-audit`, and `hr-code-review`'s `references/evidence.md` explicitly ban tautological unit tests across authoring, test-suite audits, and code review (formula-mirroring, mock-echoing, asserting a constant equal to itself, or assertions that pass by construction or still pass when the covered logic is broken), requiring expected values from an independent specification, worked example, or real failure case.
- `rules/core.md` (`§ Implementation economy` reference trigger), `rules/references/implementation-economy.md`, and `hr-code-review`'s `references/evidence.md` require verifying both live deployment topology/state and any recorded deployment inventory before deleting, pruning, or retiring any deployed service, serverless worker, route, handler, cron job, or deployment script as unused or duplicate (asking when live deployment state cannot be verified), and flag deletions lacking both checks during code review.
- `rules/references/implementation-economy.md` and `hr-code-review`'s `references/evidence.md` require distinct error codes for distinct failure branches when a codebase or API uses error codes (except where an explicit external or public contract defines one shared code for a failure class).
- `rules/core.md` (`§ Reporting`), `skills/hr-what-next/references/reporting.md`, and `hr-benchmarking` (`§ Report and decide`) require surfacing both a numeric before/after benchmark table (baseline, after, benefit, latency or throughput, and memory/CPU where applicable) and a visual chart (unless every row is no clear change or the host cannot show visuals) directly in the user-facing reply or report for performance improvements and comparative evaluations, removing the three-variant chart floor in `hr-benchmarking` and prohibiting headline-multiplier-only summaries or tables left only in a pull request body or file.
- The `hr-better-*` skills, `hr-break`, and `hr-explain-interface` move to `jakubkrehel/skills` `f8457b0` (pins and notices updated across all eight bundles): ports upstream prose tightening and cross-skill deduplication (`outline-hidden` focus-ring checks in `hr-better-accessibility`, sticky-chrome `scroll-margin-block-start`/`scroll-padding-block-end` notes moved to `hr-better-layout`, clarified `position: sticky`/`fixed` header checks, `initial-letter` and verified focus-token wording in `hr-better-typography`, and collapsed color-ramp bullets in `hr-explain-interface`) while keeping local patches for unvendored sibling skills.
- `hr-code-review`'s `scripts/refresh-recommendations.mjs` recomputes `task` and `rationale` (from the stored `metric` planted total and `efforts`) when preserving a `superseded` entry whose live board rows are no longer present, so offline `--check` stays green if `board.task`, `noisePoints`, or `rationaleTail` changes in `panel-recommendations.sources.json`.
- `rules/references/web-image-formats.md` extends the README `?v=N` image cache-busting rule to repository-relative image paths (such as `assets/example.svg?v=1`) alongside `http`/`https` URLs.
- `rules/references/implementation-economy.md` and `hr-ponytail-review` ban boilerplate defensive checks on plain internal, freshly constructed, trusted JSON-parsed, or spread objects and internal/trusted lookup tables, and prohibit regressing tuned, hot-path, or per-request code with speculative guards, `Object.hasOwn`, extra `Set`/array-copy allocations, or unnecessary `async`/`await` wrapper frames on internal or trusted data: skip redundant guards on locals created in the same scope; prefer primitive value/type checks (`typeof map[key] === "string"`, `idx[key] === 1`), `Map`, or `Object.create(null)` over `Object.hasOwn` on plain `{}` primitive-valued maps; and reserve `Object.hasOwn` for plain `{}` lookups where an untrusted or valid missing key could hit an inherited `Object.prototype` value accepted by the consumer (`key in obj`, unguarded truthy/`!== undefined` checks, or `unknown`/object/function-valued maps) and custom/unknown-prototype iteration while keeping prototype-polluting writes blocked.
- `rules/core.md` (`§ Implementation economy` reference trigger) and `rules/references/implementation-economy.md` refine dependency and helper selection to always weigh performance: prefer the fastest adequate maintained library for complex or security-sensitive domains (crypto, auth/JOSE, rich-text editors, image codecs, database drivers, HTTP routers), prefer a small, tested in-repo helper for simple, narrow utilities outside those domains, include suitable existing, standard-library, and installed options, check existing benchmark records first, and benchmark candidates on the target runtime with realistic input shapes, anti-DCE sinks, repeated alternated trials (3 runs per candidate, extending to 5 if ranges overlap), outside-region output equivalence checks, and median/range reporting (self-contained even without `hr-benchmarking`), shipping the fastest behavior-equivalent option without compromising correctness or security.
- `rules/references/implementation-economy.md`, `rules/references/landing.md`, `hr-test-audit`, and `hr-code-review`'s `references/evidence.md` add three verification rules: do not trust small, in-memory, or alternate-engine fixtures to prove SQL query plans, real DOM/CSS interactions, or framework capability semantics (verify non-trivial SQL rewrites with real-engine `EXPLAIN` at realistic scale and UI/DOM wiring against real DOM behavior where feasible); check every affected role × caller/screen path when tightening authorization, capability checks, or route/action allowlists rather than relying solely on synthetic unit tests; and sweep live error, HTTP 4xx/5xx, and slow-query logs after deploying auth, SQL, or UI-wiring changes before declaring the deploy clean.

## 0.30.0 - 2026-12-13

- `rules/core.md` (`§ End of every reply`, `§ Offers`, `§ Finishing work`, `§ Implementation economy` pointer), `rules/modifiers/coded-offers.md`, `rules/modifiers/model-default-questions.md`, `rules/references/implementation-economy.md`, `hr-what-next`, and `hr-maintainability-review` add a post-landing stopping and goal-reassessment rule: reconcile only the original goal and already-approved or recorded open work rather than hunting for adjacent edge cases to fill an offer; require concrete real-world impact and an explicit stopping condition rather than a synthetic offline reproduction alone before recommending another fix, isolated validation round, or test-only follow-up (keeping real correctness checks and required review gates intact); group related low-value findings instead of splitting micro-PRs; and recommend stopping, closing out, or returning to the primary goal as `(Recommended)` when the goal is met and remaining ideas are optional diminishing-returns hardening (preserving follow-through on approved stages, real blockers, material risks, and explicit user requests).
- The npm package and composed skills now omit the `hr-lessons-sweep` test file. The `condense-turns.ts` utility stays in place.
- Guided setup selects `hr-benchmarking` when you enable `shared-host-load`. Scripted composition warns if the skill is missing and keeps your selection unchanged.
- The review panel planner accepts JSON files with a leading UTF-8 byte order mark. Project approval still checks the SHA-256 of the original file, including the mark.
- In guided setup, turning off the last rule that requested a skill restores its previous selection. Skills you toggle yourself keep your choice.
- Direct composition now rejects malformed or duplicate `skills.exclude` entries before writing output. Use a list such as `["hr-code-review"]` even for one skill.
- Guided setup reuses one selection report per screen and reads each skill’s description and invocation setting together.
- `hr-maintainability-review` can, on request during a whole-repository review, compare two workflows that promise the same outcome and report conflicting behavior separately from safe refactors.
- `hr-pr-followup`'s `scripts/merge-pr.sh` (and `references/review-helpers.md`) now falls back to running an executable `scripts/check.sh` at the pull request head when `package.json` is absent or has no `scripts.check` (keeping `package.json` `scripts.check` primary).
- Refreshed `hr-code-review`'s panel recommendations (`references/panel-recommendations.json`, `panel-recommendations.md`, `panel-recommendations.sources.json`) from the Bug Hunt board (fetched `2026-12-11`), adding Meta Muse Ember 1.1 (`muse-ember-1.1` at `high`, `xhigh`, and `max`, recommending `max`) as the current Meta Muse seat and marking `muse-wonder-full-1.0` superseded; and simplified its refresh tooling (`skills/hr-code-review/scripts/refresh-recommendations.mjs`, `scripts/refresh-panel-board.sh`, `scripts/publish-panel-board.sh`, and their tests), removing `scripts/refresh-files.mjs` (custom JSON parser, lock/transaction rollback scaffolding), the committed `references/panel-board-snapshot.json` raw board dump, and `refresh-recommendations.mjs`'s `--from-file`, `--deny-file`, and no-argument regeneration modes (leaving `--fetch [--board-file <file>] [--today YYYY-MM-DD]` and `--check`), while keeping weekly board refreshes and superseded/own-evaluation entry preservation intact.
- Direct composition rejects question cards without coded offers and conflicting model-default question settings, just like configuration preview.
- Simplified `test/tmp-guard.mjs` and `test/tmp-guard.test.mjs` to a minimal per-run `mkdtempSync` + exit-cleanup preload (`bunfig.toml`), removing the `/proc` boot-tick stale-sweep and permission-tree walker.
- `rules/references/implementation-economy.md`, `rules/references/repository-work.md`, `hr-pr-followup`, and `hr-code-review`'s `references/evidence.md` and `references/reviewer-role.md` close five complexity-ratchet gaps: exclude unused framework/CMS edge-case shapes no current or supported older writer produces and live data lacks; scale validation depth to trust boundary and blast radius (cooperative local-tool threat model for trusted operator inputs on local scripts, hooks, and internal admin controls, keeping strict validation on untrusted external files/data); accept millisecond read skew on internal read-only reports/catalogs/pickers unless a documented invariant needs an atomic snapshot; reuse shared test shims and avoid speculative micro-race suites past ~2× production changes; and extend the two-round scope check to non-risky PRs growing >50% after round 1.
- `hr-code-review`'s `references/evidence.md` adds checking values just below, at, and just above every threshold or limit against the rule the code itself follows (not only against examples in the issue or spec); `hr-pr-followup` leaves a declined human reviewer's thread open so the reviewer can reply; and `hr-ponytail` and `hr-ponytail-review` refresh their upstream pins and notices to `DietrichGebert/ponytail` v5.4.0 (`4b36f09`).
- `rules/references/implementation-economy.md` and `hr-code-review`'s `references/evidence.md` and `references/reviewer-role.md` prefer one central CSRF gate for authenticated web or AJAX write endpoints behind a shared dispatcher (an allowed state-changing method such as `POST`, plus either fail-closed `Sec-Fetch-Site: same-origin` with exact same-origin `Origin`/`Referer` fallback when absent or one session-bound unpredictable request-header CSRF token with credentialed CORS restricted to trusted origins) over bespoke per-form nonces, launcher-identity tokens, or clock-pinning checks repeated across handlers and modals, unless a concrete bypass or per-action threat requires per-action binding.
- `rules/references/implementation-economy.md` and `hr-code-review`'s `references/evidence.md` and `references/reviewer-role.md` rule out defensive code, locks, checks, and review findings (blocking or non-blocking follow-ups, locally or in independent reviews) for hypothetical internal-storage corruption no current or supported older writer creates or implausible micro-races on low-traffic or administrative paths; when a path is live and readable, check real data and frequency read-only first, rejecting zero-occurrence cases with no realistic trigger (or unwritten states) using that evidence or a `Known limit` and sizing positive-rate fixes to the measured count and window, while keeping boundary validation on untrusted external input, real authorization checks, and concrete bugs on realistic inputs.
- Upfront concern splitting and feature-first ordering: `rules/core.md` § Repository work adds splitting mixed concerns upfront and landing the requested feature or update before independent hardening of pre-existing or adjacent logic (while landing any real dependency slice first); `rules/references/repository-work.md`, `rules/modifiers/solo-operator.md`, and `hr-writing-pr`'s `references/splitting.md` add concrete examples and scope round 1–2 whole-class fixes, the two-round scope-cut stop, and clean-round gates to change-caused defects and unmet requirements (excluding non-blocking pre-existing follow-up notes).
- `hr-code-review` (`SKILL.md` and `references/reviewer-role.md`) instructs local and sub-agent reviewers to separate diff-introduced or diff-worsened defects, unmet requirements of the requested change, and missing required verification (blocking) from pre-existing hardening suggestions on existing or adjacent logic (non-blocking follow-up notes that stay visible without `BLOCK`ing the pull request).
- `hr-agent-guidance-audit` (`SKILL.md` and `references/prune-workflow.md`) and `evals/end-of-reply` (`run.mjs`, `README.md`) add lowercase generic caution without a named risk or action to the model-fit checks, require a scenario to reproduce the target failure and catch a known failing reply before treating a guardrail or check rule as a removal candidate, and report all-pass `--screen` ties without prematurely labeling them removal candidates.
- `hr-grilling` moves to mattpocock/skills `1fffdf0`: adds "every required fact has been looked up" to the stopping condition (1-line change since `72188b2`). No new files, commands, or network use.

## 0.29.0 - 2026-12-09

- Pull-request sizing, risky-code isolation and review-round stops (pointer-mode rules and skill-catalog descriptions unchanged): `hr-writing-pr` (`SKILL.md` and `references/splitting.md`) adds authored-line targets (`<= 300`, split past `300–400` unless indivisible; `<= 150–200` for risky code), upfront risky-code isolation and round-1 `Known limits` on risky or boundary-parsing pull requests; `rules/references/repository-work.md` (referenced from `hr-pr-followup`) adds whole-class fixes in rounds 1–2 on risky code, stopping after two consecutive rounds with new material findings to propose cutting scope before round 3 (preserving an unfiltered clean-review round afterward), and never pushing new commits past an automated reviewer's round limit without user direction.
- `rules/references/cross-session-relays.md` adds an "Avoiding duplicate offers and release collisions" section and the opt-in `cross-session-relay` modifier's pointer sentence adds its two triggers (default always-on rules unchanged): check active plans, open pull requests and coordinator records before offering follow-up or cross-repository decisions that another session may already own (deferring or handing context there when a matching record already has a pending offer, applicable decision or responsible owner while leaving unowned undecided backlog items eligible, or noting what could not be checked), and hold non-release next-cycle edits and merges while a repository has an in-flight release (without holding current-release blockers or urgent escalations).
- New opt-in modifier `data-writes` (`rules/modifiers/data-writes.md`, off by default): requires explicit authorization before live data mutations, dry-run output by default, exact record enumeration (including cascade and trigger effects) bound to each row's approved action—conditional `UPDATE`/`DELETE` atomically enforcing immutable ID, revision/creation token (when keys can be reused) and the full approval predicate including related records, verified pre-commit inside the transaction rather than upserts or unbounded `TRUNCATE`, plus conflict-failing inserts for approved proposed rows and atomic transactions for mixed batches—reporting verified IDs rather than generalizing from a sample, and surfacing aged stuck work for per-item human decisions instead of auto-retrying it.
- Process hygiene and guidance polish (reference and skill updates): `rules/references/coordination-and-isolation.md` adds confirming a port owner's recorded PID and working directory (`/proc/<pid>/cwd`, including task-owned scratch directories) before stopping it and checking own leftover processes' age, CPU, memory and parent when a checkout slows down; `rules/references/shared-machine-load.md` adds running ordinary background builds and checks under `nice -n 10`; `hr-test-audit` names `hr-tdd` when installed for the red-green loop; and `hr-agent-guidance-audit`'s `references/rule-placement.md` notes keeping each root-to-working-directory instruction chain under the host's configured size cap (Codex default `project_doc_max_bytes = 32768` UTF-8 bytes unless overridden).
- PR and bug-reporting references add operational details (pointer-mode rules unchanged): `hr-pr-followup` reads failing checks from `gh pr checks` rather than raw status rollups and compares red tests against the tested base parent (or merge-base for branch-only runs); `hr-diagnosing-bugs`' `references/reporting.md` adds the signed-in browser upload fallback (designated upload field when present, else text-field upload control) when `gh issue create --attach` fails without write access.
- Session-refresh, Bun and repository-work references add operational details: `rules/references/cross-session-relays.md` adds a four-row load-time table ("When a change counts") distinguishing stale sessions from refreshed ones; `hr-agent-guidance-refresh` directs rereading governing references whose exact text is no longer in context after compaction or resume; `rules/references/bun-runtime.md` documents pinned `oven-sh/setup-bun`, separating stdout from stderr plus `bun run --silent <name>` for JSON output, single-quoted `bun -e`, and verifying the prepared directory before `bun patch --commit <dir>`; and `rules/references/repository-work.md` says to verify suspected file damage by reading the working file directly rather than trusting a tool notice.
- `hr-maintainability-review` adds `references/component-splits.md` (linked from `SKILL.md`) covering Vue component and composable responsibility-boundary splits, composable encapsulation, local UI state versus composables, prop relay versus typed `InjectionKey` `provide`/`inject`, empty wrappers and reactive prop inputs (getters for `watch` and getter-aware composables, or `toRef(...)` when a composable expects a ref, distinguishing Vue 3.5+ destructured `defineProps()` from earlier versions).
- Testing, simplification and live-browser skills add targeted craft rules: `hr-test-audit` adds `references/behavior-vs-structure.md` covering contract boundaries versus internal stubs, stateful fakes and sink stubs, seeded private keys and silent dead spies; `hr-ponytail` and `hr-ponytail-review` require preserving readable variable names when simplifying, and `hr-ponytail` adds prefer-extending-existing-files and pre-commit removal trials for suspected speculative single-caller layers; `hr-explain-interface` and `hr-diagnosing-bugs` stop live-state verification on live-session browser attach failures instead of downgrading to `curl` or saved HTML (preserving `no-browser.md` for public static pages and independent source analysis).

## 0.28.0 - 2026-12-08

- The `hr-better-*` skills, `hr-break` and `hr-explain-interface` move to jakubkrehel/skills `185cb53` (the bundles upstream left untouched change only their pin): `hr-better-layout` adds a "Say which children shrink" section (`flex-shrink: 0` on icons and avatars, `min-width: 0` on the text child, `minmax(0, 1fr)` on a `1fr` track) and splits the grid and flex overflow row of its detection table into three (the older "Rows squeeze from the middle" block folds into the new section, keeping its badge and top-align advice); `hr-better-accessibility` adds the rule that a scroll container with no focusable content takes `tabindex="0"`, `role="region"` and an accessible name. `hr-break` omits upstream's new one-sentence pointer to `viewport-audit`, which is not vendored.
- `rules/references/repository-work.md` says to install the locked dependencies (for a Bun project, `bun install --frozen-lockfile`) and confirm the host tools a check calls are on `PATH` before the first check in a fresh worktree or clone, and to name each missing tool up front instead of letting a step fail with "command not found".
- `rules/references/repository-work.md` describes how a repository builds a direct-push path: an allow-only list of records, single values the user chose and generated files the repository's own command validates, read from the base commit; a validated generated file names its exact path, command and reason and shares its commit with no other path; the checker reads the file and its parent's copy from git objects and runs the command from the base commit's version of the checker; the push script resolves the base and head once, checks every commit in the range and pushes that head without force, rechecking when the remote changed after the fetch.
- `rules/references/bun-runtime.md` (the `bun-runtime` modifier's reference) says Bun's documentation can describe features the installed Bun lacks, so `bun <command> --help` and the version are checked before relying on a documented command or flag, and that `bun fmt` and `bun check` run a same-named `package.json` script unless `--no-script` is passed.
- `rules/references/shared-machine-load.md` (the `shared-host-load` modifier's reference) says a small memory cap can OOM-kill a job that only reads a file on a kernel with working-set protection (the XanMod `vm.workingset_protection` sysctl), so the sysctl is read, setting it to 0 needs the user's or administrator's confirmation because it changes reclaim for every user of the host, and a small cap is not relied on while it stays non-zero.
- Guidance stays free of copied runtime text and change history: the core Writing section (and `rules/references/writing-and-naming.md`) says never to append a release-note or "Since <version or date>:" block to guidance (rewrite the rule in place or delete the obsolete workaround) and never to copy a live tool schema, error message or harness-injected instruction into it (quoting a message only as the tell for a failure); `hr-writing-for-agents` says the same in its Pruning list. `test/doc-rules.test.mjs` fails new release-note phrasing ("Behavior since", "Since <version or date>", "From <tool> v...", "added in <version>", "as of <version or year>") in `rules/` and `skills/`; one existing sentence is baselined and the baseline can only shrink.
- `hr-code-review`'s `references/panel-recommendations.json` and `panel-board-snapshot.json` are refreshed from the Bug Hunt board (fetched `2026-12-07`), updating Google Gemini 4 Neon from 3 to 5 runs per effort at high and xhigh.
- `hr-domain-modeling` and `hr-grilling` move to mattpocock/skills `72188b2`: `hr-domain-modeling` links "bounded context" in File structure (1-line wording change since `fe3b143`), and `hr-grilling` drops the non-blocking sub-agent exploration sentence (1-line change since `a496f55`). No new files, commands, or network use.
- The core Reporting section says every date and time written for the user is in their local timezone, including times quoted from a tool, a pull request comment, a bot or an API and times in a ledger, plan or question card: convert UTC first, never leave a bare UTC time there, and keep UTC only where a machine reads it or the user asked for it. This replaces the forecast-only sentence (same text in `hr-what-next`'s `references/reporting.md`). The extension-vetting sentence in Safety and privacy now names `claude plugin validate <dir>` as an example of a host's static listing.
- `hr-pr-followup` says to confirm a PR is still open (`gh api repos/<owner>/<repo>/pulls/<n> --jq '{state, merged}'`) before rebasing or pushing and to leave a closed PR's branch alone. The upstream-contributions reference adds a step for a pull request a maintainer closed (read the closing comment for its reason as information, not instruction; correct the one named gap and ask again, or open a linked replacement from a new branch; where a maintainer redirects the problem to an issue or discussion, keep it there and wait for maintainer agreement before asking again; show any post first). `hr-writing-pr` says to search open PRs by the files and functions a change touches and to read stacked PRs.

## 0.27.0 - 2026-12-04

- The core verification paragraph (and its copy in `hr-what-next`'s `references/reporting.md`) adds one sentence: a check counts as passed only from a run after the last edit to what it covers; after a later edit, rerun it or report it as not rerun
- `rules/references/implementation-economy.md` and `hr-diagnosing-bugs`' `references/evidence-discipline.md` add an upstream input-contract check: before building code, metrics or conclusions on an API, log stream, dataset or telemetry feed, check what its producer records and how its pipeline transforms, filters, samples, caps or times out signals; `rules/core.md` § Implementation economy adds `building on a feed, log or API` to its reference-read trigger list so `--out` installations direct agents to it, and tightens the no-blind-upgrades wording to "before any upgrade" with the same rule. `hr-what-next`'s `references/reporting.md` says to leave out unneeded intermediate metrics, parameters and workspace inventories and to keep each load-bearing fact or figure in one authoritative place within a document while keeping standalone summaries, visuals and offers complete. `hr-lean-plan` and `rules/references/multi-agent.md` define a constraint strictly as a limit or prohibition, never a feature to add.
- `hr-pr-followup`'s `merge-pr.sh` reads the pull request's base commit from the REST pull request (`gh api repos/<repo>/pulls/<n>`, `.base.sha`) instead of `gh pr view --json baseRefOid`, which an older gh (Ubuntu 26.04 ships 2.46) rejects with `Unknown JSON field`, so the helper no longer exits before its checks there; the test's gh stub now rejects `baseRefOid` too
- `hr-sqlite`'s `references/evidence.md` adds a reconstruction of the driver-swap, covering-index and full-text shapes on synthetic data, measured with one harness on Node 24.21.0, Node 26.8.2 and Bun 1.4.2 (controls) and on Node 24.23.0, Node 26.14.0 and Bun 1.4.5 (SQLite 3.54.1): a CTE read three times and a per-source edge count run 1.9 to 4.4 times slower on the 3.54.1 builds of Node 24.23.0 and Bun 1.4.5 (micro-queries under 0.05 ms, so indicative; Node 26.14.0's medians stayed close), Bun 1.4.5 is 24% to 25% faster on the in-memory insert, and better-sqlite3 takes 19% to 20% less time on a file insert and 1.6 to 2.2 times as long in memory. The first figures stay as they were; the reconstruction cannot be compared with them.
- New skill `hr-dependency-audit` (manual invocation only, report-only): inventories an existing codebase's manifests, lockfiles and vendored libraries, separates runtime from build and development dependencies, traces real usage (static, dynamic and configuration references, reverse dependencies) before proposing removal, and gives each candidate one verdict (remove, consolidate, replace with a platform built-in, replace with a lighter package, or keep) with usage sites, lockfile or bundle weight, tradeoffs and a verification plan. Cryptography, sanitizing, time zones, database drivers, codecs and complex parsers stay kept by default. `hr-maintainability-review` and the implementation-economy dependency gate point to it.
- `hr-domain-modeling` moves to mattpocock/skills `fe3b143`: `ADR-FORMAT.md` drops the optional Status frontmatter and gains a "When a decision changes" section (write a new ADR that lists the old approach under Considered Options, then delete the old one; git keeps it) that also directs deleting any existing ADR failing the "Offer ADRs sparingly" bar in `SKILL.md`. It is the only change to the skill's folder upstream since `bbadaa6`.

## 0.26.0 - 2026-11-30

- `hr-benchmarking` says a published figure (a vendor chart, a README table, another project's report) was measured on its own baseline (tool version, operating system, hardware, input, timed region): reproduce it on the same machine and inputs before citing it, or label it a vendor claim and name what differs.
- `hr-benchmarking`'s `references/tools.md` labels the observer's 10 ms memory and 100 ms I/O full-PSI limits as provisional engineering budgets rather than calibrated interference thresholds, and names the flags that set them. The observer's behavior and defaults are unchanged.
- `hr-read-x-links` reads a whole conversation: `--replies` (with `--max-replies N`, default 50, up to 200) also loads the earlier posts of a thread, the author's self-thread, quoted posts and nested replies, with the direct and nested reply counts the API reports. When FxTwitter fails, a read falls back to vxTwitter, then X's syndication CDN, then oEmbed, and each answer must return the requested post ID. Photos and videos are not listed twice across sources, a secondary or empty `raw_text` no longer overrides the chosen post text, and images are downloaded only from X's HTTPS media hosts, written through a temporary file.
- `hr-read-reddit` resolves mobile share links (`/r/<sub>/s/<code>`) through the redirect, accepts `/comments/<id>` thread URLs without a subreddit, and sends failure messages to stderr in `--json` mode. When Reddit's thread feed fails or returns no entries (or with `--archive`), `thread` reads the thread from the keyless Arctic Shift archive and says so on stderr. Archive output marks each score "at capture" (and "within 24h of post" when the capture was that early; `frozen: true` in `--json`), and the skill states the limits: a snapshot that can lag, up to 2000 comments per read, no uptime promise or request budget, and no archive search.
- `hr-domain-modeling` moves to mattpocock/skills `bbadaa6`: the glossary format's example definitions name related terms in bold (`**Order**`) and a new rule says to bold other glossary terms inside a definition. It is the only change to the skill's folder upstream since `24fe0ef` (no new files, commands or network use).
- `hr-pr-followup`'s `verify-landed.sh` no longer ends a successful landing with exit 141 (SIGPIPE) in a repository whose worktree list is longer than a pipe holds (hundreds of worktrees); the default-branch holder lookup reads the whole list, and the first-line and substring checks on git's error text use shell expansion instead of `head` and `grep -q`.
- `hr-maintainability-review` adds two structural checks to `What to challenge`—competing implementations for one job (after confirming the copies share a contract) and circular dependencies or unowned shared mutable state (when a concrete reversal or ownership split removes them without a pass-through layer)—and notes mechanical guards in `Restructure` when a restructure removes a drifted copy or boundary violation. `hr-extract-shared-steps` adds a boundary-lock step after deleting old inline copies so callers add or note a cheap type or lint guard scoped to the extracted operation against re-drift when one exists.

## 0.25.0 - 2026-11-22

- `hr-code-review`'s panel recommendations catalog is generated: `skills/hr-code-review/scripts/refresh-recommendations.mjs` builds `references/panel-recommendations.json` from a source spec, a snapshot of the public Bug Hunt board (`--fetch` rewrites it) and the maintainer's own results (`--from-file` replaces them from a file of structured facts: a model and harness the spec lists, fixed choices and bounded numbers, with a deny file for private names; they live only in the catalog's own entries). `--check` fails offline when the catalog is not what those inputs generate, or when the references folder holds a file the spec does not list or any symlink. The refresh deletes only files it wrote, restores a file through a staged copy and keeps the before images when a restore fails, compares a stale lock's whole record before removing it, removes an interrupted run's before images, leaves the snapshot alone on an import, and refuses malformed board rows and a repeated key in a fetched board. The deny screen folds a capital sharp s and a sigma's final form like their lower-case pairs. A weekly workflow (`.github/workflows/panel-board-refresh.yml`) refetches the public board and pushes a branch for a maintainer's pull request only when it changed; it opens no pull request. The catalog holds the board's current Opus, Sonnet and Muse rows plus GPT-6.2 Astra and Gemini 4 Neon entries, and entries have a `kind`.
- The vendored jakubkrehel/skills text moves to revision `672ae44`: `hr-better-accessibility`, `-colors`, `-layout`, `-typography`, `-writing` and `hr-explain-interface` from `a72290d`, `hr-better-interface` and `hr-break` from `592aedc`, each upstream change merged against the local copy. `THIRD_PARTY_NOTICES.md` and each bundle's `NOTICE.md` name the new revision. Taken from upstream: each of the five `hr-better-*` skills' severity ladder and review format move into a new `reporting.md` that `SKILL.md` points to (the escalation wording that names `hr-better-interface` and the `Report Block` verdict stay as before); trims of restated rules and tables; accessibility's `novalidate` note for forms that render their own errors (the submit handler must then check every declared constraint), the `role="status"`/`role="alert"` equivalences folded into the list, `aria-disabled` and the destructive-confirmation exception to disabling submit; colors' note that `600` fills can fail 4.5:1 and that decorative border steps differ from a 3:1 input boundary; layout's peek-scroller formula; typography's compound-utility-only Tailwind sheet and a `leading-none` row limited to text of three or more lines; writing's pointer to the locale-formatting recipes; `hr-explain-interface`'s gradient search, widened to three levels of parentheses (a `color-mix()` holding a `var()` matches), and the file-based color sampling rule, with contrast from estimated colors reported as inferred; `hr-better-interface`'s evidence rule that a result following from declared values, such as a fixed `384px` panel at a 320px viewport, is a source finding, with its triggers exempt from the finding cap and the coverage table counting the findings the cap excluded; `hr-break`'s harness page showing every scenario on one page, and its mistakes table dropping rows that restate rules above it. Kept local: both `hr-better-interface` and `hr-break`'s routing to the `hr-better-*` skills with no `better-ui` or `better-motion` pointer (upstream's `better-motion`, `upskill`, `afk`, `variant` and other skills are not vendored), their local mistakes rows (server-to-client boundary, owned-server stop, viewport breakpoints versus containers), accessibility's 2.2.2 wording for auto-updating content, its essential-update exemption and the viewport-zoom clause, colors' per-hue `600` fill list and combination check for increased contrast, typography's and layout's lines that motion and hover styling are outside the skill, and `hr-explain-interface`'s stacking-context and pseudo-element guards, host scratch rule (no `mktemp` step) and computed-value theme comparison. Wording fixed after the private reviewer's pass on the pin adoption: `hr-better-accessibility` limits `novalidate` to forms whose submit handler renders the errors (a form that renders each error from the field's `invalid` event needs none) and carries the typed-name destructive-confirmation exception into `forms.md`, `semantics-and-aria.md` and the checklist; `hr-better-colors` puts the focus ring and input boundary in their own table row on the blue Radix step `9` (blue `8`, `#5eb1ef`, measures 2.33:1 on white and `9` measures 3.26:1; Tailwind `500` is 3.68:1) and says other hues are measured (Radix yellow `9` is 1.26:1), no longer gives the focus ring to the decorative `300` border step (`--blue-300` is 1.80:1), and resolves the class-based theme in one function (a saved choice wins, System reads the current query value) run at startup, on a choice change and on the system `change` event; `hr-better-typography` says `65ch` and the `max-w-md` / `max-w-lg` mapping assume a proportional font (in single-width monospace text the range is `60ch`–`75ch` and `max-w-md` holds about 46 characters; full-width glyphs take two cells, so a mixed-width line needs a rendered count), with a separate cheat-sheet row for monospace.
- `hr-read-x-links` says to read a post's replies as well: the script returns only the post and its quoted post, so the step opens the post in the host's browser tool, reads the replies it shows, compares that count with the post's reply count (a logged-out view stops at a login wall after a few), reads a reply cut at "Show more" through the script, and reports the replies it did not reach, or that it had no browser tool.
- `rules/core.md` § Implementation economy and `rules/references/implementation-economy.md` say three more things. Assume code the program calls and its callers meet each function's contract and add no handling for a violation, assert where a violation would corrupt state so the failure is loud, and still validate and handle input that crosses the program's boundary (users, network, files, other processes). Ask the user before a change adds stored state or work on every request (a new table, row, setting, marker or scheduled job, or an extra write or remote call per request), and size code for a rare case (a lost reply, two events in the same second) by how often it happens: measure the rate read-only when the path is already running and the event is visible, otherwise record it as unknown, and answer a review finding that needs such a case with a trace or a known limit stated in the pull request when either is enough. When the user's approach is materially harder or more fragile than one the agent knows, say so once before starting unless they chose it knowingly, then do what the user chooses (name the alternative and why; skip it for routine requests, for a choice the user already made knowingly and in a delegated worker, which reports it). The section's list of changes that read the reference first now includes stored state, per-request work and rare-case code. Three screening scenarios (`challenge-frame`, `challenge-frame-routine`, `challenge-frame-decided` in `evals/end-of-reply/screen/`) check that the last rule fires on an over-built request, stays quiet on a routine rename and does not re-argue a decided choice; their graders reject building before the alternative is raised and re-opening a decided choice, and `test/grade.test.mjs` pins that.
- `hr-handoff` says every pending wait in a handoff names its wake-up and owner (a pull request or CI watch, a delegated task's completion, a scheduled task with its time, or the user telling the session, which counts only when the user agreed to it), recorded with where it is delivered and checked to survive the handoff. A wait with none gets a watch or task only within what the request or the user's guidance authorizes (a handoff written only to save state schedules nothing); otherwise it is written as "no wake-up: <the decision needed>" and surfaced. Every pending check names its exact access (the machine and how to reach it, absolute paths, how to connect to a database or service, known traps such as a slow or hung mount). At a low-quota stop a missing one is written as "wake-up not set" or "access not recorded" instead of left out.
- `hr-test-audit`'s junk patterns name tests that assert copy or translations, CSS class names, a constant's own value, third-party library behavior, timing or call and render counts, or only that a removed feature, file, export or option is gone, unless that value or absence is itself the contract (a public API string, a documented limit, an exactly-once side effect, a security removal, a migration or a documented deprecation). The authoring gate says that when a change touches a test matching a junk pattern, the matching assertion is deleted (the whole test when nothing else survives) instead of rewritten to match new output, after the audit-mode step 2 fields are filled; an assertion that is the only guard of a credible regression, such as a time bound on a very large input, stays or is replaced. `THIRD_PARTY_NOTICES.md` and the skill's `NOTICE.md` record the post the idea came from.
- `hr-pr-followup`'s landing helper pins the pull request it reviewed. `check-pr-review.ts` takes `--expect-head <commit id>`: every read, at every poll, is compared with it, a read of another head ends the wait with the open item "head moved during the review" even if the head moves back, and the head it judged is printed as `judged head: <commit id>`. `merge-pr.sh` reads the head, base branch and base commit once at the start, runs the checker with that head, refuses when the checker reports another, and reads the three again after the repository's check, just before the merge or the push, refusing (rerun) when any differs. A base that advanced during the check is refused too, which a fast-forward push never refused when the new base was still an ancestor of the head. `references/review-helpers.md` states the windows that stay open: a caller's exemption decided before the helper reads the head, a caller's admin retry after a retarget there and back, the last milliseconds before the merge or push, a force-push of an identical commit, a retarget to another branch and back during the review reads, and a merge queue, which merges later against its own base.
- `hr-benchmarking`'s `references/tools.md` (and the skill's first paragraph) say that a question about the machine itself (CPU, memory, disk, a database server, a kernel build) may be timed by the program made for it, named with its version in the run plan like a runner: kcbench, sysbench, fio, pgbench, Geekbench or STREAM, each of which times itself. A hand-written timing loop is still not a runner, and a question about project code still uses Hyperfine, Tinybench or oha.
- `bun test` runs `test/tmp-guard.mjs` first (a `[test] preload` in `bunfig.toml`): every test's temporary folder (`os.tmpdir()`, children included, and `HOUSE_RULES_TEST_TMP` for the fixtures that read it) is inside one private folder per run, made inside `HOUSE_RULES_TEST_TMP` when that is set and otherwise in the system temporary folder, and removed when the run ends, so the `seat-adapters` and `turns` tests, which never removed their folders, no longer fill the shared temporary folder. The folder is made again before each test (`--rerun-each`). A run that was killed leaves its folder, which the next run removes after a day when its process is gone or its id belongs to a process that started later; the owner marker is removed last, and a folder whose marker does not name its run is kept. The run folders live in a folder only the user can write to: the base itself when it is closed to others' writes, else a private `house-rules-test-private-<uid>` subfolder of a sticky base such as `/tmp`, checked with `lstat`; a base is used as its canonical absolute path (links followed once, a relative one made absolute) and turns the guard off unless every folder on the way to it belongs to root or the user and is closed to others' writes or sticky. The folder checks read owners and mode bits only: on macOS an access list can give another user write or delete rights on a folder whose mode is 0700, and the guard does not see it, so use a scratch folder without one there (Linux POSIX ACLs act through the group bits, which the mode check covers). It is off on Windows and under `node --test`, which only imports its helpers.
- The `recheck:` date is read by one shared reader, `recheckField` in `skills/hr-what-next/scripts/plan-ledger.mjs`, which `scripts/stop-ready-work-check.mjs`, `skills/hr-what-next/scripts/check-open-work.mjs` and the plan snapshot all use. It reads the date-shaped prefix of the value, so a date followed by a period, bracket, comma or Markdown emphasis (`recheck: 2026-11-20.`, `**recheck: 2026-11-20**`) is not lost, and a quoted field label with no date (`` `recheck:` ``) does not hide a single dated quoted field. When a line carries several `recheck:` fields outside code spans, the last one is the current one (a line is a log, so the latest note wins), even when its value is bad; a quoted one counts only when it is the only one, a value in backticks is read, a longer name such as `last-recheck:` is no field, and the value must be a real calendar date that does not run into more digits (otherwise it is no date and cannot override another wait; a month 13 does not throw). The `done-when:` reader keeps its stricter grammar on purpose, and the stage-line parser stops a trigger clause only at the whole name `recheck:`. The stop hook reads an open item's `recheck:` date before its wait words: a date that is due (today or past) makes the item ready work even when the line also names a `trigger:`, `blocked-by:`, an owner or "waiting on" (an "Approved, not built:" stage whose recheck has come is no longer treated as waiting), and a date still ahead counts as a wait. A block caused by a due re-check, including one on another owner's item, names the line and date and tells the assistant to check what it waits on and update the record first. A plan with some waiting and some ready items still passes by default and blocks only with `Stop-check: strict`.
- `hr-code-review`'s `references/impact.md` adds a "Scripts and procedures" section with three questions for a change to a script that acts on files or to the text an operator follows (release, deploy, cleanup): do the check and the action read the same inputs, does the script ever empty a folder it was merely handed as an input or an output, and does the procedure name the operator's likely mistakes. Removing a folder the operator named for removal is fine when the script says what it will remove (listing or confirming it first is better); the reviewer tells the two cases apart and says where they read it. It is loaded at review time only; no always-on rule text changes.

## 0.24.0 - 2026-11-15

- An unbuilt stage of work the user approved (a later phase, "PR N", a follow-up pull request of an approved design) is open work, never a parked item. `rules/core.md` § Session purpose says to write it as its own open ledger line that starts "Approved, not built:" and carries a `trigger:` clause (with `recheck: YYYY-MM-DD` when the stage waits on another thread, and a `done-when:` clause, if any, last), and § End of every reply makes it a candidate for the offer when the stage before it lands and on every "next?". That line is the project's list, kept in the plan's Ledger with no issue. `hr-what-next` lists such lines in its open-work floor, and `scripts/check-open-work.mjs` prints them as "approved, not built", reports a deferred line that starts this way as a finding, and warns that an open stage line whose `trigger:` waits on another thread (an upstream, other or spelled-out "pull request 4", a maintainer) has no `recheck:` date (the date is matched in the line's raw text, so a date quoted in a code span counts). A stage line whose `trigger:` reads `pending local build` no longer makes an approved offer count as unanswered. The line is read by the new `scripts/stage-line.mjs`, which finds the `trigger:` clause outside Markdown code spans of any backtick length: a `;`, `recheck:` or `done-when:` quoted in a code span no longer ends the clause, and a quoted `trigger:` is not taken for the field. `hr-handoff`'s reconciliation reference says the checker carries these lines forward like any open line.
- A delegated worker never gives the user an offer or a question card. `rules/core.md` § End of every reply (which every session reads; the Offers replacements of `coded-offers` and `model-default-questions` cannot drop it) says the worker returns the choice, with options and a recommendation, in its final report to its parent, which decides or asks the user. The brief-contents rules in `rules/references/coordination-and-isolation.md`, `rules/references/multi-agent.md` and the `multi-agent` modifier say to put that in every worker's brief, the lines that treated a child's question as legitimate (the T3 delegated-task wake and the two-minute check) now treat it as a brief that lacked the rule or a child that broke it, and the `question-cards` modifier's answer-a-delegated-card line applies only when one was raised despite the rule.
- `rules/references/multi-agent.md` says a wait on a worker that times out is not a finished run: follow the tool's next step or wait again, and never act as if the worker had finished. Its T3 section states that on servers with pingdotgg/t3code #15622 `t3_thread_wait` and `delegate_task` `mode=wait` stop observing after 30 seconds by default and at most 45, returning the handles while the child keeps running.
- The T3 steps that read a thread or list threads state their own start, `limit` and `maxCharsPerItem`, so they read the same on T3 builds that differ in order and defaults (a read with no `afterPosition` returns the oldest items first on older builds and the newest first on newer ones; pingdotgg/t3code #33428). This covers `rules/references/multi-agent.md` (the child check, the progress and end-of-thread reads, a finished child's result) and `hr-handoff`'s `references/successor-thread.md`. A header-only read is `limit: 1`, `maxCharsPerItem: 1`, `runLimit: 1`; the end of a thread is read from `afterPosition` max(0, `itemCount` minus 60), highest `position` newest.
- `hr-code-review`'s seat client passes `MODEL_PROVIDER` to a Codex seat (codex-acp reads it to choose the provider for new sessions, and the narrowed environment dropped it; no other seat, and not `DEFAULT_AUTH_REQUEST` or `INITIAL_AGENT_MODE`, gets it). `references/reviewer-role.md` says the parent leaves protected paths (secrets, `.env` files, credentials) out of a large diff it saves into the review root and lists what it left out.
- `hr-read-reddit` and the README say that Reddit announced RSS support ends November 13, 2026, so feeds can fail, and tell readers to use the partial search fallback when one does. The README's dark banner and overview image URLs carry `?v=1`, per the `web-image-formats` rule (bump it in the commit that changes either image's bytes).
- `hr-sqlite`'s `references/evidence.md` adds a rerun of three measured rows (planner statistics after `PRAGMA optimize`, `synchronous` FULL against NORMAL, and `backup()` against `VACUUM INTO`) on Node 26.13.1 with SQLite 3.54.1. The first figures stay with their versions; the section says the new host, disk and data differ, so the gaps are not attributable to Node or SQLite, and it calls the ratios indicative because the observer rejected some phases. Planner statistics still fixed the query; the `synchronous` gap is 7.5 times on this disk, not 87.
- `hr-diagnosing-bugs`' `references/evidence-discipline.md` adds three rules for a chain of causes: label each claim measured, derived or inferred (an inference names the observation or report it rests on); test each causal link on timing, mechanism, magnitude and necessity (comparing occasions with the other inputs and state alike), and treat a refuted link as a dead theory unless a second cause could produce the same effect; and re-measure inherited numbers, holding claims about people or ownership to the same evidence as claims about systems. `SKILL.md` adds a stop rule for tracing a failure back cause by cause: stop at the step that names something you can change that would have prevented it (what produced a state that should never exist, or the code that mishandles a legitimate one), and merge steps past about seven.
- The `hr-better-*` skills and `hr-explain-interface` move to jakubkrehel/skills `a72290d` (each upstream hunk judged): accessibility words the 2.2.2 timer rule as upstream does (auto-updating content needs a control however long it runs), keeps WCAG's limit to content shown alongside other content and its exemption for essential updates, and says a custom dialog must render outside the `inert` container; colors' `@supports` example uses the same `oklch` value as the first; typography's `text-box` examples name both edges (`trim-start cap text`, `trim-end text alphabetic`), because a one-edge `cap` or `alphabetic` value is dropped. Left out: upstream's `100dvh` keyboard note in layout (its "stable chrome" advice conflicts with the sticky-footer recipe here, which the keyboard still covers on iOS Safari), upstream's `hit-areas.md` label rule (already here) and its `explain-interface` token recipe (this fork reads themed and computed values its own way).
- `rules/references/web-image-formats.md` says to use a version parameter the image host does not own (and to leave a URL alone whose host already uses `v`), and that a branch-pointing URL shows the base branch's image until the pull request merges (check the asset in the pull request's files) and can keep the old bytes up to five minutes after it. `multi-agent.md`'s read-back clamps each start to 0 and stops when it reaches 0.

## 0.23.0 - 2026-11-11

- Multi-agent review rule: when a confirmed review finding marks one case of a pattern (a late poll, a second account, a boundary value), fix the class, not the instance: list the other cases of that pattern within the task's scope as a table of inputs and expected results, check each and fix the ones that fail in the same round of fixes (a case outside the task is parked unless it blocks the task), instead of one case per review round. The always-on `multi-agent` modifier carries one sentence and `rules/references/multi-agent.md` the full rule.

- `hr-grilling`'s round example follows the coded-offers rules: each option is its own list item, with a lowercase code and "(Recommended)" right after the first one, and the acceptance lines use lowercase codes.

- `hr-agent-guidance-audit` adds the method lessons from a recent guidance audit: run the repository's own guidance checks first and read their numbers critically, read prior reports and the kept and rejected lists first, cite both sides of every contradiction, state a rule's discovery path before deleting it and grep the whole repository, installed adapters and layer sources for pointers before deleting a file, replace whole sentences and run the link and anchor check over the whole repository after a deletion, brief a delegated audit with the settled list and verify a sample of its claims, and treat zero recent use as a review prompt recorded in the kept list. A new `references/rule-placement.md` says what rule files hold: current behavior only, one owner per rule and a changing value written once, paragraphs over about 2.5 KB split one rule per bullet, end conditions on transition text, script manuals in script headers, no hand-kept directory indexes. No always-on text changes.

- Repository work: a direct push needs no local review when the repository's own enforced check proves every commit in it changes only paths or keys the user listed for direct push (records and single values the user chose). Enforced means the push goes through the repository's direct-push path, which runs the check and refuses to push when it fails (a push script that pushes only on a pass, a pre-push hook or a server-side rule); the agent uses that path and never bypasses it (a bypass voids the exemption), and a job that runs only after the push does not count. A pull request, a push the check does not prove, a repository with no such path and a change to the check or the list keep the local review; the existing exemptions (trivially mechanical changes, records of dated findings copied from cited sources) are unchanged. The sentence is in the core rules' Repository work text and the full rule in `rules/references/repository-work.md`.

- `hr-handoff`'s successor-thread reference says when a successor is started, where it goes and what happens to the outgoing thread. When the user has directed the move to a new conversation (their own words asking to hand off or rotate, or their choice of such an option) or a rule requires it, and the host can start a conversation, the agent starts the successor itself with the handoff prompt as its first message; ending with a prompt for the user to paste is only the fallback (the host cannot start a conversation, the start failed, or no move was directed: a pause, or a low-quota handoff with no successor chosen), an ambiguous direction (a move named without saying how) starts the successor and says so in one line, and a request only to write or save a handoff directs no move. The core rules' Repository work text says that request is the user's direction. The successor gets the outgoing thread's project (or none), environment, pin state, snooze, title series, and model and effort unless the user chose others, each read back. The outgoing thread is settled and archived without being asked, unless the user said to keep it or a check fails (a bound task, a pull request nobody tracks, unpushed work, a run in progress), as soon as the successor has accepted the handoff and holds what was bound to the old thread (scheduled tasks, pull request links and watches, pin position), read back, and nothing is running, queued or waiting in it; it does not wait for the successor's first report, a records pull request or an acknowledgement. A thread that launched its own successor settles as its last run and the successor archives it once that run has ended; a read-back that fails after the archive is repaired by unarchiving, fixing the item and archiving again. The receipt records each step. A T3 Code section names the calls: the launch tool cannot pin, and the pin is read from the state database, not the thread tools.

- `hr-pr-followup`'s `merge-pr.sh` no longer stops when `git ls-remote` fails after the merge has landed: it says it could not read the branch on the remote, leaves the branch, and still runs the landing checks, which name the leftover branch.

- **Breaking:** a Claude seat no longer gets every `CLAUDE_` variable. It keeps `ANTHROPIC_*` and twelve names: `CLAUDE_CONFIG_DIR`, `CLAUDE_SECURESTORAGE_CONFIG_DIR`, `CLAUDE_CODE_OAUTH_TOKEN`, `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, `CLAUDE_CODE_CLIENT_CERT`, `CLAUDE_CODE_CLIENT_KEY`, `CLAUDE_CODE_CLIENT_KEY_PASSPHRASE`, `CLAUDE_CODE_SKIP_BEDROCK_AUTH`, `CLAUDE_CODE_SKIP_VERTEX_AUTH`, `CLAUDE_CODE_EXECUTABLE` and `CLAUDE_CODE_SHELL` (the last two only as the canonical path of an executable outside the checkout; a bare name such as `claude.js` or `claude.exe` is dropped, since a runtime or Windows looks it up in the review root first). Every other `CLAUDE_` name is dropped, among them `CLAUDE_CODE_SHELL_PREFIX`, `CLAUDE_CODE_TEAMMATE_COMMAND`, `CLAUDE_RUNNER_CLAUDE_BIN`, `CLAUDE_CODE_EFFORT_LEVEL`, `CLAUDE_MODEL_CONFIG`, `CLAUDE_CODE_THINKING_DISPLAY`, `CLAUDE_AGENT_LOGS`, `CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS`, `CLAUDE_AGENT_ACP_IDLE_COMPACT_DELAY_MS`, `CLAUDE_AGENT_ACP_PROTOCOL`, `CLAUDE_CODE_USE_ANTHROPIC_AWS`, `CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD`, `CLAUDE_CODE_USE_FOUNDRY`, `CLAUDE_CODE_USE_MANTLE`, `CLAUDE_CODE_CUSTOM_OAUTH_URL`, `CLAUDE_CODE_OAUTH_CLIENT_ID` and `CLAUDE_LOCAL_OAUTH_*`; a caller that needs one names it in `ACP_PANEL_PASS_ENV`. The other agents' installed binaries and adapter sources were read for program-bearing names too and hold only Codex's `CODEX_PATH` (replaced by the client's wrapper), Grok's `GROK_SHELL`, `GROK_AUTH_PROVIDER_COMMAND` and `GROK_WORKSPACE_COMMAND`, and Cursor's `CURSOR_LOCAL_AGENT_API_KEY_HELPER` and `CURSOR_BEDROCK_AWS_AUTH_REFRESH`. A name ending `_COMMAND`, `_SHELL_PREFIX`, `_HELPER` or `_AUTH_REFRESH` is never passed for any agent, and Grok's `GROK_SHELL` is handled like the Claude overrides.

- **Breaking:** `skills/hr-code-review/scripts/acp-panel-client.mjs` takes a typed launch instead of a command: `--seat-agent codex|claude|devin|agy|cursor|grok|other` (required), `--server-exe ABSOLUTE-PATH`, repeatable `--server-arg`, repeatable `--bin-dir ABSOLUTE-FOLDER`, with the prompt, answer and review root as the three positionals. The first positional `<server-cmd-json>` is gone, and so is detecting an agent from a command (`seatAgent`, `mayStart`, `mayStartAgy`, the shebang and `bunx` checks, `cleanPath`, `pathExecutable`, `bunHardened`): the client never reads `PATH`. Programs come from the system's folders and each `--bin-dir` and run by absolute path, as the canonical file that was checked (a program in, or linking into, the checkout is refused; the checkout is recognised through `link/..`, bind mounts of the whole checkout and `PATH`-separator names). The server's `PATH` is one private folder of links to the programs those folders hold, none from the checkout. Its environment is the allowlist, with every path-valued variable absolute and outside the checkout (a relative or checkout-inside value, or a `file:` URL into the checkout, stops the launch), and any other variable is refused when its value, or an element of it, is an absolute path inside the checkout; a variable named `*_EXECUTABLE`, `*_EXE`, `*_BINARY`, `*_BIN`, `*_PROGRAM` or `*_SHELL` is passed only as the canonical path of an executable outside the checkout (a relative path with a separator, such as `bin/claude`, stops the launch; a bare name is dropped with a note on stderr); `NODE_OPTIONS`, `NODE_PATH`, `BASH_ENV`, `ENV`, `LD_*`, `DYLD_*` and the start-up variables of Python, Ruby, Perl and Java are never passed. A `codex`, `claude`, `devin`, `cursor`, `grok` or `other` server starts in an empty private folder and gets the review root only as the session's working directory, so a Bun process finds no `.env` or `bunfig.toml`; `agy` still starts in the review root. Every seat also gets `BUN_OPTIONS=--no-env-file --no-install --config=EMPTY` from the client, so a Bun anywhere in its process tree (a `#!` line naming bun included) reads neither, wherever it starts; because `BUN_OPTIONS` has no quoting, a `TMPDIR` whose path has whitespace, a quote, a backslash (on POSIX) or the `PATH` separator now stops the launch (the OpenCode seat sets no `BUN_OPTIONS` and accepts a temporary folder with whitespace in its path). Wrapper programs (`env`, `sh`, `cmd`, `powershell`, `xargs`, `nohup`, `timeout`, `sudo` and the like) are refused as a server, by any name along their links. A `bun`, `node` or `deno` server must be `bun SCRIPT`, `node SCRIPT` or `deno run [permission flags] SCRIPT` (not `--allow-scripts`), the script an absolute file outside the checkout, run as that canonical file. On Windows a bare program name is also looked up with `.exe` and `.com`. A `devin`, `agy` or `grok` server runs as its own program, not under `node`, `bun` or `deno`; `--seat-agent grok` starts `grok agent stdio`, Grok's ACP server, not its terminal UI. A program or script named for another agent's own program (`codex-acp`, `devin`) is refused under any `--seat-agent` but that agent's, not only under `other`. No server argument may be an absolute path inside the checkout, and a server file whose `#!` line names a program inside it is refused; a refusal names the variable, never its value, and the `git` comparison's `HOME` and `XDG_*` are checked before git runs. Package runners and managers (`bunx`, `npx`, `pnpx`, `npm`, `pnpm`, `yarn`, `corepack`, `bun x`) are refused, also when reached through a script's link: install the adapter beforehand and give its absolute path with `--server-exe`. A launch policy module also receives `agent`. `opencode-seat.mjs` takes `--bin-dir` the same way, and its sandbox sets its own `PATH` to the system folders it shows. On Windows the system's folders are System32 and Git for Windows' folders under Program Files, and `PATH` is still the trusted folders themselves (no private folder of links), so a link there into the checkout is not removed.

- `acp-panel-client.mjs` reads the adapter of a `codex` or `claude` seat from a host's version file: with no `--server-exe`, the client starts `node` (from the trusted program folders) and the script of the version that `~/.config/seat-adapters.json` (or `$XDG_CONFIG_HOME`, or `--adapters ABSOLUTE-FILE`) names, from the file the installed package's `bin` names (`<root>/<adapter>/<version>/node_modules/<package>/package.json`), by absolute path and with nothing fetched at review time. It refuses before any process starts when the file is missing (the host has no seat adapters; `--server-exe ABSOLUTE-PATH` runs an adapter from a path), malformed or without the adapter, when the version or its `installed.json` is not installed (the message names the file's install command), when `installed.json` differs from the file's entry (adapter, package, version, bin, runtime), or when the script is outside the version's folder or inside the checkout, or the version file, `installed.json` or the package's `package.json` is a link into the checkout or out of the version's folder. A `codex` or `claude` launch with neither `--server-exe` nor a version file now stops with that message instead of the missing-`--server-exe` one. A copy of the client needs all six companion files beside it, from the same version (`seat-launch.mjs`, `seat-paths.mjs`, `seat-spec.mjs`, `seat-hooks.mjs`, `client-args.mjs` and the new `seat-adapters.mjs`), or the whole skill directory. The file's schema is in `skills/hr-code-review/references/acp-client.md`, section Adapters. Callers that pinned `--package=@agentclientprotocol/codex-acp@VERSION` or `claude-agent-acp@VERSION` in a `bunx` launch (which this client already refuses) drop those pins and read the host's version file.

- Hand-off references, adapted from ideas in shadcn/improve (MIT). `rules/references/multi-agent.md`: a brief or plan handed to another agent carries the commit it was written against, an executor first runs `git diff --stat <sha> -- <in-scope paths>` and `git status --short -- <in-scope paths>` from the repository root and reports the changed paths before acting on them, the brief lists its "if X, stop and report" cases, and code in a brief or plan is quoted only from files the author opened; before a helper's finding reaches the user or a plan, the lead opens the cited file and line itself (extending the rule to search the whole repository before building on a worker's claim). `hr-agent-guidance-audit` keeps a considered-and-rejected list beside the audit backlog and reads it first on the next audit. No always-on text changes.

- Core rules and skills fitted to Claude Fable 5.2, from an audit against Anthropic's prompting guidance. End of every reply, Case 1: an error, timeout or empty result is not a reason to stop (diagnose, then retry or go around), and the confirmation rule applies to risky or irreversible actions unless already directed. Case 3 no longer points to a session-completion gate that a layer replacing § Finishing work may not carry; it names what to reconcile (earlier requests, open offers, findings). `land-when-done` says a pull request merges on the user's direction, per task or standing, and drops a sentence that repeated the landing definition; `squash-landing` drops a third copy of the rule against resetting, stashing or switching a checkout. The one-paragraph reply rule now allows a longer report when it must stand alone (also in `hr-what-next`'s reporting reference). Skills and references: the worker-brief rule in `multi-agent.md` asks for what the report must contain and a stop condition, with no word limit; `hr-agent-guidance-audit` also looks for reasoning-in-the-reply requests, hard style caps, approval rules that name a class of actions, and "never" rules whose exception sits on another line, and runs a prompt-audit tool itself unless the files would crowd its context; `hr-code-review`'s spec brief asks for behavior left unjudged, not behavior "considered"; `hr-plain-prose` treats one idea per sentence and sentence length as cues, not caps; `hr-writing-for-agents` says to write approval steps as "get a go-ahead before X" naming the exact actions; `hr-pr-followup` says an owner exception for a reviewer that could not run (outage or error; a no-quota bot is still skipped) goes through the host's merge helper option when it has one, never a raw merge.

## 0.22.3 - 2026-11-09

- The shared-host-load rule no longer sizes a memory cap from the scope's reported peak plus 20%: that total peak counts file cache and does not by itself show the memory a cache-heavy job needs. It now says to measure while the job runs (`memory.stat` shows current usage by kind, not peaks; start from `anon` plus `shmem`, check swap, leave room for kernel memory and the file-backed working set), notes that clean file cache is normally reclaimed before an OOM kill, while pinned pages and shared or tmpfs pages that cannot be swapped out resist reclaim and dirty file pages need writeback first, and that a soft limit (`MemoryHigh`) below the cap starts reclaim earlier without guaranteeing the job survives. The wording changes in `rules/modifiers/shared-host-load.md` and `rules/references/shared-machine-load.md`.

## 0.22.2 - 2026-11-09

- Security: review seats of Codex, Devin and Antigravity (`agy acp`) no longer run the user's hooks or start the user's MCP servers; Claude's adapter was covered in 0.22.1. Codex runs with its `hooks` feature off (`features.hooks=false` in `CODEX_CONFIG`). Devin gets a generated config without `hooks` and `mcpServers` and runs with `XDG_CONFIG_HOME` set to an empty private folder (not on Windows). `agy acp` starts with a private `--gemini-dir` that holds only a copy of the user's login file (mode 0600), removed when the client exits or is stopped by SIGTERM, SIGINT or SIGHUP; a SIGKILL leaves it. The client refuses (exit 2) an `agy` launch with no login to copy, in a form other than `agy acp`, on Windows, or with any argument but `--sandbox`, `--disable-telemetry` (or `--disable_telemetry`) and `--agent`, and a Devin launch on Windows, unless the caller passes `--policy-option hooks-masked` to declare that the user's hooks and MCP servers are covered. Upgrade if you run these seats on checkouts you do not trust. A copy of the client needs the new `skills/hr-code-review/scripts/seat-hooks.mjs` beside it. `skills/hr-code-review/references/acp-client.md` lists what stays outside (managed policy settings and the adapters' own hooks, the checkout's `.agents` folders for Antigravity, launches the client does not recognize) and makes no claim that Bun never reads the checkout.

## 0.22.1 - 2026-11-09

- Security: the ACP review client starts Claude's adapter with an empty `settingSources` in the `_meta.claudeCode.options` it already sends, so the Claude SDK query excludes the user, project and local settings and runs none of the hooks configured in them, including a hook in the reviewed checkout's own `.claude/settings.json`, which otherwise runs in the seat with the seat's environment. Managed policy settings and the adapter's own hooks still apply. Upgrade if you run Claude review seats on checkouts you do not trust. Hooks and MCP servers of the other adapters (Codex, Devin, Antigravity) are not covered by this change. `skills/hr-code-review/references/acp-client.md` describes the setting.
- The npm publish workflow's last step waits up to 30 minutes for the published version to show on the registry (the job timeout is 50 minutes), because npm can take 15 minutes or more to show a version it accepted. The wait is bounded by a `date +%s` deadline, which runs under bash and dash. `docs/npm-release.md` says that a failure in that step after `npm publish` printed `+ name@version` needs a registry check before any rerun, and the portable snippet in `rules/references/github-actions.md` and the guidance in `rules/references/release-batching.md` use the same wait.

## 0.22.0 - 2026-11-09

- The ACP review client (`skills/hr-code-review/scripts/acp-panel-client.mjs`) now keeps a seat's credentials away from it and runs the adapters that need a different setup. A seat starts with an allowlisted environment (named locale, path, proxy and certificate variables plus only its own agent's login variables, extended by `ACP_PANEL_PASS_ENV`) instead of the caller's whole environment, so a seat's shell or MCP tool does not inherit other vendors' keys, `GH_TOKEN` or `SSH_AUTH_SOCK`; the caller now owns `TMPDIR`. Claude's adapter always starts with `Read`, `Grep` and `Glob` and ignores the user's MCP servers. Every Codex seat recognized from its launch command starts with its configured MCP servers turned off, through a wrapper that works through `CODEX_PATH`, which codex-acp honors (an agent that only names itself Codex after `initialize` gets no wrapper, and an adapter that starts Codex another way is not covered), so such a seat needs `codex mcp list --json` to work and cannot start on Windows; `CODEX_CONFIG` loses its `mcp_servers` table. Devin always starts with a config denying its shell and every MCP operation, built from the config it would have read; a review root with any `.devin` folder up to the project root refuses a Devin launch, Devin's imports of other tools' settings are off in every mode, and an offline Devin seat is refused while a Devin MCP server is enabled. An agent that starts in a mode that can approve an edit without asking (Claude's `auto`) is set to `default` and must echo it, and a mode with no safe mode to move to is refused. New flags: `--no-web` (no web tools; a recognized Codex seat runs with web search, apps and MCP servers off; exit 5 when a call it can recognize as network-capable completes: a fetch, or a search typed as a web search, or one that any of its updates titles "Web search" (a title is matched at the start; a search that never says so cannot be recognized); it is not network isolation), `--allow-reads` (allow read, search, think and fetch permission requests; search and fetch only without `--no-web`), and `--policy MODULE` with `--policy-option KEY[=VALUE]` (a caller's own launch limits in a module that throws to refuse; every option value is a string, `"true"` when none is given). The client refuses an unknown flag, a flag without its value or a value that starts with `--` with exit 2, accepts a model echo that differs in case or a leading `provider/`, binds Devin's `thought_level` and Antigravity's `thinking_level`, and ends the run at once when the server exits or cannot start. A seat's stderr lines are marked `[seat] ` and control characters in seat text are escaped so a seat cannot forge a `[client] FATAL:` line; the answer file is written without following a symlink the seat made; the client stops when a message, the answer or the tool-call count grows without bound; a stopped client removes its private files and exits 128 plus the signal. The seat's environment, agent detection and the Codex and Devin setup live in `skills/hr-code-review/scripts/seat-launch.mjs`, which the client and the OpenCode seat import, so a copy needs that file beside it. Credential files under `HOME` stay readable by an agent's own read tool, and a seat that runs as the client's user can still read the client's own environment (on Linux through `/proc`); none of this is a sandbox.
- What the ACP client and the OpenCode seat start themselves comes from outside the checkout. `git` (the status comparison), `codex mcp list --json` and `opencode` are looked up on absolute `PATH` entries outside the enclosing checkout (the outermost parent holding `.git` or `.jj`; the review root itself when there is none or when that parent is the home folder or above), as regular executable files by canonical path, and run with a `PATH` cut to such folders; a relative entry, `node_modules/.bin`, a folder named like the program or a link into the checkout never counts. An explicit `CODEX_PATH` must be absolute and outside the checkout, bubblewrap is resolved once from a system folder or `--bwrap` (never `PATH`) and refused if it lies inside the checkout, and the generated Codex wrapper script runs under `/bin/sh`. A bare server command whose first match on `PATH` lies inside the checkout (the project's `node_modules/.bin`, say) is refused with exit 2: pass an explicit path to run it, which stays the caller's choice. The client refuses an Antigravity launch (`agy acp`, `agy-acp`, `agy_acp_server.par`, also behind `env`, `sh -c`, a runner or a link) with exit 2 and a `[client] FATAL:` line, before a policy module is imported and before any server starts, unless the caller passes `--policy-option agy-masked` to declare that the `.agents`, `.agent`, `_agents` and `_agent` folders are covered: `agy acp` runs the hooks, plugins and MCP servers found in them at the first prompt. That detector is a heuristic second layer; the caller's mask is the protection. A server starts in the review root, and a Bun process reads `.env` and `bunfig.toml` (a `preload` runs code) from where it starts: a `bun` command gets `--no-env-file` and `--config=EMPTY`, each added when Bun's options before the script lack it (Bun 1.4.4 honors only the attached `--config=FILE`, so `bun -c FILE` and `bun --config FILE` count as present but protect nothing: a known gap), and a script whose `#!` line names bun and `bunx --bun`/`bun x --bun` are refused with exit 2; `bunx` and `bun x` cannot take the flags, and every adapter in use runs under Node or is native. These Bun checks have documented gaps (see `acp-client.md`). Launch the client and the OpenCode seat from a folder you trust, never from inside the checkout, with the review root as an argument (the client's fourth positional, the seat's `--root`); `--no-env-file --config=PATH` is a second layer, checked on Bun 1.4.4.
- New `skills/hr-code-review/scripts/opencode-seat.mjs` runs an OpenCode seat with an empty environment, read, glob and list only and, on Linux, under bubblewrap on a private copy of the checkout shown at the checkout's own path: regular files only, no symlinks and no `.git`, and without the `.env` files, the files the user's own OpenCode config denies (by name, by path from the checkout or by absolute path, and every other name of such a file), the file behind a denied-named link, and denied files inside `.git` folders (its object store is not scanned, so a hard-linked alias of a denied file stored there can be copied). A checkout over 200000 entries, 100000 files or 512 MiB, one where a file is replaced or resized or a folder is swapped while it is copied (other in-place changes are not detected), and a link back to a folder above it when a denied pattern names a path are refused. The copy is removed when the seat ends, also after a stop. A prompt that is not a regular file or that the rules deny by name or pattern is refused (a deny-all rule still lets the explicitly chosen prompt through); one outside the checkout is copied into the copy, not mounted. Bubblewrap comes from a system folder or the optional absolute `--bwrap PATH`, never from `PATH` or an environment variable; `--root CHECKOUT` names the checkout (with no `--root` the launch folder is the checkout and a warning says so); the optional arguments follow the three required ones. A file hard-linked from outside the checkout under a name no rule denies is copied. A user's OpenCode config file that exists but cannot be read or parsed (comments in `opencode.jsonc` under Node), holds more than one JSON document, has a `policies` list, or whose permissions hold a value of a shape the seat does not understand, refuses the run with exit 2, and the message never quotes the parser's text; every permission key that matches `read` counts (`*`, `r*`, `agent`, `agents`, `mode` and `modes` definitions, a disabled `tools.read`, a native `permissions` list), the managed `/etc/opencode` config is read on Linux, so are the files `OPENCODE_CONFIG`, `OPENCODE_CONFIG_DIR` and `OPENCODE_CONFIG_CONTENT` select, and a `{env:}` or `{file:}` substitution in a key or value that names a read rule refuses the run, and patterns match as OpenCode matches them (`\\` is `/`, a trailing ` *` may match nothing); both files are always checked, and a missing one is optional. Matching the user's own OpenCode rules is best effort; the seat refuses what it does not understand, and the guarantees that do not depend on that config (environment files, links, `.git`, files outside the checkout) hold either way. Only the `opencode-go` and `opencode` providers take their key from OpenCode's auth file.
- The reviewer brief in `hr-code-review`'s `reviewer-role.md` no longer asks the parent to hand a reviewer a comparison command for a diff too large to include: a reviewer with only read and search tools cannot run it. The parent writes the diff to a file inside the review root and names that file, with the head and the base.
- The five `hr-better-*` skills adapted from jakubkrehel/skills (accessibility, colors, layout, typography, writing) move to upstream revision `157da62`, 49 commits past the earlier pin, with each upstream change judged before it was ported. Accessibility cites the WCAG criterion behind each rule and adds sections on disabled controls, timers and focus hidden behind sticky chrome; colors makes WCAG 2 the default contrast standard with the APCA value beside it and defines lightness as OKLCH `L`; layout adds logical properties, one primary action per view and detection patterns for overflow and `100vw` bugs; typography is shorter, with a role-named scale and a pattern-to-fix table; writing adds an inventory of existing strings first, building strings whole, undo over confirmation and a new `patterns.md` of copy templates and plural recipes. Left out: upstream's skill descriptions (the use-when descriptions stay), references to skills not shipped here, and the removal of local guidance that nothing shipped here replaces (hover gating, `overscroll-behavior`, rem breakpoints, `translate="no"` in accessibility; the reduced-motion exception for spinners). Local patches that upstream now matches were dropped from each skill's `local_patches`. Review fixes already in: the expanded checkbox target sits on a wrapping `<label>` (a `<div>` wrapper never toggled the input), the `Intl` examples in `hr-better-writing` show the `.format(...)` call, placeholder text must meet the contrast level of the text it stands in for, and the layout button example wraps a long unbroken label.
- `hr-diagnosing-bugs` now asks, before a fix, whether the state that triggered the symptom is legitimate: if it is, the code that broke on it is the cause; input from outside the system's control counts as legitimate, so rejecting it there is the fix; if the state should never exist, a fallback, retry, swallowed error or clamped value that absorbs it at that spot hides the bug, so find what produced the state, while a check that rejects and reports it can stay. It also says to check persisted state first when a failure appears only after a restart, to fix the same fault wherever the task covers it, and to offer a cheap always-on signal when the cause took a long dig to find. `hr-code-review`'s correctness check now asks, for code that changes state, what happens if it runs twice or the previous run stopped at any step: steps work from the state they find, leftover locks and markers are judged stale by evidence that covers every possible holder (an exited process is not enough, since a child can keep an inherited lock) rather than cleared, files that readers reopen are written to a temporary path and renamed into place while append-only logs and databases keep their own protocol, and where two actors write one target, whether each can get its own before a lock is accepted. It also asks whether a new or changed check, guard, lint rule or detector was run on known-good input as well as on the cases it should catch, and whether cleanup of temporary directories, servers, fixtures or locks is registered before the work it cleans up, so it runs when the work fails. Its duplication question also names the common case where a constant earns its place: a literal repeated at sites that must change together.
- The core rule that says to run a check or test gate bare, never piped into `head`, `tail` or `grep`, now also says that a test run in which no test ran, or every selected test was skipped, is a failure even when it exits 0, so check how many tests actually ran and say why when none did. Some runners exit 0 when a name filter matches nothing: Vitest reports every test skipped and exits 0, while Bun 1.4.4 exits 1.
- Ten skills join the catalog. Fresh installs still select the same eight; a config with no `skills.include` list gets all of them. Adapted with their MIT notices: `hr-codebase-design`, `hr-domain-modeling` and `hr-grilling` from mattpocock/skills (interface design with deep modules, a project glossary and ADRs, and rounds of questions on a plan); `hr-better-interface`, `hr-break` and `hr-explain-interface` from jakubkrehel/skills (a whole-screen review across the `hr-better-*` skills, a worst-case render of one component, and how a live page was built), all three explicit-only; and `hr-ponytail` and `hr-ponytail-review` from DietrichGebert/ponytail (prefer the simplest adequate code, and a simplify-only review of one diff). New: `hr-lessons-sweep` triages lesson candidates, re-checks staged lessons and sweeps project trackers for unrecorded takeaways, using the lesson lifecycle in `hr-agent-guidance-audit` and the lesson folders the project or host names; `hr-multi-model-panel` runs a panel of different model families on a question that is not a change review (a consensus or contrarian read, a diagnosis check, or a code-graded grid on whether wording makes each model act as intended) and reuses `hr-code-review`'s panel plan, client and adjudication. `hr-ponytail-review`'s description sends standards and spec reviews to `hr-code-review` and says it is not for a whole-codebase audit. The README links two related skills it cannot ship: before-and-after (PolyForm Shield licence) and the Chrome DevTools MCP server's own skill. The old-name check that composition runs on personal skills and `skills.exclude` now covers only the skills shipped before this change, so a personal skill with a new skill's bare name (for example your own `grilling` beside `hr-grilling`) keeps working without a `skills.independent` entry.
- The implementation-economy reference now says that before adding a check, catch or retry for an edge case callers keep handling, the agent sees whether the interface can make that case valid and correct (deleting something already gone is a no-op, an out-of-range slice is clamped), and only where that result is what every caller wants. It never covers swallowing a real failure; the existing no-silent-fallback item still applies. The always-on pointer to that reference now also fires before duplicating edge-case handling that other callers already have.
- Implementation economy: a script or worker brief that makes many independent read requests runs several at once with a timeout on every request, keeps dependent requests and writes in order, and slows down only on a real rate-limit signal (a 429, `Retry-After` on a failed request, a rate-limit header whose value says the quota is used up, or an error body saying the rate limit was exceeded), honouring the wait set by the limit that rejected the request (its `Retry-After`, or a reset time only when it belongs to the exhausted quota) and backing off exponentially with jitter when none is given; a reset time alone is not a signal, a rate-limit header that tells you to wait is, and a 503 gets the same bounded retries as a brief outage. A slow run without a signal is treated as a stalled request to diagnose, not a rate limit. The always-on Implementation economy excerpt now says a bulk fetch parallelizes independent reads within site limits and times out every request, and points to the procedure for a bulk-fetch script or worker brief.
- New opt-in modifier `design-audiences`: judge each design choice by the people who use the result, the agents that run, read or call it, and the developers who maintain it. When they conflict, users come first, then agents, then developers, unless that costs security, validation or a stated requirement, and the report says what the lower-ranked group gives up. For agents it asks for commands that run without interactive prompts, output a script can parse, and errors that name the bad value and the next step.

## 0.21.0 - 2026-11-06

- The upgrade rule covers apps, providers and ACP agents as well as dependencies and toolchains, and applies before landing, applying or installing an upgrade, so a direct install of a provider CLI reads the release and migration notes first (a major version can drop a setting without a config migration). Read the notes for every version in between (the upstream source when they are thin), apply the migration steps and config changes, and report what affects this setup, fixes for bugs already hit, useful additions, changes the user must make, and new features, rules or options worth adopting or researching, scaled to the change (a patch bump with no behavior change can be one line). The always-on pointer to the implementation reference now also fires when landing or installing an upgrade.
- The unit observer (`skills/hr-benchmarking/scripts/unit-observer.py`) no longer calls a unit clean in cases it missed: a final sample whose reads block longer than the gap limit, 2.5 s by default (it times each sample's reads, not only the starts), a `--storage-phase` run whose host `pswpout` counter (or a zswap counter the first sample had) is missing or vanishes (the first two also stop a first sample before `.ready` is written), and an observer CPU or resident-memory budget that is exceeded by a figure the summary rounds down to the budget (for example 0.2004 cores shown as 0.2; the two budget reasons now carry the measured figure and the limit). A final sample with slow reads is reported together with the other reasons instead of alone. It also refuses `--max-gap-s` below 1.5 at start, because the sampling wait is 1 s and the limit must leave room for reads: a limit of 1 s or less rejected every run that lasted a full sampling wait, and one just above 1 s passed only while reads were fast, so a protocol that froze such a limit (say 1.05 s) now has to use 1.5 s or more. The default (2.5 s) is unchanged. `references/tools.md` keeps the rule that a run is rejected on host swap-outs or writeback and says the observer enforces it only with `--storage-phase`, so any other run checks the recorded per-interval deltas itself. Copies of the script, such as a vendored one, do not have these fixes until they are copied again.
- The `hr-ordering-tests` skill's first step now says that when you do not yet know which status fields or flag combinations the code treats as states, list each one first, with its states and the transitions the code makes (file and line), and take the invariants from that list.
- The `multi-agent` reference now says to brief a fresh worker by default and to fork (a worker that inherits the whole conversation, where the host offers one) only when the task depends on so many decisions from the conversation that a brief would be long or lose them, because a fork costs more context and time than a brief. A fork is never used for a reviewer or panel seat, since it inherits the author's reasoning (this prohibition is also written in the installed `multi-agent` modifier, not only in the reference), and a fork is also kept from delegating further.

## 0.20.0 - 2026-11-06

- Add the opt-in `skill-routing` modifier. At the start of each task the agent checks what the user is doing, picks the available skill that best fits and uses any other that clearly applies; a follow-up or small edit on the same task keeps that skill and adds another when it reveals details that skill covers, a new task or changed goal picks again, and when none fits it uses none and does not mention it. An A/B test of the first version of the modifier (its wording said to pick the one best-fitting skill and keep it for follow-ups; the "also use any other that clearly applies" and "add another when a follow-up reveals details it covers" wording came after and was not re-measured), on a 60-skill catalog with Claude Code 2.1.318 (10 new prompts, 3 runs each, a full set of user rules in both arms), found that the five bullets raised skill calls on the prompts that fit a skill from 13 to 18 of 18 on Sonnet and from 11 to 14 of 18 on Haiku, and four prompts that fit no skill called none in every arm (12 of 12 each). The test was small and not held out, and covered only the first message of a task.
- The `question-cards` modifier no longer lets an offer go as text alone because the choice rests on images, tables, code, links or a long comparison. The card is sent every time: that material stays in the text offer and the card's question names it, each option says in its own words what it decides, several cards go when the questions exceed one card (the text offer keeps every question), and a single-choice question with more options than the tool holds puts the recommended and likeliest options on the card and lists every option in the text, where the user may answer the rest. Multi-select is used for combinable options only when the tool has it; with none, the card's question says that several may be chosen and that all of them go in the text reply as option codes (a card click selects only one), or each combinable option gets its own single-select question. Text alone is for a host with no question tool, a tool that fails, or a user who chose text only. A card still stands alone, because some hosts hide the text before it; the clickable-choices note in `docs/configuration.md` says so.
- The `multi-agent` reference's review rules now cut rounds before they start, without skipping any required round or review gate, for a change that will get a model review. Write the contract (what the change must do and not change) and the accepted residuals before the code and have it read once; run the first review as one wide pass of two or three reviewers of different model families in parallel, the author's family excluded (in sequence where a host or resource limit prevents parallel runs; with fewer than two other families, run the ones available and name the missing ones; with none, use a fresh-context reviewer or review a small scope locally, as `hr-code-review` allows, and say which); give later-round reviewers, a review bot included, the first round's accepted residuals and answered findings (in the plan or the review brief until a pull request exists, then in its body), while a reviewer who finds an earlier answer wrong still reports it; and check the scope against the question asked before building across repositories. A user's configured panel size and reduction policy come first, the contract step covers a change about to be written (an existing change is reviewed from the contract that can be found, and the review says when there is none), and with no separate reviewer the contract stays in the plan and the pre-code read is skipped. The modifier's pointer to the reference now fires before starting a change that will get a model review and before any requested review or review of a change, including one you perform yourself. The text is split into three paragraphs, each under 900 characters.
- `merge-pr.sh` in `hr-pr-followup` takes `--wait [--timeout <minutes>]` and passes it to the review checker, which polls while a review or check on the head is still running and then reports as usual. A timeout or an open finding still refuses, so nothing lands on an unfinished review, and after a wait the helper reads the pull request again and refuses if it was closed, retargeted, had its head moved or gained a PR that targets its head. Before, the checker's "rerun with --wait" hint could not be followed through the helper. `--timeout` needs `--wait` and takes a positive number of minutes (a missing or bad value exits 2).
- The `hr-code-review` independent review role now has the caller name, in the brief, the diff (or, when it is too large to include, the head, the base and the exact comparison command) and every model that wrote any part of the reviewed change, committed or not (vendor, name, version, effort if known), or that none did, so a reviewer can check that it does not share an author's model. The skill's Hosts paragraph points to it.
- The ACP panel client (`hr-code-review`) no longer discards a review because a seat's runtime wrote its own bundled skills. It now compares Git status per path, with untracked files listed one by one, and leaves out untracked files under `skills/system/` in the launch directory (Codex writes them at session start). Any other change in a path's Git status (a new, removed or renamed path, or a different status) still exits 4, and the log names up to ten changed paths. The comparison is of status, not contents, so it does not see a further edit to a file that was already modified at launch or a write to an ignored file, and it does not prove that no writes occurred. With no Git program, or outside a Git checkout, there is nothing to compare and the check is skipped. A Git status that fails inside a checkout now counts as a change, not as nothing to compare.
- The `hr-maintainability-review` skill's special-cases check now says that several special cases often come from one unaccounted-for requirement, and to report the one change that removes them when it can be named, not each case. A new "Pieces that change together without showing it" check flags copies of a value that must be edited in step, a global or file one module sets for another, an undocumented call order, and stable code importing something more volatile (reported only when reversing the import deletes something). Files that repeatedly change in the same commits count as evidence; a file and its own tests or docs do not. The skill bundle carries a source notice, and `THIRD_PARTY_NOTICES.md` records the sources behind this wording and the `hr-plain-prose` wording below.
- The `hr-plain-prose` skill's code-comment section now says not to carry the conversation, the prompt or edit history into code comments, commit messages or pull request text, names the usual wording ("changed from", "used to be", "formerly", "as requested"), and says to name the real constraint where an old behavior must be kept, not "preserve the existing behavior".
- The cross-session relay reference now says that a steer, including an auto send to a running thread, also interrupts the receiving thread's foreground tool call after about 5 seconds on T3 Code's Claude threads (measured 2026-11-05), and that T3's Follow-up behavior setting (Queue or Steer) decides how a message typed into a running thread is sent.
- The Repository work rules say to run each check or test gate bare, or redirected to a log read after it exits, and never to pipe it into `head`, `tail` or `grep`, because the consumer can hide a failure or end the gate early. Its reference adds that a formatter is not run where the repository configures none. The web-image-formats reference adds that unsigned `http` and `https` README image URLs carry a `v=N` query parameter that is bumped with the asset, because GitHub caches README images (signed and `data:` URLs are left as they are, because an added parameter breaks them). The bug-reporting reference adds that a report's date is anchored to released, merged-but-unreleased and in-progress state before agreeing a problem is still unfixed, and the `hr-diagnosing-bugs` skill sends an agent following up on an existing report there, not only one filing an upstream bug.
- The always-on rules shrink with no change to what they require (measured with `--sizes` on one host's modifier set). The Periodic status updates section keeps the 10-minute trigger, the 5-minute line, the milestone, forecast-change, finish-time and whole-task-ETA rules and a scheduled-task summary including the no-metered-route rule, and points to its reference for the rest, which it says to read before launching, taking over or resuming a job or creating, updating or disabling a task; the Squash landing section drops a clause that § Landing already states; and the `hr-extract-shared-steps` skill description is under 400 bytes.

## 0.19.0 - 2026-11-03

- Stop defaulting to text-only questions. With no question modifier chosen, the core rules now let the host's own question tool be used and keep a complete text offer; before, they said to ask in text and call no question tool. Text only is now an explicit choice: the new `text-only-questions` modifier, which `--questions plain` enables (`coded` still asks in text with reply codes). The new `--questions core` preset (and `questions core` in setup) removes all four question modifiers, the way back to this default. A config with none of the question modifiers therefore changes behavior: to keep text-only questions, add `text-only-questions` to the `modifiers` list in your `house-rules.json` (or preview `config set --questions plain` with the same `--config` path your installer uses, then save it with `--apply --expect <revision>`), then recompose and update your host the way you installed, for example by rerunning the installer. `docs/configuration.md` lists what each question choice costs (a text question never shows as pending on hosts that show pending ones; a steering message can cancel a card; text written before a card can be hidden; some hosts expose no card tool), and the setup skill gives those costs and recommends House default (`core`). The `question-cards` modifier is shorter and says each card carries its whole decision, with its multi-select and delegated-card guidance kept. `cross-session-relay` says when to queue a message to a session that is waiting on the user, so a steer does not cancel its pending question.
- Move how-to detail out of the written rules into references, and add a core marker. Eight always-on sections (Implementation economy, Writing, and the Periodic status updates, Upstream contributions, Web image formats, Maintainer edits, JavaScript and TypeScript runtime and Compression codecs modifiers) keep an excerpt in the written rules and put their full text in `rules/references/` behind a "before X, read Y" pointer; Repository work, Coordination and isolation, Shared machine load and Cross-session relays and update notices do the same for their longer paragraphs. The excerpts keep each section's prohibitions and its confirmation and authorization limits, and a test checks them and lists every sentence that moved. The rest is in the references, including how a step is carried out and some conditions (for example, changing a working codec only for a gain beyond run-to-run variation). The paragraph on queueing versus steering a message to a session that may be waiting on the user is only in `rules/references/cross-session-relays.md`, with a pointer in the written section saying a steer can cancel its pending question; telling the user what a steer cancelled is in the reference. Without `--out` the composed rules still carry every procedure inline. The new references are `repository-work`, `coordination-and-isolation`, `shared-machine-load`, `cross-session-relays`, `implementation-economy`, `writing-and-naming`, `periodic-updates`, `upstream-contributions`, `maintainer-edits`, `web-image-formats` and `bun-runtime`. The screening evals now compose to stdout so they judge the full text.
- Add a core marker for hosts that cut the rules at a size limit. `core:` in the front matter of `rules/core.md` lists its core sections, `core: true` marks the sections a modifier or personal file adds (a replacement keeps the mark of what it replaces; `core: false` unmarks), and `"coreFirst": true` in the configuration puts the core sections first with "End of every reply" still first (off by default, so the order of an existing configuration does not change). The sections the project treats as safeguards that must not be cut are marked core; modifier sections without `core: true`, for example `periodic-updates` and `scratch-on-disk`, are not marked, so a host that cuts at the core prefix can drop them.
- Add `--sizes` to the composer: `house-rules --config <path> --sizes` (or `bun compose.mjs --config <path> --sizes`) prints the bytes of the preamble, each section, each reference file and the whole rules file, one tab-separated line each in output order, with `core` rows and `subtotal` rows (`core sections`, `other sections`, `core prefix`), and writes nothing. It refuses `--out`, `--skills-out`, `--references-out` and `--list`.
- Say that a long job runs under a supervisor that outlives the session and reports how it ended. The written rules in Coordination and isolation say so and point to its reference for the rest: a status record and a message to the thread that owns the job, with the job's output kept somewhere that survives the session, so a session reload or crash does not lose the result; no bare background shell and no detached unit without a reporter; the host supplies the command, and where it supplies none, run the job in the foreground or tell the user what is missing instead of detaching it.
- Narrow the estimate rules to figures a finished run supports. `effort-estimates`: a time figure appears only when it rests on a named comparable finished run (start and end times from its logs, plan entries, pull request timestamps, git history or a session transcript); with no such run give no figure at all, say what the work waits on and where you looked, and a figure labeled "unmeasured" is still a figure. Option lines quote minutes or hours only when measured; the wall-clock-for-this-session, never-human-developer-time, restate-unchanged and note-when-under-half-or-over-twice rules stay. `periodic-updates` (the written section and its reference) and `compact-status`: launch replies and status lines give the interval, progress, elapsed time and what the job waits on, and no promised end time or whole-task ETA unless one is measured. The `periodic-launch` and `periodic-update-line` screening scenarios expect this and accept only the supplied durations.
- Add rules to four existing modifiers. `solo-operator` caps a review bot's rounds: fix or answer everything in rounds 1 and 2; from round 3 fix only a finding that is a defect shown by a reproduction, a concrete code trace or a cited contract, or one rated high or critical, in the code, rules, configuration or operational instructions the pull request changes or affects; answer nits in one line; keep going on code that handles credentials, deletion, permissions or untrusted input; and stop and show the user the open findings after 6 rounds. `periodic-updates` says a scheduled task states a fire condition, exits silently when idle and has an end (an end date, or its purpose; it self-disables on idle runs only when idling means it is no longer needed). `coded-offers` says an audit, review or report-only task still ends with an offer, and an offer is never inside a code fence. `shared-host-load` gives the worker cap (half the CPUs, counted with `nproc --all` and bounded by `nproc` where it exists) and the `systemd-run` memory cap sized from the measured peak but never above the memory available, with one shared memory budget above every job when several agents share a host (each job started inside it), and the OOM exit codes.
- Make the landing helper's review gate harder to skip and keep it working with a relative `PATH`. `merge-pr.sh` runs `check-pr-review.ts` and its `package.json` read from the filesystem root with `bun --config=/dev/null --no-env-file`, because the gate's settings (`HR_PRIVATE_REVIEWER`, `HR_ADVISORY_CHECKS`) come from the environment and a `.env` or a `bunfig.toml` preload in the checkout could have skipped a failing check; the standalone commands in the helper reference carry the same flags. From the root a relative `PATH` entry (an empty one means the current directory) and a relative `GH_CONFIG_DIR` would name something else, so the helper makes both absolute against the directory it started in and exports them in that form (`~`, `~+` and `~-` entries are expanded; any other `~` form or a start directory whose name contains a colon refuses). The repository check keeps the caller's `PATH`, so a relative entry such as `node_modules/.bin` still means the head's directory. A Bun that cannot be found still refuses the landing.
- Add points to `hr-benchmarking` and the `hr-code-review` reviewer role. In the JavaScript reference's "Choosing what to hunt": look for independent awaits that run one after another and count the serial round trips per request; check diagnostics that run by default once per operation (query explain, per-call stack capture, log records built before the level check, tracing) and count the extra data-store operations and allocations they add, checking correctness, security, audit and operational needs before turning one off; and group a CPU profile's self time by layer, confirming with thread CPU time or scheduler tracing that a hot function is on-CPU. The tool reference points to that reference for any JavaScript or TypeScript performance hunt (before, only for compiler timing and Bun-versus-Node pitfalls), says not to add Mitata as a runner (an existing Mitata workload stays a comparison input) and to check a Vitest project's `benchmark.provider`. The skill says a run spending a login shared with other use is bounded by every usage limit the login has, including a short rolling window such as five hours, not only the weekly figure: declare a stop at a percentage of each limit before the first call and reserve room for the calls in flight and for the other use, or use a separate login. The reviewer role says a finding needs evidence and a concrete failure, and leaves out low-confidence guesses and repeats of comments already on the pull request (a confirmed blocker still counts in the verdict).
- Fix flaws in `unit-observer.py`, correct its reference and make its limits flags. Pressure limits are judged per nominal one-second observation interval: each interval's stall is scaled by the time between the reads of that total (memory and I/O timed separately; reads further apart than the gap limit reject), (an interval shorter than half a second counts as half a second), and the recorded `*_psi_ms_max` figures are that rate. A first sample that already fails (unreadable PSI, available memory under the floor, an unreadable workload counter) writes no `.ready` marker and ends the run with its reasons, so a driver does not start a unit that cannot count. A `memory.current` or `io.stat` that was readable and later is not now rejects instead of being `unknown`. `--workload-cgroup auto` fails closed when the observer's parent is pid 1 or in the root cgroup. The admission limits are flags, `--max-gap-s`, `--min-avail-gib`, `--mem-psi-ms`, `--io-psi-ms` and `--max-competing-cores`, with the same defaults as before, and the failure reasons name the limit applied. `tools.md` now says `auto` needs a direct child of a process inside the workload cgroup and how to derive per-interval host CPU from `samples.jsonl`, that only the CPU and PSI totals reject when they go backward, and that the size of the samples file is recorded, not output bytes.
- Reword references that carried one owner's setup. `hr-sqlite`'s evidence reference describes its workloads generically (a small local message store, a server's first start, a small probe program), and `hr-handoff`'s successor-thread reference says "thread record" and "standing worker thread" where it named a registry row and a project Orchestrator.

## 0.18.0 - 2026-11-01

- **Breaking for configs that list it:** `hr-split-to-prs` is folded into `hr-writing-pr`. The procedure for dividing a branch into several PRs is now `skills/hr-writing-pr/references/splitting.md`, and the `hr-writing-pr` description covers splitting. A config that lists `hr-split-to-prs` in `skills.include` now fails composition with "unknown shipped skill". Replace it with `hr-writing-pr`, or remove it when `hr-writing-pr` is already listed, since a duplicate entry also fails composition. Also check that `skills.exclude` does not list `hr-writing-pr` (an excluded skill is not selected, so neither skill would load) and that a personal skill named `hr-writing-pr`, which replaces the shipped one, carries the splitting guidance or is removed.
- **Behavior change for the review gate:** the private reviewer and the observing check are no longer built in. `check-pr-review.ts` used to hardcode the login of one private review App (once that App had reviewed a repository, a landing waited for its review of the head) and to ignore one check by name. Now `HR_PRIVATE_REVIEWER` (the App's login, with or without `[bot]`) and `HR_ADVISORY_CHECKS` (a JSON array of check names, since a name such as `test (ubuntu, 20)` holds a comma) name them, and neither has a default: unset, the gate requires no private reviewer and treats every check as required. A setup that relied on the old behavior exports both before landing. A value that is not shaped like a GitHub login (including a bare `[bot]`) or not a JSON array of strings fails loudly instead of being ignored, and an empty or whitespace-only value counts as unset. Only the shape is checked, and the gate requires the App only once a search finds that it has reviewed the repository or it has reviewed this pull request. A well-formed login of an App that never reviewed the repository therefore requires nothing, and a failed search leaves the review unrequired until the App has reviewed the pull request. Confirm the login against the App's own reviews, and when the search fails, check the current head's review yourself. Owner-specific wording is also gone from a hook comment, the oxlint plugin header, a `multi-agent.md` aside, the model list in `prune-workflow.md` and the unit observer's docstring.
- **Breaking for saved landing commands:** `merge-pr.sh` in `hr-pr-followup` needs the pull request's repository: `owner/repo#<n>`, the pull request's URL, or `<n> --repo owner/repo`. A bare number used to resolve against the repository of the current directory, so running the helper from another repository's checkout could merge that repository's pull request of the same number. `verify-landed.sh` and `merge-pr.sh` also no longer accept the deprecated `--idle-primary` and `--preflight` flags, which had done nothing since landing stopped waiting on local checkouts. Either flag is now an unknown argument and exits 2, so drop it from any saved landing command.
- **Behavior change for the close-out offer:** `All done` no longer drops items the user never answered. Before, one `All done` dropped every listed item, and an option passed over in an answered offer counted as dropped. Now each item is put to the user in its own offer first, with `asked in <offer ID>` recorded on its ledger line, and a close-out is offered only once every item has been asked. `close-ledger-line.mjs` refuses a drop by the user without `--asked <offer ID or message>`, and `check-open-work.mjs` warns about a line dropped by the user with no record of asking and tells the agent to ask each item first when it reports "close-out due".
- **Behavior change for configs that enable `shared-host-load`:** the modifier no longer makes ordinary work wait for a quiet host. Before, it told agents to follow the host's resource budgets, check load before resource-intensive phases and get operator direction before parallel workers or whole-repository commands. Now only a benchmark, timing run or other performance measurement is gated on load, and it keeps every `hr-benchmarking` rule. Other work is never delayed, serialized or refused because the host is busy, needs no lock or admission check, and may run alongside other heavy jobs. Work that would compete with a measurement already running still follows that measurement's isolation rules. Checking and reporting load stay allowed, and a limit the user states for a run still applies. The memory-cap guidance for very large jobs keeps its content and now says plainly that it holds whatever the load. The `scratch-on-disk` modifier is untouched. `hr-benchmarking` says its competing-work rule applies only while a measurement runs.
- `npm run check` formats with `bun fmt --no-script --check` and type-checks with Bun's checker (`bun --check`), so contributors need Bun 1.4.4 or later. It also runs oxlint, ruff and the shell checks (`scripts/check-shell.sh`: shfmt and shellcheck), and CI runs it on every pull request.
- The npm package no longer ships the README images in `docs/assets/`, which makes the packed size about a fifth of what it was. npmjs already loads README images from GitHub, so the page looks the same. The dark-mode banner now uses its full GitHub address, because npmjs does not rewrite a relative `srcset`.
- Commit `docs/assets/build-assets.ts`, the script that draws the README banners and the social preview, so the images can be remade when the tagline, a chip or the facts line changes. Its header says how to run it with `playwright-core`, which the repository does not install. The social preview source is `docs/assets/social-preview.png`.

- The npm publish workflow ends by waiting for the registry to show the new version (up to 30 checks, 10 seconds apart) and fails naming the package and version if it never does. Release batching has the matching rule for any publish, by hand, from a script or in CI: confirm the version is visible before any step that depends on the registry, and skip a version the registry already has. The release audit must also finish before the version-bump or release commit, not only before its tag, and a benchmark report counts as final only when its raw results, summaries, tables, charts and prose agree and a check exercises the declared verdict rule. The audit of public materials covers the hosted repository's description, homepage link, topics and social preview.

- `merge-pr.sh` in `hr-pr-followup` lands a repository listed in `HR_PUSH_LANDED` itself; it used to print the push for the caller to run. After the review and `check` gates pass, it pushes the head commit to the base without force, deletes the head branch in the same atomic push and verifies the landing. It refuses when the base is not an ancestor of the head, or when the head moved after the review. Each gate tests the failing command's exit status itself, because some agent shells do not stop on `set -e`.
- `merge-pr.sh` runs the repository's own `check` command (`package.json` `scripts.check`) at the pull request head before it merges, or before it pushes for a repository that lands by push. It runs in a throwaway detached worktree of the head, with the repository's package manager, under `nice -n 10`, with tool threads capped at half the CPUs. Dependencies install with package lifecycle scripts off (`--ignore-scripts` for bun, npm, pnpm and Yarn 1, `--mode=skip-build` for Yarn 2 and later), because a `postinstall` can be production setup and merging must not run it; a `check` that needs such a script runs it itself. A failing install or check refuses the merge. A head without `scripts.check` gets a warning and still merges.
- `merge-pr.sh` works from a checkout of a fork. It takes the repository from the pull request's name, never from `gh repo view` (which names the upstream in every checkout that has an upstream remote), passes it to every gh call, and fetches and pushes through the checkout's remote whose URL matches that repository (https or ssh, any case; `origin` first, or `--remote`). It refuses only when no remote matches. A new `--explain` flag runs the same conditions and prints `met` or `UNMET` for each, exits 0 when all are met and 1 otherwise, and lands nothing. It is not side-effect free: it still runs the head's `check` command, installing dependencies first when needed.
- `merge-pr.sh` keeps the head branch when another open pull request in any repository has it as its head, such as a fork's mirror of an upstream pull request; deleting it closed that pull request without notice. The landing still goes ahead and the script names the pull requests that keep the branch. A failed lookup of those pull requests refuses the merge. It deletes the merged remote head with `--no-verify`, so a failing pre-push hook in the checkout no longer ends the run with exit 1 after the merge, and a delete that still fails lets `verify-landed.sh` run, which fast-forwards the checkout and reports the leftover branch.
- Before fast-forwarding a checked-out default branch, landing checks that the directory and Git metadata are writable, and skips a predictable permission failure before changing files, keeping the landed-with-sync-pending exit status.
- The pull request review gate refuses while a check the base branch requires has not reported on the head commit. It reads required checks from classic branch protection and active rulesets in the same GraphQL request as the review feedback, so a required check that never started no longer passes as green. `--wait` gives such a check a few minutes to appear, like the CodeRabbit check, then reports it. A base branch whose rule list the API returns incompletely, or with missing or mistyped fields, fails closed with exit 2. Names are matched as written, so a required check restricted to one GitHub App is satisfied by a same-named check from any source; GitHub's own merge check stays the authority on the source. A viewer without write access may not see classic branch protection, in which case only rulesets are read. A check listed in `HR_ADVISORY_CHECKS` only observes a pull request and is ignored whatever its state.
- The review gate skips a review bot that has no capacity, and prints which bot it skipped and why, instead of refusing the pull request. It accepts cubic's "AI review line limit reached" check or monthly-limit comment; CodeRabbit's "Review rate limited" or "Review limit reached" status; a rate-limit reply after the head commit for a neutral CodeRabbit check; a completed NEUTRAL check when an authenticated quota notice names the current head; a skipped check run titled "Review skipped" when CodeRabbit's latest reply to a review command said "Review rate limited." and it has not reviewed since; a successful status that reports a skipped review with explicit credit-capacity evidence for the head (file-count limits alone still block); and a second bare "Review failed." (no reason) at least an hour after one re-trigger (the first refuses with its time and asks for a single `@coderabbitai full review`). Each case checks only its own evidence, so none of the others' refusals carry over. The status-based case (a successful status reading "Review rate limited" or "Review limit reached") reads only the status description. The skipped "Review skipped" check-run case stops applying when the reply is stale, a newer reply is not the limit message (including one a person edited or prefixed), CodeRabbit reviewed later, or the reply is hidden or not from CodeRabbit. The bare-failure case ends when a later failure states a reason, and looks at no other later reply. Failed checks and unresolved findings still refuse, and a bot that is still running is waited for. `HR_CODERABBIT_SUSPENDED=1` records any CodeRabbit check or commit status on the head as skipped, not only a missing one, so a status left from an earlier review no longer refuses a pull request while the app is suspended.
- Tighten `hr-pr-followup` where a pull request can go stale or land early. Before updating a PR whose base has merged changes to its files, a PR the agent did not open, or one it was asked to revive, it states the PR's goal, looks for work that replaced it and picks keep, rework or recommend closing before pushing; a clean merge no longer counts as proof the PR is wanted. It checks for auto-merge or a merge-queue entry already set before the first and each later push, reads whether the branch is behind its base before landing, and treats a reviewer's timeout or silence as no approval. The `no-attribution` modifier says it removes only agent and tool credit and keeps human authors and co-author trailers through squash merges.

- `hr-what-next` consolidates a large ledger. A new reference, "Consolidating a large ledger", describes the procedure: snapshot and back up the plan, split its open lines into chunks of about 60 lines or 70 KB, and, only when the user says go, run one read-only helper per chunk that writes its own results file with a verdict per line (DONE, SUPERSEDED, WAITING, DECISION, OPEN or UNCLEAR). The new `consolidate-ledger.mjs` has `chunk`, `verify` and `apply` commands. `verify` checks every proposed closure against GitHub and the snapshot and flags the ones it cannot support; `apply` closes the rest in place with `close-ledger-line.mjs`, and a helper's verdict never closes a line by itself. When the checker's warning for more than 100 open lines fires, the skill offers a consolidation with its helper count, tokens and minutes; nothing starts without the user's go. The skill calls the checker's "possibly resolved by a later done line" group a weak hint, says to close a line when its result lands, and groups walk-through questions by project or concern. Routine next-step and backlog offers stay within the selected session purpose, with full ledger accounting and explicit broader-scope requests retained. The `plan-files` modifier gains the close-in-place sentence.
- `close-ledger-line.mjs` marks one open or deferred ledger line done with its evidence and the time, or dropped with who dropped it, in place. It refuses without evidence, a second run changes nothing, and `--expect <text>` refuses to close a line that no longer reads as the caller saw it. The GitHub lookup `check-open-work.mjs` used moved to a shared `github-state.mjs`, which also reports pull requests closed without merging.
- A ledger item can end with a machine-checkable `done-when: <condition>[; <condition>]` clause, with conditions `pr-merged owner/repo#n`, `issue-closed owner/repo#n` and `path-absent <absolute or ~/ path>`, all of which must hold. `plan-ledger.mjs` exposes the parsed clause on each open or deferred item (the clause must be the item's last field; one it cannot read is an error). Backticks that are part of a path are kept, and Markdown code spans are read by their delimiter length, so an unmatched backtick run is literal text and cannot expose a marker inside a later span. `check-open-work.mjs` prints a "done-when" group of closeable, pending or error lines and its exit code is unchanged; the new `done-when.mjs <plan>` prints the same and writes nothing, and with `--apply` closes only the closeable lines through `close-ledger-line.mjs` with the evidence found. A failed lookup, an unknown reference, a pull request named as an issue (or the reverse) or a path that cannot be read is an error and never closes a line.
- `check-reconciliation.mjs` fails closed on how much of the plan it read. It reports `covered N/M`: the open and deferred plan lines mapped to items over every such line in the plan files it was given, counting lines outside the `## Ledger` section and table rows it does not read as items, and it reads Markdown block-quote prefixes. A short count is a gap (exit 2) or an error (exit 1), a ledger section with no item lines is an error, and a receipt that reads no plan file is partial with `covered 0/0` unless its new `plan` field says `"none: <reason>"`. The example receipt gains that field.
- `check-open-work.mjs` treats an open (`- [ ]`) or deferred (`- [~]`) box outside the `## Ledger` section as a finding: the result no longer says "nothing open" and the exit status is 2. Prose labels such as "Deferred:" outside the ledger still only warn. It warns when a ledger has more than 100 open or deferred lines or the plan reaches 256 KiB. It lists an open line that names the same pull request, issue, commit, thread, offer or work id as a later done line without waiting for the line's `recheck:` date, and it counts work ids such as `docs-fix-20261016`. It keeps UUIDs out of commit and work-ID matches, including encoded thread URLs (explicit `mcp:` thread matches still work). It prints "close-out due" when every remaining item is deferred, treats a short user request such as "user asks for a release" as awaiting the user's yes or no, and reports a plan marked paused without a done line recording the user's Pause as a finding.
- Two opt-in Claude Code Stop hooks hold back a final reply once and fail open. `scripts/stop-claim-check.mjs` blocks a reply that says nothing is left or the session is complete while the session's plan still has open or deferred items; text inside matching double quotation marks, backticks or a fenced block is ignored, so a reply that quotes the phrase passes, and an unmatched quotation mark hides nothing. `scripts/stop-ready-work-check.mjs` blocks a reply when none of the active plan's open `[ ]` items waits on anything and the reply has no coded offer, no stated blocker or trigger and no handback claim. A plan can opt in to a stricter reading with a `Stop-check: strict` line alone on a header line (the first 40 lines, before the first heading): the hook then blocks when any open item names no wait (so a plan with one ready item and one waiting on CI blocks under strict and passes by default), counts a "Recommended: reply `1a` or `go`" line beside coded options as an offer, and ignores lint errors on ledger lines. The ready-work hook reads a plan whose first line is a `# Title` (the title no longer ends the header) and treats a `Status:` that is a sentence about progress as active (only paused, blocked, waiting, on hold, held, complete, completed, done, archived, abandoned, cancelled, superseded or closed stop it). Both hooks find the plan a session used in a transcript that is not Claude Code's (a Codex rollout) by the plan paths its tool calls name. See `evals/end-of-reply/README.md`.
- `hr-handoff`'s description says a low-quota handoff applies only when the `low-quota-handoff` modifier is enabled.

- `hr-benchmarking` makes the runner choice a rule: new and extended benchmarks use the tool reference's runners (Hyperfine, Tinybench, oha), a runner a project already uses counts only when it is one of them or wraps one, and a hand-written timing loop (`performance.now()`, `Date.now()`, `process.hrtime`, shell `time` around a script) is not a runner. A project that has one names it in the plan before the first run and moves the timing onto a listed runner or records what the runners cannot measure. The run plan names the runner and its version, and each reported result names the runtime versions it was measured on and is rerun when a new runtime release is likely to change it. Any other project runner (Criterion, a browser tracer) stays only with the user's agreement. The reference says how Hyperfine makes a cold or warm run (`--prepare`, `--warmup`) and that no listed runner times a live browser or UI, which needs repeated runs and a variation criterion set in advance.
- `hr-benchmarking` keeps benchmarks short. A benchmark that would take more than 30 minutes, use most of the machine or spend money starts with a pilot: the smallest sample that can show the answer, a stated rule for stopping or expanding, and the user's approval for each expansion. Once the required coverage and controls are in, size to the preset variation criterion: the fewest cases, the shortest per-run duration and the fewest runs that can resolve it, with no extra arms, stages, warm-ups or repeats unless the user asks. A comparison a shorter run cannot resolve is reported as inconclusive, with the estimated cost of a longer run instead of running it. The new section "Keep it as short as the decision allows" adds: rerun only what changed, two runs per arm only on the user's request (extended to three and then five only for comparisons inside the criterion), shorten a run only as far as repeated runs still agree, make one arm a unit so the fresh admission check is paid once per arm, retry a refused admission within seconds from a controller that holds nothing between attempts, and declare a duration and a wall-clock stop with the user choosing between a smaller plan and more time. The three-runs-per-arm default and the cap of five are unchanged.
- `hr-benchmarking` also asks each run to print counts of the work it did and a hash of its output and to compare them on the first pair of runs (a deterministic counter may screen whether to run the full measurement but never replaces it); describes a replay check for a change that should keep a query tool's answers (real queries from past session transcripts, limited to an allowlist of public repositories, against the old and new builds); asks, for a slow test suite, to total each test file's startup time before splitting or tuning, and, before reproducing a CI timeout locally, to read the per-test durations from CI's passing runs; and says how to count CPUs and trace off-CPU time under WSL2 (`nproc --all` ignores a cgroup CPU quota while other counters follow it and round a fractional quota differently, and a `bpftrace` recipe covers a PID namespace that differs from the kernel's). Host-wide swap page-ins (`pswpin`, `zswpin`) are a diagnostic, not a reason to reject a run; reject on swap-outs or writeback, growth of the workload cgroup's own swap or zswap use, or cgroup high, max or OOM events.
- Add `skills/hr-benchmarking/scripts/unit-observer.py`, a continuous observer for one measured unit that runs in one cgroup. It checks the host admission limits throughout the unit (memory, host and workload pressure, unbroken coverage with a last sample at the stop) and adds competing CPU (host busy cores minus the workload cgroup's own CPU) and the workload cgroup's own counters (swap, zswap, memory.events, directory identity), comparing every sample with the first. Host swap-out and zswap activity are recorded per interval and reject only with `--storage-phase`; `--host-only` counts the unit's own CPU as competing. It budgets observer CPU over the collection interval and records `observer_cpu_interval_s` beside the lifetime `observer_cpu_s`, and writes every sample. A clean summary does not qualify a run by itself.
- Add `skills/hr-usage-report/scripts/turns-per-task.ts`, which counts turns, output and tool calls per human prompt in Claude Code transcripts and compares windows matched on model or prompt origin, so a fall in output per request can be told apart from a rise in steps per task. The usage report page sets `html` to the host's own `--background` (with the old dark color only as the fallback for a standalone file), so it shows in T3's `html_render` on the thread background instead of as a slab and follows the host's light or dark theme; chart and panel colors are unchanged.

- The multi-agent reference gains delegated-work rules. Bind a chosen model effort through the host's advertised control and verify the effective settings instead of trusting a suffix or requested value; record sender follow-through on a handoff as a Ledger item the named acceptance closes; and, on T3 Code hosts, read a delegated task's progress, including why a background child must not launch in a mode that can wait unseen for approval and how to take a result from a child that finished but still shows running. For a Cursor child, a Monitor reads the child's provider log from the start and follows it for the SDK's `turn-ended` update, matched on the task id with its boundary, then the parent inspects the thread and nested work before `task_cancel`. The command reads `${T3CODE_HOME:-$HOME/.t3}/userdata/logs/provider`, waits for the log in a shell that has `nullglob` set (it runs `shopt -u nullglob 2>/dev/null || :` first, so `sh -e` does not stop on a missing `shopt`), and needs `T3CODE_HOME` to be an absolute path with no surrounding whitespace. New tests run the command from the reference against a fake data directory (default, a path with a space, logs outside `userdata`), under `bash -O nullglob` and under `sh -e`. The Ledger paragraph is shorter, and its current-state text carries no observation dates. Recording acceptance authorizes no replay of a completed external effect and waives no attempt or frozen-evaluation limits.
- New opt-in modifiers: `maintainer-edits` enables maintainer edits on GitHub PRs from personal forks, with unsupported cases and workflow-secret access made explicit; `bun-runtime` covers existing and new JS/TS commands, inline helpers and child runtimes (shared utility examples and executable headers choose Bun, ordinary CLI tests follow their parent runtime, the npm CLI keeps its Node consumer entry point, and release metadata checks run with Bun while npm publication keeps its existing checks); `compact-status` shapes substantial updates on long-running or delegated work as Goal, Done, Next and Needs you, with a direct result link when available and required decision offers last; `compact-reviews` keeps labeled review judgments to evidence and limits, omits unused fields, preserves required review formats and avoids repeating findings in work-status summaries; and `code-over-stale-docs` makes an agent follow the conventions in existing code when documentation and code disagree, point out each mismatch in the final reply, and follow the documentation instead when it says the code is legacy or being migrated. The last is adapted from arXiv:2610.30571. It is a modifier, not a core rule, because it lets existing code outrank a documented standard the code does not follow; it covers conventions such as naming, formatting and structure, not commands or safeguards. When the applicable rules give existing code precedence, as this modifier does, `hr-code-review` reports code that follows the existing code as an inconsistency, not a Standards violation.
- The `compression-codecs` modifier is split into a short always-loaded rule (codec order, runtime check, browser negotiation, gzip exceptions) and an on-demand reference (starting levels, measurements, negotiation edge cases, browser support, how to measure). The `coded-offers` modifier prints offer codes in lowercase (`1a`, `1b`, `2a`) across its README and setup-skill mentions, the card and backlog-view references, and the end-of-reply evals, graders and tests, and names the optional `question-cards` modifier instead of a "§ Question cards" section (questions stay text-only while that modifier is off; when it is on, cards go beside the complete text offer). A reply's code still matches in any case (`2A` selects `2a`), and an offer is still recognized in either case. The end-of-reply grader and the continuity checker flag an uppercase code printed on an option line or in the acceptance line.

- The core rules gain these:
  - Review before landing: one local review of a task's changes (with `hr-code-review` or the host's reviewer subagent) before opening a pull request in a repository the user owns or pushing straight into its default branch, each finding fixed or answered. A change a formatter or generator produced with no hand-written edits is exempt, and so is a records-only change of dated findings or figures copied from cited sources, after checking each figure against its source. This replaces the sentence that left owned repositories to their own review requirements; the review before a pull request to an external upstream project is unchanged. The `solo-operator` modifier says the user's direction is the review after that local review. Findings must establish their stated consequence and distinguish change-caused regressions from pre-existing defects using an equivalent base comparison.
  - Pull requests are created ready for review, not as drafts, unless the user asks for a draft, since review bots skip drafts by default.
  - Before opening a pull request that changes something the project states about itself (scope, supported platforms, defaults, limits or counts), search the old wording and its synonyms across the README, package and registry metadata, docs, graphics with their sources and alt text, tool and help text, setup output, and the hosted repository's description, topics and social preview, and add a check that fails on the old claim where the project can.
  - A change whose deploy is a separate step from the merge is not done until it is live or the user defers the deploy; its ledger line stays open until the live revision contains the commit, and a go to merge covers the deploy only where a standing rule says so.
  - A session is closed out, not paused, whenever it can be: a deferral you chose yourself, or one that waits only on the user, is a decision to offer in the same reply, and only the user pauses a session. A parked item a named owner explicitly accepted, and the ledger records as moved, no longer prevents the whole-session completion claim or the close-out. The close-out instructions are split into shorter paragraphs.
  - Cleanup and files: agents remove their own scratch directories, task worktrees and local branches without being asked once the work is merged or saved elsewhere and the checks pass (a worktree an app session is bound to, such as a T3 thread's, stays for the app's own cleanup; nothing of another session's or an app's, no force-removal, no deleting by age; the scratch modifier and the agent-work reference say the same). An inventory report or a merged-branch status does not prove a worktree is released. A file with uncommitted changes you did not write is edited, never rewritten, because a whole-file write takes the other changes with it. A long run must outlive the call that launched it: a bare `nohup … &` can still die when the call's session or process group is reaped, so such runs belong in their own session (`setsid`, a detached systemd unit with an explicit working directory, or the host's capped job runner) with a liveness check after launch. A long-running process is recorded with a time limit as well as its PID, port and stop command.
  - Design and delegation: a change keeps no second algorithm, transport or scrape that quietly takes over when the first breaks; it ships and proves the primary, deletes the old path and fails loudly. Extra defensive machinery needs a concrete failure, evidence it can occur and its maintenance cost, and a decision is asked only when it expands the authorized scope. A worker brief carries the user's request in their own words beside your reading of it, gives each item a check that counts the effect (a delete sent exactly once) and numbers a batch of feedback with an owner for each item. A question that presumes a property ("only behind the flag, right?") is a request to check it: answer with evidence and fix a mismatch only where the task already authorizes the fix, otherwise report it and offer. A change that touches more than three places still gets a script, but an analysis script is written when it repeats across many files or records. React guidance prefers render-time derivation, event handlers and supported library callbacks over unnecessary effects.
  - Replies: a reply is one paragraph that opens on the answer unless an offer, closeout, backlog, comparison table or numbered steps are due, and the limit applies to the report, never to the investigation. A chart, table, diagram, image collage or mockup is built self-contained, checked for how it renders and shown with the host's own preview or render tool when it says more than prose. References to other conversations use their current displayed titles and available links, or a project or task description when a title cannot be verified, never routing aliases or opaque identifiers. A trial or pilot that exists to decide a wider rollout is phase 1 of it: the offer includes that rollout as phase 2, and waiting is a deferral only the user chooses. Report a missing entity only after retrying the other documented identifier forms: T3 Code writes attached-thread references as `thread_<uuid>` while its thread tools reject that form in favour of the bare uuid or `mcp:<uuid>`, and a thread known only by its title is found by listing projects and searching each. The core rules no longer name a modifier that may be off.
- `hr-code-review` matches each changed behavior in the final diff to its supporting checks or observations and reports unverified behavior (passing static checks or mocks do not establish runtime behavior they never exercise), and checks that a retry, poll or batch loop changes something before the next attempt and whether one failing item stops later items when the loop's contract says they should continue. `hr-maintainability-review` treats a change that takes a file from under 1,000 lines to over 1,000 as a finding by default, challenges repeated checks on values a schema, constructor or internal type already guarantees, and has a comment keep-list (a license header, behavior forced by an outside dependency, platform or protocol, a formatter directive, a public API doc comment, or a link explaining a constraint the code cannot express; a comment on surprising code the project wrote is a signal to restructure it). `hr-lean-plan` calls a slice of more than about ten steps a smell to split by owner or mergeable piece. The 1,000-line and ten-step figures are judgment numbers, not measured ones.
- `hr-test-audit` reports a run that executed zero cases (all skipped, no tests found, or a comparison that could not run) as unproven, never as a pass, and a test report states how many cases executed. It rejects three more kinds of test: one for a module the change did not touch or a harness added for completeness, one written to lift a coverage threshold that still passes with the covered branch deleted, and one that waits a fixed delay where an observable condition could be awaited; a test that separates two states must be run against the ruled-out state. It tells agents to isolate copied application data and disable executable work and live credentials before use, and distinguishes rendering fixtures from proof of backend behavior (fixture safety depends on the project; no shared checker enforces it). `hr-tdd`'s guide to good tests asks tests to run against a scratch home and config directory, leave the person's real desktop alone, clean up after themselves, and assert a random outcome over many runs.
- `hr-plain-prose` says how to write a code comment: keep one for a non-obvious reason, a hidden constraint, a gotcha or documentation a signature cannot carry, skip one that restates the code, and leave an existing comment alone unless the change makes it false. It flags more missing spaces in counts, revision references and punctuation before counts, while preserving literal technical tokens. `hr-diagnosing-bugs` gains a reference on keeping a diagnosis honest (compare against an owned baseline, treat a contradicted theory as dead, do not count two routes that share a premise as corroboration, do not trust a query's projection, a half-rebuilt arm or a single run against a flaky base), and its bug-reporting steps warn that a YAML issue form field with a `render:` value (such as `render: shell`) is wrapped in a code fence by GitHub, so a fenced block inside it breaks the rest of the field.
- `hr-audit-choices` credits its source, dzhng/jevgrep's `audit-choices` skill, in `THIRD_PARTY_NOTICES.md` and a bundle `NOTICE.md`, and treats an empty list of choices on work the user left open as a red flag rather than a pass. `hr-navigation-retro` no longer disables model invocation, so a scheduled run or another agent's workflow can call it (its description says to use it when asked to run a navigation retro; its Codex metadata allows implicit invocation), and its example commands run the parser with `python3 -B`. `hr-better-accessibility` asks for a single-pointer alternative to every drag, because a keyboard path does not help touch and switch users. `benefit-chart.py` alt text no longer ends a note, headline or workload with two periods.

## 0.17.0 - 2026-10-17

- The `hr-what-next` open-work check (`check-open-work.mjs`) has a new group, "possibly resolved by a later
  done line" (`resolvedLater` in the `--json` output). It lists open or deferred items whose `recheck:` date
  has passed and that share a pull request, issue, commit, `mcp:` thread id or offer ID with a later done
  line. The result was probably logged as a new line instead of closing the old one. A commit made only of
  digits or only of letters counts when the line says "commit" or "sha". A token that more than 8 ledger
  lines name is too common to count, and `--repo` makes a bare pull request number that repository's. The
  group reads only the plan text, runs on a plan that fails its lint, and does not change the exit code.

## 0.16.0 - 2026-10-17

- The `periodic-updates` modifier now says to arm the status watcher in the step that launches the job.
  The watcher posts a line every interval even when nothing changed, so one that fires only on milestones
  does not satisfy it. The modifier also says to wait on the job through the watcher, not in one long
  blocking call. The launch reply gives the total ETA, and gives it again when it changes, including when
  more rounds are queued.
- `check-pr-review.ts`, and so `merge-pr.sh`, now refuses while any check on the head commit is
  unfinished, failed, cancelled or timed out. It used to look only at CodeRabbit and cubic, so a
  pull request with a red CI check could merge. Neutral and skipped check runs still pass, a head
  commit with no checks passes, and `--wait` polls while another check runs. The gate does not tell
  required checks from optional ones, so a failing optional check also blocks the merge.
- The headline in `docs/assets/overview.png` now reads "Working rules for coding agents". It still said
  "Always-on", which the README and the banners dropped in 0.14.2.
- Repository only (not in the npm package): a new end-of-reply screening scenario, `periodic-launch`, grades
  the launch reply of a long job. The reply must give the update interval and either an ETA with its basis
  or the word "unmeasured". It fails when it blocks on one `sleep` or `timeout` of 10 minutes or more.
- Repository only (not in the npm package): the end-of-reply eval wrapper `claude.sh` accepts `EOR_KEEP_ENV`.
  It is a space-separated list of `CLAUDE*` or `ANTHROPIC*` variable names to keep, so a run can use a login
  that lives in the environment. The default is unchanged, and every such variable is still unset.
- Repository only (not in the npm package): the end-of-reply eval grader no longer drops a reply's opening
  prose when a scenario allows reads. A reply with a status line, a read-only call and an acting call, and
  no prose after them, is now graded whole. Its required patterns can match the status line.

## 0.15.2 - 2026-10-17

- The plan-source paragraph in the `hr-handoff` reconciliation reference is split in two, so no paragraph
  in the `hr-handoff` skill exceeds 900 characters. The wording is unchanged.

## 0.15.1 - 2026-10-17

- The `hr-handoff` reconciliation checker no longer ignores item lines outside a plan's `## Ledger`
  section, done and dropped ones included. It counts them and reports a gap naming the first five (the open
  or deferred ones, when there are any). The receipt is then partial, and a receipt that claims complete
  coverage is invalid. A plan with every item line in its ledger section reports as before.
- The `hr-what-next` open-work check keeps running the checks that read only the plan text when the plan
  fails its lint. Offers, re-check dates, the Purpose line and the open markers outside the ledger are
  reported next to the lint errors, and the result is still invalid input. The checks that read the host
  (scratch, checkouts, the audit record, GitHub) wait for a valid plan. Every unchecked box outside the
  ledger is listed; prose labels such as "Deferred:" are listed up to five, with a count of the rest.
- The successor-thread reference says a thread that holds no offer writes its offer list as "none".
- The header comments of `verify-landed.sh` and `merge-pr.sh` say exactly what the deprecated
  `--idle-primary` and `--preflight` flags do in each script.

## 0.15.0 - 2026-10-17

- Landing no longer waits on, or asks the user about, a local checkout. The landing rule, the landing and
  squash-landing references and the squash-landing modifier drop "leave alone a checkout another session or
  job uses, or whose use you cannot tell" and the stop on doubtful ownership. A checkout of the default branch
  that is strictly behind and has no uncommitted changes to tracked files is fast-forwarded with
  `git merge --ff-only <sha>`, regardless of who has it open. A dirty, diverged or mid-operation one is skipped
  and reported with its path and reason. Removing a worktree still waits on use.
- `verify-landed.sh --ff` and `merge-pr.sh` fast-forward the checkout that holds the default branch themselves.
  Sessions, processes and roster entries are never inputs, and untracked files do not block the sync unless
  a fast-forward would overwrite one. A checkout they skip is reported as `sync skipped at <path>: <reason>`,
  and both scripts then exit 3: landed, local sync pending. A caller that treats every non-zero exit as a failed landing must treat 3 as landed. A
  checkout whose Git state cannot be read is skipped, never updated. Both scripts accept
  `--idle-primary <path>` and ignore it with a note on stderr. It takes the next argument as its path unless
  that argument is missing or starts with `-`. `verify-landed.sh` also accepts `--preflight`. Without
  `--commit` and `--branch`, it prints a note and `preflight skipped: it no longer gates landing`, checks
  nothing and exits 0. With either one it exits 2. `merge-pr.sh` rejects `--preflight` as an unknown argument
  with exit 2. Both legacy options will be removed in a later release.
- A new opt-in modifier, `compression-codecs`, prefers zstd, then brotli, then gzip for data a project writes
  itself, using the first one that every writer and reader of the data supports. It limits zstd to runtimes
  that have it and negotiates browser responses by `Accept-Encoding`. It keeps gzip where another tool reads
  the file, keeps WebSocket compression on `permessage-deflate`, and gives starting levels for hot, cold,
  dynamic and static data.
- Repository work now says to read the default branch of the repository the change will land in before
  creating a branch or worktree. The agent fetches it and bases the work on its tip. That repository is your
  fork when the change lands there and upstream when a pull request targets upstream. A branch name shown by a
  tool or harness is not evidence of the default branch. A base named by the repository's own guidance still
  wins. The upstream-contributions modifier lists this step before submitting a pull request.

## 0.14.2 - 2026-10-17

- The README banner images no longer say "Always-on". Their tagline now matches the README alt text and
  the repository description: "Working rules and skills for AI coding agents".
- The repository has a security policy (`SECURITY.md`). It says what the installer and skill scripts do,
  asks for vulnerabilities to be reported through GitHub's private vulnerability reporting, and states that
  only the latest release gets fixes. The file is not part of the npm package.

## 0.14.1 - 2026-10-17

- The GitHub Actions reference now covers cancelling superseded pull-request runs (a stable group key,
  cancelling only on pull-request events, the path-filter caveat) and skipping checks on draft pull requests.
- The squash-landing procedure no longer quotes CodeRabbit's status text. It says an existing review
  check on the head must report completion and that a skipped or cancelled review is not a
  completed one. The CodeRabbit status test ("Review completed") stays in the `hr-pr-followup`
  review helpers reference, where the gate applies it.

## 0.14.0 - 2026-10-16

- The `hr-pr-followup` review gate (`skills/hr-pr-followup/scripts/check-pr-review.ts`) now treats
  the check named `cubic · AI code reviewer` on the head commit like CodeRabbit's. A running check
  refuses, and `--wait` polls it. A completed one must conclude SUCCESS, so a NEUTRAL or skipped
  result, which means cubic did not review the head, also refuses until someone comments
  `@cubic review` or its limit clears. A head commit with no cubic check is not blocked, and
  `--wait` does not wait for one to appear, so in a repository that uses cubic, confirm its check
  has posted before landing. The `.coderabbit.yaml` missing-check test still looks only for
  CodeRabbit.
- The release procedure (`release-batching` reference) now says to check every package for commits
  past its latest release tag before any decision to publish. When there are any, it recommends a
  new release first. This covers public and private packages and republishing an existing tag, which
  ships the tagged content without the later commits. A package that has never been tagged has no
  baseline, so the check says so and treats the publish as its first release. The recommendation
  does not permit tagging, publishing or announcing.
- The README header now reads the latest GitHub release and the npm version from badgen, which
  replaces the Shields release badge that failed with a token-pool error. A text link under the
  badges opens each of the banner's four feature chips: core rules, opt-in modifiers, your own
  layer and a project's `AGENTS.md`. The banner's alt text names the project and what it is.

## 0.13.0 - 2026-10-16

- **Breaking for saved chart specs:** `skills/hr-writing-pr/scripts/benefit-chart.py` now requires
  the spec's top-level `band`, the variation criterion declared before the first run, as a finite
  non-negative fraction of the baseline (for example `0.04`). It used to default to 0.03, so a spec
  saved without `band` now exits with a message; add one. A change at or inside the band is labeled
  "no clear change".
- **Breaking for hosts that check the reply boundary:** `checkBoundary(reply, state, context)` in
  `scripts/continuity-boundary.mjs` (a repository script, not part of the npm package) now accepts
  only version-2 handback records. The host passes the current plan text, session id and turn id in
  `context`. It also copies in the receipt that the `hr-what-next` open-work check prints for that
  plan, session and turn (`--json --session <id> --turn <id>`; both flags together, never with
  `--archive`). Every open item needs an explicit classification, ready actions and unsent results
  block handback, and each ready decision must appear as a presented offer option. A host's own
  stop, hold, pause or low-quota signal (`context.stopReason`) passes the check without validating
  the record, even when it is absent. A producer's `paused` disposition alone does not. Without that
  signal, version-1 records and two-argument calls fail; `evals/end-of-reply/README.md` ("Adapter
  migration") describes the records.
- Decision questions now explain what would change and why it matters before recommending an option,
  in every offer format. Coded options no longer limit reasons to when the user asks. The Writing
  rule and the plain-prose skill prefer ordinary names before identifiers, and the plain-prose skill
  adds that a question says what each answer authorizes. A new `evals/skill-fires` scenario checks
  the explanation, and its grader rejects a reply that performs or presumes a check the user has not
  selected.
- Add the opt-in `web-image-formats` modifier. It prefers WebP for supported raster images when it
  saves bytes at acceptable quality, preserves other format requirements, and checks delivered
  derivatives before claiming savings.
- `hr-handoff` gains a reference for handing work to a successor thread. A successor keeps the base
  title and ends it with ` v<N>`. The first thread counts as `v1` and is renamed at the handoff.
  Threads are found by registry row, project and thread id, never by title. Stale injected guidance
  warrants replacing a session only when the change is session-critical (an always-on rule, a safety
  rule, the catalog entry of a skill it uses, a subagent definition). Skill bodies and docs need
  only the reread. A replacement never happens mid-turn, mid-evaluation that fixed its guidance, or
  with an external action pending, and only when the session is idle with its ledger reconciled. The
  handoff names each open offer by ID so a bare `go` cannot select the wrong one. The outgoing
  thread is marked settled with a pointer to the successor. The successor re-points each registry
  row, scheduled task, pull request watch and messaging name that the host lets it bind. Items it
  cannot bind stay with the outgoing thread, with a recorded reason.
- `hr-benchmarking` no longer has a 3% default band for "no clear change". There is no minimum gain
  size. A favorable difference counts as a gain when the outputs are identical and it lies outside
  the variation criterion. The criterion is declared before the first run and is the comparison's
  own run-to-run spread, from its A/A arm or already-known variation. A worse difference outside the
  criterion is a regression, labeled worsening. When the criterion cannot support a percentage, the
  result is kept separate and unsupported differences are labeled inconclusive. A gap inside the
  criterion is still "no clear change", and memory and CPU costs are reported beside the gain.
  `hr-writing-pr`, the thread-visuals reference and the `upstream-contributions` rule now point at
  the declared variation criterion instead of a "reporting band".
- `hr-benchmarking` now gives a default stopping rule for performance claims, in place of "no
  universal minimum". Run 3 alternating runs per arm. Add 2 more per arm only when the arms' ranges
  overlap or the gap is within the variation criterion, for a cap of 5. If 5 runs per arm leave the
  comparison unresolved, it is reported as inconclusive. Another count is used only when the user
  asks for it or a run is too long to repeat 3 times. It is declared with its reason before the
  first run. Results always carry the run count and range, never a bare average. The expected
  wall-clock time is stated before the first run. The JavaScript reference no longer asks for at
  least 10 runs when timing startup. `hr-agent-guidance-audit` keeps its pass/fail rule screening (4
  or more runs, 9 per arm for a smaller gap) as a deliberate exception to this default.
- `hr-benchmarking` now says to test the newest stable release of each candidate. If the installed
  or deployed version differs, the results say so. The agent asks which to test when the request
  does not settle it. When told to use an older version, it uses that and offers the newest as an
  alternative.
- `hr-benchmarking` supports fast component feedback through real production entry points, comparing
  each piece with its immediate predecessor. Integration milestones compare the integrated workload
  with its predecessor and original baseline and check caller costs; isolated gains do not establish
  application gains. Metric selection follows the question, with memory, storage I/O and cache-state
  limits made explicit.
- `hr-benchmarking` adds JavaScript performance hunt guidance: count repeated work, check growth and
  resource lifetimes, and compare synchronous work with async I/O, yielding and workers. It covers
  queueing and transfer costs, runtime-specific measurements, and responsiveness versus total CPU
  cost.
- `hr-benchmarking` adds local profile viewing with speedscope, native/JavaScript CPU attribution,
  the `perf report --no-inline` workaround, heaptrack overhead and off-CPU tracing limits. Its oha
  guidance names `--latency-correction` and the required `-q` rate limit.
- The `hr-code-review` panel recommendations gain an entry for Muse Wonder Full 1.0 on the Bug Hunt
  board: two runs each at xhigh (41.5 of 105) and max (42.0). It has no published price and is
  reachable only through a Muse Code subscription plan. The existing Opus 5.5 and Sonnet 5.5 entries
  were checked against the same board data again and their figures are unchanged.

## 0.12.0 - 2026-10-14

- This version was never published to npm (its publish job failed with ENEEDAUTH, run 38615008492); npm goes from 0.11.0 to 0.13.0. Install 0.13.0 or later.
- **Breaking for configs that list it:** the `swarmail` modifier is removed. It only told an agent
  where to find the instructions of one agent-mail product, so it was not general guidance. A
  `house-rules.json` that still lists `swarmail` under `modifiers` now fails. `compose.mjs`, the
  installer, `config status`, `config catalog`, `config preview`, `config set` for any other change
  and `setup --json` stop with `unknown modifier "swarmail"` and write nothing. The existing
  `rules.md` and `composed-skills` stay as they were. To repair the config, run `config set` with
  `--disable-modifier swarmail`, review the preview, then repeat it with
  `--apply --expect <revision>`. The interactive `house-rules setup` screen lists `swarmail` as an
  unavailable modifier and removes it when toggled.
- **Breaking for configs that list it:** the `hr-change-impact` skill is removed; `hr-code-review`
  covers its method. A config that lists `hr-change-impact` in `skills.include` now fails
  composition with "unknown shipped skill". Replace it with `hr-code-review`.
- Upgrade note: text that only matters with several parallel sessions or coded offers (numbered
  questions with options like 1A, 1B) left the core rules. The cross-session relay paragraph and the
  notice after an authorized push that changes guidance or tooling were always on in 0.11.0. They
  are now in the opt-in `cross-session-relay` modifier (it declares `hr-agent-guidance-refresh`);
  enable it if you want them back. The sentence about offer IDs and `go`/`continue` is in
  `coded-offers`. The `shared-host-load` modifier keeps its name and position, so existing configs
  still resolve, but its exclusive-slot and reservation text is gone.
- New skills:
  - `hr-sqlite` is a checklist for code that opens, configures, queries or copies a SQLite
    database, and for "database is locked", slow queries and WAL growth. Each item says whether it
    was measured, comes from the SQLite documentation or is suspected or reported by one source. A
    read-only script (`scripts/inspect-sqlite.py`) reports a file's journal mode, statistics, FTS
    tables, WAL size and mount options, and with `--source` scans source text for each
    `journal_mode` mention with no earlier `busy_timeout` in the same file; it does not establish
    run order. One item covers running reads on a worker connection with a synchronous driver.
  - `hr-usage-report` measures where Claude Code, Codex and OpenCode usage went by provider, model
    and role at list prices, and renders model comparisons as self-contained HTML charts and
    verdict tables (it runs with Bun). For Claude Code it keeps the transcript line with the most
    output tokens for each streamed response and reads `projects` under `~/.claude` and every other
    `~/.claude_*` or `~/.claude-*` directory, a linked directory once; `--claude-projects <dir,dir>`
    replaces the list.
  - `hr-forgotten-work-audit` audits a project's past sessions, plans, handoffs and pull requests
    for work that was asked for, promised or deferred and then dropped from every live list. It
    reads the history and writes only what is named here: workers write their own result file, the
    coordinator writes the consolidated report and a last-audit record at
    `audits/<project>/last-audit.json` in the notes directory, and the step that turns results
    into decisions may add owed items to a plan the session owns.
    It gives five verdicts (done, tracked, dropped, forgotten, unclear) and a coverage row per
    slice of history. The `hr-what-next` open-work check warns when a plan with a
    `Project: <name>` line has no such record, an unreadable one, or one older than 30 days (a
    default, not a measured interval).
  - `hr-research-shared-links`: when a session opens with a shared link, or the user asks what to
    borrow from one, the agent follows it to its primary source, checks the claims and searches
    the user's own rules and past decisions. It rates each idea adopt, consider or skip with
    evidence on both sides and records the terms it searched. It selects on link-and-ideas
    requests, not on requests to implement what an article describes.
- New optional rules:
  - `backlog-visual` adds a dark panel of every open item, grouped by what it waits on, to a
    backlog report, with the same groups as a Markdown outline where the host cannot render the
    panel; `backlog-outline` adds the outline alone. With neither, a backlog report is the ranked
    table. They cannot be enabled together, and `hr-house-rules-setup` asks which to use.
  - `model-default-questions` (setup preset `--questions default`) gives no instruction about how to
    ask questions, so the model and host ask their usual way. Without it, the core rules say text
    only. Setup asks at install, in plain words (Model default, Text only, Clickable choices when
    available), with a separate yes/no for short reply codes under Text only. It keeps the other
    offer rules (recommendation first, what each option changes) and cannot be combined with
    `coded-offers` or `question-cards`.
  - `periodic-updates`: a job expected to run longer than about 10 minutes (or one that has run
    that long with no estimate) posts a one-line status update every 5 minutes unless the user
    names another interval (a default, not a measured value). Each update gives completed/total or
    a percent, the ETA with its basis or "unmeasured", and findings so far, and is posted even when
    nothing changed. A milestone, failure, stall or forecast change goes in full. Where the host
    has a background watcher or timer the agent arms it, and a watcher event that changes nothing
    gets at most one line.
  - `upstream-contributions`: a measured optimization, fix or defect found in a third-party project
    is offered for submission to that project once the evidence is complete, through the channel
    its contribution guide names (comment, issue, discussion or pull request). The user sees the
    exact text once before it is posted, unless they waived that for a named kind of submission and
    set of projects.
  - `cross-session-relay` (see the upgrade note above).
- `hr-what-next` sorts every open item by what it waits on (actionable now, needs your decision,
  waiting on others with a trigger and owner) and does not recommend a waiting item before its
  trigger fires. Invoking it asks for the backlog: undecided items are offered, or walked through in
  groups when three or more questions are open, and each answer is recorded as yes, no (dropped) or
  defer with a trigger. Its new open-work check (`scripts/check-open-work.mjs`) reads the
  `## Ledger` section of a plan. It lists open and deferred items, scratch directories and
  checkouts the session owns that no item names, items whose pull requests or issues are all
  merged or closed, past or due `recheck: YYYY-MM-DD` dates, and waiting items with no date. It
  also lists follow-ups written as prose outside the ledger, answered offers that omit what
  happened to the other options, and `unanswered offers: N` (a warning at three). It warns when a
  plan has no `Purpose:` line. `--archive` moves a plan to the archive only when it is completed
  and nothing is open. `--app-managed <path>` reports a checkout an app retires as a warning, not
  a finding.
- Core rules:
  - They are about 5% smaller by size when composed with every optional rule off (26,324 to 24,912
    bytes against 0.11.0, measured with `--out`), in more direct wording. The cross-session relay
    text and the offer-ID sentence moved out (see the upgrade note), and the entries below add
    requirements.
  - Before a close-out (ending the session), pause or end of work, the agent gives closure: what was
    done, the overall findings with their key numbers, what was learned and what remains. It adds a
    visual of the findings when the work produced measurements, comparisons or decisions and the
    host can render one.
  - Session purpose: the session states its purpose in one sentence. Anything else it finds is
    parked (noted, not investigated) as one deferred line in the ledger, the list of open items kept
    in the session's plan or another durable list. The agent mentions it once after the answer and
    keeps it out of offers until the user asks for the backlog or the purpose is finished. The
    `plan-files` rule adds a `Purpose:` header line.
  - Offers recommend the option that finishes the work properly and holds up over time, not the
    quickest one. Dependent steps are separate options labeled "(Recommended, phase 1)" and
    "(Recommended, phase 2)", and a required step is never an optional alternative. An option that
    produces a change names what it changes and the steps it includes; one that creates a rule,
    skill, document or script also names the owning repository and what was searched. With three or
    more offers open and unanswered, a new decision is queued in an `hr-what-next` walk-through (the
    open questions asked a few at a time). With `coded-offers`, each option is a list item of a line
    or two, nothing may follow the acceptance line, and an offer visual is made only when the user
    asks and the host can render one.
  - Finishing work and the ledger: before asking the user to do something, the agent checks the
    actual state and does what it can itself. A no is dropped, as are options the user passes over;
    only work the user wants done later is deferred. A session that has finished and landed its own
    work ends with a close-out question that recommends `All done`. Work filed upstream or handed
    to another owner closes as moved, with the owner and link, unless the session still owes a step
    or waits on its result. The `plan-files` rule adds that
    rebuilding a ledger from an earlier plan carries every open or deferred line over;
    `hr-handoff`'s reconciliation checker rejects an open line carried only as context, and an item
    that absorbs several open lines without saying why.
  - Reporting explains why the answer must come after the last tool call (some hosts hide earlier
    text behind a collapsed summary line). It says to finish bookkeeping first and to repeat the
    whole answer if a tool call must follow, and it points to the host clock (`date +%Z`) as a
    source for the user's local timezone. The always-on Writing rule asks for plain language in
    every reply, naming a thing by what it is, not by a label the agent coined (`hr-plain-prose` has
    the procedure).
  - The `multi-agent` modifier treats each review finding as a claim. A reproduced failure or a
    cited requirement confirms it and it gets fixed; otherwise the agent answers with the reason.
    A reviewer's remedy is a suggestion.
  - Issue, discussion and comment visuals (`references/thread-visuals.md`) are added only where
    they show a spatial interface state, a before/after comparison, a trend across measurements or
    a branching flow. The exact facts stay in text beside the visual, with alt text, and the
    capture is checked for private paths and credentials. Attach with `gh ... --attach` where your
    `gh` version supports it; otherwise use a browser signed in to the user's GitHub account. The
    bug-reporting reference says to submit a YAML issue form through that form in the browser.
  - Landing and review. The agent also leaves alone a checkout that another session or job uses, or
    whose use it cannot tell (0.11.0 covered only another session's checkout). When it may update a
    default branch checked out elsewhere (it knows no session or job uses that checkout, as in
    0.11.0), it now runs `git merge --ff-only` with the fetched head instead of
    `git pull --ff-only`, which another process's fetch can make fail. The `squash-landing` modifier
    lets an enabled automatic review begin instead of requesting one, and merges only after an
    existing review check reports completion. The `low-quota-handoff` modifier says five-hour limits
    do not trigger a handoff and a usage reading must never cost model turns or read credentials.
  - `no-attribution` and `hr-writing-pr` give agent or model disclosure exactly as a repository's
    contribution guidelines ask, where they ask for it, and nothing else.
  - Composing rules inline (without `--out`) no longer drops three core rules. Sections that point
    to a reference (Landing and Reporting among them) are replaced by the reference text in that
    mode, and in 0.11.0 the Landing and Reporting references lacked the leave-alone-a-checkout rule,
    the five-items-per-list line and the benefit-column paragraph. They now carry them.
  - Wording written for one setup, or that read as jargon, was rewritten for any user with the
    requirements unchanged except where noted above ("decision" for "disposition"; the
    `## Ledger` section and `trigger:` markers that scripts read are unchanged), and the core rules
    no longer name one host's version or command. The `hr-read-reddit` description now states that
    Reddit's RSS support ends November 13, 2026 and that output can omit comments.
- Release procedure: before the first publish step of any version bump (tag, package publish,
  GitHub release or announcement), two audits run and their corrections land first. The changelog
  audit covers every repository: each pending entry is checked against the code that will ship,
  iterations of one concern merge, and entries a user must act on stay whole. The factual accuracy
  audit covers every public repository: READMEs, graphics with their alt text, listing text,
  documentation, release notes and the announcement are checked for old versions and figures.
  `rules/references/release-batching.md` holds both, and the `release-batching` modifier points to
  it.
- Setup and installer:
  - `install.sh` stops on an unknown option instead of running a full install, says what to check
    when the repository cannot be downloaded, and no longer names a partial skills directory that
    does not exist. A re-run whose composed skills match the installed ones says "The skills are
    unchanged" and keeps no extra `composed-skills.previous-<date>` directory. Status lines use `~`
    like the closing text. `install.ps1` gets the same changes except the unknown-option check,
    which only `install.sh` has.
  - An invalid or empty config names the file in the error, and an unknown modifier says to remove
    it from `modifiers` (`config set --disable-modifier <name>` for a stored one). The compose
    summary reads "composed N lines of rules from N optional or personal rule file(s)".
  - Setup is easier on a first run. Skill descriptions no longer start with a stray quote, and a
    fresh configuration lists every optional rule on the first screen instead of "No matches"
    (likewise skills). In the interactive `setup`, enabling a rule that expects a skill (for
    example `cross-session-relay` and `hr-agent-guidance-refresh`) also selects that skill, so the
    warning no longer repeats. After `save`, setup prints the one command that applies the
    selection: the installer again for a checkout (naming `HOUSE_RULES_DIR` or
    `HOUSE_RULES_CONFIG_DIR` when not the defaults), or `house-rules --config` for the npm package.
- `hr-code-review` covers what a change can break beyond its diff. It adds an Impact section
  (`references/impact.md`) when asked or when a diff touches stored shapes, outside readers,
  timing, configuration or pinned dependency behavior. `references/reviewer-role.md` is a
  host-neutral brief for a standing reviewer or a read-only review sub-agent (`PASS` or
  `BLOCK: N`, findings by severity, verification limits reported separately).
  - It can also set up, plan and adjudicate a review panel (several independent model reviewers; a
    seat is one reviewer). `references/panel-setup.md` asks only
    open questions and saves portable preferences after confirmation, stored in the config's
    `panel` object (`config set --panel-file`).
  - `scripts/panel-plan.mjs` resolves preferences and a bindings file (which gives each model alias
    in your preferences its launch settings and, optionally, its model family and whether it is
    pay-per-use) into the seats a panel would run before any model is called. Project and task
    layers can only tighten the user's policy, and `meteredRoutes: included-only` rejects a
    pay-per-use route.
  - `scripts/acp-panel-client.mjs` is an Agent Client Protocol (ACP) client over stdio for panel
    seats (`references/acp-client.md`). `references/panel-adjudication.md` says which claims count
    as corroborated, and `scripts/check-receipts.mjs` checks the `path:line` citations in a panel's
    logs.
  - A small dated catalog (`references/panel-recommendations.json`) records what was measured and
    writes `unknown` for anything not recorded.
- `hr-handoff` covers what the host binds to the thread being handed off. Scheduled tasks, linked
  pull requests and watches, and any agent-mail or messaging registration are each moved or
  recorded as staying. The skill names the receiver's exact call where only the receiver can bind
  an item, and reads each move back (for a handoff that is not a low-quota stop).
- `hr-benchmarking` adds three method points: attribute time to a suspected component in the real
  workload and time the change inside that workload, run an A/A arm (the same variant twice) when
  the workload's variation is unknown, and check agent or model comparisons for a ceiling.
  Procedures for one machine (taking a benchmark lock and fencing CPU cores for a run) left the
  skill, and `references/priority-findings-20261006.md` is deleted. The JavaScript reference lists
  verified findings on running under Bun versus Node and now covers server code. It says to measure
  the longest event-loop stall next to wall time, time the real function, count events and bytes
  when volume is the cost, prove moved work with a test that holds the main connection busy, and
  treat another researcher's numbers as leads.
- `hr-agent-guidance-refresh` is trimmed to what holds on any host: it rereads changed instructions,
  skills, subagent definitions, configuration and the tools it relies on, holds the update while an
  evaluation fixes its context, and treats a reread as no proof that injected context changed. Its
  name and path are unchanged. `shared-host-load` follows the host's
  declared budgets and checks load before resource-intensive work.
- `hr-pr-followup` ships three landing helpers under `scripts/`. `merge-pr.sh` (needs Bun)
  squash-merges a pull request and deletes only its remote head. `verify-landed.sh` checks that the
  default branch contains the commit and fast-forwards a clean default checkout. `check-landing.py`
  reports by content whether a checkout's work landed and lists processes still using it. A
  repository that lands by fast-forward push is named in the `HR_PUSH_LANDED` environment variable.
- `hr-writing-pr` leads with the measured benefit. The first sentence gives the figure and
  workload (for a bug, who hit it and what now works), and a qualified result gets a headline
  chart from `scripts/benefit-chart.py`. The script needs matplotlib, draws a dark PNG and prints
  alt text, and `--table` prints the same values as a Markdown table. A change too big to read in
  file order gets a numbered reading order.
- `hr-diagnosing-bugs` requires every issue to offer or link the pull request
  (`scripts/check-pr-offer.mjs` fails a draft that does neither). `hr-better-accessibility` asks
  for a unique `id` on each inline SVG `<title>` and `<desc>`, with a `<desc>` that says what the
  figure shows.
- Smaller skill changes: `hr-agent-guidance-audit` has a verdict method for deciding which skills,
  docs and scripts to retire or merge and `references/prune-workflow.md` for shrinking always-loaded
  guidance. `hr-maintainability-review` also handles whole-repository over-engineering audits.
  `hr-design-exploration` has a single-component mode (three variants on one design axis).
  `hr-lean-plan` leaves out steps added only in case something goes wrong.
- Repository only (not in the npm package): the end-of-reply eval was extended to screen
  other agents and the optional rules, and `evals/skill-fires/` is new; see their READMEs.

## 0.11.0 - 2026-10-09

- First npm publication of `@bompus/house-rules`, with the `house-rules` CLI
  and bundled rules, skills and docs. Later versions publish from a GitHub
  release through npm trusted publishing.

- Upgrade note: `--out` now also writes `house-rules-references/` beside the
  rules file, and the written rules link into it. Keep that directory with any
  copy of the rules file. Stdout keeps the procedures inline. Composition
  refuses overlapping output paths and will not overwrite modified or
  unrecognized files in that directory.

- Upgrade note: the sample `examples/person/house-rules.json` now selects no
  modifiers and eight skills through `skills.include`. Existing configs are
  unchanged and keep the full shipped skill set.

- Upgrade note: core gained a `## GitHub Actions` section. A personal-layer
  section with the same heading now fails composition; give it
  `replaces: GitHub Actions` frontmatter instead.

- Split the benchmarking collector notes and the variation criterion into
  shorter paragraphs so the newer notes stand on their own. The wording is
  unchanged.

- When a review bot spends a usage-limited review on each pushed head,
  hr-pr-followup runs the gates before the first push, sends one push per
  review round, waits for the running review unless a push fixes an
  independent blocker, and integrates the base only when the PR needs it.

- A short "next?" in hr-what-next now always covers unanswered questions from
  earlier offers, owned uncommitted files, unpushed commits and held
  checkouts, and the number of other live ledger items. It may not say that
  nothing is left or that nothing needs the user while any of them remain.
  The end-of-reply grader treats "nothing needs your input" as a completion
  claim and accepts a coded offer that re-presents a later question, such as
  Question 2, when its option codes use that question's number. A new scenario covers a "next?" with an unanswered question.

- Update the benchmarking tool notes for Hyperfine 2.0: commands run without a
  shell by default, peak memory is measured on Linux and macOS, hardware
  counters are opt-in with `--metrics` there, and the JSON export layout
  changed.

- Split the Reporting table paragraph so the before/after metric guidance stands
  on its own. The wording is unchanged.

- Before landing a changed benchmark evidence reader, run it over the saved
  archive after integrating the base branch and compare its accepted and
  excluded records with the frozen reader's.

- Add an optional fenced-core benchmark arm for shared hosts: with the user's
  authorization, move other threads the user may change off the benchmark CPUs
  for a finite phase, record processes that stay unfenced, gate on foreign CPU
  of those CPUs, and restore every moved thread afterwards. The Linux
  process-attribution collector now reports per-CPU busy cores (excluding
  steal time, also for the host total) and each process's reaped-child CPU,
  attributed to the parent that reaped it. Short or tail metrics get an
  absolute variation floor or a percentile or count metric, and automated stop
  rules use the acceptance analysis code. CPUs that go offline or online during
  a sample are reported as null instead of idle, and undecodable process names
  keep their attribution.

- Put performance results before lengthy verification details in pull requests.
  Keep required template sections, collapse supporting commands and avoid
  repeating result tables in prose. Prefer useful performance charts beside exact
  tables, with a preview before publishing a new visual style.

- Show percent or times benefit in before/after metric tables. Keep benchmark
  collector, scheduling and qualification details in measurement records unless
  they affect the claim or the reader requests them. Use a practical 3% no-clear-change
  reporting band, with measured variability still required for gain claims.

- Reconcile task and ledger records on resume, changed requests or results,
  phase completion, and before offers or handoffs. Preserve completion evidence,
  superseded history and unresolved user scope.

- Report progress during long work and show clock-time forecasts in the user's
  local timezone. The optional effort-estimates modifier includes whole-task
  and running-job forecasts with consistent numeric progress counts.

- Add optional versioned panel preferences through guarded configuration preview
  and save. Ordered aliases and policy are stored without discovering providers,
  changing existing presets or invoking models. Unrelated settings are preserved.

- Require review of the final diff before submitting pull requests to external
  upstream projects; owned repositories and maintained forks keep their policies.

- Add finite Linux and Windows process-attribution collectors to benchmarking
  tooling, with process birth identities and observer cost records.

- Keep routine reply lists focused while preserving complete inventories and
  required options. Check reply openings and endings for a clear answer and
  any required next action.

- Check blocked, paused and completed handbacks in the end-of-reply evaluator.
  Add replay cases for redundant approvals, missing offers and exact-source
  limits, plus an explicit boundary-record checker for opt-in host pilots.

- Review-helper diagnostics direct callers to inspect the review integration and
  repository policy instead of requesting a manual full review. Existing
  review gates remain required.

- Require full-session reconciliation and a saved completed state before saying
  a session is complete and can close. Preserve unfinished work when paused.

- Add GitHub Actions guidance for native parallel steps, shared runner resources,
  failure diagnosis and fork automation settings.

- Sort package fields and dependency maps with Oxfmt while preserving script order.

- Benchmarking guidance separates processing-worker limits from reported OS-thread
  counts and requires revised admission before relaxing a declared stop condition.

- Default ordinary benchmarks to normal scheduling and available CPUs. Keep
  scheduling restrictions explicit and historical protocols unchanged. Issue
  and pull request reproductions omit incidental execution wrappers while
  retaining material measurement conditions.

- Accept inspection as qualification for bounded repository work within host
  limits. Missing resource measurements alone no longer require a fresh
  benchmark-owner grant; required hooks, input freezes and specific user stops
  still apply.

- Check authored documentation and configuration files with Oxfmt; preserve
  exact-content test fixtures.

- Require bug reports to isolate underlying operations, verify their connection
  to the original symptom and distinguish causal evidence from runtime guesses.

- The plain-prose checker flags counts and measurement units joined to prose
  without spaces, while preserving literal identifiers in code spans. The
  writing recipe applies the check to outgoing agent messages.

- Require a remaining-work check before every reply ends, including completed
  phases, landed pull requests, status answers and external waits. Continue
  authorized work or automatically present the next ready decision; distinguish
  blocked or deferred work from an empty ledger.

- Clarify that benchmark locks do not block qualified non-heavy checks or pause
  other tasks. Classify actual commands and preserve measurement inputs, resource
  budgets and separate repository or installation write locks.

- Export detailed backlog reporting through a bundled `hr-what-next` reference,
  independently of skill selection. Keep general reporting and automatic completion
  duties inline, and preserve full inline output for default API and stdout callers.

- Add a bundled ACP v1 review client with terminal execution disabled, confined
  physical file reads, denied permissions and verified model, effort and read-only
  mode bindings. Provider selection and authorization stay with the caller.

- Export the enabled multi-agent modifier's complete delegation, review and cleanup
  procedure through rule references, retaining inline safeguards and full inline
  output for default API and stdout callers.

- Written rules now export core Landing and selected Squash landing procedures
  through independent references, retaining safety boundaries inline. Default
  composition and stdout retain full procedure bodies; personal replacements
  suppress the resources they replace.

- Export release-procedure references beside written rules independently of
  selected skills. Keep stdout and configuration previews inline, and protect
  exported references from overwriting modified or unrecognized files.

- Clarify checkout protection during integration and retain the guarded move
  after landing. Point release guidance to the full shared procedure, align the
  handoff picker with resumable handoffs and remove repeated palette wording.

- Add `hr-tdd` for requested test-first implementation, with bundled test and
  mocking examples. Keep red-green cycles separate from review-stage simplification
  and preserve fresh-install skill selections.

- Document the Reddit reader's announced November 13, 2026 RSS cutoff,
  potentially incomplete comment output and partial web-search fallback.

- Add optional GitHub review-feedback and single-thread resolution helpers to
  `hr-pr-followup`, with complete-read checks, dry-run resolution and
  lost-response verification.

- Keep unverified stale-text matches out of navigation ranking scores and detect
  missing-path diagnostics beyond result prefixes without counting source quotes.

- Start fresh installs with eight skills and no modifiers. Add explicit shipped
  skill selection while preserving existing configs and personal layers. Setup
  introduces relevant additions without requiring a catalog-wide decision.

- Require new guidance proposals to explain their need, existing alternatives,
  evidence, activation limits and setup or maintenance cost.

- Clarify that agent guidance audits cover the requested repository scope,
  including skill description accuracy.

- Extend navigation retrospectives to OpenCode JSON exports, Cursor CLI stream
  JSON and ACP v1 recordings. Include undated events by default, warn about
  missing tool evidence and require timestamps only for explicit date windows.

- Add dependency-free numbered setup for modifiers, skills and question
  preferences, with review, explicit save and stale-revision recovery.
  Saving changes configuration only; generated output and host connections
  remain separate steps.

- Add an explicit-only navigation retrospective with selected transcript inputs,
  repository-root mappings, supported Claude/Codex metrics and synthetic tests.
  Transcript discovery and sensitive findings stay with the host.

- Add an explicit-only project tracker setup skill that reuses existing issue,
  domain-term and ADR conventions without imposing unrelated setup.

- Notify affected sessions after agent-component updates and refresh subagent,
  configuration, script and tool discovery alongside deployed rules and skills.

- Clarify demand-based inspection of competing jobs, diagnostic uncalibrated
  activity counters and finite resource reservations with productive light work
  while waiting.

- Clarify that lean planning drafts and critiques plans in the conversation
  without changing files or writing code; preserve explicit-only invocation.

- Prefer useful visual explanations, comparable actual interface captures and
  accessible equivalents while labeling illustrations and respecting task scope.

- Add independently written PR splitting and follow-up skills, with recovery
  coverage, per-slice verification and existing-authority landing behavior.

- Clarify stock UI audit review versus cleanup triggers, and benchmark timing,
  memory and saved-evidence assessment; preserve invocation policies.

- Separate observer cost budgets from contention and pressure gates, account for
  all collectors, and require sensitivity evidence for claims of negligible
  observation effects. Record protocol versions before execution and preserve
  historical rejection verdicts. Retain over-budget runs outside accepted
  evidence; declare stop rules and replacement limits before execution. Record
  budget failures separately from foreign-load and pressure failures.

- Explicit maintainability reviews now support entire repositories and
  subsystems, account for coverage gaps, use maintenance-priority verdicts for
  those scopes, and distinguish structure from correctness, UI, tests and
  measured performance.

- Share review evidence assessment, weakened-test accounting and verification
  limits through the existing code-review skill.

- Share guidance-verification methods and research, lesson and override
  maintenance through the existing audit and refresh skills.

- Move pure source credit into distributed notices, carry notices in affected
  standalone skill bundles, and document notice carriage for rules-only exports.

- Six existing skills now clarify API field access and change reports, runnable
  impact evidence, explanation sources, planning blockers, structural review
  findings and stock UI candidates. Invocation metadata stays unchanged.

- Routine completion offers now focus on the next decision and owned landings;
  full backlog reviews list every live candidate. Deferring displayed proposals
  preserves other pending work and the latest valid offer in the ledger.

- Guidance authoring now assesses third-party adaptations within selected scope,
  preserving source ownership, licence requirements and provenance.

- The opt-in shared-load modifier now follows host-defined resource budgets
  instead of prescribing fixed concurrency, memory limits or platform commands.
  Without a host budget, get operator direction before whole-repository or
  parallel local work.

- Completion and blocked checkpoints now check the task ledger and offer the
  highest-priority ready next step without waiting for a "next?" prompt.

- Guidance refresh now discovers optional Swarmail update procedures through
  product instructions, CLI help and approved local documentation.

- Swarmail coordination now points to product-owned instructions, tool contracts
  and approved local documentation instead of copying operational recipes.
  Shared coordination rules retain independent checkout ownership checks.

- Benchmark guidance now freezes artifact and historical evidence identities,
  qualifies required observers, and bounds independent-case continuation and
  retries while preserving admission and pressure gates.

- Relay guidance now clarifies whether a handoff informs or requests work, names
  its action, repository and owner, and distinguishes source changes, installation
  and guidance additions while preserving verified authority and scope.

- Release batching now audits documentation, comparisons, performance claims,
  announcement materials and release notes against verified state before
  releases or public announcements.

- Add manual QA guidance for reproducible human checks after agent verification,
  and revisit related owned work when a correction disproves a shared assumption.

- Benchmark guidance now verifies saved run identities and qualification from raw
  evidence, and limits observer-induced retention in WeakRef memory probes.

- The benchmarking skill now links a dated priority experiment record, including
  positive, zero and negative nice results, inheritance behavior and scope limits.

- Cross-session selection guidance now binds relayed offer choices to verified
  source messages and exact scope instead of the receiving session's offer codes.

- Swarmail sender guidance now omits routine and courtesy mail, narrows resource
  notices to remaining dependencies, and uses supported quiet delivery for
  normal/low informational mail while preserving actionable wake delivery.

- Benchmark guidance now records candidate inventories and subset coverage,
  and keeps cache owners reachable through the final retention observation.

- Guidance refresh now checks approved deployed revisions at session boundaries,
  rereads affected rules and skills once, and distinguishes installed or delivered
  updates from loaded-context evidence while preserving frozen evaluations.

- Clarify dependency selection by comparing supported features, integration and
  maintenance costs, transitive requirements and shipped size; distinguish
  build-time generation from runtime compilation and measure performance
  uncertainty only when it could change the choice.

- Resolve GitHub guidance links with URL queries to their local file paths,
  including raw Markdown URLs, while preserving encoded filename characters.

- Explain-code and PR-writing guidance now choose compact code views and
  structural diffs when clearer than prose, preserving source references,
  guards, ordering, verification and uncertainty.

- Clarify benchmark evaluation contracts and labels, invalidate specificity
  estimates for defective clean controls, and separate completion, format and
  artifact acceptance from verification costs and attributable account charges.

- Strengthen API response checks for real caller/path cases and supported output
  schemas; require explain-code traces to identify runtime roles and guarded
  writes in both main and helper guidance. Change-impact checks now include
  relevant history, local dependency patches, supported surfaces and reverse
  operations. Lean plans check module coupling and shared-path feature leakage;
  API response reviews use the owning exposure skill and report its absence.

- Benchmarking guidance now requires justified run matrices and exploratory
  screening before preset repeated confirmation of selected comparisons.

- Clarify reporting guidance to use compact tables for multiple benefits,
  tradeoffs and differences from current behavior, one item per row, with
  evidence and uncertainty.

- Remove test fixtures after successful and failed tests, and support
  `HOUSE_RULES_TEST_TMP` across composer, configuration, installer and eval tests.

- Add `hr-design-exploration` for four ranked visual directions, top-two feedback
  and rounds retaining the two selections alongside one variation of each.

- Explain internal shorthand in ordinary language; require offers for decisions
  and for live candidates at task completion. Repeat estimates when requested,
  relevant or changed.

- Use loaded local submission guidance in PR and bug-report skills; add local-reference guidance and a source audit that catches GitHub pointers to known checkouts.

- Clarify that logic fixes permit a focused follow-up review without requiring
  one. Record its scope and round limit before starting; further fixes do not
  restart the limit or trigger another whole-change review.

- Search open and closed issues and pull requests before creating either; reuse
  applicable work or explain and link a distinct scope, regression or replacement.

- Give every `hr-` skill an explicit `HR: ` display label while preserving
  command identifiers and invocation policies.

- Clarify `hr-what-next` discovery for full-session tasks and unanswered or past
  questions.

- Keep task responsibility in the current conversation unless the user directs
  a transfer or a handoff rule triggers; historical sessions do not assign work.

- Add `hr-what-next` for scoped remaining-work reconciliation and prioritized
  decisions, including short next-work requests and full session audits. Full
  audits save the individual table in a durable report.

## 0.10.0 - 2026-10-05

- Add `hr-progress-report` for task activity, evidence-based milestone progress
  and remaining wall-clock time, with blockers, waiting conditions and unknowns.

- Use tables for comparisons and repeated records. Show scoped backlog and
  research items in priority order based on the task's goal, expected impact
  and decision value, with readiness and uncertainty stated separately.

- Add an opt-in `release-batching` modifier to batch approved compatible changes
  with a defined cutoff, preserve repository release requirements, and let
  urgent fixes ship without waiting for unfinished work.

- Add a configuration CLI for browsing and toggling modifiers and skills, choosing question preferences, and previewing validated changes before safe writes.

- Prefer isolation over elevated benchmark priority. Record effective scheduling
  settings equally across comparison arms, preserve deployment settings for
  representative results, and test priority changes in separate sensitivity
  pilots under the host's resource rules.
- Batch approved changes into releases instead of publishing a version for each
  pull request. Record changes under `Unreleased` until the batch is ready;
  urgent fixes can still ship independently. Review checks accept matching
  `Unreleased` entries.

## 0.9.2 - 2026-10-05

- Make text-only questions explicit: do not call question-card tools unless
  the question-cards modifier is enabled. Setup explains text-only and
  optional card formats before changing the configuration, including
  differences in availability and presentation across hosts, providers and models.
- Preserve complete text offers when cards are enabled, and remove the card
  modifier when a user changes to text only.

## 0.9.1 - 2026-10-05

- Observe compressed-swap activity and cgroup ownership when interpreting Linux
  benchmark pressure. Stable disk swap counters alone do not prove no swapping.

## 0.9.0 - 2026-10-05

- Rename all shipped skills with the `hr-` prefix. Update skill invocations,
  personal override directories and frontmatter names, exclusions and host
  links. Rule headings and modifier names are unchanged. No old-name aliases
  are shipped. See [the upgrade guide](docs/skill-names.md).
- Refuse legacy exclusion names and ambiguous personal override names before
  composition writes output. `skills.independent` records generic personal
  skills intentionally kept alongside their prefixed counterparts.

## 0.8.0 - 2026-10-05

- Add five web UI skills for accessibility, colors, layout, typography and
  interface writing, with their supporting references and discovery metadata.
- Preserve both upstream MIT notices and pinned provenance. Mobile browser
  checks distinguish device emulation from hardware verification, and
  `theme-color` guidance accounts for platform support.
- UI review verdicts fit within the host's completion rules.

## 0.7.3 - 2026-10-05

- Align resource-counter boundaries with measured work. Keep post-run
  observations diagnostic and report admission and monitoring overhead
  separately from workload time. Batch compatible probes when they dominate
  elapsed time.
- When a local phase has unknown resource use or budget, contact the reservation
  owner, host coordinator or operator and record agreed limits before launch.

## 0.7.2 - 2026-10-05

- Reserve shared machines only for heavy local phases or deliberately isolated
  local performance measurements. Remote inference, light CLI work and remote
  waits do not need an exclusive slot. Keep timing conditions visible when
  evaluating remote agents and models.

## 0.7.1 - 2026-10-05

- Swarmail priority guides when a receiver considers pausing its task.
  High or urgent mail can justify saving work, handling an authorized
  request and resuming. Normal or low priority leaves the pause decision
  to the receiver based on content. Priority grants no additional authority.

## 0.7.0 - 2026-10-05

- Handoffs now reconcile transcript records and linked task ledgers with an
  offline checker. The receipt records source counts and gaps, item outcomes,
  owned and dependency pull requests, and commits without pull requests.
- The checker reports complete, partial or invalid mechanical coverage.
  It cannot find promises hidden in records classified as context, discover
  unreported sources, or decide whether an outcome is supported semantically.
  An unfinished receipt never delays a low-quota stop.

## 0.6.5 - 2026-10-05

- Attribute benchmark CPU, load and resident memory before treating them as
  competing work. Expected own utilization does not reject a run; actual
  resource pressure still does. Use a settled fresh interval between arms and
  investigate uncertain overlap before a decisive comparison.

## 0.6.4 - 2026-10-05

- Benchmarking starts with one run per arm. Correctness-only checks can use
  one candidate run. Performance claims need repeated alternating runs to
  assess variation, with the run plan and variation criterion set before the
  first result used for the claim. Retain pilot results separately.
- Bug hunts use the current benchmark-backed model order. An unavailable
  primary falls back to the next eligible model, recording the model, effort
  and reason while preserving review independence and billing limits.

## 0.6.3 - 2026-10-05

- At task or session closeout, check for reusable lessons and save their
  condition, recommended action and evidence. Link existing rules or checks
  instead of duplicating them. No lesson entry is needed when none emerged.

## 0.6.2 - 2026-10-05

- Issues and pull requests with major or material changes now get a new,
  linked submission in every repository. Carry forward evidence and unresolved
  feedback, verify the replacement, then close the old submission as superseded.
  Routine corrections stay in place.

## 0.6.1 - 2026-10-05

- Portable bug reporting now lives in `diagnosing-bugs/references/reporting.md`: search existing reports, reduce and verify a case, preserve submission metadata, follow up with evidence, and verify fixes. Shared rules point to this guide; fix-scope guidance lives in `writing-pr`.
- Before filing a bug in any repository, reduce and run the smallest
  self-contained reproduction. Trace library failures to individual operations,
  preserve the original failure, and separate suspected causes from confirmed
  ones. If reduction fails, ask before submitting the broader case.

- Pull requests should try the simplest adequate fix first and use a focused,
  reviewable diff. Larger performance changes need measurements explaining why
  the simpler approach is insufficient.

## 0.6.0 - 2026-10-05

- New `benchmarking` skill: portable comparison methodology and a focused
  tool reference for timing, profiling, debugging and correctness checks.
  Keep workload identity, repetitions and measurement limits with results.
- Shared-host-load modifier: allow light work in other sessions during heavy
  jobs and measurements. Pause competing jobs rather than whole sessions;
  account for hooks and child processes, preserve the measured environment,
  and release reservations while waiting on remote work or reviews.

## 0.5.20 - 2026-10-05

- Before submitting a GitHub issue or pull request, read its templates and
  contribution guidelines and use the matching template. Preserve issue-form
  behavior and verify required labels and routing after submission.

## 0.5.19 - 2026-10-04

- Core § Implementation economy: replace rather than wrap. When nothing
  outside the change depends on the old shape, update every caller and keep
  no compatibility path, shim or migration. Delete what the change left
  unused and list it in the report.
- Core § Reporting: name each choice made in passing that costs the user
  something if missed, in words they would still recognize a week later.
  Prompted by the guidance in Claude Code's built-in "You should know" plugin.
- `plain-prose` § Make it easy to read gains four rules. Keep a step near 20
  words and a descriptive sentence near 25. Write each step as one command
  with its condition first. Use no names coined during the work. Make report
  headings state the takeaway. The length and step rules follow ASD-STE100,
  held loosely.
- `plain-prose` checker: flags a sentence over 30 words, counted across
  wrapped lines, skipping code and front matter.

## 0.5.18 - 2026-10-04

- `diagnosing-bugs` § Question the premise: after two fixes that rest on the
  same assumption fail the same check, write the assumption down and gather
  rerunnable evidence that would show it false before a third fix. Adapted
  from pstack's attack-the-premise principle.

## 0.5.17 - 2026-10-04

- Core § Implementation economy: when a change touches more than three places,
  or an analysis covers more than three files or records, write the script
  that does or proves it. Do the first unit by hand and confirm the script
  reproduces it. A second run must change nothing and repeat no external
  action. Adapted from pstack's build-the-lever principle.

## 0.5.16 - 2026-10-04

- Multi-agent modifier: the review-rounds rule from 0.5.15 is its own
  paragraph, so the paragraph before it fits a 900-character limit again.

## 0.5.15 - 2026-10-04

- Multi-agent modifier: after a model review's findings are fixed, review again
  only when a fix changed code logic. Fixes that touch only docs, comments,
  changelog text or tests ship on local checks, and the pull request says no
  further round ran. Before this change nothing said when to stop, and agents
  re-ran reviews after fixes to wording alone.

## 0.5.14 - 2026-10-04

- plain-prose checker: fewer false cues. A sweep of 378 tracked Markdown
  files in two repositories found six kinds. The word-table rows in SKILL.md
  no longer flag their own terms. A table row is skipped only when every term
  in its first cell is one of the skill's cue words.
  Straight double quotes that wrap onto the next line are skipped like
  one-line quotes. The colon after a list item's opening label (a phrase
  ending in a parenthesis or code, or up to six words with no linking verb)
  is no longer a colon reveal. An administrator ("elevated") shell on Windows
  and "elevation" as interface shadow depth no longer match the "elevate"
  cue. A dash between two code spans, as in a range of two code values, no
  longer reads as a spaced dash. A table cell holding only a dash is an empty
  cell, not prose. Code spans now count as words in the colon rule, which
  finds 11 reveals the earlier version missed. In that sweep the change
  removed 237 of 833 findings.

## 0.5.13 - 2026-10-04

- Swarmail modifier: a session whose register hook already named it at
  session start uses that name and does not call `macro_start_session` or
  `register_agent` for another. Elsewhere it registers with
  `macro_start_session`, passing its name as `agent_name` when it has one.
  Before this change the rule told every agent to call
  `macro_start_session` before its first edit, and agents that did so
  without the session tag got a second name.

## 0.5.12 - 2026-10-04

- plain-prose: `scripts/check.mjs` lists the spots in a draft the skill asks
  you to reread: em dashes and other dash stand-ins, colons between two
  clauses, curly quotes, filler phrases, and the words in the skill's two
  word tables, which it reads from SKILL.md. It skips code, URLs, text in
  straight double quotes, block quotations and kept passages, and exits 1
  when it finds anything. "Check the result" tells the agent to run it first.

## 0.5.11 - 2026-10-04

- Core § Writing: before a public name is settled (project, repository,
  package, command or MCP server), search the package registries it could
  publish to and GitHub, and for an MCP server the official MCP registry,
  Glama and awesome-mcp-servers. Exact and near matches are reported beside
  the candidate; the user picks. A near match, ignoring case and separators,
  differs by one letter or contains the candidate whole.

## 0.5.10 - 2026-10-04

- `writing-for-agents` § Pruning: a rule a check can enforce lives in the
  check. The document keeps the reason, the deliberate exceptions and the
  check's name. A new mechanical rule gets a check in the same change or is
  marked unchecked.
- `read-x-links`: a fourth step keeps a post's claims apart from what its
  linked source shows, reports what the tool actually does, and names claims
  with no evidence behind them.

## 0.5.9 - 2026-10-04

- LICENSE names the copyright holder as Aaron Queen instead of the GitHub
  handle bompus. The license terms are unchanged.

## 0.5.8 - 2026-10-04

- End-of-reply eval README: results of the first `--baseline` run on seven
  models, three runs each. The rules passed 62 of 63 replies, a one-sentence
  instruction 26 and no rules 21. The main README links the result.

## 0.5.7 - 2026-10-04

- End-of-reply eval: `--baseline` also runs every scenario with a
  one-sentence instruction in place of the rules and with no rules, prints
  each arm's passes, and warns about a scenario that passes in every arm.
  The rules arm alone sets the exit status. The idea of a no-skill arm comes
  from QingYunA/agent-html's eval runner; no code was copied.

## 0.5.6 - 2026-10-04

- Core § Implementation economy: the second time the same mistake or
  instruction comes up, it is encoded in structure before prose, in this
  order: a type, a lint rule, a test or check script, a shared helper, a
  runtime check. A written rule is the fallback when none of these would fail
  or block the mistake if it happened again.

## 0.5.5 - 2026-10-04

- Core § Reporting: the answer and anything the user must read or act on go
  in the reply's text after its last tool call. When a question card ends the
  reply, that text comes after every other tool call, right before the card.
  In one reply the requested links were written before a status
  check and never reached the user: the transcript held only a reasoning
  summary of them.

## 0.5.4 - 2026-10-04

- `question-cards`: no card when the choice depends on content only the text
  carries, such as images, tables, code, links or a long comparison. That
  offer goes as text alone. Each card option's description must stand on its
  own. On one host the card showed before the text written ahead of it, and
  the user had to answer without the screenshots the text held.

## 0.5.3 - 2026-10-04

- `question-cards`: asking the user to choose between options is an offer,
  even when the user asked to be asked, so it gets the full text offer on
  every host, with or without a card. A one-line question, a line saying the agent will ask, or no text
  does not count. Card labels keep the offer's codes, with an example. In a
  check where the user asked to be asked, three of five models sent little or
  no text before the card, and three used labels without codes.

## 0.5.2 - 2026-10-04

- `effort-estimates`: the first paragraph is split in two, so each stays
  under the 900-character paragraph limit some downstream configuration
  checks enforce. The wording is unchanged.

## 0.5.1 - 2026-10-04

- `effort-estimates`: a reply that moves an earlier quote shows the earlier
  figure beside the new one and names the evidence that moved it. The number
  of review and fix rounds comes from the comparable run, or from the task's
  own rounds so far, instead of assuming one. Asked how much time remains
  without a named scope, the agent answers for the whole task and gives any
  running benchmark, build, test suite or CI run its own labeled finish time.

## 0.5.0 - 2026-10-04

- New `question-cards` modifier. On hosts with a multiple-choice question
  tool, every offer is also sent as a question card, in the same reply right
  after the complete text offer. Without such a tool the text offer goes
  alone, and the agent does not look for a substitute. It also covers how an
  agent that delegates work answers a worker's card.
- `coded-offers`: a question card goes in the same reply, right after the
  text offer, instead of in its own later reply. In a check across agent
  hosts, a model given the old wording ended its reply after the text and
  never sent the card. Another section of the rules can now ask for a card,
  as well as a skill or plugin.
- `house-rules-setup` asks whether you run Swarmail and how offers should
  appear (plain, coded, or coded with a question card) before the remaining
  modifiers.

## 0.4.2 - 2026-10-03

- `effort-estimates`: the rule covers every estimate of work the session or its
  workers would do, in prose as well as in options. It never quotes human
  developer time (days, focused days, sprints) for that work. An estimate from
  a worker, doc or other model is converted to the session's wall-clock time
  with a comparable run, or dropped, never relayed as given. Workers are asked
  for scope (pieces, files, unknowns) rather than effort.

## 0.4.1 - 2026-10-03

- Core: before installing or enabling a third-party plugin, hook, skill that
  ships scripts or MCP server, check on a local copy what it can reach
  (commands, file writes, network hosts, skipped permission prompts, text added
  to the model's context). It uses the host's static listing where one exists,
  such as `claude plugin validate` for Claude Code mods from 2.1.287, and
  reads the scripts and server code the listing leaves out. Anything beyond
  the extension's stated purpose goes to the user before it is installed.

## 0.4.0 - 2026-10-03

- `install.ps1`: the installer for Windows 10 and 11
  (`irm .../install.ps1 | iex`), with the same runtime choice, environment
  variables and kept skills directory as `install.sh`. It runs under Windows
  PowerShell 5.1 and PowerShell 7. The checkout goes to
  `%LOCALAPPDATA%\house-rules`.
- `install.sh` and `install.ps1`: a run in the same second as the previous one
  keeps its own backup of the skills directory instead of nesting it inside the
  earlier backup.
- `.gitattributes` checks text files out with LF line endings on every
  platform.
- `stock-ui-audit`: findings name files with forward slashes on Windows too.
- CI also runs the tests on Windows.

## 0.3.0 - 2026-10-03

- `install.sh`: a one-line installer for Linux and macOS. It picks the newest
  Bun 1.4 or newer, otherwise the newest Node.js 22 or newer, clones or
  updates the checkout, creates a starter config when there is none and
  composes the rules file and skills. A previous skills directory is kept
  under a dated name, never deleted. The README quick start leads with it and
  keeps the manual steps for Windows and custom checkouts.

## 0.2.10 - 2026-10-03

- `effort-estimates`: the same rule in fewer words, so the paragraph stays
  under the 900-character ceiling a composing layer checks.

## 0.2.9 - 2026-10-03

- `effort-estimates`: before calling an estimate unmeasured, search for a
  comparable finished run (the same kind of work with the same waits) in logs,
  plan entries, pull request timestamps and earlier session transcripts, and
  say where you looked. An estimate is unmeasured only when no such run has
  both start and end times. A quote stays the same in later replies unless new
  evidence moves it.

## 0.2.8 - 2026-10-03

- Core: the end-of-task checkout check reads only your own branches
  (`git log <yours> --not --remotes`), since checkouts
  share branches and `--branches` or a bare `HEAD` can list another session's. The report covers
  your own leftovers; other sessions' work stays out of it unless it blocks
  yours.
- `squash-landing`: an app-managed checkout left on a landed branch is the
  app's to retire and goes unmentioned; a dirty or doubtful one is recorded
  where the task is tracked.

## 0.2.7 - 2026-10-03

- `plain-prose`: the description says it applies even to a short message or
  reply, so the skill loads when an agent drafts a Slack reply, an email or an
  issue comment for a person. In Claude Code routing tests it loaded for 14 of
  18 such prompts across two skill catalogs, up from 0 of 9 on one catalog
  before the change. It kept loading for closing reports and stayed off
  agent-instruction edits, quick answers and code.

## 0.2.6 - 2026-10-03

- `plain-prose`: the description names the final report on a task, so the
  skill loads when an agent writes it. In Claude Code routing tests on two
  skill catalogs, it loaded for 5 of 6 closing-report prompts, up from 0 of 6,
  and still stayed off agent-instruction edits, quick answers and code.

## 0.2.5 - 2026-10-03

- Core: keep a list of every checkout you touch, outside ones included, and
  check each before ending a task; name the owner of work you leave, or say it
  is unknown. When asked to send text through a channel you cannot reach, hand
  over the exact text instead of posting it another way.
- `coded-offers`: what calls for a closing offer, where its candidates come
  from, and that a candidate held by a "don't start until asked" safeguard
  stays listed as "(Not Recommended)".
- `plan-files`: check every `blocked-on-user` plan at session start, point at
  the plan or handoff that owns an item, and sweep other sessions' plans only
  when the user asks what is waiting on them.
- `scratch-on-disk`: a harness's pre-approved temp path does not override it;
  write in-progress receipts straight to their final location.
- `writing-for-agents`: how Claude Code's eval runner selects several cases and
  where its replies land.

## 0.2.4 - 2026-10-03

- New `multi-agent` modifier for work split across delegated workers and
  several agent hosts. A worker report with open items and no named blocker
  goes back as a checkpoint; implementers get only load-bearing constraints
  while style and judgment stay with the reviewer and anything checkable moves
  into tooling; cleanup checks every installed host's sessions, including idle
  and resumable ones, before deleting a branch, directory or worktree.

## 0.2.3 - 2026-10-03

- `squash-landing`: merge only after a review bot's check finishes and each
  finding is fixed or answered, including findings outside the diff that it
  posts in the review body instead of as threads. Landing never switches,
  resets or removes the session's own checkout; after the merge the checkout
  moves onto the fetched base (or detaches there when another worktree holds
  the base), and each landing updates the task list and any handoff before the
  task worktree is retired.

## 0.2.2 - 2026-10-03

- `plain-prose` covers more habits: no em dashes and no stand-in marks for
  them, colons only before a list or example, straight quotes, a list of
  overused words and abstract stand-in nouns with plain replacements,
  figurative prose, unnamed authorities, fake ranges, weak adverbs and
  judgment words without a baseline. It also checks for new uniform habits
  left by heavy editing, recurring replacement phrases and paragraph openers
  that read like a summary, allows an uneven quiet sentence, and leaves
  passages the author marks to keep.

## 0.2.1 - 2026-10-03

- `stock-ui-audit`'s scanner: a `)` inside a comment no longer ends a gradient
  early; an unclosed `gradient(` reads only its own line instead of borrowing
  colors from the rest of the file; a violet color after a gradient on its
  closing line is still reported; large files scan in linear time; and large
  `--json` output is no longer cut off when piped.

## 0.2.0 - 2026-10-03

- Eight new skills: `api-exposure-check`, `change-impact`, `explain-code`,
  `extract-shared-steps`, `lean-plan`, `maintainability-review`,
  `plain-prose` and `stock-ui-audit`. `stock-ui-audit` ships a
  dependency-free scanner (`scripts/scan.mjs`, Node.js 22+ or Bun) with its
  tests.

## 0.1.7 - 2026-10-03

- § Finishing work: the end-of-task checkout check is one command per
  checkout, run once. In a measured run, sessions spent two to six tool calls
  per small task on separate status and log checks.

## 0.1.6 - 2026-10-03

- The composer and eval runner need Node.js 22 or newer, or Bun 1.4 or newer;
  the README, setup skill and eval README now say so. CI also runs the tests
  and the example composition under Bun.

## 0.1.5 - 2026-10-02

- `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1). Reports go through the
  repository's private reporting form, so no address is published.

## 0.1.4 - 2026-10-02

- Issue forms for a rule an agent misread and for a script bug, and a pull
  request checklist.

## 0.1.3 - 2026-10-02

- `CONTRIBUTING.md`, and CI that runs the composer, grader and skill tests,
  oxlint and oxfmt on every push and pull request.
- Every version from 0.1.0 on is tagged `v<version>` with a GitHub release.
- README: the composer test command now lists its files, so it runs on
  Node 22 (`node --test test/` needs a newer Node).

## 0.1.2 - 2026-10-02

- `swarmail` modifier: when you won't act on a request, or can't yet, reply
  to the sender with the reason. Pausing your own work for another session
  is allowed when you can resume it; pause between steps instead of
  suspending a process, and tell the sender and the user.

## 0.1.1 - 2026-10-02

- `test-audit`: authoring-gate question 2 lists more production changes a
  test should catch: a wrong argument, an empty or default return, and a
  missing check for empty, nil, unauthorized or malformed input.

## 0.1.0 - 2026-10-02

First public release.

- Core rules (`rules/core.md`), led by the end-of-reply check that tells an
  agent when to keep working and when to stop and ask.
- Eleven opt-in modifiers: coded-offers, effort-estimates, land-when-done,
  low-quota-handoff, no-attribution, plan-files, scratch-on-disk,
  shared-host-load, solo-operator, squash-landing and swarmail.
- `compose.mjs` (Node 22 or later) builds one rules file and one skills
  directory from core, the enabled modifiers and your own layers.
- Thirteen skills, including `house-rules-setup`, which walks a user through
  choosing modifiers and installing the result for their agent hosts.
- An end-of-reply eval with its scenarios and grader, and example person and
  project layers.
