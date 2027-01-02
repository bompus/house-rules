---
name: hr-handoff
description: Create a resumable handoff when the user requests one, or when the enabled low-quota-handoff modifier calls for one. Do not invoke merely because a conversation is long.
argument-hint: "What will the next session be used for?"
disable-model-invocation: false
---

Write a handoff document so a fresh agent can continue this conversation without asking the user again or repeating work.

Save it at `handoffs/<project>/<session>.md` in your notes directory (§ Durable notes), or where the user says, never in a temporary folder or a task worktree. Reuse the file for updates. Check the saved file and report its absolute path.

Go through the whole conversation from the start and write down, in this order:

1. **Goal and next action.** What the user wants, and the one thing to do next.
2. **What the user said.** Each request, preference, limit, refusal and answer, close to their own words.
3. **Decisions.** What was chosen or rejected, and why.
4. **State.** What is done, pushed, installed or running, what is unverified, and any external action whose result is unknown. For repository work: checkout path, branch, last commit, unpushed or uncommitted work, and paths that belong to others.
5. **Open.** Every unfinished item, promise, question to the user and wait, each with its owner, its next step and what will wake the next session.
6. **What failed.** What was tried, what happened, and why.
7. **Exact details.** Names, numbers, dates, paths, links, commands and how to reach each machine or service.

State these exactly even when that makes the file long; shorten only your own reasoning. Leave out secrets and personal data.

If the user passed arguments, they say what the next session will focus on; write for that.

Then follow each row that applies, before you report:

| When                                                                                                                                                  | Read                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The `low-quota-handoff` rule called for this handoff                                                                                                  | [low-quota.md](references/low-quota.md), before you write: what to save first, what to record about the quota, and where to stop                                                  |
| Otherwise, when the work moves to another thread, or there is a plan, a ledger, an earlier handoff, repository work, or a wait or check still to come | [full-check.md](references/full-check.md): wake-ups, access, docs against code, and every open item accounted for                                                                 |
| The work moves to another thread                                                                                                                      | [moving-threads.md](references/moving-threads.md): scheduled tasks, watched pull requests and messages move with it, and the old copy is retired only after the receiver confirms |
| The new thread replaces this one                                                                                                                      | [successor-thread.md](references/successor-thread.md)                                                                                                                             |
| The user asks for a quota reading                                                                                                                     | [quota.md](references/quota.md)                                                                                                                                                   |

When the user asked to move to a new conversation, or a rule requires it, and the host can start one, start it with a short prompt that names the file and the next action. Otherwise end with that prompt in a code block. The prompt tells the next session to read the handoff in full and to re-read the repository's guidance (`AGENTS.md` and what it names, with `git log` on those paths), because the rules injected at its start are a snapshot.
