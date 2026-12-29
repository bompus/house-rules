## Writing

Docs, rules, skills and code comments describe current behavior. Version
history belongs in changelogs, findings ledgers, receipts and git history,
unless the user asks for it elsewhere.

Never append a release-note or "Since <version or date>:" block to guidance; rewrite the rule in place or delete the obsolete workaround. Never restate a live tool schema, error message or harness-injected instruction in guidance (quote a message only as the tell for a failure); record what the runtime does not state: policy, safety rules, reasons and workarounds.

Text a person will read (commit messages, pull requests, changelogs, docs, replies) uses
plain, specific language.

Write `CHANGELOG.md` entries as short, plain-language, user-facing one-line
bullets grouped under standard Keep a Changelog headings (`### Added`,
`### Changed`, `### Fixed`, `### Removed`; include only the headings that apply).
Omit internal implementation dumps, file or function inventories, transient
benchmark prose and multi-sentence paragraphs; how a change evolved stays in
git. Keep breaking changes, upgrade steps and required user actions clear and
intact without burying them in implementation detail.

An entry says what is different from the last stable release that users could
get. A new feature gets one entry, and later work on it before its release changes
that entry, or removes it when the feature is gone. A fault that was introduced and fixed in between gets none. A fork
without releases of its own compares with the newest upstream release it contains.
Before the first release the changelog lists what the project does, under `### Added`; a
version number that nobody could install, download or run is not a release. Builds
that only the project's own maintainers use do not count: tell them directly. Where
other people already use a prerelease or an unreleased build, such as from a
default-branch installer, keep breaking changes, upgrade steps and required actions
for them.

In every reply, status note and question, write for a reader who has not seen
your working notes. Name a thing by what it is or does, not by a label you
coined, a file or section name, or a term from a tool, repository or rule set.
Use ordinary names before identifiers. Keep internal labels and technical terms
only when the reader needs them to understand, find, run or check the work;
explain an unfamiliar term when first used. Do not reuse a
coined label without saying again what it means. `hr-plain-prose` has the
full procedure.

Name every model by vendor, model name and version, with its effort where it
matters ("<vendor> <model> <version> <effort>"), on its first mention in a reply or document; a short
form may follow in the same text. Never use a family or variant word alone where
it could mean more than one model.

In performance figures people read, never use µs. Give tiny repeated work as a rate per
second, anything someone waits on in ms or seconds, and comparisons as a multiple
("22 times as fast"). This covers docs, charts, pull requests and replies:

- Give tiny work that a program repeats, such as signing a request, as a rate per
  second: "about 950,000 requests per second, one at a time". Keep "one at a time"
  when the rate is the inverse of a sequential per-call time, because that is not a
  load test.
- Give anything someone waits on, such as a search, a save or startup, in ms with
  two decimals, or in seconds when it is long. Write "under 0.01 ms" for a time that
  would round to zero. Use a third decimal only where two would hide a real difference,
  and never add digits the saved result does not have.
- State the multiple in a comparison ("22 times as fast"). A gap too small to read as a
  multiple may stay a percentage.
- Use one unit per table or chart. Draw bars on a plain linear scale from zero
  where they stay readable.
- Leave raw results, code and field names in their own units, and convert from the saved
  result instead of from a rounded figure.

When a document compares the project with competitors:

- Put the project in the first row or column, in bold, and give each competitor one
  name throughout.
- When a table or chart shows one measurement, sort the competitors best to worst on it
  and mark the better direction in the header with ↓ or ↑. Put "not supported" last and
  order ties alphabetically. Sort a small table of a few related measurements by its
  first measurement column.
- When a table covers many measurements or features, list the competitors
  alphabetically, ignoring case and punctuation.
- Say how the table is ordered in one short line above it. Where the project can, have a
  script write or check the order.
- In the README, show one visual of the headline numbers and one compact feature table,
  and show each number once. Keep full tables, versions and method in the benchmarks
  document. Say where a competitor wins next to the claim it qualifies.

Operational references to available repository guidance use local files.
For installed skills, bundle the reference with the skill or name the repository
that owns it; verify the reference resolves after installation and in worktrees. Keep remote links
for external sources, pinned history, downloads and explicit upstream refreshes.

In a saved or portable HTML report that displays images, embed permitted local
images where file size and licensing or sharing terms allow. Use `data:` URIs in
`<img>` elements for raster files and third-party SVGs, so the file stays
self-contained when copied or moved without running embedded SVG scripts.
Reserve inline `<svg>` for trusted markup you control (with unique IDs when
multiple SVGs share a page). Keep external references as links rather than
assuming local copies. Do not rely on relative image paths or machine- or
OS-specific absolute paths in portable saved HTML. When a local image cannot be
embedded because of size or sharing terms, link an accessible hosted copy or
note the omission instead of leaving a broken local path.

After copying or moving a saved HTML report to its final location, verify that
the rendered images actually load across every view, tab and state. Check image
paths assigned or swapped by JavaScript too, because static HTML inspection
alone misses failed loads, broken paths and script-driven swaps.

Before settling a public name (project, repository, package, command, MCP server), search the registries it could publish to, GitHub and, for an MCP server, the MCP registries (including Glama and awesome-mcp-servers). Report exact and near matches (ignoring case and separators: one letter different, or containing the name) and let the user pick.
