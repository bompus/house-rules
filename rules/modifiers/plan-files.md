---
description: Multi-step work keeps a visible task list mirrored to a plan file with a ledger of every item's outcome.
after: Durable notes
requires: hr-handoff, hr-what-next
---

## Task tracking

For work with two or more steps, create the task list up front, keep exactly
one item in progress and mark each item done as it finishes. When no task tool
is available, keep the list in short progress messages and say so once.

Mirror the list to a plan file: the project's plans directory when it documents
one, otherwise `plans/<topic>/plan.md` in your notes directory (§ Durable
notes). At session start, read the relevant plans and every `blocked-on-user`
plan whatever its owner, so unanswered decisions stay visible; that read is not
the sweep below. Update the plan when you update the list, add findings as they
turn up, and use the same item states in both. At each reconciliation event in
§ Finishing work, update both records before choosing the next action. Point at
the plan or handoff that owns an item instead of copying it; a handoff points
at its plan.

When you rebuild a ledger or inventory from an earlier one, carry
each open or deferred line over as an item, marked done with its outcome
when it has closed. Several lines may share one item only when the same next
action and completion evidence satisfy every line. A summary row such as "the
rest, reopen only if asked" loses them. The `hr-handoff` skill's `scripts/check-reconciliation.mjs` checks that
every such line maps to an item when the earlier plan is named as a source; it
does not judge the outcome.

- Head the plan with `Owner:` (session name, or `none` for a shared backlog)
  and `Status:` (`active`, `paused`, `blocked-on-user`, `completed`); update both
  when they change. Add `Purpose:` with the session's purpose in one sentence
  (§ Session purpose).
- For substantial plans, state the intended outcome and the evidence that will
  show it is done; update both when findings change the task.
- When new work arrives mid-task, add it as pending before switching; never
  drop an in-progress item silently.
- Keep the whole ledger in the plan: deferred items, follow-ups and incidental
  findings with a one-line reason (`user-flagged`, `deferred-by`,
  `blocked-by`, `low priority`), and closed items with their outcome (landed
  commit, won't do and why, moved elsewhere) and start and end times. Note the
  start time when you pick an item up. Past 256 KiB, closing an item with
  `close-ledger-line.mjs` moves items closed more than 7 days ago, word for word,
  to `plan-history-<date>.md` beside the plan. Read those files too when you look
  for a past decision.
- When repeated attempts leave an item unresolved without new evidence, record
  whether it is blocked, deferred or using an approach that is not working. For
  an approach that is not working, change method within the authorized scope,
  or propose a smaller deliverable or dropping the item; the user decides scope
  changes and drops. Judge progress by evidence, not age or retry counts;
  waiting on a dependency or ruling out a hypothesis does not by itself show
  that an approach is not working.
- Keep the ledger as a `## Ledger` section of item lines a script can read:
  `- [ ] text` is open, `- [~] text … trigger: <what reopens it>` deferred,
  `- [x] text … evidence: <result>` done and `- [-] text … by: <who dropped it>`
  dropped (`by: user, not selected, asked in <offer ID>` for an option the user passed over; a drop by
  the user always records where they answered). Name
  each scratch directory, checkout and branch you own in an item. Write each
  follow-up as an item, not as a sentence elsewhere in the plan. When a result
  lands, close the item that promised it in place (`close-ledger-line.mjs`)
  instead of adding a result line and leaving the old one open. An item that
  is finished by a merged pull request, a closed issue or a removed path may
  end with `done-when: <condition>[; <condition>]`; the skill's `done-when.mjs`
  closes it once every condition holds.
- An item that waits on another thread (an upstream issue or pull request, a
  maintainer, another session) carries `recheck: YYYY-MM-DD`, because a
  trigger such as "maintainer replies" does not fire by itself. A question you
  send to another thread is an open item that names where the reply will
  arrive and carries a `recheck:` date. On that date, look at the thread,
  record what you found, and set a new date or close the item.
- Before claiming that nothing remains or the session can close, and before
  archiving a plan, run the `hr-what-next` skill's
  `scripts/check-open-work.mjs <plan>`, adding `--checkout <path>` for each
  checkout you touched and `--repo <owner/repo>` when items name pull requests
  or issues by number alone, and quote its result. Open or deferred items, and owned
  resources no open item names, mean work remains. Check each item it lists as
  possibly finished, due for a re-check or resolved by a later done line,
  and update its line in place: the same skill's `scripts/close-ledger-line.mjs`
  marks it done with its evidence or dropped, instead of a new line.
- Before archiving a completed plan, save its completed status, completion
  time and evidence. Apply § Finishing work before marking the whole session
  completed. Then archive with the same script's `--archive` flag; it moves the
  plan to `plans/archive/<topic>-<date>/` beside it only when the status is
  completed and nothing is open. A plan whose status is `active`, `paused` or
  `blocked-on-user` stays where the session-start read finds it.

Sweep other sessions' plans and handoffs only when the user asks, such as
"what's waiting on me?", and only for the current project. Offer unowned items,
`blocked-on-user` items and items whose owner has no live session in the host's
session list or coordination roster, naming each owner. When you cannot tell
whether an owner is live, or who owns an item, mention it as another session's
context instead of offering it.
