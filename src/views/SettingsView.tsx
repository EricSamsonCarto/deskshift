import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState, type ReactNode } from "react";
import { EVT } from "../core/events";
import { PHASE_COLOR, PHASE_NAME } from "../core/phases";
import {
  activePreset, addPreset, deletePreset, isDefaultPreset, isUnchanged, resetPreset, type Level, type Phase, type Preset, type Settings,
} from "../core/settings";

const PHASES: Phase[] = ["sit", "stand", "walk"];
const LEVELS: { value: Level; label: string }[] = [
  { value: "hard", label: "Hard alarm" },
  { value: "notification", label: "Notification" },
  { value: "off", label: "Off" },
];
const LIMITS: Record<Phase, [number, number]> = { sit: [1, 120], stand: [1, 120], walk: [0, 30] };

const IS_MAC = navigator.userAgent.includes("Mac");
// dropdowns and text boxes share one size; number boxes are half as wide
const control = "h-9 shrink-0 rounded-lg border border-line bg-white px-3 text-sm text-ink";
const field = `${control} w-40`;
const numberField = `${control} w-20 text-right tabular-nums`;

function Row({ label, phase, children }: { label: string; phase?: Phase; children: ReactNode }) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-2 text-sm text-ink-2">
        {phase && <span className="size-3 rounded-sm" style={{ background: PHASE_COLOR[phase] }} />}
        {label}
      </span>
      {children}
    </label>
  );
}

const loadSettings = () => invoke<Settings>("get_settings");

export function SettingsView() {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => void loadSettings().then(setSettings), []);
  return settings && <SettingsForm settings={settings} setSettings={setSettings} />;
}

function SettingsForm({ settings, setSettings }: { settings: Settings; setSettings: (s: Settings) => void }) {
  const [codeWord, setCodeWord] = useState(settings.codeWord);
  const [autostart, setAutostart] = useState(false);
  const [saveError, setSaveError] = useState("");
  const preset = activePreset(settings);
  const [name, setName] = useState(preset.name);

  useEffect(() => setName(preset.name), [preset.id, preset.name]);

  useEffect(() => {
    void invoke<boolean>("autostart_enabled").then(setAutostart);
    const win = getCurrentWindow();
    const unlisten = Promise.all([
      listen(EVT.settingsChanged, () => void loadSettings().then(setSettings)),
      win.onCloseRequested((event) => {
        event.preventDefault();
        void win.hide();
      }),
    ]);
    return () => void unlisten.then((fns) => fns.forEach((fn) => fn()));
  }, [setSettings]);

  const update = (next: Settings) => {
    setSettings(next);
    invoke("save_settings", { settings: next }).then(
      () => setSaveError(""),
      (err) => setSaveError(String(err)),
    );
  };

  const updatePreset = (change: Partial<Preset>) =>
    update({ ...settings, presets: settings.presets.map((p) => (p.id === preset.id ? { ...p, ...change } : p)) });

  const setMinutes = (phase: Phase, raw: string) => {
    const value = parseInt(raw, 10);
    if (Number.isNaN(value)) return;
    const [min, max] = LIMITS[phase];
    updatePreset({ [`${phase}Min`]: Math.min(max, Math.max(min, value)) });
  };

  const rename = (value: string) => {
    setName(value);
    if (value.trim()) updatePreset({ name: value.trim() });
  };

  const setPopupSeconds = (raw: string) => {
    const value = parseInt(raw, 10);
    if (!Number.isNaN(value)) update({ ...settings, popupSeconds: Math.min(300, Math.max(5, value)) });
  };

  const setCode = (value: string) => {
    setCodeWord(value);
    if (value.trim()) update({ ...settings, codeWord: value.trim() });
  };

  const toggleAutostart = (on: boolean) =>
    invoke<boolean>("set_autostart", { on }).then(setAutostart, (err) => setSaveError(String(err)));

  return (
    <main className="flex h-full flex-col gap-6 overflow-y-auto bg-page p-6 text-ink">
      {saveError && (
        <p role="alert" className="rounded-lg bg-[#fdecea] p-3 text-sm text-[#8a1c12]">
          Couldn’t save settings ({saveError}). Your changes work until you quit Deskshift.
        </p>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Manage presets</h2>
        <Row label="Preset">
          <select
            className={`${field} truncate`}
            value={settings.presetId}
            onChange={(e) => update({ ...settings, presetId: e.target.value })}
          >
            {settings.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Row>
        <Row label="Name">
          <input className={field} value={name} maxLength={40} onChange={(e) => rename(e.target.value)} />
        </Row>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="h-10 rounded-lg border border-line bg-raised px-4 text-sm transition-colors hover:bg-white disabled:cursor-default disabled:opacity-40 disabled:hover:bg-raised" onClick={() => update(addPreset(settings, crypto.randomUUID()))}>
            New preset
          </button>
          {isDefaultPreset(preset.id) ? (
            <button
              type="button"
              className="h-10 rounded-lg border border-line bg-raised px-4 text-sm transition-colors hover:bg-white disabled:cursor-default disabled:opacity-40 disabled:hover:bg-raised"
              disabled={isUnchanged(preset)}
              onClick={() => update(resetPreset(settings, preset.id))}
            >
              Reset preset
            </button>
          ) : (
            <button type="button" className="h-10 rounded-lg border border-line bg-raised px-4 text-sm transition-colors hover:bg-white disabled:cursor-default disabled:opacity-40 disabled:hover:bg-raised" onClick={() => update(deletePreset(settings, preset.id))}>
              Delete preset
            </button>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 className="text-sm font-medium">Block length (minutes)</h2>
        {PHASES.map((phase) => (
          <Row key={phase} phase={phase} label={phase === "walk" ? "Walk (0 skips it)" : PHASE_NAME[phase]}>
            <input
              type="number"
              inputMode="numeric"
              min={LIMITS[phase][0]}
              max={LIMITS[phase][1]}
              className={numberField}
              value={preset[`${phase}Min`]}
              onChange={(e) => setMinutes(phase, e.target.value)}
            />
          </Row>
        ))}
      </section>

      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 className="text-sm font-medium">Alert when the block starts</h2>
        {PHASES.map((phase) => (
          <Row key={phase} phase={phase} label={PHASE_NAME[phase]}>
            <select
              className={field}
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
      </section>

      <section className="flex flex-col gap-3 border-t border-line pt-6">
        <h2 className="text-sm font-medium">General</h2>
        <Row label={IS_MAC ? "Open at login" : "Start with Windows"}>
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={autostart}
            onChange={(e) => void toggleAutostart(e.target.checked)}
          />
        </Row>
        <Row label="Hard alarm sound">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={settings.alarmSound}
            onChange={(e) => update({ ...settings, alarmSound: e.target.checked })}
          />
        </Row>
        <Row label="Notification sound">
          <input
            type="checkbox"
            className="size-5 accent-accent"
            checked={settings.notificationSound}
            onChange={(e) => update({ ...settings, notificationSound: e.target.checked })}
          />
        </Row>
        <Row label="Notification time (seconds)">
          <input
            type="number"
            inputMode="numeric"
            min={5}
            max={300}
            className={numberField}
            value={settings.popupSeconds}
            onChange={(e) => setPopupSeconds(e.target.value)}
          />
        </Row>
        <Row label="Code word">
          <input className={field} value={codeWord} maxLength={40} onChange={(e) => setCode(e.target.value)} />
        </Row>
      </section>

      <footer className="border-t border-line pt-4 text-center text-xs text-ink-2">
        built by{" "}
        <button type="button" className="cursor-pointer underline underline-offset-2 hover:text-ink" onClick={() => void invoke("open_website")}>
          ericsamson.com
        </button>
      </footer>
    </main>
  );
}
