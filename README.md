<img src="assets/icon.png" width="96" height="96" alt="Deskshift app icon">

# [Deskshift](https://deskshift.net)


Tray app for Windows and Apple Silicon Macs that cycles sit, stand and walk blocks and nags you at each switch.

The app is written in Rust on Tauri 2: the timer, tray menu, alarm sound, settings file and login item all run in Rust. The two small windows, the alarm popup and settings, are React and TypeScript with Tailwind.

MIT. See [LICENSE](LICENSE). 

## Behavior

- Tray icon (menu bar on Mac) with a menu: pause or resume, reset preset timer, presets, settings, quit. The top row of the menu shows the next block and how long until it starts.
- Each switch has an alert level, set per preset:
  - **Hard alarm:** a small always-on-top window slides up in the bottom-right corner. It beeps (sound can be turned off in settings) and flashes until the code word is typed. It doesn't take focus, you need to click it to type.
  - **Notification:** a popup in the same corner, without a code word. It closes after 30 seconds (adjustable in settings) or when clicked. An optional soft chime plays once when it appears, off by default. The next block starts right away.
  - **Off:** only the tray icon changes.
- The next block starts when the alarm is acknowledged: code word typed, two wrong tries ("good enough"), or the popup closed.
- Defaults: hard alarm when entering stand, notification when entering sit or walk. No preset defaults to off.
- Presets: 30 · 13 · 2, 20 · 8 · 2 (Cornell), 30 · 15, 40 · 20. Minutes, alert levels and names are editable, and you can add and delete your own presets.
- Code word defaults to `stretch` and is editable.
- After the computer sleeps for 2 minutes or more, the cycle starts over at sit. A pause survives sleep. An alarm that was waiting is dropped.
- Reset preset timer starts the active preset over at sit, resumes a pause and drops a waiting alarm.
- While an alarm waits, the tray menu shows "Waiting for the alarm" in place of Pause.
- Start at login is a setting (Start with Windows, or Open at login on Mac).

## Install on Windows

Run the `.exe` from the [latest release](https://github.com/EricSamsonCarto/deskshift/releases/latest). The installer isn't signed, so SmartScreen may show "Windows protected your PC". Choose More info, then Run anyway.

## Install on Mac

macOS blocks it on first launch because it isn't notarized. This one line downloads the latest release, replaces any older copy, clears the quarantine flag and opens the app:

```
curl -fsSL https://raw.githubusercontent.com/EricSamsonCarto/deskshift/main/install.sh | bash
```

If macOS still blocks it, open System Settings, then Privacy & Security, and click Open Anyway.

## Build from source

Needs Node 22 and Rust (stable).

```
npm ci
npm test
npm run tauri dev
```

## Layout

- `src-tauri/`: the Rust app. `src/engine.rs` has the timer, presets and settings checks (with tests); `src/lib.rs` runs the tray icon and menu, the clock, alarm sound, settings file and login item. `defaults.json` holds the built-in presets, `icons/` the app and tray icons.
- `src/`: the two windows. `index.html` is the entry page, `views/` has the alarm popup and settings window, `core/` the phase names and colors, code word check and preset helpers.
- `tests/`: tests for `src/core`.
- `site/`: the one-page website (`npm run site` rebuilds its CSS).
- `install.sh`: the one-line Mac installer.

## Health + Disclaimer

Deskshift is a reminder, not medical advice. The stretches are general suggestions. Stop if something hurts, and check with a doctor or physical therapist if you have an injury or a health condition.

The software is provided as is, without warranty of any kind.
