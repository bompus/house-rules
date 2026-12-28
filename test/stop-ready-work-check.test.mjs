import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decide, evaluate } from "../scripts/stop-ready-work-check.mjs";

const plan = (/** @type {string} */ ledger, status = "active") =>
  `Owner: test\nStatus: ${status}\n## Ledger\n${ledger}\n`;
const READY = plan("- [ ] Write the next step\n- [x] Done; evidence: checked");
const WAITING = plan(
  "- [ ] Write the next step\n- [ ] Land the change; waiting on CI run 12, recheck: 2099-01-01",
);
const DEFERRED_ONLY = plan(
  "- [~] Later work; trigger: user decides\n- [x] Done; evidence: checked",
);
const PATH = "/x/plans/a/plan.md";

const WAITING_LINE = "Checks are running. Waiting.";
const OFFER =
  "**Question 1: Next step?**\n\n- `1a` (Recommended): Land it.\n- `1b`: Drop it.\n\nRecommended: reply `1a` or `go`";

/** @param {...any} lines */
const jsonl = (...lines) => lines.map((line) => JSON.stringify(line)).join("\n");
/** @param {any[]} content */
const assistant = (content) => ({ type: "assistant", message: { role: "assistant", content } });
/** @param {string} text */
const text = (text) => ({ type: "text", text });
/** @param {string} name @param {any} input */
const tool = (name, input) => ({ type: "tool_use", name, input });
const user = { type: "user", message: { role: "user", content: "go" } };

/** @param {Record<string, string>} files */
const reader = (files) => {
  const byPath = new Map(Object.entries(files).map(([path, body]) => [resolve(path), body]));
  return { read: (/** @type {string} */ path) => byPath.get(resolve(path)) };
};

const TODAY = "2026-10-29";
const check = (/** @type {string} */ reply, planText = READY) =>
  decide({ reply, planPath: PATH, planText, today: TODAY });

test("a waiting-line reply with ready work blocks and names the open items", () => {
  const result = check(WAITING_LINE);
  assert.equal(result.block, true);
  assert.match(result.reason ?? "", /1 open item/);
  assert.match(result.reason ?? "", /L4 - \[ \] Write the next step|L4 Write the next step/);
});

test("a coded offer, a stated blocker or trigger, and a handback claim each pass", () => {
  assert.equal(check(OFFER).block, false);
  for (const reply of [
    "Blocked on the user's login; I cannot proceed until it exists.",
    "Blocker: the upstream fix is not released. Reopens when it ships.",
    "The next step needs your decision on the branch name.",
    "Trigger: the 2026-11-01 recheck.",
    "Blocker: CI run 12 is still running.",
    "Blocker: no permission to deploy.",
    "Awaiting your answer about the deployment region.",
    "Recheck on 2026-11-01 when the release is out.",
    "Landed. Nothing remains.",
    "Handed back to the Manager for the adoption step.",
  ]) {
    assert.equal(check(reply).block, false, reply);
  }
});

test("a bare waiting or status line is not a stated blocker", () => {
  for (const reply of [
    "The trigger handler is implemented. Waiting.",
    "I will recheck the build output next.",
    "No blockers: 3 of 5 files complete. Waiting.",
    "Blocker: none. Waiting.",
    "I have not handed back the work. Waiting.",
    "No longer blocked on CI. Waiting.",
    "Still waiting for CI.",
    "Working on it, 3 of 5 files done.",
    "Waiting for the next event.",
  ]) {
    assert.equal(check(reply).block, true, reply);
  }
});

test("an open item that carries a wait, or a plan with only deferred items, passes", () => {
  assert.equal(check(WAITING_LINE, WAITING).block, false);
  assert.equal(check(WAITING_LINE, DEFERRED_ONLY).block, false);
  assert.equal(check(WAITING_LINE, plan("- [x] Done; evidence: checked")).block, false);
  for (const wait of [
    "trigger: reply",
    "blocked-by: #12",
    "owner: another session",
    "awaiting the maintainer",
    "recheck: 2026-11-02",
  ]) {
    assert.equal(check(WAITING_LINE, plan(`- [ ] Item; ${wait}`)).block, false, wait);
  }
});

test("work the plan's own owner holds, or whose re-check is already due, is ready work", () => {
  assert.equal(check("Waiting.", plan("- [ ] Item; owner: test-review")).block, false);
  for (const item of [
    "Item; blocked-by: none",
    "Item; trigger: none",
    "Item; owner: TBD",
    "Item; owner: unassigned",
  ]) {
    assert.equal(check("Waiting.", plan(`- [ ] ${item}`)).block, true, item);
  }
  for (const item of [
    "Item; owner: test",
    "Item; owner: Test",
    "Item; recheck: 2026-10-29",
    "Item; recheck: 2020-01-01",
  ]) {
    assert.equal(check("Working on it.", plan(`- [ ] ${item}`)).block, true, item);
  }
});

test("a due re-check date makes an item ready even when it also names a trigger or another wait", () => {
  for (const item of [
    "Approved, not built: PR 5; trigger: PR 4 lands recheck: 2026-10-29",
    "Item; trigger: upstream release recheck: 2020-01-01",
    "Item; blocked-by: #12 recheck: 2026-10-01",
    "Item; waiting on CI run 12 recheck: 2026-10-28",
    "Item; owner: another session recheck: 2026-10-29",
  ]) {
    assert.equal(check("Working on it.", plan(`- [ ] ${item}`)).block, true, item);
  }
  for (const item of [
    "Approved, not built: PR 5; trigger: PR 4 lands recheck: 2026-10-30",
    "Item; trigger: upstream release",
    "Item; waiting on CI run 12 recheck: 2026-11-01",
  ]) {
    assert.equal(check("Working on it.", plan(`- [ ] ${item}`)).block, false, item);
  }
});

const LONG = `Approved, not built: ${"a long stage description ".repeat(5)}trigger: PR 4 lands`;

test("a due re-check of another owner's work also asks the assistant to check first", () => {
  for (const header of ["", STRICT_HEADER]) {
    const result = check(
      "Working on it.",
      `${header}${plan(`- [ ] ${"a long item ".repeat(8)}owner: worker-2; recheck: 2026-10-29`)}`,
    );
    assert.equal(result.block, true);
    assert.match(result.reason ?? "", /recheck 2026-10-29 is due/);
  }
});

test("a block caused by a due re-check says so, names the date and sends the assistant to check what it waits on", () => {
  for (const header of ["", STRICT_HEADER]) {
    const result = check("Working on it.", `${header}${plan(`- [ ] ${LONG} recheck: 2026-10-29`)}`);
    assert.equal(result.block, true);
    assert.match(result.reason ?? "", /recheck 2026-10-29 is due/);
    assert.match(result.reason ?? "", /check what it waits on and update the record/);
  }
  const plain = check("Working on it.", plan("- [ ] Write the next step"));
  assert.doesNotMatch(plain.reason ?? "", /is due/);
});

test("a plan that is not active passes", () => {
  for (const status of ["paused", "blocked-on-user", "completed"]) {
    assert.equal(
      check(WAITING_LINE, plan("- [ ] Write the next step", status)).block,
      false,
      status,
    );
  }
});

test("a reply that only quotes a satisfying phrase does not pass, and one that quotes a claim is not exempt", () => {
  assert.equal(check('I would say "blocked on the user" here, but no.').block, true);
  assert.equal(check('The checker sees "Question 1" in `1a (Recommended)` text.').block, true);
  assert.equal(check('Quote: "nothing left". Still waiting.').block, true);
  assert.equal(check('Quote: "nothing left". Blocked on CI.').block, false);
  const example = "Example reply:\n```\n" + OFFER + "\n```\nWaiting.";
  assert.equal(check(example).block, true);
  assert.equal(
    check('Example: "Question 1: Continue? `1a` (Recommended): Go; reply `1a`". Waiting.').block,
    true,
  );
});

const STRICT_HEADER = "Stop-check: strict\n";
// One ready item and one that waits: the installed reading passes this plan, the strict one does not.
const MIXED = plan(
  "- [ ] Write the next step\n- [ ] Land it; waiting on CI run 12, recheck: 2099-01-01",
);
const strictPlan = (/** @type {string} */ ledger, status = "active") =>
  `${STRICT_HEADER}${plan(ledger, status)}`;
const STRICT_MIXED = `${STRICT_HEADER}${MIXED}`;
const LIGHT_OFFER =
  "Two ways to go:\n\n- `1a`: Land it now.\n- `1b`: Hold it.\n\nRecommended: reply `1a` or `go`";

test("a strict plan blocks when any open item is ready, and the same plan without the marker passes", () => {
  const strict = check(WAITING_LINE, STRICT_MIXED);
  assert.equal(strict.block, true);
  assert.match(strict.reason ?? "", /1 ready open item\(s\) that name no wait/);
  assert.match(strict.reason ?? "", /Write the next step/);
  assert.doesNotMatch(strict.reason ?? "", /Land it/);
  assert.equal(check(WAITING_LINE, MIXED).block, false);
});

test("a strict plan passes when every open item waits, is deferred, or is closed", () => {
  assert.equal(
    check(
      WAITING_LINE,
      `${STRICT_HEADER}${WAITING}`.replace("Write the next step", "Wait; trigger: x"),
    ).block,
    false,
  );
  assert.equal(check(WAITING_LINE, `${STRICT_HEADER}${DEFERRED_ONLY}`).block, false);
  assert.equal(check(WAITING_LINE, strictPlan("- [x] Done; evidence: checked")).block, false);
  assert.equal(check(WAITING_LINE, strictPlan("- [ ] Item", "paused")).block, false);
});

test("on a strict plan the light offer form counts as an offer; elsewhere it does not", () => {
  assert.equal(check(LIGHT_OFFER, STRICT_MIXED).block, false);
  assert.equal(check(LIGHT_OFFER, READY).block, true);
  assert.equal(check(LIGHT_OFFER, strictPlan("- [ ] Write the next step")).block, false);
  // The acceptance line alone, or options with no acceptance line, is not an offer.
  assert.equal(check("Recommended: reply `1a` or `go`", STRICT_MIXED).block, true);
  assert.equal(check("- `1a`: Land it.\n- `1b`: Hold it.", STRICT_MIXED).block, true);
  assert.equal(check(OFFER, STRICT_MIXED).block, false);
});

test("a strict plan keeps the other reply exemptions", () => {
  for (const reply of [
    "Blocked on the user's login; I cannot proceed until it exists.",
    "Landed. Nothing remains.",
    "Handed back to the Manager for the adoption step.",
  ]) {
    assert.equal(check(reply, STRICT_MIXED).block, false, reply);
  }
  assert.equal(check("Working on it.", STRICT_MIXED).block, true);
});

test("the strict marker counts only in the plan header", () => {
  const inLedger = plan(
    "- [ ] Write the next step\n- [ ] Land it; waiting on CI\n- Stop-check: strict",
  );
  assert.equal(check(WAITING_LINE, inLedger).block, false);
  const bold = `**Stop-check:** strict\n${MIXED}`;
  assert.equal(check(WAITING_LINE, bold).block, true);
  const lateHeader = `${"\n".repeat(41)}${STRICT_HEADER}${MIXED}`;
  assert.equal(check(WAITING_LINE, lateHeader).block, false);
});

test("only an exact marker line in the header switches a plan to strict", () => {
  const body = "Owner: test\nStatus: active\n";
  const ledger = "## Ledger\n- [ ] Write the next step\n- [ ] Land it; waiting on CI\n";
  for (const marker of [
    "Stop-check: strict-disabled",
    "Stop-check: strictly",
    "  Stop-check: strict",
  ]) {
    assert.equal(check("Working on it.", `${body}${marker}\n${ledger}`).block, false, marker);
  }
  const fenced = `${body}## Notes\n\`\`\`\nStop-check: strict\n\`\`\`\n${ledger}`;
  assert.equal(check("Working on it.", fenced).block, false);
  const fencedPreamble = `${body}\`\`\`\nStop-check: strict\n\`\`\`\n${ledger}`;
  assert.equal(check("Working on it.", fencedPreamble).block, false);
  const taggedInside = `${body}\`\`\`text\n\`\`\`js\nStop-check: strict\n\`\`\`\n${ledger}`;
  assert.equal(check("Working on it.", taggedInside).block, false);
  assert.equal(check("Working on it.", `${body}Stop-check: strict\n${ledger}`).block, true);
  assert.equal(check("Working on it.", `${body}Stop check: strict\n${ledger}`).block, true);
});

test("a fenced example is not a light offer on a strict plan", () => {
  for (const fence of ["~~~", "````"]) {
    const reply = `Example output:\n${fence}\n${LIGHT_OFFER}\n${fence}\nWorking on it.`;
    assert.equal(check(reply, STRICT_MIXED).block, true, fence);
  }
  // Unmarked plans keep the legacy text, which counts a tilde-fenced coded offer.
  assert.equal(check(`~~~\n${OFFER}\n~~~\nWorking on it.`, READY).block, false);
});

test("a light offer needs its acceptance code to be one of the coded options", () => {
  const offerWith = (/** @type {string} */ accept) =>
    `- \`1a\`: Land it.\n- \`1b\`: Hold it.\n\n${accept}`;
  for (const accept of [
    "Recommended: reply `1a` or `go`",
    "**Recommended:** reply `1B` or `go`",
    "Recommended combination: reply `1a, 1b` or `go`",
  ]) {
    assert.equal(check(offerWith(accept), STRICT_MIXED).block, false, accept);
  }
  for (const reply of [
    offerWith("Recommended: reply `later`"),
    offerWith("Recommended: reply `later` (not `1a`)"),
    offerWith("Recommended: reply `2a` or `go`"),
    "The previous test used `1a`.\nRecommended: reply `later`.",
    "- `1a`: Land it.\n\nRecommended: reply `go`",
  ]) {
    assert.equal(check(reply, STRICT_MIXED).block, true, reply);
  }
});

test("a strict plan survives lint errors on ledger lines; the installed reading still passes on them", () => {
  const withBadDoneLine =
    "- [x] Done without evidence\n- [ ] Write the next step\n- [ ] Land it; waiting on CI";
  const strict = check(WAITING_LINE, strictPlan(withBadDoneLine));
  assert.equal(strict.block, true);
  const installed = check(WAITING_LINE, plan(withBadDoneLine));
  assert.equal(installed.block, false);
  assert.match(installed.note ?? "", /does not parse/);
  // A header error still lets a strict plan through unchecked.
  const noStatus = check(
    WAITING_LINE,
    `${STRICT_HEADER}Owner: test\n## Ledger\n- [ ] Write the next step\n`,
  );
  assert.equal(noStatus.block, false);
  assert.match(noStatus.note ?? "", /does not parse/);
});

test("on a strict plan evaluate blocks once and lets the continuation through", () => {
  const transcript = jsonl(
    user,
    assistant([tool("Edit", { file_path: "/x/plans/mine/plan.md" })]),
    assistant([text(WAITING_LINE)]),
  );
  const files = reader({ "/t.jsonl": transcript, "/x/plans/mine/plan.md": STRICT_MIXED });
  assert.equal(evaluate({ transcript_path: "/t.jsonl" }, files).block, true);
  assert.equal(
    evaluate({ transcript_path: "/t.jsonl", stop_hook_active: true }, files).block,
    false,
  );
  const other = reader({ "/t.jsonl": transcript, "/x/plans/mine/plan.md": MIXED });
  assert.equal(evaluate({ transcript_path: "/t.jsonl" }, other).block, false);
});

test("an empty reply, an unparseable plan and a missing plan pass", () => {
  assert.equal(check("").block, false);
  assert.equal(check("   \n").block, false);
  const bad = check(WAITING_LINE, "no header here\n- [ ] item\n");
  assert.equal(bad.block, false);
  assert.match(bad.note ?? "", /does not parse/);
  assert.equal(
    decide({ reply: WAITING_LINE, planPath: undefined, planText: undefined }).block,
    false,
  );
});

test("evaluate blocks once and lets the continuation through", () => {
  const transcript = jsonl(
    user,
    assistant([tool("Edit", { file_path: "/x/plans/mine/plan.md" })]),
    assistant([text(WAITING_LINE)]),
  );
  const files = reader({ "/t.jsonl": transcript, "/x/plans/mine/plan.md": READY });
  const first = evaluate({ transcript_path: "/t.jsonl" }, files);
  assert.equal(first.block, true);
  const second = evaluate({ transcript_path: "/t.jsonl", stop_hook_active: true }, files);
  assert.equal(second.block, false);
});

test("evaluate prefers the hook input's message and passes when the plan cannot be read", () => {
  const transcript = jsonl(
    user,
    assistant([tool("Edit", { file_path: "/x/plans/mine/plan.md" })]),
    assistant([text(OFFER)]),
  );
  const withPlan = reader({ "/t.jsonl": transcript, "/x/plans/mine/plan.md": READY });
  assert.equal(
    evaluate({ transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE }, withPlan).block,
    true,
  );
  assert.equal(evaluate({ transcript_path: "/t.jsonl" }, withPlan).block, false);
  const noPlan = reader({ "/t.jsonl": transcript });
  assert.equal(
    evaluate({ transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE }, noPlan).block,
    false,
  );
  assert.equal(evaluate({ last_assistant_message: WAITING_LINE }, reader({})).block, false);
  assert.throws(() =>
    evaluate(
      { transcript_path: "/t.jsonl" },
      {
        read: () => {
          throw new Error("EIO");
        },
      },
    ),
  );
});

test("evaluate treats an empty message in the hook input as an empty reply", () => {
  const transcript = jsonl(
    user,
    assistant([tool("Edit", { file_path: "/x/plans/mine/plan.md" })]),
    assistant([text("Checking the next step.")]),
    assistant([text("")]),
  );
  const files = reader({ "/t.jsonl": transcript, "/x/plans/mine/plan.md": READY });
  assert.equal(
    evaluate({ transcript_path: "/t.jsonl", last_assistant_message: "" }, files).block,
    false,
  );
  assert.equal(evaluate({ transcript_path: "/t.jsonl" }, files).block, true);
});

test("evaluate checks the plan the session touched last and ignores a plan it only read", () => {
  const transcript = jsonl(
    user,
    assistant([tool("Edit", { file_path: "/x/plans/old/plan.md" })]),
    assistant([tool("Edit", { file_path: "/x/plans/new/plan.md" })]),
    assistant([tool("Read", { file_path: "/x/plans/other/plan.md" })]),
  );
  const files = reader({
    "/t.jsonl": transcript,
    "/x/plans/old/plan.md": READY,
    "/x/plans/new/plan.md": DEFERRED_ONLY,
    "/x/plans/other/plan.md": READY,
  });
  assert.equal(
    evaluate({ transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE }, files).block,
    false,
  );
});

test("run as a program it blocks once, then passes the continuation, a corrupt transcript and bad input", () => {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "stop-ready-"));
  try {
    const path = join(dir, "plans", "demo", "plan.md");
    mkdirSync(join(dir, "plans", "demo"), { recursive: true });
    writeFileSync(path, READY);
    const transcript = join(dir, "t.jsonl");
    writeFileSync(transcript, `${jsonl(user, assistant([tool("Edit", { file_path: path })]))}\n`);
    const script = fileURLToPath(new URL("../scripts/stop-ready-work-check.mjs", import.meta.url));
    const call = (/** @type {string} */ input) =>
      spawnSync(process.execPath, [script], { input, encoding: "utf8" });
    const hook = (/** @type {object} */ extra) =>
      JSON.stringify({ transcript_path: transcript, cwd: dir, ...extra });

    const blocked = call(hook({ last_assistant_message: WAITING_LINE }));
    assert.equal(blocked.status, 0);
    assert.equal(JSON.parse(blocked.stdout).decision, "block");
    assert.equal(call(hook({ last_assistant_message: OFFER })).stdout, "");
    assert.equal(
      call(hook({ last_assistant_message: WAITING_LINE, stop_hook_active: true })).stdout,
      "",
    );

    const garbage = call("not json");
    assert.equal(garbage.status, 0);
    assert.equal(garbage.stdout, "");
    assert.match(garbage.stderr, /passed without checking/);

    writeFileSync(transcript, '{"type":"user"}\n{broken\n');
    const corrupt = call(hook({ last_assistant_message: WAITING_LINE }));
    assert.equal(corrupt.stdout, "");
    assert.match(corrupt.stderr, /passed without checking/);

    const unreadable = call(
      JSON.stringify({ transcript_path: dir, last_assistant_message: WAITING_LINE }),
    );
    assert.equal(unreadable.status, 0);
    assert.equal(unreadable.stdout, "");
    assert.match(unreadable.stderr, /passed without checking/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const TITLED = (/** @type {string} */ header, status = "active") =>
  `# Release plan\n\nOwner: test\nStatus: ${status}\n${header}\n## Ledger\n- [ ] Write the next step\n- [ ] Land it; waiting on CI\n`;

test("a title line does not end the plan header, so a strict marker under it counts", () => {
  assert.equal(check(WAITING_LINE, TITLED("Stop-check: strict")).block, true);
  assert.equal(check(WAITING_LINE, TITLED("")).block, false);
});

test("a Status that is a sentence about progress counts as active; a stopped word still skips the plan", () => {
  const progress = "PR 49 landed; release preparation remains open";
  assert.equal(check(WAITING_LINE, TITLED("Stop-check: strict", progress)).block, true);
  for (const status of [
    "paused",
    "blocked-on-user",
    "Completed 2026-10-29",
    "waiting for the user",
    "done",
  ]) {
    assert.equal(check(WAITING_LINE, TITLED("Stop-check: strict", status)).block, false, status);
  }
});

test("a Codex rollout, whose records are not Claude's, still finds the plan the session closed a line in", () => {
  const rollout = jsonl(
    { type: "session_meta", payload: { id: "t" } },
    {
      type: "response_item",
      payload: {
        type: "custom_tool_call",
        name: "exec",
        input:
          'tools.exec_command({cmd: "cd /work && bun close-ledger-line.mjs /work/notes/plans/topic/plan.md --line 4"})',
      },
    },
  );
  const planPath = "/work/notes/plans/topic/plan.md";
  const files = reader({ "/t.jsonl": rollout, [planPath]: TITLED("Stop-check: strict") });
  const input = { transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE };
  assert.equal(evaluate(input, files).block, true);
  const none = reader({ "/t.jsonl": jsonl({ type: "session_meta", payload: {} }) });
  assert.equal(evaluate(input, none).block, false);
});

/** @param {string} source the script a Codex `exec` call sends */
const exec = (source) => ({
  type: "response_item",
  payload: { type: "custom_tool_call", name: "exec", input: source },
});
/** @param {string} cmd */
const shell = (cmd) => exec(`text(await tools.exec_command({cmd:${JSON.stringify(cmd)}}))`);
/** @param {Record<string, unknown>} args */
const functionCall = (args) => ({
  type: "response_item",
  payload: { type: "function_call", name: "exec_command", arguments: JSON.stringify(args) },
});
/** @param {string} source a Python script sent on stdin */
const python = (source) => shell(`python3 - <<'PY'\n${source}\nPY`);
/** @param {string} body the patched file and its changed lines */
const patchCall = (body) => ({
  type: "response_item",
  payload: {
    type: "custom_tool_call",
    name: "apply_patch",
    input: `*** Begin Patch\n*** Update File: ${body}\n*** End Patch`,
  },
});
const OWN = "/work/notes/plans/example-project/plan.md";
const OTHER = "/work/notes/plans/example-manager/plan.md";
/**
 * The plan the check blocks on, when every plan has ready work.
 * @param {...object} calls
 */
const checked = (...calls) => {
  const plan = TITLED("Stop-check: strict");
  const { reason } = evaluate(
    { transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE, cwd: "/work" },
    reader({ "/t.jsonl": jsonl(...calls), [OWN]: plan, [OTHER]: plan }),
  );
  // As POSIX text without a drive letter, so the expectations read the same on Windows.
  return reason
    ?.match(/the plan (\S+) still/)?.[1]
    ?.replace(/^[A-Za-z]:/, "")
    .replaceAll("\\", "/");
};

test("a Codex session that only reads another project's plan is not checked against it", () => {
  // The session's own checklist has another file name, so there is no plan to check.
  assert.equal(
    checked(
      functionCall({ cmd: `cat ${OTHER}` }),
      functionCall({ cmd: "cat /work/notes/plans/example-project/makeover.md" }),
    ),
    undefined,
  );
  for (const read of [
    functionCall({ cmd: `sed -n '1,40p' ${OTHER}` }),
    functionCall({ message: `Read ${OTHER} and close-ledger-line.mjs first` }),
    shell(`rg -n 'topic' ${OTHER} > /work/found.txt 2>&1 | head -5`),
    exec(`const p="${OTHER}";text(await tools.exec_command({cmd:\`cat \${p}\`}))`),
    shell(`python3 - <<'PY'\np='${OTHER}'\nopen('/work/out.md','w').write(open(p).read())\nPY`),
    exec(
      `await tools.apply_patch("*** Begin Patch\\n*** Update File: /work/a.md\\n+see ${OTHER}\\n")`,
    ),
    // The lines of a patch are the text of another file, whatever they look like.
    patchCall(`/work/a.md\n@@\n+summary -> ${OTHER}\n+echo x >> ${OTHER}`),
    patchCall(`/work/a.py\n@@\n+Path("${OTHER}").write_text("x")`),
    patchCall(`/work/a.md\n@@\n+*** End Patch\n+echo x >> ${OTHER}`),
    // A script that is written to a file, not run.
    shell(`cat > /work/a.py <<'EOF'\nPath('${OTHER}').write_text('x')\nEOF`),
    shell(
      `cat > /work/a.txt <<'EOF'\n*** Begin Patch\n*** Update File: ${OTHER}\n+b\n*** End Patch\nEOF`,
    ),
    exec(
      `tools.apply_patch("*** Begin Patch\\n*** Update File: /work/a.md\\n" + hunk + "\\n+see -> ${OTHER}\\n*** End Patch")`,
    ),
    // The directory of one call does not carry over to the next.
    exec(
      `tools.exec_command({cmd:"ls",workdir:"/work/notes/plans/example-manager"});const p="*** Begin Patch\\n*** Update File: plan.md\\n+x";tools.apply_patch(p)`,
    ),
    exec(
      `tools.exec_command({cmd:"ls",workdir:"/work/notes/plans/example-manager"});tools.apply_patch("*** Begin Patch\\n*** Update File: plan.md\\n+x")`,
    ),
    // What a plan says, put into other text.
    python(`text = Path("${OTHER}").read_text()\nprint(page.replace("{{PLAN}}", text))`),
    python(`p = "${OTHER}"\nprint(open(p).read().replace("X", p))`),
    python(
      `p = Path("${OTHER}")\nref = p.read_text()\np = Path("/work/makeover.md")\np.write_text(ref)`,
    ),
  ]) {
    assert.equal(checked(read), undefined, JSON.stringify(read));
    // The read does not displace the plan the session wrote before it either.
    assert.equal(checked(shell(`echo '- [ ] x' >> ${OWN}`), read), OWN, JSON.stringify(read));
  }
});

test("a Codex session is checked against the plan it last wrote, however it wrote it", () => {
  const patch = `*** Begin Patch\n*** Update File: ${OWN}\n@@\n-a\n+b\n*** End Patch`;
  for (const write of [
    functionCall({ cmd: `cat >> ${OWN} <<'EOF'\n- [ ] x\nEOF` }),
    functionCall({ cmd: "echo x >> plan.md", workdir: "/work/notes/plans/example-project" }),
    shell(`cd /work && sed -i 's/a/b/' notes/plans/example-project/plan.md`),
    shell(`bun check-open-work.mjs ${OWN}`),
    exec(`await tools.apply_patch(\`${patch}\`)`),
    {
      type: "response_item",
      payload: { type: "custom_tool_call", name: "apply_patch", input: patch },
    },
    shell(`python3 - <<'PY'\np = Path('${OWN}')\np.write_text(p.read_text() + 'x')\nPY`),
    shell(`python3 -c "open('${OWN}', 'a').write('x')"`),
    shell(`bun -e 'const f = "${OWN}"; writeFileSync(f, "x")'`),
    python(`p = "${OWN}"\nPath(p).write_text("x")`),
    python(`p = Path("${OWN}")\nwith p.open(mode="w") as f:\n  f.write("x")`),
    python(`with open("${OWN}", "r+") as f:\n  f.write("x")`),
    python(`p = "${OWN}"\nos.replace("/work/new.md", p)`),
    shell(`python3 - <<'PY'\nPath("${OTHER}").write_text("x")\nPY\nbun check-open-work.mjs ${OWN}`),
    functionCall({ command: ["bun", "close-ledger-line.mjs", OWN, "--line", "4"] }),
    shell(`rg '*** Begin Patch' a.mjs && bun check-open-work.mjs ${OWN}`),
    shell(`cd /work/notes && apply_patch <<'EOF'\n${patch.replace("/work/notes/", "")}\nEOF`),
    exec(
      `tools.exec_command({cmd:"ls",workdir:"/other"})\nconst p="*** Begin Patch\\n*** Update File: notes/plans/example-project/plan.md\\n+x"\ntools.apply_patch(p)`,
    ),
    exec(
      `tools.exec_command({cmd:"echo x >> plan.md", /* its folder; not ours */ workdir:"/work/notes/plans/example-project"})`,
    ),
    functionCall({ command: ["bun", "-e", `writeFileSync('${OWN}', 'x')`] }),
    shell(`python3 -c "Path(\\"${OWN}\\").write_text(\\"x\\")"`),
    shell(
      `cd /work/notes/plans/example-project && python3 -c "from pathlib import Path; Path('plan.md').write_text('x')"`,
    ),
    exec(
      `tools.exec_command({cmd:"ls",workdir:"/other"});tools.apply_patch("*** Begin Patch\\n*** Update File: notes/plans/example-project/plan.md\\n+x")`,
    ),
    functionCall({ command: ["bash", "-lc", `echo x >> ${OWN}`] }),
    exec(`tools.apply_patch("*** Begin Patch\\n+" + note + "\\n*** Update File: ${OWN}\\n+x")`),
    // A quote in a comment or a regular expression opens no string.
    exec(`// Don't read others\nawait tools.exec_command({cmd:"echo x >> ${OWN}"})`),
    exec(`const c = s.replace(/'/g, "");\nawait tools.exec_command({cmd:"echo x >> ${OWN}"})`),
    exec(
      `tools.exec_command({cmd:"ls",workdir:"/work"});tools.exec_command({cmd:"echo x >> plan.md",workdir:"/work/notes/plans/example-project"})`,
    ),
  ]) {
    assert.equal(checked(shell(`echo x >> ${OTHER}`), write), OWN, JSON.stringify(write));
  }
});

test("a script that builds the plan path from the home folder counts as writing it", () => {
  const planPath = `${homedir()}/notes/plans/topic/plan.md`;
  for (const write of [
    python("p=Path.home()/'notes/plans/topic/plan.md'\np.write_text('x')"),
    python("p=pathlib.Path.home()/'notes/plans/topic/plan.md'\np.write_text('x')"),
    shell(`bun -e 'const p = process.env.HOME + "/notes/plans/topic/plan.md"; Bun.write(p, "x")'`),
    shell(`bun -e 'writeFileSync(join(homedir(), "notes/plans/topic/plan.md"), "x")'`),
    shell("bun - <<'JS'\nwriteFileSync(`${homedir()}/notes/plans/topic/plan.md`, 'x')\nJS"),
  ]) {
    const files = reader({
      "/t.jsonl": jsonl(write),
      [planPath]: TITLED("Stop-check: strict"),
    });
    const input = { transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE };
    assert.equal(evaluate(input, files).block, true, JSON.stringify(write));
  }
});

test("only the exact plan file in a tool call counts, not a neighbor or tool output", () => {
  for (const path of [`${OWN}.bak`, `${OWN}~`, `${OWN}2`, "/work/plan.md"]) {
    assert.equal(checked(shell(`echo x >> ${path}`)), undefined, path);
  }
  const output = { type: "custom_tool_call_output", output: `echo x >> ${OWN}` };
  assert.equal(checked({ type: "response_item", payload: output }), undefined);
  // A Claude transcript that only reads the plan is not checked either.
  assert.equal(checked(user, assistant([tool("Read", { file_path: OWN })])), undefined);
});

test("a very long tool call is scanned in linear time", () => {
  const plans = Array.from({ length: 20_000 }, (_, i) => `p${i} = "/x/plans/p${i}/plan.md"`);
  for (const text of [
    `${"/".repeat(1_000_000)}${"p=a ".repeat(250_000)}/x/plans/a/plan.md`,
    plans.join("\n"),
  ]) {
    const started = performance.now();
    evaluate(
      { transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE },
      reader({ "/t.jsonl": jsonl(shell(text)) }),
    );
    assert.ok(performance.now() - started < 1000);
  }
});

test("a title after a blank line still ends no header, and held or complete skip the plan", () => {
  assert.equal(check(WAITING_LINE, `\n${TITLED("Stop-check: strict")}`).block, true);
  for (const status of ["held", "complete", "on-hold", "on hold"]) {
    assert.equal(check(WAITING_LINE, TITLED("Stop-check: strict", status)).block, false, status);
  }
});

test("a plan path written with a braced HOME is found in a Codex call", () => {
  // the hook expands `${HOME}` with os.homedir(), which is not process.env.HOME on Windows
  const planPath = `${homedir()}/notes/plans/topic/plan.md`;
  const rollout = jsonl({
    type: "response_item",
    payload: {
      type: "custom_tool_call",
      input: "r('echo x >> ${HOME}/notes/plans/topic/plan.md')",
    },
  });
  const files = reader({ "/t.jsonl": rollout, [planPath]: TITLED("Stop-check: strict") });
  const input = { transcript_path: "/t.jsonl", last_assistant_message: WAITING_LINE };
  assert.equal(evaluate(input, files).block, true);
});
