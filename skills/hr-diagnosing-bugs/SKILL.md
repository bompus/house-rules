---
name: hr-diagnosing-bugs
description: Investigate unknown-cause or intermittent bugs and performance regressions systematically. Evident fixes only on explicit diagnosis requests; exclude change reviews.
---

# Diagnosing bugs

When filing an upstream bug or following up on an existing report, follow [Reporting a bug](references/reporting.md)
for reduction, submission and fix verification.

Follow project guidance for source paths, domain safeguards, tests and deployment.
Read relevant domain documents when they help explain the affected behavior.
Choose the next probe from the evidence; these techniques are not mandatory phases.

## Choose a model when needed

If the project names a benchmark-backed order for bug-finding models and
efforts, use it. Primary, secondary and tertiary choices can change with benchmark
results; read the current selection rather than carrying names from an old run.
If the primary is unavailable through quota, outage or an unsupported route,
use the next available eligible choice within authorized billing limits only
when changing provider, model or effort is authorized. When the low-quota
handoff rule applies, use the `hr-handoff` skill and stop, even if a model change
was authorized. Preserve review independence and record the model, effort and fallback
reason.
If no eligible model is available, report the blocker.

## Establish the symptom

Identify expected and observed behavior and seek a repeatable signal for the
reported failure. Source inspection and initial hypotheses can help construct it.
Prefer an existing test, command or captured input before building a harness.
Minimize the scenario when doing so helps distinguish causes or create a useful
regression test; an exhaustively minimal reproduction is not a prerequisite.

When reproduction needs copied application data, use the representative-test-data
guidance in `hr-test-audit` before starting against the copy.

For intermittent failures, record attempts and failures under comparable
conditions. Increase the reproduction rate when practical within host load and
environment safeguards; do not impose a fixed retry count or success threshold.
For performance regressions, establish a measured baseline before changing code.
Then time two data sizes: when the time grows faster than the data, compare the code
with the "Named patterns" table in `hr-perf-simplify`'s
`references/resource-efficiency.md`.

If reproduction is unavailable, continue useful source and artifact analysis,
label hypotheses as unverified, and report what would confirm them. Ask for
missing access or evidence only when it blocks further progress. Production
instrumentation still requires the applicable authorization. When a diagnosis depends on a live browser session or authenticated page state and
the browser attach fails, stop live-state verification and report the attach
failure instead of substituting `curl` or saved HTML, while continuing any
independent source or artifact analysis.

## Distinguish causes

State a falsifiable prediction for the likely cause and test it. Consider
alternatives when evidence is ambiguous or a probe fails; there is no hypothesis
quota. Use targeted inspection, a debugger, logs, replay, bisection or differential
testing according to the uncertainty each resolves. Keep probes attributable by
changing one relevant variable at a time where practical.

When the cause depends on event order between actors, control the relevant
boundaries in an implementation test. Pause a response or write, interrupt the
process, then resume or restart it and assert the visible result. Use barriers
or explicit signals instead of sleeps to force the failing order. When the
failing order is unknown, the `hr-ordering-tests` skill enumerates the orderings
through the real code and names the sequence that breaks.

Keep secrets out of commands and shared artifacts; use environment variables
for credentials and redact captured headers or logs before displaying them.
Tag temporary instrumentation so it can be found and removed. When a human must
perform a reproduction step, give clear steps and the expected observation.

Before you accept a result as the cause, read
[Keeping a diagnosis honest](references/evidence-discipline.md).

When tracing a failure back cause by cause, stop at the step that names
something you can change that would have prevented it. If the triggering state
should never exist, that is what produced the state, not the place the symptom
surfaced; if the system may legitimately be in that state, it is the code that
mishandles it (§ Fix and verify). Stopping after one or two steps usually means
you stopped at a symptom; a chain of more than about seven steps means the
steps are too small, so merge them.

## Bound the loop

When retrying a probe or fix, cap attempts per hypothesis, stop on
no-progress (repeated identical calls, oscillation, unchanged error class),
and enforce time/token/cost ceilings outside the agent so a stuck loop
terminates instead of retrying.

## Question the premise

When two fixes that rest on the same assumption have failed the same check,
stop fixing and test the assumption. Write it down as the one sentence every
failed fix took for granted. Before a third fix, gather evidence that would
show the sentence false, such as a count per input, actor or run, and keep it
as a script that can be rerun. If the evidence contradicts the sentence, find
what made it false and fix that, instead of compensating for it on every run.
If the evidence supports the sentence, keep it as a record and look for the
cause elsewhere.

## Fix and verify

When the confirmed cause admits more than one viable fix, such as a targeted
workaround versus a root-cause correction, present the fixes as an offer (the house rules' § Offers) with
rough relative effort before changing code. Mark the recommendation and name
the right fix when it differs, with the reason: scope, risk, blast radius or
existing debt. Skip this when the evidence supports a single obvious fix or
the user already prescribed the remedy.

Before fixing where the symptom surfaced, ask whether the state that triggered
it is legitimate. If the system may be in that state, the code that broke on it
is the cause, and handling the state there is the fix. Input from outside the
system's control, such as a client request, is in that case: rejecting it there
is the fix. If the state should never exist, a fallback, retry, swallowed error
or clamped value that absorbs it at that spot hides the bug; find what produced
the state. A check that rejects the state and reports it can stay while you do.
When a failure appears only after a restart,
check persisted state (config, caches, lock files, serialized data) first.
Search for the same fault elsewhere and fix every instance the task covers. When
the deciding fact took a long dig to find, offer the cheap, always-on signal (a
log line, a metric, an assertion) that would have shown it at once.

When a fix is authorized, **aim to end the class, not the report.** Set the goal
that no input, state or caller can cause this kind of failure again. Name the
broken requirement in one sentence, then list every way this code can violate
it, far beyond the reported case, and the nearby cases that must keep working.
Look first for a design in which no violation can happen, such as a real parser,
one shared rule or a type, then for one check that covers them all, and only
then for a fix to the reported case. Check each listed case before and after the
fix where feasible, and add generated or hostile cases that fit the failure and
its trust boundary. Stay within the code that owns the failure, add no features
and weaken no test. This goal directs the search and is never a result to claim:
report each case that still fails or was not checked.

Make the smallest evidence-supported fix that covers every confirmed case within
the task. Use a regression assertion that exercises the actual failure when a
suitable seam exists and the change warrants it under project guidance. It must
fail on the pre-fix code for the intended reason and pass after the fix, as
`hr-test-audit` requires. Test-first ordering is optional unless requested or
required by the project.

Recheck the original symptom, including the original scenario if a minimized
case was used. For intermittent or performance issues, compare measurements and
report their limits. If verification is blocked or coverage lacks a suitable
seam, state the gap rather than claiming the fix is proven or expanding the
architecture without authorization.

Remove temporary instrumentation and throwaway artifacts. Report the cause,
change, checks actually run and remaining uncertainty. Recommend preventive work
only when the evidence supports a concrete benefit; follow project completion
and scope boundaries.
