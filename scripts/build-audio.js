// Render original mono PCM cues offline with node scripts/build-audio.js.
import { mkdirSync, writeFileSync } from "node:fs";
const dir = new URL("../assets/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });
const sampleRate = 44100;
const tau = 2 * Math.PI;
function render(id, duration, peak, compose) {
  const samples = new Float64Array(Math.ceil(duration * sampleRate));
  let seed = 17;
  function voice(start, length, attack, decay, amp, wave) {
    const first = Math.round(start * sampleRate);
    for (
      let j = 0;
      j < length * sampleRate && j + first < samples.length;
      j++
    ) {
      const t = j / sampleRate;
      const envelope =
        Math.min(1, t / attack, (length - t) / 0.012) * Math.exp(-t / decay);
      samples[first + j] += amp * envelope * wave(t);
    }
  }
  // Integrate an exponential pitch slide to keep the oscillator continuous.
  function slide(start, freq, end, length, amp) {
    const glide = length * 0.22;
    voice(start, length, 0.002, length * 0.22, amp, (t) =>
      Math.sin(
        tau * (end * t + (freq - end) * glide * (1 - Math.exp(-t / glide))),
      ),
    );
  }
  function spray(start, length, amp) {
    let slow = 0,
      fast = 0;
    voice(start, length, 0.008, length * 0.32, amp, () => {
      seed = (seed * 16807) % 2147483647;
      const noise = seed / 1073741824 - 1;
      slow += 0.08 * (noise - slow);
      fast += 0.38 * (noise - fast);
      return fast - slow;
    });
  }
  function bell(start, midi, amp, length) {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    voice(start, length, 0.004, length * 0.23, amp, (t) => {
      const phase = tau * hz * t;
      return (
        Math.sin(phase) +
        0.28 * Math.sin(phase * 2.002) * Math.exp(-14 * t) +
        0.13 * Math.sin(phase * 4.08) * Math.exp(-36 * t)
      );
    });
  }
  compose({ bell, slide, spray });
  writeWav(id, samples, peak);
}

// Mono, 16-bit PCM with a standard 44-byte WAV header.
function writeWav(id, samples, peak) {
  const wav = Buffer.alloc(44 + 2 * samples.length);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  const max = samples.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
  samples.forEach((v, i) =>
    wav.writeInt16LE(Math.round((32767 * peak * v) / max), 44 + i * 2),
  );
  writeFileSync(new URL(id + ".wav", dir), wav);
}

render("pump", 0.235, 0.58, ({ slide, spray }) => {
  slide(0, 228, 122, 0.085, 0.78);
  slide(0.004, 645, 394, 0.041, 0.27);
  spray(0, 0.045, 0.47);
  spray(0.039, 0.18, 0.45);
  slide(0.046, 404, 802, 0.122, 0.47);
  slide(0.093, 740, 1180, 0.085, 0.21);
  slide(0.135, 530, 860, 0.09, 0.14);
});
render("ui", 0.105, 0.46, ({ slide, bell }) => {
  slide(0, 410, 328, 0.05, 0.52);
  bell(0.008, 81, 0.54, 0.095);
});
render("purchase", 0.425, 0.66, ({ bell, spray }) => {
  spray(0, 0.048, 0.25);
  bell(0, 76, 0.7, 0.195);
  bell(0.068, 83, 0.64, 0.35);
  bell(0.072, 71, 0.29, 0.345);
});
function reward(id, notes, step) {
  const finish = (notes.length - 1) * step;
  render(id, finish + 1, 0.73, ({ bell, slide, spray }) => {
    slide(0, 164, 88, 0.22, 0.6);
    spray(0, 0.19, 0.24);
    notes.forEach((midi, i) =>
      bell(i * step, midi, 0.58, i === notes.length - 1 ? 0.86 : 0.42),
    );
    [50, 57, 66, 69].forEach((note, i) =>
      bell(finish + i * 0.021, note, 0.42 - i * 0.05, 0.92),
    );
    bell(finish + 0.19, 90, 0.12, 0.5);
  });
}
reward("milestone", [74, 78, 81, 86], 0.092);
reward("complete", [62, 69, 74, 78, 81, 83, 81, 86], 0.135);
