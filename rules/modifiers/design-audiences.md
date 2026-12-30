---
description: Judge design choices by users, then agents, then developers, say what the lower-ranked group gives up, and keep commands usable by agents (no interactive prompts, parseable output, safe errors naming the bad field and next step); MCP and agent-tool details are in a reference.
after: Implementation economy
reference: ../references/design-audiences.md
---

## Design audiences

Judge a design by users, then agents, then developers, never at the cost of security, validation or a stated requirement; report what the lower-ranked group gives up. For agents: no interactive prompts, parseable output, and safe errors naming the bad field and next step. Return `isError: true` only for hard refusals and real malfunctions, not for an expected or recoverable condition. Before designing or changing an MCP server, CLI or agent tool, read [the agent-tool design reference](../references/design-audiences.md).
