import type { ConcernLevel } from "@/lib/constants";

/** Radar sounds made in the browser, so there are no audio files to load. */
export interface RadarSound {
  /** The low hum while the radar runs */
  hum(on: boolean): void;
  /** One turn of the beam */
  sweep(seconds: number): void;
  /** A signal was found; pan is -1 (left) to 1 (right) */
  ping(strong: boolean, pan: number): void;
  /** The scan is finished */
  done(level: ConcernLevel): void;
  mute(muted: boolean): void;
  close(): void;
}

const NOTES: Record<ConcernLevel, number[]> = {
  LOW: [523, 659, 784],
  MODERATE: [523, 659],
  HIGH: [494, 392],
  CRITICAL: [494, 392, 494, 392],
};

/** Call this from a tap: browsers only allow sound that a tap started. Null when the browser has no sound. */
export function createRadarSound(muted: boolean): RadarSound | null {
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  void ctx.resume();
  const limiter = ctx.createDynamicsCompressor();
  const master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.7;
  master.connect(limiter).connect(ctx.destination);

  // Echo for the pings.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.27;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.36;
  echo.connect(feedback).connect(echo);
  echo.connect(master);

  const hum = ctx.createGain();
  hum.gain.value = 0;
  hum.connect(master);
  const voices = [55, 82.5, 110.6].map((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    g.gain.value = [0.5, 0.2, 0.12][i];
    o.connect(g).connect(hum);
    o.start();
    return o;
  });

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  function tone(freq: number, at: number, length: number, volume: number, to: AudioNode, type: OscillatorType = "sine", end = freq) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    o.frequency.exponentialRampToValueAtTime(end, at + length);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + length + 0.05);
  }

  return {
    hum: (on) => hum.gain.setTargetAtTime(on ? 0.16 : 0, ctx.currentTime, 0.25),
    sweep(seconds) {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      const band = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = noise;
      src.loop = true;
      band.type = "bandpass";
      band.Q.value = 5;
      band.frequency.setValueAtTime(260, now);
      band.frequency.exponentialRampToValueAtTime(1500, now + seconds * 0.6);
      band.frequency.exponentialRampToValueAtTime(260, now + seconds);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.13, now + seconds * 0.5);
      g.gain.linearRampToValueAtTime(0.0001, now + seconds);
      src.connect(band).connect(g).connect(master);
      src.start(now);
      src.stop(now + seconds);
    },
    ping(strong, pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(master);
      p.connect(echo);
      tone(strong ? 1180 : 1560, ctx.currentTime, strong ? 0.75 : 0.4, strong ? 0.32 : 0.16, p, "sine", strong ? 1120 : 1500);
    },
    done(level) {
      NOTES[level].forEach((f, i) => tone(f, ctx.currentTime + 0.05 + i * 0.17, 0.6, 0.26, master, "triangle"));
    },
    mute: (m) => master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.04),
    close() {
      voices.forEach((o) => o.stop());
      void ctx.close();
    },
  };
}
