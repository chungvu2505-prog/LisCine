/* Toán màu của LisCine: cân bằng trắng, cân sáng, áp màu mẫu Reinhard trong CIE LAB và sinh LUT 3D. Hàm thuần. */
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const linear = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
export const encode = v => v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * v ** (1 / 2.4) - 0.055;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const fLab = t => t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29;
const iLab = t => t > 6 / 29 ? t * t * t : (108 / 841) * (t - 4 / 29);
/* Đầu vào và đầu ra là sRGB 0–1. */
export function toLab(r, g, b) {
  const R = linear(r), G = linear(g), B = linear(b);
  const fx = fLab((R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047), fy = fLab(lum(R, G, B)), fz = fLab((R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function labToRgb(L, a, b) {
  const fy = (L + 16) / 116, x = 0.95047 * iLab(fy + a / 500), y = iLab(fy), z = 1.08883 * iLab(fy - b / 200);
  return [3.2404542 * x - 1.5371385 * y - 0.4985314 * z, -0.969266 * x + 1.8760108 * y + 0.041556 * z, 0.0556434 * x - 0.2040259 * y + 1.0572252 * z];
}
/* Màu ngoài dải thì giảm độ bão hòa chứ không cắt kênh, để không đổi sắc. */
function labSafe(L, a, b) {
  L = clamp(L, 0, 100);
  const ok = c => c.every(v => v >= -1e-4 && v <= 1.0001);
  let rgb = labToRgb(L, a, b);
  if (!ok(rgb)) { let lo = 0, hi = 1; for (let n = 0; n < 9; n++) { const m = (lo + hi) / 2; ok(labToRgb(L, a * m, b * m)) ? lo = m : hi = m; } rgb = labToRgb(L, a * lo, b * lo); }
  return rgb.map(v => encode(clamp(v)));
}

export const CONTROLS = {
  temp: ["Nhiệt độ màu", -100, 100, 1, 1], tint: ["Ám xanh/hồng", -100, 100, 1, 1],
  exposure: ["Độ sáng tổng thể", -3, 3, 0.05, 2], contrast: ["Độ tương phản", -100, 100, 1, 2], highlights: ["Vùng sáng", -100, 100, 1, 2], shadows: ["Vùng tối", -100, 100, 1, 2], whites: ["Điểm trắng", -100, 100, 1, 2], blacks: ["Điểm đen", -100, 100, 1, 2],
  saturation: ["Độ bão hòa màu", -100, 100, 1, 0]
};
export const zeroValues = () => Object.fromEntries(Object.keys(CONTROLS).map(k => [k, 0]));
export const zeroWheels = () => ({ shadows: [0, 0, 0], mid: [0, 0, 0], high: [0, 0, 0] });
/* px: mẫu điểm ảnh RGB; ai: gợi ý; v: giá trị đang dùng; look: thống kê màu của mẫu. */
export function newGrade(px = null, look = null) {
  const ai = px ? suggest(px) : zeroValues();
  return { px, ai, v: { ...ai }, wheels: zeroWheels(), steps: { wb: true, light: true, style: true }, match: look ? 70 : 0, aiMatch: look ? 70 : 0, look };
}
/* Giá trị do máy đặt: gợi ý theo từng cảnh cộng tông màu của công thức dựng (base). */
export const suggested = g => { const v = { ...g.ai }; for (const [k, d] of Object.entries(g.base?.v || {})) v[k] = clamp(v[k] + d, CONTROLS[k][1], CONTROLS[k][2]); return v; };
export const isManual = g => { if (!g) return false; const v = suggested(g), w = { ...zeroWheels(), ...g.base?.wheels }; return Object.keys(CONTROLS).some(k => Math.abs(g.v[k] - v[k]) > 1e-6) || g.match !== g.aiMatch || Object.entries(g.wheels).some(([z, x]) => x.some((n, i) => n !== w[z][i])); };
/* Tông màu của công thức: giữ 60% sắc ánh sáng tại chỗ, tối hay cháy vẫn cân riêng từng cảnh. */
export function recipeGrade(px, { color = {}, wheels = {}, look = null }) {
  const g = newGrade(px, look?.stats || null), keep = k => (color[k] || 0) - g.ai[k] * 0.6;
  g.base = { v: { ...color, temp: keep("temp"), tint: keep("tint") }, wheels: structuredClone(wheels) };
  g.v = suggested(g);
  g.wheels = { ...zeroWheels(), ...structuredClone(wheels) };
  if (look) g.match = g.aiMatch = 60;
  return g;
}

const A = 0.7, B = 0.2;
export function gainsOf(temp, tint) {
  const t = temp / 100, m = tint / 100, g = [2 ** (A * t + B * m), 2 ** (-2 * B * m), 2 ** (-A * t + B * m)], y = lum(...g);
  return g.map(v => v / y);
}
export function sliderOf(gains) {
  const [r, g, b] = gains.map(Math.log2);
  return { temp: clamp((r - b) / (2 * A) * 100, -100, 100), tint: clamp((r + b - 2 * g) / (6 * B) * 100, -100, 100) };
}
const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)))] ?? 0;
/* Gợi ý tự động: tìm vùng gần trung tính để cân trắng, rồi đưa trung vị sáng về mức dễ xem mà không cháy, không bệt. */
export function suggest(px) {
  const v = zeroValues(), n = px.length / 3;
  if (!n) return v;
  const near = [0, 0, 0], all = [0, 0, 0];
  let count = 0, used = 0;
  for (let i = 0; i < px.length; i += 3) {
    const c = [linear(px[i] / 255), linear(px[i + 1] / 255), linear(px[i + 2] / 255)], y = lum(...c), hi = Math.max(...c), lo = Math.min(...c);
    if (y < 0.02 || hi > 0.95) continue;
    used++;
    for (let k = 0; k < 3; k++) all[k] += c[k] / hi;
    /* Ám màu thường kéo cả vùng xám lệch tới một nửa, nên ngưỡng "gần trung tính" nới vừa phải. */
    if (hi - lo < hi * 0.52) { count++; for (let k = 0; k < 3; k++) near[k] += c[k] / hi; }
  }
  if (used > 20) {
    const enough = count > used * 0.06, avg = (enough ? near : all).map(x => Math.max(1e-4, x)), mean = Math.cbrt(avg[0] * avg[1] * avg[2]), s = sliderOf(avg.map(x => mean / x)), trust = enough ? 0.85 : 0.35;
    v.temp = Math.round(clamp(s.temp * trust, -70, 70));
    v.tint = Math.round(clamp(s.tint * trust, -50, 50));
  }
  const g = gainsOf(v.temp, v.tint), ys = [];
  for (let i = 0; i < px.length; i += 3) ys.push(lum(linear(px[i] / 255) * g[0], linear(px[i + 1] / 255) * g[1], linear(px[i + 2] / 255) * g[2]));
  ys.sort((a, b) => a - b);
  const median = Math.max(1e-4, pct(ys, 0.5)), top = Math.max(1e-4, pct(ys, 0.985));
  let ev = clamp(Math.log2(0.17 / median) * 0.55, -1, 1.5);
  if (ev > 0) ev = Math.min(ev, Math.max(0, Math.log2(1.15 / top)));
  v.exposure = Math.round(ev * 20) / 20;
  const after = p => encode(clamp(pct(ys, p) * 2 ** v.exposure)), dark = after(0.02), low = after(0.12), high = after(0.95), peak = after(0.99);
  if (dark > 0.07) v.blacks = -Math.round(clamp((dark - 0.05) * 420, 0, 60));
  if (peak < 0.86) v.whites = Math.round(clamp((0.92 - peak) * 260, 0, 50));
  if (high > 0.9) v.highlights = -Math.round(clamp((high - 0.88) * 450, 0, 55));
  if (low < 0.1) v.shadows = Math.round(clamp((0.12 - low) * 420, 0, 45));
  return v;
}
/* Từng bước đều đơn điệu tăng nên ghép lại không đảo sáng tối. */
export function toneCurve(x, v) {
  x = clamp(x + v.blacks / 100 * 0.15 * (1 - x) ** 3);
  x = clamp(x + v.whites / 100 * 0.15 * x ** 3);
  x = clamp(x + v.shadows / 100 * 0.85 * x * (1 - x) ** 3);
  x = clamp(x + v.highlights / 100 * 0.85 * (1 - x) * x ** 3);
  return clamp(x + v.contrast / 100 * 0.8 * (2 * x - 1) * x * (1 - x));
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const softTop = v => v <= 0.8 ? v : 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.2));

/* Bước 1 và 2, trên sRGB 0–1. */
export function correct(rgb, g) {
  const v = g.v, wb = g.steps.wb ? gainsOf(v.temp, v.tint) : [1, 1, 1], gain = g.steps.light ? 2 ** v.exposure : 1, lift = gain * Math.max(...wb) > 1.001;
  let c = rgb.map((x, k) => { const y = linear(x) * wb[k] * gain; return encode(lift ? softTop(y) / softTop(Math.max(1, wb[k] * gain)) : clamp(y)); });
  if (g.steps.light) c = c.map(x => toneCurve(clamp(x), v));
  return c;
}
export function labStats(px, map = x => x) {
  const sum = [0, 0, 0], sq = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < px.length; i += 3) { const p = toLab(...map([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255])); for (let k = 0; k < 3; k++) { sum[k] += p[k]; sq[k] += p[k] * p[k]; } n++; }
  if (!n) return { mean: [50, 0, 0], std: [1, 1, 1] };
  const mean = sum.map(x => x / n);
  return { mean, std: sq.map((x, k) => Math.sqrt(Math.max(0, x / n - mean[k] ** 2))) };
}
/* Trả về hàm màu hoàn chỉnh (sRGB 0–1 → sRGB 0–1) cho một cảnh. */
export function gradeFunction(g) {
  const styled = g.steps.style && g.look && g.match > 0, k = styled ? g.match / 100 : 0, sat = 1 + g.v.saturation / 100;
  const src = styled ? labStats(g.px || new Uint8Array(), x => correct(x, g)) : null, ref = g.look;
  const ratio = i => src.std[i] < 1.5 || ref.std[i] < 1.5 ? 1 : clamp(ref.std[i] / src.std[i], 0.6, 1.6);
  const scale = styled ? [ratio(0), ratio(1), ratio(2)] : null;
  /* Thích ứng ánh sáng gốc: độ sáng chỉ đi theo mẫu một phần và có giới hạn, nên không bị tối hay bệt. */
  const shift = styled ? clamp((ref.mean[0] - src.mean[0]) * 0.35, -7, 9) : 0;
  const wheels = Object.values(g.wheels).some(w => w.some(Boolean)) ? g.wheels : null;
  const mix = g.mix ?? 1;
  return rgb => {
    let c = correct(rgb, g);
    if (styled || sat !== 1) {
      let [L, a, b] = toLab(...c);
      if (styled) {
        const roll = smooth(3, 22, L) * (1 - smooth(82, 99, L)), q = k * roll;
        a += (ref.mean[1] + (a - src.mean[1]) * scale[1] - a) * q;
        b += (ref.mean[2] + (b - src.mean[2]) * scale[2] - b) * q;
        L += ((L - src.mean[0]) * (clamp(scale[0], 0.85, 1.2) - 1) + shift) * q;
      }
      c = labSafe(L, a * sat, b * sat);
    }
    if (wheels) {
      const y = lum(...c), weight = { shadows: (1 - y) ** 2, mid: 4 * y * (1 - y) * 0.7, high: y * y };
      for (const zone in weight) { const [x, up, level] = wheels[zone], w = weight[zone]; if (!x && !up && !level) continue; const d = wheelRgb(x, up); c = c.map((v, i) => clamp(v + (d[i] * 0.22 + level * 0.18) * w)); }
    }
    /* Độ đậm của lớp màu: pha giữa hình gốc và hình đã lên màu. */
    return mix < 1 ? c.map((v, i) => rgb[i] + (v - rgb[i]) * mix) : c;
  };
}
/* Hướng trên vòng màu → độ lệch RGB có tổng độ sáng bằng 0. Phải là đỏ, xoay ngược chiều kim đồng hồ sang lục rồi lam. */
export function wheelRgb(x, y) {
  const angle = Math.atan2(y, x), r = Math.min(1, Math.hypot(x, y)), d = [0, 2, 4].map(k => Math.cos(angle - k * Math.PI / 3) * r), m = lum(...d);
  return d.map(v => v - m);
}
export function buildLut(g, size = 33) {
  const f = gradeFunction(g), out = new Float32Array(size ** 3 * 3), n = size - 1;
  let i = 0;
  for (let b = 0; b < size; b++) for (let gr = 0; gr < size; gr++) for (let r = 0; r < size; r++) { const c = f([r / n, gr / n, b / n]); out[i++] = c[0]; out[i++] = c[1]; out[i++] = c[2]; }
  return out;
}
export function cubeText(lut, size, title) {
  const rows = [`TITLE "${title.replace(/["\r\n]/g, " ")}"`, "LUT_3D_SIZE " + size, "DOMAIN_MIN 0.0 0.0 0.0", "DOMAIN_MAX 1.0 1.0 1.0"];
  for (let i = 0; i < lut.length; i += 3) rows.push(lut[i].toFixed(6) + " " + lut[i + 1].toFixed(6) + " " + lut[i + 2].toFixed(6));
  return rows.join("\n") + "\n";
}
/* Gộp nhiều lớp màu thành một LUT: lớp sau nhận kết quả của lớp trước. */
export function buildMerged(grades, size = 33) {
  const list = grades.map(gradeFunction), out = new Float32Array(size ** 3 * 3), n = size - 1;
  let i = 0;
  for (let b = 0; b < size; b++) for (let gr = 0; gr < size; gr++) for (let r = 0; r < size; r++) { const c = list.reduce((x, f) => f(x), [r / n, gr / n, b / n]); for (let k = 0; k < 3; k++) out[i++] = clamp(c[k]); }
  return out;
}
/* Hai cảnh "tương tự" khi thống kê màu gốc gần nhau. */
export function similarity(a, b) {
  const p = labStats(a), q = labStats(b), d = Math.hypot((p.mean[0] - q.mean[0]) * 0.8, p.mean[1] - q.mean[1], p.mean[2] - q.mean[2]) + 0.5 * Math.hypot(p.std[0] - q.std[0], p.std[1] - q.std[1], p.std[2] - q.std[2]);
  return Math.exp(-d / 18);
}
/* Chép phần chỉnh tay và kiểu màu, còn cân trắng và cân sáng vẫn theo gợi ý riêng của cảnh nhận. */
export function transferGrade(from, to) {
  const v = {};
  for (const [k, [, lo, hi]] of Object.entries(CONTROLS)) v[k] = clamp(to.ai[k] + from.v[k] - from.ai[k], lo, hi);
  return { ...to, v, wheels: structuredClone(from.wheels), steps: { ...from.steps }, match: from.match, look: from.look, aiMatch: from.aiMatch, base: from.base };
}
