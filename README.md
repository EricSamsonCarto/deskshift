<img src="assets/icon.png" width="96" height="96" alt="Deskshift app icon">

# Deskshift

Tray app for Windows and Apple Silicon Macs that cycles sit, stand and walk blocks and nags you at each switch. Built with Tauri 2, React, TypeScript and Tailwind.

Prototype: the single-file HTML timer in `chairlift-tools/quick-tools/stand-sit-timer`.

## Behavior

- Tray icon (menu bar on Mac) with a menu: pause or resume, presets, settings, quit. The icon color follows the phase (sit blue, stand orange, walk teal, paused gray).
- Each switch has an alert level, set per preset:
  - **Hard alarm:** a small always-on-top window slides up in the bottom-right corner. It beeps and flashes until the code word is typed. It doesn't take focus; click it to type.
  - **Notification:** a Windows toast. The next block starts right away.
  - **Off:** only the tray icon changes.
- The next block starts when the alarm is acknowledged: code word typed, two wrong tries ("good enough"), or the popup closed.
- Defaults: hard alarm when entering stand, notification when entering sit or walk. No preset defaults to off.
- Presets: 30 · 13 · 2, 20 · 8 · 2 (Cornell), 30 · 15, 40 · 20. Minutes and alert levels are editable.
- Code word defaults to `stretch` and is editable.
- Start with Windows is a setting.

## Install on Mac

The app is ad-hoc signed, not notarized, so macOS blocks it on first launch. This repo is private, so download with `gh`:

```
gh release download v0.1.0 --repo chairlift-bot/deskshift --pattern '*.dmg' --dir /tmp
hdiutil attach /tmp/Deskshift_*_aarch64.dmg
cp -R /Volumes/Deskshift/Deskshift.app /Applications/
xattr -dr com.apple.quarantine /Applications/Deskshift.app
open /Applications/Deskshift.app
```

If macOS still blocks it, open System Settings, then Privacy & Security, and click Open Anyway.

## Layout

- `src/core`: timer state, settings, code word check, stretch lists. Pure, covered by `tests/`.
- `src/engine`: runs in a hidden window. Owns the clock, tray and alerts. A Rust thread emits a `tick` event every second.
- `src/views`: the alarm popup and the settings window.
- `src-tauri`: Tauri shell, window config, permissions.

## Develop

```
npm ci
npm test
npm run build
```

The website is `site/index.html`, styled with Tailwind. After changing it, run `npm run site` to rebuild `site/styles.css`.

Pull requests build the Windows installer in GitHub Actions and attach it to the run. Pushing a `v*` tag builds the Mac DMG and attaches it to a GitHub release. Run the workflow by hand to get both as artifacts. macOS runners cost about six times what Windows ones do, so Mac builds never run on pull requests.
