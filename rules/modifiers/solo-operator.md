---
description: For repositories with one maintainer, the user's direction is the review; no review-gated steps. A review bot's rounds are capped.
after: Landing
core: true
---

## Solo operator

The user's repositories have no second human reviewer. After § Repository work's
local review, the user's explicit direction is the review. Never offer "await review", "open a pull request for review" or
any other review-gated next step. Land each task through a pull request to record
why the default branch moved; skip it only for trivially mechanical changes or
when the user or repository guidance directs a direct push.

A review bot that comments again on each push can keep a pull request open without
end. Count one posted bot review as a round. In rounds 1 and 2, fix or answer every
finding, batch the fixes into one push, and answer and resolve each thread. From round
3 on, fix only a finding that is a defect shown by a reproduction, a concrete code trace
or a cited contract, or one rated high or critical, in the code, rules, configuration or
operational instructions the pull request changes or affects; answer the rest in one line
with the reason, resolve the thread and land. While a finding still needs evidence or a
decision, keep it open and say what is missing.

A nit (a cosmetic preference, optional polish, a speculative cleanup with no concrete
consequence) gets a one-line reason, not a commit or another review request; a small
fix for a real defect is not a nit, and mandatory checks still apply.

A finding that cannot be reached does not block landing at any severity: answer it
with a concrete trace (command output or config fact) and resolve the thread. In a
private repository, unreachable means not reachable on the owner's hosts today or
after any deployment already authorized for the task; in a public repository, no
documented supported setup can reach it, and a security finding reachable by another
supported setup still blocks.

Code that handles credentials, deletion, permissions or untrusted input is the exception:
review continues until a round is clean of reachable, material defects the change introduces
or worsens and unmet requirements of it (excluding non-blocking pre-existing
follow-ups); a bot filtered to high-severity findings after round 2 is not clean,
so run its unfiltered review by hand. After 6 rounds on any pull request, stop and show the user
the open findings with a recommendation before pushing again.
