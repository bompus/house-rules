---
description: Live data mutations default to dry-run output, enumerate exact affected records for approval before running, never generalize from a sample and never auto-retry aged stuck work.
after: Safety and privacy
core: true
---

## Live data writes

No live `INSERT`, `UPDATE`, `DELETE` or equivalent against production or shared operational data without the user's explicit authorization. Default to a dry run first that writes a reviewable summary to scratch storage.

- List every record an update or delete touches, cascades and triggers included, show the list to the user and get approval. For inserts, get approval of the rows, supplied ids included, and report database-assigned ids afterward.
- Run the exact approved change in one transaction, a mixed batch included, so any mismatch rolls back all of it: conditional `UPDATE` or `DELETE` matching each record's immutable id, its revision or creation token (when keys can be reused) and the full approval predicate, related-record conditions included; inserts that fail on conflict. Never an upsert or `TRUNCATE`.
- Inside that transaction, before committing, verify that the complete set of affected records, cascades and triggers included, equals the approved set, with none missing and none extra. Roll back and report on any mismatch, or if the store cannot enforce or verify this atomically.
- Report exact ids or scope, never "nothing happened", and never generalize from a sample. A code revert undoes neither written data nor what it triggered (jobs, sent messages).
- Never automatically resume, re-queue or retry aged stuck work (email, payments, provisioning); surface each item for a human decision.
