// Checks five guidance-text rules: prose-block length ceilings across rules and skills (to catch
// stacked additions that should be rewritten in place), dated wording outside explicit logs,
// changelog phrasing in rules and skills, performance figures in microseconds, and the search goal that
// delegated reviewers share with hr-code-review.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// A prose block (blank-line separated, outside fences) longer than this reads as several additions
// stacked where one rewrite belonged. Headings, tables and list blocks carry their length.
const BLOCK_CEILING = 900;
// Existing longer blocks grandfathered per file. Split any new long block rather than adding one here.
/** @type {Record<string, number>} */
const FILE_CEILINGS = {
  "rules/core.md": 1460,
  "rules/modifiers/coded-offers.md": 1090,
  "rules/modifiers/effort-estimates.md": 910,
  "rules/references/multi-agent.md": 950,
  "skills/hr-code-review/SKILL.md": 1650,
  "skills/hr-diagnosing-bugs/SKILL.md": 910,
  "skills/hr-benchmarking/references/tools.md": 1450,
  "skills/hr-benchmarking/SKILL.md": 1150,
  "skills/hr-pr-followup/references/review-helpers.md": 1150,
  "skills/hr-agent-guidance-audit/SKILL.md": 1010,
};
// Logs keep their dates: findings and sources ledgers, archives, and these records.
const DATED_LOGS = [
  /\/references\/(?:findings|sources)\.md$/,
  /\/archive\//,
  /^skills\/hr-sqlite\/references\/(?:evidence|tool-decisions)\.md$/,
];
const ISO_DATE = /\b20\d\d-[01]\d-[0-3]\d\b/;
// Wording that records when behavior changed. Guidance rewrites a rule in place; a release-note block
// appended to it goes stale and spends the reader's context on history.
const CHANGELOG_PHRASES = [
  /\bbehaviou?r since\b/i,
  /(?<![-\w])since (?:(?:version|release) )?v?\d+\.\d+/i,
  /(?<![-\w])since (?:20\d\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d)/i,
  /(?<![-\w])since (?:[\w.-]+ ){1,3}v\d+(?:\.\d+)*/i,
  /\bfrom (?:[\w.-]+ ){1,3}v\d+(?:\.\d+)+/i,
  /\b(?:new|added|changed|fixed|removed|introduced|deprecated) in (?:[\w.-]+ ){0,3}(?:v?\d+\.\d+|20\d\d)/i,
  /\bas of (?:v?\d+\.\d+|20\d\d)/i,
];
// Existing matches, as `path: matched wording`, one entry per occurrence. The list may only shrink: the
// test fails on a match that is not listed and on a listed entry that no longer matches. Rewrite new
// text; do not add to this list.
/** @type {string[]} */
const CHANGELOG_BASELINE = [
  // A tool's 2.0 release changed how commands run; the sentence tells which version to check.
  "skills/hr-benchmarking/references/tools.md: Since 2.0",
];

/** @param {string} file the path as the repository writes it, with `/` on every platform */
const repoPath = (file) => relative(root, file).replaceAll("\\", "/");

/** @param {string} dir @returns {string[]} */
const markdownFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.name === "node_modules") {
      return [];
    }
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith(".md") ? [path] : [];
  });

/** @param {string} text @returns {{ line: number, chars: number }[]} the prose blocks over the ceiling */
function longBlocks(text, ceiling = BLOCK_CEILING) {
  const lines = text.split("\n");
  let i = 0;
  if (lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    i = end === -1 ? 0 : end + 1;
  }
  /** @type {{ line: number, chars: number }[]} */
  const found = [];
  let fenced = false;
  /** @type {string[]} */
  let block = [];
  let start = 0;
  const flush = () => {
    const body = block.join("\n").trim();
    block = [];
    if (body && !/^(#|\||[-*]\s|\d+\.\s)/.test(body) && body.length > ceiling) {
      found.push({ line: start, chars: body.length });
    }
  };
  for (; i < lines.length; i++) {
    const text = (lines[i] ?? "").trim();
    if (text.startsWith("```")) {
      flush();
      fenced = !fenced;
    } else if (!fenced && text === "") {
      flush();
    } else if (!fenced) {
      if (block.length === 0) {
        start = i + 1;
      }
      block.push(lines[i] ?? "");
    }
  }
  flush();
  return found;
}

/** @param {string} text @returns {number[]} the lines that carry an ISO date outside code and link targets */
function datedLines(text) {
  let fenced = false;
  /** @type {number[]} */
  const found = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
    } else if (
      !fenced &&
      ISO_DATE.test(line.replaceAll(/`[^`]*`/g, "").replaceAll(/\]\([^)]*\)/g, "]"))
    ) {
      found.push(i + 1);
    }
  });
  return found;
}

/** @param {string} text @returns {{ line: number, text: string }[]} each changelog phrase in the prose, with the line its block starts on */
function changelogLines(text) {
  let fenced = false;
  /** @type {{ line: number, text: string }[]} */
  const found = [];
  /** @type {string[]} */
  let block = [];
  let start = 0;
  // A phrase can wrap across a line break, so each block of prose is joined before it is matched.
  const flush = () => {
    const prose = block
      .join(" ")
      .replaceAll(/`[^`]*`/g, "")
      .replaceAll(/\]\([^)]*\)/g, "]");
    block = [];
    for (const phrase of CHANGELOG_PHRASES) {
      for (const hit of prose.matchAll(new RegExp(phrase.source, `${phrase.flags}g`))) {
        found.push({ line: start, text: hit[0] });
      }
    }
  };
  text.split("\n").forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      flush();
      fenced = !fenced;
    } else if (fenced || line.trim() === "") {
      flush();
    } else {
      if (/^\s*(#|\||[-*]\s|\d+\.\s)/.test(line)) {
        flush();
      }
      if (block.length === 0) {
        start = i + 1;
      }
      block.push(line.trim());
    }
  });
  flush();
  return found;
}

test("the block rule skips headings, lists, tables and fences and counts a wrapped paragraph whole", () => {
  const long = "word ".repeat(200).trim();
  assert.deepEqual(
    longBlocks(`# ${long}\n\n- ${long}\n\n| ${long} |\n\n\`\`\`\n${long}\n\`\`\`\n`),
    [],
  );
  assert.deepEqual(longBlocks(`---\ntitle: x\n---\n\nintro\n\n${long}\nsecond line\n`), [
    { line: 7, chars: long.length + "\nsecond line".length },
  ]);
});

test("the date rule skips code spans, link targets and fences", () => {
  assert.deepEqual(
    datedLines("on 2026-11-10 it changed\n`2026-11-10` [x](a-2026-11-10)\n```\n2026-11-10\n```\n"),
    [1],
  );
});

test("no rule or skill has a prose block over the ceiling beyond the known ones", () => {
  const files = ["rules", "skills"].flatMap((dir) => markdownFiles(join(root, dir)));
  const over = files.flatMap((file) => {
    const name = repoPath(file);
    const limit = FILE_CEILINGS[name] ?? BLOCK_CEILING;
    return longBlocks(readFileSync(file, "utf8"), limit).map(
      ({ line, chars }) => `${name}:${line} is ${chars} characters, over ${limit}`,
    );
  });
  assert.deepEqual(over, [], "split the block into shorter paragraphs or a list");
});

test("no doc, rule or skill carries a dated label outside the logs", () => {
  const dated = ["docs", "rules", "skills"]
    .flatMap((dir) => markdownFiles(join(root, dir)))
    .map(repoPath)
    .filter((name) => !DATED_LOGS.some((log) => log.test(`/${name}`) || log.test(name)))
    .flatMap((name) =>
      datedLines(readFileSync(join(root, name), "utf8")).map((line) => `${name}:${line}`),
    );
  assert.deepEqual(dated, [], "describe current behavior; version history belongs in CHANGELOG.md");
});

test("the changelog rule flags release-note phrasing and skips code, link targets and flags", () => {
  const flagged = [
    "Behavior since v2.1: the tool asks first.",
    "Since 2026-11-10 the host refuses it.",
    "since March 2026 the default changed",
    "From Claude Code v2.1 the flag exists.",
    "Since Claude Code v2.1: the tool asks first.",
    "Since version 2.1 it asks first.",
    "Behavior\nsince v2.1: the tool asks first.",
    "Since Claude Code\nv2.1: the tool asks first.",
    "- Changed in\nClaude Code 2.1: the default.",
    "Changed in Claude Code 2.1: the default.",
    "Added in 1.4: a new option.",
    "As of 2026 this is the default.",
  ];
  for (const line of flagged) {
    assert.ok(changelogLines(line).length >= 1, line);
  }
  const quiet = [
    "run `tool --since 2026-10-15` for a range",
    "Since the check fails, stop.",
    "see [it](https://example.com/since-2026) for details",
    "from the repository root, run it",
    "```\nSince 2026 this is fenced\n```",
    "- ends since\n- 2.1 items are separate",
  ];
  for (const text of quiet) {
    assert.deepEqual(changelogLines(text), [], text);
  }
});

test("rules and skills add no release-note phrasing beyond the baseline", () => {
  const found = [join(root, "rules"), join(root, "skills")]
    .flatMap(markdownFiles)
    .map(repoPath)
    .filter((name) => !DATED_LOGS.some((log) => log.test(`/${name}`) || log.test(name)))
    .flatMap((name) =>
      changelogLines(readFileSync(join(root, name), "utf8")).map(({ text }) => `${name}: ${text}`),
    );
  const unlisted = [...found];
  const stale = CHANGELOG_BASELINE.filter((entry) => {
    const at = unlisted.indexOf(entry);
    if (at === -1) {
      return true;
    }
    unlisted.splice(at, 1);
    return false;
  });
  assert.deepEqual(
    unlisted,
    [],
    "rewrite the rule in place or delete the obsolete workaround; version history belongs in CHANGELOG.md",
  );
  assert.deepEqual(
    stale,
    [],
    "these baseline entries no longer match; remove them from CHANGELOG_BASELINE",
  );
});

test("docs, rules and skills give no performance figure in microseconds", () => {
  const files = [
    ...["README.md", "CONTRIBUTING.md"].map((name) => join(root, name)),
    ...["docs", "evals", "rules", "skills"].flatMap((dir) => markdownFiles(join(root, dir))),
  ];
  const found = files.flatMap((file) =>
    [...readFileSync(file, "utf8").matchAll(/\d\s*(?:[µμu]s\b|microseconds?\b)/g)].map(
      (match) => `${repoPath(file)}: ${match[0]}`,
    ),
  );
  assert.deepEqual(found, [], "use a rate per second, ms or seconds (§ Writing)");
});

test("delegated reviewers get the same search goal as hr-code-review itself", () => {
  const read = (/** @type {string} */ path) =>
    readFileSync(join(root, "skills/hr-code-review", path), "utf8");
  const goal = read("SKILL.md").match(/^\*\*Aim to find every defect[\s\S]*?(?=\n\n)/m)?.[0];
  assert.ok(goal, "SKILL.md opens with the search goal");
  assert.ok(read("references/evidence.md").includes(goal), "evidence.md carries the same goal");
});
