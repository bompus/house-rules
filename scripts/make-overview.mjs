// Generates the dual-theme README overview diagram (overview-dark.svg and overview-light.svg) into docs/assets/.
// The starter skill count comes from examples/person/house-rules.json.
//
// Usage: bun scripts/make-overview.mjs [--out <dir>]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FONT } from "./make-banners.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const URL_TEXT = "github.com/bompus/house-rules";

const OVERVIEW_LAYERS = [
  {
    name: "Each repository's AGENTS.md",
    detail: "project facts and checks; adds, never replaces",
    dotDark: "#f472b6",
    dotLight: "#db2777",
    strokeDark: "#f472b6",
    strokeLight: "#be185d",
  },
  {
    name: "Your layer",
    detail: "your own sections and skills",
    dotDark: "#a78bfa",
    dotLight: "#7c3aed",
    strokeDark: "#a78bfa",
    strokeLight: "#6d28d9",
  },
  {
    name: "Opt-in modifiers",
    detail: "landing, plans, multi-agent, and more",
    dotDark: "#60a5fa",
    dotLight: "#2563eb",
    strokeDark: "#60a5fa",
    strokeLight: "#1d4ed8",
  },
  {
    name: "Core",
    detail: "the base every setup gets, end-of-reply check first",
    dotDark: "#5eead4",
    dotLight: "#0f766e",
    strokeDark: "#5eead4",
    strokeLight: "#0f766e",
  },
];

export const THEMES = {
  dark: {
    bgStart: "#070b18",
    bgMid: "#0a1024",
    bgEnd: "#081220",
    glowTeal: "#5eead4",
    glowTealOpacity: "0.14",
    glowViolet: "#8b5cf6",
    glowVioletOpacity: "0.18",
    grid: "#94a3b8",
    gridOpacity: "0.06",
    heading: "#f8fafc",
    subtitle: "#cbd5e1",
    muted: "#94a3b8",
    facts: "#94a3b8",
    factsStrong: "#e2e8f0",
    badgeBg: "#1e1b4b",
    badgeStroke: "#818cf8",
    badgeText: "#e0e7ff",
    cardBg: "#0e1528",
    panelBg: "#0d1426",
    panelStroke: "#334155",
    rowDivider: "#1e293b",
    status: "#5eead4",
  },
  light: {
    bgStart: "#f8fafc",
    bgMid: "#f4f7fb",
    bgEnd: "#eef6f8",
    glowTeal: "#14b8a6",
    glowTealOpacity: "0.10",
    glowViolet: "#8b5cf6",
    glowVioletOpacity: "0.09",
    grid: "#334155",
    gridOpacity: "0.055",
    heading: "#0f172a",
    subtitle: "#334155",
    muted: "#475569",
    facts: "#475569",
    factsStrong: "#0f172a",
    badgeBg: "#ede9fe",
    badgeStroke: "#7c3aed",
    badgeText: "#4c1d95",
    cardBg: "#ffffff",
    panelBg: "#ffffff",
    panelStroke: "#cbd5e1",
    rowDivider: "#e2e8f0",
    status: "#0f766e",
  },
};

/** @typedef {typeof THEMES.dark} OverviewTheme */

/** @param {string} s */
const esc = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/**
 * Read the fresh-install skill count from examples/person/house-rules.json.
 * @param {string} [rootDir]
 */
export function readFreshSkillCount(rootDir = REPO_ROOT) {
  const starter = JSON.parse(
    readFileSync(join(rootDir, "examples", "person", "house-rules.json"), "utf8"),
  );
  const count = Array.isArray(starter.skills?.include) ? starter.skills.include.length : -1;
  if (count <= 0) {
    throw new Error("examples/person/house-rules.json must list starter skills in skills.include");
  }
  return count;
}

/**
 * Render the dual-theme overview architecture diagram SVG (1200 x 675).
 * @param {{
 *   id: string,
 *   mode: "dark" | "light",
 *   theme: OverviewTheme,
 *   freshSkills: number,
 * }} opts
 */
export function renderOverviewSvg({ id, mode, theme, freshSkills }) {
  const width = 1200;
  const height = 675;
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const bgId = `${id}-bg`;
  const glowA = `${id}-glow-a`;
  const glowB = `${id}-glow-b`;
  const gridId = `${id}-grid`;

  const title = "house-rules overview: four composed layers and fresh-install defaults";
  const desc = `The four layers: Core, Opt-in modifiers, and Your layer compose into one rules file, and Each repository's AGENTS.md adds to it. A fresh install starts with core rules on, modifiers off, ${freshSkills} skills selected, and your repository's AGENTS.md.`;

  const layerCards = OVERVIEW_LAYERS.map((layer, i) => {
    const y = i * 96;
    const dot = mode === "dark" ? layer.dotDark : layer.dotLight;
    const stroke = mode === "dark" ? layer.strokeDark : layer.strokeLight;
    return [
      `    <g transform="translate(0, ${y})">`,
      `      <rect x="0" y="0" width="516" height="84" rx="12" fill="${theme.cardBg}" stroke="${stroke}" stroke-opacity="0.48" stroke-width="1.4"/>`,
      `      <text x="20" y="36" font-size="23" font-weight="700" fill="${theme.heading}">${esc(layer.name)}</text>`,
      `      <text x="20" y="64" font-size="18.5" font-weight="400" fill="${theme.subtitle}">${esc(layer.detail)}</text>`,
      `      <circle cx="488" cy="28" r="8" fill="${dot}" aria-hidden="true"/>`,
      "    </g>",
    ].join("\n");
  }).join("\n");

  const freshRows = [
    { label: "Core rules", value: "on", detail: "the end-of-reply check comes first" },
    { label: "Modifiers", value: "off", detail: "enable only the preferences you want" },
    {
      label: "Skills",
      value: `${freshSkills} selected`,
      detail: [
        "setup, review, diagnosis, explanation, planning,",
        "tests, writing, remaining work",
      ],
    },
    { label: "Repository", value: "yours", detail: "its AGENTS.md adds commands and safeguards" },
  ];

  const panelRows = freshRows
    .map((row, i) => {
      const y = 60 + i * 84 + (i > 2 ? 22 : 0);
      const divider =
        i > 0
          ? `      <line x1="24" y1="${y - 31}" x2="532" y2="${y - 31}" stroke="${theme.rowDivider}" stroke-width="1"/>\n`
          : "";
      return [
        `${divider}      <text x="24" y="${y}" font-size="21" font-weight="700" fill="${theme.heading}">${esc(row.label)}</text>`,
        `      <text x="532" y="${y}" font-size="20" font-weight="700" fill="${theme.status}" text-anchor="end">${esc(row.value)}</text>`,
        ...[row.detail]
          .flat()
          .map(
            (line, n) =>
              `      <text x="24" y="${y + 26 + n * 22}" font-size="18" font-weight="400" fill="${theme.muted}">${esc(line)}</text>`,
          ),
      ].join("\n");
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${titleId} ${descId}" font-family="${FONT}">
  <title id="${titleId}">${esc(title)}</title>
  <desc id="${descId}">${esc(desc)}</desc>
  <defs>
    <linearGradient id="${bgId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bgStart}"/>
      <stop offset="55%" stop-color="${theme.bgMid}"/>
      <stop offset="100%" stop-color="${theme.bgEnd}"/>
    </linearGradient>
    <radialGradient id="${glowA}" cx="86%" cy="12%" r="48%">
      <stop offset="0%" stop-color="${theme.glowTeal}" stop-opacity="${theme.glowTealOpacity}"/>
      <stop offset="100%" stop-color="${theme.glowTeal}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${glowB}" cx="12%" cy="90%" r="52%">
      <stop offset="0%" stop-color="${theme.glowViolet}" stop-opacity="${theme.glowVioletOpacity}"/>
      <stop offset="100%" stop-color="${theme.glowViolet}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="${gridId}" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${theme.grid}" stroke-opacity="${theme.gridOpacity}" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#${bgId})"/>
  <rect width="${width}" height="${height}" fill="url(#${gridId})"/>
  <rect width="${width}" height="${height}" fill="url(#${glowA})"/>
  <rect width="${width}" height="${height}" fill="url(#${glowB})"/>
  <g transform="translate(56, 44)">
    <rect x="0" y="0" width="144" height="28" rx="14" fill="${theme.badgeBg}" stroke="${theme.badgeStroke}" stroke-opacity="0.7" stroke-width="1.2"/>
    <circle cx="18" cy="14" r="4" fill="${theme.badgeStroke}" aria-hidden="true"/>
    <text x="31" y="19" font-size="12.5" font-weight="700" letter-spacing="1.2" fill="${theme.badgeText}">HOUSE-RULES</text>
    <text x="0" y="84" font-size="44" font-weight="800" letter-spacing="-1" fill="${theme.heading}">Working rules for coding agents</text>
    <text x="0" y="118" font-size="22" font-weight="400" fill="${theme.subtitle}">One rules file composed from layers · plus skills · MIT</text>
  </g>
  <g transform="translate(56, 208)">
    <text x="0" y="0" font-size="18" font-weight="700" letter-spacing="1" fill="${theme.heading}">THE FOUR LAYERS</text>
    <g transform="translate(0, 22)">
${layerCards}
    </g>
  </g>
  <g transform="translate(588, 208)">
    <rect x="0" y="22" width="556" height="372" rx="14" fill="${theme.panelBg}" stroke="${theme.panelStroke}" stroke-width="1.4"/>
    <text x="0" y="0" font-size="20" font-weight="700" fill="${theme.heading}">What a fresh install gets</text>
${panelRows}
  </g>
  <text x="56" y="646" font-size="17" font-weight="400" fill="${theme.facts}">Rules and skills for AI coding agents.</text>
  <text x="1144" y="646" font-size="17" font-weight="700" fill="${theme.factsStrong}" text-anchor="end">${esc(URL_TEXT)}</text>
</svg>
`;
}

/**
 * Write overview-dark.svg and overview-light.svg.
 * @param {{ outDir: string, rootDir?: string }} opts
 */
export function generateOverview({ outDir, rootDir = REPO_ROOT }) {
  mkdirSync(outDir, { recursive: true });
  const freshSkills = readFreshSkillCount(rootDir);
  return /** @type {const} */ (["dark", "light"]).map((mode) => {
    const file = `overview-${mode}.svg`;
    const id = `house-rules-overview-${mode}`;
    writeFileSync(
      join(outDir, file),
      renderOverviewSvg({ id, mode, theme: THEMES[mode], freshSkills }),
    );
    return file;
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [flag, dir] = args;
  if (args.length > 0 && (args.length !== 2 || flag !== "--out" || !dir || dir.startsWith("-"))) {
    console.error(
      `unexpected arguments: ${args.join(" ")}. Usage: bun scripts/make-overview.mjs [--out <dir>]`,
    );
    process.exit(1);
  }
  const outDir = dir ? resolve(dir) : join(REPO_ROOT, "docs", "assets");
  console.log(`wrote ${generateOverview({ outDir }).join(", ")} to ${outDir}`);
}
