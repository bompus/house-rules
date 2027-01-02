// Numbered selection flow. Only the existing revision-checked config writer saves.
import { createInterface } from "node:readline";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, stripVTControlCharacters } from "node:util";
import { configurationPath, modifierList } from "./composition.mjs";
import {
  previewSelection,
  QUESTION_MODIFIERS,
  QUESTION_PRESETS,
  configCommand,
  readConfiguration,
  selectionChanges,
  selectionReport,
  writeConfiguration,
} from "./config.mjs";
import { renderConfig } from "./config-view.mjs";

const HELP = `Choose guidance with numbered prompts:
  house-rules setup [--config PATH] [--plain]
  house-rules setup [--config PATH] --json

toggle N [N ...] or toggle NAME changes the listed choices.
questions core|default|plain|coded|cards chooses how questions are asked.
search TEXT, clear search, show selected, show all, help N
next, back, save (on Review), refresh (after a stale revision), cancel

Only an explicit save changes configuration. Output and hosts are separate.
For scripting, use house-rules config help and config set --apply --expect.
--json returns the existing config status report without prompting or writing.`;

/**
 * One numbered choice: an optional rule (modifier) or a skill.
 * @typedef {object} Row
 * @property {string} kind "modifier" or "skill"
 * @property {string} name
 * @property {number} number
 * @property {boolean} enabled
 * @property {string} [description]
 * @property {boolean} [explicitOnly]
 * @property {string} [origin]
 * @property {string} [requires]
 */

/** @param {Row} row */
const requiredSkills = (row) => row.requires?.split(",").map((name) => name.trim()) ?? [];

const message = (/** @type {unknown} */ error) =>
  error instanceof Error ? error.message : String(error);

// Terminal output must not execute control sequences from personal metadata or paths.
const safe = (/** @type {unknown} */ value) => String(value).replace(/\p{Cc}/gu, " ");
const quote = (/** @type {string} */ value) =>
  process.platform === "win32"
    ? `'${value.replaceAll("'", "''")}'`
    : `'${value.replaceAll("'", "'\\''")}'`;

// How this copy runs and how to apply a saved selection: the npm package has a
// `house-rules` command, a checkout from the installer is updated by running the installer again.
const entry = fileURLToPath(new URL("./compose.mjs", import.meta.url));
const parts = entry.split(/[\\/]/).map((part) => part.toLowerCase());
const packaged = parts.some(
  (part, index) =>
    part === "node_modules" && parts[index + 1] === "@bompus" && parts[index + 2] === "house-rules",
);
const cliCommand = () =>
  packaged
    ? "house-rules"
    : `${process.platform === "win32" ? "& " : ""}${quote(process.execPath)} ${quote(entry)}`;

const installerPath = () =>
  join(dirname(entry), process.platform === "win32" ? "install.ps1" : "install.sh");
// The installer composes <config dir>/house-rules.json only.
const usesInstaller = (/** @type {string} */ configPath) =>
  !packaged && existsSync(installerPath()) && basename(configPath) === "house-rules.json";

/** @param {string} configPath */
function recomposeCommand(configPath) {
  const configDir = dirname(configPath);
  const checkout = dirname(entry);
  const windows = process.platform === "win32";
  const installer = installerPath();
  if (!usesInstaller(configPath)) {
    return `${cliCommand()} --config ${quote(configPath)} --out ${quote(join(configDir, "rules.md"))}`;
  }
  // The installer reads these variables, so a copy or config outside the defaults must name them. So must one
  // in the defaults when the variable is already set, or the installer would follow that value instead.
  const home = homedir();
  const data =
    process.env.XDG_DATA_HOME ?? (windows ? process.env.LOCALAPPDATA : join(home, ".local/share"));
  const config = process.env.XDG_CONFIG_HOME ?? join(home, ".config");
  const env = /** @type {[string, string, string][]} */ ([
    ["HOUSE_RULES_DIR", checkout, join(data ?? "", "house-rules")],
    ["HOUSE_RULES_CONFIG_DIR", configDir, join(config, "house-rules")],
  ]).filter(([name, actual, normal]) => process.env[name] || resolve(actual) !== resolve(normal));
  // Windows refuses to run a script file under its default execution policy, and a profile could set the variables again.
  return windows
    ? `${env.map(([name, value]) => `$env:${name}=${quote(value)}; `).join("")}powershell -NoProfile -ExecutionPolicy Bypass -File ${quote(installer)}`
    : `${env.map(([name, value]) => `${name}=${quote(value)} `).join("")}sh ${quote(installer)}`;
}

/** @param {string[]} argv */
export async function setupCommand(argv) {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      options: {
        config: { type: "string" },
        plain: { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean" },
      },
    }));
  } catch (error) {
    /** @type {Error & { exitCode?: number }} */ (error).exitCode = 2;
    throw error;
  }
  if (values.help) {
    return console.log(HELP);
  }
  if (values.json) {
    return configCommand([
      "status",
      "--json",
      ...(values.config ? ["--config", values.config] : []),
    ]);
  }
  let snapshot = readConfiguration(configurationPath(values.config));
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error("setup requires a terminal for input and output; no selections saved.");
    console.log(HELP);
    process.exitCode = 2;
    return;
  }

  const intent = new Map();
  /** @type {string | undefined} */
  let questions;
  let stage = 0,
    query = "",
    selectedOnly = true,
    stale = /** @type {boolean} */ (false);
  let saveAttempted = false;
  const options = () => {
    /** @type {import("./config.mjs").SelectionOptions} */
    const result = {};
    if (questions !== undefined) {
      result.questions = questions;
    }
    for (const { kind, name, enabled } of intent.values()) {
      const key = `${enabled ? "enable" : "disable"}-${kind}`;
      /** @type {string[]} */ (result[key] ??= []).push(name);
    }
    return result;
  };
  /**
   * @returns {{ next: import("./config.mjs").Configuration, report: ReturnType<typeof selectionReport>, error?: undefined }
   *   | { next?: undefined, report?: undefined, error: unknown }}
   */
  const draft = () => {
    try {
      return previewSelection(snapshot.config, options(), snapshot.path);
    } catch (error) {
      return { error };
    }
  };
  // A valid projection supplies the catalog when stored selections need repair.
  // It is never saved; only explicit user intent is applied to the original snapshot.
  const known = new Set(modifierList().map((m) => m.name));
  const catalog = () => {
    const projection = structuredClone(snapshot.config);
    projection.modifiers = (projection.modifiers ?? []).filter((name) => known.has(name));
    if (
      projection.modifiers.includes("question-cards") &&
      !projection.modifiers.includes("coded-offers")
    ) {
      projection.modifiers.push("coded-offers");
    }
    if (projection.modifiers.includes("model-default-questions")) {
      projection.modifiers = projection.modifiers.filter(
        (name) => !["coded-offers", "question-cards", "text-only-questions"].includes(name),
      );
    }
    if (projection.modifiers.includes("text-only-questions")) {
      projection.modifiers = projection.modifiers.filter(
        (name) => !["coded-offers", "question-cards"].includes(name),
      );
    }
    return selectionReport(projection, snapshot.path);
  };
  const initial = draft();
  let baseline = initial.report ?? catalog();
  /** @param {typeof baseline} report @returns {Row[]} */
  const rows = (report) => {
    const unavailable = (snapshot.config.modifiers ?? []).filter((name) => !known.has(name));
    const modifiers = [
      ...report.modifiers.filter((m) => !QUESTION_MODIFIERS.includes(m.name)),
      ...unavailable.map((name) => ({
        name,
        enabled: true,
        description: "Unavailable modifier; remove to repair the selection.",
      })),
    ].map((row) => ({ ...row, kind: "modifier" }));
    return [...modifiers, ...report.skills.map((row) => ({ ...row, kind: "skill" }))].map(
      (row, index) => ({
        ...row,
        number: index + 1,
        enabled: intent.get(`${row.kind}:${row.name}`)?.enabled ?? row.enabled,
      }),
    );
  };
  const print = (text = "") => {
    const width = Math.max(24, Math.min(process.stdout.columns || 80, 120));
    for (const line of stripVTControlCharacters(String(text)).split("\n")) {
      let rest = safe(line);
      while (rest.length > width) {
        let cut = rest.lastIndexOf(" ", width);
        if (cut < 1) {
          cut = width;
        }
        console.log(rest.slice(0, cut));
        rest = rest.slice(cut).trimStart();
      }
      console.log(rest);
    }
  };
  const printCommand = (/** @type {string} */ command) => {
    if (/\p{Cc}/u.test(command)) {
      print(
        "The path contains control characters. Use config help with the original path arguments.",
      );
      return;
    }
    // Keep one logical line so terminal wrapping does not change copied shell syntax.
    console.log(command);
  };
  const show = (current = draft()) => {
    print(`Choose guidance / ${["Optional rules", "Skills", "Review"][stage]}`);
    print(`Config: ${snapshot.path}`);
    if (current.error) {
      print(`Selection needs repair: ${message(current.error)}`);
    }
    if (stale) {
      print("Configuration changed. Use refresh for a new comparison, then review and save again.");
    }
    if (stage === 2 && current.report) {
      print(
        renderConfig({
          command: "preview",
          configPath: snapshot.path,
          revision: snapshot.revision,
          changes: selectionChanges(snapshot.config, current.next),
          applied: null,
          exists: snapshot.text !== null,
          ...current.report,
        }),
      );
      const flags = Object.entries(options()).flatMap(([key, names]) =>
        (Array.isArray(names) ? names : [names]).flatMap((name) => [`--${key}`, quote(name)]),
      );
      print(
        "Reproduce with the existing config command (POSIX shell on Unix, PowerShell on Windows):",
      );
      printCommand(
        `${cliCommand()} config set --config ${quote(snapshot.path)} ${flags.join(" ")} --apply --expect ${quote(snapshot.revision)}`,
      );
      print("Review personal rule overrides. Setup does not interpret or edit their prose.");
      print(
        "Only selections will be saved. Output is not regenerated and hosts are not connected by setup.",
      );
      print("save / back / cancel");
      return;
    }
    print("Core rules: always on. Optional rules are opt-in; skill selection follows your config.");
    const available = rows(current.report ?? baseline);
    if (stage === 1) {
      const skills = available.filter((row) => row.kind === "skill");
      print(
        `${skills.filter((row) => row.enabled).length} of ${skills.length} available skills selected.`,
      );
    }
    print(
      `Question format: ${questions ?? baseline.questions}. Use questions core|default|plain|coded|cards.`,
    );
    const kind = stage === 0 ? "modifier" : "skill";
    // With nothing selected yet, the selected-only view would be empty, so list every choice.
    const nothingSelected = !available.some((row) => row.kind === kind && row.enabled);
    const visible = available.filter(
      (row) =>
        row.kind === kind &&
        (!selectedOnly || nothingSelected || row.enabled) &&
        `${row.name} ${row.description}`.toLowerCase().includes(query.toLowerCase()),
    );
    for (const row of visible) {
      print(
        `${row.number}. [${row.enabled ? "on" : "off"}] ${row.name}${row.explicitOnly ? " (explicit only)" : ""}`,
      );
      print(`   ${(row.description ?? "").split(/(?<=\.)\s/)[0]}`);
    }
    if (!visible.length) {
      print(`No matches for ${JSON.stringify(query)}. Use clear search or show all.`);
    } else if (selectedOnly && nothingSelected) {
      const listed = query ? "every matching choice" : "every choice";
      print(`Nothing is selected yet, so ${listed} is listed. Use toggle N to select.`);
    } else if (selectedOnly) {
      print("Showing current selections. Search for relevant additions or use show all.");
    }
    if (baseline.unavailable.length) {
      print(`Retained unavailable exclusions: ${baseline.unavailable.join(", ")}`);
    }
    print("toggle N [N ...] / search TEXT / help N / next / back / cancel");
  };
  const input = createInterface({ input: process.stdin, terminal: false });
  const lines = input[Symbol.asyncIterator]();
  // Set by the SIGINT handler while a prompt is waiting.
  let interrupted = /** @type {boolean} */ (false);
  const interrupt = () => {
    interrupted = true;
    process.exitCode = 130;
    input.close();
  };
  process.once("SIGINT", interrupt);
  try {
    print(
      snapshot.text === null
        ? "New personal layer; no file has been created."
        : "Existing selections loaded.",
    );
    print(
      `CLI package version: ${JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version}`,
    );
    show(initial);
    for (;;) {
      process.stdout.write("setup> ");
      const line = await lines.next();
      if (line.done || interrupted) {
        print(
          saveAttempted
            ? "Cancelled; inspect config status for the last save attempt."
            : "Cancelled; no selections saved.",
        );
        return;
      }
      const command = line.value.trim();
      try {
        if (command === "cancel") {
          print(
            saveAttempted
              ? "Cancelled; inspect config status for the last save attempt."
              : "Cancelled; no selections saved.",
          );
          return;
        }
        if (command === "next") {
          const current = draft();
          if (stage === 1 && current.error) {
            print(`Cannot continue: ${message(current.error)}`);
          } else {
            stage = Math.min(2, stage + 1);
            query = "";
            selectedOnly = true;
          }
          show(current);
          continue;
        } else if (command === "back") {
          stage = Math.max(0, stage - 1);
          query = "";
          selectedOnly = true;
        } else if (command.startsWith("search ")) {
          query = command.slice(7);
          selectedOnly = false;
        } else if (command === "clear search") {
          query = "";
        } else if (command === "show selected") {
          selectedOnly = true;
        } else if (command === "show all") {
          query = "";
          selectedOnly = false;
        } else if (command.startsWith("questions ")) {
          const preset = command.slice(10);
          if (!QUESTION_PRESETS.includes(preset)) {
            throw new Error("Choose questions core|default|plain|coded|cards.");
          }
          questions = preset;
        } else if (command.startsWith("toggle ") || command.startsWith("help ")) {
          const help = command.startsWith("help ");
          const names = command.slice(help ? 5 : 7).split(/\s+/);
          const available = rows(draft().report ?? baseline);
          const chosen = names.map((name) => {
            const matches = available.filter(
              (row) => String(row.number) === name || row.name === name,
            );
            const [match] = matches;
            if (matches.length !== 1 || match === undefined) {
              throw new Error(`Choose an unambiguous listed number or name: ${name}`);
            }
            return match;
          });
          if (
            !help &&
            new Set(chosen.map((row) => `${row.kind}:${row.name}`)).size !== chosen.length
          ) {
            throw new Error("List each choice only once in a toggle command.");
          }
          if (
            !help &&
            chosen.some((row) => row.kind === "modifier" && !known.has(row.name) && !row.enabled)
          ) {
            throw new Error("An unavailable modifier can only be removed.");
          }
          for (const row of chosen) {
            if (help) {
              print(`${row.name}: ${row.description}`);
              print(
                `Source: ${row.origin ?? "shipped modifier"}${row.explicitOnly ? "; explicit invocation only" : ""}`,
              );
              if (row.kind === "skill") {
                print(
                  "Exclusion applies to this name in every layer, including a personal override.",
                );
              }
            } else {
              row.enabled = !row.enabled;
              const { enabled } = row;
              intent.set(`${row.kind}:${row.name}`, { kind: row.kind, name: row.name, enabled });
              // A rule that expects a skill would otherwise warn on every compose.
              for (const need of enabled ? requiredSkills(row) : []) {
                const skill = available.find((r) => r.kind === "skill" && r.name === need);
                // A skill listed in the same command keeps the toggle the user typed.
                if (!skill || chosen.includes(skill)) {
                  continue;
                }
                if (intent.has(`skill:${skill.name}`) || skill.enabled) {
                  continue;
                }
                intent.set(`skill:${skill.name}`, {
                  kind: "skill",
                  name: skill.name,
                  enabled: true,
                  automatic: true,
                });
                print(`Also selected the ${skill.name} skill, which ${row.name} expects.`);
              }
            }
          }
          // Let the snapshot supply the prior choice once the last requesting rule is off.
          if (!help) {
            const needed = new Set(available.filter((row) => row.enabled).flatMap(requiredSkills));
            for (const [key, choice] of intent) {
              if (choice.automatic && !needed.has(choice.name)) {
                intent.delete(key);
              }
            }
          }
        } else if (command === "refresh") {
          if (!stale) {
            throw new Error(
              "Refresh is available after a changed configuration; review the current draft first.",
            );
          }
          snapshot = readConfiguration(snapshot.path);
          baseline = catalog();
          stale = false;
          print(
            "Fresh configuration loaded; retained selection intent is shown for review. Refresh did not write configuration.",
          );
        } else if (command === "save") {
          if (stage !== 2) {
            throw new Error("Use next to reach Review before saving.");
          }
          if (stale) {
            throw new Error("Use refresh and review the new comparison before saving.");
          }
          const current = draft();
          if (current.next === undefined) {
            throw current.error;
          }
          if (!selectionChanges(snapshot.config, current.next).length) {
            print("No selection changes; configuration was not written.");
            return;
          }
          saveAttempted = true;
          try {
            writeConfiguration(snapshot, current.next, snapshot.revision);
          } catch (error) {
            try {
              if (readConfiguration(snapshot.path).revision !== snapshot.revision) {
                stale = true;
              }
            } catch {
              stale = true;
            }
            throw error;
          }
          let saved;
          try {
            saved = readConfiguration(snapshot.path);
            if (JSON.stringify(saved.config) !== JSON.stringify(current.next)) {
              throw new Error("Saved configuration changed; inspect config status.");
            }
            selectionReport(saved.config, saved.path);
          } catch (error) {
            stale = true;
            throw new Error(
              `Save completed but verification failed; inspect config status or refresh: ${message(error)}`,
              { cause: error },
            );
          }
          print(`Selections saved: ${saved.path}`);
          print(
            "Output was not regenerated and hosts were not connected by setup. To apply the selections, run:",
          );
          printCommand(recomposeCommand(saved.path));
          if (!usesInstaller(saved.path)) {
            print(
              "This rebuilds the rules only; add --skills-out with a new or empty directory to rebuild the skills too.",
            );
          }
          return;
        } else {
          throw new Error(
            "Unknown command. Use toggle, questions, search, help, next, back, save or cancel.",
          );
        }
      } catch (error) {
        print(`Cannot continue: ${message(error)}`);
      }
      show();
    }
  } finally {
    process.removeListener("SIGINT", interrupt);
    input.close();
  }
}
