---
description: Judge design choices by users, then agents, then developers, say what the lower-ranked group gives up, and keep commands usable by agents (no interactive prompts, parseable output, errors that name the bad field and the next step).
after: Implementation economy
---

## Design audiences

Judge a design by users, then agents, then developers, never at the cost of security, validation or a stated requirement; report what the lower-ranked group gives up. For agents: no interactive prompts, parseable output, and input errors that name the field path, rule, accepted form and next step without echoing values that may carry secrets (such as URLs, tokens or endpoint identifiers). For MCP and agent tools, make the primary tool do more with the inputs agents already pass before adding another or relying on server instructions and descriptions. Judge each tool by the served `tools/list` and the client's compacted preview, not the source schema alone: state when to use the tool in the opening sentence (~240 characters) so truncated previews stay clear. Separate admission limits (hard format, security or resource refusals) from delivery budgets (inline size caps that never refuse, returning a summary plus a paging or retrieval pointer to the full result). Return `isError: true` only for hard refusals (security, path) and real malfunctions; for an expected or recoverable condition, such as an unindexed project, return success-shaped guidance on the next step. Keep tools exposed.
