// Generates dual-theme README banners, dual-theme overview diagrams, and the GitHub social
// preview (SVG, plus social-preview.png with --png) into docs/assets/.
// Zero external runtime dependencies for SVG; --png uses rsvg-convert, resvg, or headless
// Chrome/Chromium (never ImageMagick's MVG parser).
// Usage: bun scripts/make-banners.mjs [--png] [--out <dir>]
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FONT = "system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif";

const NAME = "house-rules";
const TAGLINE = "Working rules and skills for AI coding agents";
const FACTS = "One composed rules file · Linux, macOS, Windows · MIT";
const URL_TEXT = "github.com/bompus/house-rules";

const PILLS = [
  { label: "Core rules", width: 112 },
  { label: "Opt-in modifiers", width: 162 },
  { label: "Your own layer", width: 148 },
  { label: "Each repo's AGENTS.md", width: 214 },
];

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
    markColors: ["#f472b6", "#a78bfa", "#60a5fa", "#5eead4"],
    brandStart: "#5eead4",
    brandMid: "#7dd3fc",
    brandEnd: "#a78bfa",
    heading: "#f8fafc",
    subtitle: "#cbd5e1",
    muted: "#94a3b8",
    facts: "#94a3b8",
    factsStrong: "#e2e8f0",
    pillBg: "#11182c",
    pillStroke: "#64748b",
    pillStrokeOpacity: "0.65",
    pillText: "#e2e8f0",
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
    markColors: ["#db2777", "#7c3aed", "#2563eb", "#0f766e"],
    brandStart: "#0f766e",
    brandMid: "#1d4ed8",
    brandEnd: "#5b21b6",
    heading: "#0f172a",
    subtitle: "#334155",
    muted: "#475569",
    facts: "#475569",
    factsStrong: "#0f172a",
    pillBg: "#ffffff",
    pillStroke: "#64748b",
    pillStrokeOpacity: "0.65",
    pillText: "#0f172a",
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

/** @typedef {typeof THEMES.dark} VisualTheme */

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
 * Render the stacked four-layer house-rules mark.
 * @param {string[]} colors
 * @param {number} scale
 */
function renderMark(colors, scale) {
  const bars = colors
    .map(
      (c, i) =>
        `      <rect x="0" y="${i * 28}" width="112" height="20" rx="10" fill="${c}" opacity="${(0.82 + i * 0.06).toFixed(2)}"/>`,
    )
    .join("\n");
  return scale === 1 ? bars : `    <g transform="scale(${scale})">\n${bars}\n    </g>`;
}

/**
 * Render the banner or social-preview SVG.
 * @param {{
 *   id: string,
 *   theme: VisualTheme,
 *   width: number,
 *   height: number,
 *   layout: "banner" | "social",
 *   title: string,
 *   desc: string,
 * }} opts
 */
export function renderBannerSvg({ id, theme, width, height, layout, title, desc }) {
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const bgId = `${id}-bg`;
  const glowA = `${id}-glow-a`;
  const glowB = `${id}-glow-b`;
  const gridId = `${id}-grid`;
  const brandId = `${id}-brand`;

  const pillHeight = layout === "social" ? 42 : 34;
  const pillFont = layout === "social" ? 18 : 15.5;
  const pillScale = layout === "social" ? 1.18 : 1;
  let pillX = 0;
  const pillEls = PILLS.map((p) => {
    const w = Math.round(p.width * pillScale);
    const x = pillX;
    pillX += w + 12;
    const textY = layout === "social" ? 27 : 22;
    return [
      `      <rect x="${x}" y="0" width="${w}" height="${pillHeight}" rx="${pillHeight / 2}" fill="${theme.pillBg}" stroke="${theme.pillStroke}" stroke-opacity="${theme.pillStrokeOpacity}" stroke-width="1.4"/>`,
      `      <text x="${x + w / 2}" y="${textY}" font-size="${pillFont}" font-weight="600" fill="${theme.pillText}" text-anchor="middle">${esc(p.label)}</text>`,
    ].join("\n");
  }).join("\n");

  const body =
    layout === "banner"
      ? `  <g transform="translate(88, 68)">
    <g aria-hidden="true" transform="translate(0, 38)">
${renderMark(theme.markColors, 1)}
    </g>
    <g transform="translate(158, 0)">
      <text x="0" y="72" font-size="74" font-weight="800" letter-spacing="-2" fill="url(#${brandId})">${NAME}</text>
      <text x="2" y="114" font-size="25" font-weight="400" fill="${theme.subtitle}">${esc(TAGLINE)}</text>
      <g transform="translate(0, 140)">
${pillEls}
      </g>
    </g>
  </g>`
      : `  <g transform="translate(96, 108)">
    <g aria-hidden="true" transform="translate(0, 0)">
${renderMark(theme.markColors, 0.86)}
    </g>
    <text x="0" y="212" font-size="104" font-weight="800" letter-spacing="-2.5" fill="url(#${brandId})">${NAME}</text>
    <text x="2" y="268" font-size="34" font-weight="400" fill="${theme.subtitle}">${esc(TAGLINE)}</text>
    <g transform="translate(0, 306)">
${pillEls}
    </g>
  </g>
  <text x="96" y="586" font-size="21" font-weight="400" fill="${theme.facts}">${esc(FACTS)}</text>
  <text x="1184" y="586" font-size="21" font-weight="700" fill="${theme.factsStrong}" text-anchor="end">${esc(URL_TEXT)}</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="${titleId} ${descId}" font-family="${FONT}">
  <title id="${titleId}">${esc(title)}</title>
  <desc id="${descId}">${esc(desc)}</desc>
  <defs>
    <linearGradient id="${bgId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bgStart}"/>
      <stop offset="55%" stop-color="${theme.bgMid}"/>
      <stop offset="100%" stop-color="${theme.bgEnd}"/>
    </linearGradient>
    <radialGradient id="${glowA}" cx="86%" cy="14%" r="50%">
      <stop offset="0%" stop-color="${theme.glowTeal}" stop-opacity="${theme.glowTealOpacity}"/>
      <stop offset="100%" stop-color="${theme.glowTeal}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${glowB}" cx="10%" cy="92%" r="52%">
      <stop offset="0%" stop-color="${theme.glowViolet}" stop-opacity="${theme.glowVioletOpacity}"/>
      <stop offset="100%" stop-color="${theme.glowViolet}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="${gridId}" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${theme.grid}" stroke-opacity="${theme.gridOpacity}" stroke-width="1"/>
    </pattern>
    <linearGradient id="${brandId}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.brandStart}"/>
      <stop offset="50%" stop-color="${theme.brandMid}"/>
      <stop offset="100%" stop-color="${theme.brandEnd}"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#${bgId})"/>
  <rect width="${width}" height="${height}" fill="url(#${gridId})"/>
  <rect width="${width}" height="${height}" fill="url(#${glowA})"/>
  <rect width="${width}" height="${height}" fill="url(#${glowB})"/>
${body}
</svg>
`;
}

/**
 * Render the dual-theme overview architecture diagram SVG (1200 x 675).
 * @param {{
 *   id: string,
 *   mode: "dark" | "light",
 *   theme: VisualTheme,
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
    const y = i * 84;
    const dot = mode === "dark" ? layer.dotDark : layer.dotLight;
    const stroke = mode === "dark" ? layer.strokeDark : layer.strokeLight;
    return [
      `    <g transform="translate(0, ${y})">`,
      `      <rect x="0" y="0" width="516" height="72" rx="12" fill="${theme.cardBg}" stroke="${stroke}" stroke-opacity="0.48" stroke-width="1.4"/>`,
      `      <text x="20" y="31" font-size="18.5" font-weight="700" fill="${theme.heading}">${esc(layer.name)}</text>`,
      `      <text x="20" y="54" font-size="14.5" font-weight="400" fill="${theme.subtitle}">${esc(layer.detail)}</text>`,
      `      <circle cx="486" cy="36" r="7" fill="${dot}" aria-hidden="true"/>`,
      "    </g>",
    ].join("\n");
  }).join("\n");

  const freshRows = [
    { label: "Core rules", value: "on", detail: "the end-of-reply check comes first" },
    { label: "Modifiers", value: "off", detail: "enable only the preferences you want" },
    {
      label: "Skills",
      value: `${freshSkills} selected`,
      detail: "setup, review, diagnosis, explanation, planning, tests, writing, remaining work",
    },
    { label: "Repository", value: "yours", detail: "its AGENTS.md adds commands and safeguards" },
  ];

  const panelRows = freshRows
    .map((row, i) => {
      const y = 76 + i * 74;
      const divider =
        i > 0
          ? `      <line x1="24" y1="${y - 26}" x2="532" y2="${y - 26}" stroke="${theme.rowDivider}" stroke-width="1"/>\n`
          : "";
      return [
        `${divider}      <text x="24" y="${y}" font-size="17" font-weight="700" fill="${theme.heading}">${esc(row.label)}</text>`,
        `      <text x="532" y="${y}" font-size="16" font-weight="700" fill="${theme.status}" text-anchor="end">${esc(row.value)}</text>`,
        `      <text x="24" y="${y + 22}" font-size="13.5" font-weight="400" fill="${theme.muted}">${esc(row.detail)}</text>`,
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
    <text x="0" y="116" font-size="18.5" font-weight="400" fill="${theme.subtitle}">One rules file composed from layers · plus skills · MIT</text>
  </g>
  <g transform="translate(56, 206)">
    <text x="0" y="0" font-size="13" font-weight="700" letter-spacing="1.6" fill="${theme.muted}">THE FOUR LAYERS</text>
    <g transform="translate(0, 22)">
${layerCards}
    </g>
  </g>
  <g transform="translate(588, 206)">
    <rect x="0" y="2" width="556" height="346" rx="14" fill="${theme.panelBg}" stroke="${theme.panelStroke}" stroke-width="1.4"/>
    <text x="24" y="38" font-size="20" font-weight="700" fill="${theme.heading}">What a fresh install gets</text>
${panelRows}
  </g>
  <text x="56" y="634" font-size="14.5" font-weight="400" fill="${theme.facts}">Rules and skills for AI coding agents.</text>
  <text x="1144" y="634" font-size="14.5" font-weight="700" fill="${theme.factsStrong}" text-anchor="end">${esc(URL_TEXT)}</text>
</svg>
`;
}

/**
 * Render an SVG file to a fixed-size PNG using rsvg-convert, resvg, or headless Chrome/Chromium.
 * @param {string} svgPath
 * @param {string} pngPath
 * @param {number} width
 * @param {number} height
 */
function renderSvgToPng(svgPath, pngPath, width, height) {
  const finder = process.platform === "win32" ? "where" : "which";
  /** @param {string} cmd */
  const has = (cmd) => {
    try {
      execFileSync(finder, [cmd], { stdio: "ignore" });
      return true;
    } catch {
      return false;
    }
  };
  if (has("rsvg-convert")) {
    execFileSync(
      "rsvg-convert",
      ["-w", String(width), "-h", String(height), "-o", pngPath, svgPath],
      { stdio: "inherit" },
    );
    return;
  }
  if (has("resvg")) {
    execFileSync("resvg", ["-w", String(width), "-h", String(height), svgPath, pngPath], {
      stdio: "inherit",
    });
    return;
  }
  const chromeCandidates = [
    process.env.CHROME_BIN,
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
  ].filter(Boolean);
  const chrome = chromeCandidates.find(
    (c) => c === process.env.CHROME_BIN || has(/** @type {string} */ (c)),
  );
  if (chrome) {
    const tmp = mkdtempSync(join(tmpdir(), "house-rules-banner-"));
    try {
      const htmlPath = join(tmp, "render.html");
      writeFileSync(
        htmlPath,
        `<!doctype html><html><body style="margin:0;overflow:hidden;width:${width}px;height:${height}px"><img src="${pathToFileURL(svgPath).href}" width="${width}" height="${height}" style="display:block"></body></html>`,
      );
      execFileSync(
        chrome,
        [
          "--headless=new",
          "--disable-gpu",
          "--hide-scrollbars",
          "--force-device-scale-factor=1",
          `--window-size=${width},${height}`,
          `--screenshot=${pngPath}`,
          pathToFileURL(htmlPath).href,
        ],
        { stdio: "pipe" },
      );
      return;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  throw new Error(
    "PNG rendering requires rsvg-convert, resvg, or headless Chrome/Chromium (set CHROME_BIN or install rsvg-convert).",
  );
}

/**
 * Generate all banner and overview SVGs (and optionally social-preview.png).
 * @param {{ outDir: string, renderPng?: boolean, rootDir?: string }} opts
 */
export function generateBanners({ outDir, renderPng = false, rootDir = REPO_ROOT }) {
  mkdirSync(outDir, { recursive: true });
  const freshSkills = readFreshSkillCount(rootDir);
  const bannerTitle = `${NAME}: ${TAGLINE}`;
  const bannerDesc = `${NAME} banner: ${TAGLINE} — Core rules, Opt-in modifiers, Your own layer, Each repo's AGENTS.md.`;

  const outputs = [
    {
      file: "banner-dark.svg",
      svg: renderBannerSvg({
        id: "house-rules-banner-dark",
        theme: THEMES.dark,
        width: 1280,
        height: 320,
        layout: "banner",
        title: bannerTitle,
        desc: bannerDesc,
      }),
    },
    {
      file: "banner-light.svg",
      svg: renderBannerSvg({
        id: "house-rules-banner-light",
        theme: THEMES.light,
        width: 1280,
        height: 320,
        layout: "banner",
        title: bannerTitle,
        desc: bannerDesc,
      }),
    },
    {
      file: "overview-dark.svg",
      svg: renderOverviewSvg({
        id: "house-rules-overview-dark",
        mode: "dark",
        theme: THEMES.dark,
        freshSkills,
      }),
    },
    {
      file: "overview-light.svg",
      svg: renderOverviewSvg({
        id: "house-rules-overview-light",
        mode: "light",
        theme: THEMES.light,
        freshSkills,
      }),
    },
    {
      file: "social-preview.svg",
      svg: renderBannerSvg({
        id: "house-rules-social-preview",
        theme: THEMES.dark,
        width: 1280,
        height: 640,
        layout: "social",
        title: bannerTitle,
        desc: `${bannerDesc} ${FACTS}.`,
      }),
    },
  ];

  for (const { file, svg } of outputs) {
    writeFileSync(join(outDir, file), svg);
  }

  if (renderPng) {
    renderSvgToPng(
      join(outDir, "social-preview.svg"),
      join(outDir, "social-preview.png"),
      1280,
      640,
    );
  }

  return outputs.map((o) => o.file);
}

function main() {
  const argv = process.argv.slice(2);
  let renderPng = false;
  let outDir = join(REPO_ROOT, "docs", "assets");
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--png") {
      renderPng = true;
    } else if (arg === "--out") {
      const next = argv[++i];
      if (!next) {
        console.error("--out requires a directory path");
        process.exit(1);
      }
      outDir = resolve(next);
    } else {
      console.error(
        `unknown argument: ${arg}. Usage: bun scripts/make-banners.mjs [--png] [--out <dir>]`,
      );
      process.exit(1);
    }
  }
  const files = generateBanners({ outDir, renderPng });
  console.log(`wrote ${files.join(", ")}${renderPng ? ", social-preview.png" : ""} to ${outDir}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
