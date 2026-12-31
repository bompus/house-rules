## Repository work

- Work only in the repositories and changes the user authorized. Keep responsibility here; move it to another top-level conversation only at the user's direction, under a standing spin-off preference or a rule-required handoff, starting the successor yourself when the host can.
- Put independent edits on separate branches in isolated worktrees when a checkout may be shared. Leave others' edits alone: use targeted edits on files with uncommitted changes you did not write, copy a file aside before any whole-file write, and never rebuild one from conversation context; stop and ask when git cannot restore it.
- Before creating a branch or worktree, read the target repository's default branch (fork if landing there, else upstream; not always `main`; ignore tool branch names), fetch, and base on its tip. Repository guidance naming another base wins; say so.
- Before creating an issue or pull request, search the target repository's open and closed issues and pull requests for the same change; reuse a match or coordinate with its owner; link related work. If you cannot search, say so.
- Open each pull request for review (draft only if the user asks), with one concern, as soon as its focused tests and the review below pass; never hold it until an earlier one is timed, fully tested or merged. Dependent ones open as a stack. Keep credentials, deletion, permissions and untrusted-input changes apart from low-risk work. Land the requested feature before hardening existing logic.
- Before opening a pull request, submitting upstream or pushing to a default branch, review the change once with `hr-code-review` (upstream: always that, on the final diff, so an edit after it needs another) or the host's reviewer, and fix or answer each finding. The only direct-push exemption is a range the repository's enforced check proves touches user-listed paths or keys alone in every commit.
- Run checks bare or to a log read after exit, never piped into `head`, `tail` or `grep`. Zero tests run, or all selected skipped, is a failure even on exit 0.
- Fetch before updating a branch. Rebase only owned unpublished commits; merge the fetched base into published or shared ones. Never rewrite history others may rely on.
- Before filing a bug, reduce it with `hr-diagnosing-bugs`' `references/reporting.md`.

### Scope and edits

Historical sessions, checkouts and pull requests are context, not new assignments or reasons to start another conversation, and child delegation leaves responsibility here. Asking or choosing to hand off or rotate counts as the user's direction.

A whole-file write drops uncommitted edits and still reports success. Verify suspected file corruption or damage by reading the working file directly (and comparing against `HEAD` or the expected revision, such as `git diff HEAD -- <file>`, when checking staged or unstaged edits), not against a tool summary or change notice.

Read the default branch with `gh repo view <owner>/<repo> --json defaultBranchRef` or `git ls-remote --symref <remote> HEAD`.

When you search for the same change, reuse a match or coordinate with its owner; otherwise link related work and say how yours differs.

### Splitting and order

Split mixed concerns upfront, and keep independent subsystems apart from low-risk work too. Fix defects the change introduces or worsens, and land any real dependency slice first. Defer other hardening to a follow-up pull request.

For example, land a requested UI or feature pull request before independent security, permissions or cache-hardening improvements to pre-existing logic—fixing bugs or security regressions its own diff introduces and proposing that hardening as a separate follow-up pull request rather than blocking the feature on prerequisite hardening pull requests. When the requested work itself includes external-API, credential or scheduled-job changes, keep those in their own pull request (landing a real dependency slice first when the consumer requires it) rather than bundling mixed concerns and splitting only after multi-round review churn.

Take each independently complete, verified task as far as § Landing allows when it finishes. Keep inseparable changes together until verified as one task.

### Several pull requests at once

- A pull request that stands alone lands when its own required checks and review pass. It does not wait for the others.
- Avoid opening many simultaneous unstacked pull requests against the default branch that modify the same hot files (such as `CHANGELOG.md`, shared public types or core dispatch modules). Sequence or stack overlapping interface changes, land clean pull requests first, and refresh only the next affected branch after each merge to avoid repeated rebase conflicts, cancelled CI bursts and multiplied review rounds.
- Keep concurrent independent pull-request workers on one repository to about 3 to 5, and serialize work that shares format, schema, changelog or contract boundaries; scaling toward ~10 concurrent workers amplifies rebase churn at serialized landing and CPU contention on compiled repositories.
- Pull requests that must land together, such as a stack, form a group. In a stack each branch is based on the one before it. Before the group reaches the default branch, run the full test suite once on a branch that holds all of it. Checks the repository requires on each pull request, and its review gate, still run on each.
- Time changes that affect performance once per batch, before the batch lands, and a stack on its top. In a stack, count the work of each pull request before the next one builds on it. [The implementation-economy procedure](implementation-economy.md) says which changes those are and what to do about a loss.
- Run waiting work side by side within the host's limits: reviews, reading, tests, and building the next change. A timing that needs a quiet machine follows its isolation rules, and holds up only its own batch and work that would disturb it.
- A stack may be merged from the bottom up into an integration branch. Point the lowest pull request at the integration branch. Then, for each in order, first move the next one's base to the integration branch and right after that merge this one with a merge commit (`merge-pr.sh --merge` in `hr-pr-followup` refuses any other order). The next one's diff shows this one's changes only until that merge; its head and its review stay valid. The integration branch then lands on the default branch by the repository's usual method, a squash where that is the rule.

### When work goes slowly

Before adding workers or machines, find what everything waits for: read the last day's logs for how long each stage ran, how often, and what stood idle meanwhile. Usually it is a step that runs one at a time, such as a build machine, a full check, a timing or the lead's own reading. Then, in this order:

- **Drop repeated work.** Skip a stage whose inputs have not changed, by a hash of them, and carry over evidence that was accepted for the same inputs. Try a change on two or three samples before the whole set.
- **Wait for events.** Replace a fixed pause in a test, a capture or a retry with the condition it stands for.
- **Make a stage fail visibly.** A job checks that it made all it was asked for before it reports success, and can start again from the stage that failed. A partial run that looks complete costs a whole extra round.
- **Empty the queue in groups.** Check, time and land finished changes together, as § Several pull requests at once says.
- **Run the rest side by side**, up to what the lead can read. More workers than that only lengthen the queue.

### Local review

Before submitting a pull request upstream, review the final diff with `hr-code-review`, resolve actionable findings and run relevant checks; tests, benchmarks and a parent-PR review do not replace `hr-code-review`.

A trivially mechanical change, one a formatter or generator produced with no hand-written edits, is exempt from the local review. So is a change that only records dated findings or figures copied from cited sources, with no code, rule, setting or configuration change; check each figure against its source before opening the pull request or pushing. Review bots and the repository's own review requirements still apply; neither replaces this review.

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

### Direct push

Pull requests, unproven pushes, check or list edits and bypasses keep the review. The exempt keys are records and chosen single values.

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

### Checks and pull-request text

When no test ran, verify the count and explain it; a pipe can also hide failures or stop a run early.

In Claude Code's shell tool, a top-level `set -e` does not stop the command: the lines after a failure still run. Chain the steps with `&&`, add `|| exit 1`, or put them in a script file, above all when a commit, push, merge or delete follows a check.

A check started from a git hook inherits git's own variables, such as `GIT_DIR` and `GIT_INDEX_FILE`, so its git calls can read another repository than the one it checks. Unset the ones that point at a repository before it runs git (`git rev-parse --local-env-vars` lists them beside configuration ones you may want to keep), unless it means to read the commit being made. That list leaves out the pathspec switches, such as `GIT_LITERAL_PATHSPECS`, which change what `git ls-files` returns; clear those too.

`shfmt -w` changes an unquoted key of a Bash associative array without a warning: it reads the key as arithmetic, so `[a-b]=x` becomes `[a - b]=x`, another key. Quote every literal key that holds an operator, where it is set (`["a-b"]=x`) and where it is read (`${m["a-b"]}`), before formatting.

Before the first check in a fresh worktree or clone, install the locked dependencies (for a Bun project, `bun install --frozen-lockfile`) and confirm that the host tools the check calls are on `PATH`; name each missing tool up front instead of letting a step fail with "command not found" (exit 127).

For fixes intended for pull requests, try the simplest adequate change first;
keep the diff focused, and write the pull request from the final diff with concrete behavior and the proof you ran. When it affects performance or can add cost, it shows what [the implementation-economy procedure](implementation-economy.md) lists for that. Do not run a formatter where the repository configures none, because it reflows every file and buries the change; match the surrounding style by hand.
