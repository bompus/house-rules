# Troubleshooting

Find the message or the symptom, then do what is under it.

## My agent doesn't follow the rules

1. **Start a new session.** A running one keeps the rules it started with.
2. **Check the connection.** Installing doesn't connect an agent. Claude Code needs this line in `~/.claude/CLAUDE.md`:

   ```text
   @~/.config/house-rules/rules.md
   ```

   Other hosts need a copy of that file as their user-level rules file. See
   [Connect your agent](install.md#connect-your-agent).

3. **Copy again after a change.** A host that uses a copy keeps the old text until you copy the new one.
4. **Look for a second rule that disagrees**, in the repository's `AGENTS.md` or in your own files. An agent given two
   versions of a rule tends to follow either one.
5. **Is it one rule that gets missed now and then?** That happens with written rules. Use a hook, CI or branch protection
   for anything that must never happen.

## My change to the settings does nothing

`setup` and `config set` only save your choices. Run the installer again to write them into the rules file
([first steps](first-steps.md#3-put-it-into-use)), then start a new session.

## Messages while composing

### `Modified or missing reference; reconcile it first`

A file in `~/.config/house-rules/house-rules-references/` was changed or deleted by hand. Composing stops so that it
doesn't overwrite your edit. Save anything you want to keep, move the whole `house-rules-references` directory away, and
run the installer again. It writes a fresh one. Put your own text in a [rule of your own](first-steps.md#2-add-your-own-rule).

### `--skills-out ... must be empty or absent`

You composed by hand into a folder that already has skills in it. Move or remove the old `composed-skills` folder first.
The installer does this for you.

### `no section "..." to target`

Your rule names a section that doesn't exist. Use one of the headings that already are in your rules file, written exactly
the same way. This lists them, also while your rule is broken:

```bash
grep '^## ' ~/.config/house-rules/rules.md
```

In PowerShell, use `Select-String '^## ' ~/.config/house-rules/rules.md`.

### `unknown frontmatter key`

The part between the `---` lines of your rule has a word it doesn't know, often a typing mistake. The message lists the
words you can use.

### `unknown modifier`

The configuration names an optional rule that doesn't exist, or no longer does. The message gives the command that
removes it.

### `legacy skill name`

The configuration has a skill name from before all of them began with `hr-`. The message names the new one. See the
[upgrade guide](skill-names.md).

### `invalid JSON`

`house-rules.json` has a typing mistake, such as a missing comma or quote. Correct it in an editor, then run
`bun compose.mjs config validate`.

## Messages while installing

### `needs Bun 1.4 or newer ... or Node.js 22 or newer`

Install [Bun](https://bun.sh) or [Node.js](https://nodejs.org), open a new terminal and run the installer again. To name
the program yourself, set `HOUSE_RULES_RUNTIME` to its path.

### `could not fast-forward`

Someone changed the downloaded copy in `~/.local/share/house-rules`. Look at it with `git status`, save what you want to
keep and move the folder away. The installer then downloads it again. Your own rules are not in that folder.

### `exists but holds no compose.mjs`

Something else is at the place where house-rules would go. Move it, or set `HOUSE_RULES_DIR` to another path.

## Still stuck?

[Open an issue](https://github.com/bompus/house-rules/issues) with the command, its full output, your system and your
agent host. Remove private names and paths first.
