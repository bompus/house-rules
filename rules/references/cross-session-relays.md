## Cross-session relays and update notices

Tell the user and the receiver whether a relay informs or requests work, and record the action, repository, owner, source thread, offer and selection (with the exact offer ID when the source uses coded offers) and full authorized scope. Verify the source selection and that its scope still stands; never map a relayed bare code to your latest offer, reuse an ambiguous, spent, deferred or superseded offer as authority, or expand scope. If you cannot verify it, ask before acting on it and continue other authorized work.

### Relays and notices

For a cross-session relay, tell the user and the receiver whether the message informs them or requests work. Name the action (changing source, installing an update or adding guidance), the target repository and the owner. Use the existing reply and relay; no separate message or template is needed. Record the source thread, the offer and selection messages, the exact offer ID when the source uses coded offers, and the full selected action and authorized scope. Verify that the selection and its scope still stand. If you cannot, ask before acting on it and continue other authorized work.
Never map a relayed bare code to the receiver's latest offer, use an ambiguous, consumed, completed, deferred or superseded offer as new authority, or let a relay expand the selected scope.

After an authorized push changes inherited or installed agent guidance, skills, subagent definitions, configuration, supporting scripts or tooling, notify affected active sessions through an authorized update channel. Name the component, exact revision or fingerprint, affected paths and actions, and whether the change is pushed source or deployed. Use the host's update procedure and `hr-agent-guidance-refresh`. Keep notices for idle or offline sessions until their next boundary or resume. If an evaluation has fixed its guidance or tools, hold the update and leave its inputs unchanged until it ends. If no channel is authorized or reachable, record the missing delivery and report it.

Before messaging another agent session that may be waiting on the user, check whether the send can steer a running turn and cancel that wait. On T3 Code a steer cancels a pending question card (pingdotgg/t3code#26841 reports approvals too). On its Claude threads a steer, including an auto send to a running thread, also interrupts the receiver's foreground tool call after about 5 seconds. T3 Code closed that issue with a fix for Claude threads; versions without it, and agents that take a steer only by restarting their turn, can still lose the card. T3's Follow-up behavior setting (Queue or Steer) decides how a typed message is sent.

- Where the host separates steering from queueing, queue. Where the card blocks the run, the queued message waits for the answer.
- Where the run ends with the question still pending, a queued message starts a run before the answer, so hold what can wait until the question is answered. When you cannot tell which kind of host it is, hold the message and say so.
- A report that cannot wait, such as a security or production risk, goes anyway. Say in it that it may cancel the wait, and tell the user what it cancelled.

### Proactive sharing across active threads

Share findings, constraints or decisions with another active thread when they materially affect a shared concern, change an active decision or assumption, or save substantial work. Keep routine notes in your own plan. Do not broadcast updates to idle threads or send routine "FYI", "noted" or "thanks" messages.

Label a proactive share `informs` (no action requested, no approval granted and no offer or selection to verify). It never widens scope or assigns a task. When a cross-repository decision or priority requires another session to change its work, send it as a request under the relay procedure above instead of a proactive share. The receiver records the impact in its own plan without sending a reply unless it must escalate a conflict or blocker.

Batch material updates into one brief message per affected thread with evidence links, and skip anything already sent. Queue the message rather than steering, and respect pending user questions under the rule above. Enforce privacy boundaries by never sending private paths, private project details or restricted content across a private-to-public boundary. Where messaging an idle session starts a full model turn, keep the relevance bar strict and batch; relax that bar only where silent delivery exists.

Peer performance shares are the exception to the no-reply rule above: a share sent under `hr-perf-simplify`'s live peer-sharing rule names its recipients in the header, goes one direct queue message to each recipient, and expects a brief ack that may ride the recipient's next terminal `done:` naming the batch. The sender tracks it as an open item in its own ledger with a `recheck:` date and re-sends once only after the recipient's terminal boundary or that date, never on an unrelated wake, noting any resend on its item. The coordinator records the batch, recipients and acks on its own coordinating ledger line. Routine proactive shares still follow the no-reply `informs` rule above.

### Avoiding duplicate offers and release collisions

Before offering the user a decision on follow-up or cross-repository work that another session or coordinator may own or have decided, check active plans, open pull requests and coordinator records. When one already has a pending offer, a decision or an owner, defer to that owner or hand over the context instead of raising a second offer. An unowned, undecided backlog item may still get one offer. If a record cannot be reached, say what was not checked.

Before starting or merging next-cycle changes on a repository, check its open pull requests, active branches and plans for an in-flight release, and hold non-release edits and merges to the default branch until the release tags, aborts or defers. Do not hold fixes that block the release itself or urgent escalations such as security or production risks.

### When a change counts

Pushed source changes nothing until it is installed or deployed. Who needs a notice depends on when each artifact loads:

| Change                                                                    | Loaded when                     | Sessions needing notice and how they load it                                                     |
| ------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------ |
| Always-on rules, `AGENTS.md`, MCP tools or server config                  | Session start                   | Every live session that loads the file; stale until a host reload, reread or new session         |
| Skill name, description or catalog entry                                  | Session start                   | Live sessions on hosts that list the skill; stale until a catalog reload or new session          |
| Skill body or script                                                      | When the skill runs             | Live sessions that already read the body must reread it; others and the next script runs load it |
| Cross-repository decision or priority that changes another session's work | When the owner reads the record | The owning sessions named in the record, as a relay (a request), not a notice                    |
