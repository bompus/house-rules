# Popup and injected UI zero-jank recipes

Extension popups update live while the user is reading, clicking and scrolling. Apply these rules alongside `hr-better-layout`, `hr-better-typography`, `hr-better-colors`, `hr-better-accessibility` and `hr-better-writing`.

## Work with Chromium's `800×600` popup ceiling

- Chrome and Edge cap action popups at `800px` wide by `600px` tall. Narrow popups (`360–450px`) force long titles and metadata to wrap 3–5 lines and waste vertical height; widening to `640–780px` cuts wrapping sharply while staying inside the cap.
- Provide a **Pop out** control that opens `popup.html` (or a dedicated dashboard page) in a full browser tab or popup window whenever lists grow beyond a few dozen items or need side-by-side comparison.
- When an action needs a native file picker (`<input type="file">`), open the extension page in a tab first: opening an OS file dialog closes a browser action popup immediately.

## Eliminate scroll and layout jank during live updates

1. **Diff-gate every live render.** Never call `list.replaceChildren(...rows)` unconditionally on a 1-second timer or on every `chrome.storage.onChanged` event. Compute a lightweight signature for each section (or key rows by stable ID and patch only changed text/progress attributes in place) so hover states, focus, text selection and scroll positions survive live ticks.
2. **Isolate scroll containers.** Do not stack a 30+ item management list above or inside the same scroller as a 1-second live download queue. Use tabs with per-tab scroll containers (plus a slim pinned live-progress footer bar when needed) or independent left/right split panes so live updates in one list never nudge the scroll position of another.
3. **Keep transient chrome out of `<main>`'s flow.** Toasts, "Added" confirmations, and temporary banners placed above `<main>` shift the whole list up and down when they appear and expire. Put transient messages in a fixed-height footer status slot or overlay, and keep persistent urgent alerts in a bounded pinned strip.
4. **Lock geometry against micro-jitter.**
   - Set `scrollbar-gutter: stable` on scroll containers so scrollbars appearing/disappearing never reflow row widths.
   - Set `font-variant-numeric: tabular-nums` on every live counter, byte count, percentage, badge count and timestamp.
   - Give toggling buttons (`Pause` / `Paused`, `Auto-DL` / `Auto-DL: On`, `Watch` / `Getting it…`) a fixed `min-width` sized for their widest label so adjacent buttons never jump sideways when clicked.
   - Use `min-width: 0` on flex text children and `minmax(0, 1fr)` on grid tracks, with `flex-shrink: 0` on pills, icons and action buttons.
   - When appending live results to a search page after the user has interacted, freeze item order (new results append below) and set `overflow-anchor: none` only where intentional anchoring is managed in code.

## Watchlist and item links without broken URLs

- Link item titles to their canonical store or product URL when the stored key is a real `https://` product page.
- When an item is ready on a second site, preserve the store link and expose a direct link to the ready page alongside the primary action button.
- Guard against synthetic or non-navigable keys (such as internal watch slugs or loose keyword watches like `search:<key>`): route them to the extension's own search page (`search.html?q=<encoded title>`) with a distinct source badge rather than rendering a dead 404 link.
- Keep timestamps compact in dense rows (relative time like `18m ago` with the full localized timestamp in `title` / tooltip) so rows stay scannable.

## Injected page UI (content scripts)

- Mount complex injected widgets inside a **Shadow DOM** with explicit authored styles and semantic tokens (`:host`) so host-page CSS resets cannot break layout and extension styles cannot leak into the page.
- Never put `user-select: none` on a popup or panel root that contains version numbers, titles, IDs or diagnostics users copy.
- Keep badge and metadata text at `12px` (`0.75rem`) or larger, preserve visible `:focus-visible` rings, and pair every status color with text or an icon.
- Verify real screenshots in the target browser: an injected label can exist in the DOM while clipped by an ancestor `overflow: hidden` or overlapping another control.
