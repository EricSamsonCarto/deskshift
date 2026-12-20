import defaults from "../../src-tauri/defaults.json";

export type Phase = "sit" | "stand" | "walk";
export type Level = "hard" | "notification" | "off";

export interface Preset {
  id: string;
  name: string;
  sitMin: number;
  standMin: number;
  walkMin: number;
  alerts: Record<Phase, Level>;
}

export interface Settings {
  presetId: string;
  presets: Preset[];
  codeWord: string;
}

export const defaultSettings = (): Settings => structuredClone(defaults as Settings);

const DEFAULT_PRESETS = defaultSettings().presets;

export const activePreset = (settings: Settings): Preset =>
  settings.presets.find((p) => p.id === settings.presetId) ?? settings.presets[0];

export const isDefaultPreset = (id: string): boolean => DEFAULT_PRESETS.some((p) => p.id === id);

export const resetPreset = (settings: Settings, id: string): Settings => {
  const original = DEFAULT_PRESETS.find((p) => p.id === id);
  if (!original) return settings;
  return { ...settings, presets: settings.presets.map((p) => (p.id === id ? structuredClone(original) : p)) };
};

export function addPreset(settings: Settings, id: string): Settings {
  const base = activePreset(settings);
  const preset = { ...structuredClone(base), id, name: `${base.name} copy`.slice(0, 40) };
  return { ...settings, presetId: id, presets: [...settings.presets, preset] };
}

export function deletePreset(settings: Settings, id: string): Settings {
  const presets = settings.presets.filter((p) => p.id !== id);
  if (presets.length === 0) return settings;
  const presetId = settings.presetId === id ? presets[0].id : settings.presetId;
  return { ...settings, presetId, presets };
}
