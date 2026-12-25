/* Dò phách thật của một file nhạc: đi theo từng tiếng gõ nên bài chơi tay, nhanh chậm nhẹ vẫn đúng. Hàm thuần, không đụng tới trang. */
import { detectBeat, onsetEnvelope } from "./analysis.js";
const HOP = 256, WIN = 1024, r3 = v => Math.round(v * 1000) / 1000;
/* Đường qua các phách: mỗi phách vừa phải rơi vào tiếng gõ, vừa phải cách phách trước xấp xỉ một nhịp. Trả về chỉ số khung. */
export function followBeats(env, period, tight = 90) {
  const n = env.length, score = new Float32Array(n), back = new Int32Array(n).fill(-1);
  let sum = 0;
  for (const v of env) sum += v * v;
  const unit = Math.sqrt(sum / Math.max(1, n)) || 1, lo = Math.max(1, Math.round(period * 0.6)), hi = Math.round(period * 1.6), cost = Float32Array.from({ length: hi + 1 }, (_, d) => d ? tight * Math.log(d / period) ** 2 : 0);
  for (let i = 0; i < n; i++) {
    let best = 0, from = -1;
    for (let d = lo; d <= hi && d <= i; d++) { const v = score[i - d] - cost[d]; if (v > best) { best = v; from = i - d; } }
    score[i] = Math.min(4, env[i] / unit) + best;
    back[i] = from;
  }
  let at = Math.max(0, n - hi);
  for (let i = at; i < n; i++) if (score[i] > score[at]) at = i;
  const list = [];
  while (at >= 0) { list.unshift(at); at = back[at]; }
  return list;
}
/* Đường thẳng khớp nhất qua các phách: giây = phase + k * period. */
export function fitLine(beats, from = 0, to = beats.length) {
  const n = to - from; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let k = from; k < to; k++) { sx += k; sy += beats[k]; sxx += k * k; sxy += k * beats[k]; }
  const period = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1);
  return { period, phase: (sy - period * sx) / n };
}
/* Bỏ nền: chỉ giữ phần nhô lên so với xung quanh, đưa về cùng thang. */
function lift(raw, span) {
  const n = raw.length, sums = new Float64Array(n + 1), out = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + raw[i];
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - span), b = Math.min(n, i + span + 1); out[i] = Math.max(0, raw[i] - (sums[b] - sums[a]) / (b - a)); sum += out[i] ** 2; }
  const unit = Math.sqrt(sum / Math.max(1, n)) || 1;
  for (let i = 0; i < n; i++) out[i] = Math.min(6, out[i] / unit);
  return out;
}
/* Trả về { bpm, phase, confidence, beats }: beats là giây của từng phách trong bài. */
export function readBeats(x, rate) {
  if (x.length < rate * 3) return { bpm: 0, phase: 0, confidence: 0, beats: [] };
  const fps = rate / HOP, deep = new Float32Array(Math.floor((x.length - WIN) / HOP) + 1), raw = onsetEnvelope(x, deep), span = Math.round(fps * 0.4), full = lift(raw, span), low = lift(deep, span);
  /* Người nghe gõ chân theo trống trầm, không theo tiếng hi-hat xen giữa, nên tiếng trầm được tính nặng hơn. */
  const env = full.map((v, i) => v + 1.5 * low[i]), rough = detectBeat(x, rate, env);
  if (!rough.bpm) return { ...rough, beats: [] };
  /* Trên 165 BPM thường là đang đếm móc đơn; đếm chậm một nửa thì cắt hình vừa mắt hơn. */
  const pace = rough.bpm > 165 ? rough.bpm / 2 : rough.bpm;
  const lag = WIN * 0.62 / rate, period = fps * 60 / pace, near = i => {
    /* Đỉnh thật nằm giữa hai khung: nội suy cho mịn hơn 12 phần nghìn giây. */
    const a = env[i - 1] || 0, b = env[i], c = env[i + 1] || 0, d = a - 2 * b + c;
    return b >= a && b >= c && d < 0 ? i + 0.5 * (a - c) / d : i;
  };
  let frames = followBeats(env, period);
  /* Rơi nhầm vào giữa hai phách thì tiếng trầm ở giữa sẽ mạnh hơn: dời đi nửa nhịp. */
  const at = i => Math.max(low[i - 1] || 0, low[i] || 0, low[i + 1] || 0), mids = frames.slice(1).map((f, k) => Math.round((f + frames[k]) / 2)), force = l => l.reduce((n, i) => n + at(i), 0) / Math.max(1, l.length);
  if (force(mids) > force(frames) * 1.25) { const kick = low.map((v, i) => v + 0.3 * full[i]); frames = mids.map(m => { let b = m; for (let i = m - 3; i <= m + 3; i++) if ((kick[i] || 0) > (kick[b] || 0)) b = i; return b; }); }
  let beats = frames.map(i => near(i) / fps + lag);
  if (beats.length < 5) return { ...rough, beats: [] };
  /* Phần lớn nhạc trên mạng làm bằng máy, nhịp đều tuyệt đối: khi đó dùng lưới đều cho chính xác hơn từng tiếng gõ. */
  let line = fitLine(beats);
  const off = beats.map((t, k) => Math.abs(t - line.phase - k * line.period)).sort((a, b) => a - b), end = x.length / rate, even = off[Math.floor(off.length * 0.9)] < 0.035;
  if (even) { const good = beats.map((t, k) => [t, k]).filter(([t, k]) => Math.abs(t - line.phase - k * line.period) < 0.03); let sx = 0, sy = 0, sxx = 0, sxy = 0; for (const [t, k] of good) { sx += k; sy += t; sxx += k * k; sxy += k * t; } const n = good.length, p = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1); if (n > beats.length / 2 && p > 0) line = { period: p, phase: (sy - p * sx) / n }; const phase = line.phase - Math.floor(line.phase / line.period) * line.period; beats = []; for (let t = phase; t < end - 0.02; t += line.period) beats.push(t); }
  else {
    /* Nối thêm phách ở đầu và cuối, nơi nhạc nhỏ nên chưa bắt được. */
    const head = (beats[4] - beats[0]) / 4, tail = (beats.at(-1) - beats.at(-5)) / 4;
    while (beats[0] - head > 0) beats.unshift(beats[0] - head);
    while (beats.at(-1) + tail < end - 0.02) beats.push(beats.at(-1) + tail);
  }
  const steps = beats.slice(1).map((t, k) => t - beats[k]).sort((a, b) => a - b), step = even ? line.period : steps[steps.length >> 1];
  return { bpm: Math.round(600 / step) / 10, phase: beats[0], confidence: rough.confidence, even, beats: beats.map(r3) };
}
/* Giây của phách thứ k; bài cũ chưa có beats thì tính theo lưới đều. */
export const timeAt = (map, k) => map.beats?.[k] ?? map.phase + k * map.period;
/* Phách gần giây t nhất. */
export function nearBeat(map, t) {
  if (!map.beats?.length) return Math.round((t - map.phase) / map.period);
  let a = 0, b = map.beats.length - 1;
  while (a < b) { const m = (a + b) >> 1; if (map.beats[m] < t) a = m + 1; else b = m; }
  return a && t - map.beats[a - 1] < map.beats[a] - t ? a - 1 : a;
}
/* Trong đoạn sắp dùng, bài nhanh chậm nhẹ vẫn gần như đều: lấy nhịp riêng của đoạn đó. Số thứ tự phách giữ nguyên. */
export function localMap(map, from, seconds) {
  if (!map?.beats?.length) return map;
  const to = Math.min(map.beats.length, from + Math.ceil(seconds / map.period) + 1);
  return to - from < 4 ? map : { ...map, ...fitLine(map.beats, from, to) };
}
/* Cỡ lệch tối đa giữa nhát cắt và phách, giây. */
export const SNAP = 0.08;
export const offBeat = (cuts, map, start) => cuts.map(t => Math.abs(t + start - timeAt(map, nearBeat(map, t + start))));
