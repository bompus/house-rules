# Check a handoff for completeness

Do these checks for a handoff unrelated to low quota, each where it applies. Then continue or stop where the user asked.

## Waits and checks

Give every pending wait (a deploy, an upload, a review, a queue, a person's reply, a time) a wake-up: the event or time that starts or reminds the next session when the wait ends, with its owner. Examples are a pull request or CI watch, the completion of a delegated task, a scheduled task with its time, or the user telling the session. Record an existing wake-up with where it is delivered, and check that its binding survives the handoff. When a wait has none, create a watch or task only within what the request or the user's guidance already authorizes; a handoff written only to save state schedules nothing. Otherwise write the wait as "no wake-up: <the decision needed>" and surface it. "The user tells me" counts only when the user agreed to it; never assign the wait to the user by assumption.

Give every pending check its exact access, so the next session does not rediscover it: the machine and how to reach it, the absolute paths of the files, logs and folders to read, how to connect to each database or service (its name and the connect command, never a secret), and the known traps, such as a slow or hung mount or a command that never returns, with what to run instead. A handoff that names a check without its access is incomplete.

## Docs against code

Check the docs this session relied on or
changed against the current code: repository guidance, READMEs and design docs
that name the files, commands or behavior the session touched. List each claim
the code contradicts, with the doc's file and line and the code evidence, and
propose the smallest fix for each. Edit docs only with the user's approval;
record unapproved contradictions as open items so the next session doesn't
trust them.

## Remaining work

Close the loop on remaining work: inventory every current and past item as done,
open, or deferred, each with its owner and next action, and state whether all
items are addressed. When the handoff spans several threads or scopes, include
an integrated plan. Preserve an already-selected next action; record unresolved
decisions and recommendations in priority order.

Follow [reconciliation.md](reconciliation.md) to compare the current and
preceding source transcripts, linked ledgers and Git inventory with this
inventory. Name each predecessor plan as a source, so every open or deferred
line in its ledger carries over as an item. Save its receipt and run the offline checker. Report coverage gaps
and mechanical results separately from the reviewed claim that all items are
addressed. Include owned unlanded PRs, dependency PRs and own commits without a
PR; preserve their owners and landing authority.

Ask what to work on next only when an unresolved decision needs the user's input and the handoff's stop boundary permits
it. Follow the house rules' § Offers and § Finishing work.

## Git

If two chats run in parallel on one repository, the paths each one owns must not overlap. Prefer one implementation chat
at a time. A handoff that involves repository work has this section:

```markdown
## Git

- Checkout: <absolute path>; branch or detached HEAD: <verified value>
- Owns: `path/globs`
- Do not touch: `<paths other chats own>`
- Last commit: `<sha> <subject>`
```
