import { describe, expect, it } from "vitest";
import { submitAttempt, typedMatches } from "../src/core/code";
import { activePreset, defaultSettings, parseSettings, resetPreset } from "../src/core/settings";

describe("settings", () => {
  it("falls back to defaults on missing or bad data", () => {
    expect(parseSettings(null)).toEqual(defaultSettings());
    expect(parseSettings("{nope")).toEqual(defaultSettings());
    expect(parseSettings(JSON.stringify({ presetId: "x" }))).toEqual(defaultSettings());
  });

  it("falls back when the active preset is gone", () => {
    const s = { ...defaultSettings(), presetId: "missing" };
    expect(parseSettings(JSON.stringify(s))).toEqual(defaultSettings());
  });

  it("round-trips valid settings", () => {
    const s = { ...defaultSettings(), codeWord: "ok go" };
    expect(parseSettings(JSON.stringify(s)).codeWord).toBe("ok go");
  });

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
