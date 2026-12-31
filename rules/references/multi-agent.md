## Working with other agents

A worker's report that leaves items open without naming a blocker is a
checkpoint, not completion: send it back naming them, and after two or three
continuations review the work yourself. A worker with a background command or
subagent still running is not done. A wait on a worker that times out is not a
finished run: follow the tool's next step or wait again, and never act as if the
worker had finished (a timeout does not stop it). Take its elapsed time from the
host's durations or timestamps, not from its report. When wall-clock time matters,
give a budget and restate the elapsed time in each follow-up, or say that an
earlier correct result beats a later one; budgets are advisory, hard timeouts
are not.

Reuse workers for related follow-ups: once you have confirmed a review's
findings, send them to the worker that wrote the code, in one message with the
cause of each and a test to add, and read the result. Do independent work while
they run instead of polling, and keep workers from delegating further unless
asked; a fork is no exception.

Brief a fresh worker by default: its brief is its only context, so state the
goal, the files and what is ruled out, and that it never offers or asks the user
anything (§ End of every reply): it returns any choice, with options and a
recommendation, in its final report, and you decide or ask the user. Write
constraints as limits or prohibitions, never as extra features to add. Where the host offers a fork (a worker
that inherits the whole conversation), use one only when the task depends on so
many decisions from the conversation that a brief would be long or lose them;
a fork costs more context and time than a brief. Never fork a reviewer or panel
seat: it inherits the author's reasoning, so it is not independent.

Briefing implementation of a new parser, hot loop, query or filter path, or
bulk ingest or export also states its ceiling-first constraints: zero-copy
borrowed slices, streaming bounded memory, reusable scratch, and a
realistic-scale release benchmark before the first pull request. A worker
that finds a concrete correctness, API or complexity trade-off against them
surfaces it in its report instead of silently shipping a slower first
version.

A brief or plan you hand to another agent to carry out in a Git repository also
states the commit it was written against (short SHA and date). The executor first
runs, from the repository root, `git diff --stat <sha> -- <in-scope paths>` (it
compares the working tree with that commit, so uncommitted edits to tracked files
show) and `git status --short -- <in-scope paths>` (untracked files). If either
shows a change, or the SHA does not resolve, it reports the changed paths before
acting on them, instead of working from a stale plan. The brief names its "if X,
stop and report" cases as a list, for example: a file in scope no longer matches
the excerpt, a premise in the brief is false, a step's check fails twice, a needed
change falls outside the listed scope. That list is the fuller form of the stop
condition in a task prompt (see "Ask for a bounded result" below). Quote code in
a brief or plan only from files you opened yourself.

Split standards by where they are enforced. Give implementers the task, file
boundaries, public APIs and load-bearing architectural constraints, even ones
no tool can check. Keep style and judgment calls for the review pass, where the
reviewer reads the applicable guidance itself; a convention that does not fit
one line with a yes/no test is taste and reviewer-only. What a formatter,
linter, type check or automated gate can enforce belongs in tooling for both,
never in prose for either. When no second reviewer runs, the user's direction
is the only judgment backstop; say so instead of assuming review happened.
Asking an advisor model is not a second review.

The rule to search the whole repository yourself before building on a worker's
claim extends to each location a finding rests on: before a helper's finding reaches
the user or a plan, open the cited file and line yourself and confirm them. A
helper's line numbers and attributions are leads, not facts. Expect three
failures: a by-design behavior reported as a bug, a real finding at the wrong
file or line, and one finding from two helpers. Downgrade, correct or drop each.

After a model review, treat each finding as a claim. Fix it when a reproduced
failure (a test that fails before the fix, where one fits) or a cited
requirement confirms it, with the smallest change that clears it; a reviewer's
proposed remedy is a suggestion. Answer an unconfirmed finding with the reason.
Run the relevant checks. A fix that changes code logic permits a follow-up
review; it does not require one.
Code logic includes control flow, data handling, interfaces, queries and values
a program reads. Request a follow-up only for a named remaining risk that
local checks cannot resolve. Batch known fixes first, then focus the review on
changed logic and unresolved findings. Never restart a whole-change review
solely because a fix changed logic.

When a confirmed finding marks one case of a pattern (a late poll, a second
account, a boundary value), fix the class, not the instance: list the other cases of
that pattern within the task's scope as a table of inputs and expected results,
check each, and fix the ones that fail in the same round of fixes. A case outside the
task is handled as § Session purpose says: parked unless it blocks the task. One case per review round turns one defect into
a chain of rounds.

Before a follow-up, record its scope and round limit in the plan. A further
logic fix does not reset that limit. When the limit is reached, report any
remaining blocker and get the user's direction before another model round.
Fixes that touch only docs, comments, changelog text or tests ship on local
checks. The pull request body names the findings fixed and says when no
further round ran. Required repository checks and review gates still apply.

Cut review rounds before they start; none of this skips a required round or a
repository's review gate, and a change that gets no model review needs none of
it. A user's configured panel size and reduction policy come first; the rest
applies where they are silent. For a change you are about to write that will
get a model review, write its contract before the code, in the plan (copy it
into the pull request body when you open one): what it must do, what it must
not change, and the residuals you accept (known gaps you will not close, each
with its reason). Have a reviewer read that contract once before you build;
when no separate reviewer can run, keep the contract in the plan and skip that
read. Reviewing a change that already exists starts from the contract you can
find, and says when none exists.

Run the first review as one wide pass: two or three reviewers of different
model families in parallel in the same round, the author's family excluded, not
one reviewer per round in series; where a host or resource limit prevents
parallel runs, run them in sequence within the same round. When fewer than two
other families are available, run the ones that are and name the families that
were not. When none is, use a fresh-context reviewer, or review a small scope
locally, as `hr-code-review` says, and say which you did.

Give every later-round reviewer, a review bot included, the accepted-residuals
list from the first round and the findings already answered, so it does not
report them again: in the plan or the review brief until a pull request
exists, then in the pull request body before a bot reviews it. An answer that
still holds suppresses the repeat; a reviewer who finds evidence that an answer
is wrong reports it, and a confirmed blocker counts whether or not it was
reported before. Before building across repositories, check the scope against
the question that was asked: that the change answers it, and that each
repository named needs the change.

Before cleaning up a branch, directory or worktree by hand or on a schedule,
check that no session of any installed agent host uses it: session records and
workspace or branch associations as well as processes, including idle, paused,
disconnected and resumable sessions. Resolve equivalent paths and check
sessions in child directories before removing a parent. Recheck right before
deleting; scheduled cleanup skips what it could not verify. When you finish,
remove your own released scratch, worktrees and branches as § Cleanup says, and
offer an app-managed session's branch to its owner for deletion, unless the
session is still on it. Before creating a task worktree, check the
repository's worktree list and report unexplained leftovers; `git worktree
prune --dry-run` shows stale registrations.

Bind a chosen model effort explicitly through the live host's advertised
control, for a session, a panel seat, a subagent, a reviewer or a benchmark
arm. Verify the effective settings; a model suffix, catalog entry or
requested value is not an effective-effort receipt. Fail closed if the route
cannot honor the choice. Preserve frozen comparison inputs and historical
runs; record a new cohort for any newly selected effort instead of relabeling
prior results.

A sender that keeps follow-through until a handoff is accepted records it in
its plan's Ledger, never only as a note: recipient, the work id the acceptance
must name, and a near `recheck:` date, so open-work checks surface it when
overdue. The acceptance names that work id. An acceptance in the sender's
thread is work for whoever receives it, not a notification: before other work
or any handback, verify the receiver's canonical record and close the sender's
Ledger item in place with a pointer to it. Delivery of the handoff or acceptance
is not that recording, and the task is not finished while the item is open.
Recording acceptance retires only the sender's tracking item: it authorizes no
recipient operation, replay of a completed effect, or waiver of access,
attempt, publication or frozen-evaluation limits; an unknown external outcome
still needs verification before repetition.

Where a host (such as Codex) exposes no named file tool, references to Read,
Grep, Glob, Edit, Write and WebFetch describe operations: `rg` for content
search, `rg --files` for file discovery, bounded `sed -n` reads for source
regions, `apply_patch` for edits and new files, and the available web tool for
fetching. This permits those read-only shell reads despite a general
prohibition on shell reads, never a shell write; path-triggered rules, re-reads
before edits, scope restrictions and hook protections still apply.

On a host whose delegated tasks run through T3 Code (`delegate_task`), the T3 section below covers telling working from waiting or stuck.

### Reading a T3 delegated task's progress

How a parent thread tells whether a task from `delegate_task` is working, waiting
or stuck. Two events wake the parent: the task finishing, and a question
pending in the child (`hasPendingQuestion`), which also ends a `mode=wait` call
early. A brief forbids a child to ask the user, so a pending question means the
brief lacked that rule or the child broke it.
An approval request does not send an asynchronous wake. A blocking `mode=wait`
returns `pendingApproval` on servers with pingdotgg/t3code #20037. Read the
fresh request in the child; that result grants no authority to approve it.
Field names below were read from live `t3_thread_read` output; the stall rule is
a heuristic, not a T3 contract.

#### Discovering and configuring T3 delegates

Call `orchestrator_capabilities` before choosing a T3 delegation route. Its
default response is a shortlist, not the complete catalog: when `omittedModels`
is nonzero or the requested model is absent, pass `search` with its name before
declaring it unavailable (confirm the tool schema advertises `search` first).
Catalog availability does not prove quota, inference success, effective settings
or instruction loading.

For same-provider work, use native subagent tools when they support the chosen
model and no model options are requested or inherited. When keeping the parent
provider and model with nonempty `inheritedOptions`, use `delegate_task` so
those settings reach the child; otherwise pass the discovered
`providerInstanceId`, `model` and provider-specific effort option
(`reasoningEffort`, `effort`, `thought_level`) in `target` and verify effective
settings instead of assuming an installed reviewer pin binds the child.

Pass `isolation: "worktree"` for a child that edits files (branches from the
parent's last local commit without copying uncommitted edits; without it the
child shares the parent's checkout). `delegate_task` has no read-only mode, so
for read-only assignments state in the brief to return text and write no files;
for authorized implementation in an isolated worktree, state the permitted write
scope explicitly.

#### When the task is over

`task_status(taskId)` is the end of the task. Its `workState` is `working`,
`waiting_for_children` or `result_available`; a completed turn with live nested
work is not a finished task. `summary` is the final result, including a provider
error on failure; after a usage limit the child can still start again (see "A
child that failed on a usage limit" below). `hasPendingChildRuns` reports later
queued or running turns in the backing thread. Completion also wakes the parent,
so end the turn instead of polling. `t3_thread_wait` reports run status only and
waiting does not acknowledge the result.

Do not start a persistent recursive filesystem-polling `monitor` to wait for
work owned by another T3 thread. Before ending the turn, confirm a wake is
actually arranged: a `delegate_task` completion event, a coordinator relay, or
the owning thread briefed to `t3_thread_send` this thread on completion. When
none is arranged, arrange one first; only when that is not possible, use a
narrow non-recursive watch on the specific completion marker or manifest, or a
bounded recheck as `plan-files.md` describes for a wait on another thread —
never a recursive watch over a directory where intermediate or scratch files
are written. The same scoping applies when a `monitor` watches an external
local process that has no T3 thread (a build, render or downloader) or a log
file for the Monitor in "A child that finished but still shows running" below:
watch only the specific completion marker, manifest or filtered event line, so
routine progress writes do not trigger repeated empty wakes.

On servers with pingdotgg/t3code #15622, `t3_thread_wait` and `delegate_task`
`mode=wait` stop observing after 30 seconds by default and at most 45 (the tool
description states the limit); a timed-out wait returns the handles and the
child keeps running, so finish any independent work first, then end the turn
when the result names a `next` step and otherwise call the same wait again, and
read `task_status` before treating the task as over.

On servers with pingdotgg/t3code #22709, completion is checked again when a
child's background work or nested delegates settle. A run ending before that
work finishes is expected; wait for the task result. The built-in Grok ACP
adapter also recognizes completed background command output and successful
kill results, so those commands no longer leave a finished task running.

#### Do not launch a child that can wait for approval

An async child runs in a hidden thread. In `approval-required` mode its first
tool prompt waits for a click nobody sees: the parent shows `running`, the child
shows `status: running` with `pendingRequestCount` above zero, and nothing moves.
Two research advisors sat that way for about two hours before the user asked
for progress.

- Leave `runtimeMode` unset (inherit) on `delegate_task`; never pass
  `approval-required` for a background child. Inherit only helps when your own
  mode does not require approval: check it first, and when your own mode is
  `approval-required`, do not launch a hidden async child at all, because it
  inherits the blocking mode. Use a visible route the user already authorized,
  or ask. Keep a child read-only by saying so
  in its task prompt and naming the one folder it may write, not by choosing a
  mode that blocks it.
- Ask for a bounded result: name what the report must contain and the stop
  cases as a list in the prompt. Give no word limit; a model that follows limits
  closely meets one by dropping findings.
- Check once about two minutes after launching: a header-only read of the child
  (`t3_thread_read` with `limit: 1`, `maxCharsPerItem: 1`, `runLimit: 1`) must show
  `pendingRequestCount` 0 and an `updatedAt` after the start. A count above zero
  is not by itself a blockage: read the pending requests first (see
  `pendingRequestCount` below) and handle a question by deciding it or asking the
  user, then answering it in the child, instead of interrupting; fix the brief.
  At this check, cancel with `task_cancel` only when the child waits
  on an approval nobody will see, or the stall check under "Is it stuck?"
  (pending requests, then the newest activity) confirms nothing is moving
  (reserve `t3_thread_interrupt` for top-level threads, never a delegated child
  thread).
  Say so to the user and relaunch only after fixing the cause. Do not poll beyond this check while
  completion wakes the parent; the cases below that never send that wake get
  bounded follow-up checks instead.
- Tell the user within the same reply when a child is stuck. Never wait for
  them to ask.

#### While it runs

Read the child's `childThreadId` with `t3_thread_read`. Every read returns the
thread header, so a header-only read is `limit: 1`, `maxCharsPerItem: 1`,
`runLimit: 1`. T3 builds differ in what a read does by default (pingdotgg/t3code
#33428): with no `afterPosition` one returns the oldest items first and another the
newest first, and their `limit` and `maxCharsPerItem` defaults differ. Read items with
`view=activity` and state `afterPosition` (`-1` to start from position 0; `0` omits
position 0), `limit` and `maxCharsPerItem` in every call; a full read of a long thread is very large.

When a top-level thread shows queued runs and no progress, compare `activeRunId`
with `latestRunId` before sending another message. An `activeRunId` older than
`latestRunId` whose work was already delivered is a stale pointer that steers
new messages into the old run; clear it with `t3_thread_interrupt` on that exact
run so the queue drains (never call `t3_thread_interrupt` on a delegated child
thread; use `task_cancel` for delegates).

Call `t3_background_wait` only with the task ID of a background command this
session started that is still running. After a T3 server restart those tasks are
cancelled and their IDs match nothing; treat `invalid_request` from an unmatched
ID as nothing to wait on, check whether an unsafe-to-repeat external action
already completed (§ Durable notes) before re-running the command, and restart
only commands that are safe to repeat.

The newest item is the one with the highest `position`. To read the end of a thread,
take `itemCount` N from the header and read from `afterPosition` max(-1, N minus 60) with
`limit` 30, following `nextPosition` while `hasMore` is true. A check for background
work reads back (from `afterPosition` max(-1, N minus 120), then max(-1, N minus 240) and so
on; stop when the start reaches -1) until an item is older than the current run's `startedAt`, because a command started early can still be running. The
thread header carries:

- `status` and `activeRunId`: whether a run is in progress.
- `updatedAt`: the latest change to the thread; each activity item has its own.
- `recentRuns`: each run's status, `startedAt` and `completedAt`.
- `pendingRequestCount`: the child is waiting on a request, not working. The
  count includes approval requests as well as user questions. Read user questions
  with `t3_pending_request` with `action: 'list'`; approval requests are not listed there, so a
  count above zero with an empty list means the child waits for an approval click
  in its own thread.

#### Is it stuck?

A running child whose `updatedAt` has not moved for a window you choose may be
stalled. No threshold is documented. A model can reason silently for minutes, so
a quiet interval alone is not failure: check `pendingRequestCount` first, then
read the newest activity item (the end of the thread, as under "While it runs"),
then decide whether to wait or `task_cancel`.
`task_cancel` also stops queued turns in the backing thread. From nightly 3373
(pingdotgg/t3code #21487) it removes the task's own queued run even while the
thread's queue is held, leaves other queued work in place, and the parent task
cards stop showing a stale status. Older servers left the held run queued.
With pingdotgg/t3code #22653, Stop also clears stuck parent task cards even
when the child is busy or its bound run has already finished. Cancelling can
stop work still running in the child; read its current activity first.

#### A child that failed on a usage limit

It may not be over. When T3's `autoResumeLimitedThreads` setting is on (it is off
by default), T3 sends the child "Continue where you left off." once the limit
resets, which can be days later. The child then works on the code as it is by
that time and uses the new quota, while its parent was only told that it failed.
When you replace such a child or no longer need its result, `task_cancel` it,
although it already shows as failed: that stops the restart, and the call still
returns `failed`. Archiving its thread stops it too.

#### A child that finished but still shows running

A Cursor child can post its full answer and stay
`running`. T3 closes a Cursor run only when the SDK's `run.wait()` resolves; there
is no idle timeout. A Grok seat's SDK `turn-ended` event fired and T3 never
logged a run completion. That observation is about the Cursor SDK,
not the built-in Grok ACP adapter fixed by #22709. The same PR fixes the
background-work settlement case reported in #17512; neither change establishes
that the Cursor SDK now ends these runs. Check the current issue status before
filing a report; #17565 was closed as not planned because it is the Cursor SDK's
behavior.

- End every brief for a panel seat with a fixed last line, such as
  `END-OF-REPORT`, and say it is the last thing the seat writes.
- Keep the `taskId` and the `childThreadId`. Read the child as
  under "While it runs" (an explicit `afterPosition`, `limit` and `maxCharsPerItem`,
  the last large enough for the report), and `itemId` for the rest of a longer answer.
- Rules of thumb, not T3 contract. Because these children send no completion
  wake, bounded follow-up reads replace it: check at the intervals the task's
  expected duration suggests, not continuously. A reasoning or tool item under
  about 3 minutes old means it is working. An assistant message ending in the
  sentinel that is over 2 minutes old with the run still `running` means it
  finished, but only when the message belongs to the current run and no
  background command or subagent of that run is still running: check the
  message against the active run's identity or `startedAt`, ignore sentinel
  messages from earlier runs in the same thread, which a follow-up in that
  thread leaves behind, and check the run's activity for live background
  work (read back to the run's start, as under "While it runs"). Read the answer first; while background work runs, wait for it
  instead of cancelling, then `task_cancel`. Any item over 10 minutes
  old without the sentinel is only a trigger to investigate, as above: a long
  command can run quietly for longer than that. Cancel after confirming a
  stall, or at a timeout selected for the task in advance, not on age alone.
- Cancelling shows the task as cancelled or interrupted, not `result_available`.
  Take the result from the end of the thread, read as under "While it runs".
  (Historically, `t3_thread_interrupt` closed such a child in about 10 seconds,
  the SDK's interrupt timeout; use `task_cancel` for delegated children instead.)
- A finish signal without the sentinel: T3 writes the SDK's `turn-ended` update to the child's
  provider log, `<T3 home>/userdata/logs/provider/events.thread-delegated-task-command-3amcp-3a<mcp-id>*.log`
  (T3 home is `$T3CODE_HOME`, `$HOME/.t3` when it is unset, so a Monitor started without T3's
  `T3CODE_HOME` watches `$HOME/.t3` and stays silent when T3 runs elsewhere; the command needs
  `T3CODE_HOME` to be an absolute path with no surrounding whitespace, because T3 also accepts a padded
  or `~`-prefixed value, which the shell does not resolve; `<mcp-id>` is the text between `command%3Amcp%3A` and
  `%3Adelegate-task` in the child's thread id). The file name is cut short and shared by all of one
  session's delegated tasks, and the file does not exist until the first event, so a Monitor waits for it
  and then reads from the start while following, in one operation, so an event written before the
  Monitor attached is not lost, and filters on the task id with its boundary and the update type (the
  directory is quoted and expanded by the shell, not `~`, which the shell does not expand inside quotes;
  `G` is the file-name glob alone, with no directory part, so a T3 home containing a space cannot split
  it):
  `cd "${T3CODE_HOME:-$HOME/.t3}/userdata/logs/provider" || exit 1; shopt -u nullglob 2>/dev/null || :; G='events.thread-delegated-task-command-3amcp-3a<mcp-id>*.log'; until ls $G >/dev/null 2>&1; do sleep 2; done; tail -n +1 -F $G | grep --line-buffered 'delegate-task%253A<task>:.*"update":{"type":"turn-ended"'`.
  `shopt -u nullglob` keeps a shell that sets that option from dropping the unmatched `$G`, which would
  make `ls` list the directory and `tail -F` follow nothing; `sh` has no `shopt`, so its error is hidden and its status ignored (`|| :`, for `sh -e`).
  The `:` after the task id ends it (ids can share a prefix), and `"update":{"type":"turn-ended"`
  keeps a tool result that merely contains the words from matching. Nothing may follow `grep` in the
  pipe: `cut` and `head` buffer when output is not a terminal and hold the signal back (a Monitor with
  a `cut` after the `grep` stayed silent through a finished review). Re-arming after the Monitor
  expires is the same command. Reading from the start replays older events, and a follow-up in the same
  child thread leaves earlier `turn-ended` lines in the file: each line starts with its UTC timestamp, so
  ignore any line older than the current run's `startedAt` (from the header of `t3_thread_read`). The line is a prompt to
  inspect, not the end of the task: read the end of the thread (as under "While it runs"), confirm the last assistant item belongs to the
  current run and is the report, and that no background command, nested delegate or queued turn of the
  run is still working (read back to the run's start), then `task_cancel`. The `turn-ended` time minus the run's start is the model
  turn's duration; a review that waits on background or delegated work is complete only when the last
  of that work settles, so time it to that moment.
- Measured once: `run.completed` reached the log exactly 8 h 00 min after `turn-ended` (06:45:28.009Z,
  14:45:27.591Z) with nothing from the adapter in between; the full result had been streamed before
  `turn-ended`. Whether the Cursor agent keeps working after `turn-ended` is otherwise unverified.
  The issue, pingdotgg/t3code#28444, was closed after Cursor SDK updates that might fix it, and the proposed
  fix pingdotgg/t3code#27185 was closed unmerged. Whether the hang still happens is not verified.

Do not start another independent review round by sending a message to `childThreadId`; start a
new `delegate_task` with the full brief. A follow-up that needs the same child's conversation is
the exception: send it with `t3_thread_send` on `childThreadId`.

#### T3 browser, pull-request and schedule quirks

- `preview_snapshot` with `save=true` writes the screenshot to disk and returns
  `screenshotPath`; embed that path as an image in the reply so the user sees it.
- T3 stops refreshing a thread's linked pull requests once the thread settles,
  so an open status shown on a settled thread may be stale; confirm live state
  (`gh pr view <n> -R <owner/repo> --json state`) before acting on it.
- A scheduled task stores the creating thread's model and `schedule_task`
  updates accept and ignore `modelSelection`. Create a task only from a thread
  already on the intended model (confirmed with `t3_thread_configure` without
  `modelSelection`), and change an existing task's stored model via Settings or
  `scheduledTasks.upsert`.
