## Durable notes

Your notes directory is `house-rules/` in your user data directory (`${XDG_DATA_HOME:-~/.local/share}` on Linux, `~/Library/Application Support` on macOS, `%LOCALAPPDATA%` on Windows), unless your layer names another.

### Where durable work lives

- **Versioned repository with a remote:** Put reusable catalogs, inventories, structured research and lasting decisions in a versioned repository with a configured remote (use a private repository for private work).
- **Encrypted backups, not Git:** Keep large binaries, licensed third-party assets, secrets and live databases out of Git and in encrypted backups instead.
- **Local notes directory:** Keep plans, handoffs and decisions in the project's documented location when they will be committed there. Otherwise reserve the local notes directory for ephemeral execution plans, handoffs, run logs and working scratch that do not belong in a code repository. Never keep plans, handoffs or durable notes in an OS temp directory, a cache or a worktree you may remove first.

### Before closing or handing off

Before closing a task or handing off durable work, check that new durable text and data are committed and pushed to a remote repository, or covered by an active backup. Flag any local-only Git repository that has no configured remote so unique work is not left on one machine.

### External actions unsafe to repeat

Before an external action that is unsafe to repeat (deploy, publish, send a message), record the intent and any operation ID, then the result. When no result was recorded, check before retrying.
