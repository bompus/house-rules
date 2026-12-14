// Shape checks for GitHub API values and the required-check list, shared by check-pr-review.ts.

export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("malformed API object");
  }
  return value as Record<string, unknown>;
}
export function text(value: unknown): value is string {
  return typeof value === "string";
}
export function date(value: unknown): boolean {
  return text(value) && Number.isFinite(Date.parse(value));
}
export function author(value: unknown): boolean {
  if (value === null) {
    return true;
  }
  const a = record(value);
  return (
    text(a.__typename) &&
    ["Bot", "EnterpriseUserAccount", "Mannequin", "Organization", "User"].includes(a.__typename) &&
    text(a.login)
  );
}
export type CheckSuite = {
  id: string;
  workflowRun?: { runAttempt: number } | null;
};
export type CheckContext = {
  context?: string;
  state?: string;
  description?: string | null;
  databaseId?: number | null;
  name?: string;
  status?: string;
  conclusion?: string | null;
  title?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  checkSuite?: CheckSuite | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
export function validCheckSuite(value: unknown): boolean {
  if (!isRecord(value) || !text(value.id)) {
    return false;
  }
  return (
    value.workflowRun === undefined ||
    value.workflowRun === null ||
    (isRecord(value.workflowRun) &&
      typeof value.workflowRun.runAttempt === "number" &&
      Number.isSafeInteger(value.workflowRun.runAttempt) &&
      value.workflowRun.runAttempt >= 1)
  );
}

function parseTime(value: string | null | undefined): number | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}
function parseId(ctx: CheckContext): number | undefined {
  return typeof ctx.databaseId === "number" && Number.isSafeInteger(ctx.databaseId)
    ? ctx.databaseId
    : undefined;
}
function checkRunKey(ctx: CheckContext): string | undefined {
  if (ctx.name === undefined || ctx.status === undefined || !ctx.checkSuite?.id) {
    return undefined;
  }
  const workflowRun = ctx.checkSuite.workflowRun;
  if (workflowRun === undefined) {
    return undefined;
  }
  if (workflowRun !== null && workflowRun.runAttempt < 2) {
    return undefined;
  }
  return JSON.stringify([ctx.checkSuite.id, ctx.name]);
}
function maxBy<T>(items: T[], score: (item: T) => number): T[] {
  let best = -Infinity;
  let winners: T[] = [];
  for (const item of items) {
    const value = score(item);
    if (value > best) {
      best = value;
      winners = [item];
    } else if (value === best) {
      winners.push(item);
    }
  }
  return winners;
}
function selectLatestAttempts<T extends CheckContext>(group: T[]): T[] {
  const starts = group.map((ctx) => parseTime(ctx.startedAt));
  const ids = group.map(parseId);
  const ends = group.map((ctx) => parseTime(ctx.completedAt));
  const allStarts = starts.every((t) => t !== undefined);
  const noStarts = starts.every((t) => t === undefined);
  const allIds = ids.every((id) => id !== undefined);
  const allEnds = ends.every((t) => t !== undefined);

  // If databaseId and startedAt disagree on any pair that has both, keep the whole group fail-closed.
  const withBoth = group
    .map((_, i) => ({ id: ids[i], start: starts[i] }))
    .filter(
      (entry): entry is { id: number; start: number } =>
        entry.id !== undefined && entry.start !== undefined,
    )
    .toSorted((a, b) => a.id - b.id || b.start - a.start);
  for (let i = 1; i < withBoth.length; i += 1) {
    if (withBoth[i]!.start < withBoth[i - 1]!.start) {
      return group;
    }
  }

  let winners: T[];
  if (allStarts) {
    winners = maxBy(group, (ctx) => parseTime(ctx.startedAt)!);
    if (winners.length > 1 && winners.every((ctx) => parseId(ctx) !== undefined)) {
      winners = maxBy(winners, (ctx) => parseId(ctx)!);
    }
    if (winners.length > 1 && winners.every((ctx) => parseTime(ctx.completedAt) !== undefined)) {
      winners = maxBy(winners, (ctx) => parseTime(ctx.completedAt)!);
    }
  } else if (allIds) {
    winners = maxBy(group, (ctx) => parseId(ctx)!);
  } else if (noStarts && allEnds) {
    winners = maxBy(group, (ctx) => parseTime(ctx.completedAt)!);
  } else {
    return group;
  }

  // A later run supersedes an earlier attempt only when every discarded attempt had already
  // completed before the selected run started, so overlapping same-name sibling jobs stay active.
  const winnerSet = new Set(winners);
  const winnerStarts = winners.map((ctx) => parseTime(ctx.startedAt));
  const minWinnerStart = winnerStarts.every((t) => t !== undefined)
    ? Math.min(...winnerStarts)
    : undefined;
  for (const ctx of group) {
    if (winnerSet.has(ctx)) {
      continue;
    }
    if (ctx.status !== "COMPLETED") {
      return group;
    }
    if (minWinnerStart !== undefined) {
      const ctxEnd = parseTime(ctx.completedAt);
      if (ctxEnd === undefined || ctxEnd > minWinnerStart) {
        return group;
      }
    }
  }
  return winners;
}
/**
 * Deduplicates superseded check-run attempts on the same head commit, keeping the latest attempt
 * per (checkSuite.id, name) and keeping ambiguous or conflicting metadata fail-closed.
 */
export function latestContexts<T extends CheckContext>(contexts: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const ctx of contexts) {
    const key = checkRunKey(ctx);
    if (key !== undefined) {
      const list = groups.get(key);
      if (list) {
        list.push(ctx);
      } else {
        groups.set(key, [ctx]);
      }
    }
  }
  const keep = new Set<T>();
  let dropped = false;
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    const winners = selectLatestAttempts(group);
    if (winners.length < group.length) {
      dropped = true;
    }
    for (const ctx of winners) {
      keep.add(ctx);
    }
  }
  return dropped
    ? contexts.filter((ctx) => {
        const key = checkRunKey(ctx);
        return key === undefined || (groups.get(key)?.length ?? 0) < 2 || keep.has(ctx);
      })
    : contexts;
}

/** Names of the checks the base branch requires; rejects a missing base ref or a partial rule list. */
export function requiredCheckNames(baseRef: unknown): string[] {
  const ref = record(baseRef);
  const rules = record(ref.rules);
  if (record(rules.pageInfo).hasNextPage !== false || !Array.isArray(rules.nodes)) {
    throw new Error("base branch rules are incomplete");
  }
  const names = new Set<string>();
  const add = (value: unknown) => {
    if (!text(value)) {
      throw new Error("malformed required check");
    }
    names.add(value);
  };
  if (ref.branchProtectionRule !== null) {
    const rule = record(ref.branchProtectionRule);
    const contexts = rule.requiredStatusCheckContexts;
    const checks = rule.requiredStatusChecks;
    if (!Array.isArray(contexts) || !Array.isArray(checks)) {
      throw new Error("malformed branch protection rule");
    }
    for (const context of contexts) {
      add(context);
    }
    for (const check of checks) {
      add(record(check).context);
    }
  }
  for (const node of rules.nodes) {
    const rule = record(node);
    if (!text(rule.type)) {
      throw new Error("malformed base branch rule");
    }
    if (rule.type !== "REQUIRED_STATUS_CHECKS") {
      continue;
    }
    const checks = record(rule.parameters).requiredStatusChecks;
    if (!Array.isArray(checks)) {
      throw new Error("malformed required checks rule");
    }
    for (const check of checks) {
      add(record(check).context);
    }
  }
  return [...names].sort();
}
