## Design audiences

Judge a design by users, then agents, then developers, never at the cost of security, validation or a stated requirement; report what the lower-ranked group gives up. For agents: no interactive prompts and parseable output. Apply these rules when designing or changing an MCP server, CLI or agent-facing tool:

- **Errors that teach without leaking:** Input errors name the field path, rule, accepted form and next step without echoing values that may carry secrets (such as URLs, tokens or endpoint identifiers).
- **Primary tool first:** Make the primary tool do more with the inputs agents already pass before adding another tool or relying on server instructions and descriptions. Keep tools exposed.
- **Served surface and previews:** Judge each tool by the served `tools/list` and the client's compacted preview, not the source schema alone: state when to use the tool in the opening sentence (~240 characters) so truncated previews stay clear.
- **Admission limits vs. delivery budgets:** Separate admission limits (hard format, security or resource refusals) from delivery budgets (inline size caps that never refuse, returning a summary plus a paging or retrieval pointer to the full result).
- **Error signaling:** Return `isError: true` only for hard refusals (security, path) and real malfunctions; for an expected or recoverable condition, such as an unindexed project, return success-shaped guidance on the next step.
