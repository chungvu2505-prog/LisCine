/* Nhạc nền tự tạo trong máy: không bản quyền, đúng tốc độ của video mẫu và bắt đầu đúng phách đầu tiên. */
export const MOODS = { energetic: "Sôi động", chill: "Thư giãn", cinematic: "Điện ảnh", happy: "Vui tươi" };
const CHORDS = {
  energetic: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
  chill: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]],
  cinematic: [[50, 57, 62, 65], [46, 53, 58, 62], [53, 57, 60, 65], [48, 55, 60, 64]],
  happy: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]]
};
const hz = m => 440 * 2 ** ((m - 69) / 12);

export async function makeMusic({ bpm, mood, duration }) {
  const rate = 44100, tail = 1.2, ctx = new OfflineAudioContext(2, Math.ceil((duration + tail) * rate), rate);
  const beat = 60 / bpm, beats = Math.ceil(duration / beat), chords = CHORDS[mood] || CHORDS.chill;
  const master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), pad = ctx.createGain();
  master.gain.setValueAtTime(0.75, 0);
  master.gain.setValueAtTime(0.75, Math.max(0, duration - 0.8));
  master.gain.linearRampToValueAtTime(0.0001, duration + 0.6);
  pad.connect(master);
  master.connect(comp);
  comp.connect(ctx.destination);
  const noise = ctx.createBuffer(1, rate, rate), data = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < rate; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 1073741824 - 1; }

  const tone = (t, freq, len, type, level, cutoff, out = master, attack = 0.005) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = freq; f.type = "lowpass"; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f); f.connect(g); g.connect(out);
    o.start(t); o.stop(t + len + 0.02);
  };
  const hit = (t, len, level, kind, freq) => {
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noise; f.type = kind; f.frequency.value = freq;
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, 0, len + 0.02);
  };
  const kick = (t, level) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.11);
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  };
  const snare = (t, level) => { hit(t, 0.16, level, "highpass", 1500); tone(t, 190, 0.1, "triangle", level * 0.6, 1200); };

  for (let b = 0; b < beats; b++) {
    const t = b * beat, bar = Math.floor(b / 4), inBar = b % 4, chord = chords[bar % 4], opening = bar === 0 && beats > 16;
    if (inBar === 0) {
      const len = beat * 4, level = { energetic: 0.045, chill: 0.07, cinematic: 0.085, happy: 0.03 }[mood];
      for (const n of chord) for (const detune of [-0.06, 0.06]) tone(t, hz(n + detune), len, mood === "chill" ? "triangle" : "sawtooth", level, mood === "cinematic" ? 900 : 1300, pad, mood === "cinematic" ? beat : 0.05);
      if (mood === "cinematic") { kick(t, 0.8); hit(t, 0.9, 0.12, "lowpass", 300); }
    }
    const root = hz(chord[0] - 12);
    if (mood === "energetic") {
      kick(t, 0.9);
      pad.gain.setValueAtTime(0.35, t);
      pad.gain.linearRampToValueAtTime(1, t + beat * 0.7);
      if (!opening) { tone(t + beat / 2, root, beat * 0.45, "sawtooth", 0.28, 420); hit(t + beat / 2, 0.06, 0.16, "highpass", 7000); if (inBar % 2) snare(t, 0.3); }
      for (let s = 0; s < 2; s++) tone(t + s * beat / 2, hz(chord[(b * 2 + s) % chord.length] + 12), beat * 0.3, "square", 0.05, 2600);
    } else if (mood === "chill") {
      if (inBar === 0 || inBar === 2) kick(t, 0.6);
      if (!opening && inBar % 2) snare(t, 0.17);
      hit(t + beat / 2 + beat * 0.06, 0.05, 0.07, "highpass", 6000);
      if (inBar === 0 || inBar === 2) tone(t, root, beat * 1.4, "sine", 0.32, 500);
      if (inBar !== 1) tone(t + beat / 2, hz(chord[(b * 3) % chord.length] + 12), beat, "sine", 0.09, 2500);
    } else if (mood === "cinematic") {
      if (inBar === 0) tone(t, root / 2 * 2, beat * 3.5, "sine", 0.35, 300, master, 0.05);
      for (let s = 0; s < 2; s++) tone(t + s * beat / 2, hz(chord[(b * 2 + s) % chord.length]), beat * 0.4, "sawtooth", 0.07, 700 + bar * 60);
      if (!opening && inBar === 2) kick(t, 0.45);
    } else {
      if (inBar % 2 === 0) kick(t, 0.65); else hit(t, 0.12, 0.24, "bandpass", 1700);
      tone(t, root, beat * 0.45, "triangle", 0.33, 700);
      for (let s = 0; s < 2; s++) { tone(t + s * beat / 2, hz(chord[[0, 2, 1, 2][(b * 2 + s) % 4]] + 12), beat * 0.35, "triangle", 0.16, 3500); hit(t + s * beat / 2, 0.04, 0.08, "highpass", 8000); }
    }
  }
  return ctx.startRendering();
}
export function toWav(buffer) {
  const ch = buffer.numberOfChannels, n = buffer.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const text = (at, s) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); out.setUint32(4, 36 + n * ch * 2, true); text(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buffer.sampleRate, true); out.setUint32(28, buffer.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); text(36, "data"); out.setUint32(40, n * ch * 2, true);
  const channels = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  for (let i = 0, p = 44; i < n; i++) for (let c = 0; c < ch; c++, p += 2) out.setInt16(p, Math.max(-1, Math.min(1, channels[c][i])) * 32767, true);
  return new Blob([out.buffer], { type: "audio/wav" });
}
