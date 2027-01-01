import { expect, test as base } from "bun:test";
import { join } from "node:path";

// check-landing.py reads /proc, so it only runs on Linux.
const test = process.platform === "linux" ? base : base.skip;

// The Python suite takes over a second alone and has hit Bun's default limit of 5 s on a loaded machine.
test("check-landing.py passes its own unit tests", () => {
  const run = Bun.spawnSync(
    ["python3", "-I", "-B", join(import.meta.dir, "check-landing.test.py")],
    {
      stderr: "pipe",
      stdout: "pipe",
    },
  );
  expect(run.stderr.toString()).toMatch(/OK\s*$/);
  expect(run.exitCode).toBe(0);
}, 60_000);
