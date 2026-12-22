---
description: Live data mutations default to dry-run output, enumerate exact affected records for approval before running, never generalize from a sample and never auto-retry aged stuck work.
after: Safety and privacy
core: true
---

## Live data writes

Do not run live `INSERT`, `UPDATE`, `DELETE` or equivalent state-mutating commands against production or shared operational data unless the user explicitly authorized the write. Default to a dry run that writes a reviewable summary to scratch storage first.

- **Updates and deletes:** enumerate every live record the write will touch, including indirect effects from cascades and triggers, show them to the user and get approval first. Execute each approved change as its exact action, a conditional `UPDATE` (never an upsert that could recreate a deleted row) or a conditional `DELETE` (never an unbounded clear such as `TRUNCATE`), atomically enforcing each record's immutable identifier, its revision or creation token (when keys can be reused) and the full approval predicate, including conditions on related records.
- **Inserts:** get approval on the enumerated input rows, caller-supplied IDs included. Execute them as conflict-failing inserts, never an upsert or replace, and report database-assigned IDs afterward.
- **Before committing,** inside the same transaction, verify that the complete set of direct and indirect affected records matches the approved set. Roll back or abort and report the mismatch if it differs or if the store cannot enforce or verify those bounds atomically. Run mixed batches in one transaction so any mismatch rolls back the whole batch.
- **Report** the exact IDs or scope verified, never "nothing happened", and never generalize from a sample. A code revert undoes neither written data nor triggered side effects such as scheduled jobs or outbound messages.

Do not automatically resume, re-queue or retry aged stuck work such as queued email, payments or provisioning. It is usually stuck for a reason; surface each item for a human decision.
