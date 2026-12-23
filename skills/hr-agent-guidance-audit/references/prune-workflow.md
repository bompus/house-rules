# Pruning workflow for rules, skills and docs

Use this when the goal is a smaller, clearer set of always-loaded guidance, not
only a read-through. Each step produces a list you can act on; skip a step the
request does not need.

There are two routes. The numbered steps below prune rule by rule. When the file
has grown well past what its rules need, or rule-by-rule edits barely move the
total, do "Size it" and "Find what belongs elsewhere", then follow
[Rewrite the whole file](#rewrite-the-whole-file) instead of the rest. Run either
route when the user asks, when the rules near their size limit, or when the main
model changes; a fixed schedule spends model runs on rules that have not changed.

1. **Size it.** List every file the agent loads (composed rules, skill
   descriptions, linked docs) with its byte count, largest first. The always-on
   rules and the skill catalog are the costly part; a reference loaded on demand
   is cheap. Record the totals so the end result can be compared.
2. **Find what belongs elsewhere.** For each doc, script and agent definition
   outside the portable rules repository, ask whether another project could use
   it unchanged. Where the repository owns the file and the task covers the move,
   move it into the shared repository and leave a pointer in the old place;
   otherwise report it as a candidate without editing. Keep host mechanics,
   personal choices and measurement data where they are.
3. **Condense and clarify.** Cut repeated sentences, filler and wording tuned
   for older models. Prefer positive wording ("do X") to prohibitions and plain
   absolutes ("always", "never") where the rule really is absolute. Keep every
   requirement a test or another file names. Measure each edit as
   before/after bytes; if the total barely moves, say so rather than cutting
   reasons.
4. **Screen for unnecessary rules.** A rule earns its place only if the
   model does worse without it. In the house-rules checkout,
   `evals/end-of-reply/run.mjs --screen` runs each scenario twice, with the rules
   and with the one rule named in the scenario's `without:` pattern removed:
   - Write a scenario for the rule: `expect: reply`, a transcript where the rule
     decides the outcome, and `requiredPattern` or `forbiddenPattern` for the
     right and wrong reply. Add `without:` as a regular expression matching the
     rule's exact text once. Add `allowRead: true` unless the scenario is about
     the first call itself: a model that reads a file before answering is
     otherwise graded on the read.
   - Test the models you use, at the effort you use. One wrapper per agent is
     in `evals/end-of-reply/models/`; its README section has the commands and
     the run times to expect.
   - Check for rule leaks first. Every one of these agents loads your own rules
     by default, so probe each wrapper (the README gives the question) and
     confirm none of your own rule files appear; a few known extras (Devin's own
     global `AGENTS.md`, OpenCode's installed-skill list) are listed in the
     README. A leak makes the "without" arm obey the rule anyway.
   - Use `--runs 4` or more. This pass/fail screening is a deliberate exception
     to the 3-runs-per-arm default for performance claims in `hr-benchmarking`,
     because a count of passes needs more runs than a timing range does. Four
     runs separate a rule only when the arms differ by 4 and 0; a smaller gap
     needs 9 runs per arm before you act on it (8 of 9 against 3 of 9 gave
     p = 0.05).
   - Read the output: "rule helps" keeps the rule; "no difference (all pass)" on
     all models makes an ordinary rule (such as a presentation or style rule) a
     removal candidate, whereas for a guardrail or check rule it supports
     removal only when the scenario reproduces the failure that rule was written
     to prevent and the grader catches a known failing reply (a task set that
     passes without triggering the failure cannot prove a guardrail is safe to
     remove); "fails with the rule" means fix the scenario first, because it
     tests nothing. A scenario that fails in both arms on most models (the
     pattern is too narrow, or the transcript lacks what the rule needs)
     discriminates nothing; rewrite it and confirm that it passes clearly more
     often with the rule than without before using its result.
   - A harness that grades only the first reply penalizes models that read
     before answering, whatever the rules say. Use `allowRead`, and compare a
     model's failures with its replies before blaming the rule.
   - A removal candidate is a recommendation, not a deletion. Confirm with
     more runs, and offer the user the choice; moving the rule to an opt-in
     modifier is the middle option.
5. **Check against vendor guidance.** Read the current prompting guides of the
   model vendors you target. Treat them as evidence: remove emphasis and steering
   the guides now call unneeded only where the change keeps every domain
   safeguard and explicit user choice, and keep what they recommend.
6. **Recommend opt-ins.** A rule that matters only for some users or setups
   belongs in a modifier that is off by default. List each candidate with who
   needs it.
7. **Land and adopt.** Run the full test suite and the end-of-reply eval with
   the final composed rules, before and after, on each model. Land through the
   repository's path, then adopt the new revision wherever it is pinned and
   install the result. Report the size totals from step 1, the screening table,
   and what you left alone.

## Rewrite the whole file

A bold target finds repeated and merged-away text that sentence edits leave in
place, but it also drops rules without the author noticing. The blind review finds losses that passing
tests miss, so do not skip it or the comparison.

- **Draft it.** Aim for half the bytes. To learn how far the text can go, also
  draft an aggressive version (under a fifth of the bytes) and carry both through
  the checks below. Measure each draft: a model asked to halve a long file can stop near 60%, so work one section at a time and report the size reached.
  Write the full composed draft in your notes, leaving the sources alone, so the
  saving is measured rather than estimated. Apply "Check against vendor guidance" and "Recommend opt-ins" from
  the steps above now, so no wording changes after the review. Map every current
  section to its place in the draft, and keep the headings other files point at
  or list each pointer that must change.
- **Check what moved.** For each detail the draft leaves to a reference, search
  that reference for it. A pointer is weaker than an inline rule, because agents
  often act before opening the file: keep anything that guards against lost work,
  leaked secrets, wrong data writes or unapproved publishing inline.
  Where some hosts load only part of the file, compare what each one loads before
  and after: a sentence that repeats elsewhere may be the only copy a host sees.
- **Have another vendor's model look for losses.** For each draft, give it the
  current file, that draft and the references, and ask for every requirement,
  exception or trigger that is missing, weakened, broadened or contradicted,
  with quotes. Do not pass on your own list of losses: unlike other second-model
  audits, this read should be blind. Expect real ones, including in sections you
  marked as unchanged. Check each claim against both files and the references,
  then restore the confirmed ones in the shortest wording that keeps the rule.
  Then have it read the removed lines alone, sentence by sentence, for one kind
  of loss: a word or clause that decides when a rule applies ("on the final
  diff", "or cannot run", "in every round"). Comparing whole sections can miss
  these. Pin the serious ones with a test. With no other vendor's model
  available, tell the user before adopting and record the gap.
- **Ask what each version still says.** A capable model does many tasks well with
  no rules, so a short file can pass every task and still have lost rules. Have a
  model write about 40 everyday situations from the current file, each with the
  one or two actions its rules require. Cover every section in the map from "Draft
  it" at least once, rare triggers included. Give each version, and no file at all,
  to every model you use, and grade the answers against those actions without
  showing the grader which version answered. Run the current file twice first, to see how much
  answers vary by themselves. Check every miss against the draft's text: variation
  explains a wrong answer only when the rule is still there. Some are strict
  grading. One whose rule now sits in a reference is a loss unless "Check what
  moved" lets it live there. Restore the rest inline. A situation that passes with
  no file marks a rule to screen, not one to delete. Do the same for the
  references, skills and agent definitions the draft shortens, because the
  smallest size that holds differs from file to file.
- **Compare the current file with the corrected draft.** Run the end-of-reply
  scenarios, plus scenarios for each guardrail the draft touches, on every model
  that loads the file. In house-rules that is `evals/end-of-reply/run.mjs`, with
  the leak check and run counts from "Screen for unnecessary rules". `--baseline`
  adds a no-rules control: a guardrail scenario that passes without rules says
  nothing about the draft. Add a few tasks with real tools, where the rules meet
  a repository, a database, a running process or a post to a public project, and
  grade the state left behind, not the reply. Give each run its own home directory,
  checkout, data files and ports, and stand-ins for outside services with no route
  to the live ones. Read the
  failures in every arm before counting them, since a grader that matches words
  fails correct replies, and apply any grading correction to all arms. When every
  run of one version fails the same check, suspect the test setup first: runs that
  share a port favor whichever starts first.
- **Land it one layer at a time.** Land the smallest version with no confirmed loss
  left and no guardrail worse than the current file, or none. For each layer, compose the file, repeat the
  comparison and stop if a guardrail does worse. Then run the full test suite,
  land through the repository's path, and adopt and install the revision wherever
  it is pinned. Report the size totals, the comparison, what the review restored
  and what you left alone.

## Keep it from growing back

A prune does not last without a limit. Keep a byte limit on the composed file in
the repository that installs it, and fail that repository's check when the file
is over it. Lower the limit after each cut. Raise it only when the user approves,
never as part of adopting a new version, or the limit follows the growth it
should stop. Going over then means shortening something, moving it to a
reference or asking. Report the size and recent growth in an existing regular
check instead of adding a new one.
