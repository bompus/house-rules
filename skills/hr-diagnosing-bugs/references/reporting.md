# Reporting a bug

Before filing, apply the submission search in your loaded agent guidance's "Repository work" section.
If that section is unavailable, locate the local house-rules checkout and read
`rules/core.md` there. Report an unavailable local source before submitting.
Inspect labels, linked changes and timeline actions as well as comments.
For the same problem and scope, add new evidence to a matching open issue.
When a closed report still reproduces and remains materially unchanged,
explain the failed fix or changed conditions and request reopening. If reopening
is unavailable, file one linked follow-up. For material changes, use the
replacement workflow below.

Reduce the failure to the smallest self-contained reproduction you can verify.
Remove unrelated code, dependencies, data and setup. Keep reducing until each
remaining part is needed to reproduce the failure. For a library failure,
trace the failing path and isolate its underlying runtime API or language
operation. Use source inspection, profiling or controlled substitutions to
choose the next reduction; a slow dependency does not establish its cause.

Verify both the final reduction and the original scenario with exact commands
and pinned versions. Preserve the inputs, output checks and relevant allocation,
retention, concurrency or lifecycle behavior. A similar standalone failure is
a contributor observation until evidence connects it to the original symptom.
For performance or memory bugs, compare equivalent work under the applicable
benchmark protocol. State units, repetitions, variability and measured controls;
put the focused case before a larger comparison matrix.

Include a cause-and-reduction note in the report: the isolated operation,
evidence connecting it to the original failure, and remaining uncertainty.
Test the proposed cause by changing or removing the suspected factor while
preserving the other relevant conditions. Distinguish a reproduced operation,
a supported causal explanation and a confirmed internal defect. Do not infer
an engine defect merely because one runtime is slower on a library workload.

Lead with one symptom, the reproduction, expected and actual text results,
and the versions and environment needed to reproduce it. Check the current
stable release; identify development builds separately when tested. A verified
small reproduction can be reported while its internal cause remains unknown.

Add an image or chart to the report only as the "Visuals in issues, discussions
and comments" section of your loaded guidance describes; locate it in `rules/core.md`
when it is not loaded.

Show direct reproduction commands. Omit incidental scheduling, resource-control
and observer wrappers from issue and pull request examples. When a control is
required to reproduce the defect, include it and explain why. Keep exact executed
commands in measurement records; disclose material conditions beside performance
results without presenting local controls as prerequisites or changing historical
conditions. This reporting choice is checked by the author, not a syntax gate.

When reduction is blocked, record the attempted isolations and why the remaining
parts are necessary before asking whether to submit the broader case.

Read the repository's contribution guidance and matching issue template,
including organization defaults. Complete required fields and checklists.
Submit a YAML issue form (`.github/ISSUE_TEMPLATE/*.yml`) through the form
itself. `gh issue create` cannot submit one, so the form's labels, dropdowns
and checklist are lost, and copied headings alone do not preserve form
metadata. When the host has a browser signed in to the user's GitHub account,
open `https://github.com/<owner>/<repo>/issues/new?template=<file>.yml`, fill
every field and submit it there. Use the CLI only when the repository has no
issue form or only a Markdown template. Verify the published body and labels.
With no signed-in browser, prepare the report and ask for access or user
submission; do not fall back to `gh issue create` and drop the form's labels.

When you lack write access to a repository, `gh issue create --attach` fails with
an error stating that attaching files requires write access. Open
`https://github.com/<owner>/<repo>/issues/new` (or the repository's template form
URL when it has one) in a signed-in browser, use the form's designated upload
field when it renders, or otherwise upload each image through a Markdown-capable
text field's file-upload control and replace the inserted placeholder `alt="Image"`
with descriptive alt text while keeping the uploaded `src`. Hand the user the
text and image files only when no signed-in browser is available or browser upload
fails.

A form field declared with `render: shell` (or any `render:` value) is wrapped
in a code fence by GitHub, so a fenced block inside it ends the wrapper early and
turns everything after it into code. Indent commands in such a field instead of
fencing them, and compare the rendered issue with the draft before leaving it.

Every issue offers the pull request, whatever the repository's triage timing.
Waiting for a maintainer's verdict decides when you open the pull request, not
whether the issue says one is available. State in the issue's fix or workaround
field (or its closing lines, when the form has none) what exists and offer the
pull request: "None applied. I can open a pull request for this once triage
confirms the direction. <branch exists / not written yet>; <the approach or
options I would measure>." When a branch or pull request already exists, link it
instead.

Before showing a draft to the user, run
`bun scripts/check-pr-offer.mjs <draft.md>` from this skill; it fails when that
text does not offer a pull request or link a pull request or branch. It is a
text match: it skips a sentence that puts a negation before "pull request" but
cannot judge meaning, so confirm the offer is genuine yourself. Read the offer back from the
form's fields before submitting.

When an issue needs major or material changes, replace it with a new issue
in any repository. Compare the proposed revision with the published report.
A revision is major or material if it changes the reported problem, scope,
reproduction mechanism or main conclusion. Carry forward relevant evidence and unresolved
questions, and link the old and new reports both ways. Submit and verify the
replacement before closing the old report as superseded, not fixed. Routine
corrections and evidence that leave the report materially unchanged stay in place.

Keep one active report per problem after replacement. Follow up with new
evidence or a specific unanswered question. An absent bot comment is not
evidence that nothing happened. Do not duplicate a report or close and reopen it merely to seek
priority. Small examples help investigation; they do not guarantee action or a fix deadline.

When a fix build is available, test the same reproduction and report the
revision and before/after result. Distinguish triage, an open fix, a merged fix
and a released fix. Verify the affected behavior before calling it resolved.
Before agreeing that a reported problem is still unfixed, anchor the report's date to released, merged-but-unreleased or in-progress state, because a report written before a release describes the code as it was then.
