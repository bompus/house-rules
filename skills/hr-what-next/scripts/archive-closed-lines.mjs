#!/usr/bin/env bun
// Moves old closed ledger lines of a session plan, word for word, to `plan-history-<YYYYMMDD>.md` beside it.
//   bun archive-closed-lines.mjs <plan.md> [--all-closed] [--include-checked] [--min-bytes <n>] [--dry-run]
// close-ledger-line.mjs runs this after each close. It does nothing while the plan is --min-bytes (256 KiB) or smaller.
// A done or dropped item moves when the stamp close-ledger-line.mjs wrote at its end is more than 7 days old. An item
// without that stamp stays, because its closing date is unknown; --all-closed moves those too, whatever their date.
// These always stay: open and deferred items, a closed item with an open, deferred or unreadable line nested under it, and a closed
// item that decides what check-open-work.mjs says about the rest of the plan (nextNeeded): an answer to an open item's
// offer, what happened to the other options of an answered offer that stays, or the choice that keeps a paused plan
// paused. So does the last closed item when no other item would be left, because a ledger without items is invalid.
// A closed item also stays when check-open-work.mjs or consolidate-ledger.mjs still reads or warns about it
// (closedItemsRead), such as one naming the same pull request as an open item, or when it has no `evidence:` or `by:`,
// because the plan then has an error to fix. --include-checked moves these too. The checks then no longer see them, so
// use it only when getting the plan under a size limit matters more than their warnings about closed items.
// An empty line stands where each moved line was, so no line number changes for a caller that read the plan earlier.
// Each moved line ends with `<!-- L<n> -->`, its number in the plan.
// Nothing is written unless putting the moved lines back gives the old plan byte for byte. The old plan is kept as
// `plan.md.before-archive`, replaced on each run. Writers that lock `<plan directory>/plan.lock` with `flock` are waited
// for; a caller that already holds that lock may run this inside it.
// Exit 0: archived or nothing to move; 1: invalid input or refused, with the plan unchanged.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  ANSWERED_OFFER,
  DISPOSITION,
  namedThings,
  OFFER_ID,
  offersNamed,
  offersWithoutOutcome,
  PAUSE_CHOICE,
  PAUSED_STATUS,
} from "./check-open-work.mjs";
import {
  calendarDate,
  continuesItem,
  droppedByUserUnasked,
  LEDGER_KIB,
  LEDGER_LINE,
  parsePlan,
  planSnapshot,
  readBox,
  unreadBox,
} from "./plan-ledger.mjs";

/** @typedef {import("./plan-ledger.mjs").LedgerItem} LedgerItem */
/** @typedef {{ line: number, text: string }} Moved */

const KEEP_DAYS = 7;
const usage =
  "usage: archive-closed-lines.mjs <plan.md> [--all-closed] [--include-checked] [--min-bytes <n>] [--dry-run]";
const POINTER = /^- (?:\[~\] )?LEDGER-HISTORY-ARCHIVED:/;
// Only the stamp close-ledger-line.mjs writes, at the very end of the item. A date anywhere else may belong to
// something the item mentions, such as a pull request.
const STAMP = /\((?:closed|dropped) (\d{4}-\d{2}-\d{2}) \d{2}:\d{2}(?: [+-]\d{2}:\d{2})?\)$/;

/** @param {Date} date */
const localDay = (date) => date.toLocaleDateString("sv");

/** The indexes of the lines that belong to the item at `at`: up to the next item, unreadable mark, heading or unindented text.
 * @param {string[]} lines @param {number} at */
function blockEnd(lines, at) {
  let end = at + 1;
  while (
    end < lines.length &&
    !readBox(lines[end] ?? "") &&
    !unreadBox(lines[end] ?? "", true) &&
    /^(?:\s|$)/.test(lines[end] ?? "")
  ) {
    end++;
  }
  return end;
}

/**
 * Says which closed items check-open-work.mjs and consolidate-ledger.mjs still read or warn about: one naming what an open
 * or deferred item names, one such an item names by line ("L7"), an answered offer without its other options' outcome,
 * and an item dropped by the user with no record of asking.
 * @param {LedgerItem[]} items
 * @returns {(item: LedgerItem) => boolean}
 */
function closedItemsRead(items) {
  /** @param {string} text */
  const names = (text) => [
    ...namedThings(text, null),
    ...offersNamed(text).map((id) => `offer:${id}`),
  ];
  // Without --repo, "#9" may be any repository's, so it matches every qualified "owner/repo#9" and the reverse.
  /** @param {string} name */
  const number = (name) => /^[^:]+(#\d+)$/.exec(name)?.[1];
  /** @type {Set<string>} */
  const live = new Set();
  /** @type {Set<number>} */
  const liveLines = new Set();
  for (const item of items) {
    if (item.mark === " " || item.mark === "~") {
      for (const match of item.text.matchAll(LEDGER_LINE)) {
        liveLines.add(Number(match[1]));
      }
      for (const name of names(item.text)) {
        live.add(name);
        live.add(`any${number(name) ?? name}`);
      }
    }
  }
  const warned = new Set(
    [...offersWithoutOutcome(items), ...droppedByUserUnasked(items)].map(({ line }) => line),
  );
  return ({ line, text }) =>
    liveLines.has(line) ||
    warned.has(line) ||
    names(text).some(
      (name) => live.has(name) || live.has(name[0] === "#" ? `any${name}` : (number(name) ?? name)),
    );
}

/**
 * A chosen item that has to stay after all, because without it check-open-work.mjs would call an answered offer open, an
 * offer's outcome unrecorded or a paused plan not paused. The shortest one that prevents it, the last item when none would
 * be left, or undefined.
 * @param {ReturnType<typeof parsePlan>} plan @param {Set<LedgerItem>} chosen
 */
function nextNeeded({ items, status }, chosen) {
  const rest = items.filter((item) => !chosen.has(item));
  const shortest = [...chosen].sort((a, b) => a.text.length - b.text.length);
  /** @param {(item: LedgerItem) => boolean} test */
  const missing = (test) => (rest.some(test) ? undefined : shortest.find(test));
  if (PAUSED_STATUS.test(status ?? "")) {
    const pause = missing(({ mark, text }) => mark === "x" && PAUSE_CHOICE.test(text));
    if (pause) {
      return pause;
    }
  }
  const openOffers = rest
    .filter(({ mark }) => mark === " ")
    .flatMap(({ text }) => offersNamed(text));
  for (const id of new Set(openOffers)) {
    const answer = missing(
      ({ mark, text }) =>
        (mark === "-" || ANSWERED_OFFER.test(text) || DISPOSITION.test(text)) &&
        offersNamed(text).includes(id),
    );
    if (answer) {
      return answer;
    }
  }
  for (const { text } of offersWithoutOutcome(rest)) {
    const ids = new Set(text.match(OFFER_ID) ?? []);
    const outcome = shortest.find(
      (item) =>
        DISPOSITION.test(item.text) && (item.text.match(OFFER_ID) ?? []).some((id) => ids.has(id)),
    );
    if (outcome) {
      return outcome;
    }
  }
  return rest.length ? undefined : items.at(-1);
}

/**
 * The plan without its old closed items, and the lines that left it.
 * @param {string} text
 * @param {{ today: string, allClosed: boolean, includeChecked?: boolean, historyFile: string }} options
 */
export function archiveText(text, { today, allClosed, includeChecked = false, historyFile }) {
  if (text.includes("\r")) {
    throw new Error("the plan has CRLF line endings");
  }
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - KEEP_DAYS);
  const before = cutoff.toISOString().slice(0, 10);
  const lines = text.split("\n");
  const parsed = parsePlan(text);
  const { items } = parsed;
  const stillRead = closedItemsRead(items);
  /** @type {Set<LedgerItem>} */
  const chosen = new Set();
  let undated = 0;
  items.forEach((item, index) => {
    if (item.mark !== "x" && item.mark !== "-") {
      return;
    }
    const closed = STAMP.exec(item.text)?.[1];
    const dated = calendarDate(closed);
    if (!dated && !allClosed) {
      undated++;
      return;
    }
    const start = item.line - 1;
    const end = blockEnd(lines, start);
    // parsePlan joins an indented line below a heading or note to the item above it; such an item stays whole.
    const joined = lines
      .slice(start + 1, end)
      .filter(continuesItem)
      .map((line) => ` ${line.trim()}`);
    const whole = (readBox(lines[start] ?? "")?.text ?? "") + joined.join("");
    const indent = readBox(lines[start] ?? "")?.indent ?? 0;
    // The item and everything nested under it end at the next item that is not indented further.
    let next = Infinity;
    let holdsOpen = false;
    for (const child of items.slice(index + 1)) {
      if ((readBox(lines[child.line - 1] ?? "")?.indent ?? 0) <= indent) {
        next = child.line;
        break;
      }
      holdsOpen ||= child.mark === " " || child.mark === "~";
    }
    // A line whose mark cannot be read may be open work, so it does not leave with the item above it.
    holdsOpen ||= parsed.unread.some(
      (line) => line.line > item.line && line.line < next && line.indent > indent,
    );
    if (
      holdsOpen ||
      whole !== item.text ||
      (dated && !allClosed && closed >= before) ||
      (!includeChecked &&
        (stillRead(item) || parsed.errors.some((error) => error.startsWith(`L${item.line}:`))))
    ) {
      return;
    }
    chosen.add(item);
  });
  for (let item = nextNeeded(parsed, chosen); item; item = nextNeeded(parsed, chosen)) {
    chosen.delete(item);
  }
  const count = chosen.size;
  /** @type {Moved[]} */
  const moved = [];
  for (const { line } of chosen) {
    for (let at = line - 1; at < blockEnd(lines, line - 1); at++) {
      if (lines[at]) {
        moved.push({ line: at + 1, text: lines[at] ?? "" });
      }
    }
  }
  if (!moved.length) {
    return { text, history: "", count, undated };
  }
  const kept = [...lines];
  for (const { line } of moved) {
    kept[line - 1] = "";
  }
  const note = `${today}: ${count} closed item(s) to ${historyFile}`;
  let pointer = kept.findIndex((line) => POINTER.test(line));
  const created = pointer < 0;
  if (created) {
    // The pointer takes a moved line's place, so it shifts nothing. It is no checkbox item: it is not work.
    pointer = (moved[0]?.line ?? 1) - 1;
    kept[pointer] =
      `- LEDGER-HISTORY-ARCHIVED: closed items move word for word to the files named here | ${note}`;
  } else {
    kept[pointer] += ` | ${note}`;
  }
  const history = moved.map((one) => `${one.text} <!-- L${one.line} -->\n`).join("");
  const result = kept.join("\n");

  // Put the lines back from the history text and compare with the old plan.
  const again = result.split("\n");
  if (!created) {
    again[pointer] = (again[pointer] ?? "").slice(0, -` | ${note}`.length);
  }
  for (const row of history.split("\n").slice(0, -1)) {
    const match = /^(.*) <!-- L(\d+) -->$/.exec(row);
    again[Number(match?.[2]) - 1] = match?.[1] ?? "";
  }
  if (again.join("\n") !== text) {
    throw new Error("putting the moved lines back does not give the old plan");
  }
  /** @param {string} plan */
  const open = (plan) =>
    JSON.stringify(
      planSnapshot(plan).openItems.filter(({ line }) => created || line !== pointer + 1),
    );
  if (open(result) !== open(text)) {
    throw new Error("moving the closed lines would change an open or deferred item");
  }
  const marks = JSON.stringify(parsed.unread.map(({ line }) => line));
  if (JSON.stringify(planSnapshot(result).unread.map(({ line }) => line)) !== marks) {
    throw new Error("moving the closed lines would move a line whose mark cannot be read");
  }
  const gone = new Set(includeChecked ? moved.map(({ line }) => `L${line}`) : []);
  const expected = parsed.errors.filter((error) => !gone.has(error.split(":")[0] ?? ""));
  if (planSnapshot(result).errors.join("\n") !== expected.join("\n")) {
    throw new Error("moving the closed lines would change the plan's errors");
  }
  return { text: result, history, count, undated };
}

/**
 * Takes the plan lock and returns its release. A caller running inside `flock plan.lock ...` passes its descriptor on,
 * and locking that same descriptor again succeeds at once. Without a `flock` command there is no lock to respect.
 * @param {string} lock
 */
function takeLock(lock) {
  let inherited = -1;
  if (existsSync(lock) && existsSync("/proc/self/fd")) {
    const real = realpathSync(lock);
    for (const fd of readdirSync("/proc/self/fd")) {
      try {
        if (Number(fd) > 2 && readlinkSync(`/proc/self/fd/${fd}`) === real) {
          inherited = Number(fd);
        }
      } catch {
        // The descriptor that listed the folder is already closed.
      }
    }
  }
  const fd = inherited < 0 ? openSync(lock, "a") : inherited;
  const release = () => {
    if (inherited < 0) {
      closeSync(fd);
    }
  };
  const run = spawnSync("flock", ["-w", "10", "3"], { stdio: ["ignore", "ignore", "ignore", fd] });
  const missing = run.error !== undefined && "code" in run.error && run.error.code === "ENOENT";
  if (run.status !== 0 && !missing) {
    release();
    throw new Error(`${lock} is held by another writer`);
  }
  return release;
}

/**
 * Archives the plan file and returns one line saying what moved, or "" when nothing did.
 * @param {string} given
 * @param {{ allClosed?: boolean, includeChecked?: boolean, minBytes?: number, dryRun?: boolean, now?: Date }} [options]
 */
export function archivePlan(given, options = {}) {
  const {
    allClosed = false,
    includeChecked,
    minBytes = LEDGER_KIB * 1024,
    dryRun = false,
  } = options;
  const today = localDay(options.now ?? new Date());
  const plan = realpathSync(given);
  const folder = dirname(plan);
  const stem = `plan-history-${today.replaceAll("-", "")}`;
  const historyFile = ["", ..."bcdefghijklmnopqrstuvwxyz".split("")]
    .map((suffix) => `${stem}${suffix}.md`)
    .find((name) => !existsSync(join(folder, name)));
  if (!historyFile) {
    throw new Error(`no free name for ${stem}.md`);
  }
  const read = () => {
    const text = readFileSync(plan, "utf8");
    return Buffer.byteLength(text) > minBytes
      ? { old: text, ...archiveText(text, { today, allClosed, includeChecked, historyFile }) }
      : { old: text, text, history: "", count: 0, undated: 0 };
  };
  const first = read();
  /** @param {ReturnType<typeof read>} result */
  const summary = ({ old, text, count, undated }) =>
    `${count} closed item(s) moved to ${historyFile} (plan ${Buffer.byteLength(old)} to ${Buffer.byteLength(text)} bytes; ${undated} without a closing stamp stay)`;
  if (!first.count || dryRun) {
    return first.count ? `dry run: ${summary(first)}` : "";
  }
  const history = join(folder, historyFile);
  const temporary = join(folder, `.${basename(plan)}.${process.pid}.archive`);
  const mode = statSync(plan).mode & 0o777;
  const release = takeLock(join(folder, "plan.lock"));
  /** @param {string} path @param {string} content */
  const create = (path, content) => {
    writeFileSync(path, content, { flag: "wx", mode });
    chmodSync(path, mode);
  };
  let created = false;
  try {
    // Another writer may have changed the plan before the lock was free.
    const result = read();
    if (!result.count) {
      return "";
    }
    // First, because it fails when another run took this name, and the last copy of the plan then stays.
    create(
      history,
      `# Closed items moved from ${basename(plan)} on ${today}\n\nEach line ends with its line number in the plan.\n\n${result.history}`,
    );
    created = true;
    create(temporary, result.old);
    renameSync(temporary, `${plan}.before-archive`);
    create(temporary, result.text);
    if (readFileSync(plan, "utf8") !== result.old) {
      throw new Error("the plan changed while it was being archived");
    }
    renameSync(temporary, plan);
    created = false;
    return summary(result);
  } finally {
    if (created) {
      rmSync(history, { force: true });
    }
    rmSync(temporary, { force: true });
    release();
  }
}

/** @param {string[]} argv */
function main(argv) {
  let plan = "";
  let allClosed = false;
  let includeChecked = false;
  let dryRun = false;
  let minBytes = LEDGER_KIB * 1024;
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index] ?? "";
    if (argument === "--all-closed") {
      allClosed = true;
    } else if (argument === "--include-checked") {
      includeChecked = true;
    } else if (argument === "--dry-run") {
      dryRun = true;
    } else if (argument === "--min-bytes" && /^\d+$/.test(argv[index + 1] ?? "")) {
      minBytes = Number(argv[++index]);
    } else if (argument.startsWith("--") || plan) {
      throw new Error(usage);
    } else {
      plan = argument;
    }
  }
  if (!plan) {
    throw new Error(usage);
  }
  console.log(
    archivePlan(plan, { allClosed, includeChecked, minBytes, dryRun }) || "nothing to archive",
  );
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`not archived: ${/** @type {Error} */ (error).message}`);
    process.exit(1);
  }
}
