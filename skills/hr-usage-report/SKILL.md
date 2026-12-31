---
name: hr-usage-report
description: Measure agent usage by provider, model and role from local Claude Code, Codex and OpenCode records, and chart model comparisons. Use for quota or cost questions.
---

# Usage report

Answer quota and model-role questions from measured usage and published
evidence, then show the result as charts and tables. Run the scripts from this
skill's directory with Bun.

## 1. Measure where usage went

```bash
bun scripts/usage-by-model.ts --days 7 [--providers claude,codex,opencode] [--claude-projects <dir,dir>] [--codex-sessions <dir,dir>] [--opencode-db <path>] [--prices <api.json>] [--json]
```

It reads Claude Code transcripts (`projects` under `~/.claude` and under every
other `~/.claude_*` or `~/.claude-*` configuration directory, so sessions run
with a separate `CLAUDE_CONFIG_DIR` count; `--claude-projects` replaces that
list), Codex rollouts (`sessions` and `archived_sessions` under `~/.codex` and
every sibling `~/.codex_*` or `~/.codex-*` configuration directory, so sessions
run with a separate `CODEX_HOME` count; `--codex-sessions` replaces that list)
and the OpenCode database (both v2 `session_v2`/`session_message` tables and
legacy `session`/`message` tables, deduplicated by message id; `--opencode-db`
overrides the path), all read-only and local.

It prices each request at [models.dev](https://models.dev) list rates, including
long-context tiers, and splits usage by provider, model and role: main session,
subagent, advisor. Without `--prices` it downloads `https://models.dev/api.json`;
that request carries no local data. Use `--since <ISO>` for a fixed start.

Read the output beside the provider's live quota readings:

- **Shares, not dollars.** List price stands in for subscription quota; no
  provider publishes the conversion. Say so in the report.
- **Cache reads.** When cache reads dominate a row's cost, context length, not
  the model's output, drives usage. Compare the main-request context median
  with the session-start median: the gap is conversation growth; the start is
  fixed overhead (system prompt, rules, tool schemas).
- **Advisor rows.** Each advisor call re-reads the whole transcript uncached at
  the advisor's rates; a few calls can outweigh many main turns.
- **Cross-provider work.** The same table shows what the author's sessions and
  another vendor's reviewer each cost.
- **Unpriced models.** The summary lists models models.dev has no price for;
  report them rather than dropping them.

## 2. Separate fewer tokens from more steps

```bash
bun scripts/turns-per-task.ts --since 2026-10-15 --compare 2026-10-25 [--by model|origin] [--json]
```

A task is one human prompt; a turn is one main-chain API response before the next
prompt. It reads the same Claude Code transcript roots as `usage-by-model.ts`
(`--claude-projects` replaces them) and ignores tool results and locally generated
replies. A falling output-per-request total has two shapes: the model writes less per
turn, or each ask takes more turns. Only the second means the work per task grew.

Output and cache reads per turn average individual responses, not per-task averages, so a
long run is not outvoted by short asks. A prompt replayed into a second transcript file,
as a resumed session writes it, counts once. Subagent transcripts saved in their own `subagents/` files
are counted and reported as excluded: each carries its own prompt, so its turns are that
agent's task rather than extra turns of the ask it served.

Read it beside the model mix. A shift toward a larger model raises output per task and
lowers turns per task without any behavioral change, so compare slices matched on model
(`--by model`) and prompt origin. Medians describe the typical ask; means and p95 show
the long automated runs that dominate cost, so quote both. One prompt is not one project
goal — three asks about one goal count as three tasks — so say which definition a number
uses.

## 3. Pick evidence by question

| Question                              | Evidence                                                             | Read                                                                |
| ------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Quality per dollar for implementation | Agentic coding boards that publish effort, harness and cost per task | Score against cost at every effort; cost per solved task            |
| Review and bug finding                | Bug-finding boards with run counts per row                           | The effort curve; treat single runs as noisy                        |
| Raw speed                             | Output tokens per second                                             | Generation speed only                                               |
| Task speed                            | Boards that time whole tasks                                         | Time to finish; a model that generates faster can still take longer |
| Fit for your own work                 | A known-answer trial on your own tasks (`hr-benchmarking`)           | Correctness and model time per task shape                           |

Compare models at the same effort and harness, or say they differ. A vendor
table that sets one model's top effort against another's lower effort is not a
matched comparison. Keep token speed and task time in separate charts; never
infer one from the other.

## 4. Render the report

Write a data file, then:

```bash
bun scripts/render-report.ts <data.json> <out.html>
```

The page is self-contained, follows the host's theme variables when it is
embedded, and falls back to a dark surface. `assets/example-report.json` uses
every section type.

The data file declares `series` once, so each model keeps one color across
every chart in the report: up to three colored series with slots 0 to 2, and at
most one `"reference": true` series drawn dashed and neutral. The renderer
rejects a fourth colored series because no fourth hue passes the color-vision
check on the dark surface against the other three. Compare more models in a
second report file.

Section types:

- `curve`: points with `x`, `y`, `label`, `tip` per series; `xLog`, domains,
  ticks and axis affixes. Use for score against cost across efforts.
- `ladder`: `categories` (usually efforts) and `values` per series, `null` for a
  missing row, optional `notes` such as run counts.
- `bars`: `rows` of `label`, `key`, `value`, optional `display` and `tip`.
- `pair`: two sections side by side, such as token speed beside task time.
- `table`: `columns` and `rows`; a cell may be `{ "text", "verdict": "yes" | "maybe" | "no" }`;
  `numeric` lists right-aligned column indexes.

End with one verdict table per model or role: role, key evidence with numbers,
verdict. Name the evidence date in the title, and apply any model or effort
limits the user has set before recommending a configuration.
