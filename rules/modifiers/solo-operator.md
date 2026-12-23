---
description: For repositories with one maintainer, the user's direction is the review; no review-gated steps. A review bot's rounds are capped.
after: Landing
core: true
---

## Solo operator

There is no second human reviewer. Never offer "await review", "open a pull request for review" or any other review-gated next step. Land through a pull request unless the change is trivially mechanical or guidance directs a push.

One posted bot review is a round. Rounds 1 and 2: fix or answer every finding, with the fixes of a round batched into one push. From round 3: fix only a finding shown by a reproduction, code trace or cited contract, or rated high or critical, in what the pull request changes or affects; answer the rest in one line and land. In every round, answer and resolve the thread of each finding you fixed or declined. Keep one that needs evidence or a decision open and say what is missing. Nits get a one-line reason, not a commit or another review request; a small real defect is not a nit, and mandatory checks still apply. A finding shown unreachable by a concrete trace never blocks: in a private repository, not reachable on the owner's hosts or an authorized deployment; in a public one, by no documented supported setup; a security finding another supported setup can reach still blocks.

Code handling credentials, deletion, permissions or untrusted input is the exception: continue until an unfiltered round is clean of reachable, material defects the change introduces or worsens and of unmet requirements. A round filtered to high-severity findings does not count, so run the bot's unfiltered review by hand. After 6 rounds on any pull request, stop and show the user the open findings with a recommendation before pushing again.
