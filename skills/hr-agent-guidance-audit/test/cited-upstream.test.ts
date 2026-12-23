import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { citations, isStale, row, type State } from "../scripts/cited-upstream.ts";

test("citations reads both forms once per line and leaves out the owner's repositories and placeholders", () => {
  const text = [
    "The fix is pingdotgg/t3code#27185, see https://github.com/pingdotgg/t3code/pull/27185.",
    "ACME/tools#1, <owner/repo>#2 and owner/repo#3 are not upstream.",
    "See [issue 5](https://github.com/oven-sh/bun/issues/5) and oven-sh/bun#6.",
    "A discussion does not close work: https://github.com/oven-sh/bun/discussions/7.",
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

test("a shallow clone is refused, since its lines have no age", () => {
  const dir = mkdtempSync(join(tmpdir(), "cited-"));
  const git = (...args: string[]) =>
    Bun.spawnSync(["git", "-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: dir });
  try {
    git("init", "-q", "full");
    for (const n of ["one", "two"]) {
      git("-C", "full", "commit", "-q", "--allow-empty", "-m", n);
    }
    git("clone", "-q", "--depth", "1", pathToFileURL(join(dir, "full")).href, "shallow");
    const script = join(import.meta.dir, "..", "scripts", "cited-upstream.ts");
    const run = Bun.spawnSync([process.execPath, script, "--root", join(dir, "shallow")]);
    expect(run.exitCode).toBe(2);
    expect(run.stderr.toString()).toContain("is a shallow clone");
    expect(Bun.spawnSync([process.execPath, script, "--root", join(dir, "full")]).exitCode).toBe(0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
