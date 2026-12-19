export type StretchPhase = "sit" | "stand" | "walk";

export interface Stretch {
  name: string;
  how: string;
}

export const STRETCHES: Record<StretchPhase, Stretch[]> = {
  stand: [
    { name: "Standing hip flexor stretch", how: "Step one foot back, gently tuck your pelvis under and feel the front of the back hip open. 30 seconds each side, slow belly breaths." },
    { name: "Standing hamstring stretch", how: "Rest a heel on a low step or chair, keep your back straight and hinge slightly forward from the hips. 30 seconds each side." },
    { name: "Standing figure-4", how: "Hold the desk, cross your right ankle over your left knee and sit back a little, like a partial squat. 30 seconds, then switch." },
    { name: "Supported squat with pelvic floor drop", how: "Hold the desk edge and sink only as low as is comfortable. Take 5 slow breaths, letting the pelvic floor soften and drop on each inhale." },
    { name: "Hip circles and sway", how: "Hands on hips, slow circles 10 each direction, then gently sway side to side. Unclench your glutes and belly." },
    { name: "Standing quad stretch", how: "Hold the desk, bend one knee and hold your ankle (or a towel looped around it) behind you. Keep knees together. 30 seconds each side." },
  ],
  sit: [
    { name: "Seated figure-4", how: "Put your right ankle on your left knee and lean forward slightly with a straight back. 30 seconds, then switch sides." },
    { name: "Pelvic floor drop breathing", how: "Sit on your sit bones. Breathe into your belly for 4 seconds, letting the pelvic floor lengthen down; breathe out for 6 to 8. Repeat 5 times." },
    { name: "Posture and clench check", how: "Feet flat, legs uncrossed, nothing in your back pockets. Relax your jaw, belly, glutes and pelvic floor together." },
    { name: "Seated hamstring stretch", how: "Scoot forward, straighten one leg with the heel on the floor and hinge gently from the hips. 30 seconds each side." },
    { name: "Seated butterfly-lite", how: "Sit toward the front edge, let your knees fall open with the soles of your feet near each other, and breathe slowly. 30 seconds." },
  ],
  walk: [
    { name: "Easy walk", how: "Walk around at a relaxed pace. Let your arms swing and your glutes and belly stay loose." },
    { name: "Water refill walk", how: "Walk to refill your water. Take a few slow belly breaths on the way back." },
    { name: "Walk and hip swing", how: "Walk for a minute, then hold something steady and swing each leg gently forward and back 10 times." },
  ],
};

const seen: Record<StretchPhase, number> = { sit: 0, stand: 0, walk: 0 };

export function nextStretch(phase: StretchPhase): Stretch {
  const list = STRETCHES[phase];
  return list[seen[phase]++ % list.length];
}
