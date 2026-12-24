/* Uốn tốc độ (speed ramp): 7 điểm tốc độ rải đều trên cảnh, nối bằng đường cong mềm. Hàm thuần. */
export const POINTS = 7, MIN_RATE = 0.2, MAX_RATE = 6;
export const RAMPS = {
  none: ["Không uốn", null],
  slow: ["Quay chậm đều", [0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6]],
  hero: ["Nhanh → chậm → nhanh", [2.8, 2.2, 0.75, 0.42, 0.75, 2.2, 2.8]],
  bullet: ["Khoảnh khắc dừng", [1.6, 1.4, 0.5, 0.3, 0.3, 1.1, 1.8]],
  in: ["Lao vào rồi chậm", [3.2, 2.4, 1.1, 0.6, 0.5, 0.5, 0.5]],
  out: ["Chậm rồi vụt đi", [0.5, 0.5, 0.5, 0.65, 1.2, 2.4, 3.4]],
  wave: ["Lượn sóng", [2.2, 0.6, 2, 0.55, 2, 0.6, 2.2]],
  montage: ["Dồn dập", [0.7, 1.9, 0.8, 2.2, 0.9, 2.6, 3]],
  custom: ["Tự vẽ", null]
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), N = 96, tables = new WeakMap();
/* Cường độ 100 là đúng mẫu, thấp hơn thì đường cong phẳng dần về 1×. */
export function makeRamp(type, amount = 100) {
  const base = RAMPS[type]?.[1];
  return base ? { type, points: base.map(v => Math.round(clamp(v ** (amount / 100), MIN_RATE, MAX_RATE) * 100) / 100) } : null;
}
export function curveAt(points, x) {
  const p = clamp(x, 0, 1) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(p)), f = p - i, s = f * f * (3 - 2 * f);
  return Math.exp(Math.log(points[i]) * (1 - s) + Math.log(points[i + 1]) * s);
}
function table(points) {
  let t = tables.get(points);
  if (!t) { t = new Float64Array(N + 1); for (let i = 0; i < N; i++) t[i + 1] = t[i] + (curveAt(points, i / N) + 4 * curveAt(points, (i + 0.5) / N) + curveAt(points, (i + 1) / N)) / 6 / N; tables.set(points, t); }
  return t;
}
const integral = (points, x) => { const t = table(points), p = clamp(x, 0, 1) * N, i = Math.min(N - 1, Math.floor(p)); return t[i] + (t[i + 1] - t[i]) * (p - i); };
export const curveMean = ramp => ramp?.points ? table(ramp.points)[N] : 1;
/* Tốc độ trung bình của cảnh: độ dài nguồn dùng tới = duration × meanRate. */
export const meanRate = c => (c.speed || 1) * curveMean(c.ramp);
export const rateAt = (c, u) => (c.speed || 1) * (c.ramp?.points ? curveAt(c.ramp.points, u / c.duration) : 1);
/* u giây trên dòng thời gian → số giây đã đi trong nguồn, và chiều ngược lại. */
export const sourceOffset = (c, u) => c.ramp?.points ? (c.speed || 1) * c.duration * integral(c.ramp.points, u / c.duration) : u * (c.speed || 1);
export function timelineOffset(c, off) {
  if (!c.ramp?.points) return off / (c.speed || 1);
  let lo = 0, hi = c.duration;
  for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; sourceOffset(c, m) < off ? lo = m : hi = m; }
  return (lo + hi) / 2;
}
/* Vị trí chậm nhất (0–1): nơi đặt đỉnh hành động. */
export function slowest(ramp) {
  if (!ramp?.points) return 0.4;
  const low = Math.min(...ramp.points), at = ramp.points.flatMap((v, i) => v < low * 1.08 ? [i] : []);
  return at.reduce((a, b) => a + b, 0) / at.length / (ramp.points.length - 1);
}
/* Tách cảnh: mỗi nửa giữ đúng phần đường cong của mình. */
export function splitRamp(ramp, x) {
  if (!ramp?.points) return [ramp || null, ramp || null];
  const part = (a, b) => ({ type: "custom", points: Array.from({ length: POINTS }, (_, i) => curveAt(ramp.points, a + (b - a) * i / (POINTS - 1))) });
  return [part(0, x), part(x, 1)];
}
