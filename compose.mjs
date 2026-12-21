#!/usr/bin/env node
// Composes rules and skills into explicit output paths; config commands manage selections.
//   bun compose.mjs --config <path> [--out <file>] [--skills-out <dir>]
//   bun compose.mjs --config <path> --sizes
//   bun compose.mjs config help
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { composeConfiguration, configurationPath, modifierList } from "./composition.mjs";
import { configCommand } from "./config.mjs";
import { setupCommand } from "./setup.mjs";
import { checkOutputPath, planReferenceOutput, writeReferenceOutput } from "./rule-references.mjs";
export {
  compose,
  composeConfiguration,
  configurationPath,
  loadFragments,
  modifierList,
  parseFragment,
  skillSources,
  splitSections,
} from "./composition.mjs";
const BASE = dirname(fileURLToPath(import.meta.url));
const NOTICES = ["LICENSE", "THIRD_PARTY_NOTICES.md"];

const bytes = (/** @type {string} */ text) => Buffer.byteLength(text, "utf8");

/**
 * One tab-separated line per part of the composed output, in output order: bytes, kind, name.
 * Kinds are preamble, section, core (a section marked core, again), subtotal (core sections, other sections, core prefix: the preamble, the core sections and the blank lines between them),
 * reference (a file in the references directory) and total (the rules file).
 * The sections are the ones the composer built, not a second split of the joined text.
 * @param {{ preamble: string, sections: { heading: string, text: string, core?: boolean }[] }} parts
 * @param {string} rules
 * @param {Map<string, string>} references
 */
export function sizeListing(parts, rules, references) {
  const coreSections = parts.sections.filter((s) => s.core);
  const otherSections = parts.sections.filter((s) => !s.core);
  const total = (/** @type {{ text: string }[]} */ list) =>
    list.reduce((n, s) => n + bytes(s.text), 0);
  const lines = [
    [bytes(parts.preamble), "preamble", ""],
    ...parts.sections.map((s) => [bytes(s.text), "section", s.heading]),
    ...coreSections.map((s) => [bytes(s.text), "core", s.heading]),
    [total(coreSections), "subtotal", "core sections"],
    [total(otherSections), "subtotal", "other sections"],
    // With coreFirst this is the front of the written rules: the preamble, the core sections and the blank lines between.
    [
      bytes([parts.preamble, ...coreSections.map((s) => s.text)].filter(Boolean).join("\n\n")),
      "subtotal",
      "core prefix",
    ],
    ...[...references].map(([name, text]) => [bytes(text), "reference", name]),
    [bytes(rules), "total", "rules"],
  ];
  return lines.map((line) => `${line.join("\t")}\n`).join("");
}

/** @param {string[]} argv */
function main(argv) {
  if (argv[0] === "setup") {
    return setupCommand(argv.slice(1));
  }
  if (argv[0] === "config") {
    return configCommand(argv.slice(1));
  }
  const { values } = parseArgs({
    args: argv,
    options: {
      config: { type: "string" },
      out: { type: "string" },
      "skills-out": { type: "string" },
      "references-out": { type: "string" },
      list: { type: "boolean" },
      sizes: { type: "boolean" },
    },
  });
  if (values.sizes && values.list) {
    throw new Error("--sizes and --list are separate listings; use one");
  }
  if (values.list) {
    for (const m of modifierList()) {
      console.log(`${m.name}: ${m.description ?? ""}`);
    }
    return;
  }
  if (values.sizes && (values.out || values["skills-out"] || values["references-out"])) {
    throw new Error(
      "--sizes writes nothing; do not combine it with --out, --skills-out or --references-out",
    );
  }
  const configPath = configurationPath(values.config);
  let config;
  try {
    config = JSON.parse(readFileSync(configPath, "utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      throw error;
    }
    throw new Error(`${configPath} is not valid JSON (${error.message}); fix it or move it aside`, {
      cause: error,
    });
  }
  if (values.sizes) {
    // The sizes of what a run with --out writes: reference pointers in the rules, procedures in references.
    const sized = composeConfiguration(config, dirname(configPath), {
      referencesDirectory: "house-rules-references",
    });
    for (const warning of sized.warnings) {
      console.error(`warning: ${warning}`);
    }
    process.stdout.write(sizeListing(sized.parts, sized.rules, sized.references));
    return;
  }
  const { out, "skills-out": skillsOut, "references-out": explicitReferences } = values;
  if (explicitReferences && !out) {
    throw new Error("--references-out requires --out");
  }
  const referencesOut = out
    ? resolve(explicitReferences ?? join(dirname(resolve(out)), "house-rules-references"))
    : null;
  const { fragments, rules, skills, warnings, references } = composeConfiguration(
    config,
    dirname(configPath),
    out && referencesOut
      ? { referencesDirectory: relative(dirname(resolve(out)), referencesOut) || "." }
      : {},
  );
  for (const warning of warnings) {
    console.error(`warning: ${warning}`);
  }
  /** @type {{ path: string, directory: boolean }[]} */
  const paths = [];
  if (out) {
    paths.push({ path: resolve(out), directory: false });
  }
  if (skillsOut) {
    paths.push({ path: resolve(skillsOut), directory: true });
  }
  if (referencesOut) {
    paths.push({ path: referencesOut, directory: true });
  }
  for (const { path, directory } of paths) {
    checkOutputPath(path, directory);
  }
  for (const a of paths) {
    for (const b of paths) {
      if (a === b) {
        continue;
      }
      const rel = relative(a.path, b.path);
      if (
        !rel ||
        (rel !== ".." &&
          !rel.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) &&
          !isAbsolute(rel))
      ) {
        throw new Error("Output paths must not overlap");
      }
    }
  }
  // Composition errors and a non-empty --skills-out stop the run before anything is written.
  if (skillsOut && existsSync(skillsOut) && readdirSync(skillsOut).length) {
    throw new Error(`--skills-out ${skillsOut} must be empty or absent`);
  }
  const referenceWrites =
    references.size && referencesOut ? planReferenceOutput(referencesOut, references) : [];
  writeReferenceOutput(referenceWrites);
  if (out) {
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(out, rules);
  } else {
    process.stdout.write(rules);
  }
  if (skillsOut) {
    // Skill tests and Python bytecode caches stay in the source checkout; hosts get only what the skill uses.
    for (const [name, from] of skills) {
      cpSync(from, join(skillsOut, name), {
        recursive: true,
        filter: (src) =>
          src === from || (src !== join(from, "test") && basename(src) !== "__pycache__"),
      });
    }
    for (const f of NOTICES) {
      cpSync(join(BASE, f), join(skillsOut, f));
    }
  }
  console.error(
    `composed ${rules.split("\n").length} lines of rules from ${fragments.length} optional or personal rule file(s)${skillsOut ? ` and ${skills.size} skill(s)` : ""}`,
  );
}

if (
  process.argv[1] &&
  realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
) {
  try {
    await main(process.argv.slice(2));
  } catch (e) {
    const failure = /** @type {Error & { exitCode?: number }} */ (e);
    console.error(`house-rules: ${failure.message}`);
    process.exit(failure.exitCode ?? 1);
  }
}
