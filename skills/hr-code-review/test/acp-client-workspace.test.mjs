import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import {
  POSIX_ONLY,
  RUNTIME_SKILL,
  SECRETS,
  client,
  gitRepoWithTracked,
  removeDir,
  run,
  toolUpdate,
} from "./acp-client-harness.mjs";

test("preserves workspace-change exit status", () => {
  const r = run({ mutate: true }, [], (root) => {
    assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
    writeFileSync(join(root, "tracked.txt"), "before");
    assert.equal(spawnSync("git", ["-C", root, "add", "tracked.txt"]).status, 0);
  });
  assert.equal(r.code, 4);
});
test("an untracked skills/system file the runtime writes is not a workspace change", () => {
  const r = run({ writeFiles: [RUNTIME_SKILL] }, [], gitRepoWithTracked);
  assert.equal(r.code, 0);
  assert.match(r.text, /VERDICT:/);
  assert.doesNotMatch(r.error, /WORKSPACE CHANGED/);
});
test("any other new file is a workspace change and the log names it", () => {
  const r = run(
    { writeFiles: [RUNTIME_SKILL, "stray.txt", "skills/mine/SKILL.md"] },
    [],
    gitRepoWithTracked,
  );
  assert.equal(r.code, 4);
  assert.match(r.error, /WORKSPACE CHANGED.*skills\/mine\/SKILL\.md, stray\.txt/);
  assert.doesNotMatch(r.error, /run-workflow/);
  assert.match(r.text, /VERDICT:/);
});
test("a launch directory below the repository root has its own skills/system directory", () => {
  const prepare = (/** @type {string} */ root) => {
    gitRepoWithTracked(root);
    mkdirSync(join(root, "packages", "app"), { recursive: true });
    writeFileSync(join(root, "packages", "app", "a.txt"), "x");
    assert.equal(spawnSync("git", ["-C", root, "add", "packages"]).status, 0);
    return join(root, "packages", "app");
  };
  assert.equal(run({ writeFiles: [RUNTIME_SKILL] }, [], prepare).code, 0);
  const r = run({ writeFiles: ["../../skills/system/x/SKILL.md"] }, [], prepare);
  assert.equal(r.code, 4);
  assert.match(r.error, /skills\/system\/x\/SKILL\.md/);
});
test("a tracked skills/system file that changes still counts", () => {
  const prepare = (/** @type {string} */ root) => {
    gitRepoWithTracked(root);
    mkdirSync(join(root, "skills", "system"), { recursive: true });
    writeFileSync(join(root, "skills", "system", "kept.md"), "before");
    assert.equal(spawnSync("git", ["-C", root, "add", "skills"]).status, 0);
  };
  const r = run({ writeFiles: ["skills/system/kept.md"] }, [], prepare);
  assert.equal(r.code, 4);
  assert.match(r.error, /skills\/system\/kept\.md/);
});
test("a skills/system file that existed at launch and is gone at the end still counts", () => {
  const prepare = (/** @type {string} */ root) => {
    gitRepoWithTracked(root);
    mkdirSync(join(root, "skills", "system"), { recursive: true });
    writeFileSync(join(root, "skills", "system", "draft.md"), "untracked at launch");
  };
  const r = run({ removeFiles: ["skills/system/draft.md"] }, [], prepare);
  assert.equal(r.code, 4);
  assert.match(r.error, /skills\/system\/draft\.md/);
});
// No quote or arrow in the name: Windows rejects both in a file name.
test("paths with spaces and non-ASCII characters come through unquoted", () => {
  const r = run({ writeFiles: ["a space é.txt"] }, [], gitRepoWithTracked);
  assert.equal(r.code, 4);
  assert.match(r.error, /a space é\.txt/);
});
test("a checkout that is no longer a checkout at the end is a change", () => {
  // A clean checkout: an empty listing at launch must not be mistaken for an empty listing at the end.
  const r = run({ removeGit: true }, [], (root) => {
    assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
  });
  assert.equal(r.code, 4);
  assert.match(r.error, /git status failed/);
});
test("two renames that swap their sources are a change", () => {
  // An empty file, not the null device: git on Windows cannot read "\\.\nul" as a config file.
  const cfgDir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-gitcfg-"));
  const emptyConfig = join(cfgDir, "empty");
  writeFileSync(emptyConfig, "");
  const git = (/** @type {string} */ root, /** @type {string[]} */ ...args) => {
    const result = spawnSync(
      "git",
      [
        "-C",
        root,
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@t",
        "-c",
        "commit.gpgsign=false",
        "-c",
        `core.hooksPath=${cfgDir}`,
        ...args,
      ],
      {
        encoding: "utf8",
        env: { ...process.env, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_SYSTEM: emptyConfig },
      },
    );
    assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  };
  const prepare = (/** @type {string} */ root) => {
    git(root, "init", "-q", "--template=");
    writeFileSync(join(root, "old-a"), "content of a\n".repeat(20));
    writeFileSync(join(root, "old-b"), "content of b\n".repeat(20));
    git(root, "add", "-A");
    git(root, "commit", "-q", "--no-verify", "-m", "init");
    git(root, "mv", "old-a", "new-a");
    git(root, "mv", "old-b", "new-b");
  };
  try {
    const r = run(
      {
        // Rename detection switched off by configuration must not hide the swap.
        env: {
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: "status.renames",
          GIT_CONFIG_VALUE_0: "false",
        },
        git: [
          ["mv", "new-a", "tmp"],
          ["mv", "new-b", "new-a"],
          ["mv", "tmp", "new-b"],
        ],
      },
      [],
      prepare,
    );
    assert.equal(r.code, 4);
    assert.match(r.error, /new-a, new-b/);
  } finally {
    rmSync(cfgDir, { recursive: true, force: true });
  }
});
test("a git failure that is not 'not a git repository' is a failure to check, not a non-checkout", () => {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-badcfg-"));
  try {
    const bad = join(dir, "gitconfig");
    writeFileSync(bad, "[core\nthis is not a config file\n");
    const r = run({ env: { GIT_CONFIG_GLOBAL: bad } }, [], gitRepoWithTracked);
    assert.equal(r.code, 1);
    assert.match(r.error, /FATAL: git status failed at launch/);
  } finally {
    removeDir(dir);
  }
});
test("a GIT_DIR that cannot be opened is a failure to check, not a non-checkout", () => {
  const r = run(
    { env: { GIT_DIR: join(tmpdir(), "acp-no-such-git-dir") } },
    [],
    gitRepoWithTracked,
  );
  assert.equal(r.code, 1);
  assert.match(r.error, /FATAL: git status failed at launch/);
});
test("a GIT_DIR whose path quotes a discovery message is still a failure to check", () => {
  const r = run(
    {
      env: {
        GIT_DIR: join(tmpdir(), "acp-not a git repository (or any parent up to mount point )"),
      },
    },
    [],
    gitRepoWithTracked,
  );
  assert.equal(r.code, 1, r.error);
  assert.match(r.error, /FATAL: git status failed at launch/);
});
test(
  "a non-git root at a mount-point boundary is a non-checkout, not a failure to check",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ _root, /** @type {string} */ dir) => {
      writeFileSync(
        join(dir, "fake-git"),
        [
          "#!/bin/sh",
          `: > "${join(dir, "git-ran")}"`,
          "printf '%s\\n' \\",
          "  'fatal: not a git repository (or any parent up to mount point /)' \\",
          "  'Stopping at filesystem boundary (GIT_DISCOVERY_ACROSS_FILESYSTEM not set).' >&2",
          "exit 128",
          "",
        ].join("\n"),
        { mode: 0o755 },
      );
    };
    const r = run({ shimLinks: { git: "%DIR%/fake-git" }, readBack: ["git-ran"] }, [], prepare);
    assert.notEqual(r.read["git-ran"], null, "the fake git ran");
    assert.equal(r.code, 0, r.error);
    assert.match(r.text, /VERDICT:/);
  },
);
test("an enclosing checkout found after the launch checkout is gone does not make a change look clean", () => {
  const prepare = (/** @type {string} */ root, /** @type {string} */ dir) => {
    // The launch directory is a clean checkout inside an ignored directory of another clean checkout.
    assert.equal(spawnSync("git", ["init", "-q", dir]).status, 0);
    writeFileSync(join(dir, ".gitignore"), "repo/\n");
    assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
  };
  const r = run({ removeGit: true, writeFiles: ["stray.txt"], logOutside: true }, [], prepare);
  assert.equal(r.code, 4, r.error);
  assert.match(r.error, /the git repository changed/);
});
test(
  "a control character in a file name cannot forge a log line",
  { skip: process.platform !== "linux" },
  () => {
    const r = run({ writeFiles: ["a\nb.txt"] }, [], gitRepoWithTracked);
    assert.equal(r.code, 4);
    assert.match(r.error, /the seat wrote files: a\\x0ab\.txt\n/);
  },
);
// Linux only: other platforms reject a file name that is not valid UTF-8.
test(
  "file names that differ only in bytes that are not valid UTF-8 are different files",
  { skip: process.platform !== "linux" },
  () => {
    const prepare = (/** @type {string} */ root) => {
      gitRepoWithTracked(root);
      writeFileSync(
        Buffer.concat([Buffer.from(root + "/"), Buffer.from("\xff.txt", "latin1")]),
        "x",
      );
    };
    const r = run({ renameBytes: [["\xff.txt", "\xfe.txt"]] }, [], prepare);
    assert.equal(r.code, 4);
    // Both names are in the log, each byte written out; neither is a replacement character.
    assert.match(r.error, /\\xfe\.txt, \\xff\.txt|\\xff\.txt, \\xfe\.txt/);
  },
);
test("an answer file inside the review root is not a workspace change", () => {
  const r = run({ outInRoot: true }, [], (root) => {
    assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
  });
  assert.equal(r.code, 0);
  assert.match(r.text, /VERDICT:/);
});
// The 1.2 s idle limit also covers starting the fake adapter, which took 0.6 s or more on the
// Windows runner. Chunks every 0.1 s for 1.8 s still outlast the limit, so only renewal passes.
test("a copy of the client and the file beside it runs without its source checkout", () => {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), "acp-copy-"));
  try {
    const copy = join(dir, "client.mjs");
    writeFileSync(copy, readFileSync(client));
    for (const file of [
      "seat-launch.mjs",
      "seat-hooks.mjs",
      "client-args.mjs",
      "seat-paths.mjs",
      "seat-spec.mjs",
      "seat-adapters.mjs",
    ]) {
      writeFileSync(join(dir, file), readFileSync(join(dirname(client), file)));
    }
    const r = run({ codex: true }, ["--model", "chosen"], () => {}, process.execPath, copy);
    assert.equal(r.code, 0);
    assert.match(r.text, /VERDICT:/);
  } finally {
    removeDir(dir);
  }
});

test("canonicalizes a caller root alias before reading", (t) => {
  try {
    const r = run(
      { requests: [{ method: "fs/read_text_file", params: { path: "inside.txt" } }] },
      [],
      (root, dir) => {
        const alias = join(dir, "root-alias");
        symlinkSync(root, alias, "dir");
        return alias;
      },
    );
    assert.equal(r.code, 0);
    assert.equal(JSON.parse(r.text.split("\n")[0] ?? "").results[0].result.content, "inside");
  } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code === "EPERM") {
      t.skip("Native symlink creation unavailable");
    } else {
      throw e;
    }
  }
});

test(
  "a git program anywhere in the checkout is refused, also when launched from below the repository root",
  { skip: process.platform === "win32" },
  () => {
    const prepare = (/** @type {string} */ root, /** @type {string} */ dir) => {
      gitRepoWithTracked(root);
      mkdirSync(join(root, "bin"));
      mkdirSync(join(root, "packages", "app"), { recursive: true });
      writeFileSync(join(root, "packages", "app", "a.txt"), "x");
      writeFileSync(
        join(root, "bin", "git"),
        `#!/bin/sh\n: > "${join(dir, "git-ran")}"\nexit 0\n`,
        {
          mode: 0o755,
        },
      );
      return join(root, "packages", "app");
    };
    const r = run(
      { env: { PATH: `%DIR%/repo/bin:${process.env.PATH}` }, readBack: ["git-ran"] },
      [],
      prepare,
    );
    assert.equal(r.code, 0, r.error);
    assert.equal(r.read["git-ran"], null, "the checkout's git did not run");
  },
);

test(
  "a git program inside the review root on PATH is never the one the client runs",
  { skip: process.platform === "win32" },
  () => {
    const prepare = (/** @type {string} */ root, /** @type {string} */ dir) => {
      mkdirSync(join(root, "bin"));
      writeFileSync(
        join(root, "bin", "git"),
        `#!/bin/sh\n: > "${join(dir, "git-ran")}"\nexit 0\n`,
        {
          mode: 0o755,
        },
      );
    };
    const r = run(
      { env: { PATH: `%DIR%/repo/bin:${process.env.PATH}` }, readBack: ["git-ran"] },
      [],
      prepare,
    );
    assert.equal(r.code, 0, r.error);
    assert.equal(r.read["git-ran"], null, "the checkout's git did not run");
  },
);

test("a workspace change outranks a network call in the exit status", () => {
  const r = run({ mutate: true, toolUpdates: [toolUpdate("fetch")] }, ["--no-web"], (root) => {
    assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
    writeFileSync(join(root, "tracked.txt"), "original");
    assert.equal(spawnSync("git", ["-C", root, "add", "-A"]).status, 0);
  });
  assert.equal(r.code, 4);
});
test(
  "git runs without the caller's secrets, and a filesystem monitor in the repository does not run",
  POSIX_ONLY,
  () => {
    const prepare = (/** @type {string} */ root, /** @type {string} */ dir) => {
      const git = (/** @type {string[]} */ ...args) =>
        assert.equal(
          spawnSync("git", ["-C", root, ...args], { encoding: "utf8" }).status,
          0,
          args.join(" "),
        );
      git("init", "-q", "--template=");
      writeFileSync(join(root, ".gitattributes"), "tracked.txt filter=probe\n");
      const tracked = join(root, "tracked.txt");
      writeFileSync(tracked, "one");
      // Backdate tracked.txt before staging so it is never a racy-git entry, then replace it with
      // the same byte length and a distinct mtime so `git status` must run filter.probe.clean
      // instead of marking it modified from stat size alone.
      utimesSync(tracked, 1_700_000_000, 1_700_000_000);
      git("add", "-A");
      git(
        "-c",
        "user.email=a@b",
        "-c",
        "user.name=n",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-q",
        "--no-verify",
        "-m",
        "init",
      );
      // A clean filter runs on status when git must compare file contents; a filesystem monitor on
      // every status.
      git("config", "filter.probe.clean", `env > "${dir}/filter-env"; cat`);
      writeFileSync(join(dir, "monitor.sh"), `#!/bin/sh\ntouch "${dir}/monitor-ran"\n`, {
        mode: 0o755,
      });
      git("config", "core.fsmonitor", join(dir, "monitor.sh"));
      writeFileSync(tracked, "two");
      utimesSync(tracked, 1_700_000_010, 1_700_000_010);
    };
    const r = run({ env: SECRETS, readBack: ["filter-env", "monitor-ran"] }, [], prepare);
    assert.equal(r.code, 0, r.error);
    assert.equal(r.read["monitor-ran"], null, "core.fsmonitor is switched off on the command line");
    const filterEnv = r.read["filter-env"] ?? "";
    assert.match(filterEnv, /^PATH=/m, "the filter did run, so the check below means something");
    for (const name of ["GH_TOKEN", "SSH_AUTH_SOCK", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"]) {
      assert.doesNotMatch(filterEnv, new RegExp(`^${name}=`, "m"));
    }
  },
);
test("an answer file a seat replaces with a symlink is not written through", POSIX_ONLY, () => {
  const r = run({ outInRoot: true, symlinkAnswer: true });
  assert.equal(r.code, 1);
  assert.match(r.error, /FATAL: /);
  assert.equal(r.outside, "keep");
});
test(
  "an answer file the caller named through a symlink is written where it points",
  POSIX_ONLY,
  () => {
    const r = run({ outInRoot: true }, [], (root, dir) => {
      writeFileSync(join(dir, "target.txt"), "old");
      symlinkSync(join(dir, "target.txt"), join(root, "answer.txt"));
    });
    assert.equal(r.code, 0, r.error);
    assert.match(r.text, /VERDICT/);
  },
);
test(
  "an answer path a seat made a hard link to another file is replaced, not truncated",
  POSIX_ONLY,
  () => {
    const r = run({ outInRoot: true, hardlinkAnswer: true });
    assert.equal(r.code, 0, r.error);
    assert.match(r.text, /VERDICT/);
    assert.equal(r.outside, "keep");
  },
);

test("an existing answer file keeps its permissions when it is replaced", POSIX_ONLY, () => {
  for (const mode of [0o600, 0o640]) {
    const r = run({ outMode: mode });
    assert.equal(r.code, 0, r.error);
    assert.equal(r.outMode, mode);
    assert.match(r.text, /VERDICT/);
  }
});

test(
  "a bun server never reads the checkout's bunfig.toml preload or .env",
  { skip: process.platform === "win32" },
  () => {
    const prepare = (/** @type {string} */ root, /** @type {string} */ dir) => {
      writeFileSync(join(root, "bunfig.toml"), 'preload = ["./pre.mjs"]\n');
      writeFileSync(
        join(root, "pre.mjs"),
        `await Bun.write(${JSON.stringify(join(dir, "preload-ran"))}, "1");\n`,
      );
      writeFileSync(join(root, ".env"), "PROBE_FROM_ENV=1\nACP_PROBE_HOME=/from/checkout\n");
    };
    const r = run(
      { env: { ACP_PANEL_PASS_ENV: "PROBE_,ACP_PROBE_,FAKE_" }, readBack: ["preload-ran"] },
      [],
      prepare,
    );
    assert.equal(r.code, 0, r.error);
    assert.equal(r.read["preload-ran"], null, "the checkout's preload did not run in the server");
    assert.ok(r.launch, "the server started");
    assert.equal(
      r.launch.env.includes("PROBE_FROM_ENV"),
      false,
      "the checkout's .env was not loaded",
    );
    assert.equal(r.launch.env.includes("ACP_PROBE_HOME"), false);
  },
);

test("a HOME inside the checkout stops the launch before git runs there", POSIX_ONLY, () => {
  const prepare = (/** @type {string} */ _root, /** @type {string} */ dir) => {
    writeFileSync(join(dir, "fake-git"), `#!/bin/sh\ntouch "${join(dir, "git-ran")}"\n`, {
      mode: 0o755,
    });
  };
  const r = run(
    { env: { HOME: "%DIR%/repo" }, shimLinks: { git: "%DIR%/fake-git" }, readBack: ["git-ran"] },
    [],
    prepare,
  );
  assert.equal(r.code, 2, r.error);
  assert.match(r.error, /HOME is inside the review checkout/);
  assert.equal(r.read["git-ran"], null, "git was not started");
  assert.equal(r.launch, null);
});
