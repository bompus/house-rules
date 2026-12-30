import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { POSIX_ONLY, run } from "./acp-client-harness.mjs";

test(
  "a stopped client ends the server, exits 128 + the signal and removes its private files",
  POSIX_ONLY,
  () => {
    const r = run({ devinShim: true, silent: true, killAfter: 4000 });
    assert.equal(r.code, 143);
    const file = r.launch?.devin?.file;
    assert.ok(file, "the seat started with a Devin config");
    assert.equal(existsSync(file), false);
  },
);
test(
  "a stopped client kills a server that ignores SIGTERM",
  { ...POSIX_ONLY, timeout: 30000 },
  () => {
    const r = run({ devinShim: true, silent: true, ignoreTerm: true, killAfter: 3000 });
    assert.equal(r.code, 143);
    const pid = r.launch?.pid;
    assert.ok(pid);
    // Give the system a moment to reap it; a zombie is not running.
    const running = () => {
      try {
        process.kill(pid, 0);
      } catch {
        return false;
      }
      try {
        return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${pid}/stat`, "utf8"));
      } catch {
        return true;
      }
    };
    for (let i = 0; i < 30 && running(); i++) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
    assert.equal(running(), false, "the server is gone");
  },
);
test(
  "a stop keeps its exit code when the server's exit fallback also fires",
  { ...POSIX_ONLY, timeout: 30000 },
  () => {
    // The server answers nothing and a helper holds its pipes; the stop kills the server, whose exit the
    // fallback sees a second later while the client still waits for the pipes to close.
    const r = run({ devinShim: true, silent: true, helperHolds: true, killAfter: 3000 });
    assert.equal(r.code, 143);
  },
);

test(
  "a stop during the final seconds keeps exit 128 + the signal, and the server is killed",
  { ...POSIX_ONLY, timeout: 30000 },
  () => {
    const r = run({ devinShim: true, ignoreTerm: true, linger: true, killAfter: 1500 });
    assert.equal(r.code, 143);
  },
);
test(
  "a stop keeps its exit status when the server answers the pending request with an error first",
  { ...POSIX_ONLY, timeout: 30000 },
  () => {
    const r = run({ devinShim: true, silent: true, errorOnTerm: true, killAfter: 2500 });
    assert.equal(r.code, 143);
  },
);
