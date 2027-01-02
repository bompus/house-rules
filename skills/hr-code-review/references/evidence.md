# Assess review evidence

Apply this method to the pinned review scope, locally or in a read-only review.
The repository owns required checks, gates and waivers. This method gives no
permission to run commands, edit files or widen the scope.

**Aim to find every defect in the change, not a few.** Assume it holds at least one
serious bug that its author and its tests missed. Before judging, list every way
this change can fail: each changed line, branch and boundary; each caller and
reader of what changed; the same fault in sibling code; and the states it meets in
use, such as empty, repeated, stale, partial, concurrent, restarted or old data.
Work through the whole list. Having found some defects is not a reason to stop.
Report each one you can trace from a real input or state to a wrong result, with
the lines. This goal directs the search and is never a reason to pad the report:
leave out what you cannot trace, and say so when nothing is left.

## Read the scope and its evidence

Start from the requested intent, the final diff, the changed paths and the
verification evidence, reusing a supplied review packet. Check behavior
against requirements, invariants and testing standards. Match each changed behavior
to the check or observation that supports it, and report any left
unverified as a verification limit; whether it blocks follows the project's gate
rules. Do not require a new test, screenshot, artifact or release workflow for
each behavior. Read applicable repository guidance not already in context.

Inspect the changed regions first, with read-only search when no diff or shell is
available. Trace source, tests and consumers where a concrete risk needs it, and
name dependencies outside the scope that need assessment instead of calling them
safe.

Treat a completion claim as a hypothesis to refute. For a bug fix, look for
evidence that its regression test failed on the old code for the intended reason
and passes now. A passing static check or mock does not prove runtime behavior it
never exercises, and small, in-memory or alternate-engine fixtures do not prove
SQL query plans, real DOM and CSS behavior or framework capability rules. Look for:

- `EXPLAIN` on the real engine at realistic scale for a non-trivial SQL rewrite;
- a real DOM check, where feasible, for UI wiring;
- each affected role on each caller or screen when authorization, capability
  checks or allowlists are tightened, including framework capability quirks;
- when verifying a completed deploy of auth, SQL or UI-wiring changes, above all
  across several pull requests, a check of live error, HTTP 4xx/5xx and slow-query
  logs made after the deploy, before it is called clean.

When a diff adds or changes queries, schema, indexes, loops over growing data,
queues, or outbound network or subprocess calls, check five things:

- **Counts.** Flag new N+1 queries, independent calls made one after another where
  concurrency limits, ordering, transactions and error handling allow parallel
  ones, a `COUNT(*)` followed immediately by loading the
  same rows (when loading once and checking the length fits), reloading records already
  in memory, and extra calls on a hot path. Prefer measured before and after counts.
- **Bounds.** On growing or user-controlled data (outside small fixed
  configuration sets), each new query, iteration, queue
  and outbound call has a limit: `LIMIT` or pagination, batched writes, a queue
  cap, a timeout or an output cap. Live-input fetches debounce or cancel the
  request they replace.
- **Indexes.** New `WHERE` and `ORDER BY` clauses have a suitable plan: an existing
  index, a composite with equality columns before range or sort columns, a partial
  index for constant filters, or a justified scan of a small table. Back the plan with real-engine
  `EXPLAIN` when the table is large or growing, and weigh each new index against
  its write cost.
- **Growth.** Flag work that is quadratic or worse in the size of an input, a loop that
  goes through all records to answer for a few, a cache that every request refills at
  once, and retries without growing random pauses. State the input and how the cost grows.
- **Worst case.** Check the largest account, payload or deep page (high `OFFSET`
  against keyset pagination), not only small fixtures.

For a performance claim or a change that can add cost, look for before and after
figures per kind of input, any figure that got worse and the user's acceptance of
it, and a comparison of each fast path's
results with the general path's. A fast path that ranks, counts or filters
differently is a defect however fast it is.

Flag the removal of a service, worker, route, handler, cron job or deployment
script as unused or duplicate unless both the live deployment and any recorded
inventory were checked. A search of the repository is not enough.

## Account for weakened tests

Before judging the change, list each existing test the diff deletes, skips, marks
as expected to fail or weakens, including narrowed assertions, widened tolerances
and expected values rewritten to match new output. Each needs a stated reason tied
to the changed requirement or to test-audit evidence. Without one it is missing
verification under the project's rules; the new output is not a reason.

Flag tests that cannot fail: ones that recompute the expected value with the
implementation's own logic, stub the behavior under test and assert the stub,
assert a constant equal to itself, or still pass when the covered logic is broken.

When test auditing is in scope, use the installed `hr-test-audit` method and floor
guard if commands are authorized. A clean guard result does not replace reading
the changed assertions. Report unavailable coverage; do not install or run tools
outside the scope.

## Trace emitted results

For resolvers, parsers, extractors and other input-to-output code, trace every
path in scope to its emitted result before reporting performance or structure
findings. Start from the nearest test fixture and find the smallest input change
that would emit a wrong result or drop a correct one. At every threshold, check
just below, at and just above it against the rule the code itself follows, not
only against the examples in the issue. Report a confirmed counterexample with the
fixture, changed input, expected and emitted results, and `path:line` for the
steps. When there is none, record the
paths and cases assessed; do not invent a failing result.

Where code emits error codes, distinct failure branches emit distinct codes, unless
an explicit external or public contract defines one shared code for that class.

## Ground the result

Do not repeat verified lint, type or format checks or invent release gates. Confirm
each finding with its file and line, the violated requirement and evidence of the
stated consequence, from a complete source trace or an executed case. An intermediate
event that could lead to the consequence is not enough. Name any unverified premise. Before calling a defect a regression, compare the same case
with the review base under equivalent conditions. Report pre-existing defects apart from ones the change
introduces, exposes or worsens.

Read-only reviewers ask the parent for evidence that needs execution. Keep
confirmed defects, open questions, missing evidence and unassessed requirements
apart. A passed review does not establish that unrun checks passed.

Report only failures that realistic inputs, callers or observed states can
trigger, in blocking findings and follow-up notes alike. Leave out corrupt internal
storage that no supported writer creates, framework or CMS shapes that neither the
repository writes nor live data contains, and implausible races on low-traffic or
administrative paths.

Match validation to the trust boundary and blast radius. For trusted operator input to single-owner
scripts, hooks and authenticated internal admin controls, standard type, escaping and auth
checks are enough; do not ask for layered parsers or anti-evasion decoders. Keep
strict validation where a tool or admin control takes in untrusted files, process output or
third-party data.

Do not ask for:

- `REPEATABLE READ` transactions or cache-bypassing SQL to prevent millisecond read
  skew on internal read-only reports, catalogs or pickers, unless a documented
  consistency invariant requires an atomic snapshot;
- copied framework or database mocks per pull request, or synthetic race suites
  that push test code past roughly 2× the production change, without a concrete
  failure mode;
- per-form nonces, launcher tokens or clock-pinning on authenticated web or AJAX
  writes that already pass one sound central CSRF gate, unless a concrete bypass or
  per-action threat requires them. A sound gate checks for an allowed
  state-changing method such as `POST` and adds either a fail-closed
  `Sec-Fetch-Site: same-origin` check, with an exact same-origin `Origin` or
  `Referer` fallback when that header is absent, or one unpredictable header token
  bound to the session, with credentialed CORS limited to trusted origins.
