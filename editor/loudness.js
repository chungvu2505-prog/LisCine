/* Đo độ to theo ITU-R BS.1770-4 (LUFS), đo đỉnh thật (dBTP), rồi đưa cả bản trộn về đúng mức. Hàm thuần, chạy trên mảng mẫu. */
const db = v => 20 * Math.log10(Math.max(1e-9, v)), gain = d => 10 ** (d / 20);
/* Hai bộ lọc K: nâng tần số cao như đầu người, cắt trầm sâu. Hệ số tính theo tần số lấy mẫu. */
function filters(rate) {
  const w = f => Math.tan(Math.PI * f / rate), shelf = (() => { const K = w(1681.974450955533), Q = 0.7071752369554196, Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a = 1 + K / Q + K * K; return [(Vh + Vb * K / Q + K * K) / a, 2 * (K * K - Vh) / a, (Vh - Vb * K / Q + K * K) / a, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]; })();
  const K = w(38.13547087602444), Q = 0.5003270373238773, a = 1 + K / Q + K * K;
  return [shelf, [1, -2, 1, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]];
}
function weigh(x, rate) {
  let y = Float32Array.from(x);
  for (const [b0, b1, b2, a1, a2] of filters(rate)) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o; } }
  return y;
}
/* channels: danh sách Float32Array. Trả về LUFS tích hợp, có hai lớp cổng -70 và -10 LU. */
export function lufs(channels, rate) {
  const k = channels.map(x => weigh(x, rate)), n = k[0]?.length || 0, size = Math.min(n, Math.round(rate * 0.4)), hop = Math.max(1, Math.round(rate * 0.1)), blocks = [];
  if (!size) return -Infinity;
  for (let at = 0; at + size <= n; at += hop) { let e = 0; for (const x of k) { let s = 0; for (let i = at; i < at + size; i++) s += x[i] * x[i]; e += s / size; } blocks.push(e); }
  const level = e => -0.691 + 10 * Math.log10(Math.max(1e-12, e)), mean = l => l.reduce((a, b) => a + b, 0) / l.length, loud = blocks.filter(e => level(e) > -70);
  if (!loud.length) return -Infinity;
  const gate = level(mean(loud)) - 10, kept = loud.filter(e => level(e) > gate);
  return level(mean(kept.length ? kept : loud));
}
/* Đỉnh thật: nội suy 4 lần quanh những chỗ gần đỉnh, vì đỉnh giữa hai mẫu có thể cao hơn mẫu. */
const TAPS = 12, SINC = [1, 2, 3].map(p => { const h = Array.from({ length: TAPS }, (_, i) => { const t = i - TAPS / 2 + 1 - p / 4, s = Math.abs(t) < 1e-9 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t); return s * (0.5 + 0.5 * Math.cos(Math.PI * t / (TAPS / 2 + 0.5))); }), sum = h.reduce((a, b) => a + b, 0); return h.map(v => v / sum); });
const between = (x, i) => { let top = Math.abs(x[i]); for (const h of SINC) { let s = 0; for (let k = 0; k < TAPS; k++) s += h[k] * (x[i + k - TAPS / 2 + 1] || 0); top = Math.max(top, Math.abs(s)); } return top; };
export function truePeak(channels) {
  let top = 0;
  for (const x of channels) for (let i = 0; i < x.length; i++) top = Math.max(top, Math.abs(x[i]));
  let real = top;
  for (const x of channels) for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > top * 0.7) real = Math.max(real, between(x, i));
  return db(real);
}
/* Chặn đỉnh nhìn trước 5 mili giây, nhả 120 mili giây; mọi kênh giảm cùng nhau để không lệch hình âm thanh. */
export function limit(channels, rate, ceiling) {
  const n = channels[0].length, look = Math.max(1, Math.round(rate * 0.005)), top = gain(ceiling), need = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) { let p = 0; for (const x of channels) { const a = Math.abs(x[i]); p = Math.max(p, a > top * 0.6 ? between(x, i) : a); } if (p > top) need[i] = top / p; }
  /* Mức giảm nhỏ nhất trong cửa sổ phía trước, rồi làm mượt. */
  const low = new Float32Array(n), line = []; let head = 0;
  for (let i = n - 1; i >= 0; i--) { while (line.length > head && need[line.at(-1)] >= need[i]) line.pop(); line.push(i); while (line[head] > i + look) head++; low[i] = need[line[head]]; }
  const release = Math.exp(-1 / (rate * 0.12)), ramp = new Float32Array(n); let g = 1;
  for (let i = 0; i < n; i++) { g = low[i] < g ? low[i] : low[i] + (g - low[i]) * release; ramp[i] = g; }
  let sum = 0; const win = look;
  for (let i = 0; i < n; i++) { sum += ramp[i]; if (i >= win) sum -= ramp[i - win]; const s = Math.min(1, sum / Math.min(i + 1, win)); for (const x of channels) x[i] *= Math.min(s, low[Math.max(0, i - 0)] < s && need[i] < 1 ? need[i] : s); }
  return channels;
}
/* Sửa thẳng vào mảng. Trả về số đo trước và sau. */
export function normalize(channels, rate, { target = -14, peak = -1 } = {}) {
  const before = lufs(channels, rate);
  if (!Number.isFinite(before)) return { before, after: before, peak: truePeak(channels) };
  let now = before, top = truePeak(channels);
  for (let turn = 0; turn < 4 && Math.abs(target - now) > 0.15; turn++) {
    /* Không kéo tiếng quá nhỏ lên hơn 20 dB, kẻo tiếng ồn nổi lên. */
    const by = gain(Math.max(-30, Math.min(20, target - now)));
    for (const x of channels) for (let i = 0; i < x.length; i++) x[i] *= by;
    limit(channels, rate, peak - 0.15);
    now = lufs(channels, rate);
  }
  top = truePeak(channels);
  if (top > peak) { const by = gain(peak - 0.05 - top); for (const x of channels) for (let i = 0; i < x.length; i++) x[i] *= by; top = peak - 0.05; now = lufs(channels, rate); }
  return { before, after: now, peak: top };
}
/* ---------- Hạ nhạc khi có lời ---------- */
/* spans: [[bắt đầu, kết thúc]] theo giây của phim. Hạ trong 0,12 giây ngay trước lời, nhả 0,35 giây sau lời; quãng nghỉ ngắn thì giữ nguyên mức hạ. */
export const joinSpans = (spans, gap = 0.6) => [...spans].filter(s => s[1] > s[0]).sort((a, b) => a[0] - b[0]).reduce((l, s) => { const p = l.at(-1); if (p && s[0] - p[1] <= gap) p[1] = Math.max(p[1], s[1]); else l.push([...s]); return l; }, []);
export function duckAt(spans, t, depth = -12) {
  let cut = 0;
  for (const [a, b] of spans) cut = Math.max(cut, t < a ? 1 - (a - t) / 0.12 : t <= b ? 1 : 1 - (t - b) / 0.35);
  return gain(depth * Math.max(0, Math.min(1, cut)));
}
/* Chỗ có tiếng nói trong bản thu, theo giây của file. */
export function speechSpans(x, rate) {
  const hop = Math.max(1, Math.round(rate * 0.03)), e = [];
  for (let i = 0; i < x.length; i += hop) { let s = 0; const end = Math.min(x.length, i + hop); for (let k = i; k < end; k++) s += x[k] * x[k]; e.push(Math.sqrt(s / (end - i))); }
  const sorted = [...e].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.1)] || 0, high = sorted[Math.floor(sorted.length * 0.95)] || 0, line = Math.max(0.003, floor * 2, high * 0.09), out = [];
  e.forEach((v, i) => { if (v < line) return; const a = i * hop / rate, b = Math.min(x.length, (i + 1) * hop) / rate, p = out.at(-1); if (p && a - p[1] < 0.22) p[1] = b; else out.push([a, b]); });
  return out.filter(s => s[1] - s[0] > 0.08).map(s => s.map(v => Math.round(v * 1000) / 1000));
}
