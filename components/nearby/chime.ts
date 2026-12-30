import type { ConcernLevel } from "@/lib/constants";
import sounds from "@/components/nearby/level-sounds.json";

/** Each concern level has its own sound: soft for low, a siren for critical. Silent when the browser does not allow sound yet. */
export function playChime(level: ConcernLevel) {
  try {
    const s = sounds[level];
    const ctx = new AudioContext();
    ctx.resume().catch(() => {}); // refused until the first tap
    s.notes.forEach((f, i) => {
      const at = ctx.currentTime + 0.05 + i * s.gap;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = s.wave as OscillatorType;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(s.gain * 0.6, at + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, at + s.length);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + s.length + 0.03);
    });
    setTimeout(() => void ctx.close(), 3500);
  } catch {
    /* no sound here: the card is still shown */
  }
}
