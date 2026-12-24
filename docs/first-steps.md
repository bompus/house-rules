# First steps

You have [installed house-rules](../README.md#quick-start). Now check that your agent reads the rules, add one of your
own, and turn on an optional one.

Run the commands in the folder the installer downloaded: `~/.local/share/house-rules`, or `%LOCALAPPDATA%\house-rules`
on Windows. They use `bun`; `node` runs them the same way. With the npm package, type `house-rules` instead of
`bun compose.mjs`, and [compose](install.md#npm) where this page runs the installer.

## 1. Check that your agent reads the rules

Start a new session with your agent and ask:

```text
Which house rules are you following? Name the first section and the file you read it from.
```

It should name "End of every reply" and the file you connected. If it doesn't, see
[My agent doesn't follow the rules](troubleshooting.md#my-agent-doesnt-follow-the-rules).

## 2. Add your own rule

Your rules live in `~/.config/house-rules/rules/`, one Markdown file for each. Updates never touch them. Create
`~/.config/house-rules/rules/my-tooling.md`:

```markdown
---
after: Implementation economy
---

## My tooling

Use pnpm for JavaScript projects unless the repository uses another manager.
```

The top part says where the rule goes: after the section called "Implementation economy". A rule can also replace or
remove a section ([all the ways](configuration.md#write-your-own-sections)).

Check it:

```bash
bun compose.mjs config validate
```

The answer includes `Configuration and composition are valid.`

## 3. Put it into use

Run the installer again. It updates house-rules and writes your rule into `~/.config/house-rules/rules.md`:

```bash
sh install.sh
```

On Windows, run `powershell -ExecutionPolicy Bypass -File install.ps1`.

If your agent uses a copy of the rules file, copy it again, with the `house-rules-references` directory. Then start a new
session, because a running one keeps the rules it started with.

## 4. Turn on an optional rule

```bash
bun compose.mjs setup
```

It lists the optional rules, then the skills, by number. `show all` shows every one, `help 3` explains number 3,
`toggle 3` switches it and `next` goes on. Nothing changes until you type `save` on the review page. Then run the installer
again, as in step 3.

Start with a few. Each optional rule makes the text your agent reads in every session longer.

## Which rule wins?

What you tell the agent in the conversation comes first. A repository's own `AGENTS.md` adds its commands, safeguards and
checks to your rules. An agent can still miss a written rule, so use hooks, CI and branch protection for anything that
must never happen.
