import { z } from "zod";
import type { Preset } from "./timer";

const levelSchema = z.enum(["hard", "notification", "off"]);

const presetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(40),
  sitMin: z.number().int().min(1).max(120),
  standMin: z.number().int().min(1).max(120),
  walkMin: z.number().int().min(0).max(30),
  alerts: z.object({ sit: levelSchema, stand: levelSchema, walk: levelSchema }),
});

const settingsSchema = z.object({
  presetId: z.string(),
  presets: z.array(presetSchema).min(1),
  codeWord: z.string().trim().min(1).max(40),
});

export type Settings = z.infer<typeof settingsSchema>;

const alerts = { sit: "notification", stand: "hard", walk: "notification" } as const;

export const DEFAULT_PRESETS: Preset[] = [
  { id: "suggested", name: "30 · 13 · 2", sitMin: 30, standMin: 13, walkMin: 2, alerts },
  { id: "cornell", name: "20 · 8 · 2 (Cornell)", sitMin: 20, standMin: 8, walkMin: 2, alerts },
  { id: "30-15", name: "30 · 15", sitMin: 30, standMin: 15, walkMin: 0, alerts },
  { id: "40-20", name: "40 · 20", sitMin: 40, standMin: 20, walkMin: 0, alerts },
];

export const defaultSettings = (): Settings => ({
  presetId: "suggested",
  presets: structuredClone(DEFAULT_PRESETS),
  codeWord: "stretch",
});

export function parseSettings(raw: string | null): Settings {
  if (!raw) return defaultSettings();
  try {
    const parsed = settingsSchema.parse(JSON.parse(raw));
    if (parsed.presets.some((p) => p.id === parsed.presetId)) return parsed;
  } catch {
    // bad stored data falls through to defaults
  }
  return defaultSettings();
}

export const activePreset = (settings: Settings): Preset =>
  settings.presets.find((p) => p.id === settings.presetId) ?? settings.presets[0];

export const resetPreset = (settings: Settings, id: string): Settings => {
  const original = DEFAULT_PRESETS.find((p) => p.id === id);
  if (!original) return settings;
  return { ...settings, presets: settings.presets.map((p) => (p.id === id ? structuredClone(original) : p)) };
};

export const isDefaultPreset = (id: string): boolean => DEFAULT_PRESETS.some((p) => p.id === id);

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
