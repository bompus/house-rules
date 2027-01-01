## Durable notes

Your notes directory is `house-rules/` in your user data directory (`${XDG_DATA_HOME:-~/.local/share}` on Linux, `~/Library/Application Support` on macOS, `%LOCALAPPDATA%` on Windows), unless your layer names another.

### Where durable work lives

- **Versioned repository with a remote:** Put reusable catalogs, inventories, structured research and lasting decisions in a versioned repository with a configured remote (private for private work). Keep an existing skill-owned path when a skill reads and writes records there.
- **Encrypted backups, not Git:** Keep large binaries, licensed third-party assets, secrets and live databases out of Git and in encrypted backups instead.
- **Local notes directory:** Keep plans, handoffs and decisions in the project's documented location when they will be committed there, and keep skill-owned record paths where their skill expects them. Otherwise reserve the local notes directory for ephemeral execution plans, handoffs, run logs and working scratch that do not belong in a code repository. Never keep plans, handoffs or durable notes in an OS temp directory, a cache or a worktree you may remove first.

### When stuck, and when you find a fix

- **Search first:** When stuck on an error, blocker or unknown, search the saved records (the project's notes, docs and plans, your notes directory and skill-owned records) by its symptom words before working it out again.
- **Save at once:** When you solve something reusable, save it then, not at closeout, in the record that owns the subject: the words of the symptom, the cause, the fix, the evidence that it worked and the date.
- **Better fix first:** Put a better fix above the earlier one. Keep the earlier one below it with its evidence.

### Before closing or handing off

Before closing a task or handing off durable work, check that new durable text and data are committed and pushed to a remote repository, or covered by an active backup. Apply the same check to durable records written at skill-owned notes paths, and flag any local-only Git repository with no configured remote.

### External actions unsafe to repeat

Before an external action that is unsafe to repeat (deploy, publish, send a message), record the intent and any operation ID, then the result. When no result was recorded, check before retrying.
