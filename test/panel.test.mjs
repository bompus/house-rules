import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changePanelPreferences,
  validatePanelPreferences,
  formatPanelPlan,
  resolvePanel,
} from "../skills/hr-code-review/scripts/panel-preferences.mjs";

import { panelPreferences as preferences, scratch } from "./fixture.mjs";

test("portable preferences replace ordered roles without mutating config or input", () => {
  const config = { custom: { retain: true }, panel: { unrelated: true } };
  const input = structuredClone(preferences);
  const next = changePanelPreferences(config, input);
  assert.deepEqual(next, { custom: { retain: true }, panel: preferences });
  next.panel.roles[0]?.candidates.reverse();
  next.custom.retain = false;
  assert.deepEqual(input, preferences);
  assert.deepEqual(config, { custom: { retain: true }, panel: { unrelated: true } });
});

test("invalid panel versions, fields, aliases and policies refuse", () => {
  const invalid = [
    null,
    [],
    { ...preferences, version: 2 },
    { ...preferences, profile: "fastest" },
    { ...preferences, model: "host-model" },
    { ...preferences, roles: [] },
    { ...preferences, roles: [{ id: "Correctness", candidates: ["review"] }] },
    { ...preferences, roles: [{ id: "review", candidates: ["provider/model"] }] },
    { ...preferences, roles: [{ id: "review", candidates: ["primary", "primary"] }] },
    { ...preferences, roles: [{ id: "review", candidates: [] }] },
    { ...preferences, roles: [{ ...preferences.roles[0], provider: "local" }] },
    { ...preferences, roles: [preferences.roles[0], preferences.roles[0]] },
    { ...preferences, policy: { ...preferences.policy, roundLimit: 0 } },
    { ...preferences, policy: { ...preferences.policy, roundLimit: 1.5 } },
    { ...preferences, policy: { ...preferences.policy, distinctFamilies: "true" } },
    { ...preferences, policy: { ...preferences.policy, fallback: "closest-model" } },
    { ...preferences, policy: { ...preferences.policy, meteredRoutes: "automatic" } },
    { ...preferences, policy: { ...preferences.policy, secret: "unsupported" } },
    { ...preferences, policy: {} },
  ];
  for (const input of invalid) {
    assert.throws(() => validatePanelPreferences(input));
  }
  assert.doesNotThrow(() => validatePanelPreferences(preferences));
});

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const bindings = {
  version: 1,
  aliases: {
    "review-primary": { families: ["anthropic"], metered: false, launch: { runner: "claude" } },
    "review-alternative": { families: ["openai"], metered: false, launch: { runner: "codex" } },
    "challenge-primary": { families: ["devin"], metered: false, launch: { runner: "devin" } },
  },
};
const resolve = (extra = {}) =>
  resolvePanel({ user: preferences, bindings, authorFamilies: ["anthropic"], ...extra });

test("author family is excluded and the next candidate fills the seat", () => {
  const plan = resolve();
  assert.equal(plan.ok, true);
  assert.deepEqual(
    plan.seats.map((seat) => [seat.role, seat.alias]),
    [
      ["correctness", "review-alternative"],
      ["contrarian", "challenge-primary"],
    ],
  );
  assert.deepEqual(plan.rejected, [
    {
      role: "correctness",
      alias: "review-primary",
      reason: "shares a model family with the author",
    },
  ]);
  assert.match(formatPanelPlan(plan), /no model has been called/);
});

test("strict exclusion needs author and family evidence", () => {
  assert.equal(resolve({ authorFamilies: [] }).ok, false);
  const unknown = {
    ...bindings,
    aliases: {
      ...bindings.aliases,
      "review-alternative": { metered: false, launch: { runner: "codex" } },
    },
  };
  const plan = resolve({ bindings: unknown });
  assert.equal(plan.ok, false);
  assert.match(plan.blockers[0]?.message ?? "", /no eligible route for role "correctness"/);
});

test("a missing binding blocks, or drops the role only when reduced panels are allowed", () => {
  const partial = {
    version: 1,
    aliases: { "challenge-primary": bindings.aliases["challenge-primary"] },
  };
  assert.equal(resolve({ bindings: partial }).ok, false);
  const reduced = resolve({
    bindings: partial,
    user: { ...preferences, policy: { ...preferences.policy, allowReducedPanel: true } },
  });
  assert.equal(reduced.ok, true);
  assert.deepEqual(reduced.reduced, ["correctness"]);
});

test("distinct families are found by trying later candidates", () => {
  const shared = {
    version: 1,
    aliases: {
      "review-primary": { families: ["openai"], metered: false, launch: { runner: "a" } },
      "review-alternative": { families: ["devin"], metered: false, launch: { runner: "b" } },
      "challenge-primary": { families: ["openai"], metered: false, launch: { runner: "c" } },
    },
  };
  const user = {
    ...preferences,
    policy: { ...preferences.policy, excludeAuthorFamily: false },
  };
  const plan = resolve({ bindings: shared, user, authorFamilies: [] });
  assert.deepEqual(
    plan.seats.map((seat) => seat.alias),
    ["review-alternative", "challenge-primary"],
  );
  const clash = resolve({
    bindings: {
      ...shared,
      aliases: { ...shared.aliases, "review-alternative": shared.aliases["review-primary"] },
    },
    user,
    authorFamilies: [],
  });
  assert.equal(clash.ok, false);
});

test("an unavailable alias is skipped, and an unknown one is refused by name", () => {
  const plan = resolve({ authorFamilies: ["meta"], unavailable: ["review-primary"] });
  assert.deepEqual(
    plan.seats.map((seat) => seat.alias),
    ["review-alternative", "challenge-primary"],
  );
  assert.deepEqual(plan.rejected, [
    { role: "correctness", alias: "review-primary", reason: "reported unavailable for this run" },
  ]);
  assert.throws(
    () => resolve({ unavailable: ["reveiw-primary"] }),
    /unavailable alias "reveiw-primary" has no binding/,
  );
});

test("too few families empties the fewest roles, later ones first, only when allowed", () => {
  const candidates = ["review-primary", "review-alternative", "challenge-primary"];
  const shared = (/** @type {boolean} */ allowReducedPanel) => ({
    ...preferences,
    roles: ["one", "two", "three"].map((id) => ({ id, candidates })),
    policy: { ...preferences.policy, distinctFamilies: true, allowReducedPanel },
  });
  const plan = resolve({ user: shared(true) });
  assert.equal(plan.ok, true);
  assert.deepEqual(
    plan.seats.map((seat) => [seat.role, seat.alias]),
    [
      ["one", "review-alternative"],
      ["two", "challenge-primary"],
    ],
  );
  assert.deepEqual(plan.reduced, ["three"]);
  assert.equal(resolve({ user: shared(false) }).ok, false);
});

test("a reduced panel keeps earlier roles and the most seats when candidate lists differ", () => {
  const seats = (/** @type {string[][]} */ lists) => {
    const roles = ["one", "two", "three"].map((id, i) => ({ id, candidates: lists[i] ?? [] }));
    const policy = { ...preferences.policy, distinctFamilies: true, allowReducedPanel: true };
    return resolve({ user: { ...preferences, roles, policy } }).seats.map((seat) => [
      seat.role,
      seat.alias,
    ]);
  };
  const [openai, devin] = ["review-alternative", "challenge-primary"];
  const expected = [
    ["one", devin],
    ["two", openai],
  ];
  assert.deepEqual(seats([[openai, devin], [openai], [devin]]), expected);
  assert.deepEqual(seats([[openai, devin], [openai], [openai]]), expected);
});

test("metered routes need explicit approval and fallback none keeps one candidate", () => {
  const metered = {
    ...bindings,
    aliases: {
      ...bindings.aliases,
      "review-alternative": { ...bindings.aliases["review-alternative"], metered: true },
    },
  };
  assert.equal(resolve({ bindings: metered }).ok, false);
  assert.equal(
    resolve({ bindings: metered, approvals: { metered: ["review-alternative"] } }).ok,
    true,
  );
  const none = { ...preferences, policy: { ...preferences.policy, fallback: "none" } };
  assert.equal(resolve({ user: none }).ok, false);
});

test("included-only allows no metered route, even an approved one, and cannot be loosened by a layer", () => {
  const metered = {
    ...bindings,
    aliases: {
      ...bindings.aliases,
      "review-alternative": { ...bindings.aliases["review-alternative"], metered: true },
    },
  };
  const strict = {
    ...preferences,
    policy: { ...preferences.policy, meteredRoutes: "included-only" },
  };
  const approved = { metered: ["review-alternative"] };
  const plan = resolve({ user: strict, bindings: metered, approvals: approved });
  assert.equal(plan.ok, false);
  assert.match(plan.rejected.at(-1)?.reason ?? "", /included-only/);
  const loosened = resolve({
    user: strict,
    task: {
      ...preferences,
      policy: { ...preferences.policy, meteredRoutes: "explicit-approval-required" },
    },
    bindings: metered,
    approvals: approved,
  });
  assert.equal(loosened.policy.meteredRoutes, "included-only");
  assert.equal(loosened.ok, false);
});

test("a binding that does not say whether it is metered is not treated as included", () => {
  const { metered: _, ...unstated } = bindings.aliases["review-alternative"];
  const unknown = {
    ...bindings,
    aliases: { ...bindings.aliases, "review-alternative": unstated },
  };
  const approved = { metered: ["review-alternative"] };
  const plan = resolve({ bindings: unknown });
  assert.equal(plan.ok, false);
  assert.match(plan.rejected.at(-1)?.reason ?? "", /does not say whether.*needs explicit approval/);
  const allowed = resolve({ bindings: unknown, approvals: approved });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.seats[0]?.metered, null);
  assert.match(formatPanelPlan(allowed), /review-alternative \(openai, may be metered\)/);
  const strict = {
    ...preferences,
    policy: { ...preferences.policy, meteredRoutes: "included-only" },
  };
  const refused = resolve({ user: strict, bindings: unknown, approvals: approved });
  assert.equal(refused.ok, false);
  assert.match(refused.rejected.at(-1)?.reason ?? "", /does not say whether.*included-only/);
});

test("an alias that is only an Object.prototype name has no binding", () => {
  const user = { ...preferences, roles: [{ id: "review", candidates: ["constructor"] }] };
  const plan = resolve({ user, bindings: { version: 1, aliases: {} }, authorFamilies: [] });
  assert.equal(plan.ok, false);
  assert.deepEqual(plan.seats, []);
  assert.equal(plan.rejected[0]?.reason, "no binding for this alias");
});

test("project and task layers replace roles but cannot loosen the user's limits", () => {
  const loose = {
    ...preferences,
    roles: [{ id: "correctness", candidates: ["review-alternative"] }],
    policy: {
      fallback: "approved-only",
      roundLimit: 5,
      meteredRoutes: "included-only",
      distinctFamilies: false,
      excludeAuthorFamily: false,
      allowReducedPanel: true,
    },
  };
  const unapproved = resolve({ project: loose });
  assert.equal(unapproved.ok, false);
  assert.match(unapproved.blockers[0]?.message ?? "", /not approved/);
  const plan = resolve({ project: loose, approvals: { project: true } });
  assert.equal(plan.roundLimit, 1);
  assert.deepEqual(plan.policy, {
    ...preferences.policy,
    meteredRoutes: "included-only",
    allowReducedPanel: false,
  });
  assert.deepEqual(
    plan.seats.map((seat) => seat.alias),
    ["review-alternative", "challenge-primary"],
  );
  const reducedUser = {
    ...preferences,
    policy: { ...preferences.policy, allowReducedPanel: true },
  };
  const tight = { ...loose, policy: { ...loose.policy, allowReducedPanel: false } };
  const task = resolve({ user: reducedUser, task: tight });
  assert.equal(task.policy.allowReducedPanel, false);
  assert.equal(resolve({ user: reducedUser }).policy.allowReducedPanel, true);
});

test("the command prints the plan, honours the project approval revision and exits by result", (t) => {
  const dir = scratch(t, "panel-plan-");
  /**
   * @param {string} name
   * @param {unknown} value
   */
  const write = (name, value) => {
    const path = join(dir, name);
    writeFileSync(path, JSON.stringify(value));
    return path;
  };
  const config = write("config.json", { panel: preferences });
  const bound = write("bindings.json", bindings);
  const run = (/** @type {string[]} */ ...args) =>
    spawnSync(
      process.execPath,
      [
        join(import.meta.dirname, "../skills/hr-code-review/scripts/panel-plan.mjs"),
        "--config",
        config,
        "--bindings",
        bound,
        "--json",
        ...args,
      ],
      { encoding: "utf8" },
    );
  const blocked = run();
  assert.equal(blocked.status, 1);
  assert.equal(JSON.parse(blocked.stdout).ok, false);
  const ok = run("--author-family", "anthropic");
  assert.equal(ok.status, 0);
  assert.equal(JSON.parse(ok.stdout).seats.length, 2);
  const out = run(
    ...["--author-family", "anthropic"],
    ...["--unavailable", "review-alternative", "--unavailable", "challenge-primary"],
  );
  assert.equal(out.status, 1);
  assert.deepEqual(
    JSON.parse(out.stdout)
      .rejected.filter((/** @type {{ reason: string }} */ item) =>
        item.reason.includes("unavailable"),
      )
      .map((/** @type {{ alias: string }} */ item) => item.alias),
    ["review-alternative", "challenge-primary"],
  );
  assert.equal(run("--author-family", "anthropic", "--unavailable", "typo").status, 2);
  const project = write("project.json", {
    ...preferences,
    roles: [{ id: "correctness", candidates: ["review-primary"] }],
  });
  const revision = () => createHash("sha256").update(readFileSync(project)).digest("hex");
  const approve = (/** @type {string} */ hash) =>
    run("--author-family", "openai", "--project", project, "--approve-project", hash);
  const original = revision();
  writeFileSync(project, "\uFEFF" + readFileSync(project, "utf8"));
  const stale = approve(original);
  assert.equal(stale.status, 1);
  assert.match(JSON.parse(stale.stdout).blockers[0].message, /not approved/);
  assert.equal(approve(revision()).status, 0);
  assert.equal(run("--config", join(dir, "missing.json")).status, 2);
});
