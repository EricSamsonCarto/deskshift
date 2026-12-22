import { PhysicalPosition, primaryMonitor, type Window } from "@tauri-apps/api/window";

// the alarm window carries its own 16 px of transparent room for the shadow
const MARGIN = 0;
const DURATION_MS = 350;

const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function slideUp(win: Window): Promise<void> {
  const monitor = await primaryMonitor();
  if (!monitor) {
    await win.show();
    return;
  }
  const { position, size } = monitor.workArea;
  const outer = await win.outerSize();
  const margin = Math.round(MARGIN * monitor.scaleFactor);
  const x = position.x + size.width - outer.width - margin;
  const endY = position.y + size.height - outer.height - margin;
  const startY = position.y + size.height;

  await win.setPosition(new PhysicalPosition(x, startY));
  await win.show();
  const t0 = performance.now();
  for (let t = 0; t < 1; ) {
    t = Math.min(1, (performance.now() - t0) / DURATION_MS);
    await win.setPosition(new PhysicalPosition(x, Math.round(startY + (endY - startY) * easeOutBack(t))));
    await wait(16);
  }
}
