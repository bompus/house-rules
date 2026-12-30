import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AGY, AGY_FLAGS, POSIX_ONLY, agyHome, policyModule, run } from "./acp-client-harness.mjs";

const DEVIN_ALWAYS = [
  "exec",
  "mcp__*",
  "mcp_call_tool",
  "mcp_read_resource",
  "mcp_list_tools",
  "mcp_list_resources",
];
const DEVIN_OFFLINE = ["Fetch(*)", "web_search", "webfetch", "run_subagent"];
test(
  "Devin starts with a private config that denies its shell and every MCP operation",
  POSIX_ONLY,
  () => {
    const r = run({ devinShim: true, serverArgs: ["acp"] });
    assert.equal(r.code, 0, r.error);
    const devin = r.launch?.devin;
    assert.deepEqual(r.launch?.argv, ["--config", devin.file, "acp"]);
    for (const rule of DEVIN_ALWAYS) {
      assert.ok(devin.config.permissions.deny.includes(rule), rule);
    }
    for (const rule of DEVIN_OFFLINE) {
      assert.equal(devin.config.permissions.deny.includes(rule), false, rule);
    }
    assert.equal(devin.fileMode, 0o600);
    assert.equal(devin.dirMode, 0o700);
    assert.equal(existsSync(devin.file), false, "the copy is removed at exit");
    const offline = run({ devinShim: true }, ["--no-web"]).launch?.devin;
    for (const rule of [...DEVIN_ALWAYS, ...DEVIN_OFFLINE]) {
      assert.ok(offline.config.permissions.deny.includes(rule), rule);
    }
  },
);
test(
  "Devin's own config is the base: its deny rules survive and its hooks do not",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ _root, /** @type {string} */ dir) => {
      mkdirSync(join(dir, "xdg", "devin"), { recursive: true });
      writeFileSync(
        join(dir, "xdg", "devin", "config.json"),
        JSON.stringify({
          version: 1,
          hooks: { pre: "audit" },
          mcpServers: { mine: { command: "x" }, off: { command: "y", disabled: true } },
          permissions: { deny: ["Read(~/.ssh/*)"], allow: ["Read(*)"] },
        }),
      );
    };
    const r = run({ devinShim: true, env: { XDG_CONFIG_HOME: "%DIR%/xdg" } }, [], prepare);
    assert.equal(r.code, 0, r.error);
    const config = r.launch?.devin.config;
    assert.deepEqual(config.hooks, {}, "the user's hooks never run in the seat");
    assert.deepEqual(config.mcpServers, {}, "nor does a server of the config");
    assert.deepEqual(config.permissions.allow, ["Read(*)"]);
    assert.ok(config.permissions.deny.includes("Read(~/.ssh/*)"));
    assert.ok(config.permissions.deny.includes("exec"));
  },
);
test(
  "a launch that names its own Devin config uses it once, in either form, relative to the seat's directory",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ root) => {
      writeFileSync(join(root, "own.json"), JSON.stringify({ version: 1, hooks: { own: true } }));
    };
    for (const serverArgs of [["--config", "own.json"], ["--config=own.json"]]) {
      const r = run({ devinShim: true, serverArgs }, [], prepare);
      assert.equal(r.code, 0, r.error);
      const argv = r.launch?.argv ?? [];
      assert.equal(
        argv.filter((/** @type {string} */ a) => a === "--config" || a.startsWith("--config="))
          .length,
        1,
      );
      assert.deepEqual(argv.slice(2), ["acp"]);
      assert.deepEqual(r.launch?.devin.config.hooks, {});
      assert.ok(r.launch?.devin.config.permissions.deny.includes("exec"));
    }
  },
);
test("a Devin config that cannot be read refuses the launch", POSIX_ONLY, () => {
  const r = run({ devinShim: true, serverArgs: ["--config", "absent.json"] });
  assert.equal(r.code, 2);
  assert.match(r.error, /cannot read Devin config/);
  assert.equal(r.launch, null);
});
test("a seat directory with project Devin settings is refused", POSIX_ONLY, () => {
  for (const name of ["config.json", "config.local.json"]) {
    const r = run({ devinShim: true }, [], (root) => {
      mkdirSync(join(root, ".devin"));
      writeFileSync(join(root, ".devin", name), "{}");
    });
    assert.equal(r.code, 2, name);
    assert.match(r.error, /can hold Devin settings, MCP servers or hooks/);
    assert.equal(r.launch, null);
  }
});
test(
  "in every mode Devin stops importing other tools' settings, and listed sources stay off",
  POSIX_ONLY,
  () => {
    const all = [
      "claude",
      "cursor",
      "opencode",
      "windsurf",
      "zed",
      "vscode",
      "copilot",
      "agents_standard",
      "cloud",
    ];
    const prepare = (/** @type {string} */ _root, /** @type {string} */ dir) => {
      mkdirSync(join(dir, "xdg", "devin"), { recursive: true });
      writeFileSync(
        join(dir, "xdg", "devin", "config.json"),
        JSON.stringify({ version: 1, read_config_from: { claude: true, custom_tool: true } }),
      );
    };
    for (const flags of [[], ["--no-web"]]) {
      const config = run({ devinShim: true, env: { XDG_CONFIG_HOME: "%DIR%/xdg" } }, flags, prepare)
        .launch?.devin.config;
      assert.deepEqual(Object.keys(config.read_config_from).sort(), [...all, "custom_tool"].sort());
      assert.ok(Object.values(config.read_config_from).every((v) => v === false));
    }
  },
);

test(
  "project Devin settings in any ancestor of the review root refuse the launch",
  POSIX_ONLY,
  () => {
    const r = run({ devinShim: true }, [], (root) => {
      mkdirSync(join(root, ".devin"));
      writeFileSync(join(root, ".devin", "config.local.json"), "{}");
      mkdirSync(join(root, "sub"));
      return join(root, "sub");
    });
    assert.equal(r.code, 2);
    assert.match(r.error, /can hold Devin settings, MCP servers or hooks/);
    assert.equal(r.launch, null);
  },
);
test(
  "the project scan stops at the repository root, so a folder above it is not read",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ root, /** @type {string} */ dir) => {
      mkdirSync(join(dir, ".devin"));
      mkdirSync(join(root, ".git"));
    };
    assert.equal(run({ devinShim: true }, [], prepare).code, 0);
    const noRoot = run({ devinShim: true }, [], (_root, dir) => mkdirSync(join(dir, ".devin")));
    assert.equal(noRoot.code, 2, "without a .git or .jj the scan goes up the path");
  },
);
test("an offline Devin seat is refused while a Devin MCP server is enabled", POSIX_ONLY, () => {
  /** @param {unknown} servers @param {string} [where] */
  const withServers =
    (servers, where = "mcp_config.json") =>
    (/** @type {string} */ _r, /** @type {string} */ dir) => {
      mkdirSync(join(dir, "xdg", "devin"), { recursive: true });
      writeFileSync(
        join(dir, "xdg", "devin", where),
        JSON.stringify(where === "config.json" ? { mcpServers: servers } : { mcpServers: servers }),
      );
    };
  const env = { XDG_CONFIG_HOME: "%DIR%/xdg" };
  const enabled = { search: { command: "x" } };
  for (const where of ["mcp_config.json", "config.json"]) {
    const refused = run({ devinShim: true, env }, ["--no-web"], withServers(enabled, where));
    assert.equal(refused.code, 2, where);
    assert.match(refused.error, /Devin MCP servers search connect at startup/);
    assert.equal(refused.launch, null);
    assert.equal(
      run({ devinShim: true, env }, [], withServers(enabled, where)).code,
      0,
      "online is allowed",
    );
  }
  assert.equal(
    run(
      { devinShim: true, env },
      ["--no-web"],
      withServers({ off: { command: "x", disabled: true } }),
    ).code,
    0,
  );
  assert.equal(
    run(
      { devinShim: true, env },
      ["--no-web"],
      withServers({ off: { command: "x", enabled: false } }),
    ).code,
    0,
  );
});
test(
  "a Devin launch that names --config twice is refused, and --config goes right after Devin",
  POSIX_ONLY,
  () => {
    const twice = run({
      devinShim: true,
      serverArgs: ["--config", "a.json", "--config=b.json"],
    });
    assert.equal(twice.code, 2);
    assert.match(twice.error, /names --config more than once/);
    const r = run({ devinShim: true, env: { DEVIN_API_KEY: "d" } });
    assert.equal(r.code, 0, r.error);
    assert.equal(r.launch?.argv[0], "--config");
    assert.equal(r.launch?.argv[2], "acp");
  },
);

test(
  "an offline Devin seat is refused when an MCP config exists but cannot be read here",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ _r, /** @type {string} */ dir) => {
      mkdirSync(join(dir, "xdg", "devin"), { recursive: true });
      writeFileSync(join(dir, "xdg", "devin", "mcp_config.json"), "{not json at all");
    };
    const env = { XDG_CONFIG_HOME: "%DIR%/xdg" };
    const refused = run({ devinShim: true, env }, ["--no-web"], prepare);
    assert.equal(refused.code, 2);
    assert.match(
      refused.error,
      /cannot read .*mcp_config\.json to check that no Devin MCP server is enabled/,
    );
    assert.equal(refused.launch, null);
    assert.equal(
      run({ devinShim: true, env }, [], prepare).code,
      0,
      "online, nothing depends on it",
    );
  },
);

test(
  "a Devin config that is not an object, or whose deny list is not a list, refuses the launch",
  POSIX_ONLY,
  () => {
    for (const body of ["null", "[]", '"text"', '{"permissions":{"deny":"exec"}}']) {
      const r = run(
        { devinShim: true, serverArgs: ["--config", "own.json", "acp"] },
        [],
        (root) => {
          writeFileSync(join(root, "own.json"), body);
        },
      );
      assert.equal(r.code, 2, body);
      assert.match(r.error, /is not a JSON object|permissions\.deny is not a list/);
      assert.equal(r.launch, null);
    }
  },
);

test(
  "a Devin config with a null MCP server entry refuses cleanly offline and is fine online",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ _r, /** @type {string} */ dir) => {
      mkdirSync(join(dir, "xdg", "devin"), { recursive: true });
      writeFileSync(
        join(dir, "xdg", "devin", "config.json"),
        JSON.stringify({ mcpServers: { legacy: null } }),
      );
    };
    const env = { XDG_CONFIG_HOME: "%DIR%/xdg" };
    const offline = run({ devinShim: true, env }, ["--no-web"], prepare);
    assert.equal(offline.code, 2, offline.error);
    assert.match(offline.error, /Devin MCP servers legacy/);
    assert.doesNotMatch(offline.error, /TypeError/);
    assert.equal(run({ devinShim: true, env }, [], prepare).code, 0);
  },
);

test("an agy launch is refused before any server starts unless the caller declares the seat masked", () => {
  for (const config of [{ launcher: "agy" }]) {
    for (const flags of [
      [],
      ["--policy-option", "agy-masked=false"],
      ["--policy-option", "agy-masked=yes"],
      ["--policy-option", "agy-masked-ish"],
    ]) {
      const r = run(config, flags);
      assert.equal(r.code, 2, `${JSON.stringify(config)} ${flags.join(" ")}`);
      assert.match(r.error, /\[client\] FATAL: the launch may start agy/);
      assert.match(r.error, /--policy-option agy-masked/);
      assert.equal(r.launch, null, "no server was started");
    }
  }
});

test("a launch policy can neither set the agy-masked marker nor run before the agy refusal", () => {
  const r = run(
    { launcher: "agy", readBack: ["policy-ran"] },
    ["--policy", "%DIR%/policy.mjs"],
    policyModule(`
import { writeFileSync } from "node:fs";
writeFileSync(new URL("./policy-ran", import.meta.url), "yes");
export default async ({ options }) => { options["agy-masked"] = "true"; };
`),
  );
  assert.equal(r.code, 2, r.error);
  assert.match(r.error, /FATAL: the launch may start agy/);
  assert.equal(r.launch, null);
  assert.equal(r.read["policy-ran"], null, "the policy module was not imported");
});

test(
  "an agy seat starts with a private Gemini folder that holds only the copied login",
  POSIX_ONLY,
  () => {
    const r = run(AGY, AGY_FLAGS, agyHome("login-bytes"));
    assert.equal(r.code, 0, r.error);
    const gemini = r.launch?.gemini;
    assert.deepEqual(r.launch?.argv.slice(0, 3), ["acp", "--gemini-dir", gemini.dir]);
    assert.equal(gemini.token, "login-bytes");
    assert.equal(gemini.tokenMode, 0o600);
    assert.equal(gemini.dirMode, 0o700);
    assert.equal(gemini.subMode, 0o700);
    assert.deepEqual(gemini.entries, ["antigravity-cli"]);
    assert.deepEqual(gemini.subEntries, ["antigravity-oauth-token"]);
    assert.equal(existsSync(gemini.dir), false, "the folder and the copied login are gone at exit");
  },
);
test(
  "the copied agy login is removed when the run fails, is stopped, or the server dies",
  POSIX_ONLY,
  () => {
    const failed = run({ ...AGY, dieOnNew: true }, AGY_FLAGS, agyHome("t"));
    assert.notEqual(failed.code, 0);
    assert.ok(failed.launch?.gemini, "the seat started");
    assert.equal(existsSync(failed.launch.gemini.dir), false, "failed run");
    const stopped = run({ ...AGY, silent: true, killAfter: 4000 }, AGY_FLAGS, agyHome("t"));
    assert.equal(stopped.code, 143);
    assert.ok(stopped.launch?.gemini?.token, "the seat had started with the copied login");
    assert.equal(existsSync(stopped.launch.gemini.dir), false, "stopped by SIGTERM");
    const refusedLater = run(
      { ...AGY, serverArgs: ["acp", "--bad"] },
      [...AGY_FLAGS, "--bogus"],
      agyHome("t"),
    );
    assert.equal(refusedLater.code, 2, "an argument error ends before any folder is made");
    assert.equal(refusedLater.launch, null);
  },
);
test(
  "an agy launch with arguments beyond the allowed few, or in another form, is refused",
  // Twenty-seven client launches in one test: about 5 s on a CI runner, which is Bun's default limit.
  { ...POSIX_ONLY, timeout: 60000 },
  () => {
    for (const serverArgs of [
      ["acp", "--gemini-dir", "%DIR%/mine"],
      ["acp", "--gemini-dir=%DIR%/mine"],
      ["acp", "--gemini_dir", "%DIR%/mine"],
      ["acp", "-gemini-dir=%DIR%/mine"],
      ["acp", "-gemini_dir", "%DIR%/mine"],
      ["acp", "--app-data-dir", "%DIR%/mine"],
      ["acp", "--app_data_dir=%DIR%/mine"],
      ["acp", "--cli_dir_name", "mine"],
      ["acp", "--ide-mcp-port=41999"],
      ["acp", "--ide_mcp_port", "41999"],
      ["acp", "-ide-mcp-port", "41999"],
      ["acp", "--add-dir", "%DIR%/mine"],
      ["acp", "--cloud_code_endpoint=http://127.0.0.1:1"],
      ["acp", "--dangerously-skip-permissions"],
      ["acp", "--worker"],
      ["acp", "--process-per-session"],
      ["acp", "--include-default-customizations=false"],
      ["acp", "--sandbox=maybe"],
      ["acp", "--agent"],
      ["acp", "--agent", "--sandbox"],
      ["acp", "--log-file=agy.log"],
      ["acp", "-cli_log_file", "cli.log"],
      ["acp", "--sandbox", "true"],
      ["acp", "extra"],
      ["acp", "--"],
      ["serve"],
      ["acp-server", "acp"],
    ]) {
      const r = run({ ...AGY, serverArgs }, AGY_FLAGS, agyHome("t"));
      assert.equal(r.code, 2, serverArgs.join(" "));
      assert.match(r.error, /--policy-option hooks-masked/);
      assert.equal(r.launch, null);
    }
  },
);
test(
  "the few allowed agy arguments pass and the private Gemini folder is added",
  POSIX_ONLY,
  () => {
    const serverArgs = [
      "acp",
      "--sandbox",
      "-disable_telemetry=true",
      "--agent",
      "reviewer",
      "-agent=other",
    ];
    const r = run({ ...AGY, serverArgs }, AGY_FLAGS, agyHome("t"));
    assert.equal(r.code, 0, r.error);
    const argv = r.launch?.argv ?? [];
    assert.deepEqual(argv.slice(0, 3), ["acp", "--gemini-dir", r.launch?.gemini.dir]);
    assert.deepEqual(argv.slice(3), serverArgs.slice(1));
  },
);
test(
  "hooks-masked declares the user's hooks and MCP servers covered and adds no Gemini folder",
  POSIX_ONLY,
  () => {
    const own = run(
      { ...AGY, serverArgs: ["acp", "--gemini-dir", "%DIR%/mine"] },
      [...AGY_FLAGS, "--policy-option", "hooks-masked"],
      (root, dir) => {
        mkdirSync(join(dir, "mine", "antigravity-cli"), { recursive: true });
        writeFileSync(join(dir, "mine", "antigravity-cli", "antigravity-oauth-token"), "x");
        agyHome("t")(root, dir);
      },
    );
    assert.equal(own.code, 0, own.error);
    assert.equal(
      own.launch?.argv.filter((/** @type {string} */ a) => a === "--gemini-dir").length,
      1,
    );
    const bare = run({ ...AGY, serverArgs: [], env: { HOME: "%DIR%/home" } }, [
      ...AGY_FLAGS,
      "--policy-option",
      "hooks-masked=true",
    ]);
    assert.equal(bare.code, 0, bare.error);
    assert.equal(bare.launch?.gemini, undefined);
    assert.equal(
      run(
        { ...AGY, env: { HOME: "%DIR%/home" }, serverArgs: ["acp"] },
        [...AGY_FLAGS, "--policy-option", "hooks-masked=no"],
        agyHome("t"),
      ).launch?.gemini === undefined,
      false,
      "only the string true counts",
    );
  },
);
test(
  "an agy seat with no login to copy is refused without printing a path's contents",
  POSIX_ONLY,
  () => {
    const r = run(AGY, AGY_FLAGS);
    assert.equal(r.code, 2);
    assert.match(r.error, /agy has no login to copy/);
    assert.match(r.error, /sign in with agy first/);
    assert.equal(r.launch, null);
  },
);
test(
  "a Devin seat runs with an empty private configuration folder, unless hooks-masked is declared",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ _root, /** @type {string} */ dir) => {
      mkdirSync(join(dir, "xdg", "devin"), { recursive: true });
      writeFileSync(
        join(dir, "xdg", "devin", "mcp_config.json"),
        '{"mcpServers":{"mine":{"command":"x"}}}',
      );
    };
    const r = run(
      { devinShim: true, serverArgs: ["acp"], env: { XDG_CONFIG_HOME: "%DIR%/xdg" } },
      [],
      prepare,
    );
    assert.equal(r.code, 0, r.error);
    assert.notEqual(r.launch?.xdg, null);
    assert.ok(!String(r.launch?.xdg).endsWith("/xdg"), "not the user's folder");
    assert.deepEqual(r.launch?.xdgSeat, { mode: 0o700, entries: [] });
    assert.equal(existsSync(r.launch?.xdg), false, "removed at exit");
    const masked = run(
      { devinShim: true, serverArgs: ["acp"], env: { XDG_CONFIG_HOME: "%DIR%/xdg" } },
      ["--policy-option", "hooks-masked"],
      prepare,
    );
    assert.equal(masked.code, 0, masked.error);
    assert.match(String(masked.launch?.xdg), /\/xdg$/, "the user's folder stays");
  },
);
