# Contributing

Issues and pull requests are welcome: a rule an agent misreads, a modifier
or skill that would help other setups, a bug in `compose.mjs`.

## What fits

House-rules is a practical starting point for ordinary development with AI
coding agents. Include guidance for common work or a recurring failure with a
clear benefit over existing rules, tools and skills.

For a new rule, modifier or skill, show:

1. The concrete problem and representative developer task.
2. The existing alternative and why it is insufficient.
3. Evidence for the behavior, including when it should stay inactive.
4. Its cost in setup choices, loaded context, dependencies and maintenance.
5. Why it belongs here rather than in personal or project guidance.

Portability and explicit invocation alone do not establish a reason to include
a workflow. Prefer improving existing guidance or tools. Keep speculative
procedures and personal operating habits in their own layers.

Always-on rules must be broadly useful and preserve project choices. Default
skills must support routine work with little setup. Specialist additions need
a concrete shared use case and stay out of fresh defaults. Introduce them when
the relevant task arises; setup should not require choosing from the catalog.

Everything here must work for anyone's projects. Leave out names of private
projects or repositories, local paths, home directories and credentials. A
preference only some users want belongs in an opt-in modifier, not in
`rules/core.md`.

When you change rule wording, say in the pull request which agent behavior
it changes and how you saw it. The end-of-reply eval in `evals/end-of-reply/`
is one way to show it.

## Setup

```bash
node --test test/*.test.mjs   # composer and eval grader
bun test --parallel=4 ./test/     # the same under Bun; without ./ Bun also runs skills/*/test/
bun test --parallel=4 ./skills/   # skill scripts
npm run check:package -- --bun   # npm tarball: packs, installs, runs the CLI
bun install && bun run check     # format, lint and type check
```

`npm run check` runs `bun fmt` (Bun 1.4.4 or later), oxlint, `bun --check`, ruff, shfmt,
shellcheck and `check:docs`. Apart from the two Bun commands, the JavaScript tools are pinned dev dependencies. Ruff 0.17.1, shellcheck 0.11.0
and shfmt 3.15.0 come from your `PATH`; `scripts/install-check-tools.sh DIR`
installs those versions on Linux x86_64, as CI does. The type check covers every
folder except `node_modules` and the skill test fixtures (`tsconfig.check.json`).

`npm run check` runs `bun fmt --no-script --check`, which reads `.oxfmtrc.json`. The flag keeps
Bun's formatter from running a `package.json` `fmt` script instead. It checks authored Markdown, HTML, JSON, JSONC, YAML, TOML and CSS as well
as JavaScript and TypeScript. The pinned `oxfmt` stays installed for editors that use it.
Test fixtures stay excluded because scanner tests depend on their exact text and line
numbers. Package fields and dependency maps are sorted; script order is preserved.

Tests remove their own fixture directories after each test, including failures.
Set `HOUSE_RULES_TEST_TMP` to an existing directory to choose their scratch root;
otherwise they use the operating system temporary directory. Choose a disk-backed
location when the system temporary directory is RAM-backed.

CI runs these checks on every pull request and on pushes to `main`, and also
runs the tests and the tarball check on Windows.

The local-reference gate runs in `test/guidance-links.test.mjs`. Audit another
checkout with `bun guidance-links.mjs --root <checkout> --repository
owner/repo=<local-checkout>`; repeat `--repository` for other available sources.
Its JSON report identifies GitHub file pointers to replace. When a remote
link deliberately cites current provenance, downloads a file or refreshes
upstream guidance, use one of these comments on that line. Each needs a reason:

- `<!-- local-reference: source <reason> -->`
- `<!-- local-reference: download <reason> -->`
- `<!-- local-reference: remote-refresh <reason> -->`

Pinned history and images are exempt.

## Pull requests

- Keep a change to one topic. A bug fix has a test that fails before the fix.
- A change that users will notice since the last release gets a line under `Unreleased` in [CHANGELOG.md](CHANGELOG.md),
  or changes the line it belongs to. Before the first release, only a new feature does.
- Never commit credentials, customer data, or the names or paths of private projects.

CI runs the checks under [Setup](#setup) too. The maintainer batches approved changes into versioned releases;
each pull request does not need its own version or tag.

## How changes land

The maintainer lands pull requests, and your commits keep you as their author. They are rebased onto `main`,
which is then fast-forwarded. Contributions are
licensed under the MIT licence in `LICENSE`. When you adapt someone else's
work, record its source and applicable licence notices in `THIRD_PARTY_NOTICES.md`.
A skill copied on its own must carry those notices inside its bundle, such as
`NOTICE.md` or `LICENSE`. Keep source references in instructions when they help
the task; pure credit belongs in the notices.

## Conduct

Participation is covered by the [Code of Conduct](CODE_OF_CONDUCT.md).
