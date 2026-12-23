---
description: Work is split across delegated workers and several agent hosts; worker reports, review standards and cleanup checks account for all of them.
after: Coordination and isolation
reference: ../references/multi-agent.md
core: true
---

## Working with other agents

- Give implementers the task, file boundaries, public APIs and constraints. Workers delegate further only when asked, and every brief says the worker never offers or asks the user. Never fork a reviewer or panel seat.
- Verify reports against evidence. A worker with a background job running is not done.
- Treat a finding as a claim: fix it, with the smallest change, when a reproduced failure or cited requirement confirms it (the reviewer's proposed remedy is a suggestion), and check the same pattern elsewhere in the task's scope. Answer the rest with the reason. A second review needs a named risk, with its scope and round limit recorded first, which later fixes do not reset; at the limit, ask the user.
- Before cleanup, verify that no session on any host, idle or resumable ones included, uses the path, an equivalent or child path, or the branch. Recheck right before deleting; skip scheduled cleanup when unsure.

Read [the agent-work procedure](../references/multi-agent.md) before delegating, reviewing, requesting a review, starting a change a model will review, or creating a task worktree or cleaning up any branch, directory or worktree.
