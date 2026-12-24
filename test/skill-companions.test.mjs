import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const skills = join(import.meta.dirname, "..", "skills");
const names = readdirSync(skills).filter((name) => name.startsWith("hr-"));
/** @param {string} name */
const body = (name) => readFileSync(join(skills, name, "SKILL.md"), "utf8");

test("hr-design-exploration names every interface skill before it draws", () => {
  const [, section = ""] = body("hr-design-exploration").split(
    /^## (?:Load the companion skills|Establish the comparison)$/m,
  );
  // hr-better-interface reviews through the others and runs only when the user asks.
  const companions = names.filter(
    (name) => name.startsWith("hr-better-") && name !== "hr-better-interface",
  );
  assert.ok(companions.length >= 5);
  assert.deepEqual(
    companions.filter((name) => !section.includes(`\`${name}\``)),
    [],
  );
});

test("every hr- skill that a skill names in backticks exists", () => {
  const missing = names.flatMap((name) =>
    [...body(name).matchAll(/`(hr-[a-z0-9-]*[a-z0-9])`/g)]
      .map(([, named = ""]) => named)
      .filter((named) => !names.includes(named))
      .map((named) => `${name} names ${named}`),
  );
  assert.deepEqual(missing, []);
});
