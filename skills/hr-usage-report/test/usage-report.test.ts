import { afterEach, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { check, render, type ReportData } from "../scripts/render-report.ts";
import {
  claudeProjectRoots,
  claudeRequests,
  codexRequests,
  codexSessionRoots,
  formatReport,
  opencodeRequests,
  priceFor,
  requestCost,
  summarize,
  type Prices,
  type Request,
} from "../scripts/usage-by-model.ts";

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

const prices: Prices = {
  anthropic: {
    models: {
      "claude-haiku-5-5": {
        cost: {
          input: 0.1,
          output: 0.5,
          cache_read: 0.01,
          cache_write: 0.125,
          tiers: [
            {
              input: 0.5,
              output: 2.5,
              cache_read: 0.05,
              cache_write: 0.625,
              tier: { type: "context", size: 100000 },
            },
          ],
        },
      },
      "claude-fable-5-1": { cost: { input: 10, output: 50, cache_read: 1, cache_write: 12.5 } },
    },
  },
  openai: {
    models: {
      "gpt-6.1-sol": { cost: { input: 2, output: 10, cache_read: 0.1, cache_write: 2.5 } },
    },
  },
};

describe("usage-by-model", () => {
  test("a request past the context tier is priced at the tier's rates", () => {
    const price = priceFor(prices, "claude-haiku-5-5")!;
    expect(
      requestCost(price, { fresh: 0, output: 1_000_000, cacheRead: 50_000, cacheWrite: 0 }),
    ).toBeCloseTo(0.5005, 6);
    expect(
      requestCost(price, { fresh: 0, output: 1_000_000, cacheRead: 150_000, cacheWrite: 0 }),
    ).toBeCloseTo(2.5075, 6);
  });

  test("the largest exceeded context tier applies whatever the list order", () => {
    const price = {
      input: 1,
      output: 1,
      tiers: [
        { input: 3, output: 3, cache_read: 3, tier: { type: "context", size: 200_000 } },
        { input: 2, output: 2, cache_read: 2, tier: { type: "context", size: 100_000 } },
      ],
    };
    expect(
      requestCost(price, { fresh: 0, output: 0, cacheRead: 1_000_000, cacheWrite: 0 }),
    ).toBeCloseTo(3, 6);
  });

  test("Claude streamed duplicates count once, advisor calls split out, synthetic replies skipped", () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-claude-"));
    mkdirSync(join(dir, "p"));
    const usage = {
      input_tokens: 10,
      output_tokens: 100,
      cache_read_input_tokens: 1000,
      cache_creation_input_tokens: 0,
      iterations: [
        {
          type: "advisor_message",
          model: "claude-fable-5-1",
          input_tokens: 5000,
          output_tokens: 500,
        },
      ],
    };
    const entry = {
      timestamp: "2026-10-09T12:00:00Z",
      requestId: "r1",
      sessionId: "s1",
      message: { id: "m1", model: "claude-haiku-5-5", usage },
    };
    const synthetic = {
      timestamp: "2026-10-09T12:01:00Z",
      sessionId: "s1",
      message: { id: "m2", model: "<synthetic>", usage: { input_tokens: 0 } },
    };
    writeFileSync(
      join(dir, "p", "s1.jsonl"),
      [entry, entry, synthetic].map((e) => JSON.stringify(e)).join("\n"),
    );
    const reqs = claudeRequests(dir, 0);
    expect(reqs.map((r) => `${r.model}/${r.role}`)).toEqual([
      "claude-haiku-5-5/main",
      "claude-fable-5-1/advisor",
    ]);
    const s = summarize(reqs, prices);
    expect(s.rows[0]?.model).toBe("claude-fable-5-1");
    expect(s.unpriced).toEqual([]);
  });

  test("transcript roots cover every Claude config directory once, links included", () => {
    const home = mkdtempSync(join(tmpdir(), "usage-home-"));
    for (const name of [".claude", ".claude_alt", ".claude-other", ".codex"]) {
      mkdirSync(join(home, name, "projects"), { recursive: true });
    }
    symlinkSync(join(home, ".claude", "projects"), join(home, ".claude_linked"));
    mkdirSync(join(home, ".claude_empty"));
    writeFileSync(join(home, ".claude.json"), "{}");
    expect(claudeProjectRoots(home).map((root) => root.slice(home.length))).toEqual(
      [".claude", ".claude-other", ".claude_alt"].map((name) => sep + join(name, "projects")),
    );
    const entry = (id: string) =>
      JSON.stringify({
        timestamp: "2026-10-09T12:00:00Z",
        sessionId: id,
        message: { id, model: "claude-haiku-5-5", usage: { input_tokens: 1, output_tokens: 1 } },
      });
    writeFileSync(join(home, ".claude", "projects", "a.jsonl"), entry("a"));
    mkdirSync(join(home, ".claude_alt", "projects", "p"));
    writeFileSync(join(home, ".claude_alt", "projects", "p", "b.jsonl"), entry("b"));
    expect(claudeRequests(claudeProjectRoots(home), 0)).toHaveLength(2);
  });

  test("a response streamed over several lines counts its final output and advisor calls", () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-stream-"));
    mkdirSync(join(dir, "p", "s1", "subagents"), { recursive: true });
    const line = (output: number, iterations?: object[]) =>
      JSON.stringify({
        timestamp: "2026-10-09T12:00:00Z",
        requestId: "r1",
        isSidechain: true,
        sessionId: "s1",
        message: {
          id: "m1",
          model: "claude-opus-5-5",
          usage: { input_tokens: 10, output_tokens: output, iterations },
        },
      });
    writeFileSync(
      join(dir, "p", "s1", "subagents", "agent-a.jsonl"),
      [
        line(4),
        line(300),
        line(4630, [
          { type: "message", model: "claude-opus-5-5", input_tokens: 10, output_tokens: 4630 },
          {
            type: "advisor_message",
            model: "claude-fable-5-1",
            input_tokens: 90_000,
            output_tokens: 700,
          },
        ]),
      ].join("\n"),
    );
    const reqs = claudeRequests(dir, 0);
    expect(reqs.map((r) => `${r.model}/${r.role}/${r.output}`)).toEqual([
      "claude-opus-5-5/subagent/4630",
      "claude-fable-5-1/advisor/700",
    ]);
  });

  test("Codex cached input is not counted again as fresh input; model comes from the turn context", () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-codex-"));
    const lines = [
      { type: "session_meta", payload: { id: "c1" } },
      { type: "turn_context", payload: { model: "gpt-6.1-sol" } },
      {
        type: "token_usage_record",
        timestamp: "2026-10-09T12:00:00Z",
        payload: { usage: { input_tokens: 1000, cached_input_tokens: 800, output_tokens: 50 } },
      },
    ];
    writeFileSync(join(dir, "rollout-1.jsonl"), lines.map((e) => JSON.stringify(e)).join("\n"));
    const [r] = codexRequests(dir, 0);
    expect(r).toMatchObject({
      model: "gpt-6.1-sol",
      fresh: 200,
      cacheRead: 800,
      output: 50,
      session: "c1",
    });
  });

  test("Codex token_count events count once each when a rollout has no usage records", () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-codex-events-"));
    const usage = { input_tokens: 1000, cached_input_tokens: 800, output_tokens: 50 };
    const event = (total: number) => ({
      type: "event_msg",
      timestamp: "2026-10-09T12:00:00Z",
      payload: {
        type: "token_count",
        info: { last_token_usage: usage, total_token_usage: { total_tokens: total } },
      },
    });
    const lines = [
      { type: "turn_context", payload: { model: "gpt-6.1-sol" } },
      event(1050),
      event(1050), // repeated for a rate-limit update only
      event(2100),
    ];
    writeFileSync(join(dir, "rollout-2.jsonl"), lines.map((e) => JSON.stringify(e)).join("\n"));
    expect(codexRequests(dir, 0).map((r) => r.fresh)).toEqual([200, 200]);

    const record = {
      type: "token_usage_record",
      timestamp: "2026-10-09T12:00:00Z",
      payload: { usage },
    };
    writeFileSync(
      join(dir, "rollout-2.jsonl"),
      [...lines, record].map((e) => JSON.stringify(e)).join("\n"),
    );
    expect(codexRequests(dir, 0)).toHaveLength(1);

    // An older token_usage_record before `since` does not suppress an advancing in-window token_count event,
    // and deduplication keeps the extended copy in either root scan order.
    const cutoff = Date.parse("2026-10-09T12:00:00Z");
    const prefixDir = tempDir("usage-codex-prefix-");
    const extendedDir = tempDir("usage-codex-extended-");
    const prefixLines = [
      { type: "session_meta", payload: { id: "s-resumed" } },
      { type: "turn_context", payload: { model: "gpt-6.1-sol" } },
      {
        type: "token_usage_record",
        timestamp: "2026-10-09T11:59:59Z",
        payload: { usage },
      },
    ];
    writeFileSync(
      join(prefixDir, "rollout-prefix.jsonl"),
      prefixLines.map((e) => JSON.stringify(e)).join("\n"),
    );
    writeFileSync(
      join(extendedDir, "rollout-extended.jsonl"),
      [...prefixLines, event(2100)].map((e) => JSON.stringify(e)).join("\n"),
    );
    expect(codexRequests([prefixDir, extendedDir], cutoff).map((r) => r.fresh)).toEqual([200]);
    expect(codexRequests([extendedDir, prefixDir], cutoff).map((r) => r.fresh)).toEqual([200]);
  });

  test("Codex roots cover default and sibling config dirs, archived sessions and deduplicate links and copies", () => {
    const home = tempDir("usage-codex-home-");
    mkdirSync(join(home, ".codex", "sessions"), { recursive: true });
    mkdirSync(join(home, ".codex_alt", "sessions"), { recursive: true });
    mkdirSync(join(home, ".codex_alt", "archived_sessions"), { recursive: true });
    mkdirSync(join(home, ".codex-other", "archived_sessions"), { recursive: true });
    mkdirSync(join(home, ".claude", "sessions"), { recursive: true });
    symlinkSync(join(home, ".codex_alt"), join(home, ".codex_linked"));
    writeFileSync(join(home, ".codex-note"), "not a directory");

    const roots = codexSessionRoots(home);
    expect(roots.map((root) => root.slice(home.length))).toEqual([
      sep + join(".codex", "sessions"),
      sep + join(".codex-other", "archived_sessions"),
      sep + join(".codex_alt", "sessions"),
      sep + join(".codex_alt", "archived_sessions"),
    ]);

    const rollout = (id: string, input: number) =>
      [
        { type: "session_meta", payload: { id } },
        { type: "turn_context", payload: { model: "gpt-6.1-sol" } },
        {
          type: "token_usage_record",
          timestamp: "2026-10-09T12:00:00Z",
          payload: { usage: { input_tokens: input, cached_input_tokens: 0, output_tokens: 10 } },
        },
      ]
        .map((e) => JSON.stringify(e))
        .join("\n");

    writeFileSync(join(home, ".codex", "sessions", "a.jsonl"), rollout("s-a", 100));
    writeFileSync(join(home, ".codex_alt", "sessions", "b.jsonl"), rollout("s-b", 200));
    // Duplicate copy of s-b in archived_sessions with a second turn: fuller copy wins once.
    writeFileSync(
      join(home, ".codex_alt", "archived_sessions", "b.jsonl"),
      `${rollout("s-b", 200)}\n${JSON.stringify({
        type: "token_usage_record",
        timestamp: "2026-10-09T12:05:00Z",
        payload: { usage: { input_tokens: 300, cached_input_tokens: 0, output_tokens: 15 } },
      })}`,
    );
    writeFileSync(join(home, ".codex-other", "archived_sessions", "c.jsonl"), rollout("s-c", 400));

    // Passing overlapping roots counts each rollout once.
    const reqs = codexRequests([...roots, join(home, ".codex_alt")], 0);
    expect(reqs.map((r) => `${r.session}:${r.fresh}`).sort()).toEqual([
      "s-a:100",
      "s-b:200",
      "s-b:300",
      "s-c:400",
    ]);
  });

  test("OpenCode reads v2 session_message and legacy message without double-counting migrated rows", () => {
    const dir = tempDir("usage-opencode-mixed-");
    const dbPath = join(dir, "opencode.db");
    const db = new Database(dbPath);
    try {
      db.run(`
        create table session (id text primary key, parent_id text);
        create table message (id text primary key, session_id text not null, time_created integer not null, data text not null);
        create table session_v2 (
          id text primary key,
          parent_id text,
          model text,
          time_created integer not null,
          tokens_input integer default 0,
          tokens_output integer default 0,
          tokens_reasoning integer default 0,
          tokens_cache_read integer default 0,
          tokens_cache_write integer default 0
        );
        create table session_message (
          id text primary key,
          session_id text not null,
          type text not null,
          time_created integer not null,
          data text not null
        );
      `);
      // Session migrated from v1 to v2 (same message id in both tables -> must count once).
      db.run("insert into session (id, parent_id) values ('s-mig', null), ('s-leg', 's-mig')");
      db.run(
        "insert into session_v2 (id, parent_id, model, time_created, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          "s-mig",
          null,
          JSON.stringify({ id: "gpt-6.1-sol", providerID: "openai" }),
          1000,
          500,
          50,
          10,
          100,
          0,
        ],
      );
      db.run(
        "insert into session_v2 (id, parent_id, model, time_created, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          "s-sub",
          "s-mig",
          JSON.stringify({ id: "unpriced-v2-model", providerID: "opencode-go" }),
          2000,
          300,
          40,
          20,
          50,
          5,
        ],
      );
      // Session with positive v2 counters, no assistant messages, and a retained legacy user prompt.
      db.run("insert into session (id, parent_id) values ('s-counter-only', null)");
      db.run(
        "insert into session_v2 (id, parent_id, model, time_created, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ["s-counter-only", null, null, 3000, 120, 30, 10, 40, 0],
      );
      db.run("insert into message (id, session_id, time_created, data) values (?, ?, ?, ?)", [
        "m-counter-user",
        "s-counter-only",
        3000,
        JSON.stringify({ role: "user", text: "prompt only" }),
      ]);
      // Session with legacy assistant message and also positive v2 counters -> legacy message wins, no double count.
      db.run(
        "insert into session_v2 (id, parent_id, model, time_created, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write) values (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
          "s-leg",
          "s-mig",
          JSON.stringify({ id: "claude-haiku-5-5", providerID: "anthropic" }),
          1500,
          70,
          12,
          3,
          20,
          4,
        ],
      );

      // Migrated message present in both legacy `message` and v2 `session_message`.
      db.run("insert into message (id, session_id, time_created, data) values (?, ?, ?, ?)", [
        "m-mig",
        "s-mig",
        1000,
        JSON.stringify({
          role: "assistant",
          modelID: "gpt-6.1-sol",
          providerID: "openai",
          tokens: { input: 500, output: 50, reasoning: 10, cache: { read: 100, write: 0 } },
        }),
      ]);
      db.run(
        "insert into session_message (id, session_id, type, time_created, data) values (?, ?, ?, ?, ?)",
        [
          "m-mig",
          "s-mig",
          "assistant",
          1000,
          JSON.stringify({
            model: { id: "gpt-6.1-sol", providerID: "openai" },
            tokens: { input: 500, output: 50, reasoning: 10, cache: { read: 100, write: 0 } },
          }),
        ],
      );
      // v2-only assistant message (subagent + unpriced model) and an errored assistant message without tokens.
      db.run(
        "insert into session_message (id, session_id, type, time_created, data) values (?, ?, ?, ?, ?)",
        [
          "m-v2-sub",
          "s-sub",
          "assistant",
          2000,
          JSON.stringify({
            model: { id: "unpriced-v2-model", providerID: "opencode-go" },
            tokens: { input: 300, output: 40, reasoning: 20, cache: { read: 50, write: 5 } },
          }),
        ],
      );
      db.run(
        "insert into session_message (id, session_id, type, time_created, data) values (?, ?, ?, ?, ?)",
        [
          "m-v2-err",
          "s-sub",
          "assistant",
          2500,
          JSON.stringify({ model: { id: "unpriced-v2-model" }, finish: "error" }),
        ],
      );
      // Legacy-only message not present in session_message.
      db.run("insert into message (id, session_id, time_created, data) values (?, ?, ?, ?)", [
        "m-leg-only",
        "s-leg",
        1500,
        JSON.stringify({
          role: "assistant",
          modelID: "claude-haiku-5-5",
          providerID: "anthropic",
          tokens: { input: 70, output: 12, reasoning: 3, cache: { read: 20, write: 4 } },
        }),
      ]);
    } finally {
      db.close();
    }

    const reqs = opencodeRequests(dbPath, 500);
    expect(
      reqs.map((r) => `${r.session}/${r.model}/${r.role}/${r.fresh}/${r.output}`).sort(),
    ).toEqual([
      "s-counter-only/unknown/main/120/40",
      "s-leg/claude-haiku-5-5/subagent/70/15",
      "s-mig/gpt-6.1-sol/main/500/60",
      "s-sub/unpriced-v2-model/subagent/300/60",
    ]);
    const summary = summarize(reqs, prices);
    expect(summary.unpriced.sort()).toEqual(["unknown", "unpriced-v2-model"]);
  });

  test("OpenCode handles v2-only and legacy-only schemas without crashing", () => {
    const dir = tempDir("usage-opencode-schemas-");

    const v2Path = join(dir, "v2.db");
    const v2 = new Database(v2Path);
    try {
      v2.run(`
        create table session_v2 (id text primary key, parent_id text, time_created integer not null);
        create table session_message (id text primary key, session_id text not null, type text not null, time_created integer not null, data text not null);
      `);
      v2.run("insert into session_v2 values ('s1', null, 1000)");
      v2.run("insert into session_message values ('m1', 's1', 'assistant', 1000, ?)", [
        JSON.stringify({
          model: { id: "gpt-6.1-sol", providerID: "openai" },
          tokens: { input: 200, output: 20, reasoning: 5, cache: { read: 80, write: 0 } },
        }),
      ]);
    } finally {
      v2.close();
    }
    expect(opencodeRequests(v2Path, 0)).toHaveLength(1);

    const legPath = join(dir, "legacy.db");
    const leg = new Database(legPath);
    try {
      leg.run(`
        create table session (id text primary key, parent_id text);
        create table message (id text primary key, session_id text not null, time_created integer not null, data text not null);
      `);
      leg.run("insert into session values ('s1', null)");
      leg.run("insert into message values ('m1', 's1', 1000, ?)", [
        JSON.stringify({
          role: "assistant",
          modelID: "gpt-6.1-sol",
          providerID: "openai",
          tokens: { input: 100, output: 10, cache: { read: 50, write: 0 } },
        }),
      ]);
    } finally {
      leg.close();
    }
    expect(opencodeRequests(legPath, 0)).toHaveLength(1);
  });

  test("OpenCode counter-only sessions keep token totals without inventing requests, context, or tiered rates", () => {
    const dir = tempDir("usage-opencode-aggregate-");
    const dbPath = join(dir, "agg.db");
    const db = new Database(dbPath);
    try {
      db.run(`
        create table session_v2 (
          id text primary key,
          parent_id text,
          model text,
          time_created integer not null,
          tokens_input integer default 0,
          tokens_output integer default 0,
          tokens_reasoning integer default 0,
          tokens_cache_read integer default 0,
          tokens_cache_write integer default 0
        );
      `);
      // 120k total input exceeds claude-haiku-5-5's 100k context tier: cost is indeterminate, not higher-tier.
      db.run("insert into session_v2 values (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
        "s-tiered",
        null,
        JSON.stringify({ id: "claude-haiku-5-5", providerID: "anthropic" }),
        1000,
        120_000,
        10_000,
        0,
        0,
        0,
      ]);
      // Non-tiered model can still be priced linearly while excluding request/context counts.
      db.run("insert into session_v2 values (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
        "s-linear",
        null,
        JSON.stringify({ id: "gpt-6.1-sol", providerID: "openai" }),
        2000,
        500_000,
        100_000,
        0,
        0,
        0,
      ]);
    } finally {
      db.close();
    }

    const reqs = opencodeRequests(dbPath, 0);
    expect(reqs.every((r) => r.aggregate === true)).toBe(true);
    const summary = summarize(reqs, prices);
    const tiered = summary.rows.find((r) => r.model === "claude-haiku-5-5")!;
    expect(tiered).toMatchObject({
      requests: 0,
      fresh: 120_000,
      output: 10_000,
      cost: null,
      sharePct: null,
    });
    const linear = summary.rows.find((r) => r.model === "gpt-6.1-sol")!;
    expect(linear).toMatchObject({
      requests: 0,
      fresh: 500_000,
      output: 100_000,
      cost: 2,
    });
    expect(summary.unpriced).toEqual([]);
    expect(summary.costIndeterminate).toBe(true);
    expect(summary.listCostTotal).toBe(2);
    expect(summary.context.opencode).toEqual({
      requestP50: 0,
      requestP90: 0,
      sessionStartP50: 0,
      sessions: 0,
    });

    // Adding a tier-ambiguous aggregate before or after a $4 priced request keeps the $4 known subtotal
    // in listCostTotal and denominator, while flagging full total as indeterminate in JSON and text.
    const pricedReq: Request = {
      provider: "opencode",
      priceProvider: "anthropic",
      model: "claude-haiku-5-5",
      role: "main",
      session: "s-priced",
      t: 1500,
      fresh: 0,
      output: 8_000_000,
      cacheRead: 0,
      cacheWrite: 0,
    };
    const otherGroup: Request = {
      provider: "codex",
      priceProvider: "openai",
      model: "gpt-6.1-sol",
      role: "main",
      session: "s-other",
      t: 1600,
      fresh: 0,
      output: 600_000,
      cacheRead: 0,
      cacheWrite: 0,
    };
    const tieredAgg = reqs.find((r) => r.model === "claude-haiku-5-5")!;
    for (const ordered of [
      [pricedReq, tieredAgg, otherGroup],
      [tieredAgg, pricedReq, otherGroup],
    ]) {
      const mixed = summarize(ordered, prices);
      expect(mixed.listCostTotal).toBe(10);
      expect(mixed.costIndeterminate).toBe(true);
      const haikuRow = mixed.rows.find((r) => r.model === "claude-haiku-5-5")!;
      expect(haikuRow).toMatchObject({ requests: 1, cost: null, knownCost: 4, sharePct: null });
      const codexRow = mixed.rows.find((r) => r.model === "gpt-6.1-sol")!;
      expect(codexRow).toMatchObject({ cost: 6, sharePct: 60 });
      const text = formatReport({
        since: "2026-10-09T00:00:00.000Z",
        providers: ["codex", "opencode"],
        requests: ordered.filter((r) => !r.aggregate).length,
        ...mixed,
      });
      expect(text).toContain("known list total $10 (full total indeterminate)");
    }

    // Small costs compute sharePct from unrounded knownCost so rounding never exceeds 100%.
    for (const outputTokens of [490, 500, 510]) {
      const tiny = summarize(
        [
          {
            provider: "codex",
            priceProvider: "openai",
            model: "gpt-6.1-sol",
            role: "main",
            session: "s-tiny",
            t: 1700,
            fresh: 0,
            output: outputTokens,
            cacheRead: 0,
            cacheWrite: 0,
          },
        ],
        prices,
      );
      expect(tiny.rows[0]?.sharePct).toBe(100);
    }
  });
});

describe("render-report", () => {
  const example = JSON.parse(
    readFileSync(join(import.meta.dir, "..", "assets", "example-report.json"), "utf8"),
  ) as ReportData;

  test("the bundled example passes its own checks", () => {
    expect(check(example)).toEqual([]);
  });

  test("a fourth colored series is rejected", () => {
    const bad = {
      ...example,
      series: { ...example.series, extra: { name: "Model X", slot: 2 } },
    };
    expect(check(bad).join("\n")).toContain("at most 3 colored series");
  });

  test("an undeclared series key is reported", () => {
    const bad = { ...example, sections: [{ type: "bars", rows: [{ key: "gemini" }] }] };
    expect(check(bad).join("\n")).toContain("series key gemini is not declared");
  });

  test("text that would close the data script is escaped", () => {
    const html = render({ ...example, title: "</script><b>x" }, "<script>__REPORT_DATA__</script>");
    expect(html).not.toContain("</script><b>");
  });
});
