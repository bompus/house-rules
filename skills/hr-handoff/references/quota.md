# Read quota on request without a model turn

Use this procedure only when the user explicitly requests a quota reading.
Check only the requested provider and model. Use fresh host telemetry first;
otherwise run the helper once from this skill's directory using the session's
CLI environment:

```sh
bun scripts/check-quota.ts <codex|claude|agy|grok|cursor> <current-model-id>
```

Pass the session's **actual** model id: the helper picks some buckets from it
(for example the Claude Fable weekly window). The helper inherits the caller's
account/profile environment; it does not prove that a standalone CLI login
matches a host or wrapper session's selected provider configuration. Verify
that association before treating its reading as this session's quota.

The agent must not read or print credential files. The helper alone may read
the CLI-owned session file to call that CLI's billing URL, and must never
print tokens or dump auth JSON. If unverified, report the reading as CLI-only
without attributing it to the session. This helper does not enable automatic
session quota detection or routine unavailable-reading notices.

The helper uses only the provider's quota-read interface below. It makes no
thread/user/model turn, disables Claude hooks/MCP/IDE discovery and persistence,
limits its output read to 1 MiB, and kills/reaps only its own child after a
20-second deadline (plus at most one second for cleanup). It prints only selected
daily/weekly/monthly quota fields, current model, status and observation time. It
installs no timer or background monitor; the active agent must run or receive the
check.

`lowQuota: true` means a returned applicable daily, weekly, or monthly window has less than 5%
remaining. `available` means at least one such window was read, not that every
possible limit was covered. Missing, invalid or expired windows are omitted;
missing model-specific coverage stays unknown. A reading given as a 0–100
used percentage means `remaining = 100 - used`; unidentified buckets do not
count.

Which window belongs to the current session (the helper output names the
windows; this list maps them to sessions):

- Codex weekly applies to a Codex session
- Claude overall weekly applies to a Claude session
- Claude Fable weekly applies only when that session uses Fable
- AGY daily/weekly/monthly applies only to the current model's Gemini or Claude/GPT group
- Grok Build daily/weekly/monthly applies to a Grok session; GrokChat does not trigger it
- Cursor Models monthly applies to auto-bucket models; Cursor API monthly applies to API-bucket models
- Devin CLI/Desktop has no verified quota-read interface; the rule does not trigger for a Devin session

Two helper-output readings need no lookup: Codex
duration must explicitly be 10,080 minutes (primary/secondary positions do not
identify duration), and Cursor models of unknown bucket default to Models.
Neither token/cost totals nor five-hour usage is subscription quota. Keep
readings and account details out of version control.

If the protocol, CLI executable, authentication or selected model bucket is
unavailable, stop that check and use host telemetry or a user report. Do not
send `/usage` as a model prompt, start another provider to ask it its balance,
invent other endpoints, `cat` credential files, or repeatedly retry. An inability
to check quota does not itself block the user's authorized work.

## Verified interfaces and limits

These observations are from Linux CLI installations. Recheck affected
interfaces after a provider upgrade or configuration change; do not assume the
CLI protocol is stable. Native Windows execution has not been verified.

| Provider | Observed interface                                                                  | Verification limit                                                                                                      |
| -------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Codex    | `app-server --stdio`, `account/rateLimits/read`                                     | Live read returned an explicitly weekly primary window; no model turn                                                   |
| Claude   | Stream JSON `control_request`, `get_usage`                                          | Live read returned overall weekly and explicitly named Fable windows; no model turn; experimental control API           |
| Cursor   | `POST api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage` via helper | Live read returned monthly `autoPercentUsed`/`apiPercentUsed`; no model turn; tokens never printed                      |
| OpenCode | `stats`                                                                             | Help describes token/cost statistics; no subscription-quota command verified                                            |
| AGY      | `agy -p /usage --output-format json`                                                | Live read returned per-group daily/weekly/monthly `remaining_fraction`; 0 turns and 0 tokens; five-hour buckets omitted |
| Grok     | `GET cli-chat-proxy.grok.com/v1/billing?format=credits` via helper                  | Live read returned weekly `creditUsagePercent` plus `GrokBuild`/`GrokChat` windows; no model turn; tokens never printed |
| Devin    | none verified                                                                       | CLI 3000.10.21 exposes no usage/quota subcommand; the Desktop usage page is not an agent-readable interface             |

Offline regression checks, including quota scope, threshold, stalled/malformed
children and sanitized output:

```sh
bun test skills/hr-handoff/test/quota.test.js
```
