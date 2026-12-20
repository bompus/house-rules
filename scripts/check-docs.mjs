// Documentation number- and inventory-drift gate:
// Checks README.md and docs/configuration.md against canonical repo files:
//   - examples/person/house-rules.json (fresh-install skill count and modifiers)
//   - scripts/install-check-tools.sh (pinned ruff, shellcheck, shfmt versions)
//   - package.json, install.sh, install.ps1 (minimum Bun and Node.js versions)
//   - rules/modifiers/*.md and skills/*/SKILL.md (exact Modifiers and Skills tables)
//   - rules/core.md frontmatter references (Core reference sections in docs/configuration.md)
//   - evals/end-of-reply/README.md (historical 2026-10-11 replay counts in README.md)
// Usage: bun scripts/check-docs.mjs [--docs-only]
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const COUNT_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
];

/** @type {Record<string, string>} */
const CORE_REF_ALIASES = {
  "Visuals in issues, discussions and comments": "Visuals",
};

/** @param {string} s */
const escapeRe = (s) => s.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** @param {string} s */
const collapseWs = (s) => s.replaceAll(/\s+/g, " ");

/** @param {number} n */
export function countWord(n) {
  return COUNT_WORDS[n] ?? String(n);
}

/**
 * Extract a level-2 markdown section body up to the next level-2 heading.
 * @param {string} markdown
 * @param {string} heading
 * @returns {string | null}
 */
function extractSection(markdown, heading) {
  const re = new RegExp(`^## ${escapeRe(heading)}\\r?\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m");
  return markdown.match(re)?.[1] ?? null;
}

/**
 * Strip trailing `.0` version segments down to a display floor (e.g. `1.4.0` -> `1.4`, `1.4.1` -> `1.4.1`, `22.0.0` -> `22`).
 * @param {string} semver
 */
function displayMinVersion(semver) {
  const parts = semver.split(".");
  while (parts.length > 1 && parts.at(-1) === "0") {
    parts.pop();
  }
  return parts.join(".");
}

/**
 * Extract first-column names from every data row of a markdown table inside a section.
 * @param {string} section
 * @returns {string[]}
 */
function tableFirstColumnNames(section) {
  /** @type {string[]} */
  const names = [];
  let inTable = false;
  let sawSeparator = false;
  for (const rawLine of section.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("|")) {
      if (inTable) {
        break;
      }
      continue;
    }
    inTable = true;
    if (!sawSeparator) {
      if (/^\|\s*:?-{3,}/.test(line)) {
        sawSeparator = true;
      }
      continue;
    }
    const cell = (line.split("|")[1] ?? "").trim();
    if (cell) {
      names.push(cell.replace(/^`|`$/g, "").trim());
    }
  }
  return names;
}

/**
 * Match an exact phrase against whitespace-normalized text with strict numeric/version boundaries.
 * @param {string} text
 * @param {string} needle
 */
function matchesExact(text, needle) {
  const pattern = collapseWs(needle.trim())
    .split(" ")
    .map((part) => {
      const p = /^\d/.test(part) ? "(?<![\\d.])" : "";
      const s = /\d$/.test(part) ? "(?![\\d.])" : "";
      return `${p}${escapeRe(part)}${s}`;
    })
    .join("\\s+");
  return new RegExp(pattern).test(collapseWs(text));
}

/**
 * Parse a required regex group from text or throw a clear error.
 * @param {string} text
 * @param {RegExp} pattern
 * @param {string} label
 * @returns {string}
 */
function requireMatch(text, pattern, label) {
  const value = text.match(pattern)?.[1];
  if (!value) {
    throw new Error(`Could not parse ${label}`);
  }
  return value;
}

/**
 * Load canonical expected doc figures and inventories from repository files.
 * @param {string} rootDir
 */
export function loadExpectedDocs(rootDir) {
  const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"));
  const starter = JSON.parse(
    readFileSync(join(rootDir, "examples", "person", "house-rules.json"), "utf8"),
  );
  const installTools = readFileSync(join(rootDir, "scripts", "install-check-tools.sh"), "utf8");
  const installSh = readFileSync(join(rootDir, "install.sh"), "utf8");
  const installPs1 = readFileSync(join(rootDir, "install.ps1"), "utf8");
  const coreMd = readFileSync(join(rootDir, "rules", "core.md"), "utf8");
  const evalReadme = readFileSync(join(rootDir, "evals", "end-of-reply", "README.md"), "utf8");

  const freshSkills = Array.isArray(starter.skills?.include) ? starter.skills.include.length : -1;
  const freshModifiers = Array.isArray(starter.modifiers) ? starter.modifiers.length : -1;
  if (freshSkills < 0 || freshModifiers < 0) {
    throw new Error("examples/person/house-rules.json is missing modifiers or skills.include");
  }

  const tools = {
    ruff: requireMatch(installTools, /^ruff_version=([\d.]+)$/m, "ruff_version"),
    shellcheck: requireMatch(installTools, /^shellcheck_version=([\d.]+)$/m, "shellcheck_version"),
    shfmt: requireMatch(installTools, /^shfmt_version=([\d.]+)$/m, "shfmt_version"),
  };

  const pkgNodeMin = requireMatch(
    String(pkg.engines?.node ?? "").trim(),
    /^>=\s*(\d+(?:\.\d+){0,2})$/,
    "package.json engines.node",
  );
  const shBunMin = requireMatch(installSh, /newest bun ([\d.]+)/, "install.sh bun min");
  const shBunOverrideMin = requireMatch(
    installSh,
    /^\s*bun\*\)\s*min=([\d.]+)/m,
    "install.sh bun override min",
  );
  const shNodeMin = requireMatch(installSh, /newest node ([\d.]+)/, "install.sh node min");
  const shNodeOverrideMin = requireMatch(
    installSh,
    /^\s*\*\)\s*min=([\d.]+)/m,
    "install.sh node override min",
  );
  const psBunMin = requireMatch(
    installPs1,
    /Select-Newest 'bun' \(\[version\]'([\d.]+)'\)/,
    "install.ps1 bun min",
  );
  const psNodeMin = requireMatch(
    installPs1,
    /Select-Newest 'node' \(\[version\]'([\d.]+)'\)/,
    "install.ps1 node min",
  );
  const psOverrideMatch = installPs1.match(
    /-like 'bun\*'\)\s*\{\s*\[version\]'([\d.]+)'\s*\}\s*else\s*\{\s*\[version\]'([\d.]+)'\s*\}/,
  );
  if (!psOverrideMatch?.[1] || !psOverrideMatch[2]) {
    throw new Error("Could not parse install.ps1 HOUSE_RULES_RUNTIME override mins");
  }
  const psBunOverrideMin = psOverrideMatch[1];
  const psNodeOverrideMin = psOverrideMatch[2];

  const modifiers = readdirSync(join(rootDir, "rules", "modifiers"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.replace(/\.md$/, ""))
    .sort();

  const skills = readdirSync(join(rootDir, "skills"), { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(join(rootDir, "skills", entry.name, "SKILL.md")),
    )
    .map((entry) => entry.name)
    .sort();

  const frontmatter = requireMatch(
    coreMd,
    /^---\r?\n([\s\S]*?)\r?\n---/,
    "rules/core.md frontmatter",
  );
  const refLine = requireMatch(frontmatter, /^references:\s*(.+)$/m, "rules/core.md references");
  const coreRefLabels = refLine
    .split(",")
    .map((rel) => rel.trim())
    .filter(Boolean)
    .map((rel) => {
      const refText = readFileSync(join(rootDir, "rules", rel), "utf8");
      const heading = requireMatch(refText, /^## (.+)$/m, `${rel} heading`).trim();
      return CORE_REF_ALIASES[heading] ?? heading;
    })
    .sort();

  const resultsSection = extractSection(evalReadme, "Results with `--baseline`");
  if (resultsSection === null) {
    throw new Error("evals/end-of-reply/README.md is missing ## Results with `--baseline`");
  }
  const evalDate = requireMatch(resultsSection, /Run on (\d{4}-\d{2}-\d{2})/, "eval replay date");
  const evalRev = requireMatch(resultsSection, /against `([0-9a-f]+)`/, "eval replay revision");
  const evalClaude = requireMatch(
    resultsSection,
    /Claude Code ([\d.]+)/,
    "eval replay Claude Code version",
  );
  const evalScenarios = requireMatch(
    resultsSection,
    /all (\d+) scenarios/,
    "eval replay scenario count",
  );
  const evalRunsToken = requireMatch(
    resultsSection,
    /all \d+ scenarios,\s+([a-z0-9]+)\s+runs per scenario/i,
    "eval replay runs per scenario",
  ).toLowerCase();
  const evalRunsCount = COUNT_WORDS.indexOf(evalRunsToken);
  const evalRunsNum = evalRunsCount !== -1 ? evalRunsCount : Number(evalRunsToken);
  const evalTotal = requireMatch(resultsSection, /count of (\d+)/, "eval replay total replies");
  if (!Number.isInteger(evalRunsNum) || evalRunsNum <= 0) {
    throw new Error(`Could not parse numeric eval replay runs per scenario: ${evalRunsToken}`);
  }
  if (Number(evalScenarios) * evalRunsNum !== Number(evalTotal)) {
    throw new Error(
      `eval replay total (${evalTotal}) disagrees with ${evalScenarios} scenarios * ${evalRunsNum} runs`,
    );
  }

  /** @param {string} model */
  const parseScoreRow = (model) => {
    const m = resultsSection.match(
      new RegExp(
        `^\\|\\s*${escapeRe(model)}\\s*\\|\\s*(\\d+)/(\\d+)\\s*\\|\\s*(\\d+)/(\\d+)\\s*\\|\\s*(\\d+)/(\\d+)\\s*\\|$`,
        "m",
      ),
    );
    if (!m?.[1] || !m[2] || !m[3] || !m[4] || !m[5] || !m[6]) {
      throw new Error(`Could not parse ${model} row in evals/end-of-reply/README.md`);
    }
    if (m[2] !== evalTotal || m[4] !== evalTotal || m[6] !== evalTotal) {
      throw new Error(
        `${model} row denominators (${m[2]}, ${m[4]}, ${m[6]}) do not match count of ${evalTotal}`,
      );
    }
    return {
      rules: m[1],
      oneSentence: m[3],
      noRules: m[5],
      total: m[2],
    };
  };

  return {
    freshSkills,
    freshSkillsWord: countWord(freshSkills),
    freshModifiers,
    tools,
    runtime: {
      pkgNodeMin,
      shBunMin,
      shBunOverrideMin,
      shNodeMin,
      shNodeOverrideMin,
      psBunMin,
      psBunOverrideMin,
      psNodeMin,
      psNodeOverrideMin,
      bunDisplayMin: displayMinVersion(shBunMin),
      nodeDisplayMin: displayMinVersion(shNodeMin),
    },
    modifiers,
    skills,
    coreRefLabels,
    evalReplay: {
      date: evalDate,
      rev: evalRev,
      claude: evalClaude,
      scenarios: evalScenarios,
      runsWord: countWord(evalRunsNum),
      runsCount: evalRunsNum,
      total: evalTotal,
      opus: parseScoreRow("Opus 5.5"),
      sonnet: parseScoreRow("Sonnet 5.5"),
    },
  };
}

/**
 * Verify README.md and docs/configuration.md claims against canonical repository sources.
 * @param {{ rootDir: string, readmeText?: string, configDocText?: string }} opts
 * @returns {string[]}
 */
export function checkDocNumbers({ rootDir, readmeText, configDocText }) {
  const exp = loadExpectedDocs(rootDir);
  const readme = readmeText ?? readFileSync(join(rootDir, "README.md"), "utf8");
  const configDoc =
    configDocText ?? readFileSync(join(rootDir, "docs", "configuration.md"), "utf8");
  /** @type {string[]} */
  const errors = [];

  /**
   * @param {string} label
   * @param {string} text
   * @param {string} phrase
   */
  const expectPhrase = (label, text, phrase) => {
    if (!matchesExact(text, phrase)) {
      errors.push(`${label}: expected ${JSON.stringify(phrase)}`);
    }
  };

  // --- Runtime minimum agreement across installers and package.json ---
  const bunMins = [
    ["install.sh newest", exp.runtime.shBunMin],
    ["install.sh HOUSE_RULES_RUNTIME", exp.runtime.shBunOverrideMin],
    ["install.ps1 Select-Newest", exp.runtime.psBunMin],
    ["install.ps1 HOUSE_RULES_RUNTIME", exp.runtime.psBunOverrideMin],
  ];
  if (new Set(bunMins.map(([, v]) => v)).size > 1) {
    errors.push(
      `installers disagree on minimum Bun version: ${bunMins.map(([k, v]) => `${k}=${v}`).join(", ")}`,
    );
  }
  const nodeMins = [
    ["install.sh newest", exp.runtime.shNodeMin],
    ["install.sh HOUSE_RULES_RUNTIME", exp.runtime.shNodeOverrideMin],
    ["install.ps1 Select-Newest", exp.runtime.psNodeMin],
    ["install.ps1 HOUSE_RULES_RUNTIME", exp.runtime.psNodeOverrideMin],
  ];
  if (new Set(nodeMins.map(([, v]) => v)).size > 1) {
    errors.push(
      `installers disagree on minimum Node.js version: ${nodeMins.map(([k, v]) => `${k}=${v}`).join(", ")}`,
    );
  }
  const bunMin = exp.runtime.bunDisplayMin;
  const nodeMin = exp.runtime.nodeDisplayMin;
  if (displayMinVersion(exp.runtime.pkgNodeMin) !== nodeMin) {
    errors.push(
      `package.json engines.node (>=${exp.runtime.pkgNodeMin}) disagrees with installer Node.js minimum (${exp.runtime.shNodeMin})`,
    );
  }

  // --- Fresh-install starter config counts ---
  if (exp.freshModifiers !== 0) {
    errors.push(
      `examples/person/house-rules.json has ${exp.freshModifiers} modifiers; docs state modifiers start off`,
    );
  }
  expectPhrase(
    "README.md lead fresh-install skill count",
    readme,
    `Fresh installs select ${exp.freshSkillsWord} skills`,
  );
  expectPhrase("README.md lead modifiers-off claim", readme, "Modifiers start off.");
  expectPhrase(
    "README.md overview alt text fresh-install count",
    readme,
    `core rules on, modifiers off, ${exp.freshSkillsWord} skills.`,
  );
  expectPhrase(
    "README.md quick-start fresh-install count",
    readme,
    `The fresh config selects the ${exp.freshSkillsWord} skills named above and no modifiers.`,
  );
  expectPhrase(
    "docs/configuration.md fresh-install count",
    configDoc,
    `Fresh installers copy the sample config with ${exp.freshSkillsWord} skills and no modifiers.`,
  );

  // --- Runtime minimum versions in docs ---
  expectPhrase(
    "README.md quick-start runtime requirements",
    readme,
    `[Bun](https://bun.sh) ${bunMin} or newer or Node.js ${nodeMin} or newer.`,
  );
  expectPhrase("README.md installer Bun minimum", readme, `newest Bun ${bunMin} or newer`);
  expectPhrase(
    "README.md installer Node.js minimum",
    readme,
    `newest Node.js ${nodeMin} or newer.`,
  );
  expectPhrase(
    "README.md npm Node minimum",
    readme,
    `Node ${nodeMin}+ remains supported for npm consumers.`,
  );
  expectPhrase(
    "docs/configuration.md CLI Node minimum",
    configDoc,
    `Node ${nodeMin}+ supports the same interface.`,
  );
  expectPhrase(
    "docs/configuration.md setup Node minimum",
    configDoc,
    `Node ${nodeMin}+ supports the same command.`,
  );

  // --- Pinned check-tool versions ---
  expectPhrase(
    "README.md development check tool versions",
    readme,
    `Ruff ${exp.tools.ruff}, shellcheck ${exp.tools.shellcheck} and shfmt ${exp.tools.shfmt} come from your`,
  );

  // --- Exact 1-to-1 Modifiers and Skills tables ---
  /**
   * @param {string} sectionName
   * @param {string[]} expectedNames
   */
  const checkTableExact = (sectionName, expectedNames) => {
    const section = extractSection(readme, sectionName);
    if (section === null) {
      errors.push(`README.md: missing ## ${sectionName} section`);
      return;
    }
    const found = tableFirstColumnNames(section);
    const seen = new Set();
    /** @type {string[]} */
    const duplicates = [];
    for (const name of found) {
      if (seen.has(name)) {
        duplicates.push(name);
      } else {
        seen.add(name);
      }
    }
    const expectedSet = new Set(expectedNames);
    const missing = expectedNames.filter((name) => !seen.has(name));
    const extra = [...seen].filter((name) => !expectedSet.has(name)).sort();
    if (duplicates.length > 0) {
      errors.push(`README.md ## ${sectionName} duplicate rows: ${duplicates.join(", ")}`);
    }
    if (missing.length > 0) {
      errors.push(`README.md ## ${sectionName} missing rows: ${missing.join(", ")}`);
    }
    if (extra.length > 0) {
      errors.push(`README.md ## ${sectionName} stale rows: ${extra.join(", ")}`);
    }
  };
  checkTableExact("Modifiers", exp.modifiers);
  checkTableExact("Skills", exp.skills);

  // --- Core reference sections listed in docs/configuration.md ---
  const refSection = extractSection(configDoc, "Reference output");
  if (refSection === null) {
    errors.push("docs/configuration.md: missing ## Reference output section");
  } else {
    const listMatch = collapseWs(refSection).match(
      /Core ([^;]+?) always contribute their references/,
    );
    if (!listMatch?.[1]) {
      errors.push(
        "docs/configuration.md ## Reference output: missing 'Core ... always contribute their references' list",
      );
    } else {
      const parts = listMatch[1]
        .split(/,\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      const tail = parts.pop();
      if (tail) {
        const splitAt = tail.lastIndexOf(" and ");
        if (splitAt !== -1) {
          parts.push(tail.slice(0, splitAt).trim(), tail.slice(splitAt + 5).trim());
        } else {
          parts.push(tail);
        }
      }
      const listed = parts.filter(Boolean).sort();
      const listedSet = new Set(listed);
      const expectedSet = new Set(exp.coreRefLabels);
      const missingRefs = exp.coreRefLabels.filter((r) => !listedSet.has(r));
      const extraRefs = listed.filter((r) => !expectedSet.has(r));
      if (missingRefs.length > 0) {
        errors.push(`docs/configuration.md core references missing: ${missingRefs.join(", ")}`);
      }
      if (extraRefs.length > 0) {
        errors.push(`docs/configuration.md core references stale: ${extraRefs.join(", ")}`);
      }
    }
  }

  // --- Historical end-of-reply eval replay numbers ---
  const evalSection = extractSection(readme, "Checking the rules against your models");
  if (evalSection === null) {
    errors.push("README.md: missing ## Checking the rules against your models section");
  } else {
    const r = exp.evalReplay;
    const capRunsWord = r.runsWord.charAt(0).toUpperCase() + r.runsWord.slice(1);
    expectPhrase(
      "README.md eval replay metadata",
      evalSection,
      `A ${r.date} replay covered its ${r.scenarios} scenarios, ${r.runsWord} runs each, on Claude Code ${r.claude} only, at revision \`${r.rev}\``,
    );
    expectPhrase(
      "README.md eval replay sample-size caveat",
      evalSection,
      `${capRunsWord} runs per scenario is a small sample`,
    );
    expectPhrase(
      "README.md eval replay rules scores",
      evalSection,
      `The rules scored ${r.opus.rules} of ${r.total} replies with Opus 5.5 and ${r.sonnet.rules} of ${r.total} with Sonnet 5.5.`,
    );
    expectPhrase(
      "README.md eval replay control scores",
      evalSection,
      `A one-sentence instruction scored ${r.opus.oneSentence} and ${r.sonnet.oneSentence}, and no rules scored ${r.opus.noRules} and ${r.sonnet.noRules}.`,
    );
  }

  return errors;
}

function main() {
  const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  for (const arg of args) {
    if (arg !== "--docs-only") {
      console.error(`unknown argument: ${arg}. Usage: bun scripts/check-docs.mjs [--docs-only]`);
      process.exit(1);
    }
  }
  const errors = checkDocNumbers({ rootDir });
  if (errors.length > 0) {
    console.error(`Documentation drift detected:\n  - ${errors.join("\n  - ")}`);
    process.exit(1);
  }
  console.log("README.md and docs/configuration.md match canonical repository sources");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
