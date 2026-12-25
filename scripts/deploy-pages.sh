#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="${REPO:-AddiX123/stockpulse-saas}"
BASE="${BASE:-/stockpulse-saas/}"
SITE_URL="${SITE_URL:-https://AddiX123.github.io/stockpulse-saas}"
API_BASE="${API_BASE:-https://api.stockpulse.app}"
BUILD_DIR="${BUILD_DIR:-/tmp/stockpulse-pages-build}"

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

if [ "$(git branch --show-current)" = "gh-pages" ]; then
  :
elif git show-ref --verify --quiet refs/heads/gh-pages; then
  git switch gh-pages
else
  git switch --orphan gh-pages
fi

# Clear both tracked and untracked build output before copying the fresh dist.
git rm -rf . 2>/dev/null || true
git clean -fd
cp -r "$BUILD_DIR/dist/." .
git add -A

if git diff --cached --quiet; then
  echo "No Pages build changes to commit."
else
  git commit -m "pages: deploy StockPulse frontend"
fi

git push -f origin gh-pages
git switch main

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