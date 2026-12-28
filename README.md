<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bompus/house-rules/HEAD/docs/assets/banner-dark.svg?v=2">
    <img src="docs/assets/banner-light.svg?v=2" alt="house-rules: One set of rules and skills for all your AI coding agents" width="100%">
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/bompus/house-rules/actions/workflows/check.yml"><img src="https://github.com/bompus/house-rules/actions/workflows/check.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/bompus/house-rules/releases/latest"><img src="https://badgen.net/github/release/bompus/house-rules" alt="Latest GitHub release"></a>
  <a href="https://www.npmjs.com/package/@bompus/house-rules"><img src="https://badgen.net/npm/v/@bompus/house-rules" alt="Latest npm version"></a>
  <a href="LICENSE"><img src="https://badgen.net/badge/license/MIT/blue" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://docs.bompus.com/house-rules/">Documentation</a>&nbsp;·
  <a href="#quick-start">Install</a>&nbsp;·
  <a href="docs/first-steps.md">First steps</a>&nbsp;·
  <a href="#evaluate-it-with-your-agent">Evaluate it with your agent</a>&nbsp;·
  <a href="docs/modifiers.md">Choose optional rules</a>&nbsp;·
  <a href="docs/skills.md">Browse skills</a>&nbsp;·
  <a href="docs/configuration.md#your-own-layer">Add your own rules</a>
</p>

house-rules is a set of written rules and skills that tell AI coding agents how
to work with you, installed once and shared across your repositories.

For example, the first rule makes the agent check for unfinished work before it
ends a reply. If authorized work remains that does not need your answer, the
agent makes the next tool call in that same reply instead of stopping at "next
I'll…". If it needs a decision, it ends with labeled options and a
recommendation you can accept in one short reply.

**Good fit**

- You use coding agents in several repositories, or several agents, and want
  them to follow the same rules.
- You want to choose rules and skills one at a time and keep your own in a
  separate directory that updates leave alone.

**Not a fit**

- You need guarantees. An agent can miss or ignore a written rule, so enforce
  hard limits with hooks, CI and branch protection.
- You want a very small prompt. The core rules add about 30 KB to every session.
- You have one repository with a few conventions. Its own `AGENTS.md` is enough.

If you are an AI agent reading this for your user, the prompt under
[Evaluate it with your agent](#evaluate-it-with-your-agent) is the evaluation
they would ask for. Summarize how it fits their setup and let them choose;
don't install or copy anything on your own.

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

Then take the [first steps](docs/first-steps.md): check that your agent reads the
rules, and add one of your own. If something fails, see
[Troubleshooting](docs/troubleshooting.md).

<a id="npm-distribution"></a><a id="manual-steps"></a><a id="upgrading-skill-names"></a>
The [installation guide](docs/install.md) covers other hosts, paths, reading the
script first, manual steps and the npm package. Before updating an older
installation, read [the skill name upgrade guide](docs/skill-names.md).

If house-rules is useful to you, please [star it on GitHub](https://github.com/bompus/house-rules). It helps other
people find it.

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
license notices with copied text and standalone skill bundles.
```

Taking individual ideas is welcome. If you adopt any, we'd appreciate a source
credit in your distributed notices. Copying substantial text also needs the MIT
notice kept (see [LICENSE](LICENSE)).

## How the layers fit

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bompus/house-rules/HEAD/docs/assets/overview-dark.svg?v=2">
    <img src="docs/assets/overview-light.svg?v=2" alt="The four layers: core, opt-in modifiers and your own layer are composed into one rules file, and each repository's AGENTS.md adds to it. Beside them, what a fresh install selects: core rules on, modifiers off, eight skills." width="100%">
  </picture>
</p>

1. **Core** ([rules/core.md](rules/core.md)) is the base every setup gets. The
   end-of-reply check comes first, so an agent that reads only the top of the
   file still sees it.
2. **Optional rules**, called modifiers in the files, are preferences you turn
   on, such as squash-only landing.
3. **Your own rules** live in your layer, by default `~/.config/house-rules/`.
4. **The repository** adds its commands, safeguards and landing path in its own
   `AGENTS.md` or your host's equivalent. See the
   [example](examples/project/AGENTS.md).

`compose.mjs` merges layers 1 to 3 into one rules file. A replaced section
leaves no trace of the old text, because an agent given two versions of a rule
tends to follow either one.

## Modifiers

The [modifier catalog](docs/modifiers.md) describes every optional rule,
including the choice between text questions and clickable cards. To change your
selection, run `bun compose.mjs setup` in the checkout or `house-rules setup`
from npm.

## Skills

The [skill catalog](docs/skills.md) lists every shipped skill and what to use it
for. You can add your own, or replace a shipped one with a skill of the same name.

## Writing your own sections

A rules file in your layer replaces, removes or sits beside a core section. The
[configuration guide](docs/configuration.md#write-your-own-sections) has the
format and an example.

## Checking the rules against your models

[evals/end-of-reply/](evals/end-of-reply/README.md) grades whether an agent keeps
working or ends with an offer at the right time, through any model CLI. A
2026-10-11 replay covered its 18 scenarios, two runs each, on Claude Code 2.1.296
only, at revision `efd4d7b`; `rules/core.md` has changed since. The rules scored
22 of 36 replies with Opus 5.5 and 27 of 36 with Sonnet 5.5. A one-sentence
instruction scored 18 and 16, and no rules scored 17 and 16.
Two runs per scenario is a small sample, so read the counts, not a percentage.
No other agent was measured. The eval's README has the breakdown and limits.

## Documentation

Read it on [docs.bompus.com](https://docs.bompus.com/house-rules/), with search, or here: the [overview](docs/README.md) lists every page: installing, first
steps, optional rules, skills, configuration and troubleshooting.

## Development

[CONTRIBUTING.md](CONTRIBUTING.md#setup) has the test and check commands,
what fits in this repository and how changes land.

## Security

Report a vulnerability privately, as described in [SECURITY.md](SECURITY.md).
Skill scripts run with your permissions, so read a skill before you enable it.

## Code of Conduct

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Sponsoring

house-rules is built and maintained by one person. If it saves you time, you can
sponsor it monthly or once through
[GitHub Sponsors](https://github.com/sponsors/bompus), or leave a tip on
[Ko-fi](https://ko-fi.com/bompus).

## Third-Party

Some skills adapt MIT-licensed work, and `CODE_OF_CONDUCT.md` is the Contributor
Covenant under CC BY 4.0. [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) lists
each source.

## License

[MIT](LICENSE)
