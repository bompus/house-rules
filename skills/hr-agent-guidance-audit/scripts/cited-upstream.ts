#!/usr/bin/env bun
// Lists guidance lines that cite another project's issue or pull request which closed after the line was last
// changed, so a workaround or an "open" claim is read again once upstream moves. Read-only.
//
//   bun --config=/dev/null --no-env-file cited-upstream.ts [--root <checkout>]... [--own <owner>]... [--skip <path prefix>]...
//
// The two Bun flags keep a `bunfig.toml` or `.env` in the audited folder from loading; on Windows start it from a
// folder that has neither. Reads the committed Markdown of each checkout (default: the current folder) except changelogs and test fixtures.
// A citation is `owner/repo#<n>` or a github.com issue or pull request URL. `--own` leaves out citations of an
// owner's repositories, such as your own, and `--skip` a folder, such as dated records. Needs Bun and a signed-in
// `gh`. A row goes away when its line is changed, for example to say what is true now, or removed.
// Exit 0: no rows; 1: rows to read; 2: a checkout or GitHub could not be read.
import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { parseArgs } from "node:util";

const LEFT_OUT = /(?:^|\/)CHANGELOG\.md$|(?:^|\/)fixtures?\//;
const CITATION = /(?:github\.com\/)?([\w.-]+\/[\w.-]+)(?:#|\/(?:issues|pull)\/)(\d+)\b/g;

export type Citation = { file: string; line: number; ref: string };
export type State = { closedAt: string | null; kind: "issue" | "pull request"; merged: boolean };

/** The issues and pull requests one file cites, each once per line, without those of the `own` owners. */
export function citations(file: string, text: string, own: string[] = []): Citation[] {
  const left = new Set(["owner", ...own].map((name) => name.toLowerCase()));
  return text.split("\n").flatMap((content, index) => {
    const refs = [...content.matchAll(CITATION)]
      .filter((m) => !left.has(m[1]!.split("/")[0]!.toLowerCase()))
      .map((m) => `${m[1]}#${m[2]}`);
    return [...new Set(refs)].map((ref) => ({ file, line: index + 1, ref }));
  });
}

/** Whether upstream closed the cited item after the line last changed. */
export const isStale = (state: State | null, changedAt: Date): boolean =>
  state?.closedAt != null && new Date(state.closedAt) > changedAt;

export function row(c: Citation, state: State): string {
  const how = state.merged ? "merged" : `closed${state.kind === "issue" ? "" : " unmerged"}`;
  return `${c.file}:${c.line} cites ${c.ref}: ${state.kind} ${how} ${state.closedAt?.slice(0, 10)}, after the line was last changed`;
}

async function run(
  args: string[],
  cwd?: string,
): Promise<{ out: string; err: string; code: number }> {
  // One stalled response must not hang the run; a stopped command fails like any other.
  const p = Bun.spawn(args, { cwd, stdout: "pipe", stderr: "pipe", timeout: 60_000 });
  const [out, err] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
  ]);
  return { out, err, code: await p.exited };
}

async function must(args: string[], cwd: string): Promise<string> {
  const r = await run(args, cwd);
  if (r.code !== 0) {
    throw new Error(`${args.slice(0, 3).join(" ")} failed in ${cwd}: ${r.err.trim()}`);
  }
  return r.out;
}

/** The item's state, or `null` when it does not exist or cannot be seen (a private repository, or a deleted issue). */
async function lookUp(ref: string): Promise<State | null> {
  const [repo, number] = ref.split("#");
  const r = await run(["gh", "api", "--hostname", "github.com", `repos/${repo}/issues/${number}`]);
  if (r.code !== 0) {
    if (/HTTP (?:404|410)/.test(r.err)) {
      return null;
    }
    throw new Error(`gh api ${ref} failed: ${r.err.trim()}`);
  }
  const item = JSON.parse(r.out) as {
    closed_at: string | null;
    pull_request?: { merged_at: string | null };
  };
  return {
    closedAt: item.closed_at,
    kind: item.pull_request ? "pull request" : "issue",
    merged: item.pull_request?.merged_at != null,
  };
}

/** Runs `work` over `items`, at most eight at a time. */
async function each<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = Array.from({ length: items.length });
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const at = next++;
      out[at] = await work(items[at]!);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return out;
}

async function staleRows(folder: string, own: string[], skip: string[]): Promise<string[]> {
  // Files, text and blame all come from this one commit, read from the top folder, so staged edits and commits
  // made meanwhile change nothing here.
  const [root = "", commit = "", shallow] = (
    await must(["git", "rev-parse", "--show-toplevel", "HEAD", "--is-shallow-repository"], folder)
  ).split("\n");
  if (shallow === "true") {
    throw new Error(
      `${root} is a shallow clone, so the age of its lines is unknown; run git fetch --unshallow`,
    );
  }
  // A linked worktree's folder is named for its task; the shared .git folder's parent is the repository.
  const common = await must(
    ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
    root,
  );
  const name = basename(dirname(common.trim()));
  const listed = await must(["git", "ls-tree", "-r", "-z", "--name-only", commit], root);
  const files = listed
    .split("\0")
    .filter(
      (f) => f.endsWith(".md") && !LEFT_OUT.test(f) && !skip.some((prefix) => f.startsWith(prefix)),
    );
  const found = (
    await each(files, async (f) =>
      citations(f, await must(["git", "show", `${commit}:${f}`], root), own),
    )
  ).flat();
  const refs = [...new Set(found.map((c) => c.ref))];
  const states = new Map(await each(refs, async (ref) => [ref, await lookUp(ref)] as const));
  const closed = found.filter((c) => states.get(c.ref)?.closedAt);
  const rows = await each(closed, async (c) => {
    const blame = await must(
      ["git", "blame", "--porcelain", "-L", `${c.line},${c.line}`, commit, "--", c.file],
      root,
    );
    const changed = new Date(Number(/^author-time (\d+)$/m.exec(blame)?.[1]) * 1000);
    const state = states.get(c.ref)!;
    return isStale(state, changed) ? `${name}/${row(c, state)}` : null;
  });
  return rows.filter((r) => r !== null);
}

if (import.meta.main) {
  try {
    const list = { type: "string", multiple: true } as const;
    const { values } = parseArgs({
      options: {
        root: { ...list, default: ["."] },
        own: { ...list, default: [] },
        skip: { ...list, default: [] },
      },
    });
    const roots = values.root.map((r) => resolve(r));
    for (const root of roots) {
      if (!existsSync(root)) {
        throw new Error(`no checkout at ${root}`);
      }
    }
    const rows = (
      await Promise.all(roots.map((root) => staleRows(root, values.own, values.skip)))
    ).flat();
    console.log(
      rows.length > 0 ? rows.join("\n") : "no cited upstream item closed since its line changed",
    );
    process.exitCode = rows.length > 0 ? 1 : 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
