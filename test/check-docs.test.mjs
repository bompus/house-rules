// Data-driven tests for scripts/check-docs.mjs (no hardcoded live counts or tool versions).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkDocNumbers, countWord, loadExpectedDocs } from "../scripts/check-docs.mjs";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readme = readFileSync(join(rootDir, "README.md"), "utf8");
const configDoc = readFileSync(join(rootDir, "docs", "configuration.md"), "utf8");
const expected = loadExpectedDocs(rootDir);

/**
 * Replace an exact substring once and fail the test if the test mutation target disappeared.
 * @param {string} text
 * @param {string} find
 * @param {string} replace
 */
function mutateOnce(text, find, replace) {
  assert.ok(text.includes(find), `expected fixture text to contain ${JSON.stringify(find)}`);
  return text.replace(find, replace);
}

test("current README.md and docs/configuration.md have zero drift", () => {
  assert.deepEqual(checkDocNumbers({ rootDir }), []);
});

test("CLI accepts --docs-only and rejects unknown flags", () => {
  const out = execFileSync(
    process.execPath,
    [join(rootDir, "scripts", "check-docs.mjs"), "--docs-only"],
    { encoding: "utf8" },
  );
  assert.match(out, /match canonical repository sources/);
  assert.throws(
    () =>
      execFileSync(process.execPath, [join(rootDir, "scripts", "check-docs.mjs"), "--bogus"], {
        stdio: "pipe",
      }),
    /unknown argument: --bogus/,
  );
});

test("detects drift in starter skill count across README.md and docs/configuration.md", () => {
  const wrongWord = countWord(expected.freshSkills + 1);
  const badReadmeLead = mutateOnce(
    readme,
    `Fresh installs select ${expected.freshSkillsWord} skills`,
    `Fresh installs select ${wrongWord} skills`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: badReadmeLead }).some((e) =>
      e.includes("lead fresh-install skill count"),
    ),
  );

  const badModifiersLead = mutateOnce(readme, "Modifiers start off.", "Modifiers start on.");
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: badModifiersLead }).some((e) =>
      e.includes("lead modifiers-off claim"),
    ),
  );

  const badConfig = mutateOnce(
    configDoc,
    `sample config with ${expected.freshSkillsWord} skills`,
    `sample config with ${wrongWord} skills`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, configDocText: badConfig }).some((e) =>
      e.includes("docs/configuration.md fresh-install count"),
    ),
  );
});

test("enforces strict numeric token boundaries for pinned tool and runtime versions", () => {
  const badRuffTrailingDigit = mutateOnce(
    readme,
    `Ruff ${expected.tools.ruff}`,
    `Ruff ${expected.tools.ruff}1`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: badRuffTrailingDigit }).some((e) =>
      e.includes("check tool versions"),
    ),
  );

  const badBunTrailingDigit = mutateOnce(
    readme,
    `[Bun](https://bun.sh) ${expected.runtime.bunDisplayMin} or newer`,
    `[Bun](https://bun.sh) ${expected.runtime.bunDisplayMin}1 or newer`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: badBunTrailingDigit }).some((e) =>
      e.includes("quick-start runtime requirements"),
    ),
  );

  const badNodeTrailingDigit = mutateOnce(
    configDoc,
    `Node ${expected.runtime.nodeDisplayMin}+ supports the same\ninterface.`,
    `Node ${expected.runtime.nodeDisplayMin}1+ supports the same\ninterface.`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, configDocText: badNodeTrailingDigit }).some((e) =>
      e.includes("docs/configuration.md CLI Node minimum"),
    ),
  );
});

test("detects stale, duplicate, and missing rows in README Modifiers and Skills tables", () => {
  const firstMod = expected.modifiers[0];
  const firstSkill = expected.skills[0];
  assert.ok(firstMod && firstSkill);

  const withStaleMod = mutateOnce(
    readme,
    `| \`${firstMod}\``,
    `| \`stale-modifier-row\` | Stale entry. |\n| \`${firstMod}\``,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: withStaleMod }).some((e) =>
      e.includes("## Modifiers stale rows: stale-modifier-row"),
    ),
  );

  const withDuplicateSkill = mutateOnce(
    readme,
    `| \`${firstSkill}\``,
    `| \`${firstSkill}\` | Duplicate. |\n| \`${firstSkill}\``,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: withDuplicateSkill }).some((e) =>
      e.includes(`## Skills duplicate rows: ${firstSkill}`),
    ),
  );

  const withUnbacktickedStaleSkill = mutateOnce(
    readme,
    `| \`${firstSkill}\``,
    `| stale-plain-skill | Obsolete entry without backticks. |\n| \`${firstSkill}\``,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: withUnbacktickedStaleSkill }).some((e) =>
      e.includes("## Skills stale rows: stale-plain-skill"),
    ),
  );

  const missingSkill = readme
    .split("\n")
    .filter((line) => !line.startsWith(`| \`${firstSkill}\``))
    .join("\n");
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: missingSkill }).some((e) =>
      e.includes(`## Skills missing rows: ${firstSkill}`),
    ),
  );
});

test("detects drift in core reference list and historical eval replay scores", () => {
  const firstRef = expected.coreRefLabels[0];
  assert.ok(firstRef);
  const badConfigRef = mutateOnce(
    configDoc,
    "always contribute their references",
    ", Extra section always contribute their references",
  );
  assert.ok(
    checkDocNumbers({ rootDir, configDocText: badConfigRef }).some((e) =>
      e.includes("core references stale: Extra section"),
    ),
  );

  const badEvalScore = mutateOnce(
    readme,
    `${expected.evalReplay.opus.rules} of ${expected.evalReplay.total} replies`,
    `${expected.evalReplay.opus.rules}0 of ${expected.evalReplay.total} replies`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: badEvalScore }).some((e) =>
      e.includes("eval replay rules scores"),
    ),
  );

  const capRuns =
    expected.evalReplay.runsWord.charAt(0).toUpperCase() + expected.evalReplay.runsWord.slice(1);
  const wrongRuns = countWord(expected.evalReplay.runsCount + 1);
  const capWrongRuns = wrongRuns.charAt(0).toUpperCase() + wrongRuns.slice(1);
  const badRunsCaveat = mutateOnce(
    readme,
    `${capRuns} runs per scenario is a small sample`,
    `${capWrongRuns} runs per scenario is a small sample`,
  );
  assert.ok(
    checkDocNumbers({ rootDir, readmeText: badRunsCaveat }).some((e) =>
      e.includes("eval replay sample-size caveat"),
    ),
  );
});
