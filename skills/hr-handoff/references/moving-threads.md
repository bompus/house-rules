# Move work to another thread

Also move what the host binds to the outgoing thread, unless quota is low:

1. Inventory it: scheduled or recurring tasks, linked pull requests and PR
   watches, and any agent-mail or messaging registration and its subscriptions.
   Use the host's own list or status commands for each.
2. Move or record each item. Where the host lets the receiving thread bind it,
   the handoff names the exact call the receiver makes; some hosts let a thread
   bind a task only to itself, so the outgoing thread cannot move it. Otherwise
   record why it stays. Read each item back after the move; a move without a
   read-back is unfinished. Retire the outgoing copy of a task only after the
   receiver's read-back confirms its replacement, so the work neither runs twice nor is lost.
3. Follow any thread-switch checklist the owning repository or the user's
   guidance names, and list it in the handoff.
4. Keep the outgoing registration until the outgoing thread is archived or the
   user closes it, then retire it.
5. Give each bound item a row in the receipt, with owner, state and next action.

When the new thread replaces this one as its successor, also follow
[successor-thread.md](successor-thread.md) for when a replacement is
warranted, its safe boundary, the title, where the successor goes (project,
environment, pin) and retiring the outgoing thread (settle, then archive).

## The prompt

Write a prompt for the resuming agent. It must name the handoff's absolute path, tell the resuming session to read the handoff fully and re-read the repository's guidance before acting, and state the recorded next action plus any provider or host constraint the user gave. When the outgoing thread starts the successor, the prompt also says the successor archives the outgoing thread as successor-thread.md describes. Keep it under ten lines; the handoff carries the detail, the prompt only points at it.

Who starts the successor, and when the prompt goes to the user instead, is in
[successor-thread.md](successor-thread.md).
