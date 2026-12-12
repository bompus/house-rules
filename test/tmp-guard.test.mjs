import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { scratch } from "./fixture.mjs";
import { GUARD_ROOT, PREFIX } from "./tmp-guard.mjs";

const ACTIVE = Boolean(process.versions.bun) && process.platform !== "win32";

test(
  "outside Bun on POSIX the guard stays inactive",
  { skip: ACTIVE && "the guard is active under Bun on POSIX" },
  () => {
    assert.equal(GUARD_ROOT, null);
  },
);

test(
  "under Bun on POSIX the run's temporary folder is the per-run guard folder",
  { skip: !ACTIVE && "the guard is off under Node or on Windows" },
  () => {
    assert.notEqual(GUARD_ROOT, null);
    assert.equal(tmpdir(), GUARD_ROOT);
    assert.match(tmpdir(), new RegExp(`${PREFIX}${process.pid}-[A-Za-z0-9]{6}$`));
    assert.equal(process.env.HOUSE_RULES_TEST_TMP, GUARD_ROOT);
  },
);

test(
  "a Bun test run canonicalizes a relative base and cleans up leaked files on exit",
  { skip: !ACTIVE && "the guard is off under Node or on Windows" },
  (t) => {
    const dir = scratch(t);
    const baseDir = join(dir, "base");
    mkdirSync(baseDir);
    const base = realpathSync(baseDir);
    const child = join(dir, "leak.test.mjs");
    writeFileSync(
      child,
      `import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
test("leaks a temp file inside the guard folder", () => {
  assert.equal(dirname(tmpdir()), ${JSON.stringify(base)});
  writeFileSync(join(tmpdir(), "leaked.txt"), "x");
});`,
    );
    /** @type {NodeJS.ProcessEnv} */
    const env = { ...process.env, HOUSE_RULES_TEST_TMP: relative(process.cwd(), base) };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, ["test", child], { env, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readdirSync(base), []);
  },
);
