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
  app?: { slug: string } | null;
  workflowRun?: {
    event: string;
    workflow: { id: string };
  } | null;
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
  const appOk =
    value.app === undefined || value.app === null || (isRecord(value.app) && text(value.app.slug));
  const workflowRunOk =
    value.workflowRun === undefined ||
    value.workflowRun === null ||
    (isRecord(value.workflowRun) &&
      text(value.workflowRun.event) &&
      isRecord(value.workflowRun.workflow) &&
      text(value.workflowRun.workflow.id));
  return appOk && workflowRunOk;
}

function parseTime(value: string | null | undefined): number | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}
function checkRunKey(ctx: CheckContext): string | undefined {
  if (ctx.name === undefined || ctx.status === undefined || !ctx.checkSuite) {
    return undefined;
  }
  const suite = ctx.checkSuite;
  if (suite.workflowRun?.workflow.id && suite.workflowRun.event) {
    return JSON.stringify([
      "workflow",
      suite.workflowRun.workflow.id,
      suite.workflowRun.event,
      ctx.name,
    ]);
  }
  if (suite.app?.slug && suite.app.slug !== "github-actions") {
    return JSON.stringify(["app", suite.app.slug, ctx.name]);
  }
  if (suite.id) {
    return JSON.stringify(["suite", suite.id, ctx.name]);
  }
  return undefined;
}
function compareCheckRuns(a: CheckContext, b: CheckContext): number {
  const aStart = parseTime(a.startedAt);
  const bStart = parseTime(b.startedAt);
  if (aStart !== undefined && bStart !== undefined && aStart !== bStart) {
    return aStart - bStart;
  }
  const aId =
    typeof a.databaseId === "number" && Number.isSafeInteger(a.databaseId)
      ? a.databaseId
      : undefined;
  const bId =
    typeof b.databaseId === "number" && Number.isSafeInteger(b.databaseId)
      ? b.databaseId
      : undefined;
  if (aId !== undefined && bId !== undefined && aId !== bId) {
    return aId - bId;
  }
  const aEnd = parseTime(a.completedAt);
  const bEnd = parseTime(b.completedAt);
  if (
    (aStart === undefined) === (bStart === undefined) &&
    aEnd !== undefined &&
    bEnd !== undefined &&
    aEnd !== bEnd
  ) {
    return aEnd - bEnd;
  }
  return 0;
}
/**
 * Deduplicates superseded check-run attempts on the same head commit, keeping the latest attempt
 * per (workflow, event, name) or (app, name) and keeping ambiguous ties fail-closed.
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
  const superseded = new Set<T>();
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    for (const ctx of group) {
      if (group.some((other) => other !== ctx && compareCheckRuns(other, ctx) > 0)) {
        superseded.add(ctx);
      }
    }
  }
  return superseded.size === 0 ? contexts : contexts.filter((ctx) => !superseded.has(ctx));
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
