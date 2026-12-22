import { afterEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { archivePlan, archiveText } from "../scripts/archive-closed-lines.mjs";

const scripts = join(import.meta.dirname, "..", "scripts");
/** @type {string[]} */
const roots = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

const now = new Date(2026, 11, 22, 12);
const old = "(closed 2026-12-14 09:00 -07:00)";
/** @param {string[]} ledger */
const planText = (ledger) =>
  ["Owner: Alice", "Status: active", "", "## Ledger", ...ledger, ""].join("\n");
/** @param {string[]} ledger @param {boolean} [allClosed] */
const split = (ledger, allClosed = false) =>
  archiveText(planText(ledger), { today: "2026-12-22", allClosed, historyFile: "h.md" });
/** @param {string} text */
function planFile(text) {
  const root = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP ?? tmpdir(), "archive-lines-"));
  roots.push(root);
  writeFileSync(join(root, "plan.md"), text);
  return { root, plan: join(root, "plan.md") };
}
/** @param {string} plan @param {string[]} args */
const close = (plan, ...args) =>
  spawnSync(
    process.execPath,
    [join(scripts, "close-ledger-line.mjs"), plan, "--evidence", "done", ...args],
    { encoding: "utf8" },
  );
// Over 256 KiB in lines the ledger parser ignores.
const filler = `\n## Notes\n${"filler\n".repeat(40_000)}`;

test("an old closed item moves with its continuation lines and no line number changes", () => {
  const result = split([
    "- [ ] first, still open",
    `- [x] second … evidence: ok`,
    `  and more ${old}`,
    "- [-] third … by: Bob (dropped 2026-12-01 10:00)",
    "- [~] fourth trigger: release",
  ]);
  expect(result.count).toBe(2);
  expect(result.history).toBe(
    `- [x] second … evidence: ok <!-- L6 -->\n  and more ${old} <!-- L7 -->\n- [-] third … by: Bob (dropped 2026-12-01 10:00) <!-- L8 -->\n`,
  );
  expect(result.text.split("\n").slice(4, 9)).toEqual([
    "- [ ] first, still open",
    "- LEDGER-HISTORY-ARCHIVED: closed items move word for word to the files named here | 2026-12-22: 2 closed item(s) to h.md",
    "",
    "",
    "- [~] fourth trigger: release",
  ]);
  // A second run finds nothing.
  expect(
    archiveText(result.text, { today: "2026-12-22", allClosed: false, historyFile: "h.md" }).count,
  ).toBe(0);
});

test("only the closing stamp dates an item, and it must be more than 7 days old", () => {
  const kept = [
    "- [x] seven days … evidence: ok (closed 2026-12-15 09:00 -07:00)",
    "- [x] 2026-01-02 no stamp … evidence: merged 2026-01-02",
    "- [x] a date of something else … evidence: other/tool closed (closed 2026-01-02)",
    `- [x] noted later … evidence: ok ${old} and one more note`,
    "- [x] no such day … evidence: ok (closed 2026-02-30 09:00)",
  ];
  expect(split(kept).count).toBe(0);
  expect(split(kept).undated).toBe(4);
  expect(split(kept, true).count).toBe(5);
});

test("a closed item stays while open work depends on it", () => {
  for (const allClosed of [false, true]) {
    expect(
      split(
        [
          "- [ ] waits for acme/tool#5",
          `- [x] acme/tool#5 … evidence: merged ${old}`,
          "- [ ] offer ABC-12: which one?",
          `- [x] offer ABC-12 answered 1a … evidence: ok ${old}`,
          `- [x] parent … evidence: ok ${old}`,
          "  - [ ] child",
          `- [x] text below a heading … evidence: ok ${old}`,
          "### Part two",
          "  joined to the item above",
        ],
        allClosed,
      ).count,
    ).toBe(0);
  }
});

test("a plan with a deferred pointer line gets the note there", () => {
  const { text } = split([
    "- [~] LEDGER-HISTORY-ARCHIVED: see the history files trigger: none",
    `- [x] a … evidence: ok ${old}`,
  ]);
  expect(text.split("\n").slice(4, 6)).toEqual([
    "- [~] LEDGER-HISTORY-ARCHIVED: see the history files trigger: none | 2026-12-22: 1 closed item(s) to h.md",
    "",
  ]);
});

test("the files keep the old plan and its permissions, and a second run takes a new name", () => {
  const text = planText(["- [ ] open", `- [x] a … evidence: ok ${old}`]);
  const { root, plan } = planFile(text);
  chmodSync(plan, 0o600);
  expect(archivePlan(plan, { now })).toBe("");
  expect(archivePlan(plan, { now, minBytes: 0, dryRun: true })).toStartWith("dry run: 1 closed");
  expect(readdirSync(root)).toEqual(["plan.md"]);
  expect(archivePlan(plan, { now, minBytes: 0 })).toStartWith("1 closed item(s) moved");
  expect(readFileSync(`${plan}.before-archive`, "utf8")).toBe(text);
  expect(readFileSync(join(root, "plan-history-20261222.md"), "utf8")).toEndWith(
    `- [x] a … evidence: ok ${old} <!-- L6 -->\n`,
  );
  if (process.platform !== "win32") {
    expect(statSync(join(root, "plan-history-20261222.md")).mode & 0o777).toBe(0o600);
    expect(statSync(plan).mode & 0o777).toBe(0o600);
  }
  writeFileSync(plan, `${readFileSync(plan, "utf8")}- [x] b … evidence: ok ${old}\n`);
  archivePlan(plan, { now, minBytes: 0 });
  expect(existsSync(join(root, "plan-history-20261222b.md"))).toBe(true);
});

test("closing a line archives a plan over the limit, and --no-archive does not", () => {
  const ledger = ["- [ ] one", "- [ ] two", `- [x] a … evidence: ok ${old}`, "- [ ] three"];
  const { root, plan } = planFile(planText(ledger) + filler);
  expect(close(plan, "--line", "5", "--no-archive").stdout).toBe("L5 marked done\n");
  expect(readdirSync(root)).toEqual(["plan.md"]);
  const run = close(plan, "--line", "6");
  expect(run.status).toBe(0);
  expect(run.stdout).toMatch(
    /^L6 marked done\n1 closed item\(s\) moved to plan-history-\d{8}\.md /,
  );
  // The number read before the archive still names the same item.
  expect(close(plan, "--line", "8", "--expect", "three").status).toBe(0);

  const small = planFile(planText(ledger));
  expect(close(small.plan, "--line", "5").stdout).toBe("L5 marked done\n");
  expect(readdirSync(small.root)).toEqual(["plan.md"]);
});

test("a failed archive leaves the line closed and the plan otherwise unchanged", () => {
  const { root, plan } = planFile(
    planText(["- [ ] one", `- [x] a … evidence: ok ${old}`]) + filler,
  );
  mkdirSync(join(root, "plan.md.before-archive"));
  const run = close(plan, "--line", "5", "--time", "2026-12-22 09:00");
  expect(run.status).toBe(0);
  expect(run.stderr).toStartWith("the line is closed, but not archived: ");
  expect(readFileSync(plan, "utf8")).toBe(
    planText([
      "- [x] one … evidence: done (closed 2026-12-22 09:00)",
      `- [x] a … evidence: ok ${old}`,
    ]) + filler,
  );
  expect(
    readdirSync(root)
      .filter((name) => name !== "plan.lock")
      .sort(),
  ).toEqual(["plan.md", "plan.md.before-archive"]);
});

test.skipIf(!Bun.which("flock"))("a caller holding the plan lock can close and archive", () => {
  const { root, plan } = planFile(
    planText(["- [ ] one", `- [x] a … evidence: ok ${old}`]) + filler,
  );
  const run = spawnSync(
    "flock",
    [
      join(root, "plan.lock"),
      "sh",
      "-c",
      '"$1" "$2" "$3" --line 5 --evidence done',
      "sh",
      process.execPath,
      join(scripts, "close-ledger-line.mjs"),
      plan,
    ],
    { encoding: "utf8" },
  );
  expect(run.stderr).toBe("");
  expect(run.stdout).toContain("1 closed item(s) moved");
});
