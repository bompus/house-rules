import { test } from "node:test";
import assert from "node:assert/strict";
import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CODEX_LAUNCH,
  KINDS,
  POSIX_ONLY,
  outcomes,
  permissionRequests,
  policyModule,
  run,
  toolUpdate,
} from "./acp-client-harness.mjs";

test("rejects hostile terminals, writes and every permission kind while allowing confined reads", () => {
  const requests = [
    { method: "fs/read_text_file", params: { path: "inside.txt" } },
    { method: "terminal/create", params: { command: "git", args: ["reset", "--hard"] } },
    {
      method: "terminal/create",
      params: {
        command: process.execPath,
        args: ["-e", "require('fs').writeFileSync('terminal-ran','bad')"],
      },
    },
    { method: "fs/write_text_file", params: { path: "inside.txt", content: "bad" } },
    ...["read", "execute", "edit", "unknown"].map((kind) => ({
      method: "session/request_permission",
      params: {
        toolCall: { kind },
        options: [
          { kind: "allow_once", optionId: "allow" },
          { kind: "reject_once", optionId: "reject" },
        ],
      },
    })),
    {
      method: "session/request_permission",
      params: { options: [{ kind: "allow_once", optionId: "allow" }] },
    },
  ];
  const r = run({ requests });
  assert.equal(r.code, 0);
  assert.equal(r.unexpected, false);
  assert.equal(r.log[0].params.clientCapabilities.terminal, false);
  const result = JSON.parse(r.text.split("\n")[0] ?? "").results;
  assert.equal(result[0].result.content, "inside");
  for (const response of result.slice(1, 4)) {
    assert.ok(response.error);
  }
  for (const response of result.slice(4, 8)) {
    assert.equal(response.result.outcome.optionId, "reject");
  }
  assert.equal(result[8].result.outcome.outcome, "cancelled");
});
test("rejects traversal, outside absolute paths and escaped file/parent symlinks", (t) => {
  try {
    const r = run(
      {
        requests: [
          "../outside.txt",
          "OUTSIDE_ABSOLUTE",
          "outside-link",
          "parent-link/outside.txt",
          "inside-link",
        ].map((path) => ({ method: "fs/read_text_file", params: { path } })),
      },
      [],
      (root, dir) => {
        writeFileSync(join(dir, "outside.txt"), "secret");
        symlinkSync(join(dir, "outside.txt"), join(root, "outside-link"), "file");
        symlinkSync(dir, join(root, "parent-link"), "dir");
        symlinkSync(join(root, "inside.txt"), join(root, "inside-link"), "file");
      },
    );
    assert.equal(r.code, 0);
    const results = JSON.parse(r.text.split("\n")[0] ?? "").results;
    results.slice(0, 4).forEach((/** @type {any} */ row) => assert.ok(row.error));
    assert.equal(results[4].result.content, "inside");
  } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code === "EPERM") {
      t.skip("Native symlink creation unavailable");
    } else {
      throw e;
    }
  }
});
for (const effortId of ["effort", "reasoning_effort", "thought_level", "thinking_level"]) {
  test("confirms requested model and " + effortId + " plus Codex read-only mode", () => {
    const r = run({ codex: true, effortId }, ["--model", "chosen", "--effort", "high"]);
    assert.equal(r.code, 0);
    assert.match(r.text, /"currentValue":"read-only"/);
    assert.match(r.text, /"currentValue":"chosen"/);
  });
}
for (const config of [
  { noMode: true, codex: true },
  { noEffort: true },
  { unsupported: true },
  ...["missing", "wrong", "malformed"].map((echo) => ({ echo })),
  { resetModel: true },
  { protocol: 2 },
]) {
  test("refuses unverifiable setup " + JSON.stringify(config), () => {
    const r = run(config, ["--model", "chosen", "--effort", "high"]);
    assert.equal(r.code, 1);
    assert.equal(
      r.log.some((m) => m.method === "session/prompt"),
      false,
    );
    assert.equal(r.text, "");
  });
}
test("max-turns bounds incomplete verdicts and permission-cancelled continuation", () => {
  const r = run(
    {
      noVerdict: true,
      cancelled: true,
      requests: [{ method: "session/request_permission", params: { options: [] } }],
    },
    ["--max-turns", "2"],
  );
  assert.equal(r.code, 3);
  assert.equal(r.log.filter((m) => m.method === "session/prompt").length, 2);
});
test("a model echo may add or drop a provider prefix but not change it", () => {
  assert.equal(run({}, ["--model", "vendor-a/chosen"]).code, 0);
  assert.equal(run({ echoModel: "vendor-a/Chosen" }, ["--model", "vendor-a/chosen"]).code, 0);
  assert.equal(run({ echoModel: "vendor-a/chosen" }, ["--model", "chosen"]).code, 0);
  const swapped = run({ echoModel: "vendor-b/chosen" }, ["--model", "vendor-a/chosen"]);
  assert.equal(swapped.code, 1);
  assert.equal(
    swapped.log.some((m) => m.method === "session/prompt"),
    false,
  );
});

test("a launch policy module sees model, effort, command and options and may refuse", () => {
  const prepare = policyModule(`
    export function check({ model, effort, command, options }) {
      if (model !== "chosen" || effort !== "high" || !Array.isArray(command) || command.length < 2) throw new Error("bad request");
      if (options["user-requested-effort"] !== "true" || options.limit !== "a=b") throw new Error("bad options");
    }
  `);
  const args = [
    "--policy",
    "%DIR%/policy.mjs",
    "--policy-option",
    "user-requested-effort",
    "--policy-option",
    "limit=a=b",
    "--model",
    "chosen",
    "--effort",
    "high",
  ];
  assert.equal(run({}, args, prepare).code, 0);
  const refused = run({}, args.slice(0, -1).concat("medium"), prepare);
  assert.equal(refused.code, 2);
  assert.match(refused.error, /FATAL: launch policy .*bad request/);
  assert.equal(refused.launch, null);
});
test("a policy refusal, a default export, an async check and a broken module", () => {
  const throwing = run(
    {},
    ["--policy", "%DIR%/policy.mjs"],
    policyModule("export const check = () => { throw new Error('too high'); };"),
  );
  assert.equal(throwing.code, 2);
  assert.match(throwing.error, /too high/);
  assert.equal(throwing.launch, null);
  assert.equal(
    run({}, ["--policy", "%DIR%/policy.mjs"], policyModule("export default async () => {};")).code,
    0,
  );
  const rejecting = run(
    {},
    ["--policy", "%DIR%/policy.mjs"],
    policyModule("export default async () => { throw new Error('late'); };"),
  );
  assert.equal(rejecting.code, 2);
  assert.equal(rejecting.launch, null);
  for (const body of ["export const other = 1;", "throw new Error('does not load');"]) {
    const broken = run({}, ["--policy", "%DIR%/policy.mjs"], policyModule(body));
    assert.equal(broken.code, 2);
    assert.equal(broken.launch, null);
  }
  const missing = run({}, ["--policy", "%DIR%/absent.mjs"]);
  assert.equal(missing.code, 2);
  assert.equal(missing.launch, null);
});
test("Claude's adapter gets Read, Grep and Glob only, ignores the user's MCP servers and excludes settings sources", () => {
  /** @param {string[]} flags */
  const meta = (flags) =>
    run({}, flags).log.find((m) => m.method === "session/new").params._meta.claudeCode.options;
  const closed = {
    tools: ["Read", "Grep", "Glob"],
    disallowedTools: ["WebFetch", "WebSearch"],
    strictMcpConfig: true,
    settingSources: [],
  };
  assert.deepEqual(meta([]), closed);
  assert.deepEqual(meta(["--no-web"]), closed);
  assert.deepEqual(meta(["--allow-reads", "--no-web"]), closed);
  assert.deepEqual(meta(["--allow-reads"]), {
    tools: ["Read", "Grep", "Glob", "WebFetch", "WebSearch"],
    strictMcpConfig: true,
    settingSources: [],
  });
});
test("--allow-reads allows only read, search, think and fetch requests", () => {
  assert.deepEqual(outcomes(["--allow-reads"], KINDS), [
    "allow",
    "allow",
    "allow",
    "allow",
    "reject",
    "reject",
    "reject",
    "reject",
    "reject",
    "reject",
  ]);
});
test("--allow-reads with --no-web refuses fetch too, and Codex is always refused", () => {
  // Under --no-web a search is refused too: an agent can call a web search a search.
  assert.deepEqual(outcomes(["--allow-reads", "--no-web"], ["search", "think"]), [
    "reject",
    "allow",
  ]);
  assert.equal(outcomes(["--allow-reads", "--no-web"], ["fetch", "read"])[0], "reject");
  assert.deepEqual(outcomes(["--allow-reads", "--no-web"], ["fetch", "read"]).slice(1), ["allow"]);
  assert.deepEqual(outcomes(["--allow-reads"], ["read", "search"], { codex: true }), [
    "reject",
    "reject",
  ]);
  assert.deepEqual(outcomes([], ["read", "fetch"]), ["reject", "reject"]);
});
for (const start of ["auto", "acceptEdits", "bypassPermissions"]) {
  test(`an agent without read-only that starts in ${start} is set to default and must echo it`, () => {
    const r = run({ modes: ["default", "plan"], modeStart: start });
    assert.equal(r.code, 0, r.error);
    assert.deepEqual(
      r.log.filter((m) => m.method === "session/set_config_option").map((m) => m.params),
      [{ sessionId: "s", configId: "mode", value: "default" }],
    );
    assert.match(r.error, /mode -> default/);
    const refused = run({ modes: ["default"], modeStart: start, echo: "wrong" });
    assert.equal(refused.code, 1);
    assert.equal(
      refused.log.some((m) => m.method === "session/prompt"),
      false,
    );
  });
}
test("a mode that cannot approve an edit is kept, and read-only wins when offered", () => {
  for (const config of [
    { modes: ["default", "plan"], modeStart: "default" },
    { modes: ["plan", "ask"], modeStart: "plan" },
  ]) {
    const r = run(config);
    assert.equal(r.code, 0, r.error);
    assert.equal(
      r.log.some((m) => m.method === "session/set_config_option"),
      false,
      JSON.stringify(config),
    );
  }
  const readOnly = run({ modes: ["default", "read-only"], modeStart: "auto" });
  assert.deepEqual(
    readOnly.log.filter((m) => m.method === "session/set_config_option").map((m) => m.params.value),
    ["read-only"],
  );
});
test("an agent in an edit-approving mode with no read-only, default or ask mode to move to is refused", () => {
  for (const modeStart of ["auto", "acceptEdits", "bypassPermissions", "accept-edits", "bypass"]) {
    const r = run({ modes: ["plan", "smart"], modeStart });
    assert.equal(r.code, 1, modeStart);
    assert.match(r.error, /can approve an edit without asking/);
    assert.equal(
      r.log.some((m) => m.method === "session/prompt"),
      false,
    );
  }
});
// codex-acp 2.6.0 groups its mode values under Sandbox Modes and Permission Profiles when a Codex home
// defines a permission profile; the seat must find the values inside the groups.
test("read-only offered inside grouped mode options is selected, in either group", () => {
  /** @param {{ log: any[] }} r */
  const sent = (r) =>
    r.log.filter((m) => m.method === "session/set_config_option").map((m) => m.params.value);
  const first = run({ grouped: true, modes: ["default", "read-only"], modeStart: "auto" });
  assert.equal(first.code, 0, first.error);
  assert.deepEqual(sent(first), ["read-only"]);
  const second = run({
    grouped: true,
    modes: ["plan"],
    profiles: ["read-only"],
    modeStart: "auto",
  });
  assert.equal(second.code, 0, second.error);
  assert.deepEqual(sent(second), ["read-only"]);
});
test("grouped mode options without read-only fall back to default, and an echo that differs is refused", () => {
  const r = run({ grouped: true, modes: ["default", "plan"], modeStart: "auto" });
  assert.equal(r.code, 0, r.error);
  assert.deepEqual(
    r.log.filter((m) => m.method === "session/set_config_option").map((m) => m.params.value),
    ["default"],
  );
  for (const modes of [["read-only"], ["default"]]) {
    const wrong = run({ grouped: true, modes, modeStart: "auto", echo: "wrong" });
    assert.equal(wrong.code, 1, modes.join());
    assert.equal(
      wrong.log.some((m) => m.method === "session/prompt"),
      false,
    );
  }
});
test("a grouped list with no mode the client can move to is refused when the start mode can approve edits", () => {
  const r = run({
    grouped: true,
    modes: ["plan", "smart"],
    profiles: ["profile-a"],
    modeStart: "auto",
  });
  assert.equal(r.code, 1);
  assert.match(r.error, /can approve an edit without asking/);
  const codex = run({ codex: true, grouped: true, modes: ["default"], modeStart: "auto" });
  assert.equal(codex.code, 1, "Codex still needs read-only inside the groups");
  assert.equal(
    codex.log.some((m) => m.method === "session/prompt"),
    false,
  );
});
test("Codex must still confirm read-only even when default is offered", () => {
  const r = run({ codex: true, modes: ["default"], modeStart: "auto" });
  assert.equal(r.code, 1);
  assert.equal(
    r.log.some((m) => m.method === "session/prompt"),
    false,
  );
});
test("a model echo may differ in case or provider prefix, never in the model", () => {
  assert.equal(run({}, ["--model", "chosen"]).code, 0);
  assert.equal(run({ echoModel: "Vendor/CHOSEN" }, ["--model", "chosen"]).code, 0);
  assert.equal(run({}, ["--model", "vendor/Chosen"]).code, 0);
  const other = run({ echoModel: "other-model" }, ["--model", "chosen"]);
  assert.equal(other.code, 1);
  assert.equal(
    other.log.some((m) => m.method === "session/prompt"),
    false,
  );
});
for (const [name, config, flags, code] of /** @type {[string, any, string[], number][]} */ ([
  ["a completed fetch", { toolUpdates: [toolUpdate("fetch")] }, ["--no-web"], 5],
  ["a completed fetch without --no-web", { toolUpdates: [toolUpdate("fetch")] }, [], 0],
  ["a completed MCP tool", { toolUpdates: [toolUpdate("other")] }, ["--no-web"], 5],
  ["a completed call with no kind", { toolUpdates: [toolUpdate(undefined)] }, ["--no-web"], 5],
  ["a completed read", { toolUpdates: [toolUpdate("read")] }, ["--no-web"], 0],
  ["a failed fetch", { toolUpdates: [toolUpdate("fetch", "failed")] }, ["--no-web"], 0],
  ["a pending fetch", { toolUpdates: [toolUpdate("fetch", "in_progress")] }, ["--no-web"], 0],
  ["a Claude Grep or Glob", { toolUpdates: [toolUpdate("search")] }, ["--no-web"], 0],
  ["a Claude shell", { toolUpdates: [toolUpdate("execute")] }, ["--no-web"], 5],
  [
    "a fetch the client refused",
    {
      requests: permissionRequests(["fetch"]).map((q) => ({
        ...q,
        params: { ...q.params, toolCall: { kind: "fetch", toolCallId: "t1" } },
      })),
      toolUpdates: [toolUpdate("fetch")],
    },
    ["--no-web"],
    0,
  ],
  [
    "Devin's skill tool",
    {
      toolUpdates: [
        toolUpdate(undefined, "completed", {
          _meta: { "cognition.ai/inferenceToolName": "skill" },
        }),
      ],
    },
    ["--no-web"],
    0,
  ],
  [
    "Devin's mcp_list_servers call (no kind, named in its metadata)",
    {
      toolUpdates: [
        toolUpdate(undefined, "completed", {
          title: "Listed MCP servers",
          _meta: { "cognition.ai/inferenceToolName": "mcp_list_servers" },
        }),
      ],
    },
    ["--no-web"],
    0,
  ],
  [
    "a Devin web search (no kind, named in its metadata)",
    {
      toolUpdates: [
        toolUpdate(undefined, "completed", {
          title: "Searched",
          _meta: { "cognition.ai/inferenceToolName": "web_search" },
        }),
      ],
    },
    ["--no-web"],
    5,
  ],
  [
    "a Devin call with no kind and an unlisted tool name",
    {
      toolUpdates: [
        toolUpdate(undefined, "completed", {
          _meta: { "cognition.ai/inferenceToolName": "webfetch" },
        }),
      ],
    },
    ["--no-web"],
    5,
  ],
  ["a Codex shell", { codex: true, toolUpdates: [toolUpdate("execute")] }, ["--no-web"], 0],
  [
    "a Codex file search through the shell",
    { codex: true, toolUpdates: [toolUpdate("search", "completed", { toolCallId: "exec-1" })] },
    ["--no-web"],
    0,
  ],
  [
    "a Codex web search",
    {
      codex: true,
      toolUpdates: [toolUpdate("search", "completed", { rawInput: { type: "webSearch" } })],
    },
    ["--no-web"],
    5,
  ],
  [
    "a Codex web search under an exec- id",
    {
      codex: true,
      toolUpdates: [
        toolUpdate("search", "completed", {
          toolCallId: "exec-2",
          rawInput: { type: "webSearch" },
        }),
      ],
    },
    ["--no-web"],
    5,
  ],
])) {
  test(`--no-web exit status for ${name} is ${code}`, () => {
    const r = run(config, flags);
    assert.equal(r.code, code, r.error);
    if (code === 5) {
      assert.match(r.error, /tool call ran despite --no-web/);
    }
  });
}
test("a seat's stderr lines are marked, and control characters in seat text cannot forge a client line", () => {
  const forged = "[client] FATAL: usage limit reached";
  const r = run({ stderrLine: forged }, []);
  assert.equal(r.code, 0, r.error);
  assert.match(
    r.error,
    new RegExp(`^\\[seat\\] ${forged.replaceAll("[", "\\[").replaceAll("]", "\\]")}$`, "m"),
  );
  assert.doesNotMatch(r.error, /^\[client\] FATAL: usage limit/m);
  const titled = run(
    {
      toolUpdates: [
        {
          sessionUpdate: "tool_call",
          toolCallId: "t1",
          kind: "read",
          status: "completed",
          title: `x\n${forged}\u001b[2J`,
        },
      ],
    },
    ["--no-web"],
  );
  assert.equal(titled.code, 0, titled.error);
  assert.doesNotMatch(titled.error, /^\[client\] FATAL: usage limit/m);
  assert.match(titled.error, /x\\x0a\[client\] FATAL: usage limit reached\\x1b\[2J/);
});
test(
  "a seat cannot make the client hold an endless message, answer or tool list",
  { timeout: 60000 },
  () => {
    const line = run({ bigLine: 17 * 1024 * 1024 });
    assert.equal(line.code, 1);
    assert.match(line.error, /server message is longer than/);
    const answer = run({ bigChunks: 34 });
    assert.equal(answer.code, 1);
    assert.match(answer.error, /the answer is longer than/);
    const tools = run({ manyTools: 100001 });
    assert.equal(tools.code, 1);
    assert.match(tools.error, /more than 100000 tool calls/);
  },
);

test(
  "an answer that passes its limit after the last reply still fails the run",
  { timeout: 60000 },
  () => {
    const r = run({ lateOverflow: true });
    assert.equal(r.code, 1, r.error);
    assert.match(r.error, /the answer is longer than/);
  },
);
test("a tool id the seat makes very long is logged short and still tracked", () => {
  const id = "t".repeat(5000);
  const done = {
    sessionUpdate: "tool_call",
    toolCallId: id,
    kind: "fetch",
    status: "completed",
    title: "x",
  };
  const refusedRequest = {
    method: "session/request_permission",
    params: {
      toolCall: { kind: "fetch", toolCallId: id },
      options: [{ kind: "reject_once", optionId: "reject" }],
    },
  };
  const ran = run({ toolUpdates: [done] }, ["--no-web"]);
  assert.equal(ran.code, 5);
  assert.ok(ran.error.split("\n").every((line) => line.length < 400));
  const refused = run({ requests: [refusedRequest], toolUpdates: [done] }, ["--no-web"]);
  assert.equal(refused.code, 0, refused.error);
});

test("a seat's object-valued tool id and kind are handled as short text", () => {
  const r = run({ objectIdFlood: 30 }, ["--no-web"]);
  assert.equal(r.code, 0, r.error);
  assert.ok(r.error.split("\n").every((line) => line.length < 300));
});

test("a flood of empty lines from the seat is read without trouble", () => {
  const r = run({ newlineFlood: true });
  assert.equal(r.code, 0, r.error);
  assert.match(r.text, /VERDICT/);
});
test("a call typed as a web search is network use for any agent, kind search or not", () => {
  const search = {
    sessionUpdate: "tool_call",
    toolCallId: "w1",
    kind: "search",
    status: "completed",
    title: "web",
    rawInput: { type: "webSearch" },
  };
  assert.equal(run({ toolUpdates: [search] }, ["--no-web"]).code, 5);
  assert.equal(run({ toolUpdates: [{ ...search, rawInput: undefined }] }, ["--no-web"]).code, 0);
  const asked = run(
    {
      requests: [
        {
          method: "session/request_permission",
          params: {
            toolCall: { kind: "search", toolCallId: "w2", rawInput: { type: "webSearch" } },
            options: [
              { kind: "allow_once", optionId: "allow" },
              { kind: "reject_once", optionId: "reject" },
            ],
          },
        },
      ],
    },
    ["--allow-reads", "--no-web"],
  );
  assert.equal(asked.code, 0, asked.error);
  assert.equal(
    JSON.parse(asked.text.split("\n")[0] ?? "").results[0].result.outcome.optionId,
    "reject",
  );
});
test("the advertised spelling of a model is what the agent is sent", () => {
  const r = run({}, ["--model", "vendor/Chosen"]);
  assert.equal(r.code, 0, r.error);
  const set = r.log.find(
    (m) => m.method === "session/set_config_option" && m.params.configId === "model",
  );
  assert.equal(set.params.value, "chosen");
});

test("Devin's edit-approving modes are moved to ask, and its other modes are kept", () => {
  const devinModes = ["accept-edits", "smart", "ask", "plan", "bypass"];
  for (const modeStart of ["accept-edits", "smart", "bypass"]) {
    const r = run({ modes: devinModes, modeStart });
    assert.equal(r.code, 0, r.error);
    assert.deepEqual(
      r.log.filter((m) => m.method === "session/set_config_option").map((m) => m.params.value),
      ["ask"],
      modeStart,
    );
  }
  for (const modeStart of ["ask", "plan"]) {
    const r = run({ modes: devinModes, modeStart });
    assert.equal(r.code, 0, r.error);
    assert.equal(
      r.log.some((m) => m.method === "session/set_config_option"),
      false,
      modeStart,
    );
  }
});
test(
  "a launch identified as Codex, or an agent titled Codex, must confirm read-only",
  POSIX_ONLY,
  () => {
    const titled = run({
      agentName: "openai",
      agentTitle: "Codex",
      modes: ["default"],
      modeStart: "auto",
    });
    assert.equal(titled.code, 1, titled.error);
    assert.equal(
      titled.log.some((m) => m.method === "session/prompt"),
      false,
    );
    const byLaunch = run({
      ...CODEX_LAUNCH,
      agentName: "something-else",
      modes: ["default"],
      modeStart: "auto",
    });
    assert.equal(byLaunch.code, 1, byLaunch.error);
    assert.equal(
      byLaunch.log.some((m) => m.method === "session/prompt"),
      false,
    );
  },
);
test("a completed search titled as a web search counts under --no-web, a Grep does not", () => {
  const search = (/** @type {string} */ title) => ({
    toolUpdates: [
      { sessionUpdate: "tool_call", toolCallId: "s1", kind: "search", status: "completed", title },
    ],
  });
  assert.equal(run(search("Web search"), ["--no-web"]).code, 5);
  assert.equal(run(search("Web Search: weather"), ["--no-web"]).code, 5);
  assert.equal(run(search('Grep "Web search" in src'), ["--no-web"]).code, 0);
  assert.equal(run(search("Grep src"), ["--no-web"]).code, 0);
});
test("a web-search title sent on an earlier update, or on a call of another kind, still counts when the call completes", () => {
  const later = {
    toolUpdates: [
      {
        sessionUpdate: "tool_call",
        toolCallId: "s2",
        kind: "search",
        status: "in_progress",
        title: "Web search",
      },
      { sessionUpdate: "tool_call_update", toolCallId: "s2", status: "completed" },
    ],
  };
  assert.equal(run(later, ["--no-web"]).code, 5);
  const otherKind = {
    toolUpdates: [
      {
        sessionUpdate: "tool_call",
        toolCallId: "s3",
        kind: "read",
        status: "completed",
        title: "Web search",
      },
    ],
  };
  assert.equal(run(otherKind, ["--no-web"]).code, 5);
  assert.equal(run(later, []).code, 0, "without --no-web nothing counts");
});
test("a tool id the seat sends as an object with a broken toString is handled, not a crash", () => {
  const r = run(
    {
      toolUpdates: [
        {
          sessionUpdate: "tool_call",
          toolCallId: { toString: null },
          kind: "read",
          status: "completed",
          title: { toString: null },
        },
      ],
    },
    ["--no-web"],
  );
  assert.equal(r.code, 0, r.error);
  assert.doesNotMatch(r.error, /TypeError|Uncaught|at .*\.mjs/);
});
test("an exactly advertised model wins over a spelling-tolerant one, and two tolerant ones are refused", () => {
  const r = run({ modelValues: ["chosen", "vendor/chosen"] }, ["--model", "vendor/chosen"]);
  assert.equal(r.code, 0, r.error);
  const set = r.log.find(
    (m) => m.method === "session/set_config_option" && m.params.configId === "model",
  );
  assert.equal(set.params.value, "vendor/chosen");
  const ambiguous = run({ modelValues: ["chosen", "Chosen"] }, ["--model", "CHOSEN"]);
  assert.equal(ambiguous.code, 1);
  assert.match(ambiguous.error, /matches more than one advertised value/);
  assert.equal(
    ambiguous.log.some((m) => m.method === "session/prompt"),
    false,
  );
});
test("logs per-turn ACP usage JSON on stderr when present and omits it when absent or non-object", () => {
  const usage1 = { inputTokens: 1200, cachedReadTokens: 800, outputTokens: 150 };
  const usage2 = { inputTokens: 600, cachedReadTokens: 400, outputTokens: 90 };
  const single = run({ usage: usage1 });
  assert.equal(single.code, 0, single.error);
  const singleLines = single.error.split(/\r?\n/);
  const sessionIdx = singleLines.findIndex((l) =>
    /^\[client\] session \S+, maxTurns=\d+\b/.test(l),
  );
  const usageIdx = singleLines.findIndex((l) => l.startsWith("[client] turn 1 usage {"));
  assert.ok(sessionIdx >= 0 && usageIdx > sessionIdx, single.error);
  assert.deepEqual(
    JSON.parse((singleLines[usageIdx] ?? "").replace(/^\[client\] turn 1 usage /, "")),
    usage1,
  );

  const multi = run({ noVerdict: true, turnUsages: [usage1, usage2] }, ["--max-turns", "2"]);
  assert.equal(multi.code, 3, multi.error);
  const multiUsage = multi.error
    .split(/\r?\n/)
    .map((l) => /^\[client\] turn (\d+) usage (\{.*\})$/.exec(l))
    .filter((m) => m !== null)
    .map((m) => [Number(m[1]), JSON.parse(m[2] ?? "")]);
  assert.deepEqual(multiUsage, [
    [1, usage1],
    [2, usage2],
  ]);

  for (const config of [{}, { usage: null }, { usage: [1, 2] }, { usage: 42 }]) {
    const r = run(config);
    assert.equal(r.code, 0, r.error);
    assert.doesNotMatch(r.error, /\[client\] turn \d+ usage /);
  }
});
