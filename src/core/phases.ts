import type { Phase } from "./timer";

export const PHASE_NAME: Record<Phase, string> = { sit: "Sit", stand: "Stand", walk: "Walk" };

export const PHASE_TITLE: Record<Phase, string> = {
  sit: "Time to sit.",
  stand: "Time to stand!",
  walk: "Time to walk!",
};

export const PHASE_COLOR: Record<Phase, string> = {
  sit: "#2343a8",
  stand: "#ff6b4a",
  walk: "#7a2fb8",
};

export const PAUSED_COLOR = "#6b7080";
