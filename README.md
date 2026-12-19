# Stand and sit timer

Windows tray app that cycles sit, stand and walk blocks and nags you at each switch. Built with Tauri 2, React, TypeScript and Tailwind. Windows only.

Prototype: the single-file HTML timer in `chairlift-tools/quick-tools/stand-sit-timer`.

## Behavior

- Tray icon with a menu: pause or resume, presets, settings, quit. The icon color follows the phase (sit blue, stand orange, walk purple, paused gray).
- Each switch has an alert level, set per preset:
  - **Hard alarm:** a small always-on-top window slides up in the bottom-right corner. It beeps and flashes until the code word is typed. It doesn't take focus; click it to type.
  - **Notification:** a Windows toast. The next block starts right away.
  - **Off:** only the tray icon changes.
- The next block starts when the alarm is acknowledged: code word typed, two wrong tries ("good enough"), or the popup closed.
- Defaults: hard alarm when entering stand, notification when entering sit or walk. No preset defaults to off.
- Presets: 30 · 13 · 2, 20 · 8 · 2 (Cornell), 30 · 15, 40 · 20. Minutes and alert levels are editable.
- Code word defaults to `stretch` and is editable.
- Start with Windows is a setting.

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

The app itself builds on Windows only. GitHub Actions builds the installer and attaches it to the run as an artifact.
