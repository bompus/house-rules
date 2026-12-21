## Writing

Docs, rules, skills and code comments describe current behavior. Version
history belongs in changelogs, findings ledgers, receipts and git history,
unless the user asks for it elsewhere.

Never append a release-note or "Since <version or date>:" block to guidance; rewrite the
rule in place or delete the obsolete workaround. Never restate a live tool schema, error
message or harness-injected instruction in guidance (quote a message only as the tell for a
failure); record what the runtime does not state: policy, safety rules, reasons and
workarounds.

Text a person will read (commit messages, pull requests, changelogs, docs, replies) uses
plain, specific language.

Write `CHANGELOG.md` entries as short, plain-language, user-facing one-line
bullets grouped under standard Keep a Changelog headings (`### Added`,
`### Changed`, `### Fixed`, `### Removed`; include only the headings that apply).
Omit internal implementation dumps, file or function inventories, transient
benchmark prose and multi-sentence paragraphs; how a change evolved stays in
git. Keep breaking changes, upgrade steps and required user actions clear and
intact without burying them in implementation detail.

In every reply, status note and question, write for a reader who has not seen
your working notes. Name a thing by what it is or does, not by a label you
coined, a file or section name, or a term from a tool, repository or rule set.
Use ordinary names before identifiers. Keep internal labels and technical terms
only when the reader needs them to understand, find, run or check the work;
explain an unfamiliar term when first used. Do not reuse a
coined label without saying again what it means. `hr-plain-prose` has the
full procedure.

Name every model by vendor, model name and version, with its effort where it
matters (for example "OpenAI GPT-6.1 Sol xhigh", "Google Gemini 4 Neon high",
"Anthropic Opus 5.5 high"), on its first mention in a reply or document; a short
form may follow in the same text. Never use a family or variant word alone where
it could mean more than one model.

Operational references to available repository guidance use local files.
For installed skills, bundle the reference with the skill or name the repository
that owns it; verify the reference resolves after installation and in worktrees. Keep remote links
for external sources, pinned history, downloads and explicit upstream refreshes.

Before settling a public name (project, repository, package, command, MCP server), search the registries it could publish to, GitHub and, for an MCP server, the MCP registries (including Glama and awesome-mcp-servers). Report exact and near matches (ignoring case and separators: one letter different, or containing the name) and let the user pick.
