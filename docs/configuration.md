# Configure house rules

Use `bun compose.mjs config help` to see the commands. Node 22+ supports the same
interface. The CLI manages the existing `house-rules.json`; it keeps personal
layers, independent skill names and unrelated settings.

## Guided selection

Run `bun compose.mjs setup --config <config-path>` in a terminal. Node 22+ supports
the same command. The numbered flow uses ordinary line input; `--plain` selects
the same flow. Both input and output must be terminals. Redirected input or
output prints scripting instructions and exits 2 without saving. Use
`setup --json` for the existing read-only `config status --json` report.

Modifiers and skills have stable row numbers while searching. Use `toggle N`
or `toggle NAME`, with several choices separated by spaces. `search TEXT`,
`clear search`, `show selected` and `show all` change visibility only.
`help N` shows the full description, source and invocation policy.
Excluding a skill name excludes its personal override as well as the shipped
copy. Exclusions without a current source remain in the configuration.

Turning on a rule also selects the skills it expects. During the same setup
session, turning off the last rule that needs a skill restores its previous
selection. If you toggle a skill yourself, your choice takes precedence.

Use `questions core|default|plain|coded|cards` for question preferences; these modifiers
are handled together rather than as individual toggles. `next` moves from
modifiers to skills, then review. `back` keeps the draft. Only `save` on review
writes configuration. Before a save attempt, `cancel`, end of input or Ctrl-C
leaves it unchanged.
A new config with no selection changes is not created.

Review includes personal rule origins and an equivalent `config set` command.
The command uses POSIX quoting on Unix and PowerShell quoting on Windows.
Personal prose can override the selected preferences; setup does not interpret
or edit it. Existing composition errors still block saving. Unknown stored
modifiers can be removed, and a question preset can repair its prerequisite.
Malformed configuration, legacy skill names and invalid layers require repair
outside setup.

If another writer changes configuration before save, setup preserves the
draft intent and refuses the stale write. Use `refresh` to compare that intent
with the fresh configuration, then explicitly save again. It never saves a
fresh comparison automatically. Saving preserves custom keys and their meaning;
the writer formats JSON, so existing whitespace is not preserved.

If verification fails after saving, configuration may already have changed.
Inspect `config status` or use `refresh` before another save. Cancelling ends
the session without undoing an earlier save attempt.

Setup saves selections only. Recompose output separately, then connect the
chosen hosts. It does not install, update, repair or remove managed output.

## Browse and inspect

```bash
bun compose.mjs config catalog --config <config-path>
bun compose.mjs config status --config <config-path>
bun compose.mjs config validate --config <config-path>
```

`setup` initially shows current selections, or every choice while nothing is selected. Search for relevant additions or
use `show all` to browse the complete catalog. Review and saving do not require
a catalog-wide decision.

`catalog` shows modifiers, skills and rule sections. `status` shows enabled
selections and effective personal sources. Both use aligned tables, with color
in a terminal and stacked rows on narrow screens. `NO_COLOR` disables color.
Use `--json` for structured output without terminal styling.

A missing config is treated as an empty selection without creating files.
Modifiers are opt-in. Fresh installers copy the sample config with eight skills
and no modifiers. A missing config or an existing config without `skills.include`
keeps the full shipped set. The default config path is the same as the composer
uses. Pass `--config` to choose another.

`skills.include` is an optional list of shipped skill names. An empty list selects
no shipped skills; later shipped additions stay off unless listed. Unknown names,
malformed lists and duplicates are errors. Personal layer skills still load and
override shipped skills, even when the shipped name is absent from the list.
`skills.exclude` takes precedence across every layer. Supply an array of unique,
non-empty names, even for one exclusion (for example, `["hr-code-review"]`).
Existing independent names,
layers and custom settings retain their behavior. The catalog remains complete
so you can discover additions without enabling them.

Status distinguishes configured question preferences from effective rule
sources. Personal rules can override those preferences. Neither status nor
validation proves what a running agent has loaded.

## Preview and save

```bash
bun compose.mjs config set --config <config-path> \
  --enable-modifier shared-host-load --disable-skill hr-read-reddit --questions coded
```

`set` previews by default. It shows the selection changes, composition summary,
personal rule overrides and current revision. Repeat the exact command with
`--apply --expect <revision>` to save the reviewed change. Read the new revision
from the result before another write.

Toggle flags can repeat. Enable or disable modifiers with `--enable-modifier`
and `--disable-modifier`; skills use `--enable-skill` and `--disable-skill`.
Enabling a skill removes its exclusion. When `skills.include` exists, enabling
a shipped skill also adds it to that list. Enabling a personal-only skill does
not add a shipped name. Disabling adds an exclusion, retaining the include list,
unrelated exclusions and custom settings. Configs without an include list keep
their existing selection behavior.

| Question preset       | What you get                               | Enabled offer modifiers             |
| --------------------- | ------------------------------------------ | ----------------------------------- |
| `--questions core`    | House default: the core rules' own wording | none                                |
| `--questions default` | Model default                              | `model-default-questions`           |
| `--questions plain`   | Text only                                  | `text-only-questions`               |
| `--questions coded`   | Text only, with short reply codes          | `coded-offers`                      |
| `--questions cards`   | Clickable choices when available           | `coded-offers` and `question-cards` |

`core` is the state of a config with no question modifier, and the way back to it
from any other preset: it removes all four question modifiers. The core rules let
the host's question tool be used, with the whole decision in the card and the
step-by-step text offer complete. `default` adds no instruction about how to ask:
the model and host ask questions their usual way, which on some hosts means
clickable choices and on others plain text, and it drops the core rules' text
offer format, so it changes the composed rules. Text only is an explicit choice,
so a config that has none of these modifiers no longer means text only.
`default` and `plain` cannot combine with each other, `coded-offers` or
`question-cards`.

Question presets preserve other modifiers. Choose a preset or explicit offer
modifier toggles, rather than combining both in one command. Cards still depend
on the agent host, provider and model. Review any personal Offers override
before saving; the CLI does not rewrite personal prose.

### What each question choice costs

Pick with these in mind; none of them is free.

- **Text only.** A text question creates no pending request on the host, so a host
  that shows pending questions (an "awaiting input" marker in a thread list,
  notifications, an answer queue) cannot show it. The user finds it by reading, and
  with many sessions that is slow. A typed answer also carries no structured
  selection. T3 Code's thread list is an example of a host that shows pending
  questions only for cards; a request for a marker that persists is open at
  [pingdotgg/t3code discussion 29634](https://github.com/pingdotgg/t3code/discussions/29634).
- **Clickable choices.**
  - A message that steers the thread can cancel its pending card; on T3 Code a
    steering send did so within seconds, while a queued send left the card pending
    ([issue 26841](https://github.com/pingdotgg/t3code/issues/26841), closed
    with a fix for Claude threads; an agent that takes a steer only by
    restarting its turn can still lose the card). Queue messages
    to a thread with a pending question where the host allows it; the
    `cross-session-relay` rule says so.
  - Text written before a card may not display on some hosts
    ([issue 28775](https://github.com/pingdotgg/t3code/issues/28775), closed as a duplicate), so each card
    stands alone: its question names any material kept in the text offer, which stays
    complete beside it, and each option says what it decides.
  - Some hosts expose no card tool to some providers
    ([issue 22736](https://github.com/pingdotgg/t3code/issues/22736), closed as not planned), and a card can be
    dismissed or skipped.
- **Model default.** Behavior varies by host and model: some ask with cards, some in
  text, and the same session can change between them.

To repair invalid modifier selections, preview changes that produce a valid
selection. `--questions` can repair the offer dependency; `--disable-modifier`
can remove an unknown modifier already stored in the config. Malformed config
structure, unknown enables and unknown disables absent from the config remain
errors.

`preview` accepts the same selection flags without saving. Add `--rules` to
print the composed rules, or `--json` for the full report. Unknown choices,
contradictory flags, malformed config and composition errors stop the command
before it writes configuration. Older skill names need the
[skill name upgrade](skill-names.md) before composition.

## Optional panel preferences

Use `--panel-file <json>` with `config preview` or `config set` to replace only
the configuration's `panel` section. The input contains the complete preferences
object, without a surrounding `panel` key. It must be a regular JSON file.

```json
{
  "version": 1,
  "profile": "balanced",
  "roles": [
    { "id": "correctness", "candidates": ["review-primary", "review-alternative"] },
    { "id": "contrarian", "candidates": ["challenge-primary"] }
  ],
  "policy": {
    "fallback": "approved-only",
    "roundLimit": 1,
    "meteredRoutes": "explicit-approval-required",
    "distinctFamilies": true,
    "excludeAuthorFamily": true,
    "allowReducedPanel": false
  }
}
```

```bash
bun compose.mjs config preview --config <config-path> --panel-file <panel-json>
bun compose.mjs config set --config <config-path> --panel-file <panel-json> \
  --apply --expect <reviewed-config-revision> --expect-panel <reviewed-input-revision>
```

Preview shows the entire previous and proposed panel section, including ordered
alternatives. Explicit apply replaces that section; it does not merge role lists.
Normal selection flags can accompany a panel replacement, with both changes
covered by the same revision guard. `--rules` cannot accompany `--panel-file`
because rule output would hide the panel replacement preview.
Panel input has its own SHA-256 revision. Apply requires `--expect-panel` from
the preview as well as the config revision, so an edited input file cannot
silently replace reviewed preferences. A changed input requires another preview.

Version 1 requires `version`, a non-empty ordered `roles` array and `policy`.
Each role has a unique `id` and a non-empty ordered `candidates` array without
duplicates. Role IDs and candidate aliases start with a lowercase letter, use
only lowercase letters, digits and hyphens, and contain at most 64 characters.
Aliases refer to future local bindings; they are not provider/model identifiers.
The optional `profile` is `quick`, `balanced` or `deep`. It records a preference,
not a measured performance tier or a seat-count default.

Policy requires `fallback` (`none` or `approved-only`), a positive safe-integer
`roundLimit`, and `meteredRoutes` (`included-only` or
`explicit-approval-required`). Optional `distinctFamilies`, `excludeAuthorFamily`
and `allowReducedPanel` are booleans. An omitted policy option is unspecified,
not permission to bypass a host or project limit. Unknown fields and unsupported
versions fail an explicit panel operation before configuration writes.

The preview reports `proposed`; an explicit save reports `configured`.
Both report readiness as `unverified`. This feature stores preferences only.
It does not discover or resolve providers, verify quota or effective effort,
enforce policy at runtime, enable a skill, change subscriptions or invoke models.
Exact routes and effort choices belong to local bindings, outside this portable
schema; the `hr-code-review` skill's `panel-plan.mjs` resolves preferences and
bindings into seats without calling a model ([contract](../skills/hr-code-review/references/panel-plan.md)). To choose or change seats with the agent, ask it to set up or change your review panel; the skill's [setup procedure](../skills/hr-code-review/references/panel-setup.md) suggests seats from dated recommendations and saves nothing until you confirm. Saving preferences does not authorize spending or waive review gates.

Ordinary setup, composition and selection operations preserve existing `panel`
data without adopting or validating it, including older unrelated uses of that
key. Before replacing such data, review the full preview. Other selections and
custom keys are retained. Credentials and provider configuration do not belong
in the panel input. Input validation checks structure, not secret detection.

## Write safeguards

Saving requires the revision reported by status or preview. A stale revision
fails without overwriting a newer config. Cooperating CLI writers share an
exclusive `<config-path>.lock` file; a competing writer fails immediately.
The CLI writes a sibling temporary file, then replaces the config atomically.
Repeated requests leave an unchanged config's bytes and modification time alone.
A missing config is created only by explicit apply.

Manual editors do not share the lock. Avoid editing the config while a CLI
write runs. The CLI checks again before replacement, but cannot exclude a
manual write racing that final replacement. It refuses symlink config files.
If an interrupted writer leaves a lock, inspect its recorded process ID and
confirm that writer has ended before removing the lock. The CLI never removes
another writer's lock automatically.

## Compose and connect

Saving changes only configuration. Recompose with the existing composer or run
the installer again. When the composed skills changed, the installer keeps the
previous composed skills directory under a dated name; when they match, it keeps
nothing extra. Manual `--skills-out` still requires an empty or absent directory.

```bash
bun compose.mjs --config <config-path> --out <rules-path> \
  --skills-out <new-skills-directory>
```

Connecting or copying that output to agent hosts remains a separate setup
step. Use `hr-house-rules-setup` for the guided workflow. Custom rule prose
still belongs in layer fragments; the protected completion sections stay
required.

## Your own layer

Your layer is a directory, by default `~/.config/house-rules/`. `house-rules.json`
names the modifiers you enable, `rules/` holds your own sections, and `skills/`
holds your own skills. A skill there replaces the house-rules skill of the same
name.

The config's other keys are optional. `layers` lists layer directories relative
to the config (default `["."]`, its own directory). `skills.include`,
`skills.exclude` and `skills.independent` choose skills; see
[Browse and inspect](#browse-and-inspect) and the
[skill name guide](skill-names.md).

### Write your own sections

A rules file in your layer starts with frontmatter that names one operation
and a core heading, followed by its own `## ` heading:

```markdown
---
after: Implementation economy
---

## My tooling

Use pnpm for JavaScript projects unless the repository uses another manager.
```

The operations are `replaces:`, `after:`, `before:` and `removes:`; a
`removes:` file has no body. A file without frontmatter is added at the end.
Frontmatter may also hold `description:`, `requires:` (a comma-separated
list of skills the section relies on; the core rules and any modifier that relies
on skills declare them, and composing warns when one is not in the composed
set) and `reference:` (a procedure file the section links to; see
[reference output](#reference-output)) and `core:` (`true` or `false`: whether the
sections the file adds must stay in the always-on text; see
[core sections](#core-sections)); any other key is an error. Files apply
in name order, after the modifiers.

Composition fails on a duplicate heading, an unknown target or any attempt to
replace the end-of-reply check.

## Core sections

A section can be marked core: it holds a safeguard that nothing makes an agent go and read, so it must stay in
the always-on text. In `rules/core.md` the front matter key `core:` lists the headings of the core rules'
sections that are core (write a comma inside a heading as `\,`); in a modifier or personal rule file `core: true` marks every section the file adds
(`core: false` unmarks, and a replacement keeps the mark of the section it replaces unless it says
otherwise). A heading that `core:` names but the rules do not have is an error.

`"coreFirst": true` in the configuration file puts the core sections first, in their order, then the others
in theirs; "End of every reply" stays first. Hosts that cut the rules at a size limit then cut the sections that
are not core first. It is off by default, so the order of an existing configuration does not change. The
`--sizes` listing shows the core sections and the bytes of each group.

## Reference output

`--out rules.md` writes selected procedure references to a sibling
`house-rules-references/` directory. Keep that directory beside the rules file
when copying it to a host. References do not depend on `skills.include` or
`skills.exclude`. Core Landing, Reporting, GitHub Actions, Visuals, Repository work, Coordination and isolation,
Durable notes, Implementation economy and Writing always contribute their references; enabled modifiers contribute theirs. A section with a reference keeps a short
excerpt in the rules (its safeguards and a "before X, read Y" pointer) and the full text in the
reference; the rules without `--out` carry the full text inline. Reporting is also bundled with `hr-what-next` for standalone
skill use. Excluding that skill does not remove the core reference. A personal replacement suppresses the resource it replaces.

The `multi-agent` modifier exports its complete agent-work procedure when enabled,
including review follow-ups and cleanup qualification. It remains independent
of selected skills; enabling reference output does not enable the modifier.

Agents often start work without opening these files. In a checkout, the optional Claude Code hook
`scripts/reference-reminder.mjs` names the right one the first time a session edits code, delegates work or
opens a pull request. Its header shows how to register it.

To see how large each part of the output is, run `house-rules --config <path> --sizes`
(`bun compose.mjs --config <path> --sizes` in a checkout). It writes nothing and prints one
tab-separated line per part, in output order: bytes, kind and name (the name is everything after the
second tab, so a heading that itself contains a tab stays readable). The kinds are `preamble`, `section`
(by heading), `core` (the sections marked core, again, in the same order), `subtotal` (`core sections`, `other sections`
and `core prefix`: the bytes of the preamble, the core sections and the blank lines between them, which is the front of the
written rules under `coreFirst`), `reference` (a reference file, not the `manifest.json` beside them) and `total` (the whole
rules file). The numbers are those of a run with `--out` and the default references directory, so a
section that exports a procedure counts only its pointer. `--sizes` cannot be combined with `--out`,
`--skills-out`, `--references-out` or `--list`.

Use `--references-out <directory>` with `--out` to choose another destination;
links are rendered relative to the rules file. Keep both locations available.
Stdout and ordinary composition/configuration API calls retain full inline
procedures, so existing preview and copy-only workflows need no bundle.

A hash manifest permits repeat exports and updates to previously generated
files. Modified, missing or unrecognized files in that directory stop generation
before output writes. Reconcile them explicitly; generation never removes old
procedure files or unrelated files. Output directories must not overlap.

Core rule frontmatter may name one `reference` or a comma-separated `references`
list relative to `rules/core.md`. Use only one form; list paths and section headings
must be distinct and non-empty. Each target must be a regular file within the
source layer, with one level-2 heading matching the core section holding its
mandatory link. Default composition expands that section;
linked output retains its safety boundaries and reading trigger. Modifier
references use the same validation and output inventory.

For low-level `compose(coreText, fragments)`, use `loadFragments` for personal
layers so reference paths retain their source ownership. Directly parsed shipped
modifiers are recognized only when their label and body match the shipped file.
