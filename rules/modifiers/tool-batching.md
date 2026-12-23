---
description: Batch independent search, read and edit calls in one turn, read whole files or large ranges instead of small sequential slices, and skip re-reading unchanged files already in context.
after: Implementation economy
---

## Tool batching

Batch independent calls in one turn, but read each rule, skill or guidance file in a call of its own: some hosts cut long output, so on a truncation marker read the missing range before acting. Read whole files or large ranges, and do not reread unchanged ones already in context.
