import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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

test("a repeated heading takes the next free number, as on GitHub", () => {
  expect([...anchors("## Foo\n## Foo 1\n## Foo")]).toEqual(["foo", "foo-1", "foo-2"]);
  expect([...anchors("## Foo\n## Foo\n## Foo 1")]).toEqual(["foo", "foo-1", "foo-1-1"]);
});

test("headings, anchors and links written as HTML are read whatever their quotes and attributes", () => {
  const text = [
    '<h2 align="center">Q&#39;s &amp; <em>answers</em></h2>',
    '<h3 id="own">With an id</h3>',
    "",
    '<a id=\'single\' name="both"></a><a data-id="not-one" id=bare></a>',
    "",
    '<!-- <a id="commented"></a> -->',
    "",
    '<a class="x" href=\'#gone\'>x</a> <a data-href="#ignored">y</a>',
  ].join("\n");
  expect([...anchors(text)].sort()).toEqual([
    "bare",
    "both",
    "own",
    "qs--answers",
    "single",
    "with-an-id",
  ]);
  expect(brokenAnchors(["a.md"], () => text)).toEqual([
    "a.md links to #gone, which a.md has no heading for",
  ]);
});

test("a character reference is decoded once, whatever its form", () => {
  const text = [
    '<a id="&#38;amp;"></a><a id="a&#x26;b"></a><a id="&nosuch;"></a>',
    "",
    "<h2>Cr&egrave;me&nbsp;&lt;br&gt; &apos;s</h2>",
    "",
    "[once](#%26amp%3B) [twice](#%26) [named](#crèmebr-s)",
  ].join("\n");
  expect([...anchors(text)]).toEqual(["&amp;", "a&b", "&nosuch;", "crèmebr-s"]);
  expect(brokenAnchors(["a.md"], () => text)).toEqual([
    "a.md links to #&, which a.md has no heading for",
  ]);
});

test("a link that leaves the checkout is never read", () => {
  const read: string[] = [];
  const text = "[x](../../outside.md#nope)";
  const broken = brokenAnchors(["docs/a.md"], (file) => {
    read.push(file);
    return file === "docs/a.md" ? text : null;
  });
  expect(broken).toEqual([]);
  expect(read).toEqual(["docs/a.md"]);
});

test("a new file counts before it is added to git, and an ignored one does not", () => {
  const dir = mkdtempSync(join(tmpdir(), "anchors-"));
  try {
    Bun.spawnSync(["git", "init", "-q"], { cwd: dir });
    writeFileSync(join(dir, ".gitignore"), "ignored.md\n");
    for (const name of ["new.md", "ignored.md"]) {
      writeFileSync(join(dir, name), "[x](#gone)\n");
    }
    const script = join(import.meta.dir, "..", "scripts", "check-anchors.ts");
    const run = Bun.spawnSync([process.execPath, script, "--root", dir]);
    expect(run.exitCode).toBe(1);
    expect(run.stderr.toString().trim().split("\n")).toEqual([
      "new.md links to #gone, which new.md has no heading for",
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test.skipIf(process.platform === "win32")("a symlink out of the checkout is not followed", () => {
  const dir = mkdtempSync(join(tmpdir(), "anchors-"));
  try {
    const root = join(dir, "root");
    Bun.spawnSync(["git", "init", "-q", root]);
    writeFileSync(join(dir, "outside.md"), "# Here\n");
    symlinkSync(join(dir, "outside.md"), join(root, "linked.md"));
    writeFileSync(join(root, "a.md"), "[x](linked.md#nope)\n");
    const script = join(import.meta.dir, "..", "scripts", "check-anchors.ts");
    expect(Bun.spawnSync([process.execPath, script, "--root", root]).exitCode).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
