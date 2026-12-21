<img src="assets/icon.png" width="96" height="96" alt="Deskshift app icon">

# Deskshift

Tray app for Windows and Apple Silicon Macs that cycles sit, stand and walk blocks and nags you at each switch. Built with Tauri 2, React, TypeScript and Tailwind.

Prototype: the single-file HTML timer in `chairlift-tools/quick-tools/stand-sit-timer`.

## Behavior

- Tray icon (menu bar on Mac) with a menu: pause or resume, presets, settings, quit. The icon is a white desk (it follows the menu bar color on Mac) and dims while paused. The top row of the menu shows the next block and how long until it starts.
- Each switch has an alert level, set per preset:
  - **Hard alarm:** a small always-on-top window slides up in the bottom-right corner. It beeps (sound can be turned off in settings) and flashes until the code word is typed. It doesn't take focus; click it to type.
  - **Notification:** a system notification. The next block starts right away.
  - **Off:** only the tray icon changes.
- The next block starts when the alarm is acknowledged: code word typed, two wrong tries ("good enough"), or the popup closed.
- Defaults: hard alarm when entering stand, notification when entering sit or walk. No preset defaults to off.
- Presets: 30 · 13 · 2, 20 · 8 · 2 (Cornell), 30 · 15, 40 · 20. Minutes, alert levels and names are editable, and you can add and delete your own presets.
- Code word defaults to `stretch` and is editable.
- After the computer sleeps for 2 minutes or more, the cycle starts over at sit. A pause survives sleep. An alarm that was waiting is dropped.
- While an alarm waits, the tray menu shows "Waiting for the alarm" in place of Pause.
- Start at login is a setting (Start with Windows, or Open at login on Mac, which adds Deskshift to System Settings > General > Login Items).

## Install on Windows

Run the `.exe` from the latest release. The installer isn't signed, so SmartScreen may show "Windows protected your PC". Choose More info, then Run anyway.

## Install on Mac

The app is ad-hoc signed, not notarized, so macOS blocks it on first launch. This repo is private, so install with `gh`. One line downloads the latest release, replaces any older copy and opens it:

```
gh release download --repo chairlift-bot/deskshift --pattern '*.dmg' --output /tmp/Deskshift.dmg --clobber && hdiutil attach -nobrowse -quiet -mountpoint /tmp/deskshift-dmg /tmp/Deskshift.dmg && (pkill -x deskshift || true) && rm -rf /Applications/Deskshift.app && cp -R /tmp/deskshift-dmg/Deskshift.app /Applications/ && hdiutil detach -quiet /tmp/deskshift-dmg && xattr -dr com.apple.quarantine /Applications/Deskshift.app && open /Applications/Deskshift.app
```

If macOS still blocks it, open System Settings, then Privacy & Security, and click Open Anyway.

## Layout

- `src-tauri/src/engine.rs`: timer, presets and settings validation. Covered by Rust tests.
- `src-tauri/src/lib.rs`: tray icon and menu, the once-a-second clock, notifications, the settings file and the two commands the settings window calls.
- `src-tauri/defaults.json`: built-in presets, shared by Rust and the settings window.
- `src/views`: the alarm popup and the settings window (React).
- `src/core`: phase names and colors, code word check, preset helpers for the settings window. Covered by `tests/`.

## Develop

```
npm ci
npm test
npm run build
```

The website is `site/index.html`, styled with Tailwind. After changing it, run `npm run site` to rebuild `site/styles.css`.

Pull requests build the Windows installer and attach it to the run.

To release, bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, merge, then run the `release` workflow by hand from the Actions tab. It builds Windows and Mac from the same commit and creates a draft release with both installers. Check the draft, then publish it. macOS runners cost about six times what Windows ones do, so Mac builds only run in the release workflow.

## Health

Deskshift is a reminder, not medical advice. The stretches are general suggestions. Stop if something hurts, and check with a doctor or physical therapist if you have an injury or a health condition.

## License

MIT. See [LICENSE](LICENSE). The software is provided as is, without warranty of any kind.
