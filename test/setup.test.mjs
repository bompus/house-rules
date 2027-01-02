import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  rmSync,
  readFileSync,
  statSync,
  writeFileSync,
  symlinkSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { scratch } from "./fixture.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const executable = join(root, "compose.mjs");
/** @param {string[]} args */
const cli = (args) =>
  spawnSync(process.execPath, [executable, "setup", ...args], { encoding: "utf8" });
const interactive = {
  skip:
    process.platform !== "linux"
      ? "Linux script PTY harness; native terminal coverage is separate"
      : false,
};
/** @param {string} value */
const shellQuote = (value) => `'${value.replaceAll("'", "'\\''")}'`;

/**
 * @param {import("node:test").TestContext} t
 * @param {unknown} [config]
 */
function fixture(t, config) {
  const dir = scratch(t, "house-rules-setup-");
  const path = join(dir, "house-rules.json");
  if (config !== undefined) {
    writeFileSync(path, JSON.stringify(config));
  }
  return { dir, path };
}

// A real terminal drives the shipped entry point; prompts are deterministic barriers.
/**
 * @param {import("node:test").TestContext} t
 * @param {string} path
 * @param {string[]} [runtimeArgs]
 * @param {Record<string, string>} [extraEnv]
 */
function terminal(t, path, runtimeArgs = [], extraEnv = {}) {
  const child = spawn(
    "script",
    [
      "-q",
      "-e",
      "-c",
      [process.execPath, ...runtimeArgs, executable, "setup", "--plain", "--config", path]
        .map(shellQuote)
        .join(" "),
      "/dev/null",
    ],
    {
      cwd: root,
      env: {
        ...process.env,
        HOUSE_RULES_DIR: undefined,
        HOUSE_RULES_CONFIG_DIR: undefined,
        NO_COLOR: "1",
        TERM: "dumb",
        ...extraEnv,
      },
      stdio: "pipe",
    },
  );
  let output = "",
    cursor = 0;
  /** @type {{ text: string, resolve: () => void, reject: (error: Error) => void, timer: ReturnType<typeof setTimeout> } | null} */
  let pending = null;
  /** @type {{ code: number | null, signal: NodeJS.Signals | null } | undefined} */
  let exit;
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  /** @type {Promise<{ code: number | null, signal: NodeJS.Signals | null }>} */
  const done = new Promise((resolve) => {
    child.on("exit", (code, signal) => {
      const result = { code, signal };
      exit = result;
      check();
      resolve(result);
    });
  });
  const check = () => {
    if (!pending) {
      return;
    }
    const index = output.indexOf(pending.text, cursor);
    if (index !== -1) {
      cursor = index + pending.text.length;
      const { resolve, timer } = pending;
      pending = null;
      clearTimeout(timer);
      resolve();
    } else if (exit) {
      const { reject, timer } = pending;
      pending = null;
      clearTimeout(timer);
      reject(new Error(`Terminal exited before expected output. ${output}`));
    }
  };
  /** @param {string} chunk */
  const collect = (chunk) => {
    output += chunk;
    check();
  };
  child.stdout.on("data", collect);
  child.stderr.on("data", collect);
  t.after(() => {
    if (!exit) {
      child.kill("SIGTERM");
    }
  });
  return {
    wait(text = "setup> ") {
      return new Promise((/** @type {(value?: void) => void} */ resolve, reject) => {
        const timer = setTimeout(() => {
          pending = null;
          reject(new Error(`Missing ${text}; output: ${output}`));
        }, 10000);
        pending = { text, resolve, reject, timer };
        check();
      });
    },
    /** @param {string} text */
    async command(text) {
      child.stdin.write(text + "\n");
      await this.wait();
    },
    async finish(text = "cancel") {
      child.stdin.write(text + "\n");
      const result = await done;
      return { ...result, output };
    },
    get output() {
      return output;
    },
  };
}

test("setup JSON preserves the existing status contract and never creates a config", (t) => {
  const { path } = fixture(t);
  const result = cli(["--config", path, "--json"]);
  assert.equal(result.status, 0);
  const report = JSON.parse(result.stdout);
  assert.equal(report.command, "status");
  assert.equal(report.revision, "missing");
  assert.equal(report.applied, null);
  assert.equal(
    report.skills.find((/** @type {{ name: string }} */ row) => row.name === "hr-house-rules-setup")
      ?.explicitOnly,
    true,
  );
  assert.equal(existsSync(path), false);
});

test("redirected setup, invalid usage and malformed configs cannot save", (t) => {
  const { path } = fixture(t);
  assert.equal(cli(["--config", path]).status, 2);
  assert.equal(cli(["--config", path, "--apply"]).status, 2);
  assert.equal(existsSync(path), false);
  writeFileSync(path, "{broken");
  assert.equal(cli(["--config", path, "--json"]).status, 1);
  assert.equal(readFileSync(path, "utf8"), "{broken");
});

test("symlink configuration remains untouched", { skip: process.platform === "win32" }, (t) => {
  const { dir, path } = fixture(t);
  const target = join(dir, "target.json");
  writeFileSync(target, "{}");
  symlinkSync(target, path);
  assert.equal(cli(["--config", path, "--json"]).status, 1);
  assert.equal(readFileSync(target, "utf8"), "{}");
});

test(
  "cancel, unchanged new layer and unchanged existing layer do not write",
  interactive,
  async (t) => {
    for (const mode of ["cancel", "missing", "existing"]) {
      const { path } = fixture(t, mode === "existing" ? { custom: true } : undefined);
      const before = existsSync(path) ? statSync(path).mtimeMs : null;
      const session = terminal(t, path);
      await session.wait();
      if (mode === "cancel") {
        await session.command("toggle shared-host-load");
      }
      await session.command("next");
      await session.command("next");
      const result = await session.finish(mode === "cancel" ? "cancel" : "save");
      assert.equal(result.code, 0);
      assert.equal(existsSync(path), mode === "existing");
      if (before !== null) {
        assert.equal(statSync(path).mtimeMs, before);
      }
    }
  },
);

test(
  "search, back and question presets preserve hidden choices and custom settings",
  interactive,
  async (t) => {
    const original = {
      layers: ["."],
      custom: { keep: true },
      skills: { exclude: ["unavailable-helper"], independent: [], custom: "keep" },
    };
    const { dir, path } = fixture(t, original);
    const outputPath = join(dir, "rules.md");
    writeFileSync(outputPath, "generated sentinel");
    const session = terminal(t, path);
    await session.wait();
    await session.command("questions cards");
    await session.command("questions plain");
    await session.command("next");
    await session.command("search hr-read-reddit");
    const number = /([0-9]+)\. \[on\] hr-read-reddit/.exec(session.output)?.[1];
    assert(number);
    await session.command(`toggle ${number}`);
    await session.command("search no-match-query");
    await session.command("back");
    await session.command("next");
    await session.command("next");
    const result = await session.finish("save");
    assert.equal(result.code, 0);
    const saved = JSON.parse(readFileSync(path, "utf8"));
    assert.deepEqual(saved.layers, original.layers);
    assert.deepEqual(saved.custom, original.custom);
    assert.equal(saved.skills.custom, "keep");
    assert.deepEqual(saved.skills.exclude, ["unavailable-helper", "hr-read-reddit"]);
    assert.equal(saved.modifiers?.includes("question-cards") ?? false, false);
    assert.equal(saved.modifiers?.includes("coded-offers") ?? false, false);
    assert.equal(saved.modifiers?.includes("text-only-questions") ?? false, true);
    assert.equal(readFileSync(outputPath, "utf8"), "generated sentinel");
    assert.equal(result.output.includes("\x1b"), false);
  },
);

test(
  "a fresh layer lists the optional rules at once and skill descriptions carry no quote",
  interactive,
  async (t) => {
    const { path } = fixture(t);
    const session = terminal(t, path);
    await session.wait();
    assert.match(session.output, /shared-host-load/);
    assert.match(session.output, /Nothing is selected yet, so every choice is listed/);
    assert.doesNotMatch(session.output, /No matches for/);
    await session.command("next");
    assert.match(session.output, /hr-what-next/);
    assert.doesNotMatch(session.output, /^ {3}["']/m);
    await session.finish("cancel");
  },
);

test("undoing a rule restores the original skill selection", interactive, async (t) => {
  const { path } = fixture(t, { skills: { include: ["hr-what-next"], exclude: ["hr-handoff"] } });
  const original = readFileSync(path, "utf8");
  const session = terminal(t, path);
  await session.wait();
  await session.command("toggle plan-files");
  await session.command("toggle plan-files");
  await session.command("next");
  await session.command("next");
  assert.equal((await session.finish("save")).code, 0);
  assert.equal(readFileSync(path, "utf8"), original);
});

test("undo keeps shared skills and respects explicit skill toggles", interactive, async (t) => {
  const { path } = fixture(t, { skills: { include: [] } });
  const session = terminal(t, path);
  await session.wait();
  await session.command("toggle plan-files low-quota-handoff");
  await session.command("toggle hr-what-next");
  await session.command("toggle plan-files");
  await session.command("toggle backlog-outline hr-agent-guidance-refresh");
  await session.command("toggle cross-session-relay");
  await session.command("toggle cross-session-relay");
  await session.command("next");
  await session.command("next");
  assert.equal((await session.finish("save")).code, 0);
  const saved = JSON.parse(readFileSync(path, "utf8"));
  assert.deepEqual(saved.modifiers, ["low-quota-handoff", "backlog-outline"]);
  assert.deepEqual(saved.skills.exclude, ["hr-what-next"]);
  assert.deepEqual(saved.skills.include, ["hr-handoff", "hr-agent-guidance-refresh"]);
});

test(
  "a skill typed in the same toggle command as its rule keeps the typed choice",
  interactive,
  async (t) => {
    const { path } = fixture(t, { skills: { include: ["hr-what-next"] } });
    const session = terminal(t, path);
    await session.wait();
    await session.command("toggle cross-session-relay hr-agent-guidance-refresh");
    assert.doesNotMatch(session.output, /Also selected the hr-agent-guidance-refresh/);
    await session.command("next");
    await session.command("next");
    assert.equal((await session.finish("save")).code, 0);
    const saved = JSON.parse(readFileSync(path, "utf8"));
    assert(saved.skills.include.includes("hr-agent-guidance-refresh"));
  },
);

test(
  "enabling a rule also selects the skill it expects, and save names the command that applies it",
  interactive,
  async (t) => {
    const { dir, path } = fixture(t, { skills: { include: ["hr-what-next"] } });
    const session = terminal(t, path);
    await session.wait();
    await session.command("toggle cross-session-relay");
    assert.match(session.output, /Also selected the hr-agent-guidance-refresh skill/);
    await session.command("next");
    await session.command("next");
    const result = await session.finish("save");
    assert.equal(result.code, 0);
    const saved = JSON.parse(readFileSync(path, "utf8"));
    assert.deepEqual(saved.modifiers, ["cross-session-relay"]);
    assert(saved.skills.include.includes("hr-agent-guidance-refresh"));
    // The directories here are not the installer's defaults, so the command names them.
    assert(result.output.includes(`HOUSE_RULES_CONFIG_DIR=${shellQuote(dir)}`), result.output);
    assert(result.output.includes(`sh ${shellQuote(join(root, "install.sh"))}`), result.output);
    assert.doesNotMatch(result.output, /^house-rules --config/m);
  },
);

test(
  "the apply command names a directory the environment already sets, and runs on Windows",
  interactive,
  async (t) => {
    const { dir } = fixture(t);
    // The default directories, as the installer finds them when nothing else is set.
    const configHome = join(dir, "config");
    const path = join(configHome, "house-rules", "house-rules.json");
    mkdirSync(dirname(path), { recursive: true });
    const preload = join(dir, "windows.mjs");
    writeFileSync(preload, 'Object.defineProperty(process, "platform", { value: "win32" });');
    /** @param {Record<string, string>} env @param {string[]} [runtimeArgs] */
    const applied = async (env, runtimeArgs) => {
      writeFileSync(path, JSON.stringify({ skills: { include: ["hr-what-next"] } }));
      const session = terminal(t, path, runtimeArgs, { XDG_CONFIG_HOME: configHome, ...env });
      await session.wait();
      await session.command("toggle shared-host-load");
      await session.command("next");
      await session.command("next");
      return (await session.finish("save")).output;
    };
    assert.doesNotMatch(await applied({}), /HOUSE_RULES_CONFIG_DIR/);
    const named = `HOUSE_RULES_CONFIG_DIR=${shellQuote(dirname(path))}`;
    const inherited = await applied({ HOUSE_RULES_CONFIG_DIR: join(dir, "other") });
    assert(inherited.includes(named), inherited);
    const windows = await applied({}, ["--import", preload]);
    const command = `powershell -NoProfile -ExecutionPolicy Bypass -File ${shellQuote(join(root, "install.ps1"))}`;
    assert(windows.includes(command), windows);
  },
);

test("a search with no match does not also say every choice is listed", interactive, async (t) => {
  const { path } = fixture(t);
  const session = terminal(t, path);
  await session.wait();
  await session.command("search zzz");
  const before = session.output.length;
  await session.command("show selected");
  const shown = session.output.slice(before);
  assert.match(shown, /No matches for "zzz"/);
  assert.doesNotMatch(shown, /is listed/);
  await session.command("search shared-host-load");
  await session.command("show selected");
  assert.match(session.output, /so every matching choice is listed/);
  await session.finish("cancel");
});

test("a config file with another name is applied by the direct command", interactive, async (t) => {
  const { dir } = fixture(t);
  const path = join(dir, "mine.json");
  writeFileSync(path, JSON.stringify({ skills: { include: ["hr-what-next"] } }));
  const session = terminal(t, path);
  await session.wait();
  await session.command("toggle shared-host-load");
  await session.command("next");
  await session.command("next");
  const result = await session.finish("save");
  assert.equal(result.code, 0);
  assert(result.output.includes(`${shellQuote(path)} --out `), result.output);
  assert.doesNotMatch(result.output, /install\.sh/);
  assert.match(result.output, /rebuilds the rules only/);
});

test(
  "stored unknown modifiers and a missing cards prerequisite can be repaired together",
  interactive,
  async (t) => {
    const { path } = fixture(t, {
      modifiers: ["retired-modifier", "question-cards"],
      custom: "keep",
    });
    const session = terminal(t, path);
    await session.wait();
    await session.command("toggle retired-modifier");
    await session.command("questions cards");
    await session.command("next");
    await session.command("next");
    assert.equal((await session.finish("save")).code, 0);
    const saved = JSON.parse(readFileSync(path, "utf8"));
    assert.deepEqual(new Set(saved.modifiers), new Set(["coded-offers", "question-cards"]));
    assert.equal(saved.custom, "keep");
  },
);

test(
  "stale save rejects; explicit refresh and save preserve another writer's fields",
  interactive,
  async (t) => {
    const { path } = fixture(t, { custom: "old" });
    const session = terminal(t, path);
    await session.wait();
    await session.command("toggle shared-host-load");
    await session.command("next");
    await session.command("next");
    writeFileSync(
      path,
      JSON.stringify({ custom: "new", skills: { exclude: ["unavailable-helper"] } }),
    );
    const external = readFileSync(path, "utf8");
    await session.command("save");
    assert.equal(readFileSync(path, "utf8"), external);
    await session.command("refresh");
    assert.equal(readFileSync(path, "utf8"), external);
    assert.equal((await session.finish("save")).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {
      custom: "new",
      skills: { exclude: ["unavailable-helper"] },
      modifiers: ["shared-host-load"],
    });
  },
);

test(
  "all edit, save and refresh orderings preserve external fields and require save",
  interactive,
  async (t) => {
    /**
     * @param {string[]} events
     * @returns {string[][]}
     */
    const permutations = (events) =>
      events.length
        ? events.flatMap((event, index) =>
            permutations(events.filter((_, i) => i !== index)).map((tail) => [event, ...tail]),
          )
        : [[]];
    for (const sequence of permutations(["edit", "save", "refresh"])) {
      const { path } = fixture(t, { custom: "old" });
      const session = terminal(t, path);
      await session.wait();
      await session.command("toggle shared-host-load");
      await session.command("next");
      await session.command("next");
      let ended = false,
        edited = false;
      for (const event of sequence) {
        const before = readFileSync(path, "utf8");
        if (event === "edit") {
          writeFileSync(path, JSON.stringify({ ...JSON.parse(before), custom: "new" }));
          edited = true;
        } else if (!ended) {
          if (event === "save" && !edited) {
            await session.finish("save");
            ended = true;
          } else {
            await session.command(event);
            assert.equal(readFileSync(path, "utf8"), before, sequence.join(" -> "));
          }
        }
        if (edited) {
          assert.equal(JSON.parse(readFileSync(path, "utf8")).custom, "new", sequence.join(" -> "));
        }
      }
      if (!ended) {
        await session.finish();
      }
    }
  },
);

test("Ctrl-C and terminal end of input discard a changed draft", interactive, async (t) => {
  for (const [key, code] of /** @type {[string, number][]} */ ([
    ["\x03", 130],
    ["\x04", 0],
  ])) {
    const { path } = fixture(t, { custom: "keep" });
    const before = readFileSync(path, "utf8");
    const session = terminal(t, path);
    await session.wait();
    await session.command("toggle shared-host-load");
    assert.equal((await session.finish(key)).code, code);
    assert.equal(readFileSync(path, "utf8"), before);
  }
});

test(
  "write failure keeps its original cause when recovery cannot read the config",
  interactive,
  async (t) => {
    const { path } = fixture(t, { custom: "keep" });
    const session = terminal(t, path);
    await session.wait();
    await session.command("toggle shared-host-load");
    await session.command("next");
    await session.command("next");
    const lock = `${path}.lock`;
    writeFileSync(lock, JSON.stringify({ pid: process.pid }));
    writeFileSync(path, "{broken");
    await session.command("save");
    assert.match(session.output, /Cannot continue: configuration is locked/);
    assert.match(session.output, /Configuration changed\. Use refresh/);
    assert.equal(readFileSync(path, "utf8"), "{broken");
    assert.equal(existsSync(lock), true);
    writeFileSync(path, JSON.stringify({ custom: "repaired" }));
    rmSync(lock);
    await session.command("refresh");
    assert.equal((await session.finish("save")).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {
      custom: "repaired",
      modifiers: ["shared-host-load"],
    });
  },
);

test(
  "post-commit verification failure requires reconciliation and truthful cancellation",
  {
    ...interactive,
    skip: interactive.skip || (process.versions.bun ? "Node built-in fault injection" : false),
  },
  async (t) => {
    for (const replacement of [
      "{broken",
      JSON.stringify({ custom: "after", modifiers: ["shared-host-load"] }),
    ]) {
      const { path, dir } = fixture(t, { custom: "keep" });
      const preload = join(dir, "post-commit.mjs");
      writeFileSync(
        preload,
        `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
const rename = fs.renameSync;
fs.renameSync = (...args) => { rename(...args); if (args[1] === ${JSON.stringify(path)}) fs.writeFileSync(args[1], ${JSON.stringify(replacement)}); };
syncBuiltinESMExports();`,
      );
      const session = terminal(t, path, ["--import", preload]);
      await session.wait();
      await session.command("toggle shared-host-load");
      await session.command("next");
      await session.command("next");
      await session.command("save");
      assert.match(session.output, /Save completed but verification failed/);
      assert.match(session.output, /Configuration changed\. Use refresh/);
      await session.command("save");
      assert.match(session.output, /Use refresh and review the new comparison/);
      const result = await session.finish();
      assert.equal(result.code, 0);
      assert.match(result.output, /Cancelled; inspect config status for the last save attempt/);
      assert.doesNotMatch(result.output, /Cancelled; no selections saved/);
      assert.equal(readFileSync(path, "utf8"), replacement);
    }
  },
);

test(
  "explicit skill selection stays bounded until search and include-only edits can be saved",
  interactive,
  async (t) => {
    const original = {
      modifiers: [],
      skills: { include: ["hr-code-review"], custom: "keep" },
      custom: true,
    };
    const { path } = fixture(t, original);
    const session = terminal(t, path);
    await session.wait();
    // No optional rule is selected, so the first screen lists them all rather than nothing.
    assert.match(session.output, /\[off\] shared-host-load/);
    await session.command("next");
    assert.match(session.output, /\[on\] hr-code-review/);
    assert.doesNotMatch(session.output, /\[off\] hr-handoff/);
    await session.command("search hr-handoff");
    assert.match(session.output, /\[off\] hr-handoff/);
    await session.command("toggle hr-handoff");
    await session.command("next");
    assert.match(session.output, /skills.include/);
    assert.equal(readFileSync(path, "utf8"), JSON.stringify(original));
    assert.equal((await session.finish("save")).code, 0);
    assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {
      ...original,
      skills: { ...original.skills, include: ["hr-code-review", "hr-handoff"] },
    });
  },
);
