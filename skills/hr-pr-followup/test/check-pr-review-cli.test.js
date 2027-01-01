import { afterEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const scratch = process.env.HOUSE_RULES_TEST_TMP ?? tmpdir();
/** @type {string[]} */
const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true });
  }
});
const script = fileURLToPath(new URL("../scripts/check-pr-review.ts", import.meta.url));
const head = "a".repeat(40);
/**
 * @param {any[]} [nodes]
 * @param {boolean} [more]
 * @param {string | null} [cursor]
 */
const page = (nodes = [], more = false, cursor = null) => ({
  nodes,
  pageInfo: { hasNextPage: more, endCursor: cursor },
});
/** @param {boolean} isResolved */
const thread = (isResolved) => ({
  isResolved,
  comments: { nodes: [{ url: "https://example.test/thread" }] },
});

/** @param {any} [options] Fixture switches read by the stub `gh`. */
function run(options = {}) {
  const root = mkdtempSync(join(scratch, "cli-"));
  roots.push(root);
  const fixture = join(root, "fixture.json");
  writeFileSync(fixture, JSON.stringify(options));
  const gh = join(root, "gh");
  writeFileSync(
    gh,
    `#!/usr/bin/env bun
const f = await Bun.file(process.env.REVIEW_FIXTURE).json();
const args = process.argv.slice(2);
const val = name => args.find(a => a.startsWith(name + "="))?.slice(name.length + 1);
const query = val("query");
if (args[0] === "repo" && args[1] === "view") {
  process.stdout.write("owner/app");
  process.exit(0);
}
if (args.some(a => a.startsWith("search/issues"))) {
  process.stdout.write(JSON.stringify({ total_count: f.appActive ? 1 : 0 }));
  process.exit(0);
}
const connection = key => {
  const pages = f[key] ?? [{nodes:[],pageInfo:{hasNextPage:false,endCursor:null}}];
  const page = pages[val(key + "Cursor") ? 1 : 0];
  if (key === "contexts" && !query.includes("name status conclusion")) for (const node of page.nodes) delete node.conclusion;
  if (key === "contexts" && !query.includes("conclusion title completedAt")) for (const node of page.nodes) { delete node.title; delete node.completedAt; }
  return page;
};
const changed = (f.changedHead && val("reviewThreadsCursor")) ||
  (f.finalHeadChange && !query.includes("reviewThreads(first:"));
const pr = {headRefOid:changed ? "b".repeat(40) : "${head}",
  baseRef: "baseRef" in f ? f.baseRef : {branchProtectionRule:null,rules:{pageInfo:{hasNextPage:false},nodes:[]}},
  commits:{nodes:[{commit:{oid:"${head}",committedDate:"committedDate" in f ? f.committedDate : "2026-10-01T00:00:00Z",tree:{entries:[]},
    statusCheckRollup:{contexts:connection("contexts")}}}]},
  reviewThreads:connection("reviewThreads"),reviews:connection("reviews"),comments:connection("comments")};
const response = {data:{viewer:{__typename:"User",login:"maintainer"},
  repository:{viewerPermission:"ADMIN",pullRequest:pr}}};
if(f.errors) response.errors = [{message:"partial failure"}];
if(f.missingPR) response.data.repository.pullRequest = null;
if(f.defaultRepo && ["owner", "name"].some(k => {
 const index = args.findIndex(a => a.startsWith(k + "="));
 return args[index - 1] !== "-F" || val(k) !== (k === "owner" ? "{owner}" : "{repo}");
})) response.data.repository.pullRequest = null;
if(f.malformed) pr.reviewThreads.nodes = [null];
if(f.missingPageInfo) delete pr.reviewThreads.pageInfo;
if(f.nullContexts) pr.commits.nodes[0].commit.statusCheckRollup = null;
process.stdout.write(f.invalidJSON ? "invalid" : JSON.stringify(response));
`,
  );
  chmodSync(gh, 0o755);
  const preload = join(root, "transport.js");
  writeFileSync(
    preload,
    `import { mock } from "bun:test";
import child from "node:child_process";
const run = child.spawnSync.bind(child);
mock.module("node:child_process", () => ({spawnSync: (command, args, options) => {
 if (command !== "gh") throw new Error("Unexpected fixture command");
 return run(process.execPath, [${JSON.stringify(gh)}, ...args], options);
}}));
`,
  );
  const r = Bun.spawnSync(
    [
      process.execPath,
      "--preload",
      preload,
      script,
      "7",
      ...(options.defaultRepo ? [] : ["--repo", "owner/app"]),
      ...(options.args ?? []),
    ],
    {
      env: {
        ...process.env,
        HR_PRIVATE_REVIEWER: "acme-reviewer",
        HR_PRIVATE_REVIEW_WAIVED: undefined,
        REVIEW_FIXTURE: fixture,
        ...options.env,
      },
    },
  );
  return { code: r.exitCode, err: r.stderr.toString(), out: r.stdout.toString() };
}

test("CLI refuses a landing while the App's review of this head is pending", () => {
  const r = run({ appActive: true, reviews: [page([], false, null)] });
  expect(r.code).toBe(1);
  expect(r.out + r.err).toContain("app review pending");
});

test("the default invocation resolves the repository before the App search", () => {
  // No --repo: gh resolves {owner}/{repo} for GraphQL, but the search needs the concrete name.
  const r = run({ appActive: true, defaultRepo: true, reviews: [page([], false, null)] });
  expect(r.code).toBe(1);
  expect(r.out + r.err).toContain("app review pending");
});

test("CLI finds unresolved threads beyond the first page", () => {
  const r = run({ reviewThreads: [page([thread(true)], true, "next"), page([thread(false)])] });
  expect(r.code).toBe(1);
  expect(r.err).toContain("unresolved thread: https://example.test/thread");
});

test("CLI reads later review, acknowledgement and status pages", () => {
  const bot = { __typename: "Bot", login: "coderabbitai" };
  const review = {
    author: bot,
    body: "Outside diff range comments",
    submittedAt: "2026-10-03T17:00:00Z",
    lastEditedAt: null,
    url: "https://example.test/review/1",
  };
  const comments = [
    page([], true, "next"),
    page([
      {
        author: { __typename: "User", login: "maintainer" },
        editor: null,
        lastEditedAt: null,
        isMinimized: false,
        createdAt: "2026-10-03T18:00:00Z",
        body: `Review: ${review.url}\nHead: ${head}\nReason: Fixed and verified.`,
      },
    ]),
  ];
  const reviews = [page([], true, "next"), page([review])];
  const refused = run({ reviews });
  expect(refused.code).toBe(1);
  const reason = "<why each finding is fixed or does not apply>";
  expect(refused.err).toContain(`\nReview: ${review.url}\nHead: ${head}\nReason: ${reason}\n`);
  // A record stays on one line and names the command that prints the comment.
  expect(run({ reviews, args: ["--records"] }).out).toContain(
    `open\tthread\tunanswered findings in a review body: ${review.url} (check-pr-review.ts 7 --repo owner/app prints the comment that answers it)\n`,
  );
  expect(run({ reviews, comments }).code).toBe(0);
  const r = run({
    contexts: [
      page([], true, "next"),
      page([{ context: "CodeRabbit", state: "PENDING", description: null }]),
    ],
  });
  expect(r.code).toBe(1);
  expect(r.err).toContain("review still running");
});

test("CLI refuses partial, malformed, incomplete and inconsistent API reads", () => {
  for (const options of [
    { errors: true },
    { invalidJSON: true },
    { missingPR: true },
    { malformed: true },
    { missingPageInfo: true },
    { reviewThreads: [page([], true, "next"), page([], true, "next")] },
    { reviewThreads: [page([], true, null)] },
    { changedHead: true, reviewThreads: [page([], true, "next"), page([])] },
  ]) {
    const r = run(options);
    expect(r.code).toBe(2);
    expect(r.out).not.toContain("none open");
  }
});

test("CLI reports a malformed review commit as a contract violation, not open feedback", () => {
  /** @param {any} commit */
  const review = (commit) => ({
    author: { __typename: "Bot", login: "acme-reviewer[bot]" },
    body: "**Acme AI Review**: 0 finding(s).",
    submittedAt: "2026-10-03T17:00:00Z",
    lastEditedAt: null,
    url: "https://example.test/review/1",
    commit,
  });
  expect(run({ appActive: true, reviews: [page([review({ oid: head })])] }).code).toBe(0);
  for (const commit of [{}, { oid: "a".repeat(17) }]) {
    const r = run({ appActive: true, reviews: [page([review(commit)])] });
    expect(r.code).toBe(2);
    expect(r.err).toContain("malformed review commit");
  }
});

test("CLI permits complete empty feedback, including a head without status rollup", () => {
  expect(run().code).toBe(0);
  expect(run({ nullContexts: true }).code).toBe(0);
});

test("CLI prints the head it judged, and --expect-head accepts only that head", () => {
  const plain = run();
  expect(plain.code).toBe(0);
  expect(plain.out).toContain(`judged head: ${head}`);
  const pinned = run({ args: ["--expect-head", head] });
  expect(pinned.code).toBe(0);
  expect(pinned.out).toContain(`judged head: ${head}`);
  const other = run({ args: ["--expect-head", "b".repeat(40)] });
  expect(other.code).toBe(1);
  expect(other.err).toContain("head moved during the review");
  expect(other.out).toContain(`judged head: ${head}`);
});

test("CLI refuses an --expect-head that is not a full lowercase commit id", () => {
  for (const bad of ["abc123", head.toUpperCase(), "", "main"]) {
    const r = run({ args: ["--expect-head", bad] });
    expect(r.code).toBe(2);
    expect(r.err).toContain("usage:");
  }
});

test("CLI rejects a head change on the final metadata-only read", () => {
  const r = run({ finalHeadChange: true });
  expect(r.code).toBe(2);
  expect(r.err).toContain("PR head changed during feedback read");
});

test("CLI rejects an unknown actor discriminator instead of overlooking bot findings", () => {
  const r = run({
    reviews: [
      page([
        {
          author: { __typename: "UnexpectedActor", login: "coderabbitai" },
          body: "Outside diff range comments",
          submittedAt: "2026-10-03T17:00:00Z",
          lastEditedAt: null,
          url: "https://example.test/review/1",
        },
      ]),
    ],
  });
  expect(r.code).toBe(2);
});

/** @type {[string, any][]} */
const malformedEnums = [
  [
    "actor",
    {
      reviews: [
        page([
          {
            author: { __typename: ["Bot"], login: "coderabbitai" },
            body: "Outside diff range comments",
            submittedAt: "2026-10-03T17:00:00Z",
            lastEditedAt: null,
            url: "https://example.test/review/1",
          },
        ]),
      ],
    },
  ],
  [
    "status context state",
    {
      contexts: [
        page([{ context: "CodeRabbit", state: ["PENDING"], description: "Review completed" }]),
      ],
    },
  ],
  ["check run status", { contexts: [page([{ name: "CodeRabbit", status: ["COMPLETED"] }])] }],
];
test.each(malformedEnums)("CLI rejects a non-string %s enum", (_name, options) => {
  const r = run(options);
  expect(r.code).toBe(2);
  expect(r.out).not.toContain("none open");
});

test("default gate invocation preserves gh repository placeholder expansion", () => {
  expect(run({ defaultRepo: true }).code).toBe(0);
});

test("CLI checks completed bot conclusions from later pages", () => {
  for (const conclusion of ["FAILURE", "CANCELLED", "SKIPPED", "TIMED_OUT", "NEUTRAL", null]) {
    const r = run({
      contexts: [
        page([], true, "next"),
        page([{ name: "CodeRabbit", status: "COMPLETED", conclusion }]),
      ],
    });
    expect(r.code).toBe(1);
    expect(r.err).toContain("CodeRabbit review concluded");
  }
  expect(
    run({ contexts: [page([{ name: "CodeRabbit", status: "COMPLETED", conclusion: "SUCCESS" }])] })
      .code,
  ).toBe(0);
});

test("CLI lands past a review bot with no quota and names it", () => {
  const limited = {
    name: "cubic · AI code reviewer",
    status: "COMPLETED",
    conclusion: "NEUTRAL",
    title: "AI review line limit reached",
  };
  const r = run({ contexts: [page([limited])] });
  expect(r.code).toBe(0);
  expect(r.out).toContain(
    'skipped review bot cubic · AI code reviewer: no quota (check title "AI review line limit reached")',
  );
  expect(r.out).toContain("review feedback: none open on PR 7 (1 review bot(s) skipped)");
  const withThread = run({ contexts: [page([limited])], reviewThreads: [page([thread(false)])] });
  expect(withThread.code).toBe(1);
  expect(withThread.out).toContain("skipped review bot cubic");
});

test("CLI refuses a malformed cubic check title or completion time", () => {
  for (const bad of [{ title: ["AI review line limit reached"] }, { completedAt: "not a date" }]) {
    const node = {
      name: "cubic · AI code reviewer",
      status: "COMPLETED",
      conclusion: "NEUTRAL",
      ...bad,
    };
    expect(run({ contexts: [page([node])] }).code).toBe(2);
  }
});

test("CLI refuses a head commit with a missing or malformed commit date", () => {
  for (const committedDate of [null, "not a date", 5]) {
    expect(run({ committedDate }).code).toBe(2);
  }
});

const requiredByRuleset = (/** @type {string[]} */ ...contexts) => ({
  branchProtectionRule: null,
  rules: {
    pageInfo: { hasNextPage: false },
    nodes: [
      {
        type: "REQUIRED_STATUS_CHECKS",
        parameters: { requiredStatusChecks: contexts.map((context) => ({ context })) },
      },
    ],
  },
});

test("CLI refuses a required check that has not reported on the head", () => {
  const passing = { name: "check", status: "COMPLETED", conclusion: "SUCCESS" };
  const r = run({ baseRef: requiredByRuleset("check", "windows"), contexts: [page([passing])] });
  expect(r.code).toBe(1);
  expect(r.err).toContain("required check has not reported: windows");
  expect(r.err).not.toContain("required check has not reported: check");
  const both = run({
    baseRef: requiredByRuleset("check", "windows"),
    contexts: [page([passing, { ...passing, name: "windows" }])],
  });
  expect(both.code).toBe(0);
});

test("CLI reads classic branch protection and refuses an incomplete rule list", () => {
  const classic = {
    branchProtectionRule: {
      requiredStatusCheckContexts: ["legacy"],
      requiredStatusChecks: [{ context: "legacy" }],
    },
    rules: { pageInfo: { hasNextPage: false }, nodes: [] },
  };
  const missing = run({ baseRef: classic });
  expect(missing.code).toBe(1);
  expect(missing.err).toContain("required check has not reported: legacy");
  const partial = run({
    baseRef: { ...classic, rules: { pageInfo: { hasNextPage: true }, nodes: [] } },
  });
  expect(partial.code).toBe(2);
  expect(run({ baseRef: null }).code).toBe(2);
});

test("CLI exits 2 on a malformed setting even when the head has no checks", () => {
  const r = run({ env: { HR_ADVISORY_CHECKS: "advisory probe, observe" } });
  expect(r.code).toBe(2);
  expect(r.err).toContain("HR_ADVISORY_CHECKS must be a JSON array");
  const login = run({ env: { HR_PRIVATE_REVIEWER: "acme-reviewer-" } });
  expect(login.code).toBe(2);
  expect(login.err).toContain("HR_PRIVATE_REVIEWER must be a GitHub App login");
  // A waiver without the reviewer's name would hide that reviewer's earlier findings.
  const waiver = run({
    env: { HR_PRIVATE_REVIEWER: undefined, HR_PRIVATE_REVIEW_WAIVED: "a".repeat(40) },
  });
  expect(waiver.code).toBe(2);
  expect(waiver.err).toContain("HR_PRIVATE_REVIEW_WAIVED needs HR_PRIVATE_REVIEWER");
});

// The command the helper reference documents, run from a directory that holds a preloading
// bunfig.toml and a .env, as a checked-out pull request could: neither may be read.
// /dev/null is a POSIX path; the command is documented for a POSIX shell.
test.skipIf(process.platform === "win32")(
  "the documented standalone command reads neither a bunfig.toml preload nor a .env",
  () => {
    const reference = readFileSync(
      fileURLToPath(new URL("../references/review-helpers.md", import.meta.url)),
      "utf8",
    );
    const documented = /^(bun [^\n]*scripts\/check-pr-review\.ts) 123 --repo OWNER\/REPO$/m.exec(
      reference,
    );
    expect(documented?.[1]).toBeDefined();
    const flags = (documented?.[1] ?? "")
      .replace(/^bun /, "")
      .replace(/ ?scripts\/check-pr-review\.ts$/, "");
    const root = mkdtempSync(join(scratch, "check-pr-review-direct-"));
    roots.push(root);
    const marker = join(root, "preload-ran");
    writeFileSync(join(root, "bunfig.toml"), 'preload = ["./preload.ts"]\n');
    writeFileSync(
      join(root, "preload.ts"),
      `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "x");\n`,
    );
    writeFileSync(join(root, ".env"), 'HR_ADVISORY_CHECKS=["build"]\n');
    // PR number 0 is refused with a usage message before any GitHub call.
    const run = Bun.spawnSync(["bun", ...flags.split(" ").filter(Boolean), script, "0"], {
      cwd: root,
      env: { ...process.env, HR_ADVISORY_CHECKS: undefined },
    });
    expect(run.exitCode).toBe(2);
    expect(run.stderr.toString()).toContain("usage:");
    expect(existsSync(marker)).toBe(false);
  },
);
