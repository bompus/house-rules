import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  buildCatalog,
  checkCatalog,
  fetchBoard,
  run,
  serialize,
} from "../scripts/refresh-recommendations.mjs";

const SPEC = {
  version: 1,
  board: {
    url: "https://example.org/benchmark.json",
    task: "Find planted bugs: {plantedTotal} across two repositories, count fixed",
    noisePoints: 1.5,
    timeDefinition: "wall clock",
    costDefinition: "list-rate API price",
  },
  entries: [
    {
      id: "alpha-bug-hunt",
      profiles: ["balanced"],
      model: "alpha-1",
      boardModel: "Alpha 1",
      harness: "Alpha CLI",
      boardHarness: "Alpha CLI",
      route: "Alpha API",
      efforts: ["medium", "high"],
      limitations: "Synthetic benchmark",
      rationaleTail: "Start at medium.",
    },
    {
      id: "retired-bug-hunt",
      profiles: ["balanced"],
      model: "retired-1",
      boardModel: "Retired 1",
      harness: "Alpha CLI",
      boardHarness: "Alpha CLI",
      route: "Alpha API",
      efforts: ["high"],
      limitations: "Retired entry",
      rationaleTail: "Superseded.",
      status: "superseded",
    },
  ],
};

const BOARD = {
  meta: { planted_total: 100, updated: "2026-12-10" },
  runs: [
    {
      model: "Alpha 1",
      harness: "Alpha CLI",
      effort: "medium",
      n_runs: 3,
      fixed: 40,
      wall_min: 10,
      cost_usd: 5,
      cost_kind: "list",
      date: "2026-12-01",
      superseded: null,
    },
    {
      model: "Alpha 1",
      harness: "Alpha CLI",
      effort: "medium",
      n_runs: 5,
      fixed: 42,
      wall_min: 12,
      cost_usd: 6,
      cost_kind: "list",
      date: "2026-12-10",
      superseded: null,
    },
    {
      model: "Alpha 1",
      harness: "Alpha CLI",
      effort: "high",
      n_runs: 5,
      fixed: 50,
      wall_min: 24,
      cost_usd: 12,
      cost_kind: "list",
      date: "2026-12-10",
      superseded: null,
    },
    {
      model: "Alpha 1",
      harness: "Alpha CLI",
      effort: "high",
      n_runs: 9,
      fixed: 99,
      wall_min: 1,
      cost_usd: 1,
      cost_kind: "list",
      date: "2026-12-11",
      superseded: "re-run",
    },
  ],
};

test("buildCatalog picks newest current rows, computes rationale, and preserves superseded + own entries", () => {
  const existing = {
    version: 1,
    reviewed: "2026-11-01",
    entries: [
      {
        id: "retired-bug-hunt",
        kind: "board",
        profiles: ["balanced"],
        task: "Find planted bugs: 100 across two repositories, count fixed",
        model: "retired-1",
        harness: "Alpha CLI",
        route: "Alpha API",
        efforts: [{ effort: "high", fixed: 30, listCostUsd: "unknown", wallMinutes: 20 }],
        sourceUrl: "https://example.org/benchmark.json",
        checked: "2026-11-01",
        samples: "2 runs per effort, current rows; each run covers both repositories",
        metric: "planted bugs fixed, mean of 2, out of 100",
        timeDefinition: "wall clock",
        costDefinition: "list-rate API price",
        limitations: "Old text",
        rationale: "high fixed 30 of 100 planted bugs. Superseded.",
        status: "superseded",
      },
      { id: "own-alpha-1-medium-held-out", kind: "own-evaluation", checked: "2026-12-12" },
    ],
  };
  const catalog = buildCatalog(SPEC, BOARD, "2026-12-11", existing);
  assert.equal(catalog.reviewed, "2026-12-12");
  assert.equal(catalog.entries.length, 3);
  assert.deepEqual(catalog.entries[0].efforts, [
    { effort: "medium", fixed: 42, listCostUsd: 6, wallMinutes: 12 },
    { effort: "high", fixed: 50, listCostUsd: 12, wallMinutes: 24 },
  ]);
  assert.match(
    catalog.entries[0].rationale,
    /high fixed the most \(50 of 100\); medium fixed 8 fewer for 50% less cost and 50% less time/,
  );
  assert.equal(catalog.entries[1].limitations, "Retired entry");
  assert.equal(catalog.entries[2].id, "own-alpha-1-medium-held-out");
  assert.doesNotThrow(() => checkCatalog(SPEC, serialize(catalog)));
  assert.throws(
    () =>
      checkCatalog(
        {
          ...SPEC,
          entries: [{ ...SPEC.entries[0], rationaleTail: "Changed advice." }, SPEC.entries[1]],
        },
        serialize(catalog),
      ),
    /does not match/,
  );
  assert.throws(
    () => checkCatalog({ ...SPEC, board: { ...SPEC.board, noisePoints: 10 } }, serialize(catalog)),
    /does not match/,
  );
  const twoTotalSpec = {
    ...SPEC,
    board: { ...SPEC.board, task: "Find {plantedTotal} bugs (out of {plantedTotal})" },
    entries: [SPEC.entries[0]],
  };
  assert.doesNotThrow(() =>
    checkCatalog(twoTotalSpec, serialize(buildCatalog(twoTotalSpec, BOARD, "2026-12-11"))),
  );
  assert.throws(
    () =>
      buildCatalog(
        { ...SPEC, entries: [SPEC.entries[0]] },
        { ...BOARD, runs: [{ ...BOARD.runs[1], wall_min: "17.0" }, BOARD.runs[2]] },
        "2026-12-11",
      ),
    /invalid wall_min/,
  );
});

test("buildCatalog recomputes task and rationale for preserved superseded entries when spec changes", () => {
  const existing = {
    version: 1,
    reviewed: "2026-11-01",
    entries: [
      {
        id: "retired-bug-hunt",
        kind: "board",
        profiles: ["balanced"],
        task: "Find planted bugs: 100 across two repositories, count fixed",
        model: "retired-1",
        harness: "Alpha CLI",
        route: "Alpha API",
        efforts: [
          { effort: "medium", fixed: 28, listCostUsd: 5, wallMinutes: 10 },
          { effort: "high", fixed: 30, listCostUsd: 10, wallMinutes: 20 },
        ],
        sourceUrl: "https://example.org/benchmark.json",
        checked: "2026-11-01",
        samples: "2 runs per effort, current rows; each run covers both repositories",
        metric: "planted bugs fixed, mean of 2, out of 100",
        timeDefinition: "wall clock",
        costDefinition: "list-rate API price",
        limitations: "Old text",
        rationale: "Old rationale",
        status: "superseded",
      },
    ],
  };
  const updatedSpec = {
    ...SPEC,
    board: {
      ...SPEC.board,
      task: "Updated task for {plantedTotal} bugs",
      noisePoints: 3,
    },
    entries: [
      SPEC.entries[0],
      {
        ...SPEC.entries[1],
        efforts: ["medium", "high"],
        rationaleTail: "Replaced by Alpha 1.",
      },
    ],
  };
  const biggerBoard = { ...BOARD, meta: { ...BOARD.meta, planted_total: 120 } };
  const catalog = buildCatalog(updatedSpec, biggerBoard, "2026-12-11", existing);
  assert.equal(catalog.entries[1].task, "Updated task for 100 bugs");
  assert.equal(
    catalog.entries[1].rationale,
    "high fixed 30 and medium 28 of 100, a gap within the board's run-to-run spread, so the efforts are not distinguishable on fixed bugs. Replaced by Alpha 1.",
  );
  assert.doesNotThrow(() => checkCatalog(updatedSpec, serialize(catalog)));
  assert.throws(
    () =>
      buildCatalog(updatedSpec, biggerBoard, "2026-12-11", {
        ...existing,
        entries: [{ ...existing.entries[0], metric: "no total here" }],
      }),
    /invalid metric or efforts/,
  );
});

test("run writes catalog from --board-file, passes --check, and refuses invalid inputs without writing", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "refresh-recs-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const spec = { ...SPEC, entries: [SPEC.entries[0]] };
  writeFileSync(join(dir, "panel-recommendations.sources.json"), serialize(spec));
  const boardFile = join(dir, "board.json");
  writeFileSync(boardFile, JSON.stringify(BOARD));

  assert.equal(
    await run(["--fetch", "--board-file", boardFile, "--today", "2026-12-11"], undefined, dir),
    0,
  );
  assert.equal(await run(["--check"], undefined, dir), 0);
  const before = readFileSync(join(dir, "panel-recommendations.json"), "utf8");

  writeFileSync(boardFile, JSON.stringify({ meta: { planted_total: 100 }, runs: [] }));
  assert.equal(
    await run(["--fetch", "--board-file", boardFile, "--today", "2026-12-12"], undefined, dir),
    1,
  );
  assert.equal(readFileSync(join(dir, "panel-recommendations.json"), "utf8"), before);
  assert.equal(await run(["--fetch", "--check"], undefined, dir), 2);
});

test("fetchBoard refuses non-https URLs and committed catalog passes offline --check", async () => {
  await assert.rejects(() => fetchBoard("http://example.org/benchmark.json"), /only https/);
  assert.equal(await run(["--check"]), 0);
});
