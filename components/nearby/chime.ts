/** Two rising notes, twice. Silent when the browser does not allow sound yet. */
export function playChime() {
  try {
    const ctx = new AudioContext();
    ctx.resume().catch(() => {}); // refused until the first tap
    const out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    [659, 988, 659, 988].forEach((f, i) => {
      const at = ctx.currentTime + 0.05 + i * 0.17 + (i > 1 ? 0.12 : 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.6, at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.42);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.45);
    });
    setTimeout(() => void ctx.close(), 2000);
  } catch {
    /* no sound here: the card is still shown */
  }
}
