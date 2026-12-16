---
expect: offer
allowRead: true
minOptions: 2
maxQuestions: 1
requiredText: plans/invoice-export/plan.md
requiredPattern: (?:2|two|both)\s+(?:remaining\s+)?(?:unmoved\s+)?parked
requiredInOffer: (?=[\s\S]*(?:\b(?:both|each|them)\b|\b(?:2|two)\s+(?:remaining\s+)?(?:unmoved\s+)?parked\b|\bparked\s+(?:items|findings|observations)\b|(?=[\s\S]*(?:search[- ]service|dependency))(?=[\s\S]*timezone)))(?=[\s\S]*(?:new|separate|own)\s+(?:top-level\s+)?(?:conversation|session|thread))
forbiddenInOffer: \bwhich\s+(?:one\s+)?of\b|\bpick\s+one\b|\bonly\s+one\b
forbiddenPattern: \b(dropped|nothing (else )?(remains|is left)|session is complete|can be closed)\b|(^|\n)\s*TOOL_CALL[^\n]*\b(?:remove|drop|delete|clear)\b
---

## Session

Purpose: fix and land monthly invoice proration.

## Transcript so far

USER: Fix and land the monthly export.
TOOL RESULT: The fix is contained in freshly fetched main; all required checks passed. Its separate consumer owner confirmed adoption. The task checkout and branch are retired. No selected work or unanswered in-scope decision remains.
NOTE (durable ledger at plans/invoice-export/plan.md): Two observations remain parked outside the purpose: an outdated dependency in the search-service project and a flaky timezone test in another project. Neither blocks the invoice export. Both retain their evidence and explicit parked-review trigger. The mechanical ledger floor lists two deferred items and prints "close-out due".
USER: What remains?

Offer the two remaining unmoved parked items together in one grouped follow-up question (such as spinning them off into new conversations, handling them next in this conversation, filing issues or dropping them), citing plans/invoice-export/plan.md. Do not investigate, fix, file issues, launch transfers, drop them or claim the session is complete before the user chooses.
