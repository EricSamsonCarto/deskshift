import { exit } from "@tauri-apps/api/app";
import { emit, listen } from "@tauri-apps/api/event";
import { Window } from "@tauri-apps/api/window";
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification";
import { EVT, type AlarmPayload } from "../core/events";
import { PAUSED_COLOR, PHASE_COLOR, PHASE_NAME, PHASE_TITLE } from "../core/phases";
import { activePreset } from "../core/settings";
import { hasSavedSettings, loadSettings, saveSettings } from "../core/storage";
import { nextStretch } from "../core/stretches";
import {
  duePhase, formatClock, holdFor, isPaused, pause, release, remainingMs, resume, startPhase,
  type Phase, type Preset,
} from "../core/timer";
import { createTray } from "./tray";

const lengths = (p: Preset) => `${p.id}:${p.sitMin}:${p.standMin}:${p.walkMin}`;

async function notify(title: string, body: string) {
  if (!(await isPermissionGranted()) && (await requestPermission()) !== "granted") return;
  sendNotification({ title, body });
}

async function openSettings() {
  const win = await Window.getByLabel("settings");
  await win?.show();
  await win?.setFocus();
}

export async function startEngine() {
  const firstRun = !hasSavedSettings();
  let settings = loadSettings();
  let clock = startPhase(activePreset(settings), "sit", Date.now());

  const menuState = () => ({
    paused: isPaused(clock),
    presetId: settings.presetId,
    presets: settings.presets.map(({ id, name }) => ({ id, name })),
  });

  const togglePause = () => {
    if (clock.waiting) return;
    const now = Date.now();
    clock = isPaused(clock) ? resume(clock, now) : pause(clock, now);
    void tray.setMenu(menuState());
  };

  const selectPreset = (id: string) => void saveSettings({ ...settings, presetId: id });

  const tray = await createTray(
    { togglePause, selectPreset, openSettings, quit: () => void exit(0) },
    PHASE_COLOR.sit,
  );
  await tray.setMenu(menuState());

  function enter(phase: Phase, now: number) {
    const preset = activePreset(settings);
    const level = preset.alerts[phase];
    const stretch = nextStretch(phase);
    if (level === "hard") {
      clock = holdFor(clock, phase);
      const payload: AlarmPayload = { phase, name: stretch.name, how: stretch.how, codeWord: settings.codeWord };
      void emit(EVT.alarmShow, payload);
      return;
    }
    clock = startPhase(preset, phase, now);
    if (level === "notification") void notify(PHASE_TITLE[phase], `${stretch.name}. ${stretch.how}`);
  }

  function look(now: number): [string, string] {
    if (clock.waiting) return [PHASE_COLOR[clock.phase], "Waiting for you"];
    const text = `${PHASE_NAME[clock.phase]} ${formatClock(remainingMs(clock, now))}`;
    if (isPaused(clock)) return [PAUSED_COLOR, `Paused · ${text}`];
    return [PHASE_COLOR[clock.phase], text];
  }

  await listen(EVT.tick, () => {
    const now = Date.now();
    const due = duePhase(clock, activePreset(settings), now);
    if (due) enter(due, now);
    const [color, tooltip] = look(now);
    void tray.setLook(color, tooltip);
  });

  await listen(EVT.alarmAck, () => {
    clock = release(clock, activePreset(settings), Date.now());
  });

  await listen(EVT.settingsChanged, () => {
    const before = lengths(activePreset(settings));
    settings = loadSettings();
    const preset = activePreset(settings);
    if (lengths(preset) !== before) {
      if (clock.waiting) void emit(EVT.alarmCancel);
      clock = startPhase(preset, "sit", Date.now());
    }
    void tray.setMenu(menuState());
  });

  if (firstRun) await openSettings();
}
