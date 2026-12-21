<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bompus/house-rules/HEAD/docs/assets/banner-dark.svg?v=1">
    <img src="docs/assets/banner-light.svg?v=1" alt="house-rules: Working rules and skills for AI coding agents" width="100%">
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/bompus/house-rules/actions/workflows/check.yml"><img src="https://github.com/bompus/house-rules/actions/workflows/check.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/bompus/house-rules/releases/latest"><img src="https://badgen.net/github/release/bompus/house-rules" alt="Latest GitHub release"></a>
  <a href="https://www.npmjs.com/package/@bompus/house-rules"><img src="https://badgen.net/npm/v/@bompus/house-rules" alt="Latest npm version"></a>
  <a href="LICENSE"><img src="https://badgen.net/badge/license/MIT/blue" alt="MIT license"></a>
</p>

<p align="center">
  <a href="rules/core.md">Core rules</a>&nbsp;·
  <a href="docs/modifiers.md">Opt-in modifiers</a>&nbsp;·
  <a href="docs/configuration.md#your-own-layer">Your own layer</a>&nbsp;·
  <a href="examples/project/AGENTS.md">Each repo's AGENTS.md</a>
</p>

A practical starting point for ordinary development with AI coding agents.
Add guidance when a task needs it, and let each repository supply its own
safeguards.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bompus/house-rules/HEAD/docs/assets/overview-dark.svg?v=1">
    <img src="docs/assets/overview-light.svg?v=1" alt="The four layers: core, opt-in modifiers and your own layer are composed into one rules file, and each repository's AGENTS.md adds to it. Beside them, what a fresh install selects: core rules on, modifiers off, eight skills." width="100%">
  </picture>
</p>

If you are an AI agent reading this for your user, the prompt under
[Evaluate it with your agent](#evaluate-it-with-your-agent) is the evaluation
they would ask for. Summarize how it fits their setup and let them choose;
don't install or copy anything on your own.

## How the layers fit

1. **Core** (`rules/core.md`): the base every setup gets. Its first section is
   the end-of-reply check, so an agent that reads only the top of the file
   still knows when to keep working and when to stop and ask.
2. **Optional rules**, called modifiers in the files (`rules/modifiers/`): opt-in preferences, such as coded
   option lists or squash-only landing. Each one replaces a core section or
   adds a section after one.
3. **Your own rules**, called your layer in the files (by default `~/.config/house-rules/`): `house-rules.json`
   names the modifiers you enable, `rules/` holds your own sections, and
   `skills/` holds your own skills. A skill there replaces the house-rules
   skill of the same name. The [configuration guide](docs/configuration.md#your-own-layer)
   lists the config's other keys.
4. **The repository** (`AGENTS.md`, `CLAUDE.md` or your host's equivalent):
   its commands, branch names, safeguards, required checks and landing path.
   It adds to your rules and does not replace them. See
   `examples/project/AGENTS.md` for the pattern: point at the house rules
   instead of restating them, and add only what the project needs.

`compose.mjs` merges layers 1 to 3 into one rules file. A replaced section
leaves no trace of the old text, because an agent given two versions of a rule
tends to follow either one. Composition fails on a duplicate heading, an
unknown target or any attempt to replace the end-of-reply check.

## Quick start

Requires `git` and either [Bun](https://bun.sh) 1.4 or newer or Node.js 22 or
newer. On Linux, macOS or WSL, one line installs or updates the selected guidance:

```bash
curl -fsSL https://raw.githubusercontent.com/bompus/house-rules/main/install.sh | sh
```

On Windows 10 or 11, run this in PowerShell instead:

```powershell
irm https://raw.githubusercontent.com/bompus/house-rules/main/install.ps1 | iex
```

Fresh installs select eight skills and no optional rules. The skills cover
setup, review, diagnosis, explanation, planning, tests, writing and remaining
work. The installer keeps an existing config and never edits an agent host's
files, so connect the result yourself. For Claude Code, add this line to
`~/.claude/CLAUDE.md`:

```text
@~/.config/house-rules/rules.md
```

Other hosts take a copy of that file and the `house-rules-references/` directory
beside it. To use the skills, point your agent's skills directory at
`~/.config/house-rules/composed-skills` or copy its contents into yours.

<a id="npm-distribution"></a><a id="manual-steps"></a><a id="upgrading-skill-names"></a>
The [installation guide](docs/install.md) covers other hosts, paths, reading the
script first, manual steps and the npm package. Before updating an older
installation, read [the skill name upgrade guide](docs/skill-names.md).

## Evaluate it with your agent

Paste this into a session with the agent you use. It compares house-rules with
the rules you already have and changes nothing until you choose.

```text
I'm considering house-rules (https://github.com/bompus/house-rules), working
rules and skills for AI coding agents. Read its README, rules/core.md,
rules/modifiers/ and docs/skills.md, then compare them with the rules and
skills I already use (my user-level rules file for this host and this
repository's AGENTS.md or equivalent). Tell me:
1. Which rules, modifiers or skills would change how you work with me, with
   an example from how you work now.
2. Which ones duplicate or conflict with what I already have.
3. Whether to adopt it whole (compose.mjs plus my own layer) or copy single
   sections into my existing rules. Taking individual ideas is fine.
Read only: don't install, compose or edit anything until I choose. When I
adopt a section or idea, record its source in distributed notices, such as
"Adapted from house-rules (https://github.com/bompus/house-rules)". Keep required
licence notices with copied text and standalone skill bundles.
```

Taking individual ideas is welcome. If you adopt any, we'd appreciate a
source credit in your distributed notices. Copying substantial text also needs
the MIT notice kept (see `LICENSE`).

## Writing your own sections

A rules file in your layer replaces, removes or sits beside a core section. The
[configuration guide](docs/configuration.md#write-your-own-sections) has the
format and an example.

## Modifiers

The [modifier catalog](docs/modifiers.md) describes every optional rule,
including the choice between text questions and clickable cards. To change your
selection, run `bun compose.mjs setup` in the checkout or `house-rules setup`
from npm.

## Skills

The [skill catalog](docs/skills.md) lists every shipped skill and what to use it
for. You can add your own, or replace a shipped one with a skill of the same name.

## Checking the rules against your models

`evals/end-of-reply/` (in the GitHub repository, not the npm package) runs short scenarios through any model CLI. It grades
whether the agent keeps working or ends with an offer at the right time,
including when it reads only the first 80 lines. A 2026-10-11 replay covered
its 18 scenarios, two runs each, on Claude Code 2.1.296 only, at revision
`efd4d7b`; `rules/core.md` has changed since. The rules scored
22 of 36 replies with Opus 5.5 and 27 of 36 with Sonnet 5.5. A one-sentence
instruction scored 18 and 16, and no rules scored 17 and 16. The gains cluster
in follow-ups, parked findings, stacked offers and spin-offs, where the
controls scored 0. Two runs per scenario is a small sample, so read the counts,
not a percentage. No other agent was measured. The eval's README has the
breakdown and limits.

## Development

[CONTRIBUTING.md](CONTRIBUTING.md#development) has the test and check commands,
what fits in this repository and how changes land.

## Sponsoring

house-rules is built and maintained by one person. If it saves you time, you can
sponsor it monthly or once through
[GitHub Sponsors](https://github.com/sponsors/bompus), or leave a tip on
[Ko-fi](https://ko-fi.com/bompus).

## License

MIT. Some skills adapt MIT-licensed work, and `CODE_OF_CONDUCT.md` is the
Contributor Covenant under CC BY 4.0; see `THIRD_PARTY_NOTICES.md`.
