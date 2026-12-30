## GitHub Actions

Inspect the current workflows, run logs and effective repository policies before
changing CI. Distinguish runner startup or action-policy failures from test
failures, timeouts and missing credentials. Preserve checks and assertions;
qualify timeout changes with the actual failing operation and comparable runs.
Give jobs finite timeouts. Cancel an older pull-request run only when a newer
run for the same pull request covers the same required checks; preserve required
default-branch and release evidence.

### Cancel superseded pull-request runs

Key the `concurrency` group on the workflow and the pull request number, and
cancel only for pull-request events:

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.sha }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

- Concurrency groups are shared by every workflow in the repository, so keep a
  value unique to the workflow in the key. `github.workflow` is the workflow's
  name, so it is unique only while workflow names are; otherwise use a fixed
  prefix. Without a unique value, one workflow's run can cancel another's.
- Keep the pull-request key stable across pushes: never a commit SHA or run ID
  for a pull-request run, which differs on every push, so nothing is cancelled.
  A workflow that runs only on pull requests can use `cancel-in-progress: true`.
  A reusable workflow inherits the caller's `github.workflow`, so give caller and
  callee different keys.
- Cancellation needs a newer run in the same group. When a path filter means a
  push starts no run, the older run finishes. Add a cleanup workflow only when
  run history shows older runs finishing after pushes that started no
  replacement; it must not check out pull-request code.
- To skip checks on draft pull requests, add `github.event.pull_request.draft != true`
  to each check job's `if`, including reusable-workflow callers and aggregate
  jobs. A job guard stops a runner being allocated; a step guard does not. Add
  `ready_for_review` and `converted_to_draft` to the `pull_request` types, so
  checks start when review begins and a replacement run can cancel old work.
  Use this only when the repository's policy says draft pull requests do not
  need these checks.

### Choose the concurrency boundary

Independent jobs can run on separate runners. A job's steps normally run in
sequence, but GitHub also supports native parallel steps. Confirm current
[workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsparallel)
before using it; older model knowledge may omit this capability.

- A `parallel` group starts its steps together and waits for the group.
- `background: true` starts a step without waiting. Use its `id` with `wait` or
  `cancel`, or use `wait-all` to wait for every active background step, as the
  dependency and failure policy requires.
- Parallel steps share a runner, workspace and resource budget. Inspect writes,
  caches, outputs and prerequisites before overlapping commands. Install shared
  dependencies first. Do not infer a speedup without measurements.
- Workflow `concurrency` controls overlapping runs; it does not parallelize steps.

Keep failure propagation and required evidence intact. More parallelism can
increase contention or duplicate work. Prefer the smallest independent group
that addresses a measured or operational need.

### Speed up CI and caching

Where CI runs are slow, structure jobs, workflow environment and caches to
avoid redundant work while keeping release builds clean. For Rust Cargo
profiles, Bun-first prior-art checks, test-binary consolidation and Linux
linkers, see `hr-rust` when installed:

- **Split monolithic serial jobs into parallel jobs.** Separate fast lint and
  typecheck jobs from slow native builds or database suites so failures report
  early. For Linux Rust CI, split lint, Clippy/allocator checks, Rust suites via
  `cargo nextest run` (with `cargo test --doc` for doctests) and
  external-service or database integration jobs so slow suites run concurrently.
  When splitting standard Cargo integration targets (`tests/`) into a separate
  job, pass complementary nextest filtersets (for example, `-E 'not kind(test)'`
  in the unit job and `-E 'kind(test)'` in the integration job) so tests do not
  run twice or fail without services. Pair those parallel jobs with path
  filters, a faster Linux linker such as `mold` (except allocator-test builds
  that need standard `ld`) and moving slow cross-platform matrices off
  `pull_request` below.
- **Path-filter heavy jobs without breaking required checks.** Skip native
  build, browser and cross-platform jobs on docs-only pull requests so routine
  doc edits stay fast. A workflow-level `paths` filter leaves required status
  checks pending, so use a lightweight gate job or step-level path check when a
  check is required.
- **Gate `pull_request` on fast Linux and regression checks; move slow
  cross-platform matrices off `pull_request`.** Run fast parallel Linux checks
  (lint, types, unit, integration and browser tests — typically 3 to 4 minutes)
  and fast performance or regression gates on every `pull_request` push so PR
  feedback and linear rebases stay quick. Move slow multi-OS or secondary-arch
  matrices (`macos-*`, `windows-*`, and redundant ARM64 full-suite runs that
  take 10 to 20 minutes per push and multiply wait times across stacked or
  linearly rebased PRs) to default-branch `push`, manual `workflow_dispatch` and
  release tags (`v*`). Keep a Windows or macOS job on `pull_request` only when
  it is fast (under 2 to 3 minutes, such as gating cross-platform scripts) or
  when the repository intentionally requires OS-specific PR gating for
  platform-specific paths; even then, run only targeted build, FFI and
  OS-sensitive tests (`mmap`, file locks, paths, daemon lifecycle) rather than
  repeating platform-independent fuzz, property and memory suites. Align
  required branch-protection and ruleset checks with the jobs that run on
  `pull_request` so moving a job off `pull_request` does not leave pull requests
  permanently waiting on a skipped check.
- **Separate PR check profiles from release profiles.** Use a fast profile
  without cross-crate LTO (such as a Cargo `quick` profile) for native PR
  functional and FFI checks. Reserve fat-LTO `--release` builds for publish,
  release and benchmark workflows.
- **Cache dependencies with SHA-pinned actions, never in publish or release
  workflows.** Keep publish and release workflows strictly uncached so shipped
  artifacts build cleanly from source. Cache only dependencies every
  pull-request author may read, and disable dependency caching when a build
  fetches private sources on a repository that accepts fork pull requests. For
  non-release Rust workflows, use SHA-pinned `Swatinem/rust-cache` (`shared-key`,
  `cache-on-failure: true`, and explicit `workspaces` if excluded sub-workspaces
  exist). Set `CARGO_INCREMENTAL: "0"` in workflow `env` to shrink caches and
  override any profile `incremental = true` without slowing local builds.
- **Avoid wasted toolchain downloads and lost tool-binary caches.** When
  `rust-toolchain.toml` lists cross-compilation targets, pin `RUSTUP_TOOLCHAIN`
  to the same channel in host-only Rust lint or format jobs and install only the
  needed host components so `rustup` skips unused target stdlibs. In non-release
  workflows, for custom lint or check binaries every pull-request author may
  read, restore with SHA-pinned `actions/cache/restore` (keyed on tool source,
  dependencies, toolchain and runner platform), guard both the build step and
  SHA-pinned `actions/cache/save` (using `steps.<id>.outputs.cache-primary-key`)
  with `if: steps.<id>.outputs.cache-hit != 'true'`, so a later lint failure
  does not skip saving the built binary.
- **Prefer native CI annotations and zero-install source lints.** Commit a small
  GitHub problem-matcher JSON (such as for `rustc` and `clippy`) and register it
  after checkout before running the lint
  (`echo '::add-matcher::.github/rust-matcher.json'`), or pass native annotation
  flags (such as `oxlint --format=github`) instead of adding third-party
  annotation actions. Run fast source-tree lints that need no full build or
  package install in their own path-filtered job so violations report in
  seconds.
- **Run Linux Playwright suites in a digest-pinned container instead of
  `playwright install --with-deps`.** Avoid downloading dozens to hundreds of
  Ubuntu `.deb` packages on every CI run, where `azure.archive.ubuntu.com` can
  stall. Run browser tests in a digest-pinned
  `mcr.microsoft.com/playwright:v<ver>-noble@sha256:<digest>` image via
  `docker run --rm --init --ipc=host --user "$(id -u):$(id -g)"`. Overlap the
  immutable digest-pinned `docker pull` with independent parallel build steps,
  joining the pull and propagating any failure before `docker run`. Limit
  `--ipc=host` (for Chromium shared memory) to ephemeral single-job runners.
  Keep Docker's default or Playwright's restricted seccomp profile rather than
  `--security-opt seccomp=unconfined`, unless browser sandboxing fails in an
  isolated job.

  Add a lint step checking the image tag against the resolved `playwright`,
  `playwright-core` or `@playwright/test` version (from the lockfile or exact
  manifest pin), and update tag and digest together. The container supplies
  browsers and OS libraries, while the project still installs its Playwright
  package. On macOS, Windows or host-only Linux jobs, cache browsers at the
  platform default (`~/.cache/ms-playwright` on Linux) with SHA-pinned
  `actions/cache`, keyed on OS, architecture and lockfile hash. After restoring
  the cache, run the project-pinned `playwright install` for the required
  browsers, adding `--with-deps` on host-only Linux.

  Watch the runner ABI when pairing `-noble` (Ubuntu 24.04, glibc 2.39) with
  `ubuntu-latest` (Ubuntu 26.04, newer glibc and newer database packages such as
  PostgreSQL 18). Native binaries built on `ubuntu-latest` can fail to load
  inside `-noble`, while `ubuntu-24.04` runners ship older database packages
  (such as PostgreSQL 16 and SQLite 3.45). Keep database and service jobs on
  `ubuntu-latest`. Build native FFI binaries consumed inside `-noble` on
  `ubuntu-24.04` (or against a glibc 2.39 sysroot), and put the browser job on
  `ubuntu-24.04` when it compiles them itself.

- **Cache and time-box `apt-get` when a CI job genuinely needs apt packages.**
  Stage completed `.deb` files from `/var/cache/apt/archives` in a
  runner-writable directory, excluding root-owned `partial/` and `lock`. Cache
  that directory with SHA-pinned `actions/cache`, keyed on runner OS, Ubuntu
  release, architecture and resolved package versions (dependencies included).
  Use OS, release, architecture and package names as a restore prefix so updates
  save a fresh cache while reusing unchanged archives, and restore `.deb` files
  before installing. Wrap `apt-get --error-on=any update` and
  `apt-get install --download-only` in a bounded timeout (such as `timeout 90`)
  before installing locally, so a timeout cannot interrupt `dpkg` configuration.
  When `azure.archive.ubuntu.com` stalls, fall back to a secondary mirror such
  as `https://mirrors.edge.kernel.org/ubuntu`.
- **Cache verified benchmark baselines with SHA-pinned `actions/cache`.** Key
  prebuilt benchmark base libraries on OS, architecture, base commit SHA,
  toolchain version hash (such as `rustc --version`) and build configuration
  (target, profile, features and compiler flags). Seed immutable release and
  benchmark baseline caches from trusted default-branch pushes or manual
  dispatch run on the default-branch ref rather than only pull-request merge
  refs, because PR-scoped and feature-branch caches miss on sibling pull
  requests and repeatedly rebuild the same baseline. Verify the restored file's
  exact key, metadata and SHA-256 before use, and never consume an untrusted
  PR-built cache artifact.
- **Eliminate single-file bottlenecks in parallel test runners.** Focus CI
  optimization on jobs that sit on or tie the critical path rather than
  already-faster sibling jobs. When one large test file runs serially on one of
  N workers while sibling workers sit idle, split independent fixture groups
  into separate test files so existing workers stay saturated while preserving
  identical test discovery across runtimes and OSes and full coverage.
- **Use prebuilt test runners and configurable test timers.** Install prebuilt
  `cargo-nextest` via SHA-pinned `taiki-e/install-action` where test dispatch
  dominates wall time. Because `cargo nextest run` skips doctests, keep a
  companion `cargo test --doc` step with the same package and feature flags when
  the suite has doctests. Prioritize known slowest integration tests in
  `.config/nextest.toml` (`[[profile.<name>.overrides]]` with `priority`) so
  long-running tests start first instead of extending the critical-path tail.
  Because nextest runs each test in its own OS process
  concurrently, an in-process `static Mutex` no longer serializes
  timing-sensitive or shared-resource tests. Serialize them under nextest via
  `.config/nextest.toml` with `[test-groups.<name>]` (`max-threads = 1`) and
  `[[profile.default.overrides]]` (`filter` and `test-group`), keeping the
  in-process mutex when the suite also runs under `cargo test`. Make poll
  and retry timers configurable in tests (for example, 1 to 2 seconds instead of
  literal 60-second wall-clock sleeps).

  Never pass suite-wide `--retries` to `cargo nextest` in CI, because blanket
  retries mask real concurrency and correctness failures. Scope retries in
  `.config/nextest.toml` under `[[profile.ci.overrides]]` exclusively to named
  timing- or residency-sensitive tests, and invoke `cargo nextest run --profile ci`
  in CI so those overrides apply. Keep timing-sensitive daemon and slow-query
  tests serialized in `max-threads = 1` test groups instead of relying on
  retries.

### Publishing to a package registry

A package registry can show a version late after a publish that succeeded. A
workflow that publishes to one skips a version the registry already has (once
its bytes match the artifact), waits after publishing until the version is
visible, and runs every later step that reads the registry after that wait.
Release batching, where it is installed, states the same rule for any publish
method. For npm, end the publish job with:

```yaml
- name: Verify the version is on the registry
  run: |
    name=$(jq -r .name package.json)
    version=$(jq -r .version package.json)
    deadline=$(( $(date +%s) + 1800 ))
    while [ "$(date +%s)" -lt "$deadline" ]; do
      if npm view "$name@$version" version --fetch-retries=0 --fetch-timeout=5000 >/dev/null 2>&1; then
        echo "verified $name@$version"
        exit 0
      fi
      echo "waiting for $name@$version to appear ($(( deadline - $(date +%s) ))s left)"
      sleep 15
    done
    echo "::error::$name@$version never appeared on the registry"
    exit 1
```

The loop gives up 30 minutes after the step starts (a deadline computed with
`date +%s`, which GNU, BSD and busybox `date` accept, so it also runs under `sh` and `dash`, where `$SECONDS` is unset), ending within one 20-second attempt of that even when the registry keeps
failing, because each call has no retries and a 5-second timeout (npm's default
retries can take over a minute per call). A registry can take 15 minutes or more
to show a version it accepted. Raise the job's timeout when the steps before it
leave less than about 31 minutes. Query the registry the publish used: a
`publishConfig.registry` or a `--registry` given to `npm publish` does not apply
to `npm view`, so pass it there too.

If a tag-triggered release workflow fails partway, do not click "Re-run failed
jobs" after fixing the workflow on the default branch: a failed-job rerun
replays the workflow file from the tag's original commit without the fix. For
workflows whose artifacts are not attested against the workflow event commit,
use a `workflow_dispatch` workflow on the default branch that accepts the tag as
an input and checks out that tag explicitly (separately from the workflow ref so
it does not publish the branch tip). Where npm automatic provenance is enabled
(which attests the workflow event's `GITHUB_SHA` and `GITHUB_REF`), cut a new
release commit and tag from the corrected default branch instead of publishing
an older tag under a newer dispatch SHA.

When configuring an npm Trusted Publisher (OpenID Connect) for GitHub Actions
on a workflow intended to publish directly (rather than using staged-publish
approval), enable direct `npm publish` under allowed actions—a new
configuration permits only staged publishes until enabled—and complete the
first publish within two days before a newly created configuration expires
(otherwise delete and recreate it).

### Keep dependencies away from the publish permission

Every step of a job can use that job's `id-token: write` permission, so one
compromised development dependency installed there can publish the package.
A registry token stored for the job is exposed the same way. Split the workflow:

- **Build job, without the permission.** Install dependencies, test and build
  here. Upload only the generated files the package needs.
- **Publish job, with the permission.** Install and run no project dependencies,
  and pass `--ignore-scripts` to `npm publish`. Check out the tagged commit,
  read the name and version from it, and publish from it, never a folder or
  archive another job made. Checking such a folder first is not enough: a link,
  an `.npmrc` or a plain `.git/HEAD` file in it can make npm publish the
  job's credentials in the package or send them to another server.
- **Files passed between them.** Download them outside the checkout, for
  example under `${{ runner.temp }}`, so they cannot replace a file of the
  checkout and `npm publish` cannot pack an extra one. Copy each one in by name,
  and stop if it, or a folder above it in the download, is a link. Where the repository
  records hashes for them, stop on a mismatch; where it does not, say in the
  pull request what a compromised build could still change.

One job is enough when it installs no project dependencies.

### Outsiders' code and text

Before adding or changing a workflow that an outsider's pull request, issue or
comment can start, check four paths:

- **Code run with privileges.** `pull_request_target`, `workflow_run` and
  `issue_comment` run with the base repository's token and secrets. A job on one of
  them does not run anything from the pull request's checkout (build, test, lint,
  install or local action), nor an artifact the triggering run uploaded.
- **Text run as code.** A title, body, branch name or comment in `${{ }}` inside
  `run:`, or inside `script:` of `actions/github-script`, becomes code. Pass it
  through `env:` and quote the variable, or read `process.env` in the script.
- **Agent instructions.** An agent in a privileged job does not load `AGENTS.md`,
  `CLAUDE.md`, skills or hooks from the pull request's checkout.
- **Third-party actions.** In a job with secrets or a write token, pin each one to a
  full commit SHA.

Report a problem only with the whole path from outsider to effect. A plain
`pull_request` run from a fork has a read-only token and no secrets, unless a
private repository's Actions settings send them, and numbers, SHAs and repository
names in `${{ }}` are not free text. Never attach self-hosted runners to public repositories because fork pull
requests can run untrusted code on them. Any untrusted or outsider code running
on a self-hosted runner is also a risk in private repositories, whatever the
token or secrets setting.

### Forks and notifications

Establish whether a fork is maintained independently or only hosts contributions
upstream. Honor that purpose before enabling workflows, publishing or changing
automation settings. Inspect repository Actions permissions separately from
workflow triggers and notification subscriptions.

Disabling repository Actions stops ordinary workflows, but enabled Dependabot
can still run on Actions. Check dependency-update automation separately when
investigating continuing runs. Keep security alerts and notification preferences
distinct from update automation; do not silence unrelated failures.

Sources: [parallel-step announcement](https://github.blog/changelog/2026-06-25-actions-steps-can-now-be-run-in-parallel/),
[Actions settings](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository),
[Dependabot on Actions](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-on-actions).
