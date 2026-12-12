import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const refs = "skills/hr-code-review/references";
const BOT = "41898282+github-actions[bot]@users.noreply.github.com";
const inRepository = ["scripts/publish-panel-board.sh", "scripts/refresh-panel-board.sh"].every(
  (p) => existsSync(join(root, p)),
);
const skip =
  process.platform === "win32"
    ? "needs bash, git and jq"
    : inRepository
      ? false
      : "runs only in the house-rules repository";

/** @param {string} cwd @param {string} cmd @param {string[]} args @param {Record<string, string>} [env] */
function run(cwd, cmd, args, env = {}) {
  const out = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", ...env },
  });
  return { code: out.status, text: `${out.stdout}${out.stderr}` };
}
/** @param {string} cwd @param {string[]} args */
const git = (cwd, ...args) => {
  const out = run(cwd, "git", args);
  assert.equal(out.code, 0, `git ${args.join(" ")}: ${out.text}`);
  return out.text.trim();
};

/** @param {import("node:test").TestContext} t */
function makeRepo(t) {
  const dir = mkdtempSync(join(tmpdir(), "panel-board-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const remote = join(dir, "origin.git");
  git(dir, "init", "-q", "--bare", "-b", "main", remote);
  const work = join(dir, "work");
  git(dir, "clone", "-q", remote, work);
  git(work, "checkout", "-q", "-b", "main");
  git(work, "config", "user.name", "Maintainer");
  git(work, "config", "user.email", "maintainer@example.org");
  for (const path of [
    "scripts/publish-panel-board.sh",
    "scripts/refresh-panel-board.sh",
    "skills/hr-code-review/scripts/refresh-recommendations.mjs",
    refs,
  ]) {
    mkdirSync(dirname(join(work, path)), { recursive: true });
    cpSync(join(root, path), join(work, path), { recursive: true });
  }
  git(work, "add", "-A");
  git(work, "commit", "-q", "-m", "base");
  git(work, "push", "-q", "-u", "origin", "main");
  const other = join(dir, "other");
  git(dir, "clone", "-q", remote, other);
  git(other, "config", "user.name", "Maintainer");
  git(other, "config", "user.email", "maintainer@example.org");
  return { dir, work, other };
}

/** @param {string} work @param {number} bump @param {string} [date] */
function changeCatalog(work, bump, date = "2026-12-15") {
  const path = join(work, refs, "panel-recommendations.json");
  const catalog = JSON.parse(readFileSync(path, "utf8"));
  catalog.entries[0].efforts[0].fixed += bump;
  catalog.reviewed = date;
  catalog.entries[0].checked = date;
  writeFileSync(path, `${JSON.stringify(catalog, null, 2)}\n`);
}

/** @param {string} work @param {string} branch */
function publish(work, branch) {
  const output = join(work, "..", "output.txt");
  writeFileSync(output, "");
  const out = run(work, "bash", ["scripts/publish-panel-board.sh"], {
    BRANCH: branch,
    GITHUB_OUTPUT: output,
  });
  return { ...out, output: readFileSync(output, "utf8") };
}

test(
  "publish: pushes once, skips date-only reruns, and refuses foreign or multi-file commits",
  { skip },
  (t) => {
    const { work, other } = makeRepo(t);
    changeCatalog(work, 1);
    const first = publish(work, "board-refresh");
    assert.equal(first.code, 0, first.text);
    assert.match(first.output, /ready=true/);
    const tip = git(work, "ls-remote", "origin", "refs/heads/board-refresh").split(/\s/)[0];
    assert.equal(git(work, "log", "-1", "--format=%ae", "board-refresh"), BOT);

    git(work, "checkout", "-q", "main");
    changeCatalog(work, 1, "2026-12-22");
    const second = publish(work, "board-refresh");
    assert.equal(second.code, 0, second.text);
    assert.match(second.text, /nothing pushed/);
    assert.equal(git(work, "ls-remote", "origin", "refs/heads/board-refresh").split(/\s/)[0], tip);

    git(other, "fetch", "-q", "origin", "board-refresh");
    git(other, "checkout", "-q", "-b", "board-refresh", "origin/board-refresh");
    appendFileSync(join(other, refs, "panel-recommendations.md"), "\nMaintainer note.\n");
    git(other, "commit", "-q", "-am", "note");
    git(other, "push", "-q", "origin", "board-refresh");

    git(work, "checkout", "-q", "main");
    changeCatalog(work, 2, "2026-12-29");
    const refused = publish(work, "board-refresh");
    assert.equal(refused.code, 1, refused.text);
    assert.match(refused.output, /ready=false/);

    const script = readFileSync(join(root, "scripts", "publish-panel-board.sh"), "utf8");
    assert.match(script, /--force-with-lease=/);
    assert.doesNotMatch(script, /--force(?!-with-lease)/);
  },
);

test("refresh: restores catalog byte for byte when a fetch changes only dates", { skip }, (t) => {
  const { dir, work } = makeRepo(t);
  const spec = {
    version: 1,
    board: {
      url: "https://example.org/benchmark.json",
      task: "Find planted bugs: {plantedTotal} across two repositories, count fixed",
      noisePoints: 1.5,
      timeDefinition: "wall clock",
      costDefinition: "list-rate API price",
    },
    entries: [
      {
        id: "alpha-bug-hunt",
        profiles: ["balanced"],
        model: "alpha-1",
        boardModel: "Alpha 1",
        harness: "Alpha CLI",
        boardHarness: "Alpha CLI",
        route: "Alpha API",
        efforts: ["high"],
        limitations: "Synthetic benchmark",
        rationaleTail: "Start at high.",
      },
    ],
  };
  const board = {
    meta: { planted_total: 100, updated: "2026-12-01" },
    runs: [
      {
        model: "Alpha 1",
        harness: "Alpha CLI",
        effort: "high",
        n_runs: 5,
        fixed: 50,
        wall_min: 20,
        cost_usd: 10,
        cost_kind: "list",
        date: "2026-12-01",
        superseded: null,
      },
    ],
  };
  const saved = join(dir, "board.json");
  writeFileSync(saved, JSON.stringify(board));
  writeFileSync(
    join(work, refs, "panel-recommendations.sources.json"),
    `${JSON.stringify(spec, null, 2)}\n`,
  );
  const seeded = run(work, "bun", [
    "skills/hr-code-review/scripts/refresh-recommendations.mjs",
    "--fetch",
    "--board-file",
    saved,
    "--today",
    "2026-12-01",
  ]);
  assert.equal(seeded.code, 0, seeded.text);
  appendFileSync(join(work, refs, "panel-recommendations.md"), "\nUncommitted note.\n");
  const beforeCatalog = readFileSync(join(work, refs, "panel-recommendations.json"), "utf8");
  const beforeMd = readFileSync(join(work, refs, "panel-recommendations.md"), "utf8");
  const output = join(dir, "output.txt");
  writeFileSync(output, "");
  const out = run(work, "bash", ["scripts/refresh-panel-board.sh"], {
    PANEL_BOARD_FILE: saved,
    GITHUB_OUTPUT: output,
  });
  assert.equal(out.code, 0, out.text);
  assert.match(readFileSync(output, "utf8"), /changed=false/);
  assert.equal(readFileSync(join(work, refs, "panel-recommendations.json"), "utf8"), beforeCatalog);
  assert.equal(readFileSync(join(work, refs, "panel-recommendations.md"), "utf8"), beforeMd);
});
