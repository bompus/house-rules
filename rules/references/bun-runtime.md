## JavaScript and TypeScript runtime

Run JavaScript (`.js`, `.mjs`, `.cjs`) and TypeScript with Bun by default,
including existing scripts, inline utilities, skill helpers, package tasks,
scheduled commands and validation. Use Node only when the user explicitly
requests it, including a selected Node comparison, or a concrete technical
requirement needs it. Record the request or technical evidence before running
Node. An old example, a Node shebang, `node:` imports, `@types/node`, or missing
Bun does not establish that requirement.

Check the runtime selected by subprocess argv and executable headers. A Bun
parent does not change an explicit `node` child, and `bunx` can honor a package's
Node shebang. Use the Bun executable for owned utility children; preserve
explicit Node consumer tests. Establish compatibility before forcing a
third-party tool onto Bun. Keep frozen evaluation inputs and historical records
unchanged unless their selected scope authorizes a change.

Use existing command guards and repository checks to enforce the selected
runtime at execution and maintenance boundaries. State their coverage limits;
a guidance file alone does not block a wrong command.

Bun's documentation can describe features the installed Bun lacks, or whose behavior differs in it.
Check `bun <command> --help` on the installed Bun, and its version, before relying on a documented
command or flag. `bun fmt` and `bun check` run a `fmt` or `check` script from `package.json` when there is one;
pass `--no-script` to run Bun's own tool.

In `bunfig.toml` under `[install]`, `exact = true` writes exact versions, `auto = "disable"`
keeps `bun <script>` from installing a missing import while it runs, and
`minimumReleaseAge`, in seconds (`259200` is three days), holds back a new release
while a compromised one is usually withdrawn. Exclude from that wait only what must follow the installed
Bun, such as `@types/bun`. Commit the lockfile with the version change.

`spawnSync` returns when every process holding its stdout or stderr pipe has
exited, not when the command has. A background child (`server &`) that inherits
either pipe blocks the call until it ends, so redirect both
(`>/dev/null 2>&1`) or stop the child.

A contributor or CI job lacking Bun is not a reason to choose another runtime.
Name Bun as a prerequisite in the repository's contributing guide and install it
in CI with a pinned `oven-sh/setup-bun` step. When running Bun inside a checkout
that tracks another package manager's lockfile (such as an upstream npm
repository), verify before pushing that no stray `bun.lock` or `bun.lockb` was
added.

When a caller parses pure JSON from stdout, keep stdout separate from stderr
diagnostics and pass `--silent` to `bun run` (`bun run --silent <name>`) when
the package task's command echo must also be suppressed, rather than bypassing
the `package.json` entry and dropping its arguments or lifecycle steps.
Single-quote inline `bun -e '...'` programs so the shell does not expand `$`
expressions before Bun sees them. Update `patches/*.patch` through
`bun patch <pkg>@<ver>`, verify the package name and version in the exact
directory Bun prepares before editing it, and commit that same directory with
`bun patch --commit <dir>`, rather than hand-editing the patch file; record
the upstream issue and drop condition beside each patch.
