# Install house rules

The [README](../README.md#quick-start) has the one-line installers. This page
covers what they do, reading them first, npm and the manual steps.

## Read the script before it runs

```bash
curl -fsSLO https://raw.githubusercontent.com/bompus/house-rules/main/install.sh
less install.sh
sh install.sh
```

```powershell
irm https://raw.githubusercontent.com/bompus/house-rules/main/install.ps1 -OutFile install.ps1
notepad install.ps1
powershell -ExecutionPolicy Bypass -File install.ps1
```

## What the installer does

The script picks the newest Bun 1.4 or newer it finds on `PATH` or in a
version manager's directory, otherwise the newest Node.js 22 or newer. It
clones this repository to `~/.local/share/house-rules` (or pulls it when it is
already there), copies `examples/person/house-rules.json` to
`~/.config/house-rules/` when you have no config yet, and composes
`~/.config/house-rules/rules.md` and `~/.config/house-rules/composed-skills`.
Those are the default paths: a set `XDG_DATA_HOME` replaces `~/.local/share`,
and a set `XDG_CONFIG_HOME` replaces `~/.config`. On Windows the checkout goes
to `%LOCALAPPDATA%\house-rules` and the config to
`%USERPROFILE%\.config\house-rules`.
The fresh config selects eight skills and no modifiers.
Updates preserve your existing config. An explicit `skills.include` list keeps
later shipped additions off until selected. Browse the full
[skill catalog](skills.md) only when you want more choices.

On a later run, if the composed skills changed, it keeps the previous skills
directory under a dated name instead of deleting it; if they match, it says so
and keeps nothing extra. It never edits an agent host's files. The comment at
the top of `install.sh` lists the environment variables that change its paths
or runtime; `install.ps1` takes the same variables. Some skill scripts need Bun
even when Node.js composes the rules.

## Connect your agent

Claude Code reads
`@~/.config/house-rules/rules.md` on its own line in `~/.claude/CLAUDE.md`;
other hosts take a copy in their user-level rules file, with the
`house-rules-references/` directory placed beside it. Written rules link to the
procedures in that directory, which hold detail; an agent may act without opening
one, so each guard stays written in the rules themselves. Stdout and configuration
previews keep the procedures inline. See [reference output](configuration.md#reference-output). To change modifiers or
skills, change to the checkout directory and run `bun compose.mjs setup`.
Node 22+ remains supported for npm consumers. Review the numbered
choices and use `save` to change only the configuration. Setup then prints the
command that applies the selection: the installer for a checkout, or
`house-rules --config` for the npm package.
The [configuration CLI guide](configuration.md) covers status, previews,
question preferences, optional panel preferences and safe writes. The
`hr-house-rules-setup` skill preserves selections, offers relevant additions and connects
hosts, and asks before it touches a host file.

## npm

`@bompus/house-rules` is published to npm. The package provides the
`house-rules` composition and configuration commands. Installation has no
lifecycle hooks and does not connect an agent host or change its settings.

```bash
npm install --global @bompus/house-rules
house-rules --list
house-rules config help
house-rules --config ./house-rules.json --out ./rules.md --skills-out ./composed-skills
```

Create your configuration before composing. The
[configuration guide](configuration.md) describes the available choices.
The package bundles rules, skills, their resources and documentation. With the
npm package, run `house-rules setup` to change modifiers or skills. Git-based
installers follow the default branch; npm follows published versions.

## Manual steps

To keep the checkout somewhere else, run the same steps by hand. The commands use `bun`; `node` runs them the same way.

```bash
git clone https://github.com/bompus/house-rules.git
cd house-rules
bun compose.mjs --list
mkdir -p ~/.config/house-rules
cp examples/person/house-rules.json ~/.config/house-rules/
bun compose.mjs --config ~/.config/house-rules/house-rules.json \
  --out ~/.config/house-rules/rules.md --skills-out ~/.config/house-rules/composed-skills
```

To recompose later, move or remove the old `composed-skills` directory first,
because `--skills-out` must be empty or absent. `compose.mjs` writes the rules
file, a `house-rules-references/` directory beside it (or at `--references-out`)
when the rules include reference procedures, and `--skills-out` when given. It never deletes anything.

## Copying rules or skills elsewhere

When distributing a rules-only output, carry this checkout's `LICENSE` and
`THIRD_PARTY_NOTICES.md` alongside it. Copy them into an explicit destination
and reconcile existing notice files before replacing them. A full
`--skills-out` export already includes both at its root. When copying one
skill, keep its entire directory, including any `NOTICE.md` and `LICENSE`.
Personal layers must also carry notices required by their own sources.

## Upgrading skill names

All shipped skill names use `hr-`. Before updating an older installation,
follow [the skill name upgrade guide](skill-names.md) to preserve exclusions
and personal overrides. Composition stops on ambiguous old names before
writing output. Host links and copies need a separate update.
