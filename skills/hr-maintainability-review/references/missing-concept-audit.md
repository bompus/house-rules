# Missing-concept audit

Loaded from `hr-maintainability-review` when the user asks only for code that
works around a wrong or missing concept in the data model. It uses two parts of
that skill: the check "Workarounds for a missing concept" and the section "Model
problems that change behavior". It changes no code.

Keep to the scope the user asked for. For a diff or one subsystem, apply the
steps below to that part and the code it depends on.

## One repository

1. Read the repository's agent guidance, README and glossary, for its domain and
   the decisions already made. Record the revision.
2. Look through every area of the production code in scope. Use tests, fixtures and
   history as evidence; skip generated and vendored code.
3. Group the workaround sites by the one concept that explains them. Shortlist a
   group with three or more sites, or one site with a wrong result you can trace.
4. Open every site you list, and try to refute each group from comments,
   documents, commits and tests. Drop a group whose fix would cost more than the
   workarounds.
5. Drop a group with no harm: neither a traced wrong result nor commits that
   repeatedly fixed the same confusion. Then check whether the input occurs, as
   the skill's section says. A real gap that no input reaches is not worth
   fixing. When you could not check, report the group as not checked; missing
   test data is no evidence that it does not occur.
6. Report at most five groups, the most harmful first. No findings is a good
   result: say so and do not fill the list.

Done when every production area is covered or named as not covered, and every
group you report has its sites, harm, likelihood with the evidence, smallest
change and the strongest reason against it. List the dropped groups in one line
each with the reason.

## Several repositories

- Settle the list first: leave out forks, archived repositories, reproductions
  and anything the user excluded, and say what you left out.
- Audit each repository at the current tip of its default branch, in a checkout
  that nobody is editing.
- Use one read-only agent per repository when the user's request allows
  delegation; very small repositories can share one. Otherwise audit them one
  after another. Give every agent the brief below.
- Treat each report as claims. Open the cited lines yourself, run the smallest
  reproduction that needs no live system, and do the likelihood check with data
  the agent could not read.
- Give the user one combined list, the most harmful first across all repositories:
  problems worth fixing (they occur, or an ordinary action causes them), optional
  ones (real but rare, with a small fix), what you could not settle, and the
  repositories with nothing to fix. Name the rest only as a count. Report a
  possible security problem or data loss as soon as you have confirmed the code
  path.
- Ask once which problems to fix. An audit does not authorize fixes, and fixing
  every finding in every repository costs more than most of them are worth.

### Brief for each agent

```text
Read-only audit. Do the work yourself: start no other agents, use no network,
change no files, and do not ask questions. Your report is your reply.

Checkout: <path>, at <revision>. Do not edit, build or run anything there;
read-only Git commands are fine.

Read first: <path to this skill's SKILL.md>. Apply only the check "Workarounds
for a missing concept" and the section "Model problems that change behavior".
Then read the repository's agent guidance, README and glossary.

Follow the steps under "One repository" in <path to this file>.

For each group, report: the concept in one sentence; the sites as file:line; the
harm, as an input that gives a wrong result traced step by step, or as commits
that repeatedly fixed the same confusion; how likely that is, with the evidence,
or "not checked: <what was unavailable>"; the smallest change, and whether it
keeps behavior, changes it or changes stored data; the strongest argument against
it. Report an unchecked group, do not drop it. Then list the dropped groups with
reasons ("no harm shown" is one), the areas you did not cover, and what you are
unsure of. Print no secrets or personal data.
```

Add what the agent cannot know: which code is the project's own, which copies are
deliberate, and which behavior must match another system.
