// Preloaded by `bun test` (bunfig.toml): puts each run's temporary files (`os.tmpdir()` and
// `HOUSE_RULES_TEST_TMP`) in one per-run folder and removes it when the run ends.
// Active only under Bun on Linux and macOS; `node --test` imports this file without side effects.
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const PREFIX = "house-rules-test-";

/** The run's temporary folder, or null when the guard is inactive. */
export const GUARD_ROOT = await (async () => {
  if (!process.versions.bun || process.platform === "win32") {
    return null;
  }
  const base = realpathSync(process.env.HOUSE_RULES_TEST_TMP || tmpdir());
  const root = mkdtempSync(join(base, `${PREFIX}${process.pid}-`));
  process.env.TMPDIR = root;
  process.env.HOUSE_RULES_TEST_TMP = root;
  const finish = () => {
    try {
      rmSync(root, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup on exit.
    }
  };
  process.on("exit", finish);
  for (const [signal, code] of /** @type {const} */ ([
    ["SIGINT", 130],
    ["SIGTERM", 143],
  ])) {
    process.on(signal, () => {
      finish();
      process.exit(code);
    });
  }
  const { afterAll, beforeEach } = await import("bun:test");
  afterAll(finish);
  beforeEach(() => mkdirSync(root, { recursive: true, mode: 0o700 }));
  return root;
})();
