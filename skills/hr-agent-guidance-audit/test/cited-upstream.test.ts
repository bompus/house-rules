import { expect, test } from "bun:test";
import { citations, isStale, row, type State } from "../scripts/cited-upstream.ts";

test("citations reads both forms once per line and leaves out the owner's repositories and placeholders", () => {
  const text = [
    "The fix is pingdotgg/t3code#27185, see https://github.com/pingdotgg/t3code/pull/27185.",
    "ACME/tools#1, <owner/repo>#2 and owner/repo#3 are not upstream.",
    "See [issue 5](https://github.com/oven-sh/bun/issues/5) and oven-sh/bun#6.",
  ].join("\n");
  expect(citations("a.md", text, ["acme"])).toEqual([
    { file: "a.md", line: 1, ref: "pingdotgg/t3code#27185" },
    { file: "a.md", line: 3, ref: "oven-sh/bun#5" },
    { file: "a.md", line: 3, ref: "oven-sh/bun#6" },
  ]);
});

const closed: State = { closedAt: "2026-11-23T05:37:11Z", kind: "pull request", merged: false };

test("a line is stale only when the cited item closed after the line changed", () => {
  expect(isStale(closed, new Date("2026-11-01T00:00:00Z"))).toBe(true);
  expect(isStale(closed, new Date("2026-12-01T00:00:00Z"))).toBe(false);
  expect(isStale({ ...closed, closedAt: null }, new Date(0))).toBe(false);
  expect(isStale(null, new Date(0))).toBe(false);
});

test("a row says how the item closed", () => {
  const citation = { file: "a.md", line: 3, ref: "o/r#1" };
  expect(row(citation, closed)).toContain(
    "a.md:3 cites o/r#1: pull request closed unmerged 2026-11-23",
  );
  expect(row(citation, { ...closed, merged: true })).toContain("pull request merged");
  expect(row(citation, { ...closed, kind: "issue" })).toContain("issue closed 2026-11-23");
});
