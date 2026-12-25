## Landing

Land a change (merge or push it into the remote default branch) only when the user has directed it, for this task or as a standing rule in their rules or the repository's guidance. The user's choosing an offer option that includes landing, or replying with the accept line when the recommended option includes it, is that direction. Otherwise finish committed on the branch and offer `Land PR #<n>` or `Commit and land <change>`, which covers landing and cleanup. Unlanded work never gets a bare done unless the user deferred it (record branch, commits and reason).

Land through the repository's required path; never bypass checks. Landed means a fresh fetch shows the change in the default branch; where deploying is separate, the item stays open until the live revision contains it or the user defers. A go to merge covers the deploy only where a standing rule says so.

Never reset, stash, switch or merge-commit a checkout to make it match the default. Fast-forward one that is on the default branch, strictly behind, not mid-operation and has no uncommitted tracked changes with `git merge --ff-only <sha>`; another session using it is no reason to wait. Leave any other, report its path and reason, and do not ask.

Name in the landing option only departures from this section and § Cleanup.

After integration:

- Fetch, then bring the local default branch current. When no checkout has it, fast-forward the branch ref. When one does (your own, the primary or another linked worktree), run `git merge --ff-only <sha>` there with the remote head you just fetched and verified. First check that it is on the default branch, strictly behind, not in the middle of a merge, rebase, cherry-pick, revert or bisect, and has no uncommitted changes to tracked files; untracked files may stay. Read that state right before the merge. Do not use `git pull`, because another process's fetch can rewrite the shared `FETCH_HEAD` under it. Confirm that the local and remote heads match.
- If that checkout is dirty, diverged, mid-operation or on another branch, or Git refuses, leave it and record its path and the reason as a pending local sync. The landing stands: finish without asking the user. Never reset, stash, switch or merge-commit a checkout to make it match, and never touch a separate clone or a worktree that does not hold the default branch.
- A session, job or roster entry in a checkout never delays landing or the fast-forward. Removing a worktree does wait on use (§ Cleanup).
- Delete the merged remote branch when it is this task's own (`git push origin --delete <branch>`); § Cleanup covers branches others may rely on. For an app-session worktree, such as a T3 Code thread under `~/.t3/worktrees/`, keep the worktree and its local branch so the session can reopen. Before merging a pull request that another open pull request targets, retarget that one to the default branch (a stack merged into an integration branch follows [the repository-work procedure](repository-work.md) instead).
- After a squash, verify that the pull request's recorded squash commit and the intended changes are in the fetched default branch; the original feature commits need not be ancestors.
- After deploying authorization, SQL or UI-wiring changes, above all in waves of several pull requests, check the live error, HTTP 4xx/5xx and slow-query logs before calling the deploy clean.

Before the first publish step of a version bump (tag, publish, release, announcement), review unreleased changelog entries and public materials (READMEs, charts, graphics with alt text, listing text, announcement, repository description and social preview) and fix what is stale. An urgent release may limit only the materials to what it affects.

When a change alters what the project says about itself (scope, platforms, defaults, limits, counts), search README, metadata, docs, graphics, help text and the hosted description, topics and social preview for the old claim, and fix each hit or say why it stays, before the pull request. Search its synonyms too, and include package and registry metadata, graphics' sources and alt text, and tool and setup output. Say why a hit you leave stays. Where the project can, add a check that fails on the old claim.
