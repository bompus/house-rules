---
name: hr-design-exploration
description: "Compare visual design directions, compare variants of one component in place, or polish one existing design in rounds that keep the best version. Use when asked to propose or compare UI design directions or component variants, or to keep improving a design's visuals over several rounds; ordinary UI fixes and implementing a chosen design do not need it."
---

# Design exploration

Use the user's requested scope and constraints. The default is four initial
directions, then rounds containing the two selected designs and one variation
of each. A requested count applies to the initial comparison unless the user
also specifies refinement rounds. Refinement defaults to four options. Before
a differently sized refinement round, agree which selected designs to retain
and how many variations to show. The user's chosen method takes precedence.

## Load the companion skills

This skill runs the comparison; other skills hold the rules for what you draw.
Before drawing or changing anything, in every mode below, load each of these
that is installed, plus any skill the project has for its own design or brand:

- `hr-better-layout`: grouping, spacing, breakpoints, clipping
- `hr-better-typography`: type scale, wrapping, truncation
- `hr-better-colors`: palette, tokens, measured contrast
- `hr-better-accessibility`: keyboard, focus, names, zoom
- `hr-better-writing`: labels, errors, empty states

Check every option against them before showing it. If you find one unloaded
after drawing has started, load it then and check the current options against
it before the next round. Say which were not installed.

## Establish the comparison

Read the brief and current design. Identify the intended users, primary task,
content, required interactions, brand constraints and target viewports. Use
existing answers; ask only for missing information that would change the
alternatives. State the goal used to rank recommendations.

Keep the same real content, states and viewport sizes across previews. Hold
accessibility and required behavior constant. If content is unavailable, label
placeholder content and the assumptions it introduces.

## Show the initial directions

Create four meaningfully different approaches by default to the same goal. Differences
should affect hierarchy, layout, navigation, interaction or density. Color
swaps alone do not make distinct directions. Stay within the authorized
prototype scope; keep the current implementation available for comparison.

Show inspectable previews at comparable sizes, using the host's available
preview or image tools. Include interaction states when they distinguish the
directions. If rendering is unavailable, label the output as concepts and name
what remains unverified. Never claim an unseen design was visually checked.

Give each direction a stable ID and a short descriptive name. Present the directions
in recommendation order, strongest first. Mark the strongest choices
"(Recommended)" and explain why they fit the stated goal. Recommendations are
judgments; do not invent usability results, performance gains or scores.

Beside the previews, use a short comparison table with each direction's ID,
main difference, benefit and tradeoff. Keep IDs stable when rankings change.
Ask the user to select their top two and give feedback on each, including what
to retain and what to change. Follow the host's question format. Wait for the
answer before narrowing or generating the next round.

## One component

When the scope is a single component rather than a screen or flow, build three
variants by default. When the authorized prototype scope includes the page
where the component renders, put them behind a switcher there, so the user
compares them where the component actually lives; otherwise compare them
within the scope you have. Keep the switcher and variants out of production
code paths, and remove them once a variant is chosen.

Pick one design axis and give each variant a different position on it:
structure (grouping, order, what collapses), density (spacing, hit areas),
emphasis (where strong color and weight go), type (scale and weight contrast)
or voice (labels and amount of copy). Let secondary choices follow from that
position. Variants that differ on several axes at once cannot show which
change made the difference. Name each variant for its direction, not "Option
A". Before ranking, name the accessibility checks every variant must pass, at
least keyboard reach, visible focus, accessible names for controls, no
clipping at the narrowest supported width and no meaning carried by color
alone, plus `hr-better-accessibility`'s checks when it is available. Check
each variant against the same list and drop any direction that fails one.

Rank and refine the variants as described below.

## Refine the selected two

Record the chosen IDs and feedback in the task's durable design notes. Keep
eliminated directions there so later rounds do not revive rejected ideas by
accident. If the user chooses one as final, move to final selection below.

By default, show four options again:

1. The first selected design, unchanged as a comparison.
2. The second selected design, unchanged as a comparison.
3. One variation of the first design responding to its feedback.
4. One variation of the second design responding to its feedback.

Give variations new IDs and name their parent IDs. Explain what changed and
which feedback it addresses. Keep the inherited strengths visible and the
variation distinct enough to assess. Rerank the round against the goal and
latest feedback, mark recommended choices, and ask for the next top two with
feedback on each.

Repeat this round only after a new selection. Do not add new unrelated
concepts unless the user asks to reopen exploration. If feedback leaves no
meaningful variation to test, offer final selection or ask which unresolved
tradeoff needs another round instead of inventing cosmetic differences.

## Polish one design in rounds

Use this loop only when the user asks to keep improving the visuals of an
existing design, such as a page, chart or banner, over several rounds. It
works the same with any model or provider. It replaces the sections above,
except § Load the companion skills: no choice is needed between rounds. When
the user names no goal, the brief is "make the visuals look better"; ask for
nothing more.

1. Work on a separate branch. Save screenshots of the original at desktop and
   phone widths, or at the sizes the design is really shown, and use the same
   content and sizes every round. If you cannot render the design and look at
   it, stop and say so. Decide what "better" means for this design; for a
   dense tool that includes how fast it scans. Keep its content, behavior and
   accessibility.
2. Run up to 10 rounds unless the user sets another limit. Each round, fix the
   single weakest thing, commit it, and compare new screenshots with the
   current best. Keep every round's screenshots, outside the commits.
3. Keep the round only if it is clearly better and nothing broke; a tie keeps
   the current best. After a rejected round, restore the best version in a new
   commit so every version stays reachable.
4. Stop at the limit or after two rejected rounds in a row. The original can
   win.
5. Show the original, the best and the runner-up at the same sizes. The
   runner-up is the version that was best before the last kept round, or the
   strongest rejected round when fewer than two were kept. Give the rounds run
   and kept, and what is worse in the best than in the original. The user
   picks: you judged your own rounds, so a high share kept does not show that
   the design improved.

Before landing the pick, test it with the longest real values and the narrowest
supported screen, and fix what breaks. Sample content often has neither.

## Final selection

An explicit final choice ends exploration; no minimum round count is required.
Record the chosen ID, accepted refinements, rejected directions and remaining
uncertainties. Summarize the final design's layout, interactions and relevant
responsive states so implementation can follow it.

Choosing two for refinement authorizes that comparison, not promotion of a
winner. Apply the final design within existing implementation authorization;
when implementation or landing has not been authorized, offer that next step.
