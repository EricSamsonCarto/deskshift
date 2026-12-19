import { emit } from "@tauri-apps/api/event";
import { EVT } from "./events";
import { parseSettings, type Settings } from "./settings";

const KEY = "stand-sit-timer.settings";

export const hasSavedSettings = (): boolean => localStorage.getItem(KEY) !== null;

export const loadSettings = (): Settings => parseSettings(localStorage.getItem(KEY));

export async function saveSettings(settings: Settings): Promise<void> {
  localStorage.setItem(KEY, JSON.stringify(settings));
  await emit(EVT.settingsChanged);
}
