// Reads a session plan's header fields and its `## Ledger` items. check-open-work.mjs reports on them,
// close-ledger-line.mjs edits them and the continuity checks compare snapshots of them.
import { createHash } from "node:crypto";

/** @typedef {" " | "~" | "x" | "-"} Mark */
/** @typedef {{ kind: "pr-merged" | "issue-closed", repo: string, number: number } | { kind: "path-absent", path: string }} DoneCondition */
/** @typedef {{ conditions: DoneCondition[] } | { error: string }} DoneWhen */
/** @typedef {{ line: number, mark: Mark, text: string, doneWhen?: DoneWhen }} LedgerItem */
/** @typedef {{ line: number, text: string, box: boolean }} NarrativeLine */
/** @typedef {{ line: number, indent: number, text: string }} UnreadLine */
/**
 * @typedef {object} Plan
 * @property {string | undefined} status
 * @property {string | undefined} owner
 * @property {string | undefined} purpose
 * @property {string | undefined} project
 * @property {LedgerItem[]} items
 * @property {UnreadLine[]} unread ledger lines whose brackets are not one of the four marks
 * @property {string[]} errors
 * @property {NarrativeLine[]} narrative
 */

/** The plan size, in KiB, past which old closed items leave it. */
export const LEDGER_KIB = 256;
// A ledger line another line names, such as "L7". Not the fragment of a link into a file (`...#L7`) or a path (`src/L7`).
export const LEDGER_LINE = /(?<![\w#/.-])L(\d{1,6})\b/g;
/** @type {Record<Mark, string>} */
export const MARKS = { " ": "open", "~": "deferred", x: "done", "-": "dropped" };
// A mark may have spaces around it, and empty brackets are an open box: `[x ]` is done, `[]` is open.
const BOX = /^(\s*)[-*]\s+\[\s*([x~-]?)\s*\]\s+(.*)$/i;
/**
 * The ledger item a line starts, or null.
 * @param {string} line
 */
export function readBox(line) {
  const match = BOX.exec(line);
  return (
    match && {
      indent: (match[1] ?? "").length,
      mark: /** @type {Mark} */ ((match[2] || " ").toLowerCase()),
      text: match[3] ?? "",
    }
  );
}
/** The line with another mark in the brackets that start it. @param {string} line @param {Mark} mark */
export const withMark = (line, mark) => line.replace(/^(\s*[-*]\s+)\[[^\]]*\]/, `$1[${mark}]`);
// Any bracket that opens a list item, except a link (`- [text](url)`, `- [text][ref]`).
const BRACKET = /^(\s*)(?:[-*+]|\d+[.)])\s*\[([^[\]]*)\](?![([])/;
// Nothing but a date, a time or both in the brackets is a log entry. Anything more, as in `[2026-11-09 pending]` or
// `[0/3]`, is a mark.
const DATED =
  /^(?=~?\d)(?:\d{4}([-/.])\d\d\1\d\d(?:[T ]+|$))?(?:~?\d{1,2}:\d\d(?::\d\d(?:\.\d+)?)?(?: ?[AaPp]\.?[Mm]\.?)?(?: ?(?:[Zz]|UTC|utc|[A-Z]{1,2}[SD]?T|[+-]\d\d:?\d\d))?)?$/;
// Numbers outside the ledger are a citation, such as `[1]`, `[1.2]` or `[3, 5-7]`. In the ledger they still count.
const NUMBER = /^\d+(?:[-., ]+\d+)*$/;
// A word that says the line is finished. Outside the ledger it hides no work; in the ledger it still needs a real mark.
const FINISHED = /^(?:done|completed?|closed|dropped|cancell?ed|won['’]?t[ -]do)\b/i;
/**
 * The brackets of a list line that is not an item readBox reads, such as `- [wip] x`, `1. [ ] x` or `- [ ]x`. Null for
 * other lines, and for one marked done or dropped, which hides no work.
 * @param {string} line @param {boolean} inLedger
 */
export function unreadBox(line, inLedger) {
  const match = BRACKET.exec(line);
  const label = (match?.[2] ?? "").trim();
  if (
    !match ||
    readBox(line) ||
    /^[x-]$/i.test(label) ||
    DATED.test(label) ||
    (!inLedger && (NUMBER.test(label) || FINISHED.test(label)))
  ) {
    return null;
  }
  return { indent: (match[1] ?? "").length, open: label === "" || label === "~" };
}
/**
 * Whether an indented ledger line continues the item above it. A line whose mark cannot be read is its own line.
 * @param {string} line
 */
export const continuesItem = (line) =>
  /^\s{2,}\S/.test(line) && !/^\s*[-*]\s/.test(line) && !unreadBox(line, true);
/** @type {Partial<Record<Mark, [field: string, meaning: string]>>} */
const REQUIRED = {
  "~": ["trigger", "a trigger"],
  x: ["evidence", "evidence"],
  "-": ["by", "who dropped it"],
};
const NARRATIVE =
  /^\s*(?:[-*]\s+|#+\s+)?\**(pending|waiting|deferred|blocked-on-user|blocked-by|todo|follow-?ups?)\b/i;
// A labelled follow-up inside a prose sentence ("Merged. Deferred: the listing", "Still open for later: x").
const PROSE_MARKER =
  /(?:^|[.;!?]\s+|\*\*)\s*(?:follow-?ups?|deferred|todo|(?:still )?open for later)\**\s*:/i;
// `done-when: <condition>[; <condition>]` ends an open or deferred item. Text in backticks is prose about the
// convention, not a clause.
const DONE_WHEN = /(?:^|\s)done-when:\s*(.*)$/i;
const GITHUB_REF = /^([\w.-]+\/[\w.-]+)#(\d+)$/;

/**
 * Blanks Markdown code spans to spaces of the same length. A span opens with a run of backticks and closes
 * at the next run of exactly the same length; a run with no closing run is literal text and is skipped whole.
 * @param {string} text
 */
export function maskCodeSpans(text) {
  let out = "";
  let at = 0;
  while (at < text.length) {
    // A backslash outside a span makes the next backtick literal, so it cannot open a span; an escaped
    // backslash is consumed with its pair so it does not escape what follows.
    if (text[at] === "\\" && (text[at + 1] === "`" || text[at + 1] === "\\")) {
      out += text.slice(at, at + 2);
      at += 2;
      continue;
    }
    if (text[at] !== "`") {
      out += text[at];
      at++;
      continue;
    }
    let end = at;
    while (text[end] === "`") {
      end++;
    }
    const run = end - at;
    let close = -1;
    for (let next = end; next < text.length;) {
      if (text[next] !== "`") {
        next++;
        continue;
      }
      let stop = next;
      while (text[stop] === "`") {
        stop++;
      }
      if (stop - next === run) {
        close = stop;
        break;
      }
      next = stop;
    }
    if (close < 0) {
      out += text.slice(at, end);
      at = end;
    } else {
      out += " ".repeat(close - at);
      at = close;
    }
  }
  return out;
}

/** @param {unknown} value @returns {value is string} */
export function calendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  // JavaScript rolls some impossible dates into the next month.
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const RECHECK_MARK = /(?<![\w-])recheck:[ \t]*`?[ \t]*(\d{4}-\d{2}-\d{2}\p{N}*)?/giu;
/**
 * The item's `recheck:` field: the last one written outside a code span, whatever its value (a line is a log, and the
 * latest note is the current one), with the value read
 * from the original text (a value in backticks counts); when every field is inside a code span, the only one that
 * has a date. A longer name such as `last-recheck:` is no field. The value is its date-shaped prefix (a date followed by any other numeric character, Unicode digits included, is no date), so a period,
 * bracket or emphasis after it does not void it. `written` is that prefix as typed (null when the value is not
 * date-shaped), `date` the same when it is a whole calendar date (not followed by more digits) and null when not.
 * @param {string} text
 * @returns {{ written: string | null, date: string | null }}
 */
export function recheckField(text) {
  const all = [...text.matchAll(RECHECK_MARK)];
  const actual = [...maskCodeSpans(text).matchAll(RECHECK_MARK)].at(-1);
  const dated = all.filter((one) => one[1] !== undefined);
  const found =
    actual !== undefined
      ? all.find((one) => one.index === actual.index)
      : dated.length === 1
        ? dated[0]
        : undefined;
  const written = found?.[1] ?? null;
  return { written, date: calendarDate(written) ? written : null };
}

/**
 * Reads an item's `done-when:` clause: `pr-merged owner/repo#n`, `issue-closed owner/repo#n` and
 * `path-absent <absolute or ~/ path>`, all of which must hold. A clause that cannot be read is an error.
 * @param {string} text
 * @returns {DoneWhen | undefined}
 */
export function parseDoneWhen(text) {
  // Code spans are blanked, to the same length, only to find the marker; the clause itself is read from the
  // original text, so backticks inside a path stay part of the path.
  const masked = maskCodeSpans(text);
  const match = DONE_WHEN.exec(masked);
  if (!match) {
    return undefined;
  }
  const clause = text.slice(match.index + match[0].length - (match[1] ?? "").length).trim();
  // The clause is the item's last field: a later `recheck: ...` would otherwise read as part of a path.
  const field = /(?:^|[\s([{,`])([A-Za-z][\w-]+):/.exec(clause);
  if (field) {
    return { error: `done-when must be the last field, but \`${field[1]}:\` follows it` };
  }
  /** @type {DoneCondition[]} */
  const conditions = [];
  for (const part of clause.split(";")) {
    const split = /^(\S+)(?:\s+(.*))?$/.exec(part.trim());
    const kind = split?.[1];
    const argument = (split?.[2] ?? "").trim();
    if (kind === "pr-merged" || kind === "issue-closed") {
      // A sentence may end with a period after the last reference.
      const ref = GITHUB_REF.exec(argument.replace(/\.$/, ""));
      if (!ref) {
        return { error: `bad ${kind === "pr-merged" ? "pull request" : "issue"} "${argument}"` };
      }
      conditions.push({ kind, repo: ref[1] ?? "", number: Number(ref[2]) });
    } else if (kind === "path-absent" && argument) {
      // A drive path is absolute only on Windows; on another system it would be looked up relative to the cwd.
      const absolute = process.platform === "win32" ? /^(?:\/|~\/|[A-Za-z]:[\\/])/ : /^(?:\/|~\/)/;
      if (!absolute.test(argument)) {
        return { error: `path must be absolute or start with ~/: "${argument}"` };
      }
      // Notes in backticks after the path are not part of it; a span glued into the path is.
      if (/\s`/.test(argument)) {
        return { error: `a code span follows the path after a space: "${argument}"` };
      }
      // Other whitespace could change between an evaluation and the close, which compares collapsed text.
      if (/[^\S ]| {2}/.test(argument)) {
        return { error: `path has a tab or consecutive spaces: "${argument}"` };
      }
      conditions.push({ kind, path: argument });
    } else {
      return { error: part.trim() ? `unknown condition "${part.trim()}"` : "empty condition" };
    }
  }
  return { conditions };
}

/**
 * @param {string} text
 * @returns {Plan}
 */
export function parsePlan(text) {
  const lines = text.split(/\r?\n/);
  const header = lines.slice(0, 40);
  /** @param {string} name */
  const field = (name) =>
    header
      .map((line) => line.match(new RegExp(`^\\s*(?:\\*\\*)?${name}:?(?:\\*\\*)?:?\\s*(.+)$`, "i")))
      .find(Boolean)?.[1]
      ?.trim();
  /** @type {string[]} */
  const errors = [];
  const status = field("Status");
  const owner = field("Owner");
  const purpose = field("Purpose");
  // Only an exact `Project:` field: "Project URL: ..." is a different header.
  const project = header
    .map((line) => line.match(/^\s*(?:\*\*)?Project(?:\*\*)?:(?:\*\*)?\s*(.+)$/i))
    .find(Boolean)?.[1]
    ?.trim();
  if (!status) {
    errors.push("no `Status:` line in the first 40 lines");
  }
  if (!owner) {
    errors.push("no `Owner:` line in the first 40 lines");
  }
  const start = lines.findIndex((line) => /^#{1,6}\s+Ledger\s*$/i.test(line));
  if (start < 0) {
    errors.push("no `## Ledger` section");
  }
  let end = lines.length;
  if (start >= 0) {
    const level = (lines[start]?.match(/^#+/)?.[0] ?? "").length;
    const next = lines.findIndex(
      (line, i) => i > start && new RegExp(`^#{1,${level}}\\s`).test(line),
    );
    if (next >= 0) {
      end = next;
    }
  }
  /** @type {LedgerItem[]} */
  const items = [];
  /** @type {UnreadLine[]} */
  const unread = [];
  // The item that an indented line continues; none after a line whose mark cannot be read.
  /** @type {LedgerItem | undefined} */
  let last;
  for (let i = start + 1; start >= 0 && i < end; i++) {
    const line = lines[i] ?? "";
    const box = readBox(line);
    const odd = unreadBox(line, true);
    if (box) {
      last = { line: i + 1, mark: box.mark, text: box.text };
      items.push(last);
    } else if (odd) {
      last = undefined;
      unread.push({ line: i + 1, indent: odd.indent, text: line.trim() });
    } else if (last && continuesItem(line)) {
      last.text += ` ${line.trim()}`;
    }
  }
  for (const item of items) {
    const doneWhen = item.mark === " " || item.mark === "~" ? parseDoneWhen(item.text) : undefined;
    if (doneWhen) {
      item.doneWhen = doneWhen;
    }
  }
  if (start >= 0 && !items.length) {
    errors.push("the ledger has no items (`- [ ] ...`, `- [~] ...`, `- [x] ...`, `- [-] ...`)");
  }
  for (const item of items) {
    const required = REQUIRED[item.mark];
    if (required && !new RegExp(`\\b${required[0]}:\\s*\\S`, "i").test(item.text)) {
      errors.push(
        `L${item.line}: a ${MARKS[item.mark]} item needs \`${required[0]}:\` (${required[1]})`,
      );
    }
  }
  /** @type {NarrativeLine[]} */
  const narrative = [];
  // Lines inside a fenced code block are examples, not plan content.
  let fenced = false;
  lines.forEach((line, i) => {
    if (/^\s*(?:`{3,}|~{3,})/.test(line)) {
      fenced = !fenced;
      return;
    }
    const inLedger = start >= 0 && i > start && i < end;
    if (fenced || inLedger || i === 0) {
      return;
    }
    const mark = readBox(line)?.mark;
    const odd = unreadBox(line, false);
    const box = mark === " " || mark === "~" || odd?.open === true;
    if (box || odd || NARRATIVE.test(line) || PROSE_MARKER.test(line)) {
      narrative.push({ line: i + 1, text: line.trim(), box });
    }
  });
  return { status, owner, purpose, project, items, unread, errors, narrative };
}

/** @param {string} text */
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// Identity is local to these exact UTF-8 plan bytes. No readiness is inferred here.
/** @param {string} planText */
export function planSnapshot(planText) {
  const plan = parsePlan(planText);
  return {
    planSHA256: sha256(planText),
    errors: plan.errors,
    openItems: plan.items
      .filter((item) => item.mark === " " || item.mark === "~")
      .map(({ doneWhen: _doneWhen, ...item }) => ({
        id: `L${item.line}:${sha256(item.mark + item.text)}`,
        ...item,
        recheck: recheckField(item.text).written,
      })),
    unread: plan.unread.map(({ line, text }) => ({ line, text })),
  };
}

/**
 * Lines dropped "by: user" that neither say "asked in <offer ID or message>" nor explicitly name an offer ID: a bulk close-out is not an answer about each item.
 * @param {LedgerItem[]} items
 */
export function droppedByUserUnasked(items) {
  return items.filter(
    (item) =>
      item.mark === "-" &&
      /\bby:\s*user\b/i.test(item.text) &&
      !/\basked in\s+\S/i.test(item.text) &&
      !/\b[Oo]ffer\s+[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/.test(item.text),
  );
}
