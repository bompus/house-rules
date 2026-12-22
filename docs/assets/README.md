# Images

The banners and social preview are generated from
[`scripts/make-banners.mjs`](../../scripts/make-banners.mjs), and the overview from
[`scripts/make-overview.mjs`](../../scripts/make-overview.mjs):

- `banner-dark.svg` and `banner-light.svg` (1280 × 320 viewBox) are the
  dual-theme SVG banners at the top of the README.
- `overview-dark.svg` and `overview-light.svg` (1200 × 675 viewBox) are the
  dual-theme SVG architecture diagrams in the README, reading the starter skill
  count from `examples/person/house-rules.json`.
- `social-preview.svg` (1280 × 640 viewBox) is the vector source for GitHub's
  social preview image.
- `social-preview.png` (1280 × 640) is the raster export uploaded by hand in the
  repository's Settings under Social preview (GitHub does not read it from this
  folder automatically; remake and upload it whenever the banner changes).
- `banner-dark.png`, `banner-light.png`, and `overview.png` stay in place as
  compatibility assets for previously published npm READMEs that reference
  `HEAD/docs/assets/*.png`; the current `README.md` uses the generated SVGs above.

Regenerate the SVG assets (no external tools required):

```sh
bun scripts/make-banners.mjs
bun scripts/make-overview.mjs
```

Regenerate the banners and `social-preview.png` (requires `rsvg-convert`,
`resvg`, or headless Chrome/Chromium via `CHROME_BIN` or `PATH`):

```sh
bun scripts/make-banners.mjs --png
```
