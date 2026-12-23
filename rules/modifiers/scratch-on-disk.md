---
description: Task scratch lives on disk under the user data directory, never in RAM-backed /tmp.
after: Durable notes
---

## Scratch files

Keep task scratch on disk under `tmp/<topic>/` in your notes directory, never in `/tmp`, even a pre-approved path there, because it is often RAM-backed. Write in-progress receipts straight to their final location. Delete your scratch unasked once nothing needs it.
