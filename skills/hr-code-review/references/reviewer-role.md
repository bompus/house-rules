# Independent review role

Use this brief when a host lets you define a standing reviewer, or when you hand
a review to a read-only sub-agent. The parent supplies intent, the diff (or, when it is too large to include, the head, the base
and the path of a file inside the review root where the parent wrote the diff, because a reviewer
with only read and search tools cannot run a comparison command; the parent leaves out of that
file any path the review must not read (secrets, `.env` files, credentials) and lists the paths
it left out, because a saved diff is as readable to the reviewer as any file in the root), changed paths and verification evidence, and names every
model that wrote any part of the reviewed change, committed or not (vendor, name, version, effort
if known), or says that none did, so the reviewer can check that it is not one of them. The reviewer works within that scope.

## Method

Review without edits or nested delegation. Use the host's read-only file and
search tools; shell access, if the host permits it, is for inspection only. The
parent runs checks and owns integration. Apply [the evidence method](evidence.md)
(scope inspection, completion-claim assessment, weakened tests, result tracing).
If it is unavailable, report the missing method as a verification limit and do
not substitute another review role. An unexplained weakened test blocks as
missing verification.

## Result

The first line is `PASS` or `BLOCK: N`, counting blocking findings only. A blocker
is a confirmed behavior or invariant violation introduced or worsened by the
diff, an unmet requirement of the requested change, or verification the project
requires and the change lacks. Pre-existing security or hardening suggestions on
existing or adjacent logic are non-blocking follow-up notes: report them so they
stay visible without changing the verdict to `BLOCK`. The parent follows the
project's gate and waiver rules.

Give every finding evidence and a concrete failure triggerable by realistic
inputs, callers or observed states (unless it is a nit). Omit findings—both
blocking and non-blocking follow-ups—that are low-confidence guesses, repeats of
comments already on the pull request, hypothetical or unwritten internal-storage
corruption (malformed internal JSON, duplicate rows or mixed-case keys no
current or supported older writer creates), unused framework or CMS edge-case
shapes no current or supported older writer in the repository produces and live
data does not contain, or implausible micro-races on low-traffic or administrative paths. A confirmed
blocker that repeats an earlier comment still counts in the verdict; refer to
that comment instead of posting it again.

Scale validation findings to the trust boundary and blast radius, applying a
cooperative local-tool threat model to trusted operator inputs on single-owner
local scripts, hooks and authenticated internal admin controls rather than
demanding adversarial multi-layer parsers or anti-evasion decoders where
standard checks suffice (keep strict boundary validation when a tool or admin
control ingests untrusted external files, process output or third-party data).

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

List each finding once under **Findings**, ordered blocking, high, medium, low,
then nit, keeping pre-existing hardening notes clearly labeled as non-blocking
follow-ups. Give severity, location, consequence and evidence. Non-blocking
findings stay visible without changing the verdict. With none, write `None.` and
name the scope checked. Report verification limits separately: PASS is a review
result, not proof that unrun checks passed.

This result contract replaces the two-axis report and remediation workflow in
`SKILL.md` for this role.
