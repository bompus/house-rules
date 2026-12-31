import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { compose, composeConfiguration, loadFragments, parseFragment } from "../composition.mjs";
import { scratch } from "./fixture.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const selected = { modifiers: ["release-batching"], skills: { include: [] } };
/** @param {string[]} args */
const cli = (args) =>
  spawnSync(process.execPath, [join(root, "compose.mjs"), ...args], { encoding: "utf8" });

test("inline callers and disabled modifiers preserve policy without requiring a bundle", (t) => {
  const dir = scratch(t, "reference-inline-");
  const full = composeConfiguration(selected, dir);
  assert.match(full.rules, /Every release's notes must/);
  assert.equal(full.references.size, 0);
  assert.equal(
    compose(readFileSync(join(root, "rules/core.md"), "utf8"), loadFragments(selected, dir)),
    full.rules,
  );
  assert.throws(
    () => composeConfiguration(selected, dir, { referencesDirectory: "" }),
    /non-empty string/,
  );
  const disabled = composeConfiguration({ skills: { include: [] } }, dir, {
    referencesDirectory: "resources",
  });
  assert.doesNotMatch(disabled.rules, /## Release batching/);
  assert.deepEqual(
    [...disabled.references.keys()],
    [
      "reporting.md",
      "github-actions.md",
      "thread-visuals.md",
      "repository-work.md",
      "landing.md",
      "coordination-and-isolation.md",
      "implementation-economy.md",
      "durable-notes.md",
      "writing-and-naming.md",
    ],
  );
  const config = join(dir, "config.json");
  writeFileSync(config, JSON.stringify(selected));
  const result = cli(["--config", config]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, full.rules);
  assert.deepEqual(Object.keys(selected), ["modifiers", "skills"]);
});

test("copied rules retain the full procedure with no skills or source checkout", (t) => {
  const dir = scratch(t, "reference-copy-");
  const source = join(dir, "source");
  mkdirSync(source);
  for (const name of [
    "compose.mjs",
    "composition.mjs",
    "rule-references.mjs",
    "config.mjs",
    "config-view.mjs",
    "setup.mjs",
    "rules",
    "skills",
  ]) {
    cpSync(join(root, name), join(source, name), { recursive: true });
  }
  const config = join(dir, "config.json");
  writeFileSync(
    config,
    JSON.stringify({ ...selected, modifiers: [...selected.modifiers, "multi-agent"] }),
  );
  const out = join(dir, "output", "rules.md");
  execFileSync(process.execPath, [join(source, "compose.mjs"), "--config", config, "--out", out]);
  rmSync(source, { recursive: true });
  const rules = readFileSync(out, "utf8");
  assert.match(rules, /closing an untagged PR wave, read \[the release procedure\]/);
  const link = /\[the release procedure\]\(([^)]+)\)/.exec(rules)?.[1] ?? "";
  const landing = /\[the landing procedure\]\(([^)]+)\)/.exec(rules)?.[1] ?? "";
  const agents = /\[the agent-work procedure\]\(([^)]+)\)/.exec(rules)?.[1] ?? "";
  const reporting = /\[the reporting procedure\]\(([^)]+)\)/.exec(rules)?.[1] ?? "";
  const reportProcedure = readFileSync(join(dirname(out), decodeURI(reporting)), "utf8");
  assert.equal(
    reportProcedure,
    readFileSync(join(root, "skills/hr-what-next/references/reporting.md"), "utf8"),
  );
  const agentProcedure = readFileSync(join(dirname(out), decodeURI(agents)), "utf8");
  assert.equal(agentProcedure, readFileSync(join(root, "rules/references/multi-agent.md"), "utf8"));
  assert.match(readFileSync(join(dirname(out), decodeURI(landing)), "utf8"), /After integration:/);
  const procedure = readFileSync(join(dirname(out), decodeURI(link)), "utf8");
  assert.match(procedure, /Every release's notes must/);
  assert.match(procedure, /adds no permission to tag, publish or change release automation/);
  assert.doesNotMatch(rules, /Record completed changes in the repository's pending-release record/);
  const copied = join(dir, "another-host");
  cpSync(dirname(out), copied, { recursive: true });
  assert.equal(readFileSync(join(copied, decodeURI(link)), "utf8"), procedure);
  assert.equal(readFileSync(join(copied, decodeURI(agents)), "utf8"), agentProcedure);
  assert.equal(readFileSync(join(copied, decodeURI(reporting)), "utf8"), reportProcedure);
});

test("repeat export updates owned files and rejects reference drift before changing rules", (t) => {
  const dir = scratch(t, "reference-drift-");
  const config = join(dir, "config.json");
  writeFileSync(config, JSON.stringify(selected));
  const out = join(dir, "rules.md"),
    refs = join(dir, "refs with space");
  const args = ["--config", config, "--out", out, "--references-out", refs];
  assert.equal(cli(args).status, 0);
  const before = readFileSync(out, "utf8");
  const manifest = readFileSync(join(refs, "manifest.json"), "utf8");
  assert.equal(cli(args).status, 0);
  assert.equal(readFileSync(join(refs, "manifest.json"), "utf8"), manifest);
  assert.match(before, /refs%20with%20space\/release-batching.md/);
  for (const invalid of ["{", "null"]) {
    writeFileSync(join(refs, "manifest.json"), invalid);
    const malformed = cli(args);
    assert.notEqual(malformed.status, 0);
    assert.match(malformed.stderr, /Invalid reference manifest:/);
    assert.ok(malformed.stderr.includes(join(refs, "manifest.json")));
    assert.equal(readFileSync(out, "utf8"), before);
    assert.equal(readFileSync(join(refs, "manifest.json"), "utf8"), invalid);
  }
  writeFileSync(join(refs, "manifest.json"), manifest);
  writeFileSync(join(refs, "release-batching.md"), "User changes");
  writeFileSync(out, "Existing rules");
  const rejected = cli(args);
  assert.notEqual(rejected.status, 0);
  assert.match(rejected.stderr, /Modified or missing reference/);
  assert.equal(readFileSync(out, "utf8"), "Existing rules");
  assert.equal(readFileSync(join(refs, "release-batching.md"), "utf8"), "User changes");
});

test("invalid source references and overlapping or unmanaged destinations write nothing", (t) => {
  const dir = scratch(t, "reference-reject-");
  const layer = join(dir, "nested", "rules");
  mkdirSync(layer, { recursive: true });
  writeFileSync(join(dir, "outside.md"), "## Outside\n\nOutside source layer.\n");
  writeFileSync(
    join(layer, "bad.md"),
    "---\nafter: Landing\nreference: ../../outside.md\n---\n## Outside\n\n[read](../../outside.md)\n",
  );
  const config = join(dir, "config.json"),
    out = join(dir, "rules.md");
  writeFileSync(config, JSON.stringify({ layers: ["nested"] }));
  const escaping = cli(["--config", config, "--out", out]);
  assert.notEqual(escaping.status, 0);
  assert.match(escaping.stderr, /within its source layer/);
  assert.equal(existsSync(out), false);
  for (const reference of ["missing.md", ""]) {
    writeFileSync(
      join(layer, "bad.md"),
      `---\nafter: Landing\nreference: ${reference}\n---\n## Missing\n\n[read](${reference})\n`,
    );
    const missing = cli(["--config", config, "--out", out]);
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /reference must be a regular file within its source layer/);
    assert.equal(existsSync(out), false);
  }
  rmSync(join(layer, "bad.md"));
  writeFileSync(config, JSON.stringify(selected));
  const refs = join(dir, "house-rules-references");
  mkdirSync(refs);
  writeFileSync(join(refs, "notes.md"), "Unmanaged content");
  const unmanaged = cli(["--config", config, "--out", out]);
  assert.notEqual(unmanaged.status, 0);
  assert.match(unmanaged.stderr, /Unmanaged reference directory/);
  assert.equal(existsSync(out), false);
  assert.notEqual(
    cli(["--config", config, "--out", join(refs, "rules.md"), "--references-out", refs]).status,
    0,
  );
  assert.equal(existsSync(join(refs, "rules.md")), false);
  for (const flag of ["--references-out", "--skills-out"]) {
    const file = join(dir, flag.slice(2), "rules.md");
    const result = cli(["--config", config, "--out", file, flag, join(file, "nested")]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Output paths must not overlap/);
    assert.equal(existsSync(file), false);
  }
});

test("a personal replacement omits the overridden public reference from resource output", (t) => {
  const dir = scratch(t, "reference-replace-");
  mkdirSync(join(dir, "rules"));
  writeFileSync(
    join(dir, "rules", "release.md"),
    "---\nreplaces: Release batching\n---\n## Release batching\n\nPersonal release procedure.\n",
  );
  const result = composeConfiguration(selected, dir, { referencesDirectory: "resources" });
  assert.match(result.rules, /Personal release procedure/);
  assert.equal(result.references.has("release-batching.md"), false);
  assert.deepEqual(
    [...result.references.keys()],
    [
      "reporting.md",
      "github-actions.md",
      "thread-visuals.md",
      "repository-work.md",
      "landing.md",
      "coordination-and-isolation.md",
      "implementation-economy.md",
      "durable-notes.md",
      "writing-and-naming.md",
    ],
  );
});

test("core landing and selected squash references preserve inline callers and personal overrides", (t) => {
  const dir = scratch(t, "reference-landing-");
  const config = { modifiers: ["squash-landing"], skills: { include: [] } };
  const inline = composeConfiguration(config, dir);
  assert.match(inline.rules, /After integration:/);
  assert.match(inline.rules, /Do not pass `--delete-branch`/);
  assert.equal(
    compose(readFileSync(join(root, "rules/core.md"), "utf8"), [
      parseFragment(
        readFileSync(join(root, "rules/modifiers/squash-landing.md"), "utf8"),
        "squash-landing",
      ),
    ]),
    inline.rules,
  );
  assert.doesNotMatch(inline.rules, /\[the landing procedure\]/);
  assert.equal(inline.references.size, 0);
  const linked = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.deepEqual([...linked.references.keys()].sort(), [
    "coordination-and-isolation.md",
    "durable-notes.md",
    "github-actions.md",
    "implementation-economy.md",
    "landing.md",
    "reporting.md",
    "repository-work.md",
    "squash-landing.md",
    "thread-visuals.md",
    "writing-and-naming.md",
  ]);
  assert.match(linked.rules, /required path; never bypass checks/);
  assert.match(linked.rules, /During integration, never switch, reset, force-move or remove/);
  assert.match(linked.references.get("landing.md") ?? "", /If that checkout is dirty, diverged/);
  assert.match(
    linked.references.get("squash-landing.md") ?? "",
    /When an app manages the checkout, leave it/,
  );
  mkdirSync(join(dir, "rules"));
  writeFileSync(
    join(dir, "rules", "landing.md"),
    "---\nreplaces: Landing\n---\n## Landing\n\nPersonal landing procedure.\n",
  );
  const replacement = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.equal(replacement.references.has("landing.md"), false);
  assert.equal(replacement.references.has("squash-landing.md"), true);
  assert.match(replacement.rules, /Personal landing procedure/);
});

test("personal reference replacements can reuse a replaced resource name, but live collisions fail", (t) => {
  const dir = scratch(t, "reference-owned-");
  mkdirSync(join(dir, "rules"));
  mkdirSync(join(dir, "references"));
  for (const [name, heading] of [
    ["landing", "Landing"],
    ["squash-landing", "Squash landing"],
  ]) {
    writeFileSync(
      join(dir, "rules", `${name}.md`),
      `---\nreplaces: ${heading}\nreference: ../references/${name}.md\n---\n## ${heading}\n\nRead [personal procedure](../references/${name}.md).\n`,
    );
    writeFileSync(
      join(dir, "references", `${name}.md`),
      `## ${heading}\n\nPersonal ${name} procedure.\n`,
    );
  }
  assert.throws(
    () =>
      compose(readFileSync(join(root, "rules/core.md"), "utf8"), [
        parseFragment(readFileSync(join(dir, "rules", "landing.md"), "utf8"), "landing"),
      ]),
    /use loadFragments/,
  );
  const config = { modifiers: ["squash-landing"], skills: { include: [] } };
  assert.match(composeConfiguration(config, dir).rules, /Personal landing procedure/);
  const linked = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.match(linked.references.get("landing.md") ?? "", /Personal landing procedure/);
  assert.match(
    linked.references.get("squash-landing.md") ?? "",
    /Personal squash-landing procedure/,
  );
  writeFileSync(
    join(dir, "rules", "landing.md"),
    "---\nafter: Landing\nreference: ../references/landing.md\n---\n## Other\n\nRead [other](../references/landing.md).\n",
  );
  writeFileSync(join(dir, "references", "landing.md"), "## Other\n\nOther procedure.\n");
  assert.throws(
    () => composeConfiguration(config, dir, { referencesDirectory: "resources" }),
    /conflicting reference/,
  );
});

test("agent-work references follow modifier selection and preserve default APIs and replacements", (t) => {
  const dir = scratch(t, "reference-agents-");
  const config = {
    modifiers: ["multi-agent"],
    skills: { include: [], exclude: ["hr-code-review"] },
  };
  const canonical = readFileSync(join(root, "rules/references/multi-agent.md"), "utf8");
  const inline = composeConfiguration(config, dir);
  assert.ok(inline.rules.includes(canonical.trimEnd()));
  assert.equal(inline.references.size, 0);
  assert.equal(
    compose(readFileSync(join(root, "rules/core.md"), "utf8"), [
      parseFragment(
        readFileSync(join(root, "rules/modifiers/multi-agent.md"), "utf8"),
        "multi-agent",
      ),
    ]),
    inline.rules,
  );
  const linked = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.equal(linked.references.get("multi-agent.md"), canonical);
  assert.match(linked.rules, /Read \[the agent-work procedure\]\(resources\/multi-agent.md\)/);
  assert.match(linked.rules, /which later fixes do not reset/);
  assert.match(linked.rules, /idle or resumable ones included/);
  assert.match(inline.rules, /treat each finding as a claim/);
  assert.match(linked.rules, /Treat a finding as a claim/);
  assert.match(linked.rules, /proposed\s+remedy is a suggestion/);
  assert.equal(
    composeConfiguration({ skills: { include: [] } }, dir, {
      referencesDirectory: "resources",
    }).references.has("multi-agent.md"),
    false,
  );
  mkdirSync(join(dir, "rules"));
  writeFileSync(
    join(dir, "rules", "agents.md"),
    "---\nreplaces: Working with other agents\n---\n## Working with other agents\n\nPersonal worker procedure.\n",
  );
  const replaced = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.match(replaced.rules, /Personal worker procedure/);
  assert.equal(replaced.references.has("multi-agent.md"), false);
});

test("core reference lists retain scalar compatibility and reject malformed inputs", () => {
  const current = readFileSync(join(root, "rules/core.md"), "utf8");
  const { body } = parseFragment(current, "core");
  const reporting = readFileSync(join(root, "skills/hr-what-next/references/reporting.md"), "utf8");
  const actions = readFileSync(join(root, "rules/references/github-actions.md"), "utf8");
  const visuals = readFileSync(join(root, "rules/references/thread-visuals.md"), "utf8");
  const repoWork = readFileSync(join(root, "rules/references/repository-work.md"), "utf8");
  const coordination = readFileSync(
    join(root, "rules/references/coordination-and-isolation.md"),
    "utf8",
  );
  const economy = readFileSync(join(root, "rules/references/implementation-economy.md"), "utf8");
  const durable = readFileSync(join(root, "rules/references/durable-notes.md"), "utf8");
  const writing = readFileSync(join(root, "rules/references/writing-and-naming.md"), "utf8");
  const inlineBody = body
    .replace(/## Reporting\n[\s\S]*?(?=\n## )/, reporting.trim())
    .replace(/## GitHub Actions\n[\s\S]*?(?=\n## )/, actions.trim())
    .replace(/## Visuals in issues, discussions and comments\n[\s\S]*?(?=\n## )/, visuals.trim())
    .replace(/## Repository work\n[\s\S]*?(?=\n## )/, repoWork.trim())
    .replace(/## Coordination and isolation\n[\s\S]*?(?=\n## )/, coordination.trim())
    .replace(/## Implementation economy\n[\s\S]*?(?=\n## )/, economy.trim())
    .replace(/## Durable notes\n[\s\S]*?(?=\n## )/, durable.trim())
    .replace(/## Writing\n[\s\S]*$/, writing.trim());
  const scalar = `---\nreference: references/landing.md\n---\n${inlineBody}`;
  assert.equal(compose(current, []), compose(scalar, []));
  for (const metadata of [
    "reference: references/landing.md\nreferences: references/landing.md",
    "references:",
    "references: references/landing.md,",
    "references: references/landing.md, references/landing.md",
    "references: missing.md",
    "references: ../../outside.md",
  ]) {
    assert.throws(() => compose(`---\n${metadata}\n---\n${body}`, []), /core: /);
  }
});

test("progress reporting survives reference exports while effort forecasts stay optional", (t) => {
  const dir = scratch(t, "reference-progress-");
  for (const linked of [false, true]) {
    for (const effort of [false, true]) {
      const result = composeConfiguration(
        { modifiers: effort ? ["effort-estimates"] : [], skills: { include: [] } },
        dir,
        linked ? { referencesDirectory: "resources" } : {},
      );
      const reporting = (linked ? result.references.get("reporting.md") : result.rules) ?? "";
      assert.match(reporting, /During long work, give frequent useful progress updates/);
      assert.match(
        reporting,
        /Every date and time you write for the user is in their local\s+timezone/,
      );
      assert.match(reporting, /never leave a bare UTC time in a reply/);
      assert.match(reporting, /host clock zone \(`date \+%Z`, or `Get-TimeZone` on Windows\)/);
      assert.match(reporting, /before\s+reporting\s+UTC\s+or\s+saying\s+the\s+zone\s+is\s+unknown/);
      assert.match(reporting, /ask\s+if\s+neither\s+establishes\s+it/);
      if (effort) {
        assert.match(
          result.rules,
          /only\s+when\s+a\s+named\s+comparable\s+finished\s+run\s+supports\s+it/,
        );
        assert.match(result.rules, /that\s+job's elapsed time and what it waits on/);
        assert.match(result.rules, /completed\/total counts consistently/);
      } else {
        assert.doesNotMatch(result.rules, /completed\/total counts/);
      }
    }
  }
});

test("Reporting exports without its skill and replacements retain independent Landing ownership", (t) => {
  const dir = scratch(t, "reference-reporting-");
  const canonical = readFileSync(join(root, "skills/hr-what-next/references/reporting.md"), "utf8");
  for (const skills of [
    { include: [] },
    { exclude: ["hr-what-next"] },
    { include: ["hr-what-next"] },
  ]) {
    const result = composeConfiguration({ skills }, dir, { referencesDirectory: "resources" });
    assert.equal(result.references.get("reporting.md"), canonical);
    assert.match(result.rules, /\[the reporting procedure\]\(resources\/reporting.md\)/);
    assert.match(result.rules, /Automatic reconciliation and offers/);
  }
  mkdirSync(join(dir, "rules"));
  writeFileSync(
    join(dir, "rules", "reporting.md"),
    "---\nreplaces: Reporting\n---\n## Reporting\n\nPersonal reporting.\n",
  );
  const config = { skills: { include: [] } };
  const replaced = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.equal(replaced.references.has("reporting.md"), false);
  assert.equal(replaced.references.has("landing.md"), true);
  mkdirSync(join(dir, "references"));
  writeFileSync(join(dir, "references", "reporting.md"), "## Reporting\n\nPersonal procedure.\n");
  writeFileSync(
    join(dir, "rules", "reporting.md"),
    "---\nreplaces: Reporting\nreference: ../references/reporting.md\n---\n## Reporting\n\nRead [personal](../references/reporting.md).\n",
  );
  const personal = composeConfiguration(config, dir, { referencesDirectory: "resources" });
  assert.equal(personal.references.get("reporting.md"), "## Reporting\n\nPersonal procedure.\n");
  assert.equal(personal.references.has("landing.md"), true);
  const standalone = join(dir, "standalone");
  cpSync(join(root, "skills/hr-what-next"), standalone, { recursive: true });
  const skill = readFileSync(join(standalone, "SKILL.md"), "utf8");
  const link = /\[reporting procedure\]\(([^)]+)\)/.exec(skill)?.[1] ?? "";
  assert.equal(readFileSync(join(standalone, link), "utf8"), canonical);
});

test("duplicate core reference headings fail before changing existing output", (t) => {
  const dir = scratch(t, "reference-core-reject-");
  const source = join(dir, "source");
  mkdirSync(source);
  for (const name of [
    "compose.mjs",
    "composition.mjs",
    "rule-references.mjs",
    "config.mjs",
    "config-view.mjs",
    "setup.mjs",
    "rules",
    "skills",
  ]) {
    cpSync(join(root, name), join(source, name), { recursive: true });
  }
  const corePath = join(source, "rules/core.md");
  const core = readFileSync(corePath, "utf8")
    .replace(
      "../skills/hr-what-next/references/reporting.md\n---",
      "../skills/hr-what-next/references/reporting.md, ../skills/hr-what-next/references/other.md\n---",
    )
    .replace(
      "## Reporting\n",
      "## Reporting\n\nRead [other](../skills/hr-what-next/references/other.md).\n",
    );
  writeFileSync(corePath, core);
  cpSync(
    join(source, "skills/hr-what-next/references/reporting.md"),
    join(source, "skills/hr-what-next/references/other.md"),
  );
  const config = join(dir, "config.json");
  writeFileSync(config, JSON.stringify({ skills: { include: [] } }));
  const out = join(dir, "rules.md");
  writeFileSync(out, "Existing rules.\n");
  const result = spawnSync(
    process.execPath,
    [join(source, "compose.mjs"), "--config", config, "--out", out],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /core: duplicate reference section "Reporting"/);
  assert.equal(readFileSync(out, "utf8"), "Existing rules.\n");
  assert.equal(existsSync(join(dir, "house-rules-references")), false);
});
