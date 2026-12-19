export type Attempt = "ok" | "miss" | "good-enough";

export const MAX_MISSES = 2;

export const typedMatches = (typed: string, word: string): boolean =>
  typed.trim().toLowerCase() === word.trim().toLowerCase();

// called on every Enter press
export function submitAttempt(typed: string, word: string, misses: number): { result: Attempt; misses: number } {
  if (typedMatches(typed, word)) return { result: "ok", misses };
  const next = misses + 1;
  return { result: next >= MAX_MISSES ? "good-enough" : "miss", misses: next };
}
