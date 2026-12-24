/* Tiếng động tự tạo trong máy, không bản quyền. */
import { toWav } from "./music.js";
export const SFX = { whoosh: "Gió lướt", impact: "Va đập", boom: "Trầm điện ảnh", riser: "Dâng cao trào", sub: "Trầm lắng xuống", pop: "Bật chữ", shimmer: "Lấp lánh", heartbeat: "Nhịp tim", shutter: "Màn trập", glitch: "Nhiễu số" };
export const SFX_LENGTH = { whoosh: 0.6, impact: 1.1, boom: 2, riser: 1.8, sub: 1, pop: 0.18, shimmer: 1.4, heartbeat: 1.2, shutter: 0.25, glitch: 0.35 };

export async function renderSfx(kind, level = 0.7) {
  const rate = 44100, len = SFX_LENGTH[kind], ctx = new OfflineAudioContext(2, Math.ceil(len * rate), rate), out = ctx.createGain();
  out.connect(ctx.destination);
  const noise = ctx.createBuffer(1, rate * 2, rate), d = noise.getChannelData(0);
  for (let i = 0, s = 11; i < d.length; i++) { s = s * 16807 % 2147483647; d[i] = s / 1073741824 - 1; }
  const curve = (param, points) => { param.setValueAtTime(points[0][1], points[0][0]); for (const [t, v] of points.slice(1)) param.exponentialRampToValueAtTime(Math.max(1e-4, v), t); };
  const hiss = (type, freq, gain, q = 1, pan = null) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = noise; f.type = type; f.Q.value = q; curve(f.frequency, freq); curve(g.gain, gain);
    if (pan) { p.pan.setValueAtTime(pan[0], 0); p.pan.linearRampToValueAtTime(pan[1], len); }
    s.connect(f); f.connect(g); g.connect(p); p.connect(out); s.start(gain[0][0]); s.stop(Math.min(len, gain.at(-1)[0] + 0.01));
  };
  const tone = (type, freq, gain) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; curve(o.frequency, freq); curve(g.gain, gain); o.connect(g); g.connect(out); o.start(gain[0][0]); o.stop(Math.min(len, gain.at(-1)[0] + 0.01)); };
  const Z = 1e-4;
  if (kind === "whoosh") { hiss("bandpass", [[0, 300], [0.3, 2600], [0.6, 380]], [[0, Z], [0.28, 0.95], [0.59, Z]], 0.9, [-0.7, 0.7]); hiss("lowpass", [[0, 200], [0.3, 700], [0.6, 150]], [[0, Z], [0.3, 0.45], [0.59, Z]]); }
  if (kind === "impact") { tone("sine", [[0, 150], [0.25, 42]], [[0, 1], [1.05, Z]]); hiss("lowpass", [[0, 5000], [0.4, 300]], [[0, 0.8], [0.45, Z]]); }
  if (kind === "boom") { tone("sine", [[0, 70], [1.6, 30]], [[0, 0.05], [0.05, 1], [1.95, Z]]); hiss("lowpass", [[0, 400], [1.8, 60]], [[0, 0.05], [0.06, 0.55], [1.9, Z]]); }
  if (kind === "riser") { hiss("bandpass", [[0, 250], [1.75, 5200]], [[0, Z], [1.7, 0.6], [1.79, Z]], 1.4); tone("sawtooth", [[0, 90], [1.75, 420]], [[0, Z], [1.7, 0.16], [1.79, Z]]); }
  if (kind === "sub") tone("sine", [[0, 110], [0.9, 34]], [[0, 0.05], [0.08, 0.95], [0.98, Z]]);
  if (kind === "pop") { tone("sine", [[0, 420], [0.06, 980]], [[0, 0.7], [0.16, Z]]); }
  if (kind === "shimmer") for (const [i, f] of [1568, 2093, 2637, 3136, 4186].entries()) tone("sine", [[0, f], [1.3, f * 1.004]], [[i * 0.07, 0.16], [i * 0.07 + 0.95, Z]]);
  if (kind === "heartbeat") for (const t of [0, 0.28]) tone("sine", [[t, 75], [t + 0.16, 38]], [[t, t ? 0.7 : 1], [t + 0.26, Z]]);
  if (kind === "shutter") { hiss("highpass", [[0, 2500], [0.2, 2500]], [[0, 0.8], [0.04, Z]]); hiss("bandpass", [[0, 1800], [0.24, 1200]], [[0.1, 0.7], [0.18, Z]]); }
  if (kind === "glitch") for (const [i, f] of [900, 2400, 500, 3300, 1200].entries()) tone("square", [[0, f], [0.35, f]], [[i * 0.065, 0.22], [i * 0.065 + 0.05, Z]]);
  const buffer = await ctx.startRendering();
  let peak = 1e-4;
  for (let c = 0; c < 2; c++) for (const v of buffer.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  for (let c = 0; c < 2; c++) { const x = buffer.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] *= level / peak; }
  return toWav(buffer);
}
