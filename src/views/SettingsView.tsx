import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import { useEffect, useState, type ReactNode } from "react";
import { EVT } from "../core/events";
import { PHASE_NAME } from "../core/phases";
import { activePreset, resetPreset, type Settings } from "../core/settings";
import { loadSettings, saveSettings } from "../core/storage";
import type { Level, Phase, Preset } from "../core/timer";

const PHASES: Phase[] = ["sit", "stand", "walk"];
const LEVELS: { value: Level; label: string }[] = [
  { value: "hard", label: "Hard alarm" },
  { value: "notification", label: "Notification" },
  { value: "off", label: "Off" },
];
const LIMITS: Record<Phase, [number, number]> = { sit: [1, 120], stand: [1, 120], walk: [0, 30] };

const field = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="text-sm">{label}</span>
      {children}
    </label>
  );
}

export function SettingsView() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [codeWord, setCodeWord] = useState(settings.codeWord);
  const [autostart, setAutostart] = useState(false);
  const preset = activePreset(settings);

  useEffect(() => {
    void isEnabled().then(setAutostart);
    const win = getCurrentWindow();
    const unlisten = Promise.all([
      listen(EVT.settingsChanged, () => setSettings(loadSettings())),
      win.onCloseRequested((event) => {
        event.preventDefault();
        void win.hide();
      }),
    ]);
    return () => void unlisten.then((fns) => fns.forEach((fn) => fn()));
  }, []);

  const update = (next: Settings) => {
    setSettings(next);
    void saveSettings(next);
  };

  const updatePreset = (change: Partial<Preset>) =>
    update({ ...settings, presets: settings.presets.map((p) => (p.id === preset.id ? { ...p, ...change } : p)) });

  const setMinutes = (phase: Phase, raw: string) => {
    const value = parseInt(raw, 10);
    if (Number.isNaN(value)) return;
    const [min, max] = LIMITS[phase];
    updatePreset({ [`${phase}Min`]: Math.min(max, Math.max(min, value)) });
  };

  const setCode = (value: string) => {
    setCodeWord(value);
    if (value.trim()) update({ ...settings, codeWord: value.trim() });
  };

  const toggleAutostart = async (on: boolean) => {
    await (on ? enable() : disable());
    setAutostart(await isEnabled());
  };

  return (
    <main className="flex h-full flex-col gap-6 overflow-y-auto bg-white p-5 text-slate-900">
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Preset</h2>
        <select
          className={field}
          value={settings.presetId}
          onChange={(e) => update({ ...settings, presetId: e.target.value })}
        >
          {settings.presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Block length (minutes)</h2>
        {PHASES.map((phase) => (
          <Row key={phase} label={phase === "walk" ? "Walk (0 skips it)" : PHASE_NAME[phase]}>
            <input
              type="number"
              inputMode="numeric"
              min={LIMITS[phase][0]}
              max={LIMITS[phase][1]}
              className={`${field} w-24`}
              value={preset[`${phase}Min`]}
              onChange={(e) => setMinutes(phase, e.target.value)}
            />
          </Row>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Alert when the block starts</h2>
        {PHASES.map((phase) => (
          <Row key={phase} label={PHASE_NAME[phase]}>
            <select
              className={`${field} w-40`}
              value={preset.alerts[phase]}
              onChange={(e) => updatePreset({ alerts: { ...preset.alerts, [phase]: e.target.value as Level } })}
            >
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </Row>
        ))}
        <button
          type="button"
          className="h-10 self-start rounded-lg border border-slate-300 px-4 text-sm"
          onClick={() => update(resetPreset(settings, preset.id))}
        >
          Reset this preset
        </button>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-bold">General</h2>
        <Row label="Code word">
          <input className={`${field} w-40`} value={codeWord} maxLength={40} onChange={(e) => setCode(e.target.value)} />
        </Row>
        <Row label="Start with Windows">
          <input
            type="checkbox"
            className="size-5"
            checked={autostart}
            onChange={(e) => void toggleAutostart(e.target.checked)}
          />
        </Row>
      </section>
    </main>
  );
}
