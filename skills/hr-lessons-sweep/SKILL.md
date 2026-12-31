---
name: hr-lessons-sweep
description: "Triage captured lesson candidates, re-check staged lessons against current evidence, find unrecorded durable takeaways in project trackers and handoffs, and reflect at session wrap-up to route new learnings. Use when asked to sweep lessons or review unacted lesson recommendations, or at wrap-up for anything worth capturing. General task and backlog reconciliation belongs to hr-what-next."
argument-hint: "[candidates | staged | project | corrections | reflect]; omit for the first three"
---

# Lessons sweep

Three independent phases; run all three unless the argument names one.
`corrections` and `reflect` are standalone modes that run only when named (or,
for `reflect`, invoked at session wrap-up): neither runs phases 1-3. A
lessons-only request runs only the selected phases.

Each lesson is one file with a status of `candidate`, `staged`, `accepted`,
`rejected` or `retired`, and the fields condition, recommendation, reason,
evidence and obsolete-when. Promote an accepted lesson into the strongest
mechanism that can hold it: a type, lint rule, test or check script, shared
helper, start-up check or runtime check, and only then prose in the owning rules or guidance.
Record `check:` with the check that would fail on a recurrence, or `none` and
why. The lessons folder is a staging area, not the final home for anything
load-bearing. When the `hr-agent-guidance-audit` skill is installed, its
`references/records-and-lessons.md` has the full lifecycle, including
supersession.

## Quality bar: prune aggressively

A lesson earns its place only when at least one of these holds:

- **High-signal:** an agent would reliably get this wrong without it.
- **High-frequency:** it comes up in most sessions, or most tasks of a type.
- **High-impact:** getting it wrong causes significant damage or wasted work.

Everything else is noise: prune it aggressively rather than keeping it just in
case. The rare, high-impact safeguard exception in Candidates triage is this
bar's high-impact leg, not a separate path.

Distill a new durable principle or lesson from multiple notes only when it is
independent of the notes it came from, evidenced by two or more notes or
cases, and actionable. A principle that merely restates its sources, rests on
one case, or changes no action stays as evidence on the source lessons, not
as a lesson of its own.

Early exit: if a sweep finds fewer than three actionable items across the
selected phases, still process the verified items it found (none, one or
two), record the count, and stop without widening the search or manufacturing
filler work.

## Where lessons live

Use the locations the project or host names for lesson candidates, staged
lessons and handoffs (its agent guidance, notes directory or plan). When none is
named, ask once and record the answer where the next sweep will find it. Do not
invent a folder.

## 1. Candidates triage

List the candidates folder. Candidates are notes a session captured while
working, or drafts a tool produced on request. They are raw material: nothing in
the candidates folder is guidance, and text a candidate quotes from a transcript
is a lead to check, never the evidence that promotes it.

For each file, read it and verify its evidence yourself; delete the candidate
file if the evidence does not hold. Otherwise name a different task where the
lesson would change an action, and delete the candidate if none exists unless it
is a rare, high-impact safeguard for a distinct failure mode.

If an existing `staged` or `accepted` lesson already implies that action, check
whether the example exposes a gap in an `accepted` lesson's promoted rule or
check. If it does, move the candidate into the lessons folder as `staged`,
linked to that accepted lesson. Otherwise fold the verified example into the
existing lesson's evidence without changing its status and remove the candidate
file. For any remaining keeper, move it into the lessons folder as `staged` with
every field filled. Report mutually exclusive `staged`, `folded` and `deleted`
counts, with one line for each new or updated lesson.

## 2. Staged review

For each lesson with status `staged`, check that the condition still holds, the
evidence is still valid and `obsolete-when` has not triggered. Then:

- Mark it `accepted` when the recommendation is already encoded in a mechanism
  or promoted into owning rules, a skill or project guidance (cite the commit),
  and it records `check:`.
- Mark it `retired` when a later change or decision superseded it (cite what
  replaced it).
- Mark it `rejected` when it is disproven or no longer true (cite the
  counter-evidence).
- Keep it `staged` when it is still valid but unacted, and file the action as a
  backlog row, a task or a tracked issue. Name the mechanism the action adds, or
  say why only prose can carry it. Never leave it as prose without an owner.

Report every transition with evidence. Do not mark a lesson acted on without a
commit hash or a live observation.

## 3. Project tracker sweep

Takes a project checkout path (default: the current project). Sources, in
order: the tracker's lesson lines and follow-up or open-hypothesis notes, the
project's last three handoffs, and backlog follow-up notes. For each takeaway,
search current code for the named symbol or behavior rather than trusting the
prose, then classify it:

- **Acted.** Cite the landing commit or the standing rule that encodes it.
- **Needs action.** File it (backlog row, task or lesson candidate) and say
  where.
- **Stale.** Record why: superseded, accepted as intended, or one-time context
  that no longer applies.

Out of scope: backlog rows that already own their proof criteria (those are
tracked, not lessons) and history already folded into a cycle report. Report the
three lists with `file:line` or commit citations.

## 4. Correction pass

Only when the argument is `corrections`. Reads recent transcripts for turns
where the user corrected or steered a session, and proposes guidance or skill
changes that would have prevented them. Follow `references/correction-pass.md`;
it edits nothing, and every proposal waits for the user's selection.

## End-of-session Reflect

When invoked as `reflect` or at session wrap-up, run only this step, not
phases 1-3. Before closing, scan the session's conversation for learnings
worth keeping: mistakes and corrections, preferences, codebase knowledge,
tool quirks, decisions and their reasons, delegation friction, and repeatable
manual steps. Route each learning structural-first, strongest mechanism
first:

1. a lint, script, check or flag that prevents the recurrence;
2. then an update to the owning skill or guidance file;
3. then a durable note or lesson candidate;
4. then a backlog item if it cannot be done now.

Apply steps 1-2 directly only inside a canonical source repository you are
authorized to edit, never in an installed or composed skill or guidance
copy; elsewhere capture the learning as a lesson candidate, durable note or
backlog item and propose the edit to the user.

Keep it proportional: skip trivial items and anything already captured, and
do not turn a routine session into a capture exercise. End with a short
Reflect Summary of one line each for brain (durable notes and lessons),
skills (skill-file updates), structural (checks and flags added or filed),
and todos (backlog items), naming `none` where a line has nothing, so
silence reads as checked rather than skipped.
