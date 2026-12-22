---
description: Batch independent search, read and edit calls in one turn, read whole files or large ranges instead of small sequential slices, and skip re-reading unchanged files already in context.
after: Implementation economy
---

## Tool batching

Batch independent search, read and edit calls in the same turn. Read whole files within your read tool's limit, or large ranges when larger, instead of small sequential slices; do not re-read unchanged files already in context. Read each rule, skill or other guidance file in a call of its own: some hosts cut the middle out of long output, and several files in one call reach that limit together. When that output shows a truncation marker, read the missing range before acting on the guidance.
