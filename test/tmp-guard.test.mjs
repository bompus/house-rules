import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { scratch } from "./fixture.mjs";
import { GUARD_ROOT, PREFIX } from "./tmp-guard.mjs";

const SKIP = GUARD_ROOT === null && "the guard is off under Node or on Windows";

test(
  "outside Bun on POSIX the guard stays inactive",
  { skip: GUARD_ROOT !== null && "the guard is active under Bun on POSIX" },
  () => {
    assert.equal(GUARD_ROOT, null);
  },
);

test(
  "under Bun on POSIX the run's temporary folder is the per-run guard folder",
  { skip: SKIP },
  () => {
    assert.equal(tmpdir(), GUARD_ROOT);
    assert.match(tmpdir(), new RegExp(`${PREFIX}${process.pid}-[A-Za-z0-9]{6}$`));
    assert.equal(process.env.HOUSE_RULES_TEST_TMP, GUARD_ROOT);
  },
);

test("a Bun test run cleans up files leaked into tmpdir when it exits", { skip: SKIP }, (t) => {
  const dir = scratch(t);
  const base = join(dir, "base");
  mkdirSync(base);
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
  const env = { ...process.env, HOUSE_RULES_TEST_TMP: base };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ["test", child], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(base), []);
});
