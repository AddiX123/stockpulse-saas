#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="${REPO:-AddiX123/stockpulse-saas}"
BASE="${BASE:-/stockpulse-saas/}"
SITE_URL="${SITE_URL:-https://AddiX123.github.io/stockpulse-saas}"
API_BASE="${API_BASE:-https://api.stockpulse.app}"
BUILD_DIR="${BUILD_DIR:-/tmp/stockpulse-pages-build}"
TMP_REPO="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_REPO" "$BUILD_DIR"
}
trap cleanup EXIT

cd "$ROOT"

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is not clean. Commit or stash changes first." >&2
  exit 1
fi

rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

echo "Building static frontend for GitHub Pages..."
VITE_BASE="$BASE" \
SITE_URL="$SITE_URL" \
VITE_API_BASE="$API_BASE" \
npm --prefix web run build:pages >"$BUILD_DIR/build.log" 2>&1 || {
  cat "$BUILD_DIR/build.log" >&2
  exit 1
}

rm -rf "$BUILD_DIR/dist"
cp -r web/dist "$BUILD_DIR/dist"

test -f "$BUILD_DIR/dist/index.html"
test -f "$BUILD_DIR/dist/404.html"
test -f "$BUILD_DIR/dist/config.js"

# Keep the tracked SEO files pointed at the production domain.
git checkout -- web/public/robots.txt web/public/sitemap.xml 2>/dev/null || true

# Publish from a throwaway clone so this script never cleans the working tree
# or removes untracked local files such as .env.test.
REMOTE="$(git remote get-url origin)"
git clone --quiet "$REMOTE" "$TMP_REPO"
cd "$TMP_REPO"
git checkout --quiet --orphan pages-deploy
git rm -rf . >/dev/null 2>&1 || true
cp -r "$BUILD_DIR/dist/." .
git add -A
git commit -q -m "pages: deploy StockPulse frontend"
git push -f origin HEAD:gh-pages

if command -v gh >/dev/null 2>&1; then
  gh api -X PUT "repos/$REPO/pages" \
    -f 'source[branch]=gh-pages' \
    -f 'source[path]=/' \
    -f build_type=legacy >/dev/null
  echo "Enabled GitHub Pages from gh-pages:/"
else
  echo "gh not found; the gh-pages branch was pushed. Enable Pages in Settings > Pages."
fi

echo "Published $SITE_URL"
echo "API base: $API_BASE"