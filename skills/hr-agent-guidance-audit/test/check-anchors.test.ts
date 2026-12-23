import { expect, test } from "bun:test";
import { anchors, brokenAnchors } from "../scripts/check-anchors.ts";

test("anchors follow GitHub's rules for punctuation, repeats, links, code and explicit ids", () => {
  const text = [
    "# When there is no current owner",
    "## Rule (since 2026)",
    "## `done-when:` conditions",
    "## See [the _guide_](x.md)",
    "## Rule (since 2026)",
    '<a id="by-hand"></a>',
    "````md",
    "```",
    "## Not a heading",
    "```",
    "````",
    "## `--root <checkout>`",
  ].join("\n");
  expect([...anchors(text)]).toEqual([
    "by-hand",
    "when-there-is-no-current-owner",
    "rule-since-2026",
    "done-when-conditions",
    "see-the-guide",
    "rule-since-2026-1",
    "--root-checkout",
  ]);
});

test("a link to a missing heading is reported; code, scripts, web links and missing files are not", () => {
  const files: Record<string, string> = {
    "a/one.md": [
      "[good](../two.md#here) [bad](../two.md#gone)",
      "[own](#top) `[code](#nope)` [web](https://x.dev/#y) [missing file](no.md#z) [script](run.ts#100%)",
      "````md\n```\n[example](../two.md#nope)\n```\n````",
      "[cap](#70%)",
      "# Top",
    ].join("\n"),
    "two.md": "## Here",
  };
  expect(brokenAnchors(Object.keys(files), (file) => files[file] ?? null)).toEqual([
    "a/one.md links to ../two.md#gone, which two.md has no heading for",
    "a/one.md links to #70%, which a/one.md has no heading for",
  ]);
});
