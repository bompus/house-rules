// SVG accessibility, WCAG AA contrast, and reproducible asset generator tests.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { THEMES as BANNER_THEMES, generateBanners } from "../scripts/make-banners.mjs";
import { THEMES, generateOverview, readFreshSkillCount } from "../scripts/make-overview.mjs";

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const docsDir = join(rootDir, "docs");
const assetsDir = join(docsDir, "assets");

/**
 * Parse a 6-digit hex color into linear sRGB relative luminance per WCAG 2.1.
 * @param {string} hex
 */
function relativeLuminance(hex) {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  assert.ok(m?.[1] && m[2] && m[3], `expected #rrggbb hex color, got ${hex}`);
  const channels = [m[1], m[2], m[3]].map((part) => {
    const s = Number.parseInt(part, 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

/**
 * Compute WCAG contrast ratio between two #rrggbb colors.
 * @param {string} fg
 * @param {string} bg
 */
function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** @param {string} dir @returns {string[]} */
function collectSvgFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? collectSvgFiles(full) : entry.name.endsWith(".svg") ? [full] : [];
  });
}

test('every SVG under docs/ has role="img", unique title/desc ids, no NaN, and no <tspan>', () => {
  const svgFiles = collectSvgFiles(docsDir).sort();
  assert.ok(svgFiles.length >= 5, `expected at least 5 SVG assets, found ${svgFiles.length}`);

  /** @type {Set<string>} */
  const seenIds = new Set();
  for (const file of svgFiles) {
    const svg = readFileSync(file, "utf8");
    assert.match(svg, /\brole="img"/, `${file}: missing role="img"`);
    assert.doesNotMatch(svg, /<tspan\b/, `${file}: avoid <tspan> to prevent renderer overlap`);
    const labelledBy = svg.match(/\baria-labelledby="([^"]+)"/);
    assert.ok(labelledBy?.[1], `${file}: missing aria-labelledby`);
    const [titleId, descId] = labelledBy[1].trim().split(/\s+/);
    assert.ok(titleId && descId, `${file}: aria-labelledby must name both title and desc ids`);
    assert.notEqual(titleId, descId, `${file}: title and desc ids must differ`);
    assert.ok(!seenIds.has(titleId), `duplicate SVG title id: ${titleId}`);
    seenIds.add(titleId);
    assert.ok(!seenIds.has(descId), `duplicate SVG desc id: ${descId}`);
    seenIds.add(descId);

    const titleMatch = svg.match(new RegExp(`<title id="${titleId}">([^<]+)</title>`));
    const descMatch = svg.match(new RegExp(`<desc id="${descId}">([^<]+)</desc>`));
    const titleText = titleMatch?.[1]?.trim() ?? "";
    const descText = descMatch?.[1]?.trim() ?? "";
    assert.ok(titleText, `${file}: missing non-empty <title id="${titleId}">`);
    assert.ok(descText, `${file}: missing non-empty <desc id="${descId}">`);
    assert.doesNotMatch(svg, /\bNaN\b/, `${file}: SVG contains NaN`);
    assert.doesNotMatch(descText, /\b(?:NaN|undefined|null)\b/, `${file}: invalid <desc> text`);
  }
});

test("dark and light visual theme text pairs meet WCAG AA contrast (>= 4.5:1)", () => {
  for (const [mode, t] of Object.entries(THEMES)) {
    /** @type {[string, string, string][]} */
    const pairs = [
      ["heading on bgStart", t.heading, t.bgStart],
      ["heading on cardBg", t.heading, t.cardBg],
      ["subtitle on bgStart", t.subtitle, t.bgStart],
      ["subtitle on cardBg", t.subtitle, t.cardBg],
      ["muted on bgStart", t.muted, t.bgStart],
      ["muted on panelBg", t.muted, t.panelBg],
      ["facts on bgEnd", t.facts, t.bgEnd],
      ["factsStrong on bgEnd", t.factsStrong, t.bgEnd],
      ["badgeText on badgeBg", t.badgeText, t.badgeBg],
      ["status on panelBg", t.status, t.panelBg],
    ];
    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= 4.5,
        `${mode} theme ${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 is below 4.5:1`,
      );
    }
  }
});

test("banner theme text pairs meet WCAG AA contrast (>= 4.5:1)", () => {
  for (const [mode, t] of Object.entries(BANNER_THEMES)) {
    /** @type {[string, string, string][]} */
    const pairs = [
      ["brandStart on bgStart", t.brandStart, t.bgStart],
      ["brandMid on bgMid", t.brandMid, t.bgMid],
      ["brandEnd on bgEnd", t.brandEnd, t.bgEnd],
      ["tagline on bgStart", t.tagline, t.bgStart],
      ["facts on bgEnd", t.facts, t.bgEnd],
      ["repoUrl on bgEnd", t.repoUrl, t.bgEnd],
      ["pillText on pillBg", t.pillText, t.pillBg],
    ];
    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${mode} banner ${label} contrast ${ratio.toFixed(2)}:1`);
    }
  }
});

test("committed SVG assets match their generators' output and starter skill count", () => {
  const dir = mkdtempSync(join(process.env.HOUSE_RULES_TEST_TMP ?? tmpdir(), "house-rules-vis-"));
  try {
    const generated = [
      ...generateBanners({ outDir: dir }),
      ...generateOverview({ outDir: dir, rootDir }),
    ];
    assert.deepEqual(generated, [
      "banner-dark.svg",
      "banner-light.svg",
      "social-preview.svg",
      "overview-dark.svg",
      "overview-light.svg",
    ]);
    for (const file of generated) {
      assert.equal(
        readFileSync(join(assetsDir, file), "utf8"),
        readFileSync(join(dir, file), "utf8"),
        `docs/assets/${file} differs from its generator`,
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  const freshSkills = readFreshSkillCount(rootDir);
  for (const mode of ["dark", "light"]) {
    const overview = readFileSync(join(assetsDir, `overview-${mode}.svg`), "utf8");
    assert.match(overview, new RegExp(`>${freshSkills} selected</text>`));
  }
});

test("social-preview.png is a valid 1280x640 PNG and README references the dual-theme SVGs", () => {
  const png = readFileSync(join(assetsDir, "social-preview.png"));
  assert.deepEqual(png.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  assert.equal(png.toString("ascii", 12, 16), "IHDR");
  assert.equal(png.readUInt32BE(16), 1280);
  assert.equal(png.readUInt32BE(20), 640);

  const readme = readFileSync(join(rootDir, "README.md"), "utf8");
  assert.match(
    readme,
    /srcset="https:\/\/raw\.githubusercontent\.com\/bompus\/house-rules\/HEAD\/docs\/assets\/banner-dark\.svg\?v=\d+"/,
  );
  assert.match(readme, /src="docs\/assets\/banner-light\.svg\?v=\d+"/);
  assert.match(
    readme,
    /srcset="https:\/\/raw\.githubusercontent\.com\/bompus\/house-rules\/HEAD\/docs\/assets\/overview-dark\.svg\?v=\d+"/,
  );
  assert.match(readme, /src="docs\/assets\/overview-light\.svg\?v=\d+"/);
  assert.doesNotMatch(readme, /docs\/assets\/(?:banner-(?:dark|light)|overview)\.png/);

  for (const legacyPng of ["banner-dark.png", "banner-light.png", "overview.png"]) {
    assert.ok(
      existsSync(join(assetsDir, legacyPng)),
      `docs/assets/${legacyPng} must remain for published npm READMEs referencing HEAD`,
    );
  }
});
