# Assess review evidence

Apply this method to the pinned review scope, locally or in a read-only review.
The repository owns required checks, gates and waivers; this method adds no
permission to run commands, edit files or expand the review scope.

## Read the scope and its evidence

Start from the requested intent, final diff, changed paths and verification
evidence. Match changed behaviors to the checks or observations that support
them. Report any changed behavior left unverified with the other
verification limits. A passing static check or mock does not prove
runtime behavior it never exercises. Reuse existing evidence; this does not
require a new test, screenshot or artifact for each behavior.

Do not treat small, in-memory or alternate-engine fixtures as proof of SQL
query plans, real DOM/CSS interactions or framework capability semantics: look
for real-engine `EXPLAIN` at realistic scale on non-trivial SQL rewrites, real
DOM verification on UI/DOM wiring changes where feasible, and affected role ×
caller/screen path checks (including framework capability quirks) when
authorization, capability checks or route/action allowlists are tightened. When
verifying a completed deploy of auth, SQL or UI-wiring changes (especially
multi-PR waves), check for a post-deploy sweep of live error, HTTP 4xx/5xx and
slow-query logs before declaring the deploy clean.

When a diff adds or changes database queries, schema or indexes, loops over growing data, queues, or outbound network or subprocess calls, check four things before passing it:

- **Network and query counts:** flag newly introduced N+1 queries, avoidable independent sequential calls (request waterfalls, where service concurrency limits, ordering, transaction and error semantics allow parallel execution), a `COUNT(*)` followed immediately by loading the same rows (when loading once and checking length fits), reloading records already in memory, or extra SQL, cache, Redis or HTTP calls on a hot path; prefer before/after counts from logs or query counters over estimates when feasible.
- **Explicit bounds:** on growing or user-controlled data (outside small fixed configuration sets), check that each new `SELECT`, `UPDATE`, `DELETE`, iteration, queue, and outbound network or subprocess call has a bound (`LIMIT` or pagination, batched writes, queue cap, timeout or output cap), and that live-input fetches debounce or cancel superseded in-flight requests.
- **Index fit and write cost:** check that new `WHERE` and `ORDER BY` clauses have a suitable query plan (an existing single-column or primary-key index, a composite index placing equality predicates before range or `ORDER BY` columns, a partial index for constant filters, or a justified scan on small tables), backed by real-engine `EXPLAIN` when the table is large or growing, and weigh each added index against its write overhead.
- **Worst-case scaling:** check the largest account, payload, or deep-pagination page (such as high-`OFFSET` scans versus keyset pagination) rather than only small fixtures.

When a change claims a performance gain or changes a hot path, look for before
and after figures per kind of input, any case that got slower, and a comparison
of each fast path's results with the general path's. A fast path that ranks,
counts or filters differently is a defect however fast it is. Report missing
evidence as a verification limit.

Use an existing review packet when supplied; do not require a particular
artifact path or release workflow. Read applicable repository guidance not
already in context. Report missing scope or required evidence. Apply the
repository's existing gate and waiver rules to coverage gaps.

Inspect changed regions first. When a supplied diff or shell is unavailable,
locate those regions with available read-only search and file tools. Trace
source, tests and consumers where needed to assess a concrete risk. Respect
scope limits; name dependencies needing assessment outside them rather than
asserting they are safe.

Check behavior against requirements, invariants and testing standards. Treat a
completion claim as a hypothesis to refute from the diff and evidence. For a
bug fix, look for evidence that its regression test failed on the pre-fix code
for the intended reason and passed after the fix. Missing evidence is a
verification limit; whether it blocks follows the project's gate rules.

Flag any deletion, pruning or retirement of a service, worker, route, handler,
cron job or deployment script as unused or duplicate unless both actual live
deployment topology or state and any available recorded deployment inventory
were verified (in-repo searches or an apparent duplicate alone do not suffice).

## Account for weakened tests

Before judging the change, list each existing test the diff deletes, skips,
marks as expected to fail or weakens. Include narrowed assertions, widened
tolerances and expected values rewritten to match new output. Require a stated
reason tied to the changed requirement or supported test-audit evidence.
An unexplained change is missing verification; classify it under the project's
verification requirements rather than accepting the new output as its reason.

Flag tautological unit tests in the diff: tests that recompute expected values
with the implementation's own logic (formula-mirroring), mock or stub the
behavior under test and assert the stub's own return value (mock-echoing),
assert a constant equal to itself, or make assertions that pass by construction
or still pass when the covered logic is broken.

When test auditing is in scope, use the installed `hr-test-audit` bundle's
method and floor guard if available and command execution is authorized.
The guard detects some weakening patterns; a clean result does not replace
reading changed assertions. Report unavailable coverage without installing or
running tools outside the selected scope.

## Trace emitted results

For input-to-output code such as resolvers, parsers or extractors, trace every
path in scope to its emitted result before reporting performance or structure
findings. Start from the nearest test fixture and construct the smallest input
change that would emit a wrong result or drop a correct one. At every threshold
or limit, check the values just below, at, and just above it against the rule
the code itself follows, not only against the examples in the issue or spec. Report
a confirmed counterexample with the fixture, changed input, expected and emitted
results, and `path:line` for the steps. When no counterexample is found, record
the paths and cases assessed; do not invent a failing result to fill the report.

Where code emits error codes, check that distinct failure branches emit distinct
codes rather than reusing one code for unrelated failure conditions, unless an
explicit external or public contract defines one shared code for that failure
class.

## Ground the result

Do not repeat verified lint, type or format checks or invent release gates.
Confirm each finding with its file and line, violated requirement and evidence.
Establish the stated consequence, not merely an intermediate event that could
lead to it. A complete source trace or an executed case can support the finding;
name any unverified premise. Before calling a defect a regression, compare the
same case with the review base under equivalent conditions. Identify what the
change introduces, exposes or worsens. Otherwise, label the defect pre-existing
and report it separately from change-caused findings.

When execution is needed, read-only reviewers ask the parent for that evidence.
Distinguish confirmed defects from unresolved questions and omit speculative
findings—both blocking findings and non-blocking follow-up notes—that require
hypothetical internal-storage corruption (malformed internal JSON, duplicate
rows or mixed-case keys no current or supported older writer creates), unused
framework or CMS edge-case shapes no current or supported older writer in the
repository produces and live data does not contain, or implausible micro-races on low-traffic or
administrative paths; report only concrete failures triggerable by realistic
inputs, callers or observed states. Report missing evidence and unassessed
requirements separately. A review pass does not establish that unrun checks
passed.

Scale validation findings to the trust boundary and blast radius, applying a
cooperative local-tool threat model to trusted operator inputs on single-owner
local scripts, hooks and authenticated internal admin controls (do not demand
adversarial multi-layer parsers or anti-evasion decoders where standard type,
escaping and auth checks suffice; keep strict boundary validation when a tool
or admin control ingests untrusted external files, process output or third-party
data).

Omit findings demanding `REPEATABLE READ` snapshot transactions or
cache-bypassing raw SQL solely to prevent millisecond read skew on internal
read-only reports, catalogs or pickers unless a documented consistency
invariant requires an atomic snapshot, and do not demand copy-pasted per-PR
framework or database mock harnesses or synthetic micro-race suites that push
test code past roughly 2× production changes without a concrete failure mode.

When authenticated web or AJAX write endpoints behind a shared dispatcher
already have a sound central CSRF gate (an allowed state-changing method such
as `POST`, plus either fail-closed `Sec-Fetch-Site: same-origin` with exact
same-origin `Origin`/`Referer` fallback when absent or one session-bound
unpredictable request-header CSRF token with credentialed CORS restricted to
trusted origins), do not flag missing bespoke per-form nonces,
launcher-identity tokens or clock-pinning checks unless a concrete bypass or
per-action threat requires them.
