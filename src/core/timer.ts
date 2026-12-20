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

export interface Clock {
  phase: Phase;
  endAt: number;
  pausedLeft: number | null;
  waiting: Phase | null;
}

const MIN = 60_000;

export const phaseMs = (preset: Preset, phase: Phase): number =>
  preset[`${phase}Min` as const] * MIN;

export function nextPhase(preset: Preset, phase: Phase): Phase {
  if (phase === "sit") return "stand";
  if (phase === "stand") return preset.walkMin > 0 ? "walk" : "sit";
  return "sit";
}

export const startPhase = (preset: Preset, phase: Phase, now: number): Clock => ({
  phase,
  endAt: now + phaseMs(preset, phase),
  pausedLeft: null,
  waiting: null,
});

export const remainingMs = (clock: Clock, now: number): number =>
  Math.max(0, clock.pausedLeft ?? clock.endAt - now);

export const isPaused = (clock: Clock): boolean => clock.pausedLeft !== null;

export function pause(clock: Clock, now: number): Clock {
  if (isPaused(clock)) return clock;
  return { ...clock, pausedLeft: remainingMs(clock, now) };
}

export function resume(clock: Clock, now: number): Clock {
  if (clock.pausedLeft === null) return clock;
  return { ...clock, endAt: now + clock.pausedLeft, pausedLeft: null };
}

// the phase to enter if the current one has run out, else null
export function duePhase(clock: Clock, preset: Preset, now: number): Phase | null {
  if (isPaused(clock) || clock.waiting) return null;
  return now >= clock.endAt ? nextPhase(preset, clock.phase) : null;
}

export const holdFor = (clock: Clock, phase: Phase): Clock => ({ ...clock, waiting: phase });

export function release(clock: Clock, preset: Preset, now: number): Clock {
  return clock.waiting ? startPhase(preset, clock.waiting, now) : clock;
}

export const formatClock = (ms: number): string => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
