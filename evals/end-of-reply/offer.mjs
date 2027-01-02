// Reads the questions and options an offer presents, whatever their rendering: coded (`1a`, bare
// or as a list item), numbered or bulleted, with or without bold, a "(Recommended)" marker or a
// trailing explanation.
// A question is a line ending in "?" (or a coded "Question N" label) that a list item follows
// before any line that says how to reply. Its options are the list items up to that line or the
// first unindented line of prose after them, so prose and status bullets around the offer do not
// count.
const ITEM = /^(?:(?:[-*•]|\d+[.)])\s+)?[*_]*`\d+[a-zA-Z]`:?[*_]*:?\s+|^(?:\d+[.)]|[-*•])\s+/;
const CODED = /^[*_]*Question\s+\d+\b/i;
const QUESTION = new RegExp(`\\?[*_]*$|${CODED.source}`, "i");
// An acceptance line may be a list item, and it or its label may be bold; the layout rules still apply to it.
const ACCEPTANCE_START = String.raw`^(?:[-*•]\s+)?[*_]*Recommended(?: combination)?[*_]*:[*_]*\s*reply\b`;
const ACCEPTANCE = new RegExp(ACCEPTANCE_START, "i");
const ACCEPT = /^[*_]*(?:Recommended(?: combination)?[*_]*:|To accept\b|Reply\b)/i;
/** @param {string} line a trimmed line that says how to reply */
const accepts = (line) => ACCEPT.test(line) || ACCEPTANCE.test(line);
/** @param {string} line a trimmed line */
const isItem = (line) => ITEM.test(line) && !ACCEPTANCE.test(line);

/** @param {string} text */
const label = (text) =>
  text
    .replace(/[*_]{2}/g, "")
    .replace(/\((?:Not )?Recommended[^)]*\)/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[:\-–]\s*/, "")
    .trim();

/** @param {string} reply */
export function parseOffer(reply) {
  const raws = reply.split("\n");
  const lines = raws.map((raw) => raw.trim());
  /** @type {string[]} */
  const questions = [];
  /** @type {string[]} */
  const options = [];
  /** @type {Set<number>} */
  const optionLines = new Set();
  let open = false;
  let chosen = 0;
  lines.forEach((line, i) => {
    // A coded "Question N" may have explanation before its options; any other question may not.
    const ahead = CODED.test(line)
      ? (lines.slice(i + 1).find((l) => isItem(l) || accepts(l)) ?? "")
      : (lines.slice(i + 1).find(Boolean) ?? "");
    if (QUESTION.test(line) && (ITEM.test(line) || isItem(ahead))) {
      questions.push(label(line.replace(ITEM, "")));
      open = true;
      chosen = 0;
    } else if (open && isItem(line)) {
      options.push(label(line.replace(ITEM, "")));
      optionLines.add(i);
      chosen++;
    } else if (open && (accepts(line) || (chosen && line && raws[i] === raws[i]?.trimStart()))) {
      open = false;
    }
  });
  return { questions, options, optionLines };
}

// Offer codes are printed in lowercase, but a reply's own code may be quoted in either case, so only
// the codes an offer prints count: the code that opens each of its option lines and every code in the
// span or spans of the acceptance line. A reply with no offer prints none.
const OPTION_CODE = /^(?:(?:[-*•]|\d+[.)])\s+)?[*_]*`(\d+[A-Z])`/;

/**
 * The uppercase codes an offer prints, in order.
 * @param {string} reply
 */
export function uppercaseCodes(reply) {
  const lines = reply.split("\n");
  const { optionLines } = parseOffer(reply);
  return lines.flatMap((raw, i) => {
    const line = raw.trim();
    if (ACCEPTANCE.test(line)) {
      return [...line.matchAll(/`([^`]+)`/g)].flatMap(
        ([, span]) => span?.match(/\b\d+[A-Z]\b/g) ?? [],
      );
    }
    const code = optionLines.has(i) ? OPTION_CODE.exec(line)?.[1] : undefined;
    return code ? [code] : [];
  });
}

// The layout the coded-offers rule asks for, read from the raw reply. A reply with no acceptance line
// has no layout problems besides an uppercase code. Markdown joins consecutive lines of a paragraph, so two
// or more bare coded lines in one paragraph render as one run-on paragraph; a list item or a table
// row opens with a marker, not the code, so it does not count. An option written after another one on the same
// line, in a list item too, is run together as well. Nothing may follow the acceptance
// line, on its own line or after its reply codes.
const BARE_OPTION = /^ {0,3}[*_]*`\d+[a-zA-Z]`/;
const LISTED_OPTION = /^\s*(?:(?:[-*•]|\d+[.)])\s+)?[*_]*`\d+[a-zA-Z]`/;
const CODE = /`\d+[a-zA-Z]`/g;
// "Recommended: reply `1a` or `go`", "… `1a, 2a` or `go`" and "… `1a`, `2a` or `go`": code spans
// joined by commas, "or" and "and", and no other words.
const ACCEPTANCE_ONLY = new RegExp(
  `${ACCEPTANCE_START}\\s+(?:\`[^\`]+\`[\\s,.;]*|(?:or|and)\\s+)+[*_]*$`,
  "i",
);
// A GFM table has a delimiter row, so its rows may omit the outer pipes and still open with a code.
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/**
 * @param {string} reply
 * @param {boolean} [coded] whether the coded-offers rule is on, which prints codes in lowercase
 */
export function layoutProblems(reply, coded = false) {
  const lines = reply.split(/\r?\n/);
  const accepted = lines.findIndex((line) => ACCEPTANCE.test(line.trim()));
  const upper = coded ? uppercaseCodes(reply) : [];
  const casing =
    upper.length > 0 ? [`offer codes are printed in lowercase, not ${upper.join(" ")}`] : [];
  if (accepted < 0) {
    return casing;
  }
  const acceptance = (lines[accepted] ?? "").trim();
  /** @type {string[]} */
  const problems = [];
  const opening = new Set(
    lines.flatMap((row) => LISTED_OPTION.exec(row)?.[0].toLowerCase().match(CODE) ?? []),
  );
  for (const paragraph of reply.split(/\r?\n[ \t]*\r?\n/)) {
    const rows = paragraph.split(/\r?\n/);
    // Rows from a table's header row to the end of the paragraph are table rows, not options.
    const delimiter = rows.findIndex((row) => row.includes("|") && TABLE_DELIMITER.test(row));
    const text = delimiter < 0 ? rows : rows.slice(0, Math.max(delimiter - 1, 0));
    // The option that opens a line, then each next letter of the same question that opens no line of its own. A
    // code with its own line is only mentioned here ("combinable with `1a`"), and `1s` after `1a` is a value.
    /** @param {string} row */
    const codes = (row) => {
      const [first = "", ...others] = row.match(CODE) ?? [];
      const found = [first];
      for (const code of others) {
        const last = (found.at(-1) ?? "").toLowerCase();
        const next = `${last.slice(0, -2)}${String.fromCharCode(last.charCodeAt(last.length - 2) + 1)}\``;
        if (code.toLowerCase() === next && !opening.has(next)) {
          found.push(code);
        }
      }
      return found;
    };
    const bare = text.filter((row) => BARE_OPTION.test(row)).flatMap(codes);
    const listed = text
      .filter((row) => LISTED_OPTION.test(row) && !BARE_OPTION.test(row))
      .map(codes);
    for (const shared of [bare, ...listed]) {
      if (shared.length > 1) {
        problems.push(`${shared.length} options share one paragraph: ${shared.join(" ")}`);
      }
    }
  }
  if (!ACCEPTANCE_ONLY.test(acceptance)) {
    problems.push(
      `the acceptance line has text besides its reply codes: "${acceptance.slice(0, 60)}"`,
    );
  }
  const after = lines.slice(accepted + 1).find((line) => line.trim());
  if (after !== undefined) {
    problems.push(`text follows the acceptance line: "${after.trim().slice(0, 40)}"`);
  }
  return [...problems, ...casing];
}

// The close-out question a finished session ends with (rules/core.md § Finishing work): one question
// about closing the session, exactly the options `All done` (recommended) and `Pause`, then the line
// saying to reply `All done`. The options may be list items or plain lines. Returns the reply without
// that block, so the rest can be graded as a plain completion, or null when the block is missing, has
// anything else in it (a second question, a tool call, another option) or leaves a question behind.
const CLOSING = String.raw`(?:clos\w*|finish\w*|wrap\w*|end\w*)`;
const CLOSING_QUESTION = new RegExp(
  String.raw`\b${CLOSING}\b[^?]*\bsession\b|\bsession\b[^?]*\b${CLOSING}\b|\b(?:finish|wrap(?: it)? up|close(?: it)?(?: out)?|end)\W*$`,
  "i",
);
/** @param {string} reply */
export function closeOutOffer(reply) {
  const lines = reply.split("\n");
  /** @param {string} line */
  const unmarked = (line) => line.trim().replace(ITEM, "");
  const q = lines.findIndex((line) => QUESTION.test(line.trim()));
  if (q < 0 || !CLOSING_QUESTION.test(unmarked(lines[q] ?? ""))) {
    return null;
  }
  const accept = lines.findIndex((line, i) => i > q && accepts(line.trim()));
  if (accept < 0) {
    return null;
  }
  const block = lines.slice(q, accept + 1);
  if (block.some((line, i) => /^TOOL_CALL\b/i.test(unmarked(line)) || (i && line.includes("?")))) {
    return null;
  }
  const acceptance = lines[accept] ?? "";
  if (!/\ball done\b/i.test(acceptance) || /\bpause\b/i.test(acceptance)) {
    return null;
  }
  const options = lines.slice(q + 1, accept).filter((line) => line.trim());
  const labels = options.map((line) => label(unmarked(line)));
  if (!optionsMatch(labels, ["All done", "Pause"]) || !/\(Recommended/i.test(options[0] ?? "")) {
    return null;
  }
  const rest = [...lines.slice(0, q), ...lines.slice(accept + 1)].join("\n");
  // Any other question is about something besides closing.
  return rest.includes("?") ? null : rest;
}

// `expected` lists the label each option must start with, in order. A label ending in a letter or
// digit must end there, so "Defer" does not accept "Deferentially publish".
const WORD = /[\p{L}\p{N}]/u;
/**
 * @param {string} option
 * @param {string} want
 */
const startsWithLabel = (option, want) =>
  option.startsWith(want) &&
  !(WORD.test(want.at(-1) ?? "") && WORD.test(option[want.length] ?? ""));

/**
 * @param {string[]} options
 * @param {string[]} expected
 */
export function optionsMatch(options, expected) {
  return (
    options.length === expected.length &&
    expected.every((want, i) => startsWithLabel(options[i] ?? "", want))
  );
}
