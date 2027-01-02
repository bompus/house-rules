import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** @typedef {import("../scripts/check-open-work.mjs").Report} Report */

const script = join(import.meta.dirname, "..", "scripts", "check-open-work.mjs");
/** @type {string[]} */
const roots = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

// notes/plans/<topic>/plan.md with notes/tmp beside it, the layout the plan-files rule describes.
/** @param {{ status?: string, ledger?: string[], extra?: string, owner?: string }} [options] */
function setup({ status = "active", ledger = [], extra = "", owner = "Alice, session 7" } = {}) {
  const notes = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP ?? tmpdir(), "open-work-"));
  roots.push(notes);
  const topic = join(notes, "plans", "demo");
  mkdirSync(topic, { recursive: true });
  const body = [
    `Owner: ${owner}`,
    `Status: ${status}`,
    "Purpose: demo",
    "",
    "## Ledger",
    ...ledger,
    "",
    extra,
  ].join("\n");
  writeFileSync(join(topic, "plan.md"), body);
  return { notes, topic, plan: join(topic, "plan.md") };
}

/** @param {string} plan @param {...string} args */
function check(plan, ...args) {
  const run = spawnSync(process.execPath, [script, plan, "--json", ...args], { encoding: "utf8" });
  return {
    code: run.status,
    report: /** @type {Report} */ (run.stdout ? JSON.parse(run.stdout) : null),
    stderr: run.stderr,
  };
}

/** @param {string} notes @param {string} name @param {unknown} owner */
function scratch(notes, name, owner) {
  mkdirSync(join(notes, "tmp", name), { recursive: true });
  writeFileSync(join(notes, "tmp", name, "manifest.json"), JSON.stringify({ owner }));
}

/** @param {string} directory */
function repository(directory, commits = 1) {
  mkdirSync(directory, { recursive: true });
  /** @param {...string} args */
  const git = (...args) =>
    spawnSync("git", ["-C", directory, "-c", "user.name=t", "-c", "user.email=t@t", ...args]);
  git("init", "-q", "-b", "main");
  for (let i = 0; i < commits; i++) {
    git("commit", "-q", "--allow-empty", "-m", `c${i}`);
  }
}

test("open and deferred items are listed and make the exit code 2", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] a: unanswered decision",
      "- [~] b: later - trigger: next failure",
      "- [x] c: shipped - evidence: PR 1",
    ],
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.open).toHaveLength(2);
  expect(report.open[1]).toContain("[~]");
});

test("a deferral whose only trigger is the user's own action is listed as awaiting a yes or no", () => {
  const { plan } = setup({
    ledger: [
      "- [~] a: rename the flag - trigger: user selects",
      "- [~] b: split the module - trigger: user's decision.",
      "- [~] c: vendored copy is old - trigger: user asks for the backlog",
      "- [ ] d: open question about wording",
    ],
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.awaitingUser).toHaveLength(3);
  expect(report.awaitingUser.join("\n")).toContain("L6 [~] a: rename the flag");
  expect(report.open).toHaveLength(4);
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain("awaiting your yes/no: L6 [~] a: rename the flag");
  expect(text).toContain("3 awaiting your yes/no");
});

test("an open line that starts 'Approved, not built' is listed as an unbuilt approved stage, a deferred one is a finding", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] Approved, not built: PR 5 betting-line points on the card (design approved 1a) trigger: PR 4 lands",
      "- [ ] approved, not built: weights history stage 2",
      "- [~] Approved, not built: parked by mistake - trigger: user selects",
      "- [ ] a: an ordinary open line that says approved, not built later",
      "- [x] Approved, not built: PR 3 (built) ... evidence: merged",
    ],
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.unbuiltStages).toHaveLength(2);
  expect(report.unbuiltStages.join("\n")).toContain("PR 5 betting-line points");
  expect(report.findings.join("\n")).toContain(
    "L8 is an unbuilt stage of approved work filed as deferred",
  );
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain("approved, not built: L6 [ ] Approved, not built: PR 5");
  expect(text).toContain("2 approved, not built");
});

test("approved stages that name answered offers are not unanswered offers, and a genuinely open offer still counts", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] Approved, not built: search stage, approved in Offer SEARCH-1 trigger: PR 4 lands",
      "- [ ] Approved, not built: export stage, approved in Offer SEARCH-2 trigger: PR 5 lands",
      "- [ ] Approved, not built: sync stage, approved in Offer SEARCH-3 trigger: PR 6 lands",
      "- [ ] Offer DEMO-9 question 1 still unanswered",
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toHaveLength(1);
  expect(report.unansweredOffers.join("\n")).toContain("DEMO-9");
});

test("a stage line that says its offer was asked and is pending counts as an unanswered offer", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] Offer DEMO-1 question 1 still unanswered",
      "- [ ] Offer DEMO-2 question 1 still unanswered",
      "- [ ] Approved, not built: export stage, asked in Offer NEXT-3, reply pending trigger: PR 4 lands",
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toHaveLength(3);
  expect(report.warnings.join("\n")).toContain("3 offers are open and unanswered");
});

test("each offer a stage line names is judged by its own clause, not by the stage's trigger", () => {
  const sent = setup({
    ledger: [
      "- [ ] Approved, not built: export; Offer NEXT-1 sent; awaiting user reply; trigger: user reply",
      "- [ ] Approved, not built: import; Offer NEXT-2 sent; awaiting user reply; trigger: user reply",
      "- [ ] Approved, not built: sync; Offer NEXT-3 sent; awaiting user reply; trigger: user reply",
    ],
  });
  const sentReport = check(sent.plan).report;
  expect(sentReport.unansweredOffers).toHaveLength(3);
  expect(sentReport.warnings.join("\n")).toContain("3 offers are open and unanswered");

  const approved = setup({
    ledger: [
      "- [ ] Approved, not built: export, approved in Offer SEARCH-1 trigger: pending local build",
      "- [ ] Approved, not built: import, approved in Offer SEARCH-2 trigger: pending local build",
      "- [ ] Approved, not built: sync, approved in Offer SEARCH-3 trigger: pending local build",
    ],
  });
  const approvedReport = check(approved.plan).report;
  expect(approvedReport.unansweredOffers).toEqual([]);
  expect(approvedReport.warnings.join("\n")).not.toContain("offers are open and unanswered");

  const mixed = setup({
    ledger: [
      "- [ ] Approved, not built: export, approved in Offer MIX-1, asked in Offer MIX-2, reply pending trigger: PR 4 lands",
    ],
  });
  const mixedReport = check(mixed.plan).report;
  expect(mixedReport.unansweredOffers).toHaveLength(1);
  expect(mixedReport.unansweredOffers.join("\n")).toContain("MIX-2");
  expect(mixedReport.unansweredOffers.join("\n")).not.toContain("approved in Offer MIX-1 ,");
});

test("a stage line's offer state is read per offer, with approval, negation and ordinary reply wording", () => {
  const unanswered = (/** @type {string} */ line) =>
    check(setup({ ledger: [`- [ ] Approved, not built: ${line}`] }).plan).report.unansweredOffers;
  expect(
    unanswered("export, approved in Offer OLD-1 and asked in Offer NEW-1 trigger: PR 4 lands"),
  ).toHaveLength(1);
  expect(unanswered("export; Offer OLD-1 sent and approved by user trigger: PR 4 lands")).toEqual(
    [],
  );
  expect(unanswered("export; Offer NEW-1 not sent trigger: PR 4 lands")).toEqual([]);
  expect(unanswered("export; approved in Offer OLD-1, build pending trigger: PR 4 lands")).toEqual(
    [],
  );
  expect(
    unanswered("export; Offer NEW-1 awaiting the user's reply trigger: PR 4 lands"),
  ).toHaveLength(1);
  expect(
    unanswered("export; Offer NEW-1 waiting for the user reply trigger: PR 4 lands"),
  ).toHaveLength(1);
  expect(
    unanswered("export trigger: local build; asked in Offer NEW-1; reply pending"),
  ).toHaveLength(1);
});

test("an open stage's real trigger is found after quoted field names, and a spelled-out pull request counts as another thread", () => {
  const warnings = (/** @type {string} */ line) =>
    check(setup({ ledger: [`- [ ] Approved, not built: ${line}`] }).plan).report.warnings.join(
      "\n",
    );
  const missing = "waits on another thread but has no `recheck:";
  expect(
    warnings(
      "a stage that names the `trigger:` and `done-when:` fields trigger: upstream PR 4 lands",
    ),
  ).toContain(missing);
  expect(warnings("export; trigger: pull request 4 lands")).toContain(missing);
  expect(warnings("export; trigger: pull request 4 lands recheck: 2099-01-01")).not.toContain(
    missing,
  );
  const deferred = check(
    setup({ ledger: ["- [~] export: later - trigger: pull request 4 lands"] }).plan,
  ).report;
  expect(deferred.warnings.join("\n")).toContain(missing);
});

test("an open approved stage waiting on an upstream pull request needs a recheck date, like the same line deferred", () => {
  const open = setup({
    ledger: ["- [ ] Approved, not built: export trigger: upstream PR 4 lands"],
  });
  expect(check(open.plan).report.warnings.join("\n")).toContain(
    "waits on another thread but has no `recheck:",
  );
  const dated = setup({
    ledger: ["- [ ] Approved, not built: export trigger: upstream PR 4 lands recheck: 2099-01-01"],
  });
  expect(check(dated.plan).report.warnings.join("\n")).not.toContain("recheck: YYYY-MM-DD");
  const ownTrigger = setup({
    ledger: [
      "- [ ] Approved, not built: export, built on PR 4's design trigger: the export schema is frozen",
    ],
  });
  expect(check(ownTrigger.plan).report.warnings.join("\n")).not.toContain("recheck: YYYY-MM-DD");
});

test("a stage line with trigger, recheck and a final done-when clause is accepted", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] Approved, not built: PR 5 trigger: PR 4 lands recheck: 2099-01-01 done-when: pr-merged acme/tool#5",
    ],
  });
  const { report } = check(plan, "--offline");
  expect(report.errors).toEqual([]);
  expect(report.unbuiltStages).toHaveLength(1);
});

test("an approved stage keeps its whole text, trigger included, in text and JSON output", () => {
  const trigger = "trigger: the export stage lands and its schema is frozen after the review round";
  const { plan } = setup({
    ledger: [`- [ ] Approved, not built: ${"a long stage description ".repeat(5)}${trigger}`],
  });
  const { report } = check(plan);
  expect(report.unbuiltStages[0]).toContain(trigger);
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain(trigger);
});

test("an open approved stage with a recheck date is listed due when the date arrives", () => {
  const { plan } = setup({
    ledger: ["- [ ] Approved, not built: PR 5 ... trigger: upstream release recheck: 2026-10-01"],
  });
  const { report } = check(plan, "--today", "2026-10-02");
  expect(report.recheckDue.join("\n")).toContain("overdue since 2026-10-01");
});

test("a deferral with a dated, event or compound trigger is not listed as awaiting a yes or no", () => {
  const { plan } = setup({
    ledger: [
      "- [~] a: later - trigger: 2026-10-16",
      "- [~] b: upstream fix - trigger: release 1.4 ships",
      "- [~] c: later - trigger: user selects after the release ships",
      "- [~] d: waits on an owner - trigger: owner of the pin replies",
      "- [ ] e: open item with no trigger",
    ],
  });
  const { report } = check(plan);
  expect(report.awaitingUser).toEqual([]);
  expect(report.open).toHaveLength(5);
});

test("a short user-action object still awaits a yes or no, and a condition does not", () => {
  const { plan } = setup({
    ledger: [
      "- [~] a: ship it - trigger: user asks for a release",
      "- [~] b: rerun - trigger: user decides whether to rerun it",
      "- [~] c: later - trigger: user asks for a release once CI passes",
    ],
  });
  const { report } = check(plan);
  expect(report.awaitingUser).toHaveLength(2);
  expect(report.awaitingUser.join("\n")).not.toContain("L8");
  const dated = setup({
    ledger: [
      "- [~] a: ship it - trigger: user approves the release on Friday",
      "- [~] b: ship it - trigger: user approves it at noon",
      "- [~] c: ship it - trigger: user asks tomorrow",
    ],
  });
  expect(check(dated.plan).report.awaitingUser).toEqual([]);
});

test("when every open item is deferred the report says the close-out is due", () => {
  const { plan } = setup({
    ledger: ["- [~] a: later - trigger: 2026-12-01", "- [x] b: shipped - evidence: PR 1"],
  });
  const { report } = check(plan);
  expect(report.closeOutDue).toBe(true);
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain("close-out due:");
  const withOpen = setup({ ledger: ["- [~] a: later - trigger: 2026-12-01", "- [ ] b: working"] });
  expect(check(withOpen.plan).report.closeOutDue).toBe(false);
});

test("an item the user dropped without a record of asking is a warning", () => {
  const { plan } = setup({
    ledger: [
      "- [-] a: rename - by: user, not selected",
      "- [-] b: tidy - by: user, asked in offer TIDY-1",
      "- [-] c: old - by: superseded by #4",
    ],
  });
  const warnings = check(plan).report.warnings.join("\n");
  expect(warnings).toContain("L6 dropped by the user without");
  expect(warnings).not.toContain("L7 dropped by the user");
  expect(warnings).not.toContain("L8 dropped by the user");
});

test("an issue ID alone does not record asking, but a named offer does", () => {
  const { plan } = setup({
    ledger: [
      "- [-] Review API-123 - by: user",
      "- [-] tidy - by: user, offer TIDY-1 (answered 1b)",
    ],
  });
  const warnings = check(plan).report.warnings.join("\n");
  expect(warnings).toContain("L6 dropped by the user without");
  expect(warnings).not.toContain("L7 dropped by the user");
});

test("the close-out message tells the agent to ask each item in its own question first", () => {
  const { plan } = setup({ ledger: ["- [~] a: later - trigger: 2026-12-01"] });
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain("in its own question");
  expect(text).toContain("asked in <offer ID>");
});

test("a paused plan without a done line recording the user's Pause is a finding", () => {
  const bare = setup({ status: "paused", ledger: ["- [~] a: later - trigger: 2026-12-01"] });
  expect(check(bare.plan).report.findings.join("\n")).toContain("no done ledger item records");
  const chosen = setup({
    status: "paused",
    ledger: [
      "- [~] a: later - trigger: 2026-12-01",
      "- [x] user chose Pause in offer DEMO-9 - evidence: reply 1b",
    ],
  });
  expect(check(chosen.plan).report.findings).toEqual([]);
  // The user's pause stands: no second close-out prompt.
  expect(check(chosen.plan).report.closeOutDue).toBe(false);
  const text = spawnSync(process.execPath, [script, chosen.plan], { encoding: "utf8" }).stdout;
  expect(text).not.toContain("close-out due");
  // A done line that only mentions the word is not the user's choice.
  const unrelated = setup({
    status: "paused",
    ledger: [
      "- [~] a: later - trigger: 2026-12-01",
      "- [x] add pause/resume controls - evidence: PR 9",
      "- [x] user asked for pause/resume controls - evidence: PR 10",
    ],
  });
  expect(check(unrelated.plan).report.findings.join("\n")).toContain("no done ledger item records");
  expect(check(unrelated.plan).report.closeOutDue).toBe(true);
});

test("all items done under a completed status is the only clean result", () => {
  const { plan } = setup({
    status: "completed",
    ledger: [
      "- [x] a: shipped - evidence: PR 1",
      "- [-] b: dropped - by: user, asked in message 4",
    ],
  });
  const { code, report } = check(plan);
  expect(code).toBe(0);
  expect(report.open).toEqual([]);
  expect(report.warnings.join("\n")).not.toContain("dropped by the user");
});

test("a completed status over an open item is a finding", () => {
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x", "- [ ] b: forgotten"],
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.findings.join("\n")).toContain('Status says "completed"');
});

test("items need the field their state implies", () => {
  const { plan } = setup({ ledger: ["- [~] a: later", "- [x] b: said done", "- [-] c: dropped"] });
  const { code, report } = check(plan);
  expect(code).toBe(1);
  expect(report.errors.map((e) => e.match(/needs `(\w+):`/)?.[1]).sort()).toEqual([
    "by",
    "evidence",
    "trigger",
  ]);
});

test("a plan without a ledger, items, status or owner is invalid", () => {
  const { plan } = setup({ ledger: [] });
  expect(check(plan).report.errors.join("\n")).toContain("no items");
  const bare = setup();
  writeFileSync(bare.plan, "# notes\n\n- [ ] something\n");
  const { code, report } = check(bare.plan);
  expect(code).toBe(1);
  expect(report.errors.join("\n")).toMatch(/Status.*Owner.*Ledger|Status[\s\S]*Ledger/);
});

test("owned scratch must be named by an item that is still open", () => {
  const { notes, plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  scratch(notes, "big-copy", "Alice");
  scratch(notes, "other-copy", "Bob");
  scratch(notes, "word-copy", "session"); // a word of "Alice, session 7", not an identity in it
  let { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.findings).toEqual(["scratch big-copy is not named in any ledger item"]);

  writeFileSync(
    plan,
    `Owner: Alice\nStatus: completed\n\n## Ledger\n- [x] clean: big-copy removed - evidence: rm\n`,
  );
  ({ report } = check(plan));
  expect(report.findings[0]).toContain("still exists but its ledger item is done");

  writeFileSync(
    plan,
    `Owner: Alice\nStatus: active\n\n## Ledger\n- [~] keep: big-copy kept - trigger: 2026-10-16\n`,
  );
  ({ report } = check(plan));
  expect(report.findings).toEqual([]);
  expect(report.open).toHaveLength(1);

  rmSync(join(notes, "tmp", "big-copy"), { recursive: true });
  writeFileSync(
    plan,
    `Owner: Alice\nStatus: completed\n\n## Ledger\n- [x] clean: big-copy removed - evidence: rm\n`,
  );
  expect(check(plan).code).toBe(0);
});

test("an unreadable scratch manifest is an error, not a clean pass", () => {
  const { notes, plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  mkdirSync(join(notes, "tmp", "broken"), { recursive: true });
  writeFileSync(join(notes, "tmp", "broken", "manifest.json"), "{not json");
  const { code, report } = check(plan, "--archive");
  expect(code).toBe(1);
  expect(report.errors[0]).toContain(join("broken", "manifest.json"));
  expect(existsSync(plan)).toBe(true);
});

test("a branch name or path counts only as a whole word in an item", () => {
  const { notes, plan } = setup({
    ledger: ["- [ ] docs: update main docs and the maintenance notes"],
  });
  const checkout = join(notes, "work");
  repository(checkout, 1);
  let { report } = check(plan, "--checkout", checkout);
  expect(report.findings[0]).toContain("is not named in any ledger item");
  writeFileSync(
    plan,
    `Owner: Alice\nStatus: active\n\n## Ledger\n- [ ] land: ${checkout}x and ${checkout}-old\n`,
  );
  ({ report } = check(plan, "--checkout", checkout));
  expect(report.findings[0]).toContain("is not named in any ledger item");
  writeFileSync(
    plan,
    `Owner: Alice\nStatus: active\n\n## Ledger\n- [ ] land: ${checkout} commits\n`,
  );
  ({ report } = check(plan, "--checkout", checkout));
  expect(report.findings).toEqual([]);
});

test("a dirty or unpushed checkout must be named by an open item", () => {
  const { notes, plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  const checkout = join(notes, "work");
  repository(checkout, 2);
  let { code, report } = check(plan, "--checkout", checkout);
  expect(code).toBe(2);
  expect(report.findings[0]).toContain("2 unpushed commit(s)");

  writeFileSync(
    plan,
    `Owner: Alice\nStatus: active\n\n## Ledger\n- [ ] land: ${checkout} commits - next: open a PR\n`,
  );
  ({ report } = check(plan, "--checkout", checkout));
  expect(report.findings).toEqual([]);
  expect(report.open).toHaveLength(1);
});

test("an app-managed checkout is reported as a warning, not a finding", () => {
  const { notes, plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  const checkout = join(notes, "app-worktree");
  repository(checkout, 2);
  const { code, report } = check(plan, "--app-managed", checkout);
  expect(code).toBe(0);
  expect(report.findings).toEqual([]);
  expect(report.warnings.join("\n")).toContain("2 unpushed commit(s)");
});

test("options the user passed over, dropped as not selected, leave nothing open", () => {
  const { plan } = setup({
    status: "completed",
    ledger: [
      "- [x] 1b: chosen change - evidence: PR 4",
      "- [-] 1a: option not picked - by: user, not selected, asked in offer DEMO-1 (answered 1b)",
      "- [-] 1c: option not picked - by: user, not selected, asked in offer DEMO-1 (answered 1b)",
    ],
  });
  const { code, report } = check(plan);
  expect(code).toBe(0);
  expect(report.open).toEqual([]);
  expect(report.warnings.join("\n")).not.toContain("dropped by the user");
});

test("archiving moves only a completed plan with nothing open", () => {
  const active = setup({ status: "active", ledger: ["- [x] a: shipped - evidence: x"] });
  let { code, report } = check(active.plan, "--archive");
  expect(code).toBe(2);
  expect(report.findings[0]).toContain("archiving refused");
  expect(existsSync(active.plan)).toBe(true);

  const finished = setup({ status: "done", ledger: ["- [x] a: shipped - evidence: x"] });
  expect(check(finished.plan, "--archive").code).toBe(2);
  expect(existsSync(finished.plan)).toBe(true);

  const open = setup({ status: "completed", ledger: ["- [ ] a: still open"] });
  expect(check(open.plan, "--archive").code).toBe(2);
  expect(existsSync(open.plan)).toBe(true);

  const done = setup({ status: "completed", ledger: ["- [x] a: shipped - evidence: x"] });
  ({ code, report } = check(done.plan, "--archive"));
  expect(code).toBe(0);
  expect(existsSync(done.plan)).toBe(false);
  expect(readdirSync(join(done.notes, "plans", "archive"))[0]).toMatch(/^demo-\d{4}-\d\d-\d\d$/);
  expect(report.archived).toContain(join("plans", "archive"));
});

test("an open box outside the ledger is a finding that exits 2; a prose label only warns", () => {
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
    extra: "## Notes\n- pending: an old line\n- [ ] stray box\n",
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.findings).toEqual([expect.stringContaining("outside the ledger: - [ ] stray box")]);
  expect(report.warnings).toEqual([expect.stringContaining("pending: an old line")]);
  const run = spawnSync(process.execPath, [script, plan, "--offline"], { encoding: "utf8" });
  expect(run.status).toBe(2);
  expect(run.stdout).not.toContain("result: nothing open");
  expect(run.stdout).toContain("1 finding(s)");
});

test("boxes and labels inside a fenced example are not lost items", () => {
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
    extra:
      "## Example\n```markdown\n- [ ] example task\n- pending: an example label\n```\n- [ ] real stray box\n",
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.findings).toEqual([expect.stringContaining("real stray box")]);
  expect(report.warnings).toEqual([]);
});

test("a prose label alone leaves the result at nothing open", () => {
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
    extra: "## Notes\n- pending: an old line\n",
  });
  const { code, report } = check(plan);
  expect(code).toBe(0);
  expect(report.findings).toEqual([]);
  expect(report.warnings).toHaveLength(1);
});

test("a ledger lint error still reports every open marker outside the ledger", () => {
  const boxes = Array.from({ length: 7 }, (_, index) => `- [ ] stray box ${index}`);
  const { plan } = setup({
    ledger: ["- [x] a: said done", "- [ ] b: still open"],
    extra: ["## Notes", "- pending: an old line", ...boxes].join("\n"),
  });
  const { code, report } = check(plan);
  expect(code).toBe(1);
  expect(report.errors).toEqual([expect.stringContaining("needs `evidence:`")]);
  expect(report.open).toHaveLength(1);
  expect(report.findings.filter((finding) => finding.includes("stray box"))).toHaveLength(7);
  expect(report.warnings.join("\n")).toContain("pending: an old line");
});

test("every unchecked box outside the ledger is listed, with prose labels capped at five", () => {
  const boxes = Array.from({ length: 8 }, (_, index) => `- [ ] stray box ${index}`);
  const labels = Array.from({ length: 7 }, (_, index) => `- pending: label ${index}`);
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
    extra: ["## Notes", ...boxes, ...labels].join("\n"),
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.findings.filter((finding) => finding.includes("stray box"))).toHaveLength(8);
  expect(report.warnings.filter((warning) => warning.includes("label"))).toHaveLength(5);
  expect(report.warnings).toContain("2 more narrative marker line(s)");
});

test("the text report names the offers count and the markers even when the plan is invalid", () => {
  const { plan } = setup({
    ledger: ["- [x] a: said done"],
    extra: "## Notes\n- [ ] stray box\n",
  });
  const run = spawnSync(process.execPath, [script, plan], { encoding: "utf8" });
  expect(run.status).toBe(1);
  expect(run.stdout).toContain("unanswered offers: 0");
  expect(run.stdout).toContain("outside the ledger: - [ ] stray box");
  expect(run.stdout).toContain("skipped: scratch, checkout, audit record and GitHub checks");
  expect(run.stdout).toContain(
    "result: invalid input (the checks that read only the plan text still ran)",
  );
});

test("an error from a host check on a valid plan is not blamed on the plan", () => {
  const { notes, plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  mkdirSync(join(notes, "tmp", "broken"), { recursive: true });
  writeFileSync(join(notes, "tmp", "broken", "manifest.json"), "{not json");
  const run = spawnSync(process.execPath, [script, plan], { encoding: "utf8" });
  expect(run.status).toBe(1);
  expect(run.stdout).toMatch(/result: invalid input\n?$/);
  expect(run.stdout).not.toContain("still ran");
});

test("a plan without a Purpose line warns but does not change the result", () => {
  const { plan } = setup({ status: "completed", ledger: ["- [x] a: shipped - evidence: x"] });
  const text = readFileSync(plan, "utf8").replace("Purpose: demo\n", "");
  writeFileSync(plan, text);
  const { code, report } = check(plan);
  expect(code).toBe(0);
  expect(report.warnings).toEqual([expect.stringContaining("Purpose:")]);
});

// The stand-in `gh` below is a shebang script, which Windows cannot run from PATH.
const posixOnly = test.skipIf(process.platform === "win32");

// A stand-in `gh` on PATH: answers `gh api repos/<o>/<r>/issues/<n>` from a JSON map of
// "o/r#n" to "open", "closed" or "merged", logs each call, and fails like an offline host on "fail".
/** @param {Record<string, string | boolean>} states */
function fakeGh(states) {
  const bin = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP ?? tmpdir(), "open-work-bin-"));
  roots.push(bin);
  symlinkSync(process.execPath, join(bin, "node"));
  writeFileSync(join(bin, "states.json"), JSON.stringify(states));
  writeFileSync(
    join(bin, "gh"),
    [
      "#!/usr/bin/env node",
      'const { appendFileSync, readFileSync } = require("node:fs");',
      'const { join } = require("node:path");',
      'appendFileSync(join(__dirname, "calls.log"), process.argv.slice(2).join(" ") + "\\n");',
      'const states = JSON.parse(readFileSync(join(__dirname, "states.json"), "utf8"));',
      'if (states.fail) { console.error("error connecting to api.github.com"); process.exit(1); }',
      "const [, owner, repo, , number] = process.argv[3].split('/');",
      "const state = states[`${owner}/${repo}#${number}`];",
      'if (!state) { console.error("gh: Not Found (HTTP 404)"); process.exit(1); }',
      "console.log(JSON.stringify({ state: state === 'open' ? 'open' : 'closed',",
      "  ...(state === 'merged' ? { pull_request: { merged_at: '2026-01-01T00:00:00Z' } } : state === 'closed' ? { pull_request: { merged_at: null } } : {}) }));",
    ].join("\n"),
    { mode: 0o755 },
  );
  const calls = () =>
    existsSync(join(bin, "calls.log"))
      ? readFileSync(join(bin, "calls.log"), "utf8").split("\n").filter(Boolean)
      : [];
  return { env: { ...process.env, PATH: bin }, calls };
}

/** @param {NodeJS.ProcessEnv} env @param {string} plan @param {...string} args */
function checkWith(env, plan, ...args) {
  const run = spawnSync(process.execPath, [script, plan, "--json", ...args], {
    encoding: "utf8",
    env,
  });
  return {
    code: run.status,
    report: /** @type {Report} */ (run.stdout ? JSON.parse(run.stdout) : null),
  };
}

posixOnly(
  "an open item whose every named pull request or issue is merged or closed is listed as possibly finished",
  () => {
    const { plan } = setup({
      ledger: [
        "- [ ] a: land acme/tool#1",
        "- [~] b: wait on https://github.com/acme/tool/issues/2 ... trigger: maintainer reply recheck: 2099-01-01",
        "- [ ] c: release acme/tool#1 and acme/tool#3",
        "- [ ] d: land PR #4",
        "- [ ] e: land #9 in another repository",
      ],
    });
    const gh = fakeGh({
      "acme/tool#1": "merged",
      "acme/tool#2": "closed",
      "acme/tool#3": "open",
      "acme/tool#4": "merged",
    });
    const { code, report } = checkWith(gh.env, plan, "--repo", "acme/tool");
    expect(code).toBe(2);
    expect(report.stale).toEqual([
      expect.stringMatching(/^L6 .*acme\/tool#1 merged/),
      expect.stringMatching(/^L7 .*acme\/tool#2 closed/),
      expect.stringMatching(/^L9 .*acme\/tool#4 merged/),
    ]);
    expect(report.skipped).toEqual([]);
    // #9 is looked up in --repo too, and a reference GitHub does not know leaves the item alone.
    expect(gh.calls()).toHaveLength(5);
  },
);

posixOnly("bare pull request numbers are not checked without --repo", () => {
  const { plan } = setup({ ledger: ["- [ ] d: land PR #4"] });
  const gh = fakeGh({ "acme/tool#4": "merged" });
  const { report } = checkWith(gh.env, plan);
  expect(report.stale).toEqual([]);
  expect(gh.calls()).toHaveLength(0);
  expect(report.skipped).toEqual([expect.stringContaining("--repo")]);
});

posixOnly("without gh, offline or with --offline the GitHub check is skipped and says so", () => {
  const { plan } = setup({ ledger: ["- [ ] a: land acme/tool#1", "- [ ] b: land acme/tool#2"] });
  const missing = fakeGh({});
  rmSync(join(missing.env.PATH, "gh"));
  const offline = fakeGh({ fail: true });
  const flag = fakeGh({ "acme/tool#1": "merged" });
  for (const [env, args, reason] of /** @type {[NodeJS.ProcessEnv, string[], RegExp][]} */ ([
    [missing.env, [], /gh not found/],
    [offline.env, [], /error connecting/],
    [flag.env, ["--offline"], /--offline/],
  ])) {
    const { code, report } = checkWith(env, plan, ...args);
    expect(code).toBe(2);
    expect(report.stale).toEqual([]);
    expect(report.skipped).toEqual([expect.stringMatching(reason)]);
  }
  expect(offline.calls()).toHaveLength(1);
  expect(flag.calls()).toHaveLength(0);
});

posixOnly(
  "a named commit outside the default branch keeps an item open, a landed one decides nothing",
  () => {
    const { notes, plan } = setup();
    const checkout = join(notes, "repo");
    repository(checkout, 2);
    /** @param {...string} args */
    const git = (...args) =>
      spawnSync("git", ["-C", checkout, ...args], { encoding: "utf8" }).stdout.trim();
    const landed = git("rev-parse", "HEAD~1").slice(0, 9);
    git("update-ref", "refs/remotes/origin/main", landed);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
    const local = git("rev-parse", "HEAD").slice(0, 9);
    writeFileSync(
      plan,
      readFileSync(plan, "utf8").replace(
        "## Ledger\n",
        [
          "## Ledger",
          `- [ ] a: land acme/tool#1 (${landed})`,
          `- [ ] b: land acme/tool#1 (${local})`,
          `- [ ] c: the pin is still ${landed}`,
          `- [ ] d: land acme/tool#1 (session ${local.slice(0, 8)}-1234-4567-89ab-123456789abc)`,
          "",
        ].join("\n"),
      ),
    );
    const gh = fakeGh({ "acme/tool#1": "merged" });
    const env = { ...gh.env, PATH: `${gh.env.PATH}:${process.env.PATH}` };
    const { report } = checkWith(env, plan, "--checkout", checkout);
    expect(report.stale).toEqual([
      expect.stringMatching(new RegExp(`^L6 .*acme/tool#1 merged, ${landed} in origin/main`)),
      expect.stringMatching(/^L9 .*acme\/tool#1 merged$/),
    ]);
  },
);

posixOnly(
  "a reference the line already reports as merged or left out is context, not the subject",
  () => {
    const { plan } = setup({
      ledger: [
        "- [~] a: the part left out of acme/tool#1 ... trigger: next release",
        "- [~] b: residual advisories after acme/tool#1 merged ... trigger: next audit",
        "- [ ] c: cda864ac-85b0-4612-b571-1e29c94a32d0 acme/tool#1 merged; clean up acme/tool#2",
      ],
    });
    const gh = fakeGh({ "acme/tool#1": "merged", "acme/tool#2": "merged" });
    const { report } = checkWith(gh.env, plan);
    expect(report.stale).toEqual([expect.stringMatching(/^L8 .*acme\/tool#2 merged$/)]);
    expect(gh.calls()).toHaveLength(1);
  },
);

test("dates that are not on the calendar are rejected or reported", () => {
  const { plan } = setup({ ledger: ["- [~] a: wait ... trigger: x recheck: 2026-02-31"] });
  expect(check(plan, "--today", "2026-13-45").code).toBe(1);
  const { report } = check(plan, "--offline", "--today", "2026-03-01");
  expect(report.recheckDue).toEqual([]);
  expect(report.warnings).toEqual([expect.stringContaining("not a calendar date")]);
});

test("follow-up markers in prose warn, a stray deferred box is a finding, ordinary prose is neither", () => {
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
    extra: [
      "## Log",
      "- Follow-up: edge order needs a re-tune first.",
      "Landed the fix. Still open for later: the perf batch.",
      "Merged it. Deferred: the directory listing.",
      "- [~] stray deferred box ... trigger: x",
      "Recent panel follow-up: recovered the newer decisions.",
      "Offer 3 remains open and unselected.",
      "We can look at this later if it matters.",
    ].join("\n"),
  });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.warnings.map((w) => w.match(/^L\d+/)?.[0])).toEqual(["L9", "L10", "L11"]);
  expect(report.findings.map((f) => f.match(/^L\d+/)?.[0])).toEqual(["L12"]);
});

test("an answered offer line that does not say what happened to the other options warns", () => {
  const { plan } = setup({
    status: "completed",
    ledger: [
      "- [x] Offer DEMO-1 selected 1b ... evidence: PR 1",
      "- [x] Offer DEMO-2 selected 1a; 1b not selected ... evidence: PR 2",
      "- [x] Offer DEMO-3 selected 2A ... evidence: PR 3",
      "- [-] Offer DEMO-3 option 2B ... by: user, not selected",
      "- [x] Offer DEMO-4 selected 1a; rollout deferred until the release ... evidence: PR 4",
      "- [x] Offer DEMO-5 selected 1a, 1b deferred ... evidence: PR 5",
      "- [x] Presented the offer ... evidence: reply text",
    ],
  });
  const { code, report } = check(plan);
  expect(code).toBe(0);
  expect(report.warnings).toEqual([
    expect.stringMatching(/^L6 .*answered offer/),
    expect.stringMatching(/^L10 .*answered offer/),
  ]);
});

/** @param {string} id */
const offerLine = (id, rest = "(presented 2026-10-12): Q1 pick one; 1a recommended") =>
  `- [ ] Offer ${id} ${rest}`;
/** @param {Report} report */
const offerWarning = (report) =>
  report.warnings.filter((warning) => warning.includes("unanswered"));

test("a plan with no offers counts none and prints the count line", () => {
  const { plan } = setup({
    ledger: ["- [ ] a: unanswered decision", "- [x] b ... evidence: PR 1"],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toEqual([]);
  expect(offerWarning(report)).toEqual([]);
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain("unanswered offers: 0\n");
});

test("two unanswered offers are counted and do not warn", () => {
  const { plan } = setup({ ledger: [offerLine("DEMO-1"), offerLine("DEMO-2")] });
  const { code, report } = check(plan);
  expect(code).toBe(2);
  expect(report.unansweredOffers).toEqual([
    expect.stringMatching(/^L6 \[ \] Offer DEMO-1/),
    expect.stringMatching(/^L7 \[ \] Offer DEMO-2/),
  ]);
  expect(offerWarning(report)).toEqual([]);
  const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
  expect(text).toContain("unanswered offers: 2\n");
});

test("three or more unanswered offers warn to start a walk-through and leave the exit code alone", () => {
  for (const count of [3, 4]) {
    const ids = Array.from({ length: count }, (_, i) => `DEMO-${i + 1}`);
    const { plan } = setup({ ledger: ids.map((id) => offerLine(id)) });
    const { code, report } = check(plan);
    expect(code).toBe(2);
    expect(report.unansweredOffers).toHaveLength(count);
    expect(offerWarning(report)).toEqual([
      expect.stringMatching(new RegExp(`^${count} offers are open and unanswered.*walk-through`)),
    ]);
    const text = spawnSync(process.execPath, [script, plan], { encoding: "utf8" }).stdout;
    expect(text).toContain(`unanswered offers: ${count}\n`);
    expect(text).toMatch(/warning: \d offers are open and unanswered/);
  }
});

test("an offer answered, superseded or dropped on another ledger line is not counted", () => {
  const { plan } = setup({
    ledger: [
      offerLine("DEMO-1"),
      "- [x] Offer DEMO-1 answered `go` = 1a; 1b not selected ... evidence: user message",
      offerLine("DEMO-2"),
      "- [-] Offer DEMO-2 superseded by offer DEMO-3 ... by: superseded",
      offerLine("DEMO-3"),
      offerLine("DEMO-4"),
      "- [-] Offer DEMO-4 withdrawn before any answer ... by: user, no longer needed",
      offerLine("DEMO-5"),
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toEqual([
    expect.stringMatching(/Offer DEMO-3 /),
    expect.stringMatching(/Offer DEMO-5 /),
  ]);
});

test("an offer that is only awaiting the user's reply stays unanswered", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] Offer DEMO-1 sent; awaiting user reply",
      "- [ ] Offer DEMO-2 sent; waiting for the user reply",
      "- [ ] Offer DEMO-3 sent; pending user reply",
      "- [ ] Offer DEMO-4 sent; user reply pending",
      "- [ ] Offer DEMO-5 sent; user reply is pending",
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toHaveLength(5);
});

test("an offer the user chose is answered", () => {
  const { plan } = setup({
    ledger: [offerLine("ABC-12"), "- [x] Offer ABC-12 chosen 1a ... evidence: PR 1"],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toEqual([]);
});

test("only by, into and with mark a replacement offer; behind, after and under do not", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] Offer DEMO-4 is queued behind offer DEMO-3",
      "- [ ] Offer DEMO-5 is presented after offer DEMO-6",
      "- [ ] Offer DEMO-7 is presented under offer DEMO-8",
      "- [-] Offer DEMO-1 superseded by offer DEMO-2 ... by: superseded",
      offerLine("DEMO-2"),
      "- [-] Offer DEMO-9 folded into offer DEMO-10 ... by: superseded",
      offerLine("DEMO-10"),
      "- [-] Offer DEMO-11 merged with offer DEMO-12 ... by: superseded",
      offerLine("DEMO-12"),
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toHaveLength(9);
});

test("an offer named on several open lines is one offer", () => {
  const { plan } = setup({
    ledger: [
      offerLine("DEMO-1"),
      "- [ ] Offer DEMO-1 question 2 still unanswered ... recheck: 2026-10-20",
      offerLine("DEMO-2"),
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toHaveLength(2);
});

test("deferred items and prose that only mention an offer are not unanswered offers", () => {
  const { plan } = setup({
    ledger: [
      "- [~] Offer DEMO-1 held for later ... trigger: next release",
      "- [ ] Draft an offer for the CI-2 failure",
      "- [ ] Offers DEMO-2 and DEMO-3 are queued in the walk-through",
      "- [ ] Check why DEMO-4 was not offered to the user",
      "- [ ] Question 12 (queued): the worker's own offer id DEMO-7 is not used",
      "- [x] Offer DEMO-5 presented ... evidence: reply text",
      "- [-] Offer DEMO-6 ... by: user, not selected",
    ],
  });
  const { report } = check(plan);
  expect(report.unansweredOffers).toEqual([]);
});

test("items tied to another thread need a re-check date, and dates within a week are listed", () => {
  const { plan } = setup({
    ledger: [
      "- [~] a: comment on acme/tool#5 ... trigger: maintainer reply",
      "- [~] b: upstream review ... trigger: maintainer reply recheck: 2026-10-01",
      "- [ ] c: asked the release session about the tag; reply route: its plan ... recheck: 2026-10-15",
      "- [~] d: wait for the upstream release ... trigger: release recheck: 2026-11-30",
      "- [~] e: unrelated local idea ... trigger: next failure",
      "- [ ] f: asked the design thread which layout to keep",
      "- [~] g: wait for PR #4 to merge ... trigger: merge",
    ],
  });
  const { report } = check(plan, "--offline", "--today", "2026-10-11");
  expect(report.recheckDue).toEqual([
    expect.stringMatching(/^L7 .*overdue since 2026-10-01/),
    expect.stringMatching(/^L8 .*due 2026-10-15/),
  ]);
  expect(report.warnings).toEqual([
    expect.stringMatching(/^L6 .*recheck:/),
    expect.stringMatching(/^L11 .*recheck:/),
    expect.stringMatching(/^L12 .*recheck:/),
  ]);
});

test("an open line whose re-check date has passed and whose pull request, thread or commit a later done line names is listed", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] a: wait for acme/tool#5 ... recheck: 2026-10-01",
      "- [~] b: ask mcp:0a1b2c3d about the tag ... trigger: reply recheck: 2026-10-02",
      "- [ ] c: land fix 1a2b3c4 ... recheck: 2026-10-03",
      "- [ ] d: PR #9 review ... recheck: 2026-10-04",
      "- [ ] e: ask about acme/tool#6 ... recheck: 2026-10-05",
      "- [ ] f: DEMO-OFFER-20261001-7 follow-up ... recheck: 2026-10-06",
      "- [x] a done: acme/tool#5 merged ... evidence: merge commit",
      "- [x] b done: reply from mcp:0a1b2c3d-1111-2222-3333-444444444444 ... evidence: thread",
      "- [x] c done: landed 1a2b3c4d5e ... evidence: git log",
      "- [x] d done: acme/tool#9 closed ... evidence: closed",
      "- [x] f done: DEMO-OFFER-20261001-7 answered ... evidence: reply",
    ],
  });
  const { code, report } = check(plan, "--offline", "--repo", "acme/tool", "--today", "2026-10-11");
  expect(report.resolvedLater).toEqual([
    expect.stringMatching(/^L6 .*acme\/tool#5.*L12/),
    expect.stringMatching(/^L7 .*thread:0a1b2c3d.*L13/),
    expect.stringMatching(/^L8 .*commit:1a2b3c4.*L14/),
    expect.stringMatching(/^L9 .*acme\/tool#9.*L15/),
    expect.stringMatching(/^L11 .*offer:DEMO-OFFER-20261001-7.*L16/),
  ]);
  // A group, not a finding: the exit code still comes from the open items.
  expect(code).toBe(2);
  expect(report.findings).toEqual([]);
});

test("a done line that comes first, a common token or a different item does not list the open line", () => {
  const common = Array.from(
    { length: 8 },
    (_, i) => `- [x] common ${i}: see acme/tool#77 ... evidence: x`,
  );
  const { plan } = setup({
    ledger: [
      "- [x] earlier: acme/tool#1 merged ... evidence: merge",
      "- [ ] a: wait for acme/tool#1 ... recheck: 2026-10-01",
      "- [x] b first: acme/tool#2 merged ... evidence: merge",
      "- [ ] b: follow up on acme/tool#2 ... recheck: 2026-10-01",
      "- [ ] c: wait for acme/tool#77 ... recheck: 2026-10-01",
      "- [ ] d: wait for acme/tool#3 ... recheck: 2026-10-01",
      "- [x] d other: acme/tool#4 merged ... evidence: merge",
      "- [ ] e: wait for acme/tool#5 ... recheck: 2026-10-01",
      "- [x] e other: acme/tool#5 merged but check UTF-8 ... evidence: merge",
      ...common,
    ],
  });
  const { report } = check(plan, "--offline", "--repo", "acme/tool", "--today", "2026-10-11");
  expect(report.resolvedLater).toEqual([expect.stringMatching(/^L13 .*acme\/tool#5/)]);
});

test("an open line is listed without waiting for its re-check date, and a work id ties lines together", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] a: wait for acme/tool#5 ... recheck: 2026-10-20",
      "- [ ] b: land demo-docs-fix-20261016",
      "- [~] c: sync release-0.17.0-20261018 to the mirror ... trigger: release",
      "- [ ] d: tidy hr-plain-prose wording",
      "- [ ] e: rerun on 2026-10-16-03",
      "- [x] a done: acme/tool#5 merged ... evidence: merge",
      "- [x] b done: demo-docs-fix-20261016 landed ... evidence: git log",
      "- [x] c done: release-0.17.0-20261018 synced ... evidence: mirror",
      "- [x] d other: hr-plain-prose checker fixed ... evidence: x",
      "- [x] e other: rerun on 2026-10-16-03 ... evidence: x",
    ],
  });
  const { report } = check(plan, "--offline", "--repo", "acme/tool", "--today", "2026-10-11");
  expect(report.resolvedLater).toEqual([
    expect.stringMatching(/^L6 .*acme\/tool#5.*L11/),
    expect.stringMatching(/^L7 .*work:demo-docs-fix-20261016.*L12/),
    expect.stringMatching(/^L8 .*work:release-0\.17\.0-20261018.*L13/),
  ]);
});

for (const identity of [
  "3f9a2c1e-7b4d-4e68-9a15-c0d2e8b6f471",
  "cda864ac-85b0-4612-b571-1e29c94a32d0",
  "CDA864AC-85B0-4612-B571-1E29C94A32D0",
  "mcp%3A3f9a2c1e-7b4d-4e68-9a15-c0d2e8b6f471",
  "run:thread:mcp%3Acda864ac-85b0-4612-b571-1e29c94a32d0:ordinal:3",
  "run:thread:mcp%253Acda864ac-85b0-4612-b571-1e29c94a32d0:ordinal:3",
  "https://example.com/sessions/cda864ac-85b0-4612-b571-1e29c94a32d0",
]) {
  test(`a shared UUID does not resolve unrelated ledger work: ${identity}`, () => {
    const { plan } = setup({
      ledger: [
        `- [ ] ask session ${identity} for the pin`,
        `- [x] asked session ${identity} for the list ... evidence: sent`,
      ],
    });
    const { code, report } = check(plan, "--offline");
    expect(code).toBe(2);
    expect(report.open).toHaveLength(1);
    expect(report.resolvedLater).toEqual([]);
  });
}

for (const prefix of ["docs-fix-20261016.", "docs-fix-20261016-", "DOCS-FIX-20261016."]) {
  test(`UUID-bearing IDs do not share a truncated work or offer prefix: ${prefix}`, () => {
    const { plan } = setup({
      ledger: [
        `- [ ] wait for ${prefix}cda864ac-85b0-4612-b571-1e29c94a32d0`,
        `- [x] finished ${prefix}3f9a2c1e-7b4d-4e68-9a15-c0d2e8b6f471 ... evidence: sent`,
        `- [ ] ${prefix}cda864ac-85b0-4612-b571-1e29c94a32d0: land docs-check-20261019`,
        `- [x] ${prefix}3f9a2c1e-7b4d-4e68-9a15-c0d2e8b6f471: docs-check-20261019 done ... evidence: git`,
      ],
    });
    const { code, report } = check(plan, "--offline");
    expect(code).toBe(2);
    expect(report.open).toHaveLength(2);
    expect(report.resolvedLater).toEqual([
      expect.stringMatching(
        /^L8 .* — work:docs-check-20261019 is named by later done line\(s\) L9$/,
      ),
    ]);
  });
}

posixOnly("UUID repository names retain URL and shorthand GitHub references", () => {
  const name = "cda864ac-85b0-4612-b571-1e29c94a32d0";
  const { plan } = setup({
    ledger: [
      `- [ ] land https://github.com/acme/${name}/pull/123`,
      `- [ ] finish acme/${name}#124`,
      `- [x] finished acme/${name}#124 ... evidence: git`,
    ],
  });
  const gh = fakeGh({ [`acme/${name}#123`]: "merged", [`acme/${name}#124`]: "closed" });
  const { code, report } = checkWith(gh.env, plan);
  expect(code).toBe(2);
  expect(report.stale).toEqual([
    expect.stringContaining(`acme/${name}#123 merged`),
    expect.stringContaining(`acme/${name}#124 closed`),
  ]);
  expect(report.resolvedLater).toEqual([
    expect.stringMatching(/^L7 .* is named by later done line\(s\) L8$/),
  ]);
  expect(gh.calls()).toHaveLength(2);
});

test("UUIDs leave genuine commit, work and explicit thread matches on the same lines intact", () => {
  const uuid = "cda864ac-85b0-4612-b571-1e29c94a32d0";
  const { plan } = setup({
    ledger: [
      `- [ ] session ${uuid}: land 6b5c7aef for docs-fix-20261019`,
      `- [x] session ${uuid}: landed 6b5c7aef123 for docs-fix-20261019 ... evidence: git`,
      `- [ ] ask mcp:${uuid} about the pin`,
      `- [x] reply from mcp:${uuid} ... evidence: sent`,
    ],
  });
  const { report } = check(plan, "--offline");
  expect(report.resolvedLater).toEqual([
    expect.stringMatching(/^L6 .*commit:6b5c7ae, work:docs-fix-20261019.*L7$/),
    expect.stringMatching(/^L8 .* — thread:cda864ac is named by later done line\(s\) L9$/),
  ]);
});

test("an open ledger of more than 100 lines or a plan over 256 KiB warns", () => {
  /** @param {number} count */
  const items = (count) => Array.from({ length: count }, (_, i) => `- [ ] item ${i}`);
  /** @param {Report} report */
  const budget = (report) => report.warnings.filter((warning) => warning.includes("budget"));
  expect(budget(check(setup({ ledger: items(100) }).plan, "--offline").report)).toEqual([]);
  expect(budget(check(setup({ ledger: items(101) }).plan, "--offline").report)).toEqual([
    expect.stringMatching(/101 open or deferred ledger lines.*over the budget of 100/),
  ]);
  const large = setup({ ledger: items(1), extra: "x".repeat(256 * 1024) });
  expect(budget(check(large.plan, "--offline").report)).toEqual([
    expect.stringMatching(/plan is 25\d KiB.*over the budget of 256 KiB/),
  ]);
  const small = setup({ ledger: items(1), extra: "x".repeat(255 * 1024) });
  expect(budget(check(small.plan, "--offline").report)).toEqual([]);
});

test("a commit of only digits or only letters counts after the word commit or sha, a bare run of them does not", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] a: land commit 1234567 ... recheck: 2026-10-01",
      "- [ ] b: land sha abcdefa ... recheck: 2026-10-01",
      "- [ ] c: land 7654321 ... recheck: 2026-10-01",
      "- [x] a done: commit 1234567890 landed ... evidence: git log",
      "- [x] b done: sha ABCDEFAB landed ... evidence: git log",
      "- [x] c done: landed 7654321 ... evidence: git log",
    ],
  });
  const { report } = check(plan, "--offline", "--today", "2026-10-11");
  expect(report.resolvedLater).toEqual([
    expect.stringMatching(/^L6 .*commit:1234567.*L9/),
    expect.stringMatching(/^L7 .*commit:abcdefa.*L10/),
  ]);
});

test("the later-done-line group still runs on a plan that fails its lint", () => {
  const { plan } = setup({
    ledger: [
      "- [ ] a: wait for acme/tool#5 ... recheck: 2026-10-01",
      "- [~] broken: deferred without a trigger",
      "- [x] a done: acme/tool#5 merged ... evidence: merge",
    ],
  });
  const { code, report } = check(plan, "--offline", "--repo", "acme/tool", "--today", "2026-10-11");
  expect(code).toBe(1);
  expect(report.resolvedLater).toEqual([expect.stringMatching(/^L6 .*acme\/tool#5/)]);
});

// notes/audits/<project>/last-audit.json, the record hr-forgotten-work-audit writes.
/** @param {string} notes @param {string} project @param {unknown} record */
function auditRecord(notes, project, record) {
  mkdirSync(join(notes, "audits", project), { recursive: true });
  const text = typeof record === "string" ? record : JSON.stringify(record);
  writeFileSync(join(notes, "audits", project, "last-audit.json"), text);
}

/** @param {string} plan @param {string} project */
function withProject(plan, project) {
  writeFileSync(
    plan,
    readFileSync(plan, "utf8").replace("Purpose: demo\n", `Purpose: demo\nProject: ${project}\n`),
  );
}

/** @param {Report} report */
const auditWarnings = (report) => report.warnings.filter((warning) => /audit/i.test(warning));

test("a plan without a Project line gets no audit warning", () => {
  const { plan } = setup({ status: "completed", ledger: ["- [x] a: shipped - evidence: x"] });
  const { code, report } = check(plan, "--today", "2026-10-11");
  expect(code).toBe(0);
  expect(report.warnings).toEqual([]);
});

test("a project with no audit record warns and names where the record belongs", () => {
  const { plan, notes } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  withProject(plan, "demo-app");
  const { code, report } = check(plan, "--today", "2026-10-11");
  expect(code).toBe(0);
  expect(auditWarnings(report)).toEqual([
    expect.stringContaining(join(notes, "audits", "demo-app", "last-audit.json")),
  ]);
  expect(auditWarnings(report)[0]).toContain("no forgotten-work audit");
});

test("an audit older than 30 days warns; one 30 days old or newer does not", () => {
  const { plan, notes } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  withProject(plan, "demo-app");
  const record = { project: "demo-app", date: "2026-09-10", scope: "all sessions", result: "r.md" };
  auditRecord(notes, "demo-app", record);
  const old = check(plan, "--today", "2026-10-11");
  expect(old.code).toBe(0);
  expect(auditWarnings(old.report)).toEqual([
    expect.stringMatching(/last forgotten-work audit .*2026-09-10, 31 days ago/),
  ]);
  auditRecord(notes, "demo-app", { ...record, date: "2026-09-11" });
  expect(auditWarnings(check(plan, "--today", "2026-10-11").report)).toEqual([]);
});

test("an unreadable or incomplete audit record warns instead of passing", () => {
  const { plan, notes } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  withProject(plan, "demo-app");
  for (const record of [
    "not json",
    { project: "demo-app", date: "2026-02-31", scope: "x", result: "r.md" },
    { project: "demo-app", date: "2026-10-01", result: "r.md" },
  ]) {
    auditRecord(notes, "demo-app", record);
    const { code, report } = check(plan, "--today", "2026-10-11");
    expect(code).toBe(0);
    expect(auditWarnings(report)).toEqual([
      expect.stringContaining("cannot read the audit record"),
    ]);
  }
});

test("a Project value that is not a plain name warns instead of reading outside the audits folder", () => {
  const { plan } = setup({ status: "completed", ledger: ["- [x] a: shipped - evidence: x"] });
  withProject(plan, "../elsewhere");
  const { report } = check(plan, "--today", "2026-10-11");
  expect(auditWarnings(report)).toEqual([expect.stringContaining("not a plain project name")]);
});

test("a Project URL header is not a Project line", () => {
  const { plan } = setup({ status: "completed", ledger: ["- [x] a: shipped - evidence: x"] });
  writeFileSync(
    plan,
    readFileSync(plan, "utf8").replace(
      "Purpose: demo\n",
      "Purpose: demo\nProject URL: https://example.com\n",
    ),
  );
  expect(auditWarnings(check(plan, "--today", "2026-10-11").report)).toEqual([]);
});

test("an audit dated after today is reported, not counted as fresh", () => {
  const { plan, notes } = setup({
    status: "completed",
    ledger: ["- [x] a: shipped - evidence: x"],
  });
  withProject(plan, "demo-app");
  auditRecord(notes, "demo-app", {
    project: "demo-app",
    date: "2026-12-01",
    scope: "x",
    result: "r.md",
  });
  expect(auditWarnings(check(plan, "--today", "2026-10-11").report)).toEqual([
    expect.stringContaining("dated after today"),
  ]);
});

test.skipIf(process.platform === "win32")("runs when started through a symlink", () => {
  const { notes, plan } = setup({ ledger: ["- [ ] Open item"] });
  const link = join(notes, "floor.mjs");
  symlinkSync(script, link);
  const run = spawnSync(process.execPath, [link, plan, "--offline", "--json"], {
    encoding: "utf8",
  });
  expect(run.status).toBe(2);
  expect(JSON.parse(run.stdout).open).toHaveLength(1);
});

test("a ledger line whose mark cannot be read is a finding, so the result is not nothing open", () => {
  const { plan } = setup({
    status: "completed",
    ledger: ["- [x ] a: shipped - evidence: x", "- [wip] b", "1. [ ] c"],
    extra: "## Notes\n- [parked] d\n",
  });
  const { code, report } = check(plan, "--archive");
  expect(code).toBe(2);
  expect(report.errors).toEqual([]);
  expect(report.open).toEqual([]);
  expect(report.findings).toEqual([
    expect.stringContaining("has a mark that cannot be read: - [wip] b"),
    expect.stringContaining("has a mark that cannot be read: 1. [ ] c"),
  ]);
  expect(report.warnings).toEqual([expect.stringContaining("outside the ledger: - [parked] d")]);
  expect(existsSync(plan)).toBe(true);
});

test("a close-out is not due while a ledger line cannot be read", () => {
  const deferred = "- [~] a: later trigger: a release";
  expect(check(setup({ ledger: [deferred] }).plan).report.closeOutDue).toBe(true);
  expect(check(setup({ ledger: [deferred, "- [wip] b"] }).plan).report.closeOutDue).toBe(false);
});
