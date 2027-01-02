## Squash landing

Squash pull requests into the default branch unless the repository requires another strategy or the user picks one: `gh pr merge <n> --squash` (a bare `gh pr merge` can create a merge commit). A stack merged into an integration branch uses merge commits instead, because a squash there would put the earlier changes back into the next pull request's diff. Do not pass `--delete-branch` when other worktrees may hold the head branch; run `git push origin --delete <branch>` instead.

To integrate a task branch locally, use `git merge --squash` and commit with a message in the repository's convention, or fast-forward when the base has not moved. Never leave a "Merge branch" commit on the default branch, and do not also squash locally after a pull request merges.

When a review bot reviews pull requests, merge only after its check completes on the head and each finding is fixed or answered with a reason, with threads resolved. Read the review body too, because findings outside the diff arrive there. A skipped or cancelled review is not a completed one. Let an enabled review start by itself; do not comment or tag the bot to request one. The exception is the one command the review gate names after the bot itself says it did not review the head. When none starts, check the integration's status (a config file in the repository does not show that the bot is enabled). When a bot reports no quota or capacity, proceed on the bots that did review and record which one skipped and why.

During integration, never switch, reset or remove the session's own checkout: no `checkout` or `switch` to another ref, no `reset` or branch force-move, and no `worktree remove` on it. Updating the default branch it has checked out (`merge --squash`, or `merge --ff-only` to the fetched head after a remote merge) under the fast-forward conditions in § Landing is expected, and so is fast-forwarding the one other checkout that holds the default branch. Report one that cannot be fast-forwarded with its path and reason.

After the merge, fetch, then move the session's own checkout off the landed branch:

- When the tree is clean and the content is in the base (the pull request merged and its remote head is deleted, or the diff after a squash is empty), run `git switch <base>` once the local base is current; never merge, reset or stash. When another worktree has the base checked out, run `git switch --detach <remote>/<base>` and create or switch to a branch before any further commits.
- When an app manages the checkout, leave it for the app to retire and report it. It is not a blocker.
- When the tree is dirty, leave the checkout where it is and record the merged commit, the path and the blocker. The landing stands.

After each landing, update the task list and any active handoff with the commit, the verification result and the remaining work, then retire the task worktree and branch under § Cleanup. Stop earlier only when the user asks or integration is blocked, and report the exact blocker.
