---
description: Live data mutations default to dry-run output, enumerate exact affected records for approval before running, never generalize from a sample and never auto-retry aged stuck work.
after: Safety and privacy
core: true
---

## Live data writes

Do not run live `INSERT`, `UPDATE`, `DELETE` or equivalent state-mutating commands
against production or shared operational data unless the user explicitly authorized
the write. Default to a dry run that writes a reviewable summary to scratch storage
first.

Enumerate every live record an update or delete will touch—including indirect
effects from cascades and triggers—show them to the user and get approval before
running the write. Execute each approved change as its exact action—conditional
`UPDATE` (never an upsert that could recreate a deleted row) or conditional
`DELETE` (never an unbounded bulk clear such as `TRUNCATE`)—atomically enforcing
each record's immutable identifier, its revision or creation token (when keys can
be reused) and the full approval predicate, including conditions on related
records.

Inside the same transaction before committing, verify that the complete set of
direct and indirect affected records (including any cascade or trigger writes)
matches the approved set, and roll back or abort and report the mismatch if it
differs or if the store cannot enforce or verify those bounds atomically.

For inserts, enumerate and get approval on the proposed input rows (including
any caller-supplied IDs), execute them as conflict-failing inserts (never an
upsert or replace that could modify or delete an existing record), and report
database-assigned IDs afterward when applicable. Run mixed batches in one
transaction so any mismatch rolls back the whole batch. A code revert undoes
source changes, not written data or triggered side effects such as scheduled
jobs or outbound messages.

Never generalize from a sample: checking a handful of IDs and finding them
unaffected says nothing about records you did not enumerate. Report the exact IDs
or scope verified, never "nothing happened".

Do not automatically resume, re-queue or retry aged stuck work such as queued
email, payments or provisioning. Aged stuck items are usually stuck for a reason;
surface them for a human decision per item.
