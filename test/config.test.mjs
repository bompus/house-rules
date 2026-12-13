import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { scratch, panelPreferences as preferences } from "./fixture.mjs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { changeSelection, readConfiguration, writeConfiguration } from "../config.mjs";
import { renderConfig } from "../config-view.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
/**
 * @param {string[]} args
 * @param {Record<string, string>} [env]
 */
const cli = (args, env = {}) =>
  execFileSync(process.execPath, [join(root, "compose.mjs"), "config", ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: "pipe",
  });
/** @typedef {{ name: string, enabled: boolean, source?: string, [key: string]: any }} Entry */
/**
 * The JSON `config preview` prints, loosely: the tests read only some of its fields.
 * @typedef {{ modifiers: Entry[], skills: Entry[], rules: { heading: string, source?: string }[], [key: string]: any }} Report
 */
/**
 * @param {string} path
 * @param {string[]} [args]
 * @returns {Report}
 */
const report = (path, args = []) =>
  JSON.parse(cli(["preview", "--config", path, "--json", ...args]));
/**
 * @param {import("node:test").TestContext} t
 * @param {unknown} [config]
 */
function fixture(t, config = {}) {
  const dir = scratch(t, "house-rules-config-");
  const path = join(dir, "house-rules.json");
  writeFileSync(path, JSON.stringify(config));
  return { dir, path };
}

test("panel preview and apply preserve selections, custom fields and ordered alternatives", (t) => {
  const original = {
    modifiers: ["coded-offers"],
    skills: { include: ["hr-what-next"], exclude: ["unknown-retained"], custom: 12 },
    custom: { retain: true },
    panel: { legacy: "not silently adopted" },
  };
  const { dir, path } = fixture(t, original);
  const input = join(dir, "panel.json");
  writeFileSync(input, JSON.stringify(preferences));
  const args = ["--panel-file", input];
  const preview = report(path, args);
  assert.deepEqual(preview.panel.before, original.panel);
  assert.deepEqual(preview.panel.after, preferences);
  assert.equal(preview.panel.readiness, "unverified");
  assert.deepEqual(preview.changes, []);
  assert.equal(readFileSync(path, "utf8"), JSON.stringify(original));
  assert.match(cli(["preview", "--config", path, ...args]), /Panel section replacement/);
  const apply = JSON.parse(
    cli([
      "set",
      "--config",
      path,
      "--json",
      ...args,
      "--apply",
      "--expect",
      preview.revision,
      "--expect-panel",
      preview.panel.revision,
    ]),
  );
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), { ...original, panel: preferences });
  assert.equal(apply.applied.changed, true);
  const mtime = statSync(path).mtimeMs;
  assert.equal(
    JSON.parse(
      cli([
        "set",
        "--config",
        path,
        "--json",
        ...args,
        "--apply",
        "--expect",
        apply.revision,
        "--expect-panel",
        preview.panel.revision,
      ]),
    ).applied.changed,
    false,
  );
  assert.equal(statSync(path).mtimeMs, mtime);
  const reversed = structuredClone(preferences);
  reversed.roles[0]?.candidates.reverse();
  writeFileSync(input, JSON.stringify(reversed));
  const reorder = report(path, args);
  assert.equal(reorder.panel.changed, true);
  assert.throws(
    () =>
      cli([
        "set",
        "--config",
        path,
        ...args,
        "--apply",
        "--expect",
        apply.revision,
        "--expect-panel",
        preview.panel.revision,
      ]),
    /panel input changed/,
  );
  assert.deepEqual(reorder.panel.after.roles[0].candidates, [
    "review-alternative",
    "review-primary",
  ]);
});

test("panel input errors and stale applies preserve bytes, mtime and locks", (t) => {
  const { dir, path } = fixture(t);
  const input = join(dir, "panel.json");
  const before = readFileSync(path, "utf8");
  const mtime = statSync(path).mtimeMs;
  for (const content of ["{", JSON.stringify({ ...preferences, version: 99 })]) {
    writeFileSync(input, content);
    assert.throws(
      () =>
        cli([
          "set",
          "--config",
          path,
          "--panel-file",
          input,
          "--apply",
          "--expect",
          readConfiguration(path).revision,
          "--expect-panel",
          createHash("sha256").update(content).digest("hex"),
        ]),
      /invalid JSON|panel.version/,
    );
    assert.equal(readFileSync(path, "utf8"), before);
    assert.equal(statSync(path).mtimeMs, mtime);
    assert.equal(existsSync(`${path}.lock`), false);
  }
  writeFileSync(input, JSON.stringify(preferences));
  const preview = report(path, ["--panel-file", input]);
  writeFileSync(path, JSON.stringify({ custom: "newer writer" }));
  const newer = readFileSync(path, "utf8");
  assert.throws(
    () =>
      cli([
        "set",
        "--config",
        path,
        "--panel-file",
        input,
        "--apply",
        "--expect",
        preview.revision,
        "--expect-panel",
        preview.panel.revision,
      ]),
    /changed since preview/,
  );
  assert.equal(readFileSync(path, "utf8"), newer);
  assert.equal(existsSync(`${path}.lock`), false);
  for (const command of ["catalog", "status", "validate"]) {
    assert.throws(() => cli([command, "--config", path, "--panel-file", input]), /selection flags/);
  }
  assert.throws(
    () => cli(["preview", "--config", path, "--panel-file", input, "--rules"]),
    /change report/,
  );
  if (process.platform !== "win32") {
    const link = join(dir, "panel-link.json");
    symlinkSync(input, link);
    assert.throws(() => report(path, ["--panel-file", link]), /regular file/);
  }
});

test("panel preview does not create config, enable a skill or validate legacy panel data", (t) => {
  const { dir, path } = fixture(t, { panel: { version: 99, custom: "keep" } });
  cli(["validate", "--config", path]);
  const before = JSON.parse(readFileSync(path, "utf8"));
  const preview = report(path, ["--questions", "coded"]);
  cli(["set", "--config", path, "--questions", "coded", "--apply", "--expect", preview.revision]);
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")).panel, before.panel);
  const input = join(dir, "panel.json");
  writeFileSync(input, JSON.stringify(preferences));
  const missing = join(dir, "new", "config.json");
  const proposed = report(missing, ["--panel-file", input]);
  assert.equal(existsSync(join(dir, "new")), false);
  assert.equal(proposed.exists, false);
  assert.equal(proposed.revision, "missing");
  assert.deepEqual(proposed.changes, []);
});

test("selection preview, apply and repeated apply preserve custom configuration and output", (t) => {
  const original = {
    layers: ["."],
    custom: { retain: true },
    skills: { independent: ["handoff"], exclude: ["unavailable-helper"], custom: "keep" },
  };
  const { dir, path } = fixture(t, original);
  mkdirSync(join(dir, "skills", "handoff"), { recursive: true });
  writeFileSync(
    join(dir, "skills", "handoff", "SKILL.md"),
    "---\nname: handoff\n---\nPersonal skill",
  );
  writeFileSync(join(dir, "rules.md"), "keep generated rules");
  const args = [
    "--enable-modifier",
    "shared-host-load",
    "--disable-skill",
    "hr-read-reddit",
    "--questions",
    "coded",
  ];
  const preview = report(path, args);
  assert.equal(readFileSync(path, "utf8"), JSON.stringify(original));
  assert.equal(preview.questions, "coded");
  assert.equal(preview.skills.find((s) => s.name === "handoff")?.enabled, true);
  assert.deepEqual(preview.unavailable, ["unavailable-helper"]);
  const applied = JSON.parse(
    cli(["set", "--config", path, "--json", ...args, "--apply", "--expect", preview.revision]),
  );
  assert.equal(applied.applied.changed, true);
  const stored = JSON.parse(readFileSync(path, "utf8"));
  assert.deepEqual(stored, {
    ...original,
    modifiers: ["shared-host-load", "coded-offers"],
    skills: { ...original.skills, exclude: ["unavailable-helper", "hr-read-reddit"] },
  });
  const before = statSync(path).mtimeMs;
  assert.equal(
    JSON.parse(
      cli([
        "set",
        "--config",
        path,
        "--json",
        ...args,
        "--apply",
        "--expect",
        applied.applied.revision,
      ]),
    ).applied.changed,
    false,
  );
  assert.equal(statSync(path).mtimeMs, before);
  assert.equal(readFileSync(join(dir, "rules.md"), "utf8"), "keep generated rules");
  assert.equal(existsSync(`${path}.lock`), false);
});

test("invalid requests and invalid composition never write config", (t) => {
  const { dir, path } = fixture(t);
  const original = readFileSync(path, "utf8");
  for (const args of [
    ["--enable-modifier", "no-such-modifier"],
    ["--disable-modifier", "no-such-modifier"],
    ["--disable-skill", "no-such-skill"],
    ["--enable-modifier", "shared-host-load", "--disable-modifier", "shared-host-load"],
    ["--questions", "plain", "--enable-modifier", "coded-offers"],
    ["--questions", "plain", "--enable-modifier", "text-only-questions"],
    ["--enable-modifier", "question-cards"],
    ["--questions", "default", "--enable-modifier", "model-default-questions"],
    ["--questions", "unknown"],
    ["--questions", "", "--enable-modifier", "shared-host-load"],
    ["--typo"],
  ]) {
    assert.throws(() =>
      cli([
        "set",
        "--config",
        path,
        ...args,
        "--apply",
        "--expect",
        readConfiguration(path).revision,
      ]),
    );
    assert.equal(readFileSync(path, "utf8"), original);
  }
  assert.throws(() => cli(["status", "--config", path, "--expect", ""]), /selection flags/);
  assert.throws(
    () => cli(["set", "--config", path, "--enable-modifier", "shared-host-load", "--apply"]),
    /requires --expect/,
  );
  mkdirSync(join(dir, "rules"));
  writeFileSync(
    join(dir, "rules", "bad.md"),
    "---\nreplaces: End of every reply\n---\n## End of every reply\n\nWrong",
  );
  assert.throws(
    () =>
      cli([
        "set",
        "--config",
        path,
        "--enable-modifier",
        "shared-host-load",
        "--apply",
        "--expect",
        readConfiguration(path).revision,
      ]),
    /stays first/,
  );
  assert.equal(readFileSync(path, "utf8"), original);
});

test("stored invalid modifier selections can be repaired through preview and apply", (t) => {
  for (const [modifiers, args, expected] of /** @type {[string[], string[], string[]][]} */ ([
    [["question-cards"], ["--questions", "cards"], ["coded-offers", "question-cards"]],
    [["question-cards"], ["--disable-modifier", "question-cards"], []],
    [
      ["removed-modifier", "shared-host-load"],
      ["--disable-modifier", "removed-modifier"],
      ["shared-host-load"],
    ],
  ])) {
    const original = { modifiers, custom: { keep: true }, skills: { exclude: ["hr-handoff"] } };
    const { path } = fixture(t, original);
    assert.throws(() => report(path), /requires coded-offers|unknown modifier/);
    const preview = report(path, args);
    assert.equal(readFileSync(path, "utf8"), JSON.stringify(original));
    assert.deepEqual(
      preview.modifiers
        .filter((m) => m.enabled)
        .map((m) => m.name)
        .sort(),
      expected.toSorted(),
    );
    cli(["set", "--config", path, ...args, "--apply", "--expect", preview.revision]);
    const stored = JSON.parse(readFileSync(path, "utf8"));
    assert.deepEqual(
      { ...stored, modifiers: stored.modifiers.toSorted() },
      {
        ...original,
        modifiers: expected.toSorted(),
      },
    );
    assert.equal(existsSync(`${path}.lock`), false);
  }
});

test("selection repairs refuse malformed stored config before any write", (t) => {
  for (const [config, error] of /** @type {[unknown, RegExp][]} */ ([
    [null, /configuration must be a JSON object/],
    [{ modifiers: "shared-host-load" }, /modifiers must be an array/],
    [{ modifiers: ["shared-host-load", "shared-host-load"] }, /modifiers contains duplicates/],
    [{ skills: [] }, /skills must be an object/],
  ])) {
    const { path } = fixture(t, config);
    assert.throws(
      () => cli(["set", "--config", path, "--questions", "plain", "--apply", "--expect", "unused"]),
      error,
    );
    assert.equal(readFileSync(path, "utf8"), JSON.stringify(config));
    assert.equal(existsSync(`${path}.lock`), false);
  }
});

test("missing config is read without creating it and explicit apply can initialize it", (t) => {
  const { dir } = fixture(t);
  const path = join(dir, "new-layer", "house-rules.json");
  const preview = report(path);
  assert.equal(preview.revision, "missing");
  assert.equal(existsSync(dirname(path)), false);
  assert.equal(
    JSON.parse(cli(["set", "--config", path, "--json", "--apply", "--expect", "missing"])).applied
      .changed,
    true,
  );
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {});
});

test("question presets keep unrelated selections and resolve to composed offer rules", (t) => {
  for (const start of [
    ["shared-host-load", "coded-offers", "question-cards"],
    ["shared-host-load", "text-only-questions"],
  ]) {
    const { path } = fixture(t, { modifiers: start });
    for (const [questions, enabled] of /** @type {[string, string[]][]} */ ([
      ["core", []],
      ["default", ["model-default-questions"]],
      ["plain", ["text-only-questions"]],
      ["coded", ["coded-offers"]],
      ["cards", ["coded-offers", "question-cards"]],
    ])) {
      const out = report(path, ["--questions", questions]);
      assert.deepEqual(
        out.modifiers
          .filter((m) => m.enabled)
          .map((m) => m.name)
          .sort(),
        ["shared-host-load", ...enabled].sort(),
      );
      assert.equal(out.questions, questions);
      assert.equal(out.hostLoading, "unverified");
      assert.equal(
        out.rules.some((rule) => rule.heading === "Question cards"),
        questions === "cards",
      );
      assert.equal(
        out.rules.some((rule) => rule.heading === "Text-only questions"),
        questions === "plain",
      );
    }
  }
});

test("with no question modifier the core rules let the host's question tool be used", (t) => {
  const { path } = fixture(t, { modifiers: ["shared-host-load"] });
  const out = report(path);
  assert.equal(out.questions, "core");
  /** @param {string} text */
  const offers = (text) => text.split("## Offers")[1]?.split(/\n## /)[0] ?? "";
  const section = offers(out.composedRules);
  assert.match(section, /you may use it for a decision with options/);
  assert.doesNotMatch(section, /Ask questions in text|Call no multiple-choice question tool/);
  assert.equal(
    out.rules.some((rule) => rule.heading === "Text-only questions"),
    false,
  );
  const plain = report(path, ["--questions", "plain"]);
  assert.match(plain.composedRules, /Call no multiple-choice question tool/);
});

test("text-only-questions cannot combine with another question choice", (t) => {
  for (const other of ["model-default-questions", "coded-offers"]) {
    assert.throws(
      () => report(fixture(t, { modifiers: ["text-only-questions", other] }).path),
      /cannot combine/,
    );
  }
});

test("status shows effective personal origins including excluded overrides without exposing custom values", (t) => {
  const { dir, path } = fixture(t, {
    modifiers: ["shared-host-load"],
    coreFirst: true,
    skills: { exclude: ["hr-handoff"], privateToken: "DO_NOT_PRINT" },
  });
  mkdirSync(join(dir, "skills", "hr-handoff"), { recursive: true });
  writeFileSync(
    join(dir, "skills", "hr-handoff", "SKILL.md"),
    "---\nname: hr-handoff\n---\nPersonal override",
  );
  mkdirSync(join(dir, "rules"));
  writeFileSync(
    join(dir, "rules", "mine.md"),
    "---\nreplaces: Offers\n---\n## Offers\n\nMy choices",
  );
  const out = report(path);
  assert.equal(
    out.skills.find((s) => s.name === "hr-handoff")?.source,
    join(dir, "skills", "hr-handoff"),
  );
  assert.equal(out.skills.find((s) => s.name === "hr-handoff")?.enabled, false);
  assert.deepEqual(
    out.rules.filter((s) => ["Offers", "Shared machine load", "Reporting"].includes(s.heading)),
    [
      {
        heading: "Offers",
        source: join(dir, "rules", "mine.md"),
        origin: join("rules", "mine.md"),
      },
      {
        heading: "Shared machine load",
        source: "modifier shared-host-load",
        origin: "modifier shared-host-load",
      },
      { heading: "Reporting", source: "core", origin: "core" },
    ],
  );
  assert.equal(
    JSON.stringify(report(path, ["--enable-skill", "hr-handoff"])).includes("DO_NOT_PRINT"),
    false,
  );
});

test("a personal rule with an open code fence hides subsequent headings in the report", (t) => {
  const { dir, path } = fixture(t);
  mkdirSync(join(dir, "rules"));
  writeFileSync(join(dir, "rules", "notes.md"), "---\nafter: Offers\n---\n## Notes\n~~~\nExample");
  assert.deepEqual(
    report(path).rules.map((s) => s.heading),
    ["End of every reply", "Offers", "Notes"],
  );
});

test("lock contention and stale preview cannot overwrite another writer", (t) => {
  const { path } = fixture(t);
  const snapshot = readConfiguration(path);
  const next = changeSelection(snapshot.config, { "enable-modifier": ["shared-host-load"] }, path);
  writeFileSync(`${path}.lock`, "another owner");
  assert.throws(() => writeConfiguration(snapshot, next, snapshot.revision), /locked/);
  assert.equal(readFileSync(`${path}.lock`, "utf8"), "another owner");
  rmSync(`${path}.lock`);
  writeFileSync(path, '{"custom":"new owner content"}');
  assert.throws(
    () => writeConfiguration(snapshot, next, snapshot.revision),
    /changed since preview/,
  );
  assert.equal(readFileSync(path, "utf8"), '{"custom":"new owner content"}');
  assert.equal(existsSync(`${path}.lock`), false);
});

test("cleanup errors release the lock and allow a later write", (t) => {
  const { path } = fixture(t);
  const source = `
    import assert from "node:assert/strict";
    import fs from "node:fs";
    let fail = true;
    let failure;
    let lockFd;
    const rename = fs.renameSync;
    const unlink = fs.unlinkSync;
    const open = fs.openSync;
    const close = fs.closeSync;
    const faults = {
      openSync: (...args) => {
        const fd = open(...args);
        if (typeof args[0] === "string" && args[0].endsWith(".lock")) lockFd = fd;
        return fd;
      },
      closeSync: (fd) => {
        close(fd);
        if (fail && failure === "lock close" && fd === lockFd)
          throw new Error("lock close cleanup fault");
      },
      renameSync: (...args) => {
        if (fail) throw new Error("rename fault");
        return rename(...args);
      },
      unlinkSync: (file) => {
        if (fail && failure === "temporary" && file.endsWith(".tmp"))
          throw new Error("temporary cleanup fault");
        return unlink(file);
      },
    };
    if (process.versions.bun) {
      const { mock } = await import("bun:test");
      mock.module("node:fs", () => ({ ...fs, ...faults }));
    } else {
      Object.assign(fs, faults);
      const { syncBuiltinESMExports } = await import("node:module");
      syncBuiltinESMExports();
    }
    const { readConfiguration, changeSelection, writeConfiguration } =
      await import(${JSON.stringify(new URL("../config.mjs", import.meta.url).href)});
    const path = ${JSON.stringify(path)};
    for (failure of ["temporary", "lock close"]) {
      fs.writeFileSync(path, "{}");
      const snapshot = readConfiguration(path);
      const next = changeSelection(snapshot.config, { "enable-modifier": ["shared-host-load"] }, path);
      fail = true;
      if (failure === "temporary") {
        assert.throws(() => writeConfiguration(snapshot, next, snapshot.revision), /temporary cleanup fault/);
      } else {
        assert.throws(() => writeConfiguration(snapshot, next, snapshot.revision), /lock close cleanup fault/);
      }
      assert.equal(fs.readFileSync(path, "utf8"), "{}");
      assert.equal(fs.existsSync(path + ".lock"), false);
      fail = false;
      assert.equal(writeConfiguration(snapshot, next, snapshot.revision).changed, true);
      assert.deepEqual(JSON.parse(fs.readFileSync(path, "utf8")).modifiers, ["shared-host-load"]);
    }
  `;
  execFileSync(process.execPath, ["--input-type=module", "--eval", source], { stdio: "pipe" });
});

test(
  "enumerated preview and apply orderings preserve every successful edit",
  { timeout: 30_000 },
  (t) => {
    const { path } = fixture(t);
    /** @type {string[]} */
    const failures = [];
    const events = ["preview A", "preview B", "apply A", "apply B", "external edit"];
    /**
     * @param {string[]} sequence
     * @param {number} depth
     * @param {{ text: string, previews: Record<string, any>, expected: any }} [state]
     */
    function walk(sequence, depth, state = { text: "{}", previews: {}, expected: {} }) {
      writeFileSync(path, state.text);
      const previews = { ...state.previews };
      let expected = state.expected;
      const event = sequence.at(-1);
      if (event) {
        const [operation, actor = ""] = event.split(" ");
        if (operation === "preview") {
          const snapshot = readConfiguration(path);
          const options =
            actor === "A"
              ? { "enable-modifier": ["shared-host-load"] }
              : { "disable-skill": ["hr-read-reddit"] };
          previews[actor] = { snapshot, next: changeSelection(snapshot.config, options, path) };
        } else if (operation === "external") {
          expected = { ...expected, custom: "external edit preserved" };
          writeFileSync(path, JSON.stringify(expected));
        } else if (previews[actor]) {
          const { snapshot, next } = previews[actor];
          const fresh = readConfiguration(path).revision === snapshot.revision;
          try {
            const result = writeConfiguration(snapshot, next, snapshot.revision);
            if (!fresh) {
              failures.push(`stale write accepted after ${sequence.join(" -> ")}`);
            }
            if (fresh && result.changed) {
              expected = next;
            }
          } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            if (fresh || !message.includes("changed since preview")) {
              failures.push(`${message} after ${sequence.join(" -> ")}`);
            }
          }
        }
        if (JSON.stringify(JSON.parse(readFileSync(path, "utf8"))) !== JSON.stringify(expected)) {
          failures.push(`successful edit lost after ${sequence.join(" -> ")}`);
        }
      }
      const nextState = { text: readFileSync(path, "utf8"), previews, expected };
      if (depth) {
        for (const event of events) {
          walk([...sequence, event], depth - 1, nextState);
        }
      }
    }
    walk([], 4);
    assert.deepEqual(failures, []);
  },
);

test(
  "symlink config is rejected without replacing its target",
  { skip: process.platform === "win32" ? "creating symlinks requires Windows privileges" : false },
  (t) => {
    const { dir, path } = fixture(t);
    const alias = join(dir, "alias.json");
    symlinkSync(path, alias);
    assert.throws(() => readConfiguration(alias), /regular file/);
    assert.equal(readFileSync(path, "utf8"), "{}");
  },
);

test("human output is grouped; JSON and NO_COLOR output contain no terminal escapes", (t) => {
  const { path } = fixture(t);
  const human = cli(["status", "--config", path], { NO_COLOR: "1" });
  assert.match(human, /HOUSE RULES.*status/);
  assert.match(human, /Name\s+State\s+Purpose/);
  assert.match(human, /Host loading unverified/);
  assert.equal(human.includes("\u001b"), false);
  assert.equal(cli(["catalog", "--config", path, "--json"]).includes("\u001b"), false);
  const preview = cli(["preview", "--config", path, "--enable-modifier", "shared-host-load"]);
  assert.match(
    preview.replace(/\s+/g, " "),
    /To save, run config set with the same selection flags/,
  );
  const old = process.stdout.columns;
  try {
    process.stdout.columns = 40;
    const narrow = renderConfig(/** @type {any} */ (report(path)));
    assert.ok(narrow.split("\n").every((line) => line.length <= 40));
  } finally {
    process.stdout.columns = old;
  }
});

test("terminal styling respects NO_COLOR and removes control characters from personal sources", (t) => {
  const { path } = fixture(t);
  const out = report(path);
  out.layers = ["custom\u001b[31m\nlayer"];
  const oldTTY = process.stdout.isTTY;
  const oldColor = process.env.NO_COLOR;
  const oldTerm = process.env.TERM;
  try {
    process.stdout.isTTY = true;
    process.env.TERM = "xterm";
    delete process.env.NO_COLOR;
    assert.equal(renderConfig(/** @type {any} */ (out)).includes("\u001b["), true);
    process.env.NO_COLOR = "1";
    assert.equal(renderConfig(/** @type {any} */ (out)).includes("\u001b"), false);
  } finally {
    process.stdout.isTTY = oldTTY;
    if (oldColor === undefined) {
      delete process.env.NO_COLOR;
    } else {
      process.env.NO_COLOR = oldColor;
    }
    if (oldTerm === undefined) {
      delete process.env.TERM;
    } else {
      process.env.TERM = oldTerm;
    }
  }
});

test("BOM-prefixed configuration validates and composes consistently", (t) => {
  const { path } = fixture(t);
  writeFileSync(path, '\uFEFF{"modifiers":["coded-offers"]}');
  const preview = report(path);
  const composed = execFileSync(process.execPath, [join(root, "compose.mjs"), "--config", path], {
    encoding: "utf8",
    stdio: "pipe",
  });
  assert.equal(preview.composedRules, composed);
});

test("first apply reports the saved config and current revision", (t) => {
  const { dir } = fixture(t);
  const path = join(dir, "new.json");
  const applied = JSON.parse(
    cli(["set", "--config", path, "--json", "--apply", "--expect", "missing"]),
  );
  assert.equal(applied.exists, true);
  assert.equal(applied.revision, readConfiguration(path).revision);
  assert.equal(applied.revision, applied.applied.revision);
});

test(
  "parent directory aliases preserve composition's relative layer semantics and share the lock",
  { skip: process.platform === "win32" ? "creating symlinks requires Windows privileges" : false },
  (t) => {
    const { dir } = fixture(t);
    const physical = join(dir, "physical", "config");
    const aliasRoot = join(dir, "alias-parent");
    mkdirSync(physical, { recursive: true });
    mkdirSync(aliasRoot);
    mkdirSync(join(dir, "physical", "rules"));
    mkdirSync(join(aliasRoot, "rules"));
    writeFileSync(
      join(dir, "physical", "rules", "owner.md"),
      "---\nafter: Writing\n---\n## Physical parent\n",
    );
    writeFileSync(
      join(aliasRoot, "rules", "owner.md"),
      "---\nafter: Writing\n---\n## Alias parent\n",
    );
    symlinkSync(physical, join(aliasRoot, "config"));
    writeFileSync(join(physical, "house-rules.json"), '{"layers":[".."]}');
    const path = join(aliasRoot, "config", "house-rules.json");
    const preview = report(path, ["--enable-modifier", "shared-host-load"]);
    assert.match(preview.composedRules, /## Alias parent/);
    assert.doesNotMatch(preview.composedRules, /## Physical parent/);
    cli([
      "set",
      "--config",
      path,
      "--enable-modifier",
      "shared-host-load",
      "--apply",
      "--expect",
      preview.revision,
    ]);
    const composed = execFileSync(process.execPath, [join(root, "compose.mjs"), "--config", path], {
      encoding: "utf8",
      stdio: "pipe",
    });
    assert.equal(composed, preview.composedRules);
    writeFileSync(join(physical, "house-rules.json.lock"), "another alias writer");
    assert.throws(
      () =>
        cli([
          "set",
          "--config",
          path,
          "--questions",
          "coded",
          "--apply",
          "--expect",
          readConfiguration(path).revision,
        ]),
      /locked/,
    );
    assert.equal(
      readFileSync(join(physical, "house-rules.json.lock"), "utf8"),
      "another alias writer",
    );
  },
);

test("explicit shipped selection preserves personal layers and excludes future additions", (t) => {
  const { dir, path } = fixture(t, {
    skills: {
      include: ["hr-code-review", "hr-handoff"],
      exclude: ["hr-handoff"],
      independent: ["handoff"],
    },
  });
  for (const name of ["hr-code-review", "hr-explain-code", "handoff", "my-helper"]) {
    mkdirSync(join(dir, "skills", name), { recursive: true });
    writeFileSync(
      join(dir, "skills", name, "SKILL.md"),
      `---\nname: ${name}\n---\nPersonal ${name}`,
    );
  }
  const out = report(path);
  assert.deepEqual(
    out.skills
      .filter((s) => s.enabled)
      .map((s) => s.name)
      .sort(),
    ["hr-code-review", "hr-explain-code", "handoff", "my-helper"].sort(),
  );
  assert.equal(
    out.skills.find((s) => s.name === "hr-code-review")?.source,
    join(dir, "skills", "hr-code-review"),
  );
  assert.equal(out.skills.find((s) => s.name === "hr-handoff")?.enabled, false);
  assert.equal(out.skills.find((s) => s.name === "hr-read-reddit")?.enabled, false);
  assert.equal(
    report(path, ["--enable-skill", "hr-handoff"]).skills.find((s) => s.name === "hr-handoff")
      ?.enabled,
    true,
  );
});

test("include selection toggles preview every change and apply without changing unrelated settings", (t) => {
  const original = {
    skills: { include: [], exclude: ["hr-code-review"], custom: "keep" },
    custom: true,
  };
  const { path } = fixture(t, original);
  const args = ["--enable-skill", "hr-code-review", "--disable-skill", "hr-handoff"];
  const preview = report(path, args);
  assert.deepEqual(preview.changes, [
    { key: "skills.include", before: [], after: ["hr-code-review"] },
    { key: "skills.exclude", before: ["hr-code-review"], after: ["hr-handoff"] },
  ]);
  assert.equal(readFileSync(path, "utf8"), JSON.stringify(original));
  const applied = JSON.parse(
    cli(["set", "--config", path, "--json", ...args, "--apply", "--expect", preview.revision]),
  );
  assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {
    ...original,
    skills: { ...original.skills, include: ["hr-code-review"], exclude: ["hr-handoff"] },
  });
  assert.equal(
    JSON.parse(
      cli(["set", "--config", path, "--json", ...args, "--apply", "--expect", applied.revision]),
    ).applied.changed,
    false,
  );
});

test("empty include selects only personal skills and personal toggles never enter shipped selection", (t) => {
  const { dir, path } = fixture(t, { skills: { include: [] } });
  mkdirSync(join(dir, "skills", "mine"), { recursive: true });
  writeFileSync(join(dir, "skills", "mine", "SKILL.md"), "---\nname: mine\n---\nMine");
  assert.deepEqual(
    report(path)
      .skills.filter((s) => s.enabled)
      .map((s) => s.name),
    ["mine"],
  );
  const off = changeSelection(readConfiguration(path).config, { "disable-skill": ["mine"] }, path);
  assert.deepEqual(off.skills, { include: [], exclude: ["mine"] });
  assert.deepEqual(changeSelection(off, { "enable-skill": ["mine"] }, path).skills, {
    include: [],
    exclude: [],
  });
});

test("invalid skill lists fail through both CLIs before any write", (t) => {
  for (const skills of [
    { include: null },
    { include: "hr-code-review" },
    { include: [""] },
    { include: ["hr-code-review", "hr-code-review"] },
    { include: ["not-shipped"] },
    { include: ["../skills/hr-code-review"] },
    { exclude: "hr-code-review" },
    { exclude: null },
    { exclude: [" "] },
    { exclude: [42] },
    { exclude: ["hr-code-review", "hr-code-review"] },
  ]) {
    const error = "include" in skills ? /skills\.include/ : /skills\.exclude/;
    const { dir, path } = fixture(t, { skills });
    const original = readFileSync(path, "utf8");
    assert.throws(() => report(path), error);
    assert.throws(
      () =>
        cli([
          "set",
          "--config",
          path,
          "--enable-skill",
          "hr-code-review",
          "--apply",
          "--expect",
          "unused",
        ]),
      error,
    );
    assert.throws(
      () =>
        execFileSync(
          process.execPath,
          [
            join(root, "compose.mjs"),
            "--config",
            path,
            "--out",
            join(dir, "rules.md"),
            "--skills-out",
            join(dir, "out"),
          ],
          { stdio: "pipe" },
        ),
      error,
    );
    assert.equal(readFileSync(path, "utf8"), original);
    assert.equal(existsSync(join(dir, "out")), false);
    assert.equal(existsSync(join(dir, "rules.md")), false);
  }
});

test("fresh sample composes exactly the selected routine skills and no modifiers", (t) => {
  const { dir } = fixture(t);
  const path = join(root, "examples/person/house-rules.json");
  const out = report(path);
  const expected = [
    "hr-house-rules-setup",
    "hr-code-review",
    "hr-diagnosing-bugs",
    "hr-explain-code",
    "hr-lean-plan",
    "hr-test-audit",
    "hr-plain-prose",
    "hr-what-next",
  ].sort();
  assert.deepEqual(
    out.skills
      .filter((s) => s.enabled)
      .map((s) => s.name)
      .sort(),
    expected,
  );
  assert.equal(
    out.modifiers.some((m) => m.enabled),
    false,
  );
  execFileSync(
    process.execPath,
    [
      join(root, "compose.mjs"),
      "--config",
      path,
      "--skills-out",
      join(dir, "out"),
      "--out",
      join(dir, "rules.md"),
    ],
    { stdio: "pipe" },
  );
  for (const name of expected) {
    assert.equal(existsSync(join(dir, "out", name, "SKILL.md")), true);
  }
  assert.equal(existsSync(join(dir, "out", "hr-handoff")), false);
});

test("the two backlog views each select alone and name the conflict when combined", (t) => {
  for (const name of ["backlog-visual", "backlog-outline"]) {
    assert.match(report(fixture(t, { modifiers: [name] }).path).composedRules, /## Backlog view/);
  }
  assert.throws(
    () => report(fixture(t, { modifiers: ["backlog-visual", "backlog-outline"] }).path),
    /backlog-visual and backlog-outline cannot be combined/,
  );
});

test("the model default choice names no question format and keeps the rest of Offers", (t) => {
  const { path } = fixture(t, { modifiers: ["model-default-questions"] });
  const out = report(path);
  assert.equal(out.questions, "default");
  /** @param {string} text */
  const section = (text) => text.split("## Offers")[1]?.split(/\n## /)[0] ?? "";
  const offers = section(out.composedRules);
  assert.doesNotMatch(
    offers,
    /text for questions|question tool|question card|option list|reply code/i,
  );
  // Everything after the format steps is shared with core, so the two cannot drift apart.
  const coreOffers = section(readFileSync(join(root, "rules/core.md"), "utf8"));
  /** @param {string} text */
  const shared = (text) => {
    const flat = text.replace(/\s+/g, " ");
    return flat.slice(flat.indexOf("When an option produces"));
  };
  assert.equal(shared(offers).trim(), shared(coreOffers).trim());
  assert.throws(
    () => report(fixture(t, { modifiers: ["model-default-questions", "coded-offers"] }).path),
    /cannot combine/,
  );
});
