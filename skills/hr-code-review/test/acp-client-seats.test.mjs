import { test } from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import {
  AGY_FLAGS,
  CLAUDE_LAUNCH,
  CODEX_LAUNCH,
  POSIX_ONLY,
  SECRETS,
  agyHome,
  client,
  fake,
  removeDir,
  run,
  seatEnvNames,
} from "./acp-client-harness.mjs";

test("a seat starts with named paths and locale, not the caller's keys, tokens or SSH agent", () => {
  const r = run({ env: SECRETS });
  assert.equal(r.code, 0);
  const env = seatEnvNames(r);
  for (const name of Object.keys(SECRETS)) {
    assert.equal(env.has(name), false, name);
  }
  assert.ok([...env].some((name) => name.toUpperCase() === "PATH"));
  assert.ok(env.has("FAKE_LOG"), "ACP_PANEL_PASS_ENV prefixes still pass");
});
test("a prefix named in ACP_PANEL_PASS_ENV passes and nothing else does", () => {
  const r = run({
    env: { ACP_PANEL_PASS_ENV: "FAKE_, EXTRA_,", EXTRA_KEEP: "1", OTHER_DROP: "1" },
  });
  const env = seatEnvNames(r);
  assert.ok(env.has("EXTRA_KEEP"));
  assert.equal(env.has("OTHER_DROP"), false);
});
for (const [name, config, keeps, drops] of /** @type {[string, any, string[], string[]][]} */ ([
  [
    "codex-acp",
    CODEX_LAUNCH,
    ["OPENAI_API_KEY"],
    ["ANTHROPIC_API_KEY", "DEVIN_API_KEY", "XAI_API_KEY", "CURSOR_API_KEY"],
  ],
  ["claude-agent-acp", CLAUDE_LAUNCH, ["ANTHROPIC_API_KEY"], ["OPENAI_API_KEY", "DEVIN_API_KEY"]],
  [
    "cursor-agent",
    { seatAgent: "cursor", launcher: "cursor-agent" },
    ["CURSOR_API_KEY"],
    ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
  ],
  [
    "an executable named devin",
    { devinShim: true },
    ["DEVIN_API_KEY"],
    ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
  ],
  [
    "an ordinary argument that names other agents",
    { serverArgs: ["--cwd", "/repo/codex-claude-migration"] },
    [],
    ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
  ],
  [
    "a script path segment that only contains an agent's name",
    { fakeSegment: "codex-claude-migration" },
    [],
    ["OPENAI_API_KEY", "ANTHROPIC_API_KEY"],
  ],
])) {
  test(
    `${name} keeps only its own login variables`,
    { skip: config.devinShim || config.launcher ? POSIX_ONLY.skip : false },
    () => {
      const r = run({ ...config, env: SECRETS });
      assert.equal(r.code, 0, r.error);
      const env = seatEnvNames(r);
      for (const key of keeps) {
        assert.ok(env.has(key), key);
      }
      for (const key of drops) {
        assert.equal(env.has(key), false, key);
      }
      for (const key of ["GH_TOKEN", "SSH_AUTH_SOCK", "BUN_AUTH_TOKEN", "XDG_SECRET"]) {
        assert.equal(env.has(key), false, key);
      }
    },
  );
}
for (const [value, kept] of [
  ["1", true],
  ["true", true],
  ["on", true],
  ["0", false],
  ["false", false],
  ["", false],
]) {
  test(
    `a Claude seat keeps AWS variables only when Bedrock is on (${JSON.stringify(value)})`,
    POSIX_ONLY,
    () => {
      const r = run({
        ...CLAUDE_LAUNCH,
        env: { ...SECRETS, CLAUDE_CODE_USE_BEDROCK: value },
      });
      assert.equal(seatEnvNames(r).has("AWS_ACCESS_KEY_ID"), kept);
    },
  );
}
test(
  "only a Claude seat on Bedrock keeps AWS variables, and Vertex keeps its credential path",
  POSIX_ONLY,
  () => {
    const bedrock = { ...SECRETS, CLAUDE_CODE_USE_BEDROCK: "1" };
    assert.equal(
      seatEnvNames(run({ ...CODEX_LAUNCH, env: bedrock })).has("AWS_ACCESS_KEY_ID"),
      false,
    );
    const vertex = run({
      ...CLAUDE_LAUNCH,
      env: {
        ...SECRETS,
        CLAUDE_CODE_USE_VERTEX: "1",
        CLOUD_ML_REGION: "us-east5",
        GOOGLE_OTHER: "x",
      },
    });
    const env = seatEnvNames(vertex);
    assert.ok(env.has("GOOGLE_APPLICATION_CREDENTIALS") && env.has("CLOUD_ML_REGION"));
    assert.equal(env.has("GOOGLE_OTHER"), false);
    assert.equal(
      seatEnvNames(run({ ...CLAUDE_LAUNCH, env: SECRETS })).has("GOOGLE_APPLICATION_CREDENTIALS"),
      false,
    );
  },
);
test("an unknown flag or a flag without its value is refused before any launch", () => {
  for (const flags of [
    ["--user-requested-effort"],
    ["--bogus"],
    ["--model"],
    ["--policy-option"],
    ["--effort", "high", "--effort", "low"],
    ["extra-positional"],
  ]) {
    const r = run({}, flags);
    assert.equal(r.code, 2, flags.join(" "));
    assert.match(r.error, /^usage:/m);
    assert.equal(r.launch, null);
  }
});
test("--seat-agent is required and must name a known agent", () => {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-agent-"));
  try {
    writeFileSync(join(dir, "prompt.md"), "x");
    for (const args of [[], ["--seat-agent", "bash"], ["--seat-agent"]]) {
      const r = spawnSync(
        process.execPath,
        [client, ...args, join(dir, "prompt.md"), join(dir, "out.txt"), dir],
        { encoding: "utf8" },
      );
      assert.equal(r.status, 2, args.join(" "));
      assert.match(r.stderr, /usage:|not one of/);
    }
  } finally {
    removeDir(dir);
  }
});
test(
  "a relative --bin-dir and one inside the checkout are refused before any launch",
  POSIX_ONLY,
  () => {
    for (const [flags, re] of /** @type {[string[], RegExp][]} */ ([
      [["--bin-dir", "relative"], /not an absolute path/],
      [["--bin-dir", "%DIR%/repo"], /inside the review checkout/],
    ])) {
      const r = run({}, flags);
      assert.equal(r.code, 2, flags.join(" "));
      assert.match(r.error, re);
      assert.equal(r.launch, null);
    }
  },
);
test("a package runner is refused as a server, by its name", POSIX_ONLY, () => {
  for (const launcher of ["bunx", "npx", "pnpx"]) {
    const r = run({ launcher });
    assert.equal(r.code, 2, launcher);
    assert.match(r.error, /package runner/);
    assert.equal(r.launch, null);
  }
});
test(
  "a private-start seat starts in an empty folder outside the review root; agy starts in the root",
  POSIX_ONLY,
  () => {
    for (const config of [
      {},
      { seatAgent: "claude", launcher: "claude-agent-acp" },
      CODEX_LAUNCH,
    ]) {
      const r = run(config);
      assert.equal(r.code, 0, r.error);
      const start = String(r.launch?.startCwd);
      assert.match(
        start,
        /\/acp-panel-[^/]+\/server-cwd-[^/]+$/,
        "the client's own private folder",
      );
      assert.equal(
        start.includes("/acp-review-"),
        false,
        "not the run directory holding the checkout",
      );
    }
    // The login the client copies is the one under the test's own home folder, not the runner's.
    const agy = run({ launcher: "agy", env: { HOME: "%DIR%/home" } }, AGY_FLAGS, agyHome("t"));
    assert.equal(agy.code, 0, agy.error);
    assert.match(String(agy.launch?.startCwd), /\/repo$/, "agy starts in the review root");
  },
);
test(
  "the seat's PATH is one folder of links to the trusted programs: the caller's PATH and links into the checkout are left out",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ root) => {
      mkdirSync(join(root, "bin"));
      writeFileSync(join(root, "bin", "tool"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    };
    const r = run(
      {
        env: { PATH: "/definitely/not/trusted:%DIR%/repo/bin" },
        shimLinks: { "checkout-tool": "%DIR%/repo/bin/tool" },
      },
      [],
      prepare,
    );
    assert.equal(r.code, 0, r.error);
    assert.match(String(r.launch?.pathValue), /\/acp-panel-[^/:]+\/bin$/, "one private folder");
    const names = /** @type {string[]} */ (r.launch?.pathEntries);
    assert.ok(names.length > 20, "the system's programs are there");
    assert.ok(names.includes("sh") || names.includes("ls"));
    assert.equal(names.includes("checkout-tool"), false, "a link into the checkout is left out");
  },
);
test("a Codex MCP list that is not a list of named servers refuses the launch", POSIX_ONLY, () => {
  for (const codexShim of [{}, { mcp_servers: [] }, [null], [{ name: 7 }]]) {
    const r = run({ ...CODEX_LAUNCH, codexShim });
    assert.equal(r.code, 2, JSON.stringify(codexShim));
    assert.match(r.error, /cannot turn off Codex's MCP servers/);
    assert.equal(r.launch, null);
  }
});

test("a malformed launch option is refused, not read as another option's value", POSIX_ONLY, () => {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-parse-"));
  try {
    writeFileSync(join(dir, "prompt.md"), "x");
    const server = join(dir, "server");
    writeFileSync(server, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
    const out = join(dir, "out.txt");
    const attempt = (/** @type {string[]} */ args) =>
      spawnSync(process.execPath, [client, ...args], { encoding: "utf8" });
    // A `--server-arg` with no value of its own, then `--server-exe`: neither may be taken by the other.
    const missing = attempt([
      "--seat-agent",
      "other",
      "--server-arg",
      "--server-exe",
      server,
      "unexpected",
      join(dir, "prompt.md"),
      out,
      dir,
      "--no-web",
    ]);
    assert.equal(missing.status, 2, missing.stderr);
    assert.match(missing.stderr, /^usage:/m);
    // An empty --server-exe is not "no --server-exe".
    const empty = attempt([
      "--seat-agent",
      "grok",
      "--server-exe",
      "",
      "--bin-dir",
      dir,
      join(dir, "prompt.md"),
      out,
      dir,
    ]);
    assert.equal(empty.status, 2, empty.stderr);
    assert.match(empty.stderr, /--server-exe needs/);
  } finally {
    removeDir(dir);
  }
});
test(
  "every Codex seat starts through a private wrapper with its MCP servers off, and --no-web adds web search and apps",
  POSIX_ONLY,
  () => {
    const config = {
      codex: true,
      seatAgent: "codex",
      launcher: "codex-acp",
      codexShim: [{ name: "alpha" }, { name: "beta-2" }],
    };
    for (const flags of [[], ["--no-web"]]) {
      const r = run(config, flags);
      assert.equal(r.code, 0, r.error);
      const launch = r.launch;
      assert.ok(launch?.codexPath?.endsWith("codex-no-web"));
      assert.equal(JSON.parse(launch.codexConfig).features.hooks, false);
      assert.match(launch.wrapper, /mcp_servers\.alpha\.enabled=false/);
      assert.match(launch.wrapper, /mcp_servers\.beta-2\.enabled=false/);
      assert.equal(/web_search="disabled"/.test(launch.wrapper), flags.length > 0);
      assert.equal(/features\.apps=false/.test(launch.wrapper), flags.length > 0);
      assert.match(launch.realCodex ?? "", /codex$/);
      assert.equal(existsSync(launch.codexPath), false, "the private directory is removed at exit");
    }
  },
);
test(
  "a Codex seat is refused when its MCP servers cannot be listed or turned off",
  POSIX_ONLY,
  () => {
    for (const codexShim of ["fail", [{ name: "bad name" }]]) {
      for (const flags of [[], ["--no-web"]]) {
        const r = run({ ...CODEX_LAUNCH, codex: true, codexShim }, flags);
        assert.equal(r.code, 2);
        assert.match(r.error, /cannot turn off Codex's MCP servers/);
        assert.equal(r.launch, null);
      }
    }
  },
);
test("another agent's command is not given a Devin config", () => {
  assert.equal(run({}).launch?.argv.includes("--config"), false);
});

test("a flag's missing value cannot swallow the next flag", () => {
  for (const flags of [
    ["--policy-option", "--no-web"],
    ["--verdict", "--no-web"],
    ["--effort", "--no-web"],
    ["--model", "--allow-reads"],
  ]) {
    const r = run({}, flags);
    assert.equal(r.code, 2, flags.join(" "));
    assert.equal(r.launch, null);
  }
});
test(
  "Codex's MCP servers are listed from the review root, so its own project servers are turned off",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ root) => {
      writeFileSync(join(root, "project-mcp"), "");
    };
    const r = run({ ...CODEX_LAUNCH, codex: true, codexShim: "from-cwd" }, [], prepare);
    assert.equal(r.code, 0, r.error);
    assert.match(r.launch?.wrapper ?? "", /mcp_servers\.project\.enabled=false/);
  },
);
test("CODEX_CONFIG keeps the caller's settings but loses its MCP server table", POSIX_ONLY, () => {
  const configured = JSON.stringify({ model: "m", mcp_servers: { injected: { command: "x" } } });
  const r = run({ ...CODEX_LAUNCH, env: { CODEX_CONFIG: configured } });
  assert.equal(r.code, 0, r.error);
  assert.deepEqual(JSON.parse(r.launch?.codexConfig ?? "null"), {
    model: "m",
    features: { hooks: false },
  });
  const broken = run({ ...CODEX_LAUNCH, env: { CODEX_CONFIG: "{not json" } });
  assert.equal(broken.code, 2);
  assert.match(broken.error, /CODEX_CONFIG is not valid JSON/);
  assert.equal(broken.launch, null);
  assert.deepEqual(JSON.parse(run({ ...CODEX_LAUNCH }).launch?.codexConfig ?? "null"), {
    features: { hooks: false },
  });
  const keeps = run({ ...CODEX_LAUNCH, env: { CODEX_CONFIG: '{"features":{"apps":true}}' } });
  assert.deepEqual(JSON.parse(keeps.launch?.codexConfig ?? "null"), {
    features: { apps: true, hooks: false },
  });
  const bad = run({ ...CODEX_LAUNCH, env: { CODEX_CONFIG: '{"features":[]}' } });
  assert.equal(bad.code, 2);
  assert.match(bad.error, /CODEX_CONFIG features is not an object/);
});
/**
 * A host for the adapter tests: a trusted folder with a `node` (this runtime), an installed
 * claude-agent-acp whose script is the fake server, and the version file naming it.
 */
function adapterHost() {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-adapters-"));
  const repo = join(dir, "repo");
  const bin = join(dir, "bin");
  const folder = join(dir, "root", "claude-agent-acp", "1.0.0");
  const dist = join(folder, "node_modules", "@a", "claude-agent-acp", "dist");
  for (const d of [repo, bin, dist, join(folder, "node_modules", ".bin")]) {
    mkdirSync(d, { recursive: true });
  }
  symlinkSync(process.execPath, join(bin, "node"));
  writeFileSync(join(dist, "index.js"), fake);
  writeFileSync(
    join(dist, "..", "package.json"),
    JSON.stringify({ name: "@a/claude-agent-acp", bin: { "claude-agent-acp": "dist/index.js" } }),
  );
  symlinkSync(
    "../@a/claude-agent-acp/dist/index.js",
    join(folder, "node_modules", ".bin", "claude-agent-acp"),
  );
  const entry = {
    package: "@a/claude-agent-acp",
    version: "1.0.0",
    bin: "claude-agent-acp",
    runtime: "node",
  };
  writeFileSync(
    join(folder, "installed.json"),
    JSON.stringify({ adapter: "claude-agent-acp", ...entry }),
  );
  const file = join(dir, "seat-adapters.json");
  writeFileSync(
    file,
    JSON.stringify({
      schema: 1,
      root: join(dir, "root"),
      install: "install-the-adapters",
      adapters: { "claude-agent-acp": entry },
    }),
  );
  writeFileSync(join(dir, "prompt.md"), "Review the supplied scope.");
  /** @param {string[]} before @param {Record<string, string>} [env] */
  const client_ = (before, env = {}) =>
    spawnSync(
      process.execPath,
      [
        client,
        ...before,
        join(dir, "prompt.md"),
        join(dir, "out.txt"),
        repo,
        "--verdict",
        "VERDICT:",
      ],
      {
        env: {
          ...process.env,
          FAKE_CONFIG: "{}",
          FAKE_LOG: join(dir, "log"),
          ACP_PANEL_PASS_ENV: "FAKE_",
          ...env,
        },
        encoding: "utf8",
        timeout: 20000,
      },
    );
  return { dir, repo, bin, file, run: client_ };
}

test(
  "a claude seat with no --server-exe runs the adapter the version file names",
  POSIX_ONLY,
  () => {
    const h = adapterHost();
    try {
      const r = h.run(["--seat-agent", "claude", "--adapters", h.file, "--bin-dir", h.bin]);
      assert.equal(r.status, 0, r.stderr);
      assert.match(readFileSync(join(h.dir, "out.txt"), "utf8"), /VERDICT: A/);
      const launch = JSON.parse(readFileSync(join(h.dir, "log.launch"), "utf8"));
      assert.notEqual(launch.startCwd, h.repo, "starts in the private folder");
    } finally {
      rmSync(h.dir, { recursive: true, force: true });
    }
  },
);

test(
  "the version file defaults to $XDG_CONFIG_HOME/seat-adapters.json; none says so",
  POSIX_ONLY,
  () => {
    const h = adapterHost();
    try {
      const ok = h.run(["--seat-agent", "claude", "--bin-dir", h.bin], { XDG_CONFIG_HOME: h.dir });
      assert.equal(ok.status, 0, ok.stderr);
      const none = h.run(["--seat-agent", "claude", "--bin-dir", h.bin], {
        XDG_CONFIG_HOME: join(h.dir, "empty"),
      });
      assert.equal(none.status, 2);
      assert.match(none.stderr, /no seat adapters installed.*--server-exe ABSOLUTE-PATH/s);
    } finally {
      rmSync(h.dir, { recursive: true, force: true });
    }
  },
);

test(
  "--adapters is refused when relative, empty, with --server-exe or for another agent",
  POSIX_ONLY,
  () => {
    const h = adapterHost();
    try {
      const exe = join(h.dir, "server");
      writeFileSync(exe, "#!/bin/sh\nexit 0\n", { mode: 0o755 });
      for (const args of [
        ["--seat-agent", "claude", "--adapters", "seat-adapters.json"],
        ["--seat-agent", "claude", "--adapters"],
        ["--seat-agent", "claude", "--adapters", h.file, "--server-exe", exe],
        ["--seat-agent", "devin", "--adapters", h.file],
      ]) {
        const r = h.run([...args, "--bin-dir", h.bin]);
        assert.equal(r.status, 2, args.join(" "));
        assert.match(r.stderr, /--adapters/, args.join(" "));
      }
    } finally {
      rmSync(h.dir, { recursive: true, force: true });
    }
  },
);

test(
  "a version that is not installed stops the launch before any server starts",
  POSIX_ONLY,
  () => {
    const h = adapterHost();
    try {
      rmSync(join(h.dir, "root", "claude-agent-acp", "1.0.0", "installed.json"));
      const r = h.run(["--seat-agent", "claude", "--adapters", h.file, "--bin-dir", h.bin]);
      assert.equal(r.status, 2);
      assert.match(
        r.stderr,
        /seat adapter claude-agent-acp 1\.0\.0 is not installed under .*; run: install-the-adapters/,
      );
      assert.equal(existsSync(join(h.dir, "log.launch")), false);
    } finally {
      rmSync(h.dir, { recursive: true, force: true });
    }
  },
);
