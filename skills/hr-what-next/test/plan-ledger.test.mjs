import { expect, test } from "bun:test";
import { parsePlan, planSnapshot, recheckField } from "../scripts/plan-ledger.mjs";

test("the re-check field is the first one outside a code span, by whole name, with its value as typed", () => {
  const dates = (/** @type {string} */ text) => recheckField(text);
  expect(dates("Document `recheck: 2099-01-01`; trigger: x; recheck: 2020-01-01")).toEqual({
    written: "2020-01-01",
    date: "2020-01-01",
  });
  expect(dates("Document `recheck: 2020-01-01`; trigger: x; recheck: 2099-01-01").date).toBe(
    "2099-01-01",
  );
  expect(dates("last-recheck: 2020-01-01; recheck: 2099-01-01").date).toBe("2099-01-01");
  expect(dates("last-recheck: 2020-01-01")).toEqual({ written: null, date: null });
  expect(dates("trigger: x; recheck: `2020-01-01`").date).toBe("2020-01-01");
  expect(dates("`recheck: 2020-01-01` only").date).toBe("2020-01-01");
  expect(dates("`recheck: 2020-01-01` and `recheck: 2021-01-01`")).toEqual({
    written: null,
    date: null,
  });
  // An invalid actual field is not replaced by a quoted example, and never throws.
  expect(dates("`recheck: 2020-01-01`; recheck: 2026-02-301")).toEqual({
    written: "2026-02-301",
    date: null,
  });
  for (const bad of ["2026-13-01", "2026-00-01", "2026-02-31", "2026-10-291"]) {
    expect(dates(`recheck: ${bad}`)).toEqual({ written: bad, date: null });
  }
});

test("the re-check date is the date-shaped prefix of the value, so punctuation or emphasis after it does not void it", () => {
  for (const text of [
    "x; recheck: 2020-01-01.",
    "(recheck: 2020-01-01)",
    "**recheck: 2020-01-01**",
    "recheck: 2020-01-01, then look",
    "recheck: 2020-01-01]",
    "*recheck: 2020-01-01*",
  ]) {
    expect(recheckField(text), text).toEqual({ written: "2020-01-01", date: "2020-01-01" });
  }
  expect(recheckField("recheck: 2026-02-31.")).toEqual({ written: "2026-02-31", date: null });
  expect(recheckField("recheck: 2020-01-011.")).toEqual({ written: "2020-01-011", date: null });
  expect(recheckField("recheck: soon.")).toEqual({ written: null, date: null });
});

test("the last re-check field written outside a code span is the current one, whatever its value", () => {
  expect(recheckField("recheck: 2020-01-01; later note, recheck: 2099-12-31").date).toBe(
    "2099-12-31",
  );
  expect(recheckField("recheck: 2099-12-31; then recheck: 2020-01-01").date).toBe("2020-01-01");
  expect(recheckField("recheck: 2020-01-01; then recheck: soon")).toEqual({
    written: null,
    date: null,
  });
  expect(recheckField("recheck: 2020-01-01 `recheck: 2099-12-31`").date).toBe("2020-01-01");
});

test("a date followed by any other numeric character, Unicode digits included, is no date", () => {
  for (const digit of ["１", "٣", "²"]) {
    expect(recheckField(`recheck: 2020-01-01${digit}`).date, digit).toBe(null);
    expect(recheckField(`recheck: 2099-01-01${digit}.`).date, digit).toBe(null);
  }
  expect(recheckField("recheck: 2020-01-01.").date).toBe("2020-01-01");
});

test("a quoted label followed by its date, with or without a space, is a dated quoted field", () => {
  expect(recheckField("`recheck:` 2020-01-01").date).toBe("2020-01-01");
  expect(recheckField("`recheck:`2020-01-01").date).toBe("2020-01-01");
  expect(recheckField("`recheck:` 2020-01-01; example `recheck: 2099-01-01`").date).toBe(null);
  expect(recheckField("`recheck:`2020-01-01; example `recheck: 2099-01-01`").date).toBe(null);
  expect(recheckField("`recheck:` label only")).toEqual({ written: null, date: null });
});

test("only a dated quoted field counts for the sole-candidate rule, and an undated quoted label is ignored", () => {
  expect(recheckField("`recheck:` and `recheck: 2020-01-01`").date).toBe("2020-01-01");
  expect(recheckField("`recheck:` label only")).toEqual({ written: null, date: null });
  expect(recheckField("`recheck: 2020-01-01` and `recheck: 2021-01-01`").date).toBe(null);
  expect(recheckField("`recheck:`, `recheck:` and `recheck: 2020-01-01`").date).toBe("2020-01-01");
  // An actual undated field still hides a quoted example.
  expect(recheckField("`recheck: 2020-01-01`; recheck: soon").date).toBe(null);
});

test("the plan snapshot records the same re-check field the hook and the checker read", () => {
  const plan = [
    "Owner: t",
    "Status: active",
    "## Ledger",
    "- [ ] a: Document `recheck: 2099-01-01`; trigger: PR 4 lands; recheck: 2020-01-01",
    "- [ ] b: last-recheck: 2020-01-01; recheck: 2099-01-01",
    "",
  ].join("\n");
  const recheck = planSnapshot(plan).openItems.map((item) => item.recheck);
  expect(recheck).toEqual(["2020-01-01", "2099-01-01"]);
});

/** @param {string[]} ledger @param {string[]} [after] */
const planOf = (ledger, after = []) =>
  parsePlan(
    ["Owner: A", "Status: active", "## Ledger", ...ledger, "", "## Notes", ...after].join("\n"),
  );

test("a mark with spaces around it is that mark, and empty brackets are an open box", () => {
  const { items, unread, errors } = planOf([
    "- [x ] a evidence: #1",
    "- [ X] b evidence: #2",
    "- [] c",
    "- [  ] d",
    "* [ ~ ] e trigger: f",
    "- [- ] g by: h",
  ]);
  expect(items.map(({ mark, text }) => mark + text)).toEqual([
    "xa evidence: #1",
    "xb evidence: #2",
    " c",
    " d",
    "~e trigger: f",
    "-g by: h",
  ]);
  expect(unread).toEqual([]);
  expect(errors).toEqual([]);
});

test("a ledger line with any other brackets is unread, unless it is a link, a dated entry or marked closed", () => {
  const odd = [
    "- [wip] a",
    "- [done] l",
    "- [parked] b",
    "- [?] c",
    "- [⏸️] d",
    "- [ ]e",
    "-[ ] f",
    "+ [ ] g",
    "1. [ ] h",
    "  2) [~] i",
    "- [7] j",
    "- [ ]",
    "- [0/3] m",
    "- [1.2] n",
    "- [11/09] o",
    "- [2026-11-09 pending] p",
    "- [2026-11-09pending] q",
    "- [12:30 wip] r",
    "- [12:30 not] r",
    "- [~5] s",
  ];
  const plain = [
    "- [text](https://example.com)",
    "- [text][ref]",
    "- [2026-11-19T00:39Z] k",
    "- [2026-11-19] k",
    "- [2026/11/19] k",
    "- [ 2026-11-19 00:39:10.5 -07:00 ] k",
    "- [2026-11-19 3:15 PM MST] k",
    "- [2026-11-19 3:15 pm] k",
    "- [9:30 a.m.] k",
    "- [~09:30] k",
    "- [x]l",
    "1. [x] m",
    "- note [wip]",
    "- n",
  ];
  const { items, unread } = planOf(["- [ ] real", ...odd, ...plain]);
  expect(items).toHaveLength(1);
  expect(unread.map(({ line, text }) => [line, text])).toEqual(
    odd.map((line, index) => [5 + index, line.trim()]),
  );
});

test("outside the ledger an open box is a lost item and another mark is a note", () => {
  const { narrative, unread } = planOf(
    ["- [ ] real"],
    [
      "- [] a",
      "1. [ ] b",
      "- [x ] c",
      "- [wip] d",
      "- [1] Paper",
      "- [2026-11-19] e",
      "- [1.2, 3-5] Paper",
      "- [0/3] i",
      "- [2026-11-19 pending] j",
      "- [done, #5] f",
      "- [Completed 2026-11-19] k",
      "- [won't do] g",
      "- [not done] h",
    ],
  );
  expect(unread).toEqual([]);
  expect(narrative.map(({ text, box }) => [text, box])).toEqual([
    ["- [] a", true],
    ["1. [ ] b", true],
    ["- [wip] d", false],
    ["- [0/3] i", false],
    ["- [2026-11-19 pending] j", false],
    ["- [not done] h", false],
  ]);
});

test("every mark is open, closed or unread, however it is written", () => {
  // `[done]` is unread, not closed: in the ledger a finished line needs `[x]` and its evidence.
  const expected = {
    open: ["- []", "- [ ]", "- [  ]", "* [ ]", "- [~]", "- [ ~ ]", "- [~ ]"],
    closed: ["- [x]", "- [X ]", "- [ x ]", "- [-]", "- [ - ]"],
    unread: [
      "-[ ]",
      "+ [ ]",
      "1. [ ]",
      "- [parked]",
      "- [pending]",
      "- [done except the upload]",
      "- [done]",
      "- [Completed 2026-11-09]",
      "- [won't do]",
      "- [2026-11-09 pending]",
      "- [0/3]",
      "- [1.2]",
    ],
    neither: [
      "- [2026-11-09]",
      "- [2026-11-09 14:05 MST]",
      "- [2026-11-09T14:05:09.120Z]",
      "- [14:05]",
      "- [notes](https://example.test/a)",
    ],
  };
  for (const [kind, starts] of Object.entries(expected)) {
    for (const start of starts) {
      const { items, unread } = planOf([`${start} compare the files`]);
      const mark = items[0]?.mark;
      const read = unread.length
        ? "unread"
        : mark === undefined
          ? "neither"
          : mark === " " || mark === "~"
            ? "open"
            : "closed";
      expect([start, read]).toEqual([start, kind]);
    }
  }
});

test("the plan snapshot lists the unread lines", () => {
  const plan = "Owner: A\nStatus: active\n## Ledger\n- [x] a evidence: b\n- [wip] c\n";
  expect(planSnapshot(plan)).toMatchObject({
    openItems: [],
    unread: [{ line: 5, text: "- [wip] c" }],
  });
});

test("an indented line whose mark cannot be read, and the text wrapped under it, stay out of the item above", () => {
  const { items, unread } = planOf([
    "- [ ] parent",
    "  wrapped",
    "  1. [ ] child",
    "     under the child",
    "- [ ] next",
    "  1. [x] step",
  ]);
  expect(items.map(({ text }) => text)).toEqual(["parent wrapped", "next 1. [x] step"]);
  expect(unread.map(({ line }) => line)).toEqual([6]);
});
