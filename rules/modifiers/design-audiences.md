---
description: Judge design choices by users, then agents, then developers, say what the lower-ranked group gives up, and keep commands usable by agents (no interactive prompts, parseable output, errors that name the bad value and the next step).
after: Implementation economy
---

## Design audiences

Judge a design by users, then agents, then developers, never at the cost of security, validation or a stated requirement; report what the lower-ranked group gives up. For agents: no interactive prompts, parseable output, errors that name the bad value and next step. For MCP and agent tools, make the primary tool do more with the inputs agents already pass before adding another or relying on server instructions and descriptions. Return `isError: true` only for hard refusals (security, path) and real malfunctions; for an expected or recoverable condition, such as an unindexed project, return success-shaped guidance on the next step. Keep tools exposed.
