## Release batching

Before the release commit, finish each item for the version being released. Only the user
puts an item off, with the reason in the task plan, and never one that would publish a
wrong or stale claim. Record there too what was checked and what changed.

- **README:** the root README and package READMEs match the code that ships.
- **Supporting docs:** every page the release affects is right, and new behavior has a page or section.
- **Benchmarks:** published figures, charts and compared versions come from a run that still holds.
- **Metrics against the last release**, patch releases too, in a project with a benchmark or tracked metrics: both versions were measured, the user saw the table, and nothing ships worse without the user's approval ([how](#metrics-against-the-last-release)).
- **Dependencies and tooling:** each dependency, pinned runtime, CI workflow, container and build-tool update, open update pull request and audit finding is landed, or kept back with an explicit recorded reason.
- **Documentation site:** its own text, examples and demos match, not only the pages it copies from the repository.
- **Performance and simplification audit:** before every initial, minor or major release (skipping routine patch bug-fix releases unless performance, resource use or bundle or binary size regressed), a read-only `hr-perf-simplify` audit has run on the changes and codebase, with verified zero-tradeoff fixes landed before the release commit or an explicit user-approved deferral recorded in the task plan (and release notes where appropriate).

After the release commit lands and before the tag, confirm that the live documentation
site shows that commit's pages. When the site publishes only tagged versions, confirm it
right after the tag instead. Skip an item the project does not have. The sections below
say how to do each one.

### Metrics against the last release

Do this unasked and before the version-bump commit, so that a loss is found while it is still easy to fix. A check at the
tag only confirms it.

1. **Measure** the last release and the new version on one machine, taking turns, each built with its own locked
   dependencies and tools:
   - time of each operation that users run, not only the headline one: writes, deletes, opening, sorted and filtered reads;
   - memory;
   - size of each package, bundle, program and stored file;
   - build time, clean and after a change to one file;
   - every other metric the project tracks, such as instructions or requests.

   One kind never stands in for another: a change can take fewer instructions and more time. Run time and memory at
   least 5 times for each version, and a build once. For a minor or major release, measure the version that began the
   last minor line too (1.4.0 when the last release is 1.4.3), because small losses add up.

2. **Judge** each metric by pairs of runs. The versions take turns, so run 1 of both belongs together, then run 2, and so
   on. The change is the median of the changes within the pairs. The limits are 3% for time and memory, 10% for builds
   and 0.5% for sizes and counts, unless the project sets its own. Any loss from a value of zero is over the limit.
   - **Worse:** the loss is over the limit, and the new version is worse in at least two thirds of the pairs. Sizes
     and counts do not vary, so the limit alone decides.
   - **Over the limit, but worse in fewer pairs than that:** measure again with at least 10 runs of each version.
   - **A build over the limit:** build each version twice more.
   - **After measuring again,** judge all the runs of each version afresh. Within the limit, the metric passes. Over it,
     it is worse, or unclear when fewer than two thirds of the pairs are worse. Never report an unclear metric as
     passed: name it to the user, who decides about it with the offer to publish.
3. **Fix** what got worse: find the change that caused it by measuring builds in between. Only the user approves shipping
   a loss, also one that a security or correctness fix costs; give the reason with the question. A reason you write
   yourself is not an approval. An approval covers only the version it names, the comparison it was given for, and a
   loss no larger than the one approved.
4. **Save** the runs in a file, with the release tag and the full commit they were measured with, and for each metric its
   name, kind, unit and whether lower or higher is better. Where a check guards the version tag, it reads this file and
   refuses a missing one, one from before the last change to what ships (the version number aside), a worse metric
   without an approval, and a metric over its limit that still needs measuring again. It prints each unclear metric by
   name.
5. **Show** the user a table and a chart with the offer to publish: time first, both values with units, the change, and
   each worse or unclear metric by name. Propose metrics for new features and for operations that nothing measures yet.

Cases that differ:

- **The shipped build did not change** (only docs, tests or tooling did): prove it, for example by comparing the built
  files, say so and reuse the saved values. In every other case, measure.
- **Another machine, measuring tool or test data than last time:** measure both versions again. Never compare with the old
  numbers.
- **First release:** there is nothing to compare. Save the values for the next one.
- **New or removed metric:** list it as new or removed, with no verdict. Measure a new one on the last release too where
  that version can run it. Removing a metric needs a reason.
- **A kind the project cannot measure:** record the reason in the file.

When preparing or publishing a release, follow the repository's versioning,
changelog, release-channel, authorization and verification requirements.
Where those requirements allow it, batch compatible changes instead of
publishing a release for every landed change. Landing and publishing are
separate actions; authorization for one does not authorize the other.

Record completed changes in the repository's pending-release record using its
existing convention or automation. Keep unfinished work in the task plan.
Before publishing, review approved backlog work and open pull requests with
their owners. Include compatible changes that are ready or intended for the
next release. Record the included changes, unfinished items and release cutoff
or readiness condition in the task plan. Backlog items do not authorize
implementation or landing. Do not hold a ready batch for unrelated, unapproved
or indefinite work.

Before any decision to publish, check every package for commits past its latest
release tag, and recommend a new release first when there are any. This covers
public and private packages alike, and a republish of an existing tag, which
ships the tagged content without the later commits. State how many commits are
unreleased and what they change, and name the version the repository's scheme
gives the combined changes. A package that has never been tagged has no
baseline, so say that and treat the publish as its first release. The
recommendation is not permission to tag, publish or announce, and it does not
hold a ready batch for unrelated work.

Before every release or version bump (public or private, across every ecosystem),
check and update package dependencies (`package.json` and lockfiles, `Cargo.toml`
and `Cargo.lock`, `go.mod`, `composer.json` and `composer.lock`, `pyproject.toml`
and `uv.lock`, `.csproj` or the ecosystem equivalent), review open Dependabot or
Renovate alerts and pull requests, and run each package manager's own vulnerability
audit (`bun audit`, `npm audit`, `cargo audit` or the ecosystem equivalent) across
shipped, development and benchmark or comparison manifests. Do not rely on forge
security alerts alone: they can miss lockfiles or ecosystems that the package
manager's audit catches.

At the same point, check and update pinned build, CI, runtime and host tooling used
to build or verify the release:

- Pinned GitHub Actions, CI workflows and workflow tool pins (such as installer-action
  tool versions and build or publish runtimes, while preserving CI jobs that test a
  declared minimum supported runtime).
- Pinned container images in workflows and `Dockerfile*` (such as Playwright or runtime
  test containers).
- Toolchain and runtime currency pins (`rust-toolchain.toml`, `packageManager`,
  `.tool-versions`, `.nvmrc` or equivalent); treat compatibility lower bounds (such as
  `engines` or MSRV) and minimum-version test jobs as support contracts, keeping them
  aligned with declared support rather than bumping them for currency.
- Pinned linters, formatters, compilers, linkers and host build tools used to build or
  verify the release.

Record what was checked and land each dependency or tooling update before cutting the
release commit, or defer an item only with an explicit recorded reason approved by the
user in the task plan. Never leave a known high or critical vulnerability or a stale
benchmark or claim unaddressed.

Before cutting the release commit, re-run existing benchmarks (and any
comparison or correctness screens) whenever an updated dependency, compiler,
runtime, linker, benchmark-affecting tool, benchmark harness or compared
competitor dependency could affect published metrics, and land the refreshed
evidence first. An update that leaves the shipped build, the benchmark and the compared
products unchanged needs no rerun, with the proof that
[Metrics against the last release](#metrics-against-the-last-release) asks for. Where a rerun
needs separate authorization, record the stale metrics as an unresolved accuracy
blocker rather than publishing them unchecked.

Before every initial, minor or major release, run a read-only `hr-perf-simplify`
audit covering the release changes and affected codebase paths. Land verified
zero-tradeoff fixes through the repository's normal authorization, review and
landing path before cutting the release commit (re-running affected benchmarks
if a fix changes runtime, build or measured behavior), and leave
tradeoff-bearing options for explicit user selection. Routine patch bug-fix
releases may skip this audit unless performance, resource use, or bundle or
binary size regressed; otherwise defer it only with an explicit user-approved
reason recorded in the task plan (and release notes where appropriate).

On continuously deployed or untagged repositories that ship pull-request bursts
directly to the default branch or production without version tags, run the same
read-only `hr-perf-simplify` audit after a multi-PR feature wave or build,
publish or runtime pipeline burst before calling the wave done. Land verified
zero-tradeoff fixes through normal authorization and review (or record an
explicit user-approved deferral in the task plan), and leave tradeoff-bearing
options for explicit user selection.

Before any release or public announcement, audit every public-facing
material against the intended revision or artifact and current verified state:
the README and package READMEs, comparisons, performance metrics, graphics and
visuals (banners, charts, diagrams, screenshots and demo recordings, with their
alt text), relevant documentation, the documentation site, registry and marketplace listing text,
the hosted repository's settings, announcement plans and drafts, release notes
and the release announcement.

The repository settings are the description, the homepage link, the topics and
the social preview image that link previews show. Check that the homepage link
opens this project, not a similarly named one. Remake the social preview when
the banner, or any wording or figure the preview shows, changes, and keep its
source beside the banner so it can be remade. On GitHub, a script can read
`description`, `homepageUrl`, the topics and `usesCustomOpenGraphImage` through
the API, but the image itself needs a look. A repository that is never promoted
needs no custom preview.

Check each for old version numbers, figures and behavior. Regenerate or replace
a visual that shows them; where that is not possible, remove it or label the
version it shows. Record which materials were checked and the evidence for
claims in the task plan. Correct, add, remove or update content to resolve
outdated instructions, omissions, contradictions and unsupported claims.

Distinguish released, deployed and planned behavior; give performance claims
measurement conditions and evidence, and label unverified results. Preserve
historical results with their tested versions instead of presenting them as
current measurements.

Run the audit on every version bump, before the first publish step: the tag,
the registry or package publish, the GitHub release or any announcement. Land
each correction first. Landing the corrections is part of the audit; one made
after publishing means the audit did not finish. This applies to every public
repository, including ones created later.

Run the audit before creating the version-bump or release commit, not only
before the tag that follows it. A benchmark report is final only when its raw
results, summaries, tables, charts and prose agree and the declared verdict rule
is exercised by a check. A correction after the release commit means the release
commit was cut too early.

Audit the pending changelog entries at the same point on every version bump,
public or private, and land the corrected changelog first. Check each entry
against the code that will ship: names, commands, counts and figures are
verified, not copied, and no transient number stays.

Format entries as short,
plain-language, user-facing one-line bullets grouped under standard Keep a
Changelog headings (`### Added`, `### Changed`, `### Fixed`, `### Removed`),
omitting internal implementation dumps, file or function inventories, transient
benchmark prose and multi-sentence paragraphs. Merge entries that describe
iterations of one concern into one entry that states the final behavior; how a
change evolved stays in git.

Compare each package with its last
stable release on every channel that users get it from, found from tags, releases
and the package registry and not from the changelog's own headings. Remove entries
for faults that were introduced and fixed since then, and fold later work on a new
feature into its `### Added` entry, or remove that entry when the feature is gone. A fork without releases of its own compares
with the newest upstream release it contains. Before the first release list what the
project does. Keep breaking changes, upgrade steps and required actions for people
outside the project who already use a prerelease or an unreleased build.

Keep actionable breaking changes, upgrade steps
and required user actions clear and intact without burying them in
implementation detail. An urgent release does not narrow this audit.

Recheck affected claims when the candidate or supporting evidence changes.
Before publishing, resolve unsupported or contradictory claims by correcting,
qualifying or removing them; record any remaining accuracy blocker. Do not
publish material with an unresolved accuracy blocker. Use existing evidence;
this audit does not authorize new benchmarks, probes, source changes outside
the task, or publication. Follow the owning repository's requirements for any
needed correction or measurement. An urgent release may narrow the audit to
its published materials and affected claims, but must still verify them.

An urgent security, regression or compatibility fix can ship without waiting
for unfinished backlog work. Every release's notes must cover all unreleased
changes included in its artifact, including an urgent release. Choose the
version for the combined changes according to the repository's scheme.
Publishing still requires its normal authorization and checks; this modifier
adds no permission to tag, publish or change release automation.

A package registry can show a version late: `npm publish` may succeed while `npm
view` still returns not found for 15 minutes or more, so a step that reads the
registry right away fails on a release that shipped or hides one that did not
persist. This holds for any publish, whether by hand, from a script or in CI.
Skip a version the registry already has, after checking that its bytes match the
artifact. After publishing, confirm the version is visible (for npm, `npm view
<name>@<version> version`, tried every 15 seconds for 30 minutes, each call without
npm's own retries) and fail loudly naming the package and version if it never appears.
Run every step that depends on the registry (registry entries, install checks,
release notes that point at the package) only after that confirmation.
