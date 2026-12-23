---
description: Pull requests land by squash merge after review-bot findings are handled, and the session's checkout moves off the landed branch.
after: Landing
reference: ../references/squash-landing.md
core: true
---

## Squash landing

Squash unless the repository or user says otherwise. Merge after the review bot finishes (skip one that reports no quota, and record why), you have read the full review body, and every finding is answered and thread resolved.

During integration, never switch, reset, force-move or remove the session's checkout. After the merge, fetch, and move off the landed branch only when its content is in the base and the tree is clean; leave a dirty or app-managed checkout where it is and record it. Before integration, handling review feedback or moving off a landed branch, read [the squash procedure](../references/squash-landing.md).
