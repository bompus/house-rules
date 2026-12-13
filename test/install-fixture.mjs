import assert from "node:assert/strict";
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

/** @param {string} checkout */
export function copyCheckout(checkout) {
  cpSync(join(import.meta.dirname, ".."), checkout, {
    recursive: true,
    filter: (src) => ![".git", "node_modules"].includes(basename(src)),
  });
}

/**
 * @param {string} home
 * @param {(env: Record<string, string>) => import("node:child_process").SpawnSyncReturns<string>} run
 */
export function installAndReconfigure(home, run) {
  const checkout = join(home, "house-rules");
  copyCheckout(checkout);
  const env = { HOUSE_RULES_DIR: checkout, HOUSE_RULES_RUNTIME: process.execPath };
  const install = () => run(env);
  const config = join(home, ".config", "house-rules");

  const first = install();
  assert.equal(first.status, 0, first.stderr);
  assert.ok(existsSync(join(config, "house-rules.json")));
  assert.ok(existsSync(join(config, "rules.md")));
  assert.ok(readdirSync(join(config, "composed-skills")).length > 0);
  assert.match(first.stdout, /@~\/\.config\/house-rules\/rules\.md/);
  assert.equal(
    JSON.parse(readFileSync(join(config, "house-rules.json"), "utf8")).skills.include.length,
    8,
  );
  assert.equal(existsSync(join(config, "composed-skills", "hr-handoff")), false);
  const existing = JSON.stringify({
    modifiers: ["no-attribution", "release-batching"],
    skills: { exclude: ["hr-read-reddit"] },
    custom: "keep",
  });
  writeFileSync(join(config, "house-rules.json"), existing);

  const second = install();
  assert.equal(second.status, 0, second.stderr);
  assert.equal(readFileSync(join(config, "house-rules.json"), "utf8"), existing);
  assert.match(
    readFileSync(join(config, "rules.md"), "utf8"),
    /house-rules-references\/release-batching.md/,
  );
  assert.match(
    readFileSync(join(config, "house-rules-references", "release-batching.md"), "utf8"),
    /Every release's notes must/,
  );
  const referenceManifest = readFileSync(
    join(config, "house-rules-references", "manifest.json"),
    "utf8",
  );
  assert.equal(existsSync(join(config, "composed-skills", "hr-handoff", "SKILL.md")), true);
  assert.equal(existsSync(join(config, "composed-skills", "hr-read-reddit")), false);
  const kept = readdirSync(config).filter((f) => f.startsWith("composed-skills.previous-"));
  assert.equal(kept.length, 1);
  assert.ok(readdirSync(join(config, "composed-skills")).length > 0);
  return { config, existing, referenceManifest, install };
}
