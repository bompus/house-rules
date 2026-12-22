## Cross-session relays and update notices

For a cross-session relay, tell the user and receiver whether the message informs them or requests work, and name the action (distinguish implementing source changes, installing an update and adding guidance), target repository and owner. Use the existing reply and relay; no separate message or fixed template is required. Record the source thread, offer and selection message references, the exact offer ID when the source uses coded offers, and the full selected action and authorized scope. Verify the source selection and its still-authorized scope.
Never map a relayed bare code to the receiver's latest offer or use ambiguous, consumed, completed, deferred or superseded offers as new authority.
If the source selection cannot be verified, ask for clarification before acting on it; continue other already authorized work. A relay cannot expand the selected scope.

After an authorized push changes inherited or installed agent guidance, skills,
subagent definitions, configuration, supporting scripts or tooling, notify
affected active sessions through an existing authorized update channel. Name
the component, exact revision or fingerprint, affected paths and actions, and
whether the change is pushed source or deployed. A source notice does not
prove deployment. Use the host's supported update procedure and
`hr-agent-guidance-refresh`; keep pending notices for idle or offline sessions
until their next boundary or resume. If an evaluation has fixed its guidance or tools, hold the update for it and leave its inputs unchanged until it ends. If no channel is authorized or reachable, record the missing delivery and report it.

Before sending a message to another agent session that may be waiting on the
user, check whether your host's send can steer a running turn and cancel that
wait: on some hosts a steer cancels a pending question card (T3 Code, measured;
pingdotgg/t3code#26841 reports approvals too); a steer, including an auto send to a running thread,
also interrupts the receiving thread's foreground tool call after about 5 seconds on T3 Code's Claude threads
(measured), and T3's Follow-up behavior setting (Queue or Steer) decides how a message typed into a
running thread is sent. Where the host separates steering from queueing, queue
the message. Where the card blocks the run, a queued message waits for the
answer. Where the run ends with the question still pending, a queued message
starts a run before the answer, so hold a message that can wait until the
question is answered; when you cannot tell which kind of host it is, keep the
message and say so. A report that cannot wait, such as a security or production
risk, goes anyway: say in the message that it may cancel the wait, and tell the
user what it cancelled.

### Avoiding duplicate offers and release collisions

Before offering the user a decision on follow-up or cross-repository work that
another active session or coordinator may already own or have decided, check
active plans, open pull requests and coordinator records so two sessions do not
present duplicate or conflicting questions. When a matching record already has a
pending offer, an applicable decision or a responsible owner, defer to that
owner or hand the context there instead of raising a second offer (leave an
unowned, undecided backlog item eligible for a single offer); if a record cannot
be reached, say what was not checked rather than claiming no conflict exists.

Before starting or merging next-cycle changes on a repository, check its open
pull requests, active branches and plans for an in-flight release, and hold
non-release edits and merges to the default branch until the release tags,
aborts or defers. Do not hold fixes that block the in-flight release itself or
urgent escalations such as security or production risks.

### When a change counts

A source notice informs owners that pushed source moved, whereas only an installed
or deployed change can take effect; scope refresh notices and adoption checks by
when each artifact loads and what makes a live session pick up the new revision:

| Change                                                                                  | Loaded when                     | Sessions needing notice and how they load it                                                            |
| --------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Always-on rules, repository instruction files (`AGENTS.md`), MCP tools or server config | Session start                   | Every live session that loads the changed file; stays stale until a host reload, reread or new session  |
| Skill name, description or catalog entry                                                | Session start                   | Live sessions on hosts that list the skill; stays stale until a host catalog reload or new session      |
| Skill body or script                                                                    | When the skill runs             | Live sessions that already read the body (must reread it); unread sessions and next script runs load it |
| Cross-repository decision or priority changing another session's work                   | When the owner reads the record | The owning sessions named in the record (a request, so it goes as a relay, not a notice)                |
