let ctx: AudioContext | null = null;

export function beep(): void {
  ctx ??= new AudioContext();
  void ctx.resume();
  [0, 0.18, 0.36, 0.54].forEach((offset, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const start = ctx!.currentTime + offset;
    osc.type = "square";
    osc.frequency.value = i % 2 ? 1320 : 990;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(start);
    osc.stop(start + 0.16);
  });
}
