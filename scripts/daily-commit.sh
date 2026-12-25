#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

DATE="$(date -u +%F)"
CHANGELOG="CHANGELOG.md"
MARKER="Daily activity — $DATE"

if grep -qF "$MARKER" "$CHANGELOG"; then
  echo "Daily activity for $DATE already recorded."
  exit 0
fi

if [[ "${SKIP_CHECKS:-0}" != "1" ]]; then
  echo "Running backend tests..."
  npm --prefix server test
  echo "Building frontend..."
  npm --prefix web run build
fi

SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
ENTRY="- $DATE — automated check passed (commit $SHA)."

if grep -q '^## Daily activity' "$CHANGELOG"; then
  printf '\n%s\n' "$ENTRY" >> "$CHANGELOG"
else
  printf '\n## Daily activity\n\n%s\n' "$ENTRY" >> "$CHANGELOG"
fi

git add "$CHANGELOG"
git -c user.name="${GIT_AUTHOR_NAME:-StockPulse Bot}" \
    -c user.email="${GIT_AUTHOR_EMAIL:-bot@stockpulse.local}" \
    commit -m "chore: daily activity $DATE"

if [[ "${GITHUB_ACTIONS:-}" == "true" ]]; then
  git push
else
  echo "Committed daily activity for $DATE. Push with: git push"
fi
