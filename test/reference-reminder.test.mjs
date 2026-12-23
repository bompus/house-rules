import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { scratch } from "./fixture.mjs";

const script = join(import.meta.dirname, "..", "scripts", "reference-reminder.mjs");

/** @param {string} root */
function setup(root) {
  const references = join(root, "references");
  const state = join(root, "house-rules", "reference-reminder");
  mkdirSync(references);
  for (const name of ["implementation-economy.md", "repository-work.md"]) {
    writeFileSync(join(references, name), "");
  }
  /** @param {Record<string, unknown>} call */
  const hook = (call) => {
    const run = spawnSync(process.execPath, [script, "--references", references], {
      input: JSON.stringify({ session_id: "s1", ...call }),
      encoding: "utf8",
      env: { ...process.env, XDG_STATE_HOME: root },
    });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.additionalContext : "";
  };
  return { hook, state };
}
/** @param {string} file_path */
const edit = (file_path) => ({ tool_name: "Edit", tool_input: { file_path } });
/** @param {string} command */
const bash = (command) => ({ tool_name: "Bash", tool_input: { command } });

test("the first code edit of each session is reminded once", (t) => {
  const { hook } = setup(scratch(t));
  assert.equal(hook(edit("/x/notes.md")), "");
  assert.match(hook(edit("/x/a.ts")), /edit code .*implementation-economy\.md/);
  assert.equal(hook(edit("/x/b.ts")), "");
  assert.match(hook({ ...edit("/x/a.ts"), session_id: "s2" }), /edit code/);
});

test("opening a pull request has its own reminder, and other commands have none", (t) => {
  const { hook } = setup(scratch(t));
  for (const other of ["gh pr view 3", "gh pr create-file x", "echo 'then run gh pr create'"]) {
    assert.equal(hook(bash(other)), "");
  }
  assert.match(hook(bash("git push && gh pr create --fill")), /repository-work\.md/);
  const tool = { tool_name: "mcp__t3__pull_request_create", tool_input: {} };
  assert.equal(hook(tool), "");
  assert.match(hook({ ...tool, session_id: "s2" }), /repository-work\.md/);
  assert.match(hook({ ...bash("X=1 gh pr create"), session_id: "s3" }), /repository-work\.md/);
});

test("a reference that is not installed, a subagent and an unsafe session id get no reminder", (t) => {
  const { hook, state } = setup(scratch(t));
  assert.equal(hook({ tool_name: "Agent", tool_input: {} }), "");
  assert.equal(hook({ ...edit("/x/a.ts"), agent_id: "a1" }), "");
  assert.equal(hook({ ...edit("/x/a.ts"), session_id: "../s" }), "");
  assert.throws(() => readdirSync(state), /ENOENT/);
});

test("markers older than 30 days are removed", (t) => {
  const { hook, state } = setup(scratch(t));
  mkdirSync(state, { recursive: true });
  writeFileSync(join(state, "old.code"), "");
  utimesSync(join(state, "old.code"), new Date(0), new Date(0));
  hook(edit("/x/a.ts"));
  assert.deepEqual(readdirSync(state), ["s1.code"]);
});
