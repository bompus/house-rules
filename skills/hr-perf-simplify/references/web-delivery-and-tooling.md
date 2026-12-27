# Web delivery and toolchain currency

Disclosed reference for [`hr-perf-simplify`](../SKILL.md) Track 4. Read this
file when the audited repository ships browser/web assets or uses JS/TS build
and type-checking tooling.

## 1. Bundle, lazy loading and splitting vs inlining

Inspect real production build artifacts (bundle analyzer output, emitted asset
sizes both raw and compressed, HTML entrypoints and network waterfalls) rather
than inferring bundle shape from source imports.

- **Lazy loading and code splitting:** load routes, below-the-fold sections,
  heavy editors/charts/maps, rarely opened dialogs, admin flows and conditional
  polyfills via dynamic `import()` so initial critical JS and CSS stay minimal.
  Verify that dynamic imports actually emit separate chunks rather than being
  pulled back into the entry bundle by static re-exports or barrel files.
- **Strategic inlining vs splitting:** decide by measured critical-path latency
  and cacheability, not a blanket rule:
  - **Inline** tiny critical CSS, small UI icons/SVGs or tiny bootstrap glue
    when avoiding an extra network round-trip improves FCP/LCP more than the
    added HTML bytes cost.
  - **Split** large vendor, framework or feature chunks that change on
    different cadences so long-lived immutable caching survives deploys and
    unused bytes stay off the initial parse/eval path.
  - Watch both extremes: over-splitting creates waterfall request overhead and
    hurts compression dictionaries; over-inlining bloats uncached HTML and
    delays streaming paint.
- **Dead weight, unused CSS and tree-shaking:** check for duplicate package
  versions, non-tree-shakable CommonJS dependencies, missing
  `"sideEffects": false` on owned pure packages, barrel files that defeat
  dead-code elimination, large unused CSS rulesets, unintended polyfills for
  unsupported old browsers and production source maps or dev-only helpers
  accidentally shipped to browsers.

## 2. Browser loading speed and Lighthouse metrics

Measure real rendered pages (Lighthouse, WebPageTest or browser performance
traces under realistic network and CPU throttling) before and after changes;
mark metrics unmeasured if no browser trace could run.

- **LCP and FCP:** eliminate render-blocking CSS/JS, preload the true LCP
  image/font with `fetchpriority="high"`, avoid `loading="lazy"` on
  above-the-fold LCP media, set `preconnect` only for genuinely critical
  origins and keep server TTFB and redirect chains minimal.
- **Client-server fetch waterfalls and render churn:** eliminate serial API or
  data fetches chained behind JS download and hydration, prefetch or stream
  critical route data (SSR/streaming HTML vs blank CSR shell where the app
  architecture allows), and cut redundant component re-renders on high-frequency
  updates.
- **Delivery encoding, caching headers and media:** serve precompressed or
  negotiated `zstd` / `br` / `gzip` with `Vary: Accept-Encoding` for text
  assets, set `Cache-Control: public, max-age=31536000, immutable` only on
  publicly shareable content-hashed static assets (preserve `private` and
  access controls on authenticated or tenant-scoped assets) with deliberate
  ETag or revalidation headers on HTML/API responses, ship modern image formats
  (WebP/AVIF with explicit `width`/`height` and responsive `srcset`) and use
  subsetted WOFF2 fonts with an intentional `font-display` policy and fallback
  metric overrides (`size-adjust`) to limit layout shift.
- **INP, TBT and CLS:** break up main-thread long tasks (>50 ms), defer
  non-essential third-party scripts and analytics, avoid forced synchronous
  layouts during hydration/scroll and reserve aspect ratios or dimensions for
  async content so layout never shifts.

## 3. Toolchain and config currency

Never rely on stale memory for bundler, compiler or linter capabilities. Check
the installed versions in manifests/lockfiles and verify current official
documentation and release notes (including recent minor/major releases) for
every tool in the project's pipeline:

- **Vite / Vite+ / Rolldown / Oxc:** check native Rolldown bundler options,
  advanced chunking (`codeSplitting` / `manualChunks` equivalents supported by
  the installed version), CSS/JS minifier choices, native module-runner or
  build-pipeline speedups, `optimizeDeps` / `build.target` alignment with real
  browser support (it converts newer syntax, not newer functions), asset inline thresholds (`assetsInlineLimit`) and native
  Oxlint/Oxfmt integration where the repo uses them.
- **TypeScript and type checkers:** check `tsconfig.json` and build scripts for
  `incremental`, project references / composite builds, `skipLibCheck`,
  `isolatedModules` / `isolatedDeclarations`, `verbatimModuleSyntax`, modern
  `moduleResolution` (`bundler` / `nodenext`), `erasableSyntaxOnly` where
  applicable and whether a native checker (`tsgo` / `tsrs`) or bundler-only
  transpile path fits the repo's supported toolchain. An `include` such as
  `**/*.json` loads every generated file under it, so exclude
  caches and build output that hold no types the project needs; one such config read 800 MB and ran out of memory. Oxlint's type-aware
  rules do not check `<script>` blocks in `.vue` files, so an unawaited promise there
  goes unreported.
- **Runtime, test and CI tooling:** check test startup overhead, worker
  parallelism, build/typecheck/lint caching, and whether newer stable releases
  add native performance flags or retire slower plugins or transforms.

Verify every proposed flag against the installed version's docs or `--help`
output, and follow release-note review rules before proposing any version
upgrade. Benchmark build time, bundle size and runtime/Lighthouse impact before
keeping any config change.
