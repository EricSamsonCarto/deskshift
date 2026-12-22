#!/usr/bin/env bash
# installs or updates Deskshift from the latest release on an Apple Silicon Mac
set -euo pipefail

repo=EricSamsonCarto/deskshift
app=/Applications/Deskshift.app

[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || { echo "Deskshift needs an Apple Silicon Mac." >&2; exit 1; }

work=$(mktemp -d)
trap 'hdiutil detach -quiet "$work/mnt" 2>/dev/null || true; rm -rf "$work"' EXIT

echo "Downloading the latest Deskshift..."
if command -v gh >/dev/null && gh auth status >/dev/null 2>&1; then
  gh release download --repo "$repo" --pattern '*.dmg' --output "$work/Deskshift.dmg"
else
  url=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | grep -o 'https://[^"]*\.dmg' | head -n 1)
  [ -n "$url" ] || { echo "No Mac download found. Install the GitHub CLI and run gh auth login, then try again." >&2; exit 1; }
  curl -fsSL "$url" -o "$work/Deskshift.dmg"
fi

mkdir "$work/mnt"
hdiutil attach -nobrowse -quiet -mountpoint "$work/mnt" "$work/Deskshift.dmg"
pkill -x deskshift 2>/dev/null || true
rm -rf "$app"
cp -R "$work/mnt/Deskshift.app" "$app"
xattr -dr com.apple.quarantine "$app"
open "$app"
echo "Deskshift is installed in Applications and running in the menu bar."
