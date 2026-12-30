import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { POSIX_ONLY, removeDir, run } from "./acp-client-harness.mjs";

test("idle deadline cancels and reaps a silent adapter", () => {
  const r = run({ silent: true }, ["--idle-min", "0.01"]);
  assert.equal(r.code, 124, r.error);
  assert.match(r.error, /IDLE TIMEOUT/);
});
test("idle deadline also covers an adapter that never answers initialize", () => {
  const privateTmp = mkdtempSync(join(tmpdir(), "acp-deaf-tmp-"));
  try {
    const r = run({ deaf: true, env: { TMPDIR: privateTmp, TEMP: privateTmp, TMP: privateTmp } }, [
      "--idle-min",
      "0.01",
    ]);
    assert.equal(r.code, 124, r.error);
    assert.match(r.error, /IDLE TIMEOUT/);
    assert.deepEqual(
      readdirSync(privateTmp),
      [],
      "private folder is removed after killing a deaf server",
    );
  } finally {
    removeDir(privateTmp);
  }
});
test("a deadline stays exit 124 when the adapter honors the cancel", () => {
  const r = run({ silent: true, honorCancel: true }, ["--idle-min", "0.01"]);
  assert.equal(r.code, 124, r.error);
  assert.match(r.error, /IDLE TIMEOUT/);
});
test("streaming activity renews idle deadline", () => {
  const r = run({ chatty: true }, ["--idle-min", "0.02"]);
  assert.equal(r.code, 0, r.error);
  assert.match(r.text, /VERDICT:/);
});
test(
  "hard deadline stops a streaming adapter independently of idle activity",
  { timeout: 75000 },
  () => {
    const r = run({ hard: true }, ["--timeout-min", "0.05", "--idle-min", "5"]);
    assert.equal(r.code, 124, r.error);
    assert.match(r.error, /HARD TIMEOUT/);
  },
);
test("a server that exits before answering ends the run at once", () => {
  const r = run({ dieOnNew: true });
  assert.equal(r.code, 1);
  assert.match(r.error, /FATAL: ACP server exited/);
});
test("a server executable that is not there is refused before anything starts", () => {
  const r = run({ serverNotFound: true });
  assert.equal(r.code, 2);
  assert.match(r.error, /not a regular executable/);
  assert.match(r.error, /FATAL: /);
});
test(
  "a server that exits while a helper still holds its pipes ends the run within seconds",
  POSIX_ONLY,
  () => {
    const started = Date.now();
    const r = run({ helperExit: true });
    assert.equal(r.code, 1, r.error);
    assert.match(r.error, /ACP server exited/);
    assert.ok(Date.now() - started < 10000);
  },
);

test("output after the answer is written is not read and does not change the outcome", () => {
  const r = run({ afterReply: true, linger: false });
  assert.equal(r.code, 0, r.error);
  assert.match(r.text, /VERDICT/);
  assert.ok(r.text.length < 10000);
});
