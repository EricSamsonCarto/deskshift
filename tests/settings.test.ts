import { describe, expect, it } from "vitest";
import { submitAttempt, typedMatches } from "../src/core/code";
import { activePreset, addPreset, defaultSettings, deletePreset, isUnchanged, resetPreset } from "../src/core/settings";

describe("settings", () => {
  it("defaults use only hard and notification", () => {
    const levels = defaultSettings().presets.flatMap((p) => Object.values(p.alerts));
    expect(new Set(levels)).toEqual(new Set(["hard", "notification"]));
  });

  it("alarms hard on entering stand", () => {
    expect(activePreset(defaultSettings()).alerts.stand).toBe("hard");
  });

  it("resets one preset to its default", () => {
    const s = defaultSettings();
    s.presets[1].sitMin = 99;
    expect(resetPreset(s, "cornell").presets[1].sitMin).toBe(20);
  });

  it("adds a preset copied from the active one and selects it", () => {
    const s = addPreset(defaultSettings(), "mine");
    expect(s.presetId).toBe("mine");
    expect(activePreset(s)).toMatchObject({ name: "30 · 13 · 2 copy", sitMin: 30 });
  });

  it("deletes a preset and moves off it if it was active", () => {
    const s = deletePreset(addPreset(defaultSettings(), "mine"), "mine");
    expect(s.presets.some((p) => p.id === "mine")).toBe(false);
    expect(s.presetId).toBe("suggested");
  });

  it("knows when a built-in preset is untouched", () => {
    const s = defaultSettings();
    expect(isUnchanged(s.presets[0])).toBe(true);
    expect(isUnchanged({ ...s.presets[0], sitMin: 31 })).toBe(false);
    expect(isUnchanged({ ...s.presets[0], alerts: { ...s.presets[0].alerts, sit: "off" } })).toBe(false);
    expect(isUnchanged(addPreset(s, "mine").presets.at(-1)!)).toBe(false);
  });

  it("never deletes the last preset", () => {
    const one = { ...defaultSettings(), presets: defaultSettings().presets.slice(0, 1) };
    expect(deletePreset(one, "suggested")).toEqual(one);
  });
});

describe("code word", () => {
  it("ignores case and padding", () => {
    expect(typedMatches("  StReTch ", "stretch")).toBe(true);
    expect(typedMatches("strech", "stretch")).toBe(false);
  });

  it("closes on a match", () => {
    expect(submitAttempt("stretch", "stretch", 1).result).toBe("ok");
  });

  it("allows one miss, then says good enough", () => {
    const first = submitAttempt("nope", "stretch", 0);
    expect(first).toEqual({ result: "miss", misses: 1 });
    expect(submitAttempt("nah", "stretch", first.misses).result).toBe("good-enough");
  });
});
