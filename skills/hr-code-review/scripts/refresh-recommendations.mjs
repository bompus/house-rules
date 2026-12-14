// Regenerates references/panel-recommendations.json from the Bug Hunt board and the source spec.
//
//   bun scripts/refresh-recommendations.mjs --fetch [--board-file board.json] [--today YYYY-MM-DD]
//   bun scripts/refresh-recommendations.mjs --check
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const refs = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "references");
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BOARD_BYTES = 20 * 1024 * 1024;
/** @param {string} a @param {string} b */
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** @param {number} n */
const round = (n) => Math.round(n * 10) / 10;
/** @param {unknown} v */
const isDate = (v) => {
  if (typeof v !== "string" || !DATE.test(v)) {
    return false;
  }
  const parsed = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === v;
};
/** @param {unknown} value */
export const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;

/**
 * Extracts current (non-superseded) rows from a Bug Hunt board JSON payload.
 * @param {any} board
 */
export function currentBoardRows(board) {
  if (
    !Array.isArray(board?.runs) ||
    !Number.isInteger(board?.meta?.planted_total) ||
    board.meta.planted_total < 1
  ) {
    throw new Error("board JSON is missing runs or a positive integer meta.planted_total");
  }
  const rows = board.runs
    .filter((/** @type {any} */ r) => r?.superseded === null || r?.superseded === undefined)
    .map((/** @type {any} */ r) => {
      for (const key of ["model", "harness", "effort"]) {
        if (typeof r?.[key] !== "string" || r[key].trim() === "") {
          throw new Error(`board row is missing ${key}`);
        }
      }
      if (!isDate(r?.date)) {
        throw new Error(`board row ${r.model} ${r.effort} has invalid date`);
      }
      if (
        !Number.isInteger(r.n_runs) ||
        r.n_runs < 1 ||
        typeof r.fixed !== "number" ||
        !Number.isFinite(r.fixed) ||
        r.fixed < 0 ||
        r.fixed > board.meta.planted_total
      ) {
        throw new Error(`board row ${r.model} ${r.effort} has invalid n_runs or fixed`);
      }
      const absent = (/** @type {unknown} */ v) => v === undefined || v === null;
      const nonNeg = (/** @type {unknown} */ v) =>
        typeof v === "number" && Number.isFinite(v) && v >= 0;
      if (!absent(r.wall_min) && !nonNeg(r.wall_min)) {
        throw new Error(`board row ${r.model} ${r.effort} has invalid wall_min`);
      }
      if (r.cost_kind === "list" && !absent(r.cost_usd) && !nonNeg(r.cost_usd)) {
        throw new Error(`board row ${r.model} ${r.effort} has invalid cost_usd`);
      }
      return {
        model: r.model,
        harness: r.harness,
        effort: r.effort,
        runs: r.n_runs,
        fixed: r.fixed,
        wallMinutes: nonNeg(r.wall_min) ? r.wall_min : null,
        costUsd: r.cost_kind === "list" && nonNeg(r.cost_usd) ? r.cost_usd : null,
        date: r.date,
      };
    });
  return { plantedTotal: /** @type {number} */ (board.meta.planted_total), rows };
}

/** @param {any[]} rows @param {number} total @param {number} noisePoints */
function boardRationale(rows, total, noisePoints) {
  const sorted = rows.toSorted((a, b) => b.fixed - a.fixed);
  const best = sorted[0];
  if (sorted.length < 2) {
    return `${best.effort} fixed ${best.fixed} of ${total} planted bugs.`;
  }
  const within = (/** @type {any} */ r) => {
    const gap = round(best.fixed - r.fixed);
    return gap === 0 || gap < noisePoints;
  };
  if (sorted.every(within)) {
    const list = sorted.map((r, i) =>
      i === 0 ? `${r.effort} fixed ${r.fixed}` : `${r.effort} ${r.fixed}`,
    );
    const joined =
      list.length === 2 ? list.join(" and ") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
    return `${joined} of ${total}, a gap within the board's run-to-run spread, so the efforts are not distinguishable on fixed bugs.`;
  }
  const saved = (/** @type {any} */ r, /** @type {string} */ key) => {
    const pct =
      best[key] > 0 && r[key] !== null && best[key] !== null
        ? Math.round((1 - r[key] / best[key]) * 100)
        : 0;
    return pct > 0 ? pct : undefined;
  };
  const clauses = sorted.slice(1).map((r) => {
    const cost = saved(r, "costUsd");
    const time = saved(r, "wallMinutes");
    const parts = [
      ...(cost === undefined ? [] : [`${cost}% less cost`]),
      ...(time === undefined ? [] : [`${time}% less time`]),
    ];
    const head = within(r)
      ? `${r.effort} (${r.fixed}) is within the board's run-to-run spread of it`
      : `${r.effort} fixed ${round(best.fixed - r.fixed)} fewer`;
    return head + (parts.length > 0 ? ` for ${parts.join(" and ")}` : "");
  });
  return `${best.effort} fixed the most (${best.fixed} of ${total}); ${clauses.join("; ")}.`;
}

/** @param {any} spec @param {any} entry @param {any} item */
function storedBoardSummary(spec, entry, item) {
  const totalMatch = /out of (\d+)$/.exec(typeof item?.metric === "string" ? item.metric : "");
  const plantedTotal = totalMatch ? Number(totalMatch[1]) : 0;
  const rows = Array.isArray(item?.efforts)
    ? item.efforts.map((/** @type {any} */ r) => ({
        effort: r?.effort,
        fixed: r?.fixed,
        costUsd: r?.listCostUsd === "unknown" ? null : r?.listCostUsd,
        wallMinutes: r?.wallMinutes === "unknown" ? null : r?.wallMinutes,
      }))
    : [];
  const valid =
    plantedTotal > 0 &&
    rows.length > 0 &&
    rows.every(
      (/** @type {any} */ r) =>
        typeof r.effort === "string" &&
        typeof r.fixed === "number" &&
        Number.isFinite(r.fixed) &&
        (r.costUsd === null || (typeof r.costUsd === "number" && Number.isFinite(r.costUsd))) &&
        (r.wallMinutes === null ||
          (typeof r.wallMinutes === "number" && Number.isFinite(r.wallMinutes))),
    );
  return {
    valid,
    task: valid ? spec.board.task.replaceAll("{plantedTotal}", String(plantedTotal)) : "",
    rationale: valid
      ? `${boardRationale(rows, plantedTotal, spec.board.noisePoints)} ${entry.rationaleTail}`
      : "",
  };
}

/**
 * Builds the catalog from a source spec, a Bug Hunt board payload, the fetch date, and any existing catalog.
 * @param {any} spec
 * @param {any} board
 * @param {string} fetched
 * @param {any} [existing]
 */
export function buildCatalog(spec, board, fetched, existing) {
  if (!isDate(fetched)) {
    throw new Error(`fetched date ${fetched} is not a real YYYY-MM-DD date`);
  }
  if (typeof spec?.board?.task !== "string" || !spec.board.task.includes("{plantedTotal}")) {
    throw new Error("source spec board.task must include {plantedTotal}");
  }
  const { plantedTotal, rows: allRows } = currentBoardRows(board);
  const task = spec.board.task.replaceAll("{plantedTotal}", String(plantedTotal));
  const priorById = new Map((existing?.entries ?? []).map((/** @type {any} */ e) => [e.id, e]));
  const boardEntries = spec.entries.map((/** @type {any} */ entry) => {
    const rows = entry.efforts.map(
      (/** @type {string} */ effort) =>
        allRows
          .filter(
            (/** @type {any} */ r) =>
              r.model === entry.boardModel &&
              r.harness === entry.boardHarness &&
              r.effort === effort,
          )
          .toSorted(
            (/** @type {any} */ a, /** @type {any} */ b) =>
              order(b.date, a.date) || b.runs - a.runs,
          )[0],
    );
    if (rows.some((/** @type {any} */ r) => r === undefined)) {
      const prior = priorById.get(entry.id);
      if (entry.status === "superseded" && prior?.kind === "board") {
        const derived = storedBoardSummary(spec, entry, prior);
        if (!derived.valid) {
          throw new Error(
            `${entry.id}: existing superseded catalog entry has invalid metric or efforts`,
          );
        }
        return {
          ...prior,
          profiles: entry.profiles,
          task: derived.task,
          model: entry.model,
          harness: entry.harness,
          route: entry.route,
          sourceUrl: spec.board.url,
          timeDefinition: entry.timeDefinition ?? spec.board.timeDefinition,
          costDefinition: entry.costDefinition ?? spec.board.costDefinition,
          limitations: entry.limitations,
          rationale: derived.rationale,
          status: "superseded",
        };
      }
      const missing = entry.efforts[rows.findIndex((/** @type {any} */ r) => r === undefined)];
      throw new Error(
        `${entry.id}: board has no current ${entry.boardModel} ${missing} row for ${entry.boardHarness}`,
      );
    }
    const runs = rows.map((/** @type {any} */ r) => r.runs);
    const low = Math.min(...runs);
    const high = Math.max(...runs);
    return {
      id: entry.id,
      kind: "board",
      profiles: entry.profiles,
      task,
      model: entry.model,
      harness: entry.harness,
      route: entry.route,
      efforts: rows.map((/** @type {any} */ r) => ({
        effort: r.effort,
        fixed: r.fixed,
        listCostUsd: r.costUsd ?? "unknown",
        wallMinutes: r.wallMinutes ?? "unknown",
      })),
      sourceUrl: spec.board.url,
      checked: fetched,
      samples: `${low === high ? `${low} runs` : `${low} to ${high} runs`} per effort, current rows; each run covers both repositories`,
      metric: `planted bugs fixed, mean of ${low === high ? low : `${low} to ${high}`}, out of ${plantedTotal}`,
      timeDefinition: entry.timeDefinition ?? spec.board.timeDefinition,
      costDefinition: entry.costDefinition ?? spec.board.costDefinition,
      limitations: entry.limitations,
      rationale: `${boardRationale(rows, plantedTotal, spec.board.noisePoints)} ${entry.rationaleTail}`,
      status: entry.status ?? "current",
    };
  });
  const ownEntries = (existing?.entries ?? []).filter(
    (/** @type {any} */ e) => e?.kind === "own-evaluation",
  );
  const entries = [...boardEntries, ...ownEntries];
  const dates = [fetched, ...entries.map((/** @type {any} */ e) => e.checked).filter(isDate)];
  return { version: 1, reviewed: dates.toSorted().at(-1), entries };
}

/** @param {string} url @param {typeof fetch} [fetchImpl] */
export async function fetchBoard(url, fetchImpl = fetch) {
  const target = new URL(url);
  if (target.protocol !== "https:") {
    throw new Error(`refusing to fetch ${url}: only https`);
  }
  const response = await fetchImpl(target, {
    signal: AbortSignal.timeout(30000),
    redirect: "error",
  });
  if (!response.ok || response.body === null) {
    throw new Error(`${url} answered ${response.status}`);
  }
  const reader = response.body.getReader();
  /** @type {Uint8Array[]} */
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.length;
    if (size > MAX_BOARD_BYTES) {
      await reader.cancel();
      throw new Error(`${url} exceeds ${MAX_BOARD_BYTES} bytes`);
    }
    chunks.push(value);
  }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
}

/** Validates that a committed catalog matches the source spec offline. @param {any} spec @param {string} raw */
export function checkCatalog(spec, raw) {
  const catalog = JSON.parse(raw);
  if (raw !== serialize(catalog)) {
    throw new Error("panel-recommendations.json is not in canonical 2-space JSON layout");
  }
  if (
    catalog?.version !== 1 ||
    !isDate(catalog?.reviewed) ||
    !Array.isArray(catalog?.entries) ||
    !catalog.entries.every(
      (/** @type {any} */ e) => e?.kind === "board" || e?.kind === "own-evaluation",
    )
  ) {
    throw new Error("panel-recommendations.json has invalid version, reviewed date, or entries");
  }
  const boardEntries = catalog.entries.filter((/** @type {any} */ e) => e?.kind === "board");
  const specIds = spec.entries.map((/** @type {any} */ e) => e.id);
  const haveIds = boardEntries.map((/** @type {any} */ e) => e.id);
  if (JSON.stringify(haveIds) !== JSON.stringify(specIds)) {
    throw new Error(
      `board entries (${haveIds.join(", ")}) do not match spec (${specIds.join(", ")})`,
    );
  }
  if (typeof spec?.board?.task !== "string" || !spec.board.task.includes("{plantedTotal}")) {
    throw new Error("source spec board.task must include {plantedTotal}");
  }
  for (const [i, entry] of spec.entries.entries()) {
    const have = boardEntries[i];
    const expected = {
      model: entry.model,
      harness: entry.harness,
      route: entry.route,
      sourceUrl: spec.board.url,
      profiles: entry.profiles,
      efforts: entry.efforts,
      timeDefinition: entry.timeDefinition ?? spec.board.timeDefinition,
      costDefinition: entry.costDefinition ?? spec.board.costDefinition,
      limitations: entry.limitations,
      status: entry.status ?? "current",
    };
    const actual = {
      model: have.model,
      harness: have.harness,
      route: have.route,
      sourceUrl: have.sourceUrl,
      profiles: have.profiles,
      efforts: (have.efforts ?? []).map((/** @type {any} */ r) => r?.effort),
      timeDefinition: have.timeDefinition,
      costDefinition: have.costDefinition,
      limitations: have.limitations,
      status: have.status,
    };
    const derived = storedBoardSummary(spec, entry, have);
    if (
      JSON.stringify(actual) !== JSON.stringify(expected) ||
      !derived.valid ||
      have.task !== derived.task ||
      have.rationale !== derived.rationale ||
      !isDate(have.checked) ||
      have.checked > catalog.reviewed
    ) {
      throw new Error(
        `${entry.id}: catalog entry does not match panel-recommendations.sources.json`,
      );
    }
  }
  return catalog;
}

/** @param {string[]} argv @param {string} [today] @param {string} [dir] */
export async function run(argv, today = new Date().toISOString().slice(0, 10), dir = refs) {
  let values;
  try {
    values = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: {
        fetch: { type: "boolean" },
        check: { type: "boolean" },
        "board-file": { type: "string" },
        today: { type: "string" },
      },
    }).values;
    if (values.fetch && values.check) {
      throw new Error("--fetch and --check are separate modes");
    }
    if (!values.fetch && !values.check) {
      throw new Error("pass --fetch (optionally with --board-file) or --check");
    }
    if (values.check && (values["board-file"] !== undefined || values.today !== undefined)) {
      throw new Error("--board-file and --today go with --fetch");
    }
    if (values["board-file"] === "") {
      throw new Error("--board-file needs a value");
    }
    if (values.today !== undefined && !isDate(values.today)) {
      throw new Error("--today must be a real YYYY-MM-DD date");
    }
  } catch (error) {
    console.error(`refresh-recommendations: ${/** @type {Error} */ (error).message}`);
    return 2;
  }
  try {
    const specPath = join(dir, "panel-recommendations.sources.json");
    const catalogPath = join(dir, "panel-recommendations.json");
    const spec = JSON.parse(readFileSync(specPath, "utf8"));
    if (values.check) {
      const catalog = checkCatalog(spec, readFileSync(catalogPath, "utf8"));
      console.log(`refresh-recommendations: catalog matches (${catalog.entries.length} entries)`);
      return 0;
    }
    const existing = existsSync(catalogPath)
      ? JSON.parse(readFileSync(catalogPath, "utf8"))
      : undefined;
    const board =
      values["board-file"] !== undefined
        ? JSON.parse(readFileSync(resolve(values["board-file"]), "utf8"))
        : await fetchBoard(spec.board.url);
    const catalog = buildCatalog(spec, board, values.today ?? today, existing);
    writeFileSync(catalogPath, serialize(catalog));
    console.log(`refresh-recommendations: wrote the catalog (${catalog.entries.length} entries)`);
    return 0;
  } catch (error) {
    console.error(`refresh-recommendations: ${/** @type {Error} */ (error).message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await run(process.argv.slice(2));
}
