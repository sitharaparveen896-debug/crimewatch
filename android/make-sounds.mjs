// node android/make-sounds.mjs : writes the notification sounds of the app from the same notes the site plays.
import { readFileSync, writeFileSync } from "node:fs";
const RATE = 22050;
const sounds = JSON.parse(readFileSync(new URL("../components/nearby/level-sounds.json", import.meta.url), "utf8"));
for (const [level, s] of Object.entries(sounds)) {
  const out = new Float32Array(Math.ceil((s.notes.length * s.gap + s.length + 0.1) * RATE));
  s.notes.forEach((f, i) => {
    const from = Math.round(i * s.gap * RATE);
    for (let n = 0; n < s.length * RATE; n++) {
      const t = n / RATE, p = (t * f) % 1;
      const wave = s.wave === "square" ? (4 / Math.PI) * [1, 3, 5].reduce((v, k) => v + Math.sin(2 * Math.PI * k * f * t) / k, 0) * 1.9 : 4 * Math.abs(p - 0.5) - 1;
      out[from + n] += wave * s.gain * Math.min(1, t / 0.015) * Math.exp((-6 * t) / s.length) * 1.2;
    }
  });
  const wav = Buffer.alloc(44 + out.length * 2);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + out.length * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(out.length * 2, 40);
  out.forEach((v, i) => wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2));
  writeFileSync(new URL(`app/src/main/res/raw/nearby_${level.toLowerCase()}.wav`, import.meta.url), wav);
  console.log(level, (out.length / RATE).toFixed(1) + " s", "peak " + out.reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(2));
}
