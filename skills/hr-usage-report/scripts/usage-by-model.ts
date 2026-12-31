#!/usr/bin/env bun
// Where did model usage go? Totals local transcript usage per provider, model and
// role (main session, subagent, advisor) over a window, priced at models.dev list
// rates, and reports context size per request and at session start.
//
//   bun usage-by-model.ts [--days N | --since ISO] [--providers claude,codex,opencode]
//                         [--claude-projects dir,dir] [--codex-sessions dir,dir]
//                         [--opencode-db path] [--prices models-dev.json] [--json]
//
// List price stands in for subscription quota; providers do not publish the
// conversion. Read the shares beside the provider's live quota readings, not as an
// invoice. Method and report shape: ../SKILL.md.
import { Database } from "bun:sqlite";
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type Tokens = { fresh: number; output: number; cacheRead: number; cacheWrite: number };
export type Request = Tokens & {
  provider: string;
  priceProvider?: string;
  model: string;
  role: string;
  session: string;
  t: number;
  /** True for session-level counter fallbacks that lack a per-request breakdown. */
  aggregate?: boolean;
};
type Rate = { input: number; output: number; cache_read?: number; cache_write?: number };
type PriceEntry = Rate & { tiers?: (Rate & { tier: { type: string; size: number } })[] };
export type Prices = Record<string, { models?: Record<string, { cost?: PriceEntry }> }>;

const PRICE_ORDER = ["anthropic", "openai", "google", "xai", "opencode", "opencode-go"];

/** models.dev entry for a model id, trying the recorded provider first, then known vendors. */
export function priceFor(prices: Prices, model: string, provider?: string): PriceEntry | undefined {
  const id = model.replace(/\[.*\]$/, "").replace(/-\d{8}$/, "");
  for (const p of [provider, ...PRICE_ORDER]) {
    const cost = p ? prices[p]?.models?.[id]?.cost : undefined;
    if (cost) {
      return cost;
    }
  }
  return undefined;
}

/** List cost of one request; long-context tiers apply when the request's context exceeds their size. */
export function requestCost(price: PriceEntry, r: Tokens): number {
  const ctx = r.fresh + r.cacheRead + r.cacheWrite;
  let rate: Rate = price;
  // The largest exceeded tier applies, whatever order the price list gives.
  let size = -1;
  for (const tier of price.tiers ?? []) {
    if (tier.tier.type === "context" && ctx > tier.tier.size && tier.tier.size > size) {
      rate = tier;
      size = tier.tier.size;
    }
  }
  const cr = rate.cache_read ?? rate.input * 0.1;
  const cw = rate.cache_write ?? rate.input * 1.25;
  return (
    (r.fresh * rate.input + r.output * rate.output + r.cacheRead * cr + r.cacheWrite * cw) / 1e6
  );
}

/** The result, or undefined when the file or directory is gone: transcripts are deleted while this reads. */
function unlessGone<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

/** Every `.jsonl` file under a directory changed at or after `since` (ms). */
export function* jsonlFiles(dir: string, since: number): Generator<string> {
  for (const name of unlessGone(() => readdirSync(dir)) ?? []) {
    const path = join(dir, name);
    const st = unlessGone(() => statSync(path));
    if (st?.isDirectory()) {
      yield* jsonlFiles(path, since);
    } else if (name.endsWith(".jsonl") && st && st.mtimeMs >= since) {
      yield path;
    }
  }
}

/** The parsed lines of a transcript, only those containing `text` when it is given. */
export function* jsonLines(path: string, text = ""): Generator<unknown> {
  for (const line of (unlessGone(() => readFileSync(path, "utf8")) ?? "").split("\n")) {
    if (!line.trim() || !line.includes(text)) {
      continue;
    }
    let entry: unknown;
    try {
      entry = JSON.parse(line);
    } catch {
      // A partially written last line is skipped.
      continue;
    }
    yield entry;
  }
}

/**
 * Whether a transcript file is one of a session's separate subagent transcripts. Windows joins
 * these with backslashes, so test the path's segments instead of a "/subagents/" substring.
 */
export const isSubagentTranscript = (path: string) => path.split(/[\\/]/).includes("subagents");

type ClaudeUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  iterations?: (ClaudeUsage & { type?: string; model?: string })[];
};
type ClaudeEntry = {
  timestamp?: string;
  requestId?: string;
  isSidechain?: boolean;
  sessionId?: string;
  message?: { id?: string; model?: string; usage?: ClaudeUsage };
};

const claudeTokens = (u: ClaudeUsage): Tokens => ({
  fresh: u.input_tokens ?? 0,
  output: u.output_tokens ?? 0,
  cacheRead: u.cache_read_input_tokens ?? 0,
  cacheWrite: u.cache_creation_input_tokens ?? 0,
});

/**
 * Claude Code transcript roots under a home directory: the default `~/.claude/projects` and the
 * `projects` directory of every other `~/.claude*` configuration directory, such as a separate
 * `CLAUDE_CONFIG_DIR` used for a gateway. A directory reached through a link counts once.
 */
export function claudeProjectRoots(home: string): string[] {
  const roots = new Map<string, string>();
  for (const name of readdirSync(home).sort()) {
    if (name !== ".claude" && !name.startsWith(".claude_") && !name.startsWith(".claude-")) {
      continue;
    }
    const root = join(home, name, "projects");
    if (existsSync(root)) {
      roots.set(realpathSync(root), root);
    }
  }
  return [...roots.values()];
}

type ClaudeMessage = NonNullable<ClaudeEntry["message"]>;

/**
 * Claude Code transcripts: one row per API response, advisor calls split out. A response is
 * written once per streamed block: the first line carries the usage at the start of the stream
 * (a few output tokens, no advisor iterations) and later lines carry the final figures, so the
 * line with the most output tokens is kept, and advisor iterations from whichever line has them.
 */
export function claudeRequests(roots: string | string[], since: number): Request[] {
  type Seen = {
    model: string;
    role: string;
    session: string;
    t: number;
    usage: ClaudeUsage;
    iterations: NonNullable<ClaudeUsage["iterations"]>;
  };
  const responses = new Map<string, Seen>();
  const files = (Array.isArray(roots) ? roots : [roots]).flatMap((root) =>
    Array.from(jsonlFiles(root, since)),
  );
  for (const file of files) {
    const fileRole = isSubagentTranscript(file) ? "subagent" : "main";
    for (const raw of jsonLines(file, "usage")) {
      const e = raw as ClaudeEntry;
      const m: ClaudeMessage | undefined = e.message;
      const t = Date.parse(e.timestamp ?? "");
      // `<synthetic>` marks Claude Code's locally generated replies; they carry no usage.
      if (!m?.id || !m.usage || !m.model || m.model === "<synthetic>" || !(t >= since)) {
        continue;
      }
      const key = `${m.id}|${e.requestId ?? ""}`;
      const seen = responses.get(key);
      const iterations = m.usage.iterations ?? [];
      if (!seen) {
        responses.set(key, {
          model: m.model,
          role: e.isSidechain ? "subagent" : fileRole,
          session: e.sessionId ?? file,
          t,
          usage: m.usage,
          iterations,
        });
        continue;
      }
      if ((m.usage.output_tokens ?? 0) > (seen.usage.output_tokens ?? 0)) {
        seen.usage = m.usage;
      }
      if (iterations.length > 0) {
        seen.iterations = iterations;
      }
    }
  }
  const out: Request[] = [];
  for (const r of responses.values()) {
    out.push({
      provider: "claude",
      priceProvider: "anthropic",
      model: r.model,
      role: r.role,
      session: r.session,
      t: r.t,
      ...claudeTokens(r.usage),
    });
    for (const it of r.iterations) {
      if (it.type !== "advisor_message" || !it.model) {
        continue;
      }
      out.push({
        provider: "claude",
        priceProvider: "anthropic",
        model: it.model,
        role: "advisor",
        session: r.session,
        t: r.t,
        ...claudeTokens(it),
      });
    }
  }
  return out;
}

type CodexUsage = {
  input_tokens?: number;
  cached_input_tokens?: number;
  cache_write_input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
};
type CodexLine = {
  type?: string;
  timestamp?: string;
  payload?: {
    type?: string;
    model?: string;
    usage?: CodexUsage;
    info?: { last_token_usage?: CodexUsage; total_token_usage?: CodexUsage } | null;
    source?: unknown;
    id?: string;
  };
};

/**
 * Codex rollout roots under a home directory: `sessions` and `archived_sessions` under `~/.codex`
 * and every sibling `~/.codex_*` or `~/.codex-*` configuration directory (such as a separate
 * `CODEX_HOME`). A directory reached through a link counts once.
 */
export function codexSessionRoots(home: string): string[] {
  const roots = new Map<string, string>();
  for (const name of (unlessGone(() => readdirSync(home)) ?? []).sort()) {
    if (name !== ".codex" && !name.startsWith(".codex_") && !name.startsWith(".codex-")) {
      continue;
    }
    for (const sub of ["sessions", "archived_sessions"]) {
      const root = join(home, name, sub);
      if (!existsSync(root) || !unlessGone(() => statSync(root))?.isDirectory()) {
        continue;
      }
      const real = unlessGone(() => realpathSync(root));
      if (real && !roots.has(real)) {
        roots.set(real, root);
      }
    }
  }
  return [...roots.values()];
}

const requestTokenTotal = (r: Request) => r.fresh + r.output + r.cacheRead + r.cacheWrite;

/** Codex rollouts: one row per response record; input tokens include the cached ones. */
// Codex writes one token_usage_record per response. Builds without it still write
// token_count events, which repeat when only rate limits change; those count only
// when the session's running total advances, and only for files with no records.
export function codexRequests(roots: string | string[], since: number): Request[] {
  const seenFiles = new Set<string>();
  const files: string[] = [];
  for (const root of Array.isArray(roots) ? roots : [roots]) {
    for (const file of jsonlFiles(root, since)) {
      const key = unlessGone(() => realpathSync(file)) ?? file;
      if (seenFiles.has(key)) {
        continue;
      }
      seenFiles.add(key);
      files.push(file);
    }
  }
  type ParsedRollout = {
    requests: Request[];
    recordCount: number;
    eventCount: number;
    recordTokens: number;
    eventTokens: number;
  };
  const isFullerRollout = (next: ParsedRollout, prev: ParsedRollout): boolean => {
    if (next.recordCount !== prev.recordCount) {
      return next.recordCount > prev.recordCount;
    }
    if (next.eventCount !== prev.eventCount) {
      return next.eventCount > prev.eventCount;
    }
    if (next.recordTokens !== prev.recordTokens) {
      return next.recordTokens > prev.recordTokens;
    }
    return next.eventTokens > prev.eventTokens;
  };
  const bySession = new Map<string, ParsedRollout>();
  for (const file of files) {
    const content = unlessGone(() => readFileSync(file, "utf8"));
    if (!content) {
      continue;
    }
    let model = "unknown";
    let role = "main";
    let session = file;
    let sessionMetaId: string | undefined;
    let total = 0;
    let recordCount = 0;
    let recordTokens = 0;
    let eventCount = 0;
    let eventTokens = 0;
    const records: Request[] = [];
    const events: Request[] = [];
    const request = (u: CodexUsage, t: number): Request => {
      const cached = u.cached_input_tokens ?? 0;
      return {
        provider: "codex",
        priceProvider: "openai",
        model,
        role,
        session,
        t,
        fresh: Math.max(0, (u.input_tokens ?? 0) - cached),
        cacheRead: cached,
        cacheWrite: u.cache_write_input_tokens ?? 0,
        output: u.output_tokens ?? 0,
      };
    };
    for (const raw of content.split("\n")) {
      if (!raw) {
        continue;
      }
      let e: CodexLine;
      try {
        e = JSON.parse(raw);
      } catch {
        continue;
      }
      const p = e.payload ?? {};
      const t = Date.parse(e.timestamp ?? "");
      if (e.type === "session_meta") {
        if (p.id) {
          session = p.id;
          sessionMetaId = p.id;
        }
        if (p.source && typeof p.source === "object" && "subagent" in p.source) {
          role = "subagent";
        }
      } else if (e.type === "turn_context" && p.model) {
        model = p.model;
      } else if (e.type === "token_usage_record" && p.usage) {
        const req = request(p.usage, t);
        recordCount += 1;
        recordTokens += requestTokenTotal(req);
        if (t >= since) {
          records.push(req);
        }
      } else if (e.type === "event_msg" && p.type === "token_count" && p.info?.last_token_usage) {
        const running = p.info.total_token_usage?.total_tokens ?? 0;
        if (running > total) {
          total = running;
          const req = request(p.info.last_token_usage, t);
          eventCount += 1;
          eventTokens += requestTokenTotal(req);
          if (t >= since) {
            events.push(req);
          }
        }
      }
    }
    const chosen = records.length > 0 ? records : events;
    const parsed: ParsedRollout = {
      requests: chosen,
      recordCount,
      eventCount,
      recordTokens,
      eventTokens,
    };
    // Deduplicate identical rollouts copied between `sessions/` and `archived_sessions/`
    // by `session_meta.id`, keeping the fuller transcript across both usage formats.
    const dedupKey = sessionMetaId ? `id:${sessionMetaId}` : `file:${file}`;
    const prev = bySession.get(dedupKey);
    if (!prev || isFullerRollout(parsed, prev)) {
      bySession.set(dedupKey, parsed);
    }
  }
  const out: Request[] = [];
  for (const entry of bySession.values()) {
    out.push(...entry.requests);
  }
  return out;
}

type OpenCodeModelField = string | { id?: string; providerID?: string } | null;
type OpenCodeData = {
  role?: string;
  model?: OpenCodeModelField;
  modelID?: string;
  providerID?: string;
  tokens?: {
    input?: number;
    output?: number;
    reasoning?: number;
    cache?: { read?: number; write?: number };
  };
};

function parseOpenCodeModel(
  model: OpenCodeModelField | undefined,
  modelID?: string,
  providerID?: string,
): { model?: string; priceProvider?: string } {
  if (typeof model === "string") {
    const trimmed = model.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed) as { id?: string; providerID?: string };
        return {
          model: parsed.id || modelID || undefined,
          priceProvider: parsed.providerID || providerID || undefined,
        };
      } catch {
        // Fall through to treating the string as a raw model id.
      }
    }
    return { model: trimmed || modelID || undefined, priceProvider: providerID || undefined };
  }
  if (model && typeof model === "object") {
    return {
      model: model.id || modelID || undefined,
      priceProvider: model.providerID || providerID || undefined,
    };
  }
  return { model: modelID || undefined, priceProvider: providerID || undefined };
}

function openCodeMessageRequest(
  row: { s: string; t: number; d: string; parent: string | null },
  requireRole: boolean,
): Request | undefined {
  let d: OpenCodeData;
  try {
    d = JSON.parse(row.d) as OpenCodeData;
  } catch {
    return undefined;
  }
  if ((requireRole && d.role !== "assistant") || !d.tokens) {
    return undefined;
  }
  const fresh = d.tokens.input ?? 0;
  const output = (d.tokens.output ?? 0) + (d.tokens.reasoning ?? 0);
  const cacheRead = d.tokens.cache?.read ?? 0;
  const cacheWrite = d.tokens.cache?.write ?? 0;
  const { model, priceProvider } = parseOpenCodeModel(d.model, d.modelID, d.providerID);
  if (!model && fresh + output + cacheRead + cacheWrite === 0) {
    return undefined;
  }
  return {
    provider: "opencode",
    priceProvider,
    model: model ?? "unknown",
    role: row.parent ? "subagent" : "main",
    session: row.s,
    t: row.t,
    fresh,
    output,
    cacheRead,
    cacheWrite,
  };
}

/**
 * OpenCode's database: reads v2 (`session_message` + `session_v2`, falling back to `session_v2`
 * counters only for sessions with no assistant messages) and legacy (`message` + `session`),
 * deduplicated by message id. A session with a parent is a subagent.
 */
export function opencodeRequests(dbPath: string, since: number): Request[] {
  if (!existsSync(dbPath)) {
    return [];
  }
  const db = new Database(dbPath, { readonly: true });
  try {
    db.run("PRAGMA busy_timeout = 5000");
    const tables = new Set(
      (
        db.query("select name from sqlite_master where type = 'table'").all() as { name: string }[]
      ).map((r) => r.name),
    );
    const out: Request[] = [];
    const seenMessageIds = new Set<string>();

    if (tables.has("session_message") && tables.has("session_v2")) {
      const rows = db
        .query(
          "select m.id as id, m.session_id as s, m.time_created as t, m.data as d, s.parent_id as parent from session_message m join session_v2 s on s.id = m.session_id where m.type = 'assistant' and m.time_created >= ?",
        )
        .all(since) as { id: string; s: string; t: number; d: string; parent: string | null }[];
      for (const row of rows) {
        seenMessageIds.add(row.id);
        const req = openCodeMessageRequest(row, false);
        if (req) {
          out.push(req);
        }
      }
    }

    if (tables.has("session_v2")) {
      const cols = new Set(
        (db.query("pragma table_info(session_v2)").all() as { name: string }[]).map((c) => c.name),
      );
      const hasCounters =
        cols.has("tokens_input") &&
        cols.has("tokens_output") &&
        cols.has("tokens_reasoning") &&
        cols.has("tokens_cache_read") &&
        cols.has("tokens_cache_write");
      if (hasCounters) {
        const modelExpr = cols.has("model") ? "s.model" : "null";
        const noV2Msg = tables.has("session_message")
          ? " and not exists (select 1 from session_message sm where sm.session_id = s.id and sm.type = 'assistant' and json_valid(sm.data) and json_extract(sm.data, '$.tokens') is not null)"
          : "";
        const noLegacyMsg =
          tables.has("message") && tables.has("session")
            ? " and not exists (select 1 from message m join session ls on ls.id = m.session_id where m.session_id = s.id and json_valid(m.data) and json_extract(m.data, '$.role') = 'assistant' and json_extract(m.data, '$.tokens') is not null)"
            : "";
        const rows = db
          .query(
            `select s.id as id, s.parent_id as parent, s.time_created as t, ${modelExpr} as model, s.tokens_input as tin, s.tokens_output as tout, s.tokens_reasoning as treas, s.tokens_cache_read as tcr, s.tokens_cache_write as tcw from session_v2 s where s.time_created >= ? and (coalesce(s.tokens_input, 0) + coalesce(s.tokens_output, 0) + coalesce(s.tokens_reasoning, 0) + coalesce(s.tokens_cache_read, 0) + coalesce(s.tokens_cache_write, 0)) > 0${noV2Msg}${noLegacyMsg}`,
          )
          .all(since) as {
          id: string;
          parent: string | null;
          t: number;
          model: string | null;
          tin: number | null;
          tout: number | null;
          treas: number | null;
          tcr: number | null;
          tcw: number | null;
        }[];
        for (const row of rows) {
          const { model, priceProvider } = parseOpenCodeModel(row.model);
          out.push({
            provider: "opencode",
            priceProvider,
            model: model ?? "unknown",
            role: row.parent ? "subagent" : "main",
            session: row.id,
            t: row.t,
            fresh: row.tin ?? 0,
            output: (row.tout ?? 0) + (row.treas ?? 0),
            cacheRead: row.tcr ?? 0,
            cacheWrite: row.tcw ?? 0,
            aggregate: true,
          });
        }
      }
    }

    if (tables.has("message") && tables.has("session")) {
      const rows = db
        .query(
          "select m.id as id, m.session_id as s, m.time_created as t, m.data as d, s.parent_id as parent from message m join session s on s.id = m.session_id where m.time_created >= ?",
        )
        .all(since) as { id: string; s: string; t: number; d: string; parent: string | null }[];
      for (const row of rows) {
        if (seenMessageIds.has(row.id)) {
          continue;
        }
        seenMessageIds.add(row.id);
        const req = openCodeMessageRequest(row, true);
        if (req) {
          out.push(req);
        }
      }
    }

    return out;
  } finally {
    db.close();
  }
}

const quantile = (xs: number[], q: number) =>
  xs.length ? (xs[Math.min(xs.length - 1, Math.floor(q * xs.length))] ?? 0) : 0;

export function summarize(reqs: Request[], prices: Prices) {
  const groups = new Map<
    string,
    Tokens & {
      provider: string;
      model: string;
      role: string;
      requests: number;
      knownCost: number;
      costIndeterminate: boolean;
    }
  >();
  const unpriced = new Set<string>();
  let costIndeterminate = false;
  for (const r of reqs) {
    const key = `${r.provider}|${r.model}|${r.role}`;
    const g = groups.get(key) ?? {
      provider: r.provider,
      model: r.model,
      role: r.role,
      requests: 0,
      fresh: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      knownCost: 0,
      costIndeterminate: false,
    };
    if (!r.aggregate) {
      g.requests += 1;
    }
    g.fresh += r.fresh;
    g.output += r.output;
    g.cacheRead += r.cacheRead;
    g.cacheWrite += r.cacheWrite;
    const price = priceFor(prices, r.model, r.priceProvider);
    if (price) {
      const ctx = r.fresh + r.cacheRead + r.cacheWrite;
      const contextTiers = (price.tiers ?? []).filter((tier) => tier.tier.type === "context");
      const tierAmbiguous =
        Boolean(r.aggregate) && contextTiers.some((tier) => ctx > tier.tier.size);
      if (tierAmbiguous) {
        g.costIndeterminate = true;
        costIndeterminate = true;
      } else {
        g.knownCost += requestCost(price, r);
      }
    } else {
      g.costIndeterminate = true;
      costIndeterminate = true;
      unpriced.add(r.model);
    }
    groups.set(key, g);
  }
  const total = [...groups.values()].reduce((s, g) => s + g.knownCost, 0);
  const rows = [...groups.values()]
    .map((g) => {
      const knownCost = Math.round(g.knownCost * 100) / 100;
      const cost = g.costIndeterminate ? null : knownCost;
      return {
        provider: g.provider,
        model: g.model,
        role: g.role,
        requests: g.requests,
        fresh: g.fresh,
        output: g.output,
        cacheRead: g.cacheRead,
        cacheWrite: g.cacheWrite,
        cost,
        knownCost,
        sharePct:
          g.costIndeterminate || !total ? null : Math.round((1000 * g.knownCost) / total) / 10,
      };
    })
    .sort((a, b) => (b.cost ?? -1) - (a.cost ?? -1) || b.knownCost - a.knownCost);
  const context: Record<
    string,
    { requestP50: number; requestP90: number; sessionStartP50: number; sessions: number }
  > = {};
  for (const provider of new Set(reqs.map((r) => r.provider))) {
    const main = reqs
      .filter((r) => r.provider === provider && r.role === "main" && !r.aggregate)
      .sort((a, b) => a.t - b.t);
    const ctx = main.map((r) => r.fresh + r.cacheRead + r.cacheWrite).sort((a, b) => a - b);
    const first = new Map<string, number>();
    for (const r of main) {
      if (!first.has(r.session)) {
        first.set(r.session, r.fresh + r.cacheRead + r.cacheWrite);
      }
    }
    const starts = [...first.values()].sort((a, b) => a - b);
    context[provider] = {
      requestP50: quantile(ctx, 0.5),
      requestP90: quantile(ctx, 0.9),
      sessionStartP50: quantile(starts, 0.5),
      sessions: starts.length,
    };
  }
  return {
    listCostTotal: Math.round(total * 100) / 100,
    costIndeterminate,
    rows,
    context,
    unpriced: [...unpriced],
  };
}

export type UsageReport = ReturnType<typeof summarize> & {
  since: string;
  providers: string[];
  requests: number;
};

/** Format a usage report as aligned plain-text lines. */
export function formatReport(report: UsageReport): string {
  const M = (n: number) => (n / 1e6).toFixed(2);
  const totalText = report.costIndeterminate
    ? `known list total $${report.listCostTotal} (full total indeterminate)`
    : `list total $${report.listCostTotal}`;
  const lines = [
    `since ${report.since}; ${report.requests} requests; ${totalText}`,
    "provider  model                          role      reqs   fresh(M) out(M) cacheR(M) cacheW(M)   list$  share",
  ];
  for (const r of report.rows) {
    lines.push(
      `${r.provider.padEnd(9)} ${r.model.slice(0, 30).padEnd(30)} ${r.role.padEnd(9)} ${String(r.requests).padStart(6)} ${M(r.fresh).padStart(9)} ${M(r.output).padStart(6)} ${M(r.cacheRead).padStart(9)} ${M(r.cacheWrite).padStart(9)} ${String(r.cost ?? "n/a").padStart(8)} ${r.sharePct === null ? "  n/a" : `${r.sharePct}%`.padStart(6)}`,
    );
  }
  for (const [p, c] of Object.entries(report.context)) {
    lines.push(
      `${p}: main-request context p50 ${c.requestP50}, p90 ${c.requestP90}; session start p50 ${c.sessionStartP50} over ${c.sessions} sessions`,
    );
  }
  if (report.unpriced.length) {
    lines.push(`no models.dev price: ${report.unpriced.join(", ")}`);
  }
  return lines.join("\n");
}

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function fetchPrices(): Promise<unknown> {
  const res = await fetch("https://models.dev/api.json");
  if (!res.ok) {
    throw new Error(`models.dev price list returned ${res.status}; pass --prices <file>`);
  }
  return res.json();
}

async function main(args: string[]) {
  const since = arg(args, "--since")
    ? Date.parse(arg(args, "--since")!)
    : Date.now() - Number(arg(args, "--days") ?? 7) * 86_400_000;
  if (!Number.isFinite(since)) {
    throw new Error("--since needs an ISO time; --days a number");
  }
  const providers = (arg(args, "--providers") ?? "claude,codex,opencode").split(",");
  const pricePath = arg(args, "--prices");
  const prices = (
    pricePath ? JSON.parse(readFileSync(pricePath, "utf8")) : await fetchPrices()
  ) as Prices;
  const home = homedir();
  const opencodeDb =
    arg(args, "--opencode-db") ??
    join(process.env.XDG_DATA_HOME || join(home, ".local", "share"), "opencode", "opencode.db");
  const reqs = [
    ...(providers.includes("claude")
      ? claudeRequests(
          arg(args, "--claude-projects")?.split(",").filter(Boolean) ?? claudeProjectRoots(home),
          since,
        )
      : []),
    ...(providers.includes("codex")
      ? codexRequests(
          arg(args, "--codex-sessions")?.split(",").filter(Boolean) ?? codexSessionRoots(home),
          since,
        )
      : []),
    ...(providers.includes("opencode") ? opencodeRequests(opencodeDb, since) : []),
  ];
  const report: UsageReport = {
    since: new Date(since).toISOString(),
    providers,
    requests: reqs.filter((r) => !r.aggregate).length,
    ...summarize(reqs, prices),
  };
  if (args.includes("--json")) {
    console.log(JSON.stringify(report, null, 1));
    return;
  }
  console.log(formatReport(report));
}

if (import.meta.main) {
  await main(process.argv.slice(2));
}
