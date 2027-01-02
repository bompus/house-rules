import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { scratch } from "./fixture.mjs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compose, modifierList, parseFragment, splitSections } from "../compose.mjs";
import { composeConfiguration } from "../composition.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const core = readFileSync(join(root, "rules/core.md"), "utf8");
/**
 * @param {import("../composition.mjs").Meta} meta
 * @param {string} body
 * @param {string} [source]
 */
const frag = (meta, body, source = "t") => ({ meta, body, source });
/** @param {string} text */
const headings = (text) => [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
/** @param {string[]} args */
const composeCli = (args) =>
  execFileSync(process.execPath, [join(root, "compose.mjs"), ...args], { stdio: "pipe" });

test("a replacement keeps the section's position and drops the old text", () => {
  const out = compose(core, [frag({ replaces: "Offers" }, "## Offers\n\nNew offer rules.")]);
  assert.deepEqual(headings(out), headings(core));
  assert.match(out, /New offer rules\./);
  const original = splitSections(core).sections.find((s) => s.heading === "Offers")?.text ?? "";
  assert.equal(out.includes(original.split("\n").slice(2).join("\n")), false);
});

// A modifier that replaces Offers swaps out core's whole section, so a sentence core gains there
// only reaches that modifier's users if the modifier carries it too.
const OFFERS_SENTENCES_EVERY_VERSION_CARRIES = [
  /Ask only what is the user's to decide, such as results, scope, money, risk, security, deploys, public posts, deletions, their time or what another rule leaves to them/,
  /For each decision, recommend an option and say why, then explain in plain words what would change and why it matters to the user/,
  /says what happens and how, with any interruption or irreversible step; state price only when an option spends money or changes billing/,
  /three or more offers are open and unanswered, present no further offer/,
  /creates a rule, skill, document or script also names the owning repository, whether any project could use it unchanged, and what you searched/,
  /when the goal is met and only optional hardening or repeated validation remains, stopping or returning to the primary goal finishes the work properly/,
];

test("every version of the Offers section carries the sentences core's Offers section requires", () => {
  const dir = join(root, "rules/modifiers");
  const versions = [{ source: "core", text: core }];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const { meta, body } = parseFragment(readFileSync(join(dir, file), "utf8"), file);
    if (meta.replaces === "Offers") {
      versions.push({ source: file, text: body });
    }
  }
  assert.ok(versions.length > 1, "expected a modifier that replaces Offers");
  for (const { source, text } of versions) {
    for (const sentence of OFFERS_SENTENCES_EVERY_VERSION_CARRIES) {
      assert.match(text.replace(/\s+/g, " "), sentence, source);
    }
  }
});

test("question-cards carries the same price-disclosure trigger as coded-offers", (t) => {
  const dir = scratch(t, "question-cards-price-");
  const composed = composeConfiguration(
    { modifiers: ["coded-offers", "question-cards"], layers: [] },
    dir,
    { referencesDirectory: "house-rules-references" },
  );
  const sections = Object.fromEntries(
    splitSections(composed.rules).sections.map((s) => [s.heading, s.text.replace(/\s+/g, " ")]),
  );
  assert.match(sections.Offers ?? "", /spends money or changes billing/);
  assert.match(sections["Question cards"] ?? "", /spends money or changes billing/);
});

test("post-landing stopping and goal-reassessment rules stay in core and selected skills", (t) => {
  const dir = scratch(t, "stopping-rules-");
  const composed = composeConfiguration(
    { layers: [], skills: { include: ["hr-what-next", "hr-maintainability-review"] } },
    dir,
    { referencesDirectory: "house-rules-references" },
  );
  const flatRules = composed.rules.replace(/\s+/g, " ");
  assert.match(
    flatRules,
    /After landing work, reconcile only the original goal and approved or recorded open items; do not hunt for adjacent problems to fill an offer/,
  );
  assert.match(
    flatRules,
    /recommend stopping, closing out or returning to the primary goal as "\(Recommended\)"/,
  );
  const whatNext = readFileSync(
    join(composed.skills.get("hr-what-next") ?? "", "SKILL.md"),
    "utf8",
  ).replace(/\s+/g, " ");
  assert.match(whatNext, /do not hunt for adjacent edge cases/);
  assert.match(whatNext, /synthetic offline reproduction alone/);
  assert.match(
    whatNext,
    /before recommending another fix, proof, isolated validation round or test-only follow-up/,
  );
  assert.match(
    whatNext,
    /recommend stopping, completion or returning to the primary goal as the top option/,
  );
  const maint = readFileSync(
    join(composed.skills.get("hr-maintainability-review") ?? "", "SKILL.md"),
    "utf8",
  ).replace(/\s+/g, " ");
  assert.match(maint, /reassess the original goal after each landing/);
  assert.match(
    maint,
    /recommend stopping or returning to the primary goal as the top option once simplification goals are met/,
  );
});

test("several fragments after one section keep their configured order", () => {
  const out = compose(core, [
    frag({ after: "Landing" }, "## First"),
    frag({ after: "Landing" }, "## Second"),
  ]);
  const h = headings(out);
  assert.deepEqual(h.slice(h.indexOf("Landing"), h.indexOf("Landing") + 3), [
    "Landing",
    "First",
    "Second",
  ]);
});

test("the end-of-reply check cannot be replaced or removed and stays first", () => {
  assert.throws(
    () => compose(core, [frag({ replaces: "End of every reply" }, "## End of every reply\n\nx")]),
    /stays first/,
  );
  assert.throws(() => compose(core, [frag({ removes: "End of every reply" }, "")]), /stays first/);
  assert.throws(
    () => compose(core, [frag({ before: "End of every reply" }, "## Intro")]),
    /stays first/,
  );
});

test("a replaced section keeps its after: position for later fragments", () => {
  const out = compose(core, [
    frag({ after: "Landing" }, "## First"),
    frag({ replaces: "First" }, "## First\n\nreplaced"),
    frag({ after: "Landing" }, "## Second"),
  ]);
  const h = headings(out);
  assert.deepEqual(h.slice(h.indexOf("Landing"), h.indexOf("Landing") + 3), [
    "Landing",
    "First",
    "Second",
  ]);
});

test("frontmatter typos fail instead of composing somewhere else", () => {
  assert.throws(
    () => compose(core, [frag({ afer: "Landing" }, "## X")]),
    /unknown frontmatter key "afer"/,
  );
  assert.throws(() => compose(core, [frag({ replaces: "" }, "## X")]), /needs a section heading/);
  assert.throws(
    () => compose(core, [frag({ removes: "Writing" }, "## Writing\n\nkept?")]),
    /has no body/,
  );
});

test("each backlog view modifier composes alone, and the two cannot be combined", (t) => {
  const dir = scratch(t);
  /** @param {string[]} modifiers */
  const select = (modifiers) => ({ modifiers, skills: { include: ["hr-what-next"] } });
  for (const name of ["backlog-visual", "backlog-outline"]) {
    const { rules } = composeConfiguration(select([name]), dir);
    assert.equal(headings(rules).filter((h) => h === "Backlog view").length, 1, name);
  }
  assert.throws(
    () => composeConfiguration(select(["backlog-visual", "backlog-outline"]), dir),
    /duplicate section "Backlog view"/,
  );
  assert.equal(
    headings(composeConfiguration(select([]), dir).rules).includes("Backlog view"),
    false,
  );
});

test("ambiguous fragments fail instead of composing contradictions", () => {
  assert.throws(
    () => compose(core, [frag({}, "## Landing\n\nagain")]),
    /duplicate section "Landing"/,
  );
  assert.throws(() => compose(core, [frag({ after: "Nope" }, "## X")]), /no section "Nope"/);
  assert.throws(
    () => compose(core, [frag({ after: "Landing", replaces: "Offers" }, "## X")]),
    /use one of/,
  );
  assert.throws(
    () => compose(core, [frag({ after: "Landing" }, "text without heading")]),
    /must start with/,
  );
});

test("Offers can be replaced but not removed or renamed, since the end-of-reply check points at it", () => {
  assert.throws(() => compose(core, [frag({ removes: "Offers" }, "")]), /replaced, not removed/);
  assert.throws(
    () => compose(core, [frag({ replaces: "Offers" }, "## Choices\n\nx")]),
    /"Offers" section is required/,
  );
});

test("an after: section lands next to its target even when an earlier one was removed", () => {
  const out = compose(core, [
    frag({ after: "Offers" }, "## Temporary"),
    frag({ removes: "Temporary" }, ""),
    frag({ after: "Offers" }, "## Kept"),
  ]);
  const h = headings(out);
  assert.equal(h[h.indexOf("Offers") + 1], "Kept");
});

test("a quoted frontmatter value loses its surrounding quotes only", () => {
  const { meta } = parseFragment(
    '---\ndescription: "Do it. Then stop."\nother: \'a\'\nplain: it\'s "fine"\nlone: "\n---\nBody\n',
    "quoted",
  );
  assert.equal(meta.description, "Do it. Then stop.");
  assert.equal(meta.other, "a");
  assert.equal(meta.plain, 'it\'s "fine"');
  assert.equal(meta.lone, '"');
});

test("a value that starts and ends with separately quoted words keeps every quote", () => {
  const { meta } = parseFragment(
    `---\nafter: "Done" means "shipped"\nbefore: 'a' or 'b'\ndescription: "Say \\"go\\"."\nother: 'it''s'\n---\nBody\n`,
    "quoted",
  );
  assert.equal(meta.after, '"Done" means "shipped"');
  assert.equal(meta.before, "'a' or 'b'");
  // One wrapped value with an escaped quote inside is still unwrapped.
  assert.equal(meta.description, 'Say \\"go\\".');
  assert.equal(meta.other, "it''s");
});
test("Windows line endings and headings inside code fences do not change the result", () => {
  const crlf = parseFragment("---\r\nafter: Landing\r\n---\r\n## Mine\r\n\r\nText.\r\n", "crlf");
  assert.equal(crlf.meta.after, "Landing");
  const fenced = frag(
    { after: "Landing" },
    "## Example\n\n```markdown\n## Offers\n\nnot a section\n```",
  );
  const out = compose(core, [crlf, fenced]);
  assert.equal(
    headings(out.replace(/```[\s\S]*?```/g, "")).filter((h) => h === "Offers").length,
    1,
  );
  assert.match(out, /## Mine\n\nText\./);
});

/** @param {string} text */
const byteLength = (text) => Buffer.byteLength(text, "utf8");

test("--sizes writes nothing and reports the sizes of the files a real --out run writes", (t) => {
  const dir = scratch(t);
  const config = join(dir, "house-rules.json");
  writeFileSync(config, JSON.stringify({ modifiers: ["multi-agent"] }));
  const rows = composeCli(["--config", config, "--sizes"])
    .toString("utf8")
    .trimEnd()
    .split("\n")
    .map((line) => line.split("\t"));
  assert.deepEqual(readdirSync(dir), ["house-rules.json"]);
  const out = join(dir, "out", "rules.md");
  composeCli(["--config", config, "--out", out]);
  const written = readFileSync(out, "utf8");
  assert.deepEqual(rows.at(-1), [String(byteLength(written)), "total", "rules"]);
  const kinds = rows.map((r) => r[1]).filter((k, i, all) => i === 0 || k !== all[i - 1]);
  assert.deepEqual(kinds, ["preamble", "section", "core", "subtotal", "reference", "total"]);
  const { preamble, sections } = splitSections(written);
  assert.deepEqual(rows[0], [String(byteLength(preamble)), "preamble", ""]);
  assert.deepEqual(
    rows.filter((r) => r[1] === "section"),
    sections.map((s) => [String(byteLength(s.text)), "section", s.heading]),
  );
  const refsDir = join(dir, "out", "house-rules-references");
  const expectedRefs = readdirSync(refsDir)
    .filter((name) => name !== "manifest.json")
    .sort();
  const references = rows.filter((r) => r[1] === "reference");
  assert.ok(expectedRefs.length > 0);
  assert.deepEqual(references.map((r) => String(r[2])).sort(), expectedRefs);
  for (const [bytes, , name] of references) {
    assert.equal(String(byteLength(readFileSync(join(refsDir, String(name)), "utf8"))), bytes);
  }
});

test("--sizes keeps the composer's own section boundaries around an indented closing fence", (t) => {
  const dir = scratch(t);
  mkdirSync(join(dir, "rules"));
  // The splitter does not see an indented fence as closing, so splitting the joined file again would
  // swallow every later section into this one; the composer splits each fragment on its own.
  const body = "## Example\n\n```text\nan example\n ```";
  writeFileSync(join(dir, "rules", "example.md"), `---\nafter: End of every reply\n---\n${body}`);
  writeFileSync(join(dir, "house-rules.json"), "{}");
  const rows = composeCli(["--config", join(dir, "house-rules.json"), "--sizes"])
    .toString("utf8")
    .trimEnd()
    .split("\n")
    .map((line) => line.split("\t"));
  const names = rows.filter((r) => r[1] === "section").map((r) => r[2]);
  assert.deepEqual(names.slice(0, 3), ["End of every reply", "Example", "Offers"]);
  assert.equal(rows.find((r) => r[2] === "Example")?.[0], String(byteLength(body)));
  assert.equal(names.length, headings(core.replace(/```[\s\S]*?```/g, "")).length + 1);
});

test("--sizes and --list are two different listings and cannot be combined", (t) => {
  const dir = scratch(t);
  const config = join(dir, "house-rules.json");
  writeFileSync(config, "{}");
  assert.throws(
    () => composeCli(["--config", config, "--sizes", "--list"]),
    (error) =>
      String(/** @type {{ stderr: Buffer }} */ (error).stderr).includes("--sizes and --list"),
  );
  assert.throws(
    () => composeCli(["--config", config, "--sizes", "--list", "--out", join(dir, "rules.md")]),
    (error) =>
      String(/** @type {{ stderr: Buffer }} */ (error).stderr).includes("--sizes and --list"),
  );
});

test("--sizes refuses output flags instead of writing", (t) => {
  const dir = scratch(t);
  const config = join(dir, "house-rules.json");
  writeFileSync(config, "{}");
  for (const extra of [
    ["--out", join(dir, "rules.md")],
    ["--skills-out", join(dir, "s")],
    ["--references-out", join(dir, "refs")],
  ]) {
    assert.throws(
      () => composeCli(["--config", config, "--sizes", ...extra]),
      (error) =>
        String(/** @type {{ stderr: Buffer }} */ (error).stderr).includes("--sizes writes nothing"),
    );
  }
  assert.deepEqual(readdirSync(dir), ["house-rules.json"]);
});

test("a failed run writes nothing, and unknown flags are refused", (t) => {
  const dir = scratch(t);
  const out = join(dir, "rules.md");
  mkdirSync(join(dir, "skills"));
  writeFileSync(join(dir, "skills", "keep"), "");
  assert.throws(() =>
    composeCli([
      "--config",
      join(root, "examples/person/house-rules.json"),
      "--out",
      out,
      "--skills-out",
      join(dir, "skills"),
    ]),
  );
  assert.throws(
    () => composeCli(["--confg", join(root, "examples/person/house-rules.json"), "--out", out]),
    /Unknown option '--confg'/,
  );
  assert.equal(existsSync(out), false);
});

test("every shipped modifier composes, alone and all together", () => {
  const all = modifierList().map((m) =>
    parseFragment(readFileSync(join(root, "rules/modifiers", `${m.name}.md`), "utf8"), m.name),
  );
  for (const f of all) {
    compose(core, [f]);
  }
  // Modifiers that offer alternative versions of one section cannot be combined; keep the first of each.
  const exclusive = [["backlog-outline", "backlog-visual"]];
  const dropped = new Set(exclusive.flatMap((names) => names.slice(1)));
  const out = compose(
    core,
    all.filter((f) => !dropped.has(f.source)),
  );
  assert.equal(headings(out)[0], "End of every reply");
  assert.ok(
    modifierList().every((m) => m.description),
    "every modifier has a description",
  );
});

test("the example person layer composes with its skills", (t) => {
  const dir = scratch(t);
  const out = join(dir, "rules.md");
  const config = join(dir, "house-rules.json");
  writeFileSync(config, JSON.stringify({ layers: [join(root, "examples/person")] }));
  composeCli(["--config", config, "--out", out, "--skills-out", join(dir, "skills")]);
  const text = readFileSync(out, "utf8");
  assert.match(text, /## My tooling/);
  assert.match(text, /Keep reports under 15 lines/);
  assert.equal(headings(text).filter((h) => h === "Reporting").length, 1);
  assert.deepEqual(
    readdirSync(join(dir, "skills")).sort(),
    [...readdirSync(join(root, "skills")), "LICENSE", "THIRD_PARTY_NOTICES.md"].sort(),
  );
  for (const path of readdirSync(join(dir, "skills"), { recursive: true, encoding: "utf8" })) {
    assert.doesNotMatch(path, /\.test\./);
  }
  for (const notice of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
    assert.equal(
      readFileSync(join(dir, "skills", notice), "utf8"),
      readFileSync(join(root, notice), "utf8"),
    );
  }
  const standalone = [
    "hr-benchmarking",
    "hr-better-accessibility",
    "hr-better-colors",
    "hr-better-interface",
    "hr-better-layout",
    "hr-better-typography",
    "hr-better-writing",
    "hr-break",
    "hr-codebase-design",
    "hr-diagnosing-bugs",
    "hr-domain-modeling",
    "hr-explain-code",
    "hr-explain-interface",
    "hr-grilling",
    "hr-manual-qa",
    "hr-ponytail-review",
    "hr-writing-for-agents",
    "hr-writing-pr",
  ];
  for (const name of standalone) {
    const notice = readFileSync(join(dir, "skills", name, "NOTICE.md"), "utf8");
    assert.equal(notice, readFileSync(join(root, "skills", name, "NOTICE.md"), "utf8"), name);
    assert.ok(
      notice.includes(readFileSync(join(root, "LICENSE"), "utf8")),
      `${name} keeps the full MIT notice`,
    );
    assert.match(notice, /Source: https:\/\/github\.com\//, `${name} keeps source provenance`);
    if (existsSync(join(root, "skills", name, "LICENSE"))) {
      assert.equal(
        readFileSync(join(dir, "skills", name, "LICENSE"), "utf8"),
        readFileSync(join(root, "skills", name, "LICENSE"), "utf8"),
        name,
      );
    }
  }
});

test("a config's own directory is its layer, and layer skills replace base skills", (t) => {
  const dir = scratch(t);
  mkdirSync(join(dir, "rules"));
  writeFileSync(join(dir, "rules", "mine.md"), "---\nafter: Writing\n---\n## Mine\n\nmine");
  mkdirSync(join(dir, "skills", "hr-handoff"), { recursive: true });
  writeFileSync(join(dir, "skills", "hr-handoff", "SKILL.md"), "my handoff");
  writeFileSync(join(dir, "house-rules.json"), "{}");
  composeCli([
    "--config",
    join(dir, "house-rules.json"),
    "--out",
    join(dir, "rules.md"),
    "--skills-out",
    join(dir, "out"),
  ]);
  assert.match(readFileSync(join(dir, "rules.md"), "utf8"), /## Mine/);
  assert.equal(readFileSync(join(dir, "out", "hr-handoff", "SKILL.md"), "utf8"), "my handoff");
  assert.equal(
    existsSync(join(dir, "out", "hr-read-reddit", "test")),
    false,
    "skill tests stay in the checkout",
  );
});

test("--skills-out excludes skill __pycache__ directories at any depth", (t) => {
  const dir = scratch(t);
  const skill = join(dir, "skills", "py-helper");
  mkdirSync(join(skill, "scripts", "__pycache__"), { recursive: true });
  mkdirSync(join(skill, "__pycache__"), { recursive: true });
  mkdirSync(join(skill, "test"), { recursive: true });
  writeFileSync(join(skill, "SKILL.md"), "---\nname: py-helper\n---\nhelper");
  writeFileSync(join(skill, "scripts", "run.py"), "print('ok')\n");
  writeFileSync(join(skill, "scripts", "__pycache__", "run.cpython-312.pyc"), "bytecode");
  writeFileSync(join(skill, "__pycache__", "top.cpython-312.pyc"), "bytecode");
  writeFileSync(join(skill, "test", "run.test.mjs"), "");
  writeFileSync(join(dir, "house-rules.json"), "{}");
  composeCli([
    "--config",
    join(dir, "house-rules.json"),
    "--out",
    join(dir, "rules.md"),
    "--skills-out",
    join(dir, "out"),
  ]);
  assert.equal(
    readFileSync(join(dir, "out", "py-helper", "scripts", "run.py"), "utf8"),
    "print('ok')\n",
  );
  assert.equal(existsSync(join(dir, "out", "py-helper", "scripts", "__pycache__")), false);
  assert.equal(existsSync(join(dir, "out", "py-helper", "__pycache__")), false);
  assert.equal(existsSync(join(dir, "out", "py-helper", "test")), false);
});

test("every shipped skill's description parses as one line of text", () => {
  for (const name of readdirSync(join(root, "skills"))) {
    const file = join(root, "skills", name, "SKILL.md");
    const { meta } = parseFragment(readFileSync(file, "utf8"), file);
    assert.ok((meta.description ?? "").length > 20, `${name} has a parsed description`);
    assert.doesNotMatch(meta.description ?? "", /^[>|][+-]?$/, `${name} uses no YAML block scalar`);
  }
});

test("the docs catalogs list every modifier with its description, and every skill", () => {
  const modifiers = readFileSync(join(root, "docs", "modifiers.md"), "utf8");
  const skills = readFileSync(join(root, "docs", "skills.md"), "utf8");
  /** @param {string} s */
  const plain = (s) => s.replace(/`/g, "");
  for (const m of modifierList()) {
    const row = modifiers.split("\n").find((l) => l.split("|")[1]?.trim() === "`" + m.name + "`");
    assert.equal(plain(row?.split("|")[2]?.trim() ?? ""), plain(m.description ?? ""), m.name);
  }
  for (const s of readdirSync(join(root, "skills"))) {
    assert.match(skills, new RegExp("`" + s + "`"), s);
  }
});

test("a personal skill named like a skill added after the prefix rename stays independent", (t) => {
  const dir = scratch(t);
  mkdirSync(join(dir, "skills", "grilling"), { recursive: true });
  writeFileSync(join(dir, "skills", "grilling", "SKILL.md"), "---\nname: grilling\n---\nmine");
  writeFileSync(
    join(dir, "house-rules.json"),
    JSON.stringify({ skills: { exclude: ["ponytail"] } }),
  );
  composeCli([
    "--config",
    join(dir, "house-rules.json"),
    "--out",
    join(dir, "rules.md"),
    "--skills-out",
    join(dir, "out"),
  ]);
  assert.equal(
    readFileSync(join(dir, "out", "grilling", "SKILL.md"), "utf8"),
    "---\nname: grilling\n---\nmine",
  );
  assert.ok(existsSync(join(dir, "out", "hr-grilling", "SKILL.md")));
});

for (const kind of ["exclusion", "override", "frontmatter"]) {
  test(`legacy skill ${kind} fails before writing output`, (t) => {
    const dir = scratch(t);
    const config = kind === "exclusion" ? { skills: { exclude: ["handoff"] } } : {};
    if (kind !== "exclusion") {
      const folder = kind === "frontmatter" ? "hr-handoff" : "handoff";
      mkdirSync(join(dir, "skills", folder), { recursive: true });
      writeFileSync(join(dir, "skills", folder, "SKILL.md"), "---\nname: handoff\n---\nmy handoff");
    }
    writeFileSync(join(dir, "house-rules.json"), JSON.stringify(config));
    writeFileSync(join(dir, "rules.md"), "keep previous rules");
    assert.throws(
      () =>
        composeCli([
          "--config",
          join(dir, "house-rules.json"),
          "--out",
          join(dir, "rules.md"),
          "--skills-out",
          join(dir, "out"),
        ]),
      /legacy skill name "handoff".*"hr-handoff"/,
    );
    assert.equal(readFileSync(join(dir, "rules.md"), "utf8"), "keep previous rules");
    assert.equal(existsSync(join(dir, "out")), false);
  });
}

for (const excludeIndependent of [false, true]) {
  test(`independent generic exclusion ${excludeIndependent} preserves the prefixed skill`, (t) => {
    const dir = scratch(t);
    for (const name of ["handoff", "vendor-helper"]) {
      mkdirSync(join(dir, "skills", name), { recursive: true });
      writeFileSync(join(dir, "skills", name, "SKILL.md"), `personal ${name}`);
    }
    writeFileSync(
      join(dir, "house-rules.json"),
      JSON.stringify({
        skills: {
          independent: ["handoff"],
          exclude: ["hr-read-reddit", ...(excludeIndependent ? ["handoff"] : [])],
        },
      }),
    );
    composeCli([
      "--config",
      join(dir, "house-rules.json"),
      "--out",
      join(dir, "rules.md"),
      "--skills-out",
      join(dir, "out"),
    ]);
    assert.equal(existsSync(join(dir, "out", "handoff")), !excludeIndependent);
    if (!excludeIndependent) {
      assert.equal(
        readFileSync(join(dir, "out", "handoff", "SKILL.md"), "utf8"),
        "personal handoff",
      );
    }
    assert.equal(
      readFileSync(join(dir, "out", "vendor-helper", "SKILL.md"), "utf8"),
      "personal vendor-helper",
    );
    assert.equal(existsSync(join(dir, "out", "hr-handoff", "SKILL.md")), true);
    assert.equal(existsSync(join(dir, "out", "hr-read-reddit")), false);
  });
}

test("the skills the core rules name are declared, shipped and selected by default", (t) => {
  const named = [...new Set(core.match(/hr-[a-z][a-z-]*/g))].sort();
  const { meta } = parseFragment(core, "core");
  const declared = (meta.requires ?? "")
    .split(",")
    .map((s) => s.trim())
    .sort();
  assert.deepEqual(
    declared,
    named,
    "core.md front matter requires: lists every skill the text names",
  );
  const dir = scratch(t);
  const sample = JSON.parse(readFileSync(join(root, "examples/person/house-rules.json"), "utf8"));
  for (const skill of named) {
    assert.ok(sample.skills.include.includes(skill), `${skill} is in the fresh-install skill set`);
  }
  assert.deepEqual(composeConfiguration(sample, dir).warnings, []);
});

test("modifiers declare skills needed by their text and references unless core already does", () => {
  const dir = join(root, "rules/modifiers");
  const coreSkills = parseFragment(core, "core").meta.requires;
  for (const { name, requires, reference } of modifierList()) {
    const { body } = parseFragment(readFileSync(join(dir, name + ".md"), "utf8"), name);
    const procedure = reference ? readFileSync(join(dir, reference), "utf8") : "";
    const declared = new Set(
      [coreSkills, requires]
        .join(",")
        .split(",")
        .map((s) => s.trim()),
    );
    // The codec procedure spells out the sampling defaults in full.
    const text =
      body + "\n" + procedure.replace("Use `hr-benchmarking`'s defaults: 3 runs per codec", "");
    for (const skill of text.match(/hr-[a-z][a-z-]*/g) ?? []) {
      assert.ok(declared.has(skill), name + " needs " + skill);
    }
  }
});

test("scripted composition warns about missing benchmarking without adding it", (t) => {
  const dir = scratch(t);
  const config = { modifiers: ["shared-host-load"], skills: { exclude: ["hr-benchmarking"] } };
  const { warnings, skills } = composeConfiguration(config, dir);
  assert.equal(skills.has("hr-benchmarking"), false);
  assert.deepEqual(warnings, [
    'modifier shared-host-load expects the "hr-benchmarking" skill, which is not in the composed set',
  ]);
});

// The fresh install is what a new user's agent loads in every session, so growth past this
// ceiling needs a reason stated in the change that raises it. v0.10.0 was 18 KB, v0.11.0 26 KB.
// Raised from 34,800 to 35,200 for app-session local-branch retention in § Cleanup and
// outside-folder/site-path reporting links in § Reporting, then to 35,400 for the units of
// performance figures in § Writing, then to 35,500 for what a reader of a third-party extension
// does not see by itself in § Safety and privacy. Lowered to 34,000 and then 29,500 as core
// sections were shortened, then raised to 30,000 to restore conditions the shortening had dropped, and
// to 30,350 for what a question to the user asks and leaves out in § Offers, and to 30,495 for
// reapplying § End of every reply after completing an approved or selected option, and to 30,645
// for searching saved records when stuck and saving a fix when found in § Durable notes, and to 31,205
// for building for the whole kind of case in § Implementation economy, which left 27% fewer hidden cases
// failing in blind tests, and to 31,300 for showing what a trial produced before its verdicts in § Reporting,
// and to 31,470 for looking up the newest stable version of anything new in § Implementation economy.
const FRESH_INSTALL_CEILING_BYTES = 31_470;

test("the fresh install's composed rules stay under the size ceiling", (t) => {
  const dir = scratch(t);
  // The config is copied alone, so the sample person layer beside it is left out: a user's own
  // layer is theirs and is not part of what house-rules ships.
  writeFileSync(
    join(dir, "house-rules.json"),
    readFileSync(join(root, "examples/person/house-rules.json")),
  );
  const out = join(dir, "rules.md");
  composeCli(["--config", join(dir, "house-rules.json"), "--out", out]);
  const bytes = readFileSync(out).length;
  assert.ok(
    bytes <= FRESH_INSTALL_CEILING_BYTES,
    `the fresh install composes to ${bytes} bytes, over the ${FRESH_INSTALL_CEILING_BYTES}-byte ceiling in test/compose.test.mjs; raise the ceiling in the same change and state why`,
  );
  assert.match(
    readFileSync(join(root, "README.md"), "utf8"),
    new RegExp(`about ${Math.round(bytes / 1000)} KB to every session`),
  );
});

test("excluding a skill the core rules rely on warns instead of composing silently", (t) => {
  const dir = scratch(t);
  const skills = { include: ["hr-what-next", "hr-code-review", "hr-diagnosing-bugs"] };
  const { warnings } = composeConfiguration({ skills }, dir);
  assert.deepEqual(warnings, [
    'rules/core.md expects the "hr-plain-prose" skill, which is not in the composed set',
  ]);
});

// With --out, core keeps a short section and links its reference; without it, the reference
// replaces the whole section. A sentence that only the short section carries is lost there.
test("each core section with a reference text carries every sentence of the short section", () => {
  const paths = (parseFragment(core, "core").meta.references ?? "").split(",").map((p) => p.trim());
  /** @param {string} text */
  const flat = (text) => text.replace(/\s+/g, " ").trim();
  assert(paths.length > 0);
  for (const path of paths) {
    const reference = flat(readFileSync(join(root, "rules", path), "utf8"));
    const heading = /^## (.+)$/m.exec(
      reference.length ? readFileSync(join(root, "rules", path), "utf8") : "",
    )?.[1];
    const section = splitSections(core).sections.find((s) => s.heading === heading);
    assert(section, `core has no section "${heading}"`);
    // The paragraph holding the link only points at the reference; every other paragraph must be in it.
    const paragraphs = section.text
      .replace(/^## .+$/m, "")
      .split(/\n\n+/)
      .map(flat)
      .filter(Boolean);
    const missing = paragraphs.filter((p) => !p.includes("](") && !reference.includes(p));
    assert.deepEqual(missing, [], `${path} lacks sentences core's short "${heading}" section has`);
  }
});

// A modifier's reference that restates a modifier section verbatim must keep every paragraph of the
// short section, the same rule as for core above. The summary-excerpt modifiers paraphrase instead,
// so their written paragraphs are deliberately absent from the reference.
const SUMMARY_EXCERPT_MODIFIERS = new Set(["multi-agent", "squash-landing"]);
test("each modifier reference that restates a section carries every paragraph of the short section", () => {
  /** @param {string} text */
  const flat = (text) => text.replace(/\s+/g, " ").trim();
  let checked = 0;
  for (const file of readdirSync(join(root, "rules/modifiers"))) {
    if (SUMMARY_EXCERPT_MODIFIERS.has(file.replace(/\.md$/, ""))) {
      continue;
    }
    const text = readFileSync(join(root, "rules/modifiers", file), "utf8");
    const ref = parseFragment(text, file).meta.reference;
    if (!ref) {
      continue;
    }
    const referenceText = readFileSync(join(root, "rules/modifiers", ref), "utf8");
    const heading = /^## (.+)$/m.exec(referenceText)?.[1];
    const section = splitSections(text).sections.find((s) => s.heading === heading);
    if (!section) {
      continue;
    }
    checked += 1;
    const reference = flat(referenceText);
    const missing = section.text
      .replace(/^## .+$/m, "")
      .split(/\n\n+/)
      .map(flat)
      .filter((p) => p && !p.includes("](") && !reference.includes(p));
    assert.deepEqual(missing, [], `${ref} lacks paragraphs the short section in ${file} has`);
  }
  assert(checked > 0);
});

// Owned utility entry points must follow their Bun default even when invoked directly.
// compose.mjs deliberately keeps its npm/Node consumer header; parser fixture strings are data.
test("shared utility entry points and ordinary test children keep the selected runtime", () => {
  const utilities = [
    "scripts/stop-claim-check.mjs",
    "scripts/stop-ready-work-check.mjs",
    "skills/hr-what-next/scripts/archive-closed-lines.mjs",
    "skills/hr-what-next/scripts/check-open-work.mjs",
    "skills/hr-what-next/scripts/close-ledger-line.mjs",
    "skills/hr-what-next/scripts/consolidate-ledger.mjs",
    "skills/hr-plain-prose/scripts/check.mjs",
    "skills/hr-handoff/scripts/check-reconciliation.mjs",
    "skills/hr-diagnosing-bugs/scripts/check-pr-offer.mjs",
    "skills/hr-stock-ui-audit/scripts/scan.mjs",
    "skills/hr-lessons-sweep/scripts/condense-turns.ts",
  ];
  for (const file of utilities) {
    assert.equal(readFileSync(join(root, file), "utf8").split("\n")[0], "#!/usr/bin/env bun", file);
  }
  for (const file of [
    "skills/hr-what-next/test/check-open-work.test.mjs",
    "skills/hr-what-next/test/close-ledger-line.test.mjs",
    "skills/hr-code-review/test/check-receipts.test.mjs",
    "skills/hr-diagnosing-bugs/test/check-pr-offer.test.js",
    "test/stop-claim-check.test.mjs",
    "test/stop-ready-work-check.test.mjs",
  ]) {
    assert.doesNotMatch(
      readFileSync(join(root, file), "utf8"),
      /spawnSync\(\s*(?:\[\s*)?["']node["']\s*,/,
      `${file}: ordinary utility children must use the parent executable`,
    );
  }
});

// Qualifiers that a shortening pass can drop without the sentence looking wrong.
test("the short rules keep the qualifiers that decide a write, a landing and a relay", () => {
  /** @param {string} path */
  const text = (path) => readFileSync(join(root, "rules", path), "utf8").replace(/\s+/g, " ");
  const writes = text("modifiers/data-writes.md");
  assert.match(
    writes,
    /complete set of affected records[^.]*equals the approved set, with none missing and none extra/,
  );
  assert.match(writes, /creation token \(when keys can be reused\)/);
  assert.match(writes, /Never automatically resume, re-queue or retry/);
  assert.match(text("modifiers/solo-operator.md"), /In every round, answer and resolve the thread/);
  assert.match(text("modifiers/no-attribution.md"), /agent or model disclosure/);
  assert.match(text("modifiers/compression-codecs.md"), /Before choosing or changing a codec/);
  for (const path of ["modifiers/cross-session-relay.md", "references/cross-session-relays.md"]) {
    assert.match(text(path), /exact offer ID when the source uses coded offers/);
  }
  for (const path of ["core.md", "references/coordination-and-isolation.md"]) {
    assert.match(text(path), /Reuse a server, browser, watcher, emulator or test runner only/);
  }
  for (const path of ["core.md", "references/repository-work.md"]) {
    assert.match(
      text(path),
      /upstream: always that, on the final diff, so an edit after it needs another/,
    );
  }
  for (const path of ["core.md", "references/landing.md"]) {
    assert.match(
      text(path),
      /for the old claim, and fix each hit or say why it stays, before the pull request/,
    );
  }
  assert.match(
    writes,
    /in one transaction, a mixed batch included, so any mismatch rolls back all of it/,
  );
  assert.match(
    text("modifiers/cross-session-relay.md"),
    /Verify the source selection and that its scope still stands/,
  );
  for (const path of ["core.md", "references/landing.md"]) {
    assert.match(text(path), /The user's choosing an offer option that includes landing/);
  }
  for (const kept of [
    /If a check fails or cannot run, or you cannot show the item is yours, keep it/,
    /Before creating a branch or worktree, read the target repository's default branch/,
    /merge the fetched base into published or shared ones/,
    /Before editing or removing either, check checkout and branch ownership independently/,
    /Never print, commit or paste secrets, keys or credentials/,
    /inside the extension's checkout or copy/,
    /never post it another way on your own initiative/,
  ]) {
    assert.match(text("core.md"), kept);
  }
  assert.match(text("modifiers/tool-batching.md"), /unchanged ones already in context/);
  assert.match(text("modifiers/design-audiences.md"), /expected or recoverable condition/);
  assert.match(text("core.md"), /line in the plan's `## Ledger`, starting "Approved, not built:"/);
});
