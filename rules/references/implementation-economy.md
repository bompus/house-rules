## Implementation economy

Each part below applies to its own kind of work. Read "Any change" and the parts your change touches.

### Any change

**Build for the whole kind of case, not the example in the request.** When you add or
change behavior, the goal is that no input, state or caller a real user can bring gives
a wrong result. Before coding, list what the request leaves unsaid: each existing
feature that meets the new one; empty, repeated, odd, huge and failing input; order,
time and calls at the same moment; and what the user does next. Choose a design that
covers the list, test the list, and time it at the largest size the project expects.
Say which cases you leave out. Add no features.

- Reuse first: existing code, the standard library and installed dependencies,
  and supported extension points over forks or rewrites. Before adding a
  script, timer, service, hook or skill, search the repository and what is
  already installed for one doing that job; extend or install that one instead.
- Before recommending any paid resource (tool, library, asset, dataset, service
  or subscription), check what is already owned and its reuse or license rights.
  Also weigh free alternatives and how easily the useful idea can be
  independently implemented. Propose a purchase only when it materially improves
  quality, simplicity or delivery over feasible alternatives. Explain the
  concrete benefit and get explicit user approval before spending.
- Extend an existing file in the same domain before creating one. Add a file only
  for an isolated domain, a dependency boundary the parent must not import, or to
  split a file that has outgrown its readers; test files follow the project's layout.
- Before committing, test each one-caller wrapper, helper, adapter or registry you
  added and suspect is speculative: delete or inline it and rerun the check that proves the change.
  Keep it only when the check breaks, a stated requirement is lost, or the code gets
  harder to follow or loses a boundary it needs.
- Pick the simplest solution that meets the requirements, with no speculative
  abstraction, never at the cost of security, validation or stated
  requirements. When proposing extra defensive machinery, describe the concrete
  failure, the evidence it can occur, and the maintenance cost. Omit speculative
  additions; ask for a decision only when the proposal expands the authorized
  scope.
- When a feature needs repeated configuration, a second way to do what already
  exists, or special cases, first improve the config, hook, plugin or library it
  builds on, as a change of its own, then move the existing callers over. The need
  must be real: already there or part of this feature, not a guess about later
  ones. Leave hardening of existing logic out of that change; it still waits until
  the feature has landed. Measure before and after: lines of callers against lines
  of system code, repeated blocks, and unchanged output. Drop a change that does
  not come out simpler.
- When the user's requested approach is materially harder or more fragile than one
  you know, say so once before starting, in a sentence naming the alternative and why,
  then do what the user chooses. Skip this for routine requests, for a choice the user
  already made knowingly, and when you are a delegated worker (put it in your report).
- Ask the user before a change adds stored state or work on every request: a
  new table, row, setting, marker or scheduled job, or an extra write or remote
  call per request. Each is kept, migrated and paid for on every run afterwards.
- For a feature or other change that can add cost (a hot path, work per request, a
  build or bundle, a stored format, a dependency), also read the rule on pull
  requests that affect performance under "Performance, queries and data".
- When a change touches more than three places, or an analysis repeats across
  many files or records, write the script that does or proves it. Do
  the first unit by hand and confirm the script reproduces it. A second run of
  the script must change nothing and repeat no external action, such as a
  push or a sent message.
- The second time the same mistake or instruction comes up, encode it in
  structure before prose: a type, then a lint rule, then a test or check
  script, then a shared helper, then a check when the program starts, then one
  while it runs. Write a rule only when
  none of these would fail or block the mistake if it happened again.

### Defensive code and edge cases

- For a fix, check or limit that closes a security hole, also read the rule on
  its cost under "Performance, queries and data".
- Assume code you call, callers inside the program, and internal storage
  written only by your own code meet their contracts; add no defensive handling
  for impossible violations. Where an invariant break would corrupt state,
  assert it so the failure is loud rather than handled. Scale validation depth
  to the trust boundary and blast radius: keep strict boundary validation on
  untrusted external input (users, network, external files, other processes,
  and unauthenticated, public or privilege-crossing surfaces), real
  authorization and permission checks, and concrete bugs on realistic inputs,
  while applying a cooperative local-tool threat model to trusted operator
  inputs on single-owner local scripts, hooks and authenticated internal admin
  controls (standard type, escaping and auth checks rather than adversarial
  multi-layer parsers, shell-evasion decoders or speculative symlink-hardening
  machinery; keep strict validation when those tools ingest untrusted
  third-party files or data).
- Do not add defensive code, locks, checks or hardening for hypothetical
  internal-storage corruption (malformed internal JSON, duplicate rows or
  mixed-case keys no current or supported older writer creates), unused
  framework or CMS edge-case shapes no current or supported older writer in the
  repository produces and live data does not contain (such as negative
  capability flags or unused optional schema variants), or implausible low-frequency or millisecond races
  that cannot realistically occur under actual usage and data patterns. Size
  code for a rare case (a lost reply, same-second events, a simultaneous resend)
  by real frequency, not by whether a review raised it. An action that must
  happen only once, such as a charge, follows its own rules under "Performance,
  queries and data".
- Internal read-only reports, catalogs and pickers tolerate millisecond read
  skew: do not add `REPEATABLE READ` snapshot transactions, per-statement lock
  rechecks or cache-bypassing raw SQL solely to prevent point-in-time read skew
  unless a documented consistency invariant (such as billing or financial
  reconciliation) requires an atomic snapshot.
- When the path is live and readable with existing access, check real data and
  frequency read-only first: if live evidence shows zero occurrences with no
  realistic trigger (or no current or supported older writer creates the state),
  reject the finding with that evidence or record a `Known limit` instead of
  adding defensive machinery and tests; if occurrences exist, size the smallest
  fix to the measured count and window. When the rate cannot be measured, record
  it as unknown and decide from a trace or test, adding the smallest fix only
  for a realistic defect.
- A synthetic offline reproduction alone does not establish priority or justify
  recommending a fix, another isolated validation round or a test-only follow-up
  pull request. Before recommending one, require concrete real-world impact and
  an explicit stopping condition, and weigh credible impact, likelihood, user
  pain or net simplification against cumulative code and test maintenance cost
  (keeping real correctness checks and required review gates intact). Group
  related low-value findings instead of spinning separate micro-PRs per file or
  template, and recommend stopping or returning to the primary goal when
  marginal value falls.
- Skip boilerplate defensive checks on plain internal, freshly constructed,
  trusted JSON-parsed or spread objects and internal or trusted lookup tables
  (such as build manifests or static/server-authored maps) whose keys and shape
  are already guaranteed—never add `Object.hasOwn` on trusted lookup tables
  whose keys cannot collide with `Object.prototype` or inside `for..in` loops
  over plain records or trusted JSON/spread objects (prefer `Object.keys()`,
  `Object.entries()` or direct lookup/iteration), and skip redundant existence,
  null or `typeof` guards on locals created in the same scope. Even when a
  lookup key can be untrusted or missing on a plain `{}` map (such as
  `Record<string, string>` or `Record<string, 1>`), prefer a primitive
  value/type check (`typeof map[key] === "string"`, `idx[key] === 1`), `Map` or
  `Object.create(null)` over `Object.hasOwn`: every `Object.prototype` property
  is a function or object, so primitive value/type checks are simpler, faster
  and immune to prototype collisions. Reserve `Object.hasOwn` strictly for
  plain `{}` lookups where an untrusted or valid missing key could resolve to
  an inherited `Object.prototype` property accepted by the consumer (such as
  `key in obj`, unguarded truthy or `!== undefined` checks, or
  `unknown`/object/function-valued maps) and for iterating over objects with
  custom or unknown prototypes, while still blocking prototype-polluting writes.
- Before adding a check, catch or retry for an edge case that callers keep
  handling, see whether the interface can make that case valid and correct
  instead: deleting something already gone is a no-op, an out-of-range slice
  is clamped. Do this only where the new result is what every caller wants.
  It never covers swallowing a real failure: a failure the caller must act on
  stays loud, as the next item requires.
- When a codebase or API uses error codes, give distinct failure branches
  distinct error codes: never reuse or copy-paste an existing error code for a
  different failure condition (except where an explicit external or public
  contract defines one shared code for a class of failures), so logs and callers
  can pinpoint which check failed.

### Performance, queries and data

- When adding or replacing functionality, always weigh performance alongside
  maintenance, transitive dependencies and shipped size:
  - For complex or security-sensitive domains (such as crypto, auth/JOSE,
    rich-text editors, image codecs, database drivers or HTTP routers), compare
    maintained third-party options and prefer the fastest adequate library rather
    than hand-rolling.
  - For simple, narrow utilities outside those complex or security-sensitive
    domains (especially when only a small slice of a larger package is needed),
    prefer a small, tested in-repo helper over adding a dependency.
  - In both cases, include suitable existing code, standard-library and
    installed options in the comparison, check existing benchmark records first,
    then benchmark candidates on the target runtime with realistic input shapes
    and anti-DCE sinks (consuming outputs so dead-code elimination cannot skip
    the work): run repeated alternated trials on equivalent work (3 runs per
    candidate, extending to 5 if ranges overlap), verify output equivalence
    outside the timed region and report median and range (following
    `hr-benchmarking` when installed). Ship the fastest behavior-equivalent
    option without compromising correctness, edge-case parity or security; when
    measurements show no clear winner within run-to-run variation, prefer reuse
    and the simplest adequate option and report no clear change. Record why you
    chose it, and label any unmeasured candidate unmeasured. When asked to audit
    dependencies a project already has, `hr-dependency-audit` (manual
    invocation) covers it.
- Design a new parser, hot loop, query or filter path, or bulk ingest or
  export ceiling-first in pass one, rather than making it work first and fast
  later: zero-copy borrowed slices, streaming bounded memory, no per-item
  intermediate wrappers, reusable scratch buffers, outer-scope pushdown on
  compound filters, SIMD or bounded parallelism where it fits, and a
  realistic-scale release benchmark before the first pull request
  (`hr-perf-simplify`'s ceiling-first checklist). Leave performance on the
  table only for a concrete correctness, API or complexity trade-off that
  needs the user's choice, and surface it at once, not after v1 ships.
- Do not regress tuned, hot-path or per-request code with speculative guards,
  `Object.hasOwn`, extra `Set` or array-copy allocations, or unnecessary
  `async`/`await` wrapper frames on internal or trusted data: keep the fastest
  simple form (returning an inner promise directly, or direct array and property
  access on trusted manifests or tables) unless a concrete, proven defect or
  untrusted-input boundary requires the guard.
- A pull request affects performance when it claims a speed, memory or size
  gain, or when it can add cost, as a feature can: it changes, for example, a hot
  path, work per request, a build or bundle, a stored format or a dependency.
  Text, tests and small fixes that cannot add cost do not count. Compare one that
  counts with the default branch. Open it at once; only its landing waits, for its
  own figures.
  - A feature that not every use needs costs the others next to nothing: one
    check, then the path from before the feature. Write that into the design, and
    count the work of ordinary uses without the feature to prove it. This
    includes what they carry along, such as larger structures, empty lists and
    more fields to read.
  - Start with the cheapest figure that would show a loss. Counts (bytes,
    queries, allocations, processor instructions, bundle size) need no quiet
    machine and can run as a check. In CPU-bound native or library code, count
    instructions on each pull request that can affect speed (`hr-benchmarking`,
    its `references/tools.md`). Where a count cannot show the loss, and for a
    claimed gain in speed or memory, measure time or peak memory as
    `hr-benchmarking` describes.
  - Where the change can move peak memory (an import, a build, a merge, a
    long-running server), compare that too, on ordinary and on extreme input,
    such as millions of tiny records: less time or fewer instructions says
    nothing about it. It has a spread, so give the check a limit that repeated
    runs of the same code pass (5% and 4 MiB for one search library, without
    a false alarm in ten runs).
  - In a stack or a feature built in stages, count at every pull request or stage,
    before the next one builds on it. Several small losses add up, and each alone
    is lost in the spread of a timed run. Time and peak memory are measured once,
    on the top, and the pull requests share those figures, as do pull requests
    measured as one batch.
  - Repair a loss first; `hr-perf-simplify` says how to look for a design without
    it. A loss is a figure worse than the default branch by more than the spread
    of the runs. An exact count has no spread, so any worsening is a loss unless it
    stays within a limit the user has accepted. Never accept a loss that remains on
    your own, neither in an early stage nor at landing: show the user the figure
    and what it buys, not only in the pull request, and wait for their choice. It
    covers only the figures they saw: ask again about a larger loss or one of
    another kind. In an early stage, go on with work that does not depend on it.
  - When a repository the user maintains lacks a short list of figures to watch,
    or a command that prints old against new, add what is missing with its first
    change of this kind, and propose limits for the counts. Do not start a
    campaign over all repositories.
  - The description shows:
    - before and after figures for each kind of input the change touches,
      including the inputs its fast path does not cover. An average hides the
      case that got slower;
    - every loss that remains, what it buys and that the user accepted it;
    - for behavior that should stay the same, proof that it did: old and new
      outputs compared over many inputs, and each fast path compared with the
      general path on the same input, including filters, exact counts, paging and
      ties. When a comparison turns up a bug, add a test that fails without the
      fix;
    - for a claim about scaling, figures from at least two input sizes;
    - the experiments that did not pay off, so nobody repeats them.
- Record what performance work teaches while it goes on, in every project, at the
  end of each step and not only at the close. A failed attempt counts as much as
  a gain. Write down the method or algorithm, the workload and its size, the
  figures before and after, why it helped or failed, and what would make it worth
  trying again. Look there before you try something new.
  - Keep it in the project's record. What another project could use goes, in the
    same task, to the place that project's agent will read: the skill or reference
    that owns the subject (such as `hr-rust`, `hr-sqlite`, `hr-benchmarking` or
    `hr-perf-simplify`), or the user's own record of findings.
  - Edit a skill or reference only in the repository that owns it and only with
    authority for that repository, never an installed or composed copy. Without it,
    write the entry in the project's record and offer it.
  - Improve the entry that is there before you add one, and correct it when a
    new figure contradicts it.
  - Leave out private names, and what would point to an unfixed security hole.
- A fix, check or limit that closes a security hole must not slow ordinary use.
  Measure ordinary inputs before and after, not only the attack. Add the ordinary
  case to the project's benchmark, or to a work-counting test, when it has one.
  Until the fix is released, keep the attack input, its timing and the rejected
  designs private, also where the pull request rule above asks for them: publish
  only the figures for ordinary inputs. When a measured cost remains, settle
  these in order before it lands:
  - Is the safeguard needed here? Name who controls the input, how the project's
    real users deploy it, and what the attack gains. When no supported use can
    reach it, leave the safeguard out and record why.
  - If it is needed, look for a design without the cost: check once where the
    input enters, bound a length before the expensive step, remember a result, or
    do the check on the slow path alone. Compare the candidates by measurement
    and take the fastest that refuses the same inputs.
  - If a cost still remains, show the user the figures and the risk, and let them
    choose. Do not drop a needed safeguard, or land a slowdown, on your own.
- When writing or changing database queries, schema or indexes, loops over
  growing or user-controlled data, queues, or outbound network or subprocess
  calls, reduce work before tuning or caching: avoid N+1 queries, quadratic or
  exponential growth (a list searched inside a loop, a pattern that backtracks),
  collecting everything to answer for a few, a cache that every request refills
  at once, retries without growing random pauses, avoidable
  independent sequential calls (request waterfalls, within permitted service
  concurrency, ordering, transaction and error constraints), `COUNT(*)`
  followed by loading the same rows, and reloading records already in memory;
  on growing or user-controlled data, bound every `SELECT`, `UPDATE`, `DELETE`,
  loop, queue, and outbound or subprocess call (`LIMIT` or pagination, batched
  writes, queue caps, timeouts and output caps), and debounce or cancel
  superseded live-input fetches; verify new `WHERE` and `ORDER BY` clauses have
  a suitable query plan (an existing single-column or primary-key index, a
  composite index placing equality predicates before range or `ORDER BY`
  columns, a partial index for constant filters, or a justified scan on small
  tables) justified against write overhead; and check worst-case input and
  deep-pagination (`OFFSET` vs. keyset) scaling rather than small fixtures
  alone.
- When code can repeat an action that must happen only once (a charge, a refund,
  an account set up, a message sent), however rarely:
  - Give every attempt at one action the same request ID and the same contents.
    Build the ID from what identifies that one action (such as the subscription
    and its due date) or store it with the record, never generate it per attempt.
    Read in the service's docs how long it recognizes a repeated ID.
  - Treat a timeout, a dropped connection or an unreadable reply as unknown, not
    failed. Look the request up, or resend it unchanged under the same ID while
    the service still recognizes it. When neither is possible, stop and show the
    record to a person. Use a new ID, for example after a declined card or a
    changed amount, only once the earlier result is known.
- When a write is right only while something is true (still unpaid, still open,
  not yet claimed), put that condition in the write itself
  (`UPDATE … WHERE id = ? AND status = 'open'`) and check how many rows changed.
  Zero means another run got there first: skip what would follow. A check in an
  earlier read lets two runs both pass it. Where the write guards a charge or a
  message, claim the record this way before the call, not after it; a claim
  whose run died has an unknown result, handled as above.
- Before building code, metrics or analysis on an API, log stream, dataset or
  telemetry feed, check what it was designed to record and how its pipeline
  transforms, filters, samples, truncates or flags signals (sampling windows,
  timeouts, resolution limits, upper caps, dropped idle rows). Do not treat a
  feed outside its contract as ground truth.
- A script or a worker's brief that makes many independent read requests
  (downloads, page or API fetches that do not need each other's results)
  runs several at once (start around 4 to 8), not one after another, and gives
  every request a timeout so one stalled response cannot hang the run. Keep
  dependent requests, such as cursor pagination, in order, and keep writes
  under their own ordering and retry-safety rules. Slow down only when the
  server signals a limit: a 429, a `Retry-After` header on a failed request,
  a rate-limit header whose value says the quota is used up
  (`x-ratelimit-remaining: 0`) or tells you to wait, or an error whose body
  says the rate limit was exceeded (some APIs send that with a 403). A header
  that only reports quota left, or a reset time on its own, is not a signal.
  The wait comes from the limit that rejected the request: its
  `Retry-After` or explicit wait first, and a reset time only when it belongs
  to the quota that ran out. Then honour that wait, lower the concurrency and
  retry the failed requests a bounded
  number of times, backing off exponentially with jitter when the server gives
  no wait. Treat a 503 as the service being briefly unavailable: retry it the
  same bounded way, after its `Retry-After` when it gives one. A slow run with no such
  signal is a stalled request or a client bug; time one request on its own
  before blaming a rate limit. Keep the limits a site publishes or the task
  states, and stay serial where the site asks for it.
- Give a large download a speed floor and let it reconnect and resume by
  itself, because a connection can slow to a crawl and stay there while a new
  one to the same URL runs at full speed:

  ```sh
  curl -fL -C - --speed-limit 1000000 --speed-time 60 --retry 5 --retry-all-errors -o <file>.part <url>
  ```

  Set the floor (bytes per second) well below what the link normally gives.
  Without `--retry-all-errors`, a dropped connection is not retried. Before
  curl 8.17.0 a retry discards what that run downloaded, so there run the
  command without the retry options in a loop with a fixed number of attempts
  and a pause between them. Leave out `--compressed`: before 8.24.0 a resumed
  compressed download can end cut short with exit status 0.

  - Use one connection by default, also for a large file. Use parallel
    connections for one file only when a reconnected single connection stays
    far below the line's speed.
  - For Hugging Face, use `hf download` for a whole repository, several files by
    pattern, a pinned revision or a gated model. For one large file, this
    command is about as fast and resumes; do not count on a stopped `hf download` to
    resume.
  - When a running download has no floor, stop it by its recorded PID, wait for
    it to exit, then resume the same file with this command. Never let two
    processes write one file.
  - Before renaming the file, check its size and published hash. A resumed file
    can mix two versions when the server replaced it meanwhile, and the size
    and header can still look right. When no hash is published, check that the
    `ETag` or `Last-Modified` header is the same before the first attempt and
    after the last, and run the format's full integrity test when it has one
    (`gzip -t`, `zstd -t`, `unzip -t`), else check its header.
  - Start a second full copy only when the server does not support resuming,
    and after checking the free disk space.

### Tests

- Write regression tests that would catch a real failure and keep tests
  proportionate to the change. Ban tautological unit tests: never recompute
  expected values with the implementation's own logic (formula-mirroring), mock
  or stub the behavior under test and assert the stub's own return value
  (mock-echoing), assert a constant equal to itself, or write assertions that
  pass by construction or still pass when the covered logic is broken. Take
  expected values from an independent specification, worked example or real
  failure case, and skip redundant tests and release gates without a reason.
  Reuse shared test shims instead of copy-pasting per-PR framework or database
  mock harnesses, avoid re-implementing database or framework internals in
  synthetic mocks unless testing complex query logic, and avoid speculative
  micro-race suites that push test-to-production ratios past roughly 2× without
  clear justification tied to real failure modes.
- Do not trust small, in-memory or alternate-engine fixtures to prove SQL query
  plans, real DOM/CSS interactions or framework capability semantics: verify
  non-trivial SQL rewrites with real-engine `EXPLAIN` at realistic scale and
  UI/DOM wiring against real DOM behavior where feasible. When tightening
  authorization, capability checks or route/action allowlists, check every
  affected role × caller/screen path (including framework capability quirks)
  rather than relying solely on synthetic unit tests of the new check.

### Removals, versions and upgrades

- Replace rather than wrap. When nothing outside the change depends on the
  old shape (no released interface, stored data or outside caller), update
  every caller and keep no compatibility path, shim or migration. Delete the
  code, files and docs the change left unused, and list them in the report.
  Keep no second algorithm, transport or scrape that quietly takes over when
  the first one breaks. It hides the breakage and leaves two paths to maintain.
  Ship and prove the primary, delete the old path in the same change, and fail
  loudly when it misses. Ordinary defaults and a second source the product
  needs on purpose are not fallbacks.
  When you cannot tell whether something still has a user, ask.
- Before deleting, pruning or retiring any deployed service, serverless worker,
  route, handler, cron job or deployment script as unused or duplicate, verify
  the actual live deployment topology or state and any recorded deployment
  inventory first. Never assume an entry is unused solely from in-repo
  references or a sibling or experimental directory; ask when live deployment
  state cannot be verified. For a file that a web server serves, also search at
  least two weeks of access logs and the known embeds and webhooks: other sites
  can call it without a trace in the repository.
- For anything new (dependency, tool, driver, runtime), look up the newest stable
  version and any newer pre-release, never from memory. Use stable, or the pre-release for
  a named gain, unless a named conflict blocks it. Look in the
  registry or on the project's release page, for each part of a new setup. A version from
  memory or from a guide's example can be years old.
  - Parts that must fit together, such as a language, a library and a driver: read
    what each one supports before installing.
  - When something does not work with the newest version, go back one version at a
    time, and only for the part that is blocked. Record what blocked it (its name, its
    version and the error or the documented limit) and what would reopen the choice.
  - Pre-releases (beta, release candidate): read what the newer one brings. Use it when
    it has a feature, a fix or speed that this work benefits from. Pin the exact version,
    record the gain and the move to stable once that is out, and say in the report that
    you chose a pre-release. Where a fault would reach live servers, customer data or the
    users of a published package, propose it to the user with the gain and the risk
    instead.
  - Stay within the project's minimum release age for packages, pre-releases included, and
    a runtime it pins for a recorded reason.
  - Comparisons and frozen evaluations keep the versions they name.
- A newer version is no reason by itself to change what is already in use. Upgrade an
  existing project as work of its own, with its tests, and a live server only through
  its deploy rules. The user chooses the time of a driver or system update that needs a
  restart.
- Check current official documentation when behavior depends on a version, and
  stay compatible with the versions in use; no blind upgrades. Before landing,
  applying or installing an upgrade of a dependency, toolchain, app, provider
  or ACP agent, read the release notes and migration notes for every version in
  between (the upstream source when they are thin), apply their migration steps
  and config changes, and report: what affects this setup, fixes for bugs already hit, useful
  additions, changes the user must make, and new features, rules or options
  worth adopting or researching. Propose each of those as a trial: where it would go,
  what to measure against what, and which result would adopt it. Give a short reason for
  each relevant one you leave out, and start a trial only when the user picks it. Scale
  the report to the change: a patch bump with no behavior change can be one line.
- To see what is behind without changing anything, run the repository's own
  dependency check, else the package manager's: `bun outdated`, `npm outdated`,
  `pnpm outdated` or `cargo update --dry-run --verbose` (it writes a
  `Cargo.lock` where there is none). npm and pnpm exit 1 when something
  is outdated, which is a result. A check that could not run or a failed lookup is
  unknown, not up to date. Keep the runtime, the version the manifest asks for, the
  one in the lockfile and the installed copy apart: they can all differ.

### Web code

- In React, avoid unnecessary effects. Derive values during render and handle
  user actions in event handlers. Prefer supported component or library callbacks
  when they satisfy the task. Reserve `useEffect` for necessary synchronization
  with external systems, including subscriptions and DOM APIs. Use
  `useLayoutEffect` only when that synchronization must finish before paint;
  custom hooks wrapping effects need the same justification. Explain why the
  effect is needed and preserve cleanup. Do not use effects to copy derived
  state or sequence application logic that belongs in handlers.
- For authenticated web or AJAX write endpoints behind a shared dispatcher,
  prefer one central CSRF gate—requiring an allowed state-changing method such
  as `POST`, plus either browser Fetch Metadata (`Sec-Fetch-Site: same-origin`,
  falling back to exact same-origin `Origin`/`Referer` verification when
  `Sec-Fetch-Site` is absent and rejecting requests where neither proves
  same-origin) or one session-bound unpredictable request-header CSRF token
  (with credentialed CORS permitting that header only from trusted
  origins)—rather than bespoke per-form nonces, launcher-identity tokens or
  clock-pinning checks repeated across every handler and modal, unless a
  specific endpoint's threat model requires per-action binding.
