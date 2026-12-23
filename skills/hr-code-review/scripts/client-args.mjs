// The command line of acp-panel-client.mjs.
import { parseArgs } from "node:util";

export const USAGE =
  "usage: bun acp-panel-client.mjs --seat-agent NAME [--server-exe ABS] [--server-arg ARG]... [--bin-dir ABS]... [--adapters ABS-FILE] <prompt-file> <out-text> [cwd] [--max-turns N] [--verdict MARK] [--model ID] [--effort LEVEL] [--idle-min N] [--timeout-min N] [--no-web] [--allow-reads] [--policy MODULE] [--policy-option KEY[=VALUE]]...";

/**
 * The flags and positional arguments, or an error. An unknown flag, one missing its value and one whose value
 * looks like a flag are refused: a caller that passes a restriction this version lacks would run unrestricted.
 * @param {string[]} args
 */
export function clientArgs(args) {
  const { values, positionals, tokens } = parseArgs({
    args,
    allowPositionals: true,
    tokens: true,
    options: {
      "seat-agent": { type: "string", default: "" },
      "server-exe": { type: "string" },
      "server-arg": { type: "string", multiple: true, default: [] },
      "bin-dir": { type: "string", multiple: true, default: [] },
      adapters: { type: "string" },
      "max-turns": { type: "string", default: "1" },
      verdict: { type: "string", default: "" },
      model: { type: "string", default: "" },
      effort: { type: "string", default: "" },
      "idle-min": { type: "string", default: "5" },
      "timeout-min": { type: "string", default: "60" },
      "no-web": { type: "boolean", default: false },
      "allow-reads": { type: "boolean", default: false },
      policy: { type: "string", default: "" },
      "policy-option": { type: "string", multiple: true, default: [] },
    },
  });
  const repeatable = new Set(["server-arg", "bin-dir", "policy-option"]);
  const once = tokens.flatMap((t) =>
    t.kind === "option" && !repeatable.has(t.name) ? [t.name] : [],
  );
  const repeated = once.find((name, i) => once.indexOf(name) !== i);
  if (repeated) {
    throw new Error(`--${repeated} is given more than once`);
  }
  const [prompt, answer] = positionals;
  if (!values["seat-agent"] || !prompt || !answer || positionals.length > 3) {
    throw new Error("--seat-agent, a prompt file and an answer file are needed");
  }
  return { values, positionals };
}

/** `value` minutes in ms, or `def` minutes when it is not a positive number. @param {string} value @param {number} def */
export const minutes = (value, def) => (Number(value) > 0 ? Number(value) : def) * 60 * 1000;
