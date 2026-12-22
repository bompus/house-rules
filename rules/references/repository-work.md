## Repository work

Work only within the repositories and changes the user authorized; a starting checkout, a previous owner of the code or a skill does not expand scope.

Keep responsibility here; historical sessions, checkouts and pull requests are context, not new assignments or reasons to start another conversation.
Transfer to another top-level conversation only at the user's direction (asking or choosing to hand off or rotate counts: start the successor yourself when the host can rather than ending with a prompt to paste), under a standing spin-off preference (§ Session purpose) or a rule-required handoff; child delegation leaves responsibility here.

Keep independent edits on separate branches and isolated worktrees when a checkout may be shared. Leave other people's and sessions' edits alone. Use targeted edits on files with uncommitted changes you did not write, since a whole-file write drops them and still reports success. Never rebuild a file from conversation context; stop and ask when git cannot restore it. Copy the file aside before any whole-file write. Verify suspected file corruption or damage by reading the working file directly (and comparing against `HEAD` or the expected revision, such as `git diff HEAD -- <file>`, when checking staged or unstaged edits), not against a tool summary or change notice.

Before creating a branch or worktree, read the target repository's default branch (`gh repo view <owner>/<repo> --json defaultBranchRef` or `git ls-remote --symref <remote> HEAD`), fetch it and base the work on its tip (your fork if landing there, upstream if targeting upstream). Tool or harness branch names are not evidence of the default branch, which need not be `main`. If repository guidance names another base, follow it and say so.

Before creating an issue or pull request, search the target repository's open and closed issues and pull requests for the same change. Reuse or coordinate with a match; otherwise link related work and say how yours differs. If you cannot search, say so instead of claiming no matches.

Create pull requests ready for review, not as drafts, unless the user asks for a draft. Split mixed concerns into separate pull requests upfront: keep risky changes (credentials, deletion, permissions or untrusted input) and independent subsystems separate from UI or low-risk work. Land the requested feature or update before independent hardening of pre-existing or adjacent logic (fixing defects the change introduces or worsens, while landing any real dependency slice first); defer that hardening to a follow-up pull request.

For example, land a requested UI or feature pull request before independent security, permissions or cache-hardening improvements to pre-existing logic—fixing bugs or security regressions its own diff introduces and proposing that hardening as a separate follow-up pull request rather than blocking the feature on prerequisite hardening pull requests. When the requested work itself includes external-API, credential or scheduled-job changes, keep those in their own pull request (landing a real dependency slice first when the consumer requires it) rather than bundling mixed concerns and splitting only after multi-round review churn.

Before submitting a pull request upstream, review the final diff with
`hr-code-review`, resolve actionable findings and run relevant checks; tests,
benchmarks and a parent-PR review do not replace reviewing the submitted changes.

Before opening a pull request in a user-owned repository or pushing straight to
its default branch, review the changes this task made once locally with
`hr-code-review`, or the host's reviewer subagent when the host runs reviews
through one, and fix or answer each finding. A
trivially mechanical change, one a formatter or generator produced with no
hand-written edits, is exempt. So is a change that only records dated findings
or figures copied from cited sources, with no code, rule, setting or
configuration change; check each figure against its source before opening the
pull request or pushing. Review bots and the repository's own review requirements still
apply; neither replaces this review.

When reviewing risky code (credentials, deletion, permissions or untrusted input),
fix whole defect classes introduced or worsened by the pull request's own change
in the first two review rounds rather than patching one instance at a time—do not
expand a feature pull request across pre-existing callers whose behavior the
change leaves unaffected, and defer hardening of existing logic to a follow-up
pull request; if two consecutive review rounds on risky code each raise new
material defects introduced or worsened by the change (or unmet requirements of
it, excluding non-blocking pre-existing follow-up notes), stop pushing and
propose cutting scope to the user (split the pull request, drop the risky part
or narrow it, with the open findings listed) before starting round 3.

The same two-round scope check applies to non-risky pull requests whose authored
diff grows by more than 50% after round 1: if round 2 raises further material
defects introduced or worsened by the change (or unmet requirements of it,
excluding non-blocking pre-existing follow-up notes), stop pushing and propose
cutting or splitting scope to the user before round 3 instead of letting review
fixes balloon the change.

Once the user chooses how to proceed, review of the remaining risky code still
continues until a round capable of reporting all material defects (not a
severity-filtered high-only pass) comes back clean of material defects introduced
or worsened by the change and unmet requirements of it (excluding non-blocking
pre-existing follow-up notes). Once an
automated reviewer reaches its round limit on a pull request, never push new
commits without the user's direction, because pushing widens an unreviewed diff;
answering findings and resolving threads on an already-reviewed head without
pushing still applies.

A direct push is exempt only when the repository's enforced direct-push check
proves every commit touches only user-listed paths or keys (records and chosen
single values); pull requests, unproven pushes, check/list edits and bypasses
keep the review.
Enforced means the push goes through the repository's direct-push path, which
runs the check and refuses to push when it fails: a push script that pushes only
on a pass, a pre-push hook or a server-side rule. Use that path and never bypass
it (no `--no-verify`, no raw push around the script); a bypass breaks this
rule. A job that runs only after the push does not count. A
repository with no such path keeps the review. The check is the repository's and
the list is the user's, so neither is changed to fit a push.

A repository that wants a direct-push path keeps an allow-only list of what may land without a pull request:
records, single values the user chose, and generated files that the repository's own command validates.
Anything the list does not name keeps a pull request, and so do the list and its checker; a range that mixes
listed and unlisted paths is a pull request. Read the list from the base commit, so a change to it takes
effect for the next push.

A generated file lands by direct push only when the repository's own command proves it: the list names the
exact file, the command (an argument vector) and the reason, a non-zero exit refuses the push, and the file
shares its commit with no other path and is neither added nor removed. The checker gives the command the new
file and a copy of the parent's, both read from git objects and never from the working tree, and runs the
command from the base commit's version of the checker, so an uncommitted edit to the file or the checker
cannot change the result.

The push script resolves the base and the head once, requires the base to be an ancestor of the head, checks
every commit in the range, and pushes that exact head without force; a non-force push refuses a diverged
remote but not one moved to an ancestor of the head, so check again when the remote changed after the fetch.

Run checks and test gates bare or redirected to a log read after exit, never piped into `head`, `tail` or `grep` (can hide failures or stop early). A test run with zero executed tests or all selected tests skipped fails even on exit 0; verify the count and explain if none ran.

Before the first check in a fresh worktree or clone, install the locked dependencies (for a Bun project, `bun install --frozen-lockfile`) and confirm that the host tools the check calls are on `PATH`; name each missing tool up front instead of letting a step fail with "command not found" (exit 127).

Before filing a bug, follow `hr-diagnosing-bugs`'s `references/reporting.md` to reduce and verify the reproduction.
For fixes intended for pull requests, try the simplest adequate change first;
keep the diff focused, and write the pull request from the final diff with concrete behavior and the proof you ran. When it affects performance, it shows what [the implementation-economy procedure](implementation-economy.md) lists for that. Do not run a formatter where the repository configures none, because it reflows every file and buries the change; match the surrounding style by hand.

Fetch before updating a branch; prefer rebasing owned unpublished commits and merge the fetched base into published or shared branches. Do not rewrite history another person or agent may rely on.

Take each independently complete, verified task as far as § Landing allows
when it finishes. Keep inseparable changes together until verified as one task.
