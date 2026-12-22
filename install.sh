#!/usr/bin/env bash
# installs or updates Deskshift from the latest release on an Apple Silicon Mac
set -euo pipefail

repo=EricSamsonCarto/deskshift
app=/Applications/Deskshift.app

[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || { echo "Deskshift needs an Apple Silicon Mac." >&2; exit 1; }

work=$(mktemp -d)
trap 'hdiutil detach -quiet "$work/mnt" 2>/dev/null || true; rm -rf "$work"' EXIT

echo "Downloading the latest Deskshift..."
url=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | grep -o 'https://[^"]*\.dmg' | head -n 1)
[ -n "$url" ] || { echo "No Mac download found in the latest release of $repo." >&2; exit 1; }
curl -fsSL "$url" -o "$work/Deskshift.dmg"

mkdir "$work/mnt"
hdiutil attach -nobrowse -quiet -mountpoint "$work/mnt" "$work/Deskshift.dmg"
pkill -x deskshift 2>/dev/null || true
rm -rf "$app"
cp -R "$work/mnt/Deskshift.app" "$app"
xattr -dr com.apple.quarantine "$app"
open "$app"
echo "Deskshift is installed in Applications and running in the menu bar."
