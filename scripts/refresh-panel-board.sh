#!/usr/bin/env bash
# Refetches the public Bug Hunt board for the panel recommendations catalog and says whether anything but the
# dates changed. When it did, the catalog is checked and the skill's tests run before the caller commits it.
# Own results are never read: a fetch keeps the catalog's own entries as they are. Only the catalog is
# touched, and when nothing but a date changed it is put back byte for byte from a copy taken before the
# fetch, so other edits in the references folder are never discarded.
#
# Usage: scripts/refresh-panel-board.sh   (prints changed=true or changed=false; to $GITHUB_OUTPUT when set)
# PANEL_BOARD_FILE: a saved board to read instead of fetching (a dry run).
set -euo pipefail
cd "$(dirname "$0")/.."

refs=skills/hr-code-review/references
script=skills/hr-code-review/scripts/refresh-recommendations.mjs
catalog="$refs/panel-recommendations.json"
out="${GITHUB_OUTPUT:-/dev/stdout}"

# The catalog without the dates every fetch rewrites (the review date and each entry's checked date).
shape() {
  jq -S 'del(.reviewed) | if .entries then .entries |= map(del(.checked)) else . end' "$1"
}
before_catalog="$(shape "$catalog")"
saved="$(mktemp -d)"
trap 'rm -rf "$saved"' EXIT
cp "$catalog" "$saved/catalog.json"

args=(--fetch)
if [ -n "${PANEL_BOARD_FILE:-}" ]; then
  args+=(--board-file "$PANEL_BOARD_FILE")
fi
bun "$script" "${args[@]}"

if [ "$before_catalog" = "$(shape "$catalog")" ]; then
  cp "$saved/catalog.json" "$catalog"
  echo "the board is unchanged"
  echo "changed=false" >>"$out"
  exit 0
fi

bun "$script" --check
bun test skills/hr-code-review test/doc-rules.test.mjs
echo "changed=true" >>"$out"
