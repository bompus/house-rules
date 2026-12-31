# WXT, Vite+, UnoCSS and testing traps

Reference for Tier-2 bundled MV3 extensions built with WXT, Vite+, reactive frameworks and Playwright.

## Version-matched WXT documentation

`https://wxt.dev` serves only the latest release. Before answering WXT config, entrypoint or module questions, match the installed version:

1. Read the resolved version from `node_modules/wxt/package.json` (else lockfile, else `package.json`).
2. Inspect local shipped types first (offline, exact): `node_modules/wxt/dist/types.d.mts`, `dist/modules.d.mts`, `dist/utils/*.d.mts`, `dist/testing/*.d.mts`, and `.wxt/types/imports-module.d.mts` (run `wxt prepare` if missing).
3. Fetch version-pinned prose docs from tag `wxt-v<version>`: `https://raw.githubusercontent.com/wxt-dev/wxt/wxt-v<version>/docs/<path>.md`.
4. Before bumping WXT, read `docs/guide/resources/upgrading.md` at the target tag and check sub-package versions (`@wxt-dev/unocss`, `@wxt-dev/auto-icons`, etc.) separately.

## Measured bundler and styling traps

- **Disable Vite `modulePreload` (`build.modulePreload: false`).** Vite's default `<link rel="modulepreload" crossorigin>` does not match same-origin module fetches on `chrome-extension://` pages, causing double chunk fetches and flooding the extension error panel.
- **Keep UnoCSS Wind4 theme preflights in `"full"` mode (`preflights.theme.mode: "full"`).** In `"on-demand"` mode, colors referenced only through dynamically bound safelisted shortcuts can render transparent under `wxt dev` HMR while passing production builds. Register dynamic semantic shortcuts in a single `SEMANTIC_SHORTCUTS` map (fed into `safelist`) and verify rendered styles against a running `wxt dev` server after styling config changes.
- **Include plain `.ts`/`.js` files in UnoCSS's content pipeline.** If shared design helpers export class strings from `.ts` modules, extend `content.pipeline.include` with a regex covering `[jt]sx?` because module IDs arrive with query suffixes that globs miss.
- **Keep Shadow DOM CSS authored separately.** Exclude background entrypoints from UnoCSS, and author Shadow DOM dock/overlay styles in dedicated CSS files fed by shared CSS custom property tokens (`:root` + `:host`).
- **Keep WXT on Vite instead of attempting a `Bun.build` swap.** WXT's builder instantiates Vite plugins for virtual entrypoints, IIFE content-script wrapping, HTML prerendering and `/@vite/client` HMR; replacing it means maintaining a fork. Use Bun as the script/test runtime and Vite/Rolldown as the bundler.
- **Watch known upstream WXT + Bun issues when pinning patches:**
  - Concurrent `browser.scripting.registerContentScripts` calls during HMR reload can race and throw an unhandled `Duplicate script ID` in the service worker (`wxt-dev/wxt#2609`): catch the duplicate-ID loser and return without calling `updateContentScripts` or reloading tabs early.
  - Older Bun builds mishandle two-argument `import.meta.resolve(spec, parent)` with synthetic `file://` URLs (`oven-sh/bun#40931`): drop any local patch once your Bun pin ships the fix.
- **Avoid dual Vue/Vapor prebundling.** Alias runtime subpaths cleanly and add Vue packages to `optimizeDeps.exclude` so Vite does not emit a second reactivity/vapor runtime into `.vite/deps`.

## Testing, linting and performance gates

- **Split Vitest environments (`node` vs `happy-dom`).** Run pure logic, storage and parser tests in `node`, and reserve `happy-dom` strictly for DOM-heavy suites. Enable `fsModuleCache: true`, `restoreMocks: true`, `unstubGlobals: true`, and benchmark `pool: "forks"` capped around `min(16, cpus)` on multi-core machines.
- **Test behavior at real boundaries, not internal wiring.** Treat `chrome.*`, `fetch`, the DOM and page message bridges as boundaries; assert observable outcomes (stored state, rendered nodes, thrown errors) rather than spying on internal helpers or scraping source files with `readFileSync`.
- **Run Playwright E2E against real unpacked MV3 output.** Launch a persistent context with `--load-extension` in Chromium's new headless mode so CI and local runs never steal window focus; give concurrent E2E and visual-snapshot runs distinct `outputDir` paths so Playwright does not wipe sibling traces.
- **Exclude runtime debris from `tsconfig*.json` and linters.** Mirror `.gitignore` exclusions (`.output/**`, `coverage/**`, temporary scrape/capture JSONs) in every `tsconfig*.json`; a glob like `**/*.json` over hundreds of megabytes of temp artifacts can OOM-kill type-aware linters (`tsgolint`).
- **Enforce layer boundaries mechanically.** Use `eslint-plugin-boundaries` (for example: `shared` imports only `shared`; `content` never pulls in `ui` or `background`), import-cycle checks, bundle-size budgets, and `no-floating-promises` in `background/` and `shared/`.
- **Keep generated files serialized.** Never run concurrent tasks that rewrite `.wxt/` or `.output/` at the same time.
