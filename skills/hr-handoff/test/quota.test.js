import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkQuota, weeklyWindows } from "../scripts/check-quota.ts";

/** @type {string[]} */
const tempDirs = [];
afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

/** @param {string} prefix */
function makeTempDir(prefix) {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP || tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

// Fixture reset times are fixed; judge them against a fixed clock, not today.
const NOW = Date.parse("2026-09-15T00:00:00Z");

test("weekly duration is explicit, independent of Codex primary/secondary position", () => {
  expect(
    weeklyWindows("codex", {
      rateLimits: {
        primary: { usedPercent: 96, windowDurationMins: 10080 },
        secondary: { usedPercent: 100, windowDurationMins: 300 },
      },
    }),
  ).toEqual([{ label: "Codex weekly", usedPercent: 96, remainingPercent: 4 }]);
  expect(
    weeklyWindows("codex", {
      rateLimits: {
        secondary: { usedPercent: 100 },
      },
    }),
  ).toEqual([]);
  expect(
    weeklyWindows("codex", {
      rateLimits: {
        limitId: "spark",
        primary: { usedPercent: 100, windowDurationMins: 10080 },
      },
    }),
  ).toEqual([]);
});

test("Claude Fable and overall windows remain separate; five-hour and unknown models do not trigger", () => {
  expect(
    weeklyWindows(
      "claude",
      {
        rate_limits_available: true,
        rate_limits: {
          five_hour: { utilization: 100 },
          seven_day: { utilization: 55 },
          model_scoped: [
            { display_name: "Fable", utilization: 100 },
            { display_name: "Other", utilization: 100 },
          ],
        },
      },
      "claude-fable-5-1",
    ),
  ).toEqual([
    { label: "Claude overall weekly", usedPercent: 55, remainingPercent: 45 },
    { label: "Claude Fable weekly", usedPercent: 100, remainingPercent: 0 },
  ]);
});

test("another model's exhausted quota does not trigger the current Claude model", () => {
  const result = {
    rate_limits_available: true,
    rate_limits: {
      seven_day: { utilization: 55 },
      model_scoped: [{ display_name: "Fable", utilization: 100 }],
    },
  };
  expect(weeklyWindows("claude", result, "claude-opus-5")).toEqual([
    { label: "Claude overall weekly", usedPercent: 55, remainingPercent: 45 },
  ]);
  expect(weeklyWindows("claude", result, "Fable 5.1")).toHaveLength(2);
});

test("invalid, missing and expired readings remain unknown", () => {
  for (const usedPercent of [null, undefined, "99", NaN, -1, 101]) {
    expect(
      weeklyWindows("codex", {
        rateLimits: {
          primary: { usedPercent, windowDurationMins: 10080 },
        },
      }),
    ).toEqual([]);
  }
  expect(
    weeklyWindows("codex", {
      rateLimits: {
        primary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: 1 },
      },
    }),
  ).toEqual([]);
  expect(
    weeklyWindows("claude", {
      rate_limits_available: false,
      rate_limits: {
        seven_day: { utilization: 100 },
      },
    }),
  ).toEqual([]);
});

/**
 * @param {string} provider
 * @param {number} used
 */
function mock(provider, used) {
  return [
    process.execPath,
    "-e",
    `
    const provider = ${JSON.stringify(provider)};
    const reply = row => process.stdout.write(JSON.stringify(row) + "\\n");
    let step = 0;
    const lines = require("node:readline").createInterface({ input: process.stdin });
    lines.on("line", line => {
      const row = JSON.parse(line);
      const name = provider === "codex" ? row.method : row.request?.subtype;
      if (provider === "codex" && name === "initialized" && step === 1) return;
      if (name === "initialize" && step++ === 0) {
        reply(provider === "codex" ? { id: 1, result: {} } : {
          type: "control_response", response: { request_id: "1", subtype: "success", response: {} }
        });
      } else if (name === (provider === "codex" ? "account/rateLimits/read" : "get_usage") && step === 1) {
        step++;
        reply(provider === "codex" ? { id: 2, result: { secret: "must-not-escape", rateLimits: {
          primary: { usedPercent: ${used}, windowDurationMins: 10080 }
        } } } : { type: "control_response", response: { request_id: "2", subtype: "success", response: {
          secret: "must-not-escape", rate_limits_available: true, rate_limits: { seven_day: { utilization: ${used} } }
        } } });
      } else process.exit(7);
    });
  `,
  ];
}

test("AGY weekly is the current model's group; five-hour and the other group do not trigger", () => {
  const result = {
    command: {
      name: "usage",
      data: {
        groups: [
          {
            name: "Gemini Models",
            description: "Gemini Flash, Gemini Pro",
            buckets: [
              { window: "weekly", remaining_fraction: 0.04, reset_time: "2026-09-20T00:00:00Z" },
              { window: "5h", remaining_fraction: 0, reset_time: "2026-09-20T00:00:00Z" },
            ],
          },
          {
            name: "Claude and GPT models",
            description: "Claude Opus, Claude Sonnet, GPT-OSS",
            buckets: [
              { window: "weekly", remaining_fraction: 0, reset_time: "2026-09-20T00:00:00Z" },
            ],
          },
        ],
      },
    },
  };
  expect(weeklyWindows("agy", result, "gemini-3.8-flash-high", NOW)).toEqual([
    {
      label: "AGY Gemini weekly",
      usedPercent: 96,
      remainingPercent: 4,
      resetsAt: "2026-09-20T00:00:00.000Z",
    },
  ]);
  expect(weeklyWindows("agy", result, "claude-sonnet-4-6", NOW)).toEqual([
    {
      label: "AGY Claude/GPT weekly",
      usedPercent: 100,
      remainingPercent: 0,
      resetsAt: "2026-09-20T00:00:00.000Z",
    },
  ]);
  expect(weeklyWindows("agy", result, "unknown-model", NOW)).toEqual([]);
});

test("invalid, missing and expired AGY readings remain unknown", () => {
  /** @param {unknown} remaining */
  const groups = (remaining) => ({
    command: {
      name: "usage",
      data: {
        groups: [
          { name: "Gemini Models", buckets: [{ window: "weekly", remaining_fraction: remaining }] },
        ],
      },
    },
  });
  for (const remaining of [null, undefined, "0.04", NaN, -0.01, 1.01]) {
    expect(weeklyWindows("agy", groups(remaining), "gemini-3.8-flash-high")).toEqual([]);
  }
  expect(
    weeklyWindows(
      "agy",
      {
        command: {
          name: "usage",
          data: {
            groups: [
              {
                name: "Gemini Models",
                buckets: [
                  { window: "weekly", remaining_fraction: 0, reset_time: "2000-01-01T00:00:00Z" },
                ],
              },
            ],
          },
        },
      },
      "gemini-3.8-flash-high",
    ),
  ).toEqual([]);
  expect(weeklyWindows("agy", { command: { name: "model" } }, "gemini-3.8-flash-high")).toEqual([]);
});

/** @param {number} remaining */
function agyMock(remaining) {
  return [
    process.execPath,
    "-e",
    `
    console.log(JSON.stringify({ secret: "must-not-escape", command: { name: "usage", data: { groups: [
      { name: "Gemini Models", buckets: [
        { window: "weekly", remaining_fraction: ${remaining} },
        { window: "5h", remaining_fraction: 0 },
      ] },
    ] } } }));
  `,
  ];
}

test("control-only protocols return sanitized quota and apply a strict below-5 threshold", async () => {
  for (const provider of ["codex", "claude"]) {
    for (const used of [95, 96]) {
      const result = await checkQuota(
        provider,
        provider === "codex" ? "gpt-6-astra" : "claude-fable-5-1",
        {
          command: mock(provider, used),
        },
      );
      expect(result.status).toBe("available");
      expect(result.lowQuota).toBe(used === 96);
      expect(JSON.stringify(result)).not.toContain("must-not-escape");
    }
  }
  for (const remaining of [0.05, 0.04]) {
    const result = await checkQuota("agy", "gemini-3.8-flash-high", {
      command: agyMock(remaining),
    });
    expect(result.status).toBe("available");
    expect(result.lowQuota).toBe(remaining === 0.04);
    expect(JSON.stringify(result)).not.toContain("must-not-escape");
  }
});

test("Grok Build remaining uses the Build product window, not chat, and accepts weekly or monthly", () => {
  const weekly = {
    config: {
      creditUsagePercent: 99,
      currentPeriod: { type: "USAGE_PERIOD_TYPE_WEEKLY", end: "2026-09-20T00:00:00Z" },
      productUsage: [
        { product: "GrokBuild", usagePercent: 96 },
        { product: "GrokChat", usagePercent: 100 },
      ],
    },
  };
  expect(weeklyWindows("grok", weekly, "grok-4.7", NOW)).toEqual([
    {
      label: "Grok Build weekly",
      usedPercent: 96,
      remainingPercent: 4,
      resetsAt: "2026-09-20T00:00:00.000Z",
    },
  ]);
  expect(
    weeklyWindows(
      "grok",
      {
        config: {
          creditUsagePercent: 96,
          currentPeriod: { type: "USAGE_PERIOD_TYPE_MONTHLY", end: "2026-10-01T00:00:00Z" },
        },
      },
      "grok-4.7",
      NOW,
    ),
  ).toEqual([
    {
      label: "Grok monthly",
      usedPercent: 96,
      remainingPercent: 4,
      resetsAt: "2026-10-01T00:00:00.000Z",
    },
  ]);
});

test("Grok omitted zero percents read as 0% used", () => {
  const period = { type: "USAGE_PERIOD_TYPE_WEEKLY", end: "2026-09-20T00:00:00Z" };
  expect(
    weeklyWindows(
      "grok",
      { config: { currentPeriod: period, productUsage: [{ product: "GrokBuild" }] } },
      "grok-4.7",
      NOW,
    ),
  ).toEqual([
    {
      label: "Grok Build weekly",
      usedPercent: 0,
      remainingPercent: 100,
      resetsAt: "2026-09-20T00:00:00.000Z",
    },
  ]);
  expect(weeklyWindows("grok", { config: { currentPeriod: period } }, "grok-4.7", NOW)).toEqual([
    {
      label: "Grok weekly",
      usedPercent: 0,
      remainingPercent: 100,
      resetsAt: "2026-09-20T00:00:00.000Z",
    },
  ]);
  expect(weeklyWindows("grok", {}, "grok-4.7", NOW)).toEqual([]);
  for (const periodType of [
    "UNKNOWN_PERIOD",
    "USAGE_PERIOD_TYPE_BIWEEKLY",
    "biweekly",
    "bimonthly",
  ]) {
    expect(
      weeklyWindows(
        "grok",
        { config: { currentPeriod: { type: periodType, end: "2026-09-20T00:00:00Z" } } },
        "grok-4.7",
        NOW,
      ),
    ).toEqual([]);
  }
  expect(
    weeklyWindows(
      "agy",
      {
        command: {
          name: "usage",
          data: {
            groups: [
              {
                name: "Gemini Models",
                buckets: [
                  { window: "biweekly", remaining_fraction: 0.01 },
                  { window: "bimonthly", remaining_fraction: 0.01 },
                ],
              },
            ],
          },
        },
      },
      "gemini-3.8-flash-high",
      NOW,
    ),
  ).toEqual([]);
});

test("HTTP responses over 1 MiB are rejected as unavailable", async () => {
  const grokDir = grokHome("must-not-escape");
  const bigChunk = new Uint8Array(600_000).fill(97);
  const result = await checkQuota("grok", "grok-4.7", {
    env: { GROK_HOME: grokDir },
    request: async () => ({
      ok: true,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(bigChunk);
          controller.enqueue(bigChunk);
          controller.close();
        },
      }),
      json: async () => ({}),
    }),
  });
  expect(result.status).toBe("unavailable");
  expect(result.windows).toEqual([]);
});

test("Claude isolation env vars override inherited caller settings", async () => {
  const result = await checkQuota("claude", "claude-opus-5", {
    env: {
      ENABLE_CLAUDEAI_MCP_SERVERS: "true",
      CLAUDE_CODE_AUTO_CONNECT_IDE: "1",
      CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL: "0",
    },
    command: [
      process.execPath,
      "-e",
      `
      if (
        process.env.ENABLE_CLAUDEAI_MCP_SERVERS !== "false" ||
        process.env.CLAUDE_CODE_AUTO_CONNECT_IDE !== "0" ||
        process.env.CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL !== "1"
      ) process.exit(9);
      const reply = row => process.stdout.write(JSON.stringify(row) + "\\n");
      const lines = require("node:readline").createInterface({ input: process.stdin });
      lines.on("line", line => {
        const row = JSON.parse(line);
        if (row.request?.subtype === "initialize") {
          reply({ type: "control_response", response: { request_id: "1", subtype: "success", response: {} } });
        } else if (row.request?.subtype === "get_usage") {
          reply({ type: "control_response", response: { request_id: "2", subtype: "success", response: {
            rate_limits_available: true, rate_limits: { seven_day: { utilization: 10 } }
          } } });
        }
      });
    `,
    ],
  });
  expect(result.status).toBe("available");
  expect(result.windows).toEqual([
    { label: "Claude overall weekly", usedPercent: 10, remainingPercent: 90 },
  ]);
});

test("Cursor monthly uses the current model's pool, not the other pool", () => {
  const result = {
    billingCycleEnd: "1791596868000",
    planUsage: { autoPercentUsed: 96, apiPercentUsed: 100, totalPercentUsed: 14 },
    autoBucketModels: ["composer-2.5", "grok-4.5"],
  };
  expect(weeklyWindows("cursor", result, "grok-4.7-medium", NOW)).toEqual([
    {
      label: "Cursor Models monthly",
      usedPercent: 96,
      remainingPercent: 4,
      resetsAt: "2026-10-10T01:47:48.000Z",
    },
  ]);
  expect(weeklyWindows("cursor", result, "claude-opus-4-8", NOW)).toEqual([
    {
      label: "Cursor API monthly",
      usedPercent: 100,
      remainingPercent: 0,
      resetsAt: "2026-10-10T01:47:48.000Z",
    },
  ]);
});

/**
 * @param {string} token
 * @param {string} [expiresAt]
 */
function grokHome(token, expiresAt) {
  const dir = makeTempDir("grok-quota-");
  writeFileSync(
    join(dir, "auth.json"),
    JSON.stringify({
      acct: { key: token, expires_at: expiresAt ?? new Date(Date.now() + 86400000).toISOString() },
    }),
  );
  return dir;
}

/** @param {string} token */
function cursorAuth(token) {
  const dir = makeTempDir("cursor-quota-");
  const file = join(dir, "auth.json");
  writeFileSync(
    file,
    JSON.stringify({ accessToken: token, refreshToken: "refresh-must-not-escape" }),
  );
  return file;
}

/** @param {unknown} payload */
function jsonResponse(payload) {
  return async () => ({ ok: true, json: async () => payload });
}

test("Grok and Cursor HTTP reads return sanitized quota and apply a strict below-5 threshold", async () => {
  const grokDir = grokHome("must-not-escape");
  for (const used of [95, 96]) {
    const result = await checkQuota("grok", "grok-4.7", {
      env: { GROK_HOME: grokDir },
      request: jsonResponse({
        secret: "must-not-escape",
        config: {
          creditUsagePercent: 10,
          currentPeriod: {
            type: "USAGE_PERIOD_TYPE_WEEKLY",
            end: new Date(Date.now() + 7 * 86400000).toISOString(),
          },
          productUsage: [{ product: "GrokBuild", usagePercent: used }],
        },
      }),
    });
    expect(result.status).toBe("available");
    expect(result.lowQuota).toBe(used === 96);
    expect(JSON.stringify(result)).not.toContain("must-not-escape");
  }
  const auth = cursorAuth("must-not-escape");
  for (const used of [95, 96]) {
    const result = await checkQuota("cursor", "composer-2.5", {
      env: { CURSOR_AUTH_FILE: auth },
      request: jsonResponse({
        secret: "must-not-escape",
        billingCycleEnd: String(Date.now() + 30 * 86400000),
        planUsage: { autoPercentUsed: used, apiPercentUsed: 100 },
      }),
    });
    expect(result.status).toBe("available");
    expect(result.lowQuota).toBe(used === 96);
    expect(JSON.stringify(result)).not.toContain("must-not-escape");
  }
});

test("expired, missing and stalled Grok/Cursor checks remain unknown", async () => {
  const expired = grokHome("must-not-escape", "2000-01-01T00:00:00Z");
  let called = false;
  const expiredResult = await checkQuota("grok", "grok-4.7", {
    env: { GROK_HOME: expired },
    request: async () => {
      called = true;
      return jsonResponse({})();
    },
  });
  expect(called).toBe(false);
  expect(expiredResult.status).toBe("unavailable");
  const missing = await checkQuota("cursor", "composer-2.5", {
    env: { CURSOR_AUTH_FILE: join(tmpdir(), "missing-cursor-auth.json") },
    request: async () => {
      throw new Error("should-not-run");
    },
  });
  expect(missing.status).toBe("unavailable");
  const start = Date.now();
  const stalled = await checkQuota("grok", "grok-4.7", {
    env: { GROK_HOME: grokHome("must-not-escape") },
    timeoutMs: 80,
    request: (_url, opts) =>
      new Promise((_, reject) => {
        opts?.signal?.addEventListener("abort", () => reject(opts.signal?.reason));
      }),
  });
  expect(Date.now() - start).toBeLessThan(2000);
  expect(stalled.status).toBe("unavailable");
});

test("stalled, malformed and failed children finish bounded and return unknown", async () => {
  for (const provider of ["codex", "agy"]) {
    for (const script of [
      "setInterval(() => {}, 1000)",
      "console.log('not-json')",
      "process.exit(3)",
    ]) {
      const start = Date.now();
      const result = await checkQuota(
        provider,
        provider === "codex" ? "gpt-6-astra" : "gemini-3.8-flash-high",
        {
          command: [process.execPath, "-e", script],
          timeoutMs: 80,
        },
      );
      expect(Date.now() - start).toBeLessThan(2000);
      expect(result.status).toBe("unavailable");
      expect(result.windows).toEqual([]);
      expect(result.lowQuota).toBe(false);
    }
  }
});

test("a child that answers and exits before the usage request returns unknown", async () => {
  const reply = JSON.stringify(JSON.stringify({ id: 1, result: {} }));
  const command = [process.execPath, "-e", `console.log(${reply}); process.exit(0)`];
  // The pipe breaks only when the child exits before the second request, so try it often.
  const statuses = await Promise.all(
    Array.from({ length: 10 }, async () => {
      const seen = new Set();
      for (let i = 0; i < 6; i++) {
        seen.add((await checkQuota("codex", "gpt-6-astra", { command, timeoutMs: 2000 })).status);
      }
      return [...seen].join();
    }),
  );
  expect(statuses).toEqual(Array(10).fill("unavailable"));
});

test("deadline exits the process even when a descendant inherits stdout", async () => {
  const start = Date.now();
  const scriptPath = join(import.meta.dir, "..", "scripts", "check-quota.ts");
  const child = Bun.spawn(
    [
      process.execPath,
      "-e",
      `import { checkQuota } from ${JSON.stringify(scriptPath)};
       const r = await checkQuota("agy", "gemini-3.8-flash-high", {
         command: [process.execPath, "-e", 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 2500)"], { stdio: ["ignore", "inherit", "ignore"], detached: true }).unref(); setInterval(() => {}, 1000);'],
         timeoutMs: 120,
       });
       console.log(JSON.stringify(r));`,
    ],
    { stdin: "ignore", stdout: "pipe", stderr: "pipe" },
  );
  const out = await new Response(child.stdout).text();
  const code = await child.exited;
  expect(code).toBe(0);
  expect(Date.now() - start).toBeLessThan(1500);
  const result = JSON.parse(out.trim());
  expect(result.status).toBe("unavailable");
  expect(result.windows).toEqual([]);
});

test("AGY ignores valid low-quota JSON when the command exits nonzero", async () => {
  const payload = JSON.stringify({
    command: {
      name: "usage",
      data: {
        groups: [
          {
            name: "Gemini Models",
            buckets: [
              { window: "weekly", remaining_fraction: 0.04, reset_time: "2099-01-01T00:00:00Z" },
            ],
          },
        ],
      },
    },
  });
  const ok = await checkQuota("agy", "gemini-3.8-flash-high", {
    command: [process.execPath, "-e", `console.log(${JSON.stringify(payload)})`],
  });
  expect(ok.status).toBe("available");
  expect(ok.lowQuota).toBe(true);
  const failed = await checkQuota("agy", "gemini-3.8-flash-high", {
    command: [process.execPath, "-e", `console.log(${JSON.stringify(payload)}); process.exit(3)`],
  });
  expect(failed.status).toBe("unavailable");
  expect(failed.windows).toEqual([]);
  expect(failed.lowQuota).toBe(false);
});
