---
name: hr-browser-extensions
description: "Checklist and recipes for Chrome and Edge Manifest V3 extensions: vanilla vs WXT/Vite+ architecture, manifest-version auto-reload and CDP reload, MV3 service workers, popup zero-jank UI, native messaging, testing and bundling traps. Use when creating, updating, debugging, reloading or testing a browser extension."
---

# Browser extensions (Manifest V3)

Use this checklist when building, updating, debugging, reloading or testing Chrome or Edge Manifest V3 extensions. Keep it updated whenever a build, browser or API trial settles a new pattern or trap.

For popup, options or injected UI work, pair with `hr-better-layout`, `hr-better-typography`, `hr-better-colors`, `hr-better-accessibility`, `hr-better-writing` and `hr-design-exploration` (where installed). For performance measurements and test pruning, pair with `hr-benchmarking` and `hr-test-audit` (where installed).

Disclosed references for specific branches:

- [Auto-reload and CDP deployment](references/reload-and-deploy.md) — non-debug `manifest.json` self-auto-reload via a native helper, CDP service-worker reload with tab refresh and verification, and multi-mode build discipline.
- [WXT, Vite+, UnoCSS and testing traps](references/wxt-and-tooling.md) — version-matched WXT doc lookup, `modulePreload`, UnoCSS dev-HMR theme preflights, Vitest pools, Playwright MV3 E2E and lint/tsconfig guards.
- [Popup and injected UI zero-jank recipes](references/ui-and-popup.md) — `800×600` popup layout, diff-gated live updates, fixed-width controls, safe URL routing, pop-out tabs and Shadow DOM isolation.

## Choose the architecture tier

Pick the simplest tier that fits the extension's UI and build needs:

| Tier                                  | When to use                                                                            | Stack                                                                                           | Verification gate                                                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tier 1: Zero-build vanilla MV3**    | Small to medium utility extensions, scrapers, download helpers, simple HTML/CSS popups | Plain JS/HTML/CSS, classic SW `importScripts`, hand-authored `manifest.json`, zero runtime deps | Single fast script (`check.js`): manifest ref check, `bun build --no-bundle` syntax check, `bun test`, `oxlint --deny-warnings`                         |
| **Tier 2: WXT + Vite+ + reactive UI** | Complex dashboards, popouts, Shadow DOM HUDs, multi-origin interceptors, HMR dev loops | WXT, Vite+, reactive framework (e.g. Vue Vapor), UnoCSS, TypeScript                             | `vp check` (type-aware lint + boundaries), framework type-check (`vue-tsc`), split Vitest (`node` / `happy-dom`), Playwright MV3 E2E + visual snapshots |

- **Decide the tier on day one so you do not migrate mid-project:** start directly on **Tier 2 (WXT + Vite+ + reactive UI + UnoCSS)** whenever the extension is expected to have more than two UI views, modals or drawers, Shadow DOM widgets, or shared derived state across views. Start on **Tier 1 (zero-build vanilla MV3)** only for small 1–2 page utilities (such as a popup plus search/options page), and pair it with a small keyed-DOM reconciler (`reconcileKeyedList`) so live updates stay jank-free without pulling in a framework.
- Do not force a bundler onto a lightweight utility extension: zero-build unpacked folders keep edit-reload loops near one second and avoid dependency churn.
- Under WXT, never hand-author `manifest.json`: let `wxt.config.ts` generate it from `entrypoints/*.content.ts` and hooks, and do not replace WXT with raw Vite or custom Rollup passes.
- Share dev CLI scripts (such as a parameterized CDP reloader) and small pure-JS recipes across repositories rather than forcing a bundled shared npm package onto a zero-build extension.

## Manifest V3 service worker and API invariants

1. **Register listeners synchronously at top level.** A dormant service worker wakes only for events registered on initial evaluation. Never persist live state solely in module globals across sleeps; store durable state in `chrome.storage.local` and ephemeral tab/run state in `chrome.storage.session`.
2. **Never mark a `runtime.onMessage` listener `async`.** Returning a Promise drops the `sendResponse` channel in Chrome/Edge. Wrap async work in an inner IIFE and return `true` synchronously when replying asynchronously.
3. **Separate serialized mutations from UI-waited reads.** Route tab/download/file mutations through a single promise queue so concurrent events cannot double-start or close each other's tabs, while keeping popup and content-script status reads on an unqueued fast path (updating shared records through a per-key serializer).
4. **Account for silent MV3 permission traps.**
   - `tab.url` and `tab.pendingUrl` silently return `undefined` without `tabs` (or host permission matching the tab).
   - After a browser restart, restored tabs have status `"unloaded"` (not `"discarded"`), and scripts cannot run in them until reloaded.
   - For side panels, wire `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` (not `openPanelOnActionIconClick`, which throws a synchronous `TypeError` and aborts the SW) and omit `default_popup`, or open the panel from a popup button.
5. **Respect MV3 CSP and real icon assets.** Extension pages block `eval`, `new Function` and inline `<script>`; isolate dynamic code in a manifest `sandbox` page (declared under `"sandbox": { "pages": [...] }` with `content_security_policy.sandbox`) communicating via `postMessage`. Every icon path in `manifest.json` must exist at its declared pixel dimensions (`16`, `32`, `48`, `128`), or be generated with `@wxt-dev/auto-icons`, or be omitted.
6. **Never bypass logins or anti-bot gates.** Track login state passively from real tabs, warn clearly in the popup/badge when a required site is logged out, and hand human checks to the user.

## Unpacked reload and deployment

1. **Bump `manifest.json` `version` on every change.** Chromium can keep running the previous service worker or cached scripts when the version is unchanged.
2. **Keep the unpacked folder path stable.** Renaming or moving an unpacked directory changes the extension ID, wipes `chrome.storage`, and breaks native-messaging `allowed_origins`.
3. **Support both non-debug and debug reload paths.** See [reload-and-deploy.md](references/reload-and-deploy.md):
   - In non-debug browsers, have any native helper or local companion report disk `manifest.json`'s `version` (`diskVersion`), compare with `isNewerVersion()`, guard against cooldowns and in-flight work (downloads, recordings, live sessions), and call `chrome.runtime.reload()`.
   - In debug browsers (CDP), run a single script (`scripts/reload.js`) that triggers `chrome.runtime.reload()`, waits for the new service worker target, verifies `running version === disk manifest.json` and loaded module symbols, and optionally refreshes open tabs matching the union of `content_scripts[].matches` and `host_permissions` so orphaned content scripts recover.
4. **Keep only one unpacked build enabled per browser.** When an extension ships multiple build modes (`HMR`, `Built`, `Profile`), tag each manifest name and action title by mode, disable the other modes, wait for builds to finish before reloading, and canary-check the built output before testing.

## Native messaging and cross-profile sync

- Frame messages with a 4-byte unsigned little-endian length prefix and chunk payloads well below Chrome's 1 MB per-message limit.
- Write local JSON indexes and state atomically (`<file>.<pid>.tmp` followed by `renameSync`) so crashes or concurrent readers never observe partial files.
- Sync state across browser profiles with a pure bidirectional merge (`updatedAt` timestamp wins, plus 30-day deletion tombstones so removals propagate without resurrecting deleted entries).
- Never expose local filesystem paths in injected page labels or log/persist signed download URLs.

## Testing, verification and agent hygiene

- Run one non-piped verification command before every commit (`check.js` for Tier 1; `lint` + `test` + `build` for Tier 2). Verify manifest file references and `importScripts` targets exist on disk.
- Pair offline unit tests with live selector-drift checks when scraping third-party sites, and test both duplicate suppression and zero-loss recovery on download/queue code.
- Before driving a debug browser, snapshot open tabs (`--tabs`), verify no active user session or draft owns the debug port, and close only helper tabs created by your pass (also on failure).
- Keep repository instruction files concise (under 32 KiB) with task-specific rules behind on-demand links, and exclude generated output and temporary artifact folders from `tsconfig*.json` and linters so type-aware tools do not OOM.
