<img src="assets/icon.png" width="96" height="96" alt="Deskshift app icon">

# Deskshift

Tray app for Windows and Apple Silicon Macs that cycles sit, stand and walk blocks and nags you at each switch.

The app is written in Rust on Tauri 2: the timer, tray menu, alarm sound, settings file and login item all run in Rust. The two small windows, the alarm popup and settings, are React and TypeScript with Tailwind.

## Behavior

- Tray icon (menu bar on Mac) with a menu: pause or resume, presets, settings, quit. On Mac the icon is a white desk that follows the menu bar color; on Windows it's the boxed app icon, since taskbars can be light or dark. Both dim while paused. The top row of the menu shows the next block and how long until it starts.
- Each switch has an alert level, set per preset:
  - **Hard alarm:** a small always-on-top window slides up in the bottom-right corner. It beeps (Hard alarm sound can be turned off in settings) and flashes until the code word is typed. It doesn't take focus; click it to type.
  - **Notification:** a popup in the same corner, without a code word. It closes after 30 seconds (adjustable in settings) or when clicked. An optional soft chime plays once when it appears, off by default. The next block starts right away.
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

The app is ad-hoc signed, not notarized, so macOS blocks it on first launch. This repo is private, so install with `gh`. This line runs `install.sh` from this repo. It downloads the latest release, replaces any older copy, clears the quarantine flag and opens the app:

```
gh api -H 'Accept: application/vnd.github.raw' repos/chairlift-bot/deskshift/contents/install.sh | bash
```

Once the repo is public, `curl -fsSL https://raw.githubusercontent.com/chairlift-bot/deskshift/main/install.sh | bash` works too, no GitHub CLI needed.

If macOS still blocks it, open System Settings, then Privacy & Security, and click Open Anyway.

## Layout

Tauri splits an app into the native part and the web views, so there are two source folders:

- `src-tauri/`: the Rust app. `src/engine.rs` has the timer, presets and settings checks (with tests); `src/lib.rs` runs the tray icon and menu, the clock, alarm sound, settings file and login item. `defaults.json` holds the built-in presets, `icons/` the app and tray icons.
- `src/`: the two windows. `index.html` is the entry page, `views/` has the alarm popup and settings window, `core/` the phase names and colors, code word check and preset helpers.
- `tests/`: tests for `src/core`.
- `site/`: the one-page website (`npm run site` rebuilds its CSS).
- `install.sh`: the one-line Mac installer.

## Develop

```
npm ci
npm test
npm run build
```

The website is `site/index.html`, styled with Tailwind. After changing it, run `npm run site` to rebuild `site/styles.css`.

Pull requests don't run CI. Run `npm test` and `npm run build` before opening one; the `build` workflow (Windows) can also be run by hand from the Actions tab.

To release, bump the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, merge, then run the `release` workflow by hand from the Actions tab. It builds Windows and Mac from the same commit and creates a draft release with both installers. Check the draft, then publish it. macOS runners cost about six times what Windows ones do, so Mac builds only run in the release workflow.

## Health

Deskshift is a reminder, not medical advice. The stretches are general suggestions. Stop if something hurts, and check with a doctor or physical therapist if you have an injury or a health condition.

## License

MIT. See [LICENSE](LICENSE). The software is provided as is, without warranty of any kind.
