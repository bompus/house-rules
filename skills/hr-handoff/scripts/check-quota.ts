#!/usr/bin/env bun
// Read subscription quota windows through CLI quota interfaces, never a model turn.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

type Provider = "codex" | "claude" | "agy" | "grok" | "cursor";
type Env = Record<string, string | undefined>;
export type Window = {
  label: string;
  usedPercent: number;
  remainingPercent: number;
  resetsAt?: string;
};

// The fields each provider's usage response is read for. Values stay unchecked
// until weeklyWindows validates them: the JSON comes from outside.
type CodexWindow = { usedPercent?: unknown; windowDurationMins?: unknown; resetsAt?: unknown };
type CodexSnapshot = { limitId?: string; primary?: CodexWindow; secondary?: CodexWindow };
type ClaudeWindow = { utilization?: unknown; resets_at?: unknown; display_name?: unknown };
type AgyBucket = { window?: unknown; remaining_fraction?: unknown; reset_time?: unknown };
type AgyGroup = { name?: string; description?: string; buckets?: (AgyBucket | null)[] };
type GrokConfig = {
  currentPeriod?: { type?: unknown; end?: unknown };
  billingPeriodEnd?: unknown;
  productUsage?: ({ product?: unknown; usagePercent?: unknown } | null)[];
  creditUsagePercent?: unknown;
};
export type Usage = GrokConfig & {
  rateLimitsByLimitId?: { codex?: CodexSnapshot };
  rateLimits?: CodexSnapshot;
  rate_limits_available?: unknown;
  rate_limits?: {
    five_hour?: ClaudeWindow;
    seven_day?: ClaudeWindow;
    model_scoped?: (ClaudeWindow | null)[];
  };
  command?: { name?: unknown; data?: { groups?: (AgyGroup | null)[] } };
  config?: GrokConfig;
  autoBucketModels?: unknown;
  planUsage?: { apiPercentUsed?: unknown; autoPercentUsed?: unknown };
  billingCycleEnd?: unknown;
};
type Proc = Bun.Subprocess<"pipe", "pipe", "ignore">;

function agyGroupKind(group: AgyGroup | null, model: string): string | null {
  const text = `${group?.name ?? ""} ${group?.description ?? ""}`;
  if (/gemini/i.test(model)) {
    return /gemini/i.test(text) ? "AGY Gemini" : null;
  }
  if (/(?:claude|sonnet|opus|gpt)/i.test(model)) {
    return /claude|gpt/i.test(text) ? "AGY Claude/GPT" : null;
  }
  return null;
}

function allowanceKind(type: unknown): string | null {
  const text = String(type ?? "")
    .trim()
    .toLowerCase();
  if (!text) {
    return null;
  }
  const normalized = text.replace(/^usage_period_type_/, "");
  if (normalized === "daily" || normalized === "day") {
    return "daily";
  }
  if (normalized === "weekly" || normalized === "week") {
    return "weekly";
  }
  if (normalized === "monthly" || normalized === "month") {
    return "monthly";
  }
  return null;
}

function cursorPool(model: string, result: Usage | undefined): "auto" | "api" {
  const needle = model.toLowerCase();
  const auto = Array.isArray(result?.autoBucketModels) ? result.autoBucketModels : [];
  if (auto.some((id: unknown) => typeof id === "string" && needle.includes(id.toLowerCase()))) {
    return "auto";
  }
  if (/composer|vega|(?:cursor[\s-])?grok|\bauto\b/i.test(model)) {
    return "auto";
  }
  if (/claude|sonnet|opus|gpt|gemini|\bo[1-4]\b/i.test(model)) {
    return "api";
  }
  return "auto";
}

function cursorReset(value: unknown): unknown {
  const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof n === "number" && Number.isFinite(n)) {
    return new Date(n > 1e12 ? n : n * 1000).toISOString();
  }
  return value;
}

export function weeklyWindows(
  provider: string,
  result: Usage | undefined,
  model = "",
  now = Date.now(),
): Window[] {
  const windows: Window[] = [];
  function add(label: string, used: unknown, reset: unknown): void {
    if (typeof used !== "number" || !Number.isFinite(used) || used < 0 || used > 100) {
      return;
    }
    const stamp = typeof reset === "number" ? reset * 1000 : Date.parse(String(reset));
    if (Number.isFinite(stamp) && stamp <= now) {
      return;
    }
    windows.push({
      label,
      usedPercent: used,
      remainingPercent: 100 - used,
      ...(Number.isFinite(stamp) ? { resetsAt: new Date(stamp).toISOString() } : {}),
    });
  }
  if (provider === "codex") {
    const snapshot = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
    if (snapshot && (!snapshot.limitId || snapshot.limitId === "codex")) {
      for (const position of ["primary", "secondary"] as const) {
        const window = snapshot[position];
        if (window?.windowDurationMins === 10080) {
          add("Codex weekly", window.usedPercent, window.resetsAt);
        }
      }
    }
  } else if (provider === "claude" && result?.rate_limits_available === true) {
    const limits = result.rate_limits;
    add("Claude overall weekly", limits?.seven_day?.utilization, limits?.seven_day?.resets_at);
    if (/^(?:claude[-\s])?fable(?:[-\s]|$)/i.test(model) && Array.isArray(limits?.model_scoped)) {
      for (const window of limits.model_scoped) {
        if (
          typeof window?.display_name === "string" &&
          /^Fable(?:\s|$)/i.test(window.display_name)
        ) {
          add("Claude Fable weekly", window.utilization, window.resets_at);
        }
      }
    }
  } else if (provider === "agy" && result?.command?.name === "usage") {
    for (const group of result.command.data?.groups ?? []) {
      const groupKind = agyGroupKind(group, model);
      if (!groupKind || !Array.isArray(group?.buckets)) {
        continue;
      }
      for (const bucket of group.buckets) {
        const kind = allowanceKind(bucket?.window);
        if (!kind) {
          continue;
        }
        const remaining = bucket?.remaining_fraction;
        if (
          typeof remaining !== "number" ||
          !Number.isFinite(remaining) ||
          remaining < 0 ||
          remaining > 1
        ) {
          continue;
        }
        add(`${groupKind} ${kind}`, (1 - remaining) * 100, bucket?.reset_time);
      }
    }
  } else if (provider === "grok") {
    const cfg = result?.config ?? result;
    const kind = allowanceKind(cfg?.currentPeriod?.type);
    if (!kind) {
      return windows;
    }
    const reset = cfg?.currentPeriod?.end ?? cfg?.billingPeriodEnd;
    const products = Array.isArray(cfg?.productUsage) ? cfg.productUsage : [];
    const build = products.find((product) => product?.product === "GrokBuild");
    // Proto3 JSON omits zero values: a missing percent in a live period is 0% used.
    if (build) {
      add(`Grok Build ${kind}`, build.usagePercent ?? 0, reset);
    } else {
      add(`Grok ${kind}`, cfg?.creditUsagePercent ?? 0, reset);
    }
  } else if (provider === "cursor") {
    const pool = cursorPool(model, result);
    const used =
      pool === "api" ? result?.planUsage?.apiPercentUsed : result?.planUsage?.autoPercentUsed;
    add(
      pool === "api" ? "Cursor API monthly" : "Cursor Models monthly",
      used,
      cursorReset(result?.billingCycleEnd),
    );
  }
  return windows;
}

function grokToken(env: Env): string {
  const data: Record<string, { key?: unknown; expires_at?: string } | null> = JSON.parse(
    readFileSync(join(env.GROK_HOME || join(homedir(), ".grok"), "auth.json"), "utf8"),
  );
  const entry = Object.values(data).find(
    (value) => value && typeof value.key === "string" && value.key,
  );
  if (!entry) {
    throw new Error("missing grok token");
  }
  if (entry.expires_at && Date.parse(entry.expires_at) <= Date.now()) {
    throw new Error("expired grok token");
  }
  return entry.key as string;
}

function cursorAuthPath(env: Env): string {
  if (env.CURSOR_AUTH_FILE) {
    return env.CURSOR_AUTH_FILE;
  }
  if (process.platform === "win32") {
    return join(env.APPDATA || join(homedir(), "AppData", "Roaming"), "Cursor", "auth.json");
  }
  if (process.platform === "darwin") {
    return join(homedir(), ".cursor", "auth.json");
  }
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "cursor", "auth.json");
}

function cursorToken(env: Env): string {
  const data: { accessToken?: unknown } = JSON.parse(readFileSync(cursorAuthPath(env), "utf8"));
  if (typeof data.accessToken !== "string" || !data.accessToken) {
    throw new Error("missing cursor token");
  }
  return data.accessToken;
}

type FetchResponseLike = {
  ok: boolean;
  body?: ReadableStream<Uint8Array> | null;
  text?: () => Promise<string>;
  json: () => Promise<unknown>;
};
type FetchLike = (
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<FetchResponseLike>;
type Options = { command?: string[]; timeoutMs?: number; request?: FetchLike; env?: Env };

const MAX_BYTES = 1048576;

async function readBoundedResponseJson(res: FetchResponseLike): Promise<Usage> {
  if (res.body) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) {
          await reader.cancel().catch(() => {});
          throw new Error("response too large");
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    return JSON.parse(text) as Usage;
  }
  if (typeof res.text === "function") {
    const text = await res.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BYTES) {
      throw new Error("response too large");
    }
    return JSON.parse(text) as Usage;
  }
  return (await res.json()) as Usage;
}

async function readHttpUsage(
  provider: Provider,
  { timeoutMs, request, env }: { timeoutMs: number; request?: FetchLike; env: Env },
): Promise<Usage> {
  const token = provider === "grok" ? grokToken(env) : cursorToken(env);
  const url =
    provider === "grok"
      ? "https://cli-chat-proxy.grok.com/v1/billing?format=credits"
      : "https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage";
  const res = await (request ?? fetch)(url, {
    method: provider === "grok" ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(provider === "cursor"
        ? { "Content-Type": "application/json", "Connect-Protocol-Version": "1" }
        : {}),
    },
    ...(provider === "cursor" ? { body: "{}" } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error("http");
  }
  return readBoundedResponseJson(res);
}

const isProvider = (value: unknown): value is Provider =>
  typeof value === "string" && ["codex", "claude", "agy", "grok", "cursor"].includes(value);

const quotaResult = (provider: Provider, model: string, windows: Window[]) => ({
  provider,
  model,
  checkedAt: new Date().toISOString(),
  status: windows.length ? "available" : "unavailable",
  windows,
  lowQuota: windows.some((window) => window.remainingPercent < 5),
});

const cliCommand = (provider: Provider): string[] =>
  provider === "codex"
    ? ["codex", "app-server", "--stdio"]
    : provider === "agy"
      ? ["agy", "--output-format", "json", "--print-timeout", "20s", "-p", "/usage"]
      : [
          "claude",
          "-p",
          "--input-format",
          "stream-json",
          "--output-format",
          "stream-json",
          "--verbose",
          "--no-session-persistence",
          "--settings",
          '{"disableAllHooks":true}',
          "--strict-mcp-config",
          "--mcp-config",
          '{"mcpServers":{}}',
          "--tools",
          "",
        ];

type ByteReader = {
  read(): Promise<{ done: boolean; value?: Uint8Array }>;
  cancel(reason?: unknown): Promise<void>;
  releaseLock(): void;
};

// Decoded stdout using an explicit reader so a timeout can cancel the locked stream directly.
async function* boundedText(reader: ByteReader): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done || !value) {
        break;
      }
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error("output too large");
      }
      yield decoder.decode(value, { stream: true });
    }
    const tail = decoder.decode();
    if (tail) {
      yield tail;
    }
  } finally {
    reader.releaseLock();
  }
}

async function* nonEmptyLines(reader: ByteReader): AsyncGenerator<string> {
  let pending = "";
  for await (const text of boundedText(reader)) {
    pending += text;
    let end;
    while ((end = pending.indexOf("\n")) >= 0) {
      const line = pending.slice(0, end);
      pending = pending.slice(end + 1);
      if (line.trim()) {
        yield line;
      }
    }
  }
}

// Runs a write to the child's input. A child that has exited or closed its input breaks the pipe; its exit or
// the deadline already reports that, so the error is dropped.
function toChild(write: () => unknown): void {
  void (async () => write())().catch(() => {});
}

// Initializes the Codex app-server or Claude control channel, then asks it for usage. Returns the usage
// response, or null when the CLI reports an error or exits first.
async function requestUsage(
  provider: Provider,
  proc: Proc,
  reader: ByteReader,
): Promise<Usage | null | undefined> {
  const send = (message: object) => toChild(() => proc.stdin.write(JSON.stringify(message) + "\n"));
  send(
    provider === "codex"
      ? {
          id: 1,
          method: "initialize",
          params: {
            clientInfo: { name: "quota-check", version: "1" },
            capabilities: { experimentalApi: true },
          },
        }
      : { type: "control_request", request_id: "1", request: { subtype: "initialize" } },
  );
  let requested = false;
  for await (const line of nonEmptyLines(reader)) {
    const row: {
      id?: unknown;
      error?: unknown;
      result?: Usage;
      response?: { request_id?: string; subtype?: string; response?: Usage };
    } = JSON.parse(line);
    const id = provider === "codex" ? String(row.id) : row.response?.request_id;
    const failed = Boolean(row.error) || row.response?.subtype === "error";
    if (id === "1" && !requested) {
      if (failed) {
        return null;
      }
      requested = true;
      if (provider === "codex") {
        send({ method: "initialized" });
        send({ id: 2, method: "account/rateLimits/read" });
      } else {
        send({ type: "control_request", request_id: "2", request: { subtype: "get_usage" } });
      }
    } else if (id === "2" && requested) {
      return failed ? null : provider === "codex" ? row.result : row.response?.response;
    }
  }
  return null;
}

async function stop(proc: Proc): Promise<void> {
  toChild(() => proc.stdin.end());
  proc.kill("SIGTERM");
  const cleanup = setTimeout(() => proc.kill("SIGKILL"), 1000);
  try {
    await proc.exited;
  } finally {
    clearTimeout(cleanup);
  }
}

export async function checkQuota(
  provider: string | undefined,
  model: string | undefined,
  { command, timeoutMs = 20000, request, env: envOverrides }: Options = {},
) {
  if (!isProvider(provider)) {
    throw new Error("Choose codex, claude, agy, grok or cursor");
  }
  if (typeof model !== "string" || !model.trim()) {
    throw new Error("Supply the current session model");
  }
  const env: Env = { ...process.env, ...envOverrides };
  delete env.FORCE_CODE_TERMINAL;
  env.ENABLE_CLAUDEAI_MCP_SERVERS = "false";
  env.CLAUDE_CODE_AUTO_CONNECT_IDE = "0";
  env.CLAUDE_CODE_IDE_SKIP_AUTO_INSTALL = "1";
  let windows: Window[] = [];
  if (provider === "grok" || provider === "cursor") {
    try {
      windows = weeklyWindows(
        provider,
        await readHttpUsage(provider, { timeoutMs, request, env }),
        model,
      );
    } catch {
      // Auth files and HTTP errors can contain account details. Report only known quota fields.
    }
    return quotaResult(provider, model, windows);
  }
  let proc: Proc | undefined;
  let reader: ByteReader | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    proc = Bun.spawn(command ?? cliCommand(provider), {
      stdin: "pipe",
      stdout: "pipe",
      stderr: "ignore",
      env,
    });
    const spawned = proc;
    const activeReader = spawned.stdout.getReader();
    reader = activeReader;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        spawned.kill("SIGKILL");
        void activeReader.cancel().catch(() => {});
        reject(new Error("timeout"));
      }, timeoutMs);
    });
    if (provider === "agy") {
      toChild(() => spawned.stdin.end());
      const readAll = (async () => {
        let text = "";
        for await (const chunk of boundedText(activeReader)) {
          text += chunk;
        }
        const exitCode = await spawned.exited;
        if (exitCode !== 0) {
          throw new Error("exit");
        }
        return JSON.parse(text) as Usage;
      })();
      windows = weeklyWindows(provider, await Promise.race([readAll, timeout]), model);
    } else {
      const usage = await Promise.race([requestUsage(provider, spawned, activeReader), timeout]);
      if (usage !== null) {
        windows = weeklyWindows(provider, usage, model);
      }
    }
  } catch {
    // Raw CLI output/errors can contain account details. Report only known quota fields.
  } finally {
    clearTimeout(timer);
    if (reader) {
      await reader.cancel().catch(() => {});
    }
    if (proc) {
      await stop(proc);
    }
  }
  return quotaResult(provider, model, windows);
}

if (import.meta.main) {
  const result = await checkQuota(process.argv[2], process.argv[3]);
  console.log(JSON.stringify(result));
  if (result.status !== "available") {
    process.exitCode = 1;
  }
}
