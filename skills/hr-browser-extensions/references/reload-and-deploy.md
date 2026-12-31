# Auto-reload and CDP deployment

Two complementary mechanisms cover both normal user browsers (no remote debugging port) and automated debug browsers (CDP).

## 1. Non-debug self-auto-reload from disk `manifest.json`

When an unpacked extension communicates with a native messaging helper (or local companion service), piggyback the on-disk `manifest.json` version onto routine responses so normal Chrome/Edge profiles reload automatically without opening `chrome://extensions` or `edge://extensions`.

### Helper side (read disk version)

```js
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MANIFEST_FILE = join(import.meta.dirname, "..", "manifest.json");

export function readDiskVersion() {
  if (!existsSync(MANIFEST_FILE)) return undefined;
  try {
    const version = JSON.parse(readFileSync(MANIFEST_FILE, "utf8"))?.version;
    return typeof version === "string" && /^\d+(\.\d+)*$/.test(version) ? version : undefined;
  } catch {
    return undefined;
  }
}
```

Include `diskVersion: readDiskVersion()` in routine helper replies (such as periodic sync or library reads) so no extra polling timer or file watcher is required.

### Service worker side (guarded reload)

```js
const AUTO_RELOAD_COOLDOWN_MS = 5 * 60_000;

function isNewerVersion(disk, running) {
  if (!/^\d+(\.\d+)*$/.test(disk ?? "") || !/^\d+(\.\d+)*$/.test(running ?? "")) return false;
  const a = disk.split(".").map(Number);
  const b = running.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

async function maybeAutoReload(diskVersion, isBusy) {
  if (!isNewerVersion(diskVersion, chrome.runtime.getManifest().version)) return false;
  const prev = (await chrome.storage.local.get("autoReloadAttempt")).autoReloadAttempt;
  if (prev?.version === diskVersion && Date.now() - prev.time < AUTO_RELOAD_COOLDOWN_MS) {
    return false;
  }
  if (await isBusy()) return false;
  await chrome.storage.local.set({
    autoReloadAttempt: { version: diskVersion, time: Date.now() },
  });
  chrome.runtime.reload();
  return true;
}
```

Required safeguards:

- **Strict newer-only check:** never reload on equal or older versions, or when `diskVersion` is malformed during an in-progress write.
- **Persistent cooldown:** record `{ version, time }` in `chrome.storage.local` (never `chrome.storage.session`, which Chromium clears on `chrome.runtime.reload()`) before calling `chrome.runtime.reload()` so a failed or mismatched reload cannot loop.
- **Busy-work guard (`isBusy`):** skip reloading while downloads are `in_progress`, files are in a `starting` handshake, a media recording is active, or an unrecoverable live user session is open. Let the next routine sync retry once idle.
- **One-time bootstrap:** existing profiles running a build written before `maybeAutoReload` was added need one manual click on **Reload** to activate the mechanism.

## 2. Debug browser CDP reload, verification and tab refresh

For browsers launched with `--remote-debugging-port=9222`, ship one script (`scripts/reload.js`) with three modes:

- **Default (reload + verify):**
  1. Fetch `http://127.0.0.1:9222/json/list` and locate `type === "service_worker"` targets. Identify the right extension by evaluating `chrome.runtime.getManifest().name` or a unique `web_accessible_resources` entry (never assume only one extension is loaded). Because Chromium terminates idle MV3 service workers after ~30 s, if no matching `service_worker` target is listed, wake it first (for example via CDP `ServiceWorker.startWorker` for `chrome-extension://<id>/`, or by briefly opening and closing a lightweight extension page that touches `chrome.runtime`).
  2. Optionally close orphaned blank popup windows left by earlier runs (`about:blank`, `edge://newtab`, `chrome://newtab`).
  3. Trigger `chrome.runtime.reload()` over the SW WebSocket. Treat disconnect/timeout as expected because `reload()` tears down the SW context immediately.
  4. Poll `/json/list` until a new SW target ID comes up, then assert `runningVersion === diskManifest.version` and confirm required imported modules/symbols exist. Exit non-zero on mismatch.
  5. When refreshing content scripts (`--refresh-hosts` or always for injected apps), reload open `type === "page"` targets whose URL matches the union of `content_scripts[].matches` and `host_permissions` from `manifest.json` (plus `chrome://extensions` / `edge://extensions`). Skip non-page targets such as iframes, which fail direct `Page.reload` and reload with their parent document anyway.
- **`--check` (read-only verdict):** wake a dormant service worker if needed (without reloading the extension), then assert that the running SW version matches disk `manifest.json` and expected modules loaded.
- **`--tabs` (cleanup inventory):** print open non-extension `type === "page"` tabs so tests can verify before/after cleanup and leave unrelated tabs untouched.

## 3. Multi-mode unpacked discipline

- Tag `manifest.name` and `action.default_title` with the build mode (`(HMR)`, `(Built)`, `(PROFILE)`) and show the mode badge in the popup so stale or dual-enabled installs are obvious immediately.
- Enable only one unpacked copy of the same extension at a time: two enabled copies race on content-script injection and produce inconsistent UI state.
- Always build in the checkout the browser actually loads from (never assume a worktree build updated the primary checkout's loaded output), wait for the build to complete before reloading, and canary-check a marker string in the emitted bundle when debugging stale behavior.
- For dev HMR servers, set `strictPort: true` on a high non-excluded port (avoiding OS-reserved ranges such as port 3000 on Windows/mirrored networks) so port collisions fail loudly instead of drifting away from health checks.
