#!/usr/bin/env bun
// Claude Code PreToolUse hook: the first time a session edits code, delegates work or opens a pull request, it adds
// one line to the context naming the house-rules reference for that work. It never blocks or changes the call.
//
//   reference-reminder.mjs --references <directory>
//
// <directory> is the `house-rules-references` folder beside your composed rules. A reference that is not there (its
// modifier is off) is not mentioned. Each reminder is sent once per session: a marker file in
// `${XDG_STATE_HOME:-~/.local/state}/house-rules/reference-reminder/` records it, and markers older than 30 days are
// removed. Subagents get none, because their brief is their contract. Any failure is silent apart from stderr.
//
// Register it in Claude Code settings (adjust both paths):
//   { "hooks": { "PreToolUse": [ { "matcher": "Edit|Write|MultiEdit|Bash|Agent|Task|mcp__.*__(delegate_task|pull_request_create)",
//     "hooks": [ { "type": "command", "command": "bun <checkout>/scripts/reference-reminder.mjs --references <directory>" } ] } ] } }
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const KEEP_MS = 30 * 86_400_000;
const CODE = new Set(
  ".c .cc .cpp .cs .css .go .html .java .js .jsx .kt .mjs .cjs .php .ps1 .py .rb .rs .scss .sh .sql .svelte .swift .ts .tsx .vue".split(
    " ",
  ),
);

/** @type {Record<string, { file: string, doing: string, read: string }>} */
const REMINDERS = {
  code: {
    file: "implementation-economy.md",
    doing: "edit code",
    read: 'its "Any change" part and the parts this change touches (each is a `###` heading)',
  },
  delegate: {
    file: "multi-agent.md",
    doing: "delegate work",
    read: "the part above its T3 section",
  },
  "pull-request": {
    file: "repository-work.md",
    doing: "open a pull request",
    read: 'its "Splitting and order", "Local review" and "Checks and pull-request text" parts',
  },
};

/**
 * Which reminder a tool call is due, if any.
 * @param {string} tool
 * @param {{ file_path?: unknown, command?: unknown }} input
 */
export function reminderFor(tool, input) {
  if (["Edit", "Write", "MultiEdit"].includes(tool)) {
    return CODE.has(extname(String(input.file_path ?? "")).toLowerCase()) ? "code" : null;
  }
  if (["Agent", "Task"].includes(tool) || /^mcp__.*__delegate_task$/.test(tool)) {
    return "delegate";
  }
  const opens =
    /^mcp__.*__pull_request_create$/.test(tool) ||
    (tool === "Bash" &&
      /(?:^|[\n;&|(])\s*(?:\w+=\S*\s+)*gh\s+pr\s+create(?=\s|$)/.test(String(input.command ?? "")));
  return opens ? "pull-request" : null;
}

/**
 * Records the reminder and says whether this call is the session's first.
 * @param {string} directory
 * @param {string} name
 */
function firstTime(directory, name) {
  mkdirSync(directory, { recursive: true });
  try {
    writeFileSync(join(directory, name), "", { flag: "wx" });
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "EEXIST") {
      return false;
    }
    throw error;
  }
  for (const old of readdirSync(directory)) {
    const path = join(directory, old);
    const seen = statSync(path, { throwIfNoEntry: false });
    if (seen && Date.now() - seen.mtimeMs > KEEP_MS) {
      rmSync(path, { force: true });
    }
  }
  return true;
}

function main() {
  const { values } = parseArgs({ options: { references: { type: "string" } } });
  if (!values.references) {
    throw new Error("--references needs the house-rules-references directory");
  }
  const call = JSON.parse(readFileSync(0, "utf8"));
  const kind = call.agent_id
    ? null
    : reminderFor(String(call.tool_name ?? ""), call.tool_input ?? {});
  const reminder = kind && REMINDERS[kind];
  const session = String(call.session_id ?? "");
  if (!reminder || !/^[\w-]+$/.test(session)) {
    return;
  }
  const path = join(values.references, reminder.file);
  const state = join(
    process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"),
    "house-rules",
    "reference-reminder",
  );
  if (!existsSync(path) || !firstTime(state, `${session}.${kind}`)) {
    return;
  }
  const additionalContext = `House rules, shown once per session: you are about to ${reminder.doing} for the first time. Unless you already read it in this session, read ${reminder.read} in ${path} before you go further.`;
  console.log(
    JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext } }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(`reference-reminder: ${/** @type {Error} */ (error).message}`);
  }
}
