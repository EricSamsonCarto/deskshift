import { describe, expect, it } from "vitest";
import { DEFAULT_PRESETS } from "../src/core/settings";
import {
  duePhase, formatClock, holdFor, isPaused, nextPhase, pause, release, remainingMs, resume, startPhase,
} from "../src/core/timer";

const cornell = DEFAULT_PRESETS[1];
const noWalk = DEFAULT_PRESETS[2];
const T0 = 1_000_000;

describe("phases", () => {
  it("cycles sit, stand, walk, sit", () => {
    expect(nextPhase(cornell, "sit")).toBe("stand");
    expect(nextPhase(cornell, "stand")).toBe("walk");
    expect(nextPhase(cornell, "walk")).toBe("sit");
  });

  it("skips walk when it is zero minutes", () => {
    expect(nextPhase(noWalk, "stand")).toBe("sit");
  });

  it("sets the end from the preset length", () => {
    expect(startPhase(cornell, "sit", T0).endAt).toBe(T0 + 20 * 60_000);
  });
});

describe("due", () => {
  it("is null until the phase runs out", () => {
    const clock = startPhase(cornell, "sit", T0);
    expect(duePhase(clock, cornell, T0 + 19 * 60_000)).toBeNull();
    expect(duePhase(clock, cornell, T0 + 20 * 60_000)).toBe("stand");
  });

  it("is null while paused or waiting on an alarm", () => {
    const clock = startPhase(cornell, "sit", T0);
    expect(duePhase(pause(clock, T0 + 60_000), cornell, T0 + 99 * 60_000)).toBeNull();
    expect(duePhase(holdFor(clock, "stand"), cornell, T0 + 99 * 60_000)).toBeNull();
  });
});

describe("pause", () => {
  it("keeps the time left across a pause", () => {
    const paused = pause(startPhase(cornell, "sit", T0), T0 + 5 * 60_000);
    expect(isPaused(paused)).toBe(true);
    expect(remainingMs(paused, T0 + 50 * 60_000)).toBe(15 * 60_000);
    const resumed = resume(paused, T0 + 50 * 60_000);
    expect(remainingMs(resumed, T0 + 50 * 60_000)).toBe(15 * 60_000);
  });
});

describe("release", () => {
  it("starts the held phase", () => {
    const held = holdFor(startPhase(cornell, "sit", T0), "stand");
    const next = release(held, cornell, T0 + 21 * 60_000);
    expect(next.phase).toBe("stand");
    expect(next.waiting).toBeNull();
    expect(next.endAt).toBe(T0 + 21 * 60_000 + 8 * 60_000);
  });
});

describe("format", () => {
  it("rounds partial seconds up", () => {
    expect(formatClock(1)).toBe("00:01");
    expect(formatClock(20 * 60_000)).toBe("20:00");
  });
});
