#!/usr/bin/env bun
// Closes one open or deferred ledger line of a session plan in place, so a result is recorded on the line
// that promised it instead of on a new line that leaves the old one open. See ../SKILL.md.
// `--evidence <text>` marks the line done (`- [x]`) and appends ` … evidence: <text> (closed <time>)`;
// `--drop --by <who>` marks it dropped (`- [-]`) and appends ` … by: <who> (dropped <time>)`. A drop by the
// user also needs `--asked <where>` (the offer ID or message where they answered about this item), recorded
// as `by: user, asked in <where>`: a bulk close-out is not an answer about each item.
// The line is chosen by `--line <n>` (its number in the file) or `--match <text>` (a piece of text exactly
// one open or deferred ledger line contains). A wrapped item gets the note on its last line.
// `--expect-exact <text>` refuses unless the line still reads exactly that, whitespace included; `--expect <text>` does
// the same with whitespace collapsed. Both are for a caller that
// chose the line from an earlier reading.
// After a close, archive-closed-lines.mjs moves items closed more than 7 days ago out of a plan over 256 KiB. Line
// numbers do not change, and a failure there is reported without failing the close. `--no-archive` skips it.
// Running the same command again changes nothing: a line already closed with that evidence, or dropped by
// that person, is reported as already done. Exit 0: closed or already done; 1: invalid input or refused.
import { existsSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parsePlan, withMark } from "./plan-ledger.mjs";

/** @typedef {import("./plan-ledger.mjs").LedgerItem} LedgerItem */
/**
 * @typedef {object} Closure
 * @property {string | null} [line] the item's line number; `match` finds it by text instead
 * @property {string | null} [match]
 * @property {string | null} [evidence] what shows it is done; with `drop`, `by` says who dropped it
 * @property {boolean} [drop]
 * @property {string | null} [by]
 * @property {string | null} [asked]
 * @property {string | null} [time]
 * @property {string | null} [expect]
 * @property {string | null} [expectExact]
 */

const usage =
  "usage: close-ledger-line.mjs <plan.md> (--line <n> | --match <text>) (--evidence <text> | --drop --by <who> [--asked <offer ID or message>]) [--time <text>] [--expect <text>] [--expect-exact <text>] [--no-archive]";

/** @param {string[]} argv */
function parseArguments(argv) {
  const options = {
    plan: /** @type {string | null} */ (null),
    line: /** @type {string | null} */ (null),
    match: /** @type {string | null} */ (null),
    evidence: /** @type {string | null} */ (null),
    drop: false,
    archive: true,
    by: /** @type {string | null} */ (null),
    asked: /** @type {string | null} */ (null),
    time: /** @type {string | null} */ (null),
    expect: /** @type {string | null} */ (null),
    expectExact: /** @type {string | null} */ (null),
  };
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index] ?? "";
    if (argument === "--drop") {
      options.drop = true;
    } else if (argument === "--no-archive") {
      options.archive = false;
    } else if (
      [
        "--line",
        "--match",
        "--evidence",
        "--by",
        "--asked",
        "--time",
        "--expect",
        "--expect-exact",
      ].includes(argument)
    ) {
      const value = argv[++index];
      if (value === undefined || (argument === "--asked" && value.startsWith("--"))) {
        throw new Error(`${argument} needs a value\n${usage}`);
      }
      // A line break would end the ledger item early and leave the rest of the note outside it.
      if (/[\r\n]/.test(value)) {
        throw new Error(`${argument} must be one line\n${usage}`);
      }
      const key =
        /** @type {"line" | "match" | "evidence" | "by" | "asked" | "time" | "expect" | "expectExact"} */ (
          argument.slice(2).replace(/-(\w)/, (_, letter) => letter.toUpperCase())
        );
      options[key] = value.trim();
    } else if (argument.startsWith("--") || options.plan) {
      throw new Error(usage);
    } else {
      options.plan = argument;
    }
  }
  if (!options.plan) {
    throw new Error(usage);
  }
  if ((options.line === null) === (options.match === null)) {
    throw new Error(`give exactly one of --line and --match\n${usage}`);
  }
  if (options.line !== null && !/^[1-9]\d*$/.test(options.line)) {
    throw new Error(`--line needs a line number\n${usage}`);
  }
  if (options.match === "") {
    throw new Error(`--match needs text\n${usage}`);
  }
  if (options.drop) {
    if (options.evidence !== null) {
      throw new Error(`a dropped line takes --by, not --evidence\n${usage}`);
    }
    if (!options.by) {
      throw new Error(`refused: dropping a line needs --by <who dropped it>\n${usage}`);
    }
    const byUser = /^user\b/i.test(options.by);
    if (byUser && !options.asked) {
      throw new Error(
        `refused: a drop by the user needs --asked <offer ID or message where they answered about this item>; a bulk close-out or an unpicked option elsewhere is not an answer\n${usage}`,
      );
    }
    if (options.asked && !byUser) {
      throw new Error(`--asked goes with a drop by the user\n${usage}`);
    }
  } else {
    if (options.by !== null || options.asked !== null) {
      throw new Error(`--by and --asked go with --drop\n${usage}`);
    }
    if (!options.evidence) {
      throw new Error(`refused: closing a line needs --evidence <what shows it is done>\n${usage}`);
    }
  }
  return { ...options, plan: options.plan };
}

// Local wall-clock time with its UTC offset, such as "2026-10-18 17:05 -06:00".
function localTime(date = new Date()) {
  const offset = -date.getTimezoneOffset();
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0");
  const minutes = String(Math.abs(offset) % 60).padStart(2, "0");
  return `${date.toLocaleString("sv").slice(0, 16)} ${offset < 0 ? "-" : "+"}${hours}:${minutes}`;
}

/**
 * Whether an item carries exactly this note, up to the stamp this script writes, so "Bob" does not match "by: Bobby".
 * @param {LedgerItem} item
 * @param {"x" | "-"} mark
 * @param {string} note
 */
function closedWith(item, mark, note) {
  const label = mark === "x" ? "evidence" : "by";
  const escaped = note.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (
    item.mark === mark &&
    new RegExp(`… ${label}: ${escaped} \\((?:closed|dropped) [^()]*\\)$`).test(item.text)
  );
}

/**
 * The plan text with one line closed. Nothing is written; a refusal throws.
 * @param {string} text
 * @param {Closure} options
 */
export function closeLine(text, options) {
  // A line break would end the ledger item early and leave the rest of the note outside it.
  if (
    [options.evidence, options.by, options.asked, options.time].some((v) => /[\r\n]/.test(v ?? ""))
  ) {
    throw new Error("refused: a note and its time must each be one line; nothing changed");
  }
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const { items, unread } = parsePlan(text);
  const mark = options.drop ? "-" : "x";
  const label = options.drop ? "by" : "evidence";
  const note = options.drop
    ? `${options.by}${options.asked ? `, asked in ${options.asked}` : ""}`
    : (options.evidence ?? "");
  /** @param {LedgerItem} candidate */
  const closedHere = (candidate) => closedWith(candidate, mark, note);
  /** @type {LedgerItem | undefined} */
  let item;
  if (options.line) {
    item = items.find((candidate) => candidate.line === Number(options.line));
    if (!item) {
      throw new Error(
        unread.some((candidate) => candidate.line === Number(options.line))
          ? `L${options.line} has a mark that cannot be read; write it as \`- [ ] ...\` first`
          : `L${options.line} is not a ledger item`,
      );
    }
  } else {
    const match = /** @type {string} */ (options.match);
    const open = items.filter(
      (candidate) =>
        (candidate.mark === " " || candidate.mark === "~") && candidate.text.includes(match),
    );
    if (open.length > 1) {
      throw new Error(
        `${open.length} open or deferred ledger lines match: ${open.map((candidate) => `L${candidate.line}`).join(", ")}; use --line`,
      );
    }
    item =
      open[0] ?? items.find((candidate) => candidate.text.includes(match) && closedHere(candidate));
    if (!item) {
      throw new Error(`no open or deferred ledger line contains "${options.match}"`);
    }
  }
  if (closedHere(item)) {
    return { text, changed: false, message: `L${item.line} is already done: nothing changed` };
  }
  if (item.mark !== " " && item.mark !== "~") {
    throw new Error(
      `L${item.line} is already done (marked [${item.mark}]) with a different note; edit it by hand`,
    );
  }
  // The caller decided on this line's text; a line rewritten since is a different item.
  if (
    (typeof options.expect === "string" &&
      item.text.replace(/\s+/g, " ").trim() !== options.expect) ||
    (typeof options.expectExact === "string" && item.text.trim() !== options.expectExact)
  ) {
    throw new Error(`refused: L${item.line} no longer reads as expected; nothing changed`);
  }
  // The item's last physical line: the indented continuation lines parsePlan joined onto it.
  let last = item.line - 1;
  while (
    last + 1 < lines.length &&
    /^\s{2,}\S/.test(lines[last + 1] ?? "") &&
    !/^\s*[-*]\s/.test(lines[last + 1] ?? "")
  ) {
    last++;
  }
  lines[item.line - 1] = withMark(lines[item.line - 1] ?? "", mark);
  const stamp = `${options.drop ? "dropped" : "closed"} ${options.time ?? localTime()}`;
  lines[last] = `${(lines[last] ?? "").trimEnd()} … ${label}: ${note} (${stamp})`;
  return {
    text: lines.join(eol),
    changed: true,
    message: `L${item.line} marked ${options.drop ? "dropped" : "done"}`,
  };
}

/**
 * Writes beside the plan and renames, so an interrupted run leaves the old plan whole.
 * @param {string} plan
 * @param {string} text
 */
export function writePlan(plan, text) {
  const temporary = join(dirname(plan), `.${basename(plan)}.${process.pid}.tmp`);
  writeFileSync(temporary, text);
  renameSync(temporary, plan);
}

/**
 * Moves old closed items out of a large plan. A failure is reported without failing the close.
 * @param {string} plan
 */
export async function archiveAfterClose(plan) {
  try {
    const { archivePlan } = await import("./archive-closed-lines.mjs");
    const archived = archivePlan(plan);
    if (archived) {
      console.log(archived);
    }
  } catch (error) {
    console.error(`the line is closed, but not archived: ${/** @type {Error} */ (error).message}`);
  }
}

async function main() {
  let options;
  let changed = false;
  try {
    options = parseArguments(process.argv.slice(2));
    const result = closeLine(readFileSync(options.plan, "utf8"), options);
    if (result.changed) {
      writePlan(options.plan, result.text);
      changed = true;
    }
    console.log(result.message);
  } catch (error) {
    console.error(/** @type {Error} */ (error).message);
    process.exit(1);
  }
  if (changed && options.archive) {
    await archiveAfterClose(options.plan);
  }
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  await main();
}
