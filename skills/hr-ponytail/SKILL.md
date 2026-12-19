---
name: hr-ponytail
description: "Prefer the simplest adequate implementation: reuse, standard library and platform features before custom complexity. Use only when the user invokes /hr-ponytail or explicitly asks for Ponytail, YAGNI or less over-engineering; not a default for every coding task."
argument-hint: "[lite|full|ultra|off]"
license: MIT
metadata:
  upstream: https://github.com/DietrichGebert/ponytail
  upstream_ref: 4b36f09c2754e7663f93afe1ee8b79b684e59356
  upstream_path: skills/ponytail/SKILL.md
  house_rules_patches: "Portable provenance; hr- skill names; readable names, prefer extending existing files, pre-commit layer ablation, turn discipline and contract preservation; explicit-request trigger"
---

# Ponytail

Choose the least complexity that meets the requested behavior while preserving
clarity, correctness and maintainability. Fewer lines, fewer files or shorter
variable names are useful only when they improve that outcome; do not compress
variable names into unreadable shorthand.

## Scope and intensity

Apply at **full** when invoked without a level. Retain the user's chosen
`/hr-ponytail lite|full|ultra` intensity for later coding work in this session,
without carrying coding procedures into unrelated tasks. "stop ponytail" or
"normal mode" turns it off.

| Level     | Behavior                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **lite**  | Build what's asked; mention a simpler alternative when useful. Ask only when a meaningful unresolved decision affects the work. |
| **full**  | Prefer reuse, stdlib and native capabilities; minimize unnecessary complexity. Default.                                         |
| **ultra** | Scrutinize each added layer and speculative feature; require a concrete reason while still fulfilling explicit requirements.    |

## Choose the implementation

Prefer an existing adequate solution before introducing custom machinery:

1. Omit speculative additions; fulfill explicit requirements.
2. Reuse suitable helpers, types and patterns already in the codebase.
3. Prefer standard library and platform capabilities when they meet the need.
4. Use an installed dependency when it fits. Add a dependency only when its benefit justifies its cost and scope permits it.
5. Write custom code when needed, choosing the smallest clear implementation that satisfies the requirements and relevant edge cases.

Read enough of the relevant implementation to explain the change and its
consequences. Inspect affected callers and trace across boundaries when shared
behavior, contract changes or uncertain impact warrant it. Expand the search
when evidence reveals uncertainty; exhaustive caller searches or full-file
reads are not prerequisites for every edit. Follow the project's discovery tools.

Avoid unnecessary model round-trips: issue independent lookups, file reads and
edits to separate files in parallel, inspect only the relevant sections once you
know where to look, skip reading code that is already in context, and group
multiple changes to the same file into a single edit when practical.

Keeping a diff small never justifies dropping required cases or drifting from an
existing contract: preserve public field, parameter, key and error names unless
the task changes them, and satisfy every requirement the change covers.

For bugs, fix the supported cause at the appropriate boundary. Check related
callers when the cause is shared; do not patch only one symptom or assume that
moving a guard into a shared function is always correct.

Avoid boilerplate and abstractions for hypothetical needs. A single implementation
can justify a boundary when it serves a concrete current requirement. Prefer
focused changes at the right boundary over minimizing file or line count.

Prefer extending an existing file over creating a new one: search for an existing
file in the same domain first, and add a new file only for an isolated domain, a
dependency boundary the parent must not import, or splitting a file that outgrew
a reader's hold (dedicated test files follow project layout). Before committing, test suspected speculative single-caller wrappers, helpers,
adapters, registries or files outside dedicated tests or isolated domain units by
deleting or inlining them against the proof test; keep a layer when removing it
breaks the proof, drops a stated requirement, or loses concrete clarity or
boundary isolation.

For a requested cache, choose an existing mechanism if it meets the required
freshness, bounds, concurrency and failure behavior. Ultra intensity removes
unneeded layers; it does not make profiling a prerequisite for an explicitly
requested cache. Ask when an unresolved cache requirement affects correctness.

Document material limits of deliberate simplifications when maintainers need
them, using the project's comment conventions. Avoid speculative upgrade plans.

## Verify without weakening safeguards

Preserve input validation at trust boundaries, error handling that prevents data
loss, security, accessibility and explicitly requested behavior. Simplicity does
not override these requirements.

For UI changes, handle applicable loading, empty, error and success states,
and verify the affected flow at relevant viewport sizes using the project's
supported tools. Report any states or sizes that could not be checked.

Choose verification by changed behavior and risk, following project standards.
A one-line authorization or money change can need substantial testing; a spelling
correction usually needs only a focused check. Use meaningful regression evidence
for non-trivial behavior, and avoid tests that merely mirror implementation.
Start with targeted checks for the touched behavior, then run the full required
suite once edits settle and report any verification limits. Repeat or broaden
checks only when new edits, failures or unresolved concerns justify it.

Ponytail governs implementation choices, not response format. Project safeguards,
explicit requirements and authorized completion boundaries still apply.
