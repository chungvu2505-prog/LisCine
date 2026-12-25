/* Phân tích hình và âm thanh trên thiết bị. Không phụ thuộc giao diện nên chạy thử được bằng Node. */

/* ---------- Khung hình ---------- */
export const FRAME_W = 32, FRAME_H = 18;
export function frameFeature(rgba) {
  const n = rgba.length / 4, rgb = new Float32Array(n * 3), hist = new Float32Array(64);
  let sum = 0, colour = 0;
  for (let i = 0; i < n; i++) {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2], y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    rgb[i * 3] = r / 255; rgb[i * 3 + 1] = g / 255; rgb[i * 3 + 2] = b / 255;
    sum += y;
    colour += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    hist[(r >> 6) * 16 + (g >> 6) * 4 + (b >> 6)] += 1 / n;
  }
  return { rgb, hist, mean: sum / n, colour: colour / n };
}
export function pixelChange(a, b) {
  let sum = 0;
  for (let i = 0; i < a.rgb.length; i++) sum += Math.abs(a.rgb[i] - b.rgb[i]);
  return sum / a.rgb.length;
}
export function frameDistance(a, b) {
  let hist = 0;
  for (let i = 0; i < 64; i++) hist += Math.abs(a.hist[i] - b.hist[i]);
  return 0.5 * Math.min(1, pixelChange(a, b) * 3) + 0.25 * hist;
}
/* Độ nét: năng lượng Laplace trên ảnh xám. */
export function sharpness(rgba, w, h) {
  const y = new Float32Array(w * h);
  for (let i = 0; i < y.length; i++) y[i] = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
  let sum = 0;
  for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) {
    const i = r * w + c, v = 4 * y[i] - y[i - 1] - y[i + 1] - y[i - w] - y[i + w];
    sum += v * v;
  }
  return Math.sqrt(sum / ((w - 2) * (h - 2)));
}
/* Phần khung nét so với chỗ nét nhất (0–1): cận cảnh thì chỉ một vùng nhỏ nét, toàn cảnh thì nét gần hết khung. */
export function sharpSpread(rgba, w, h, cols = 5, rows = 6) {
  const e = new Float32Array(cols * rows), y = i => 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2];
  for (let r = 1; r < h - 1; r += 2) for (let c = 1; c < w - 1; c += 2) { const i = (r * w + c) * 4, v = Math.abs(2 * y(i) - y(i - 4) - y(i + 4)) + Math.abs(2 * y(i) - y(i - w * 4) - y(i + w * 4)); e[Math.floor(r / h * rows) * cols + Math.floor(c / w * cols)] += v * v; }
  const top = Math.max(1e-6, ...e);
  return e.reduce((n, v) => n + (Math.sqrt(v / top) > 0.3 ? 1 : 0), 0) / e.length;
}
/* Bóng của khung lên hai trục: đủ để đo khung dịch bao nhiêu, chính xác tới phần nhỏ của điểm ảnh. */
export function profiles(rgba, w, h) {
  const col = new Float32Array(w), row = new Float32Array(h), above = new Float32Array(w), below = new Float32Array(w), left = new Float32Array(h), right = new Float32Array(h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const v = 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]; col[x] += v / h; row[y] += v / w; (y < h / 2 ? above : below)[x] += v / h; (x < w / 2 ? left : right)[y] += v / w; }
  return { col, row, above, below, left, right };
}
function slide(a, b, reach) {
  const n = a.length, cost = [];
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
  for (let d = -reach; d <= reach; d++) { let s = 0, c = 0; for (let i = Math.max(0, -d); i < Math.min(n, n - d); i++, c++) { const e = a[i] - ma - (b[i + d] - mb); s += e * e; } cost.push(s / c); }
  let k = cost.indexOf(Math.min(...cost));
  if (k > 0 && k < cost.length - 1) { const l = cost[k - 1], m = cost[k], r = cost[k + 1], q = l - 2 * m + r; if (q > 1e-9) k += (l - r) / (2 * q); }
  return k - reach;
}
/* Độ dịch của khung so với khung trước, tính theo phần trăm bề rộng. */
export const frameShift = (a, b) => [slide(a.col, b.col, 14) / a.col.length * 100, slide(a.row, b.row, 14) / a.col.length * 100];
/* Lia đều thì vận tốc gần như không đổi; rung tay thì vận tốc nhảy qua nhảy lại. Trả về 0 (rung) đến 1 (vững) cho từng khung. */
export function steadiness(shifts, step) {
  const jerk = shifts.map((v, i) => i ? Math.hypot(v[0] - shifts[i - 1][0], v[1] - shifts[i - 1][1]) / (step / 0.1) : 0), r = Math.max(2, Math.round(0.4 / step));
  return shifts.map((_, i) => { const l = jerk.slice(Math.max(1, i - r), i + r + 1), m = l.length ? Math.sqrt(l.reduce((s, x) => s + x * x, 0) / l.length) : 0; return 1 / (1 + (m / 0.9) ** 1.5); });
}
/* Máy đi thế nào giữa hai khung: dịch ngang, dọc (phần trăm bề rộng) và phóng (phần trăm, dương là tiến vào).
   Phóng đo bằng cách so hai nửa khung: tiến vào thì nửa trái chạy sang trái, nửa phải chạy sang phải. */
export function cameraStep(a, b) {
  const W = a.col.length, half = l => [l.subarray(0, l.length >> 1), l.subarray(l.length >> 1)], [x, y] = frameShift(a, b), [al, ar] = half(a.col), [bl, br] = half(b.col), [at, ad] = half(a.row), [bt, bd] = half(b.row);
  const zx = (slide(ar, br, 8) - slide(al, bl, 8)) / (W / 2), zy = (slide(ad, bd, 8) - slide(at, bt, 8)) / (a.row.length / 2);
  /* Chỉ tin khi hai chiều cùng nói một điều; vật chạy trong khung thường chỉ kéo một chiều. */
  /* Máy lia thì nửa trên và nửa dưới khung trôi cùng chiều; chỉ một nửa trôi là vật chuyển động, không phải máy. */
  const both = (p, q) => Math.sign(p) !== Math.sign(q) || Math.min(Math.abs(p), Math.abs(q)) < 0.25 * Math.max(Math.abs(p), Math.abs(q)) ? 0 : (p + q) / 2, mx = both(slide(a.above, b.above, 14), slide(a.below, b.below, 14)) / W * 100, my = both(slide(a.left, b.left, 14), slide(a.right, b.right, 14)) / W * 100;
  return { x, y, mx, my, z: Math.sign(zx) === Math.sign(zy) ? Math.sign(zx) * Math.min(Math.abs(zx), Math.abs(zy)) * 100 : 0 };
}
export const CAMERA = { still: "máy đứng yên", hand: "máy cầm tay nhẹ", left: "lia sang trái", right: "lia sang phải", up: "ngẩng máy lên", down: "hạ máy xuống", in: "đẩy máy vào", out: "kéo máy ra", whip: "quật máy nhanh", shake: "máy rung" };
export const isMove = cam => ["left", "right", "up", "down", "in", "out"].includes(cam);
/* Cú máy có chủ ý thì đi cùng một hướng, trơn và đủ dài; rung tay thì đổi hướng liên tục (tần số cao, biên độ nhỏ).
   Tách đường đi thành phần trơn và phần run, rồi so phần run với chính tốc độ đi: đang lia nhanh thì run nhẹ không đáng kể. */
export function cameraPath(steps, dt) {
  const n = steps.length, r = Math.max(2, Math.round(0.35 / dt)), wide = Math.max(3, Math.round(0.6 / dt)), out = [];
  const soft = k => steps.map((_, i) => { let s = 0, w = 0; for (let j = Math.max(1, i - r); j <= Math.min(n - 1, i + r); j++) { const g = Math.exp(-0.5 * ((j - i) / (r * 0.55)) ** 2); s += g * steps[j][k]; w += g; } return w ? s / w : 0; }), sx = soft("x"), sy = soft("y"), sz = soft("z"), gx = soft("mx"), gy = soft("my");
  for (let i = 0; i < n; i++) {
    const a = Math.max(1, i - wide), b = Math.min(n - 1, i + wide), m = Math.max(1, b - a + 1);
    let x = 0, y = 0, z = 0, ax = 0, az = 0, run = 0;
    for (let j = a; j <= b; j++) { x += gx[j]; y += gy[j]; z += sz[j]; ax += Math.hypot(steps[j].mx, steps[j].my); az += Math.abs(steps[j].z); run += (steps[j].x - sx[j]) ** 2 + (steps[j].y - sy[j]) ** 2; }
    const vx = x / m / dt, vy = y / m / dt, vz = z / m / dt, speed = Math.hypot(vx, vy), one = Math.hypot(x, y) / Math.max(1e-6, ax), oz = Math.abs(z) / Math.max(1e-6, az), tremble = Math.sqrt(run / m) / Math.sqrt(dt / 0.1);
    const going = speed > 3 && one > 0.62, zooming = Math.abs(vz) > 2.2 && oz > 0.55 && Math.abs(vz) * 1.6 > speed, limit = 0.75 + 0.045 * speed;
    const cam = tremble > limit * 1.7 ? "shake" : speed > 95 && one > 0.7 ? "whip" : zooming ? (vz > 0 ? "in" : "out") : going ? (Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? "left" : "right") : vy > 0 ? "up" : "down") : speed < 2.5 && tremble < 0.4 ? "still" : "hand";
    out.push({ cam, vx, vy, vz, speed: Math.hypot(gx[i], gy[i]) / dt, ux: gx[i] / dt, uy: gy[i] / dt, tremble, steady: 1 / (1 + (tremble / limit) ** 1.8) });
  }
  /* Trôi vài phần trăm khung trong nửa giây chỉ là tay chưa vững. Cú máy thật phải kéo dài và đi được một quãng. */
  for (let i = 0; i < n;) {
    let j = i;
    while (j + 1 < n && out[j + 1].cam === out[i].cam) j++;
    const long = (j - i + 1) * dt, far = out.slice(i, j + 1).reduce((s, x) => s + (["in", "out"].includes(x.cam) ? Math.abs(x.vz) : Math.hypot(x.vx, x.vy)) * dt, 0);
    if (isMove(out[i].cam) && (long < 0.85 || far < (["in", "out"].includes(out[i].cam) ? 5 : 9))) for (let k = i; k <= j; k++) out[k].cam = "hand";
    i = j + 1;
  }
  return out;
}
const median = list => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/* Trả về các điểm cắt {left,right,type}: cảnh đổi giữa khung left và khung right. */
export function detectCuts(frames) {
  const n = frames.length, d = new Float32Array(n), cuts = [];
  for (let i = 1; i < n; i++) d[i] = frameDistance(frames[i - 1], frames[i]);
  const spike = i => {
    /* Chồng mờ đổi màu từ từ: mỗi khung chỉ khác một chút nên không tính là điểm cắt. */
    if (pixelChange(frames[i - 1], frames[i]) < 0.07) return false;
    const near = [];
    for (let k = Math.max(1, i - 8); k <= Math.min(n - 1, i + 8); k++) if (Math.abs(k - i) > 1) near.push(d[k]);
    return d[i] > Math.max(0.13, median(near) * 2.5 + 0.05);
  };
  for (let i = 1; i < n; i++) {
    if (!spike(i)) continue;
    let end = i;
    while (end + 1 < n && end - i < 5 && spike(end + 1)) end++;
    /* Vài khung trắng hoặc đen liên tiếp nằm giữa hai cảnh vẫn là một lần chuyển cảnh. */
    for (let j = end + 1; j < n && j - i <= 5; j++) if (spike(j) && frames.slice(i, j).every(f => f.mean > 0.85 || f.mean < 0.05)) { end = j; break; }
    const before = frames[i - 1], after = frames[end], inside = frames.slice(i, end);
    const lights = inside.map(f => f.mean), outer = [before.mean, after.mean];
    let type = "cut";
    if (lights.length && Math.max(...lights) > Math.max(0.72, Math.max(...outer) + 0.18)) type = "flash";
    else if (lights.length && Math.min(...lights) < Math.min(0.06, Math.min(...outer) - 0.06)) type = "black";
    /* Chuỗi thay đổi liên tục mà hai đầu vẫn giống nhau là chớp sáng hoặc rung máy trong cùng một cảnh. */
    if (frameDistance(before, after) > 0.1 || type !== "cut") {
      let peak = i;
      for (let k = i; k <= end; k++) if (d[k] > d[peak]) peak = k;
      cuts.push({ left: peak - 1, right: peak, type });
    }
    i = end;
  }
  /* Chồng mờ: hai đầu khác hẳn nhau, khung giữa gần đúng bằng trung bình của hai đầu. */
  const R = 4;
  for (let i = R; i < n - R; i++) {
    if (cuts.some(c => Math.abs(c.right - i) <= R + 2)) continue;
    const a = frames[i - R], b = frames[i + R], m = frames[i];
    let span = 0, residual = 0;
    for (let k = 0; k < m.rgb.length; k++) { span += Math.abs(a.rgb[k] - b.rgb[k]); residual += Math.abs(m.rgb[k] - (a.rgb[k] + b.rgb[k]) / 2); }
    if (span / m.rgb.length > 0.1 && residual / span < 0.22 && frameDistance(a, b) > 0.22) { cuts.push({ left: i, right: i + 1, type: "dissolve" }); i += R; }
  }
  return cuts.sort((a, b) => a.right - b.right);
}
export function cutsToScenes(cutTimes, duration) {
  const edges = [{ time: 0, type: "none" }];
  for (const c of cutTimes) if (c.time - edges.at(-1).time > 0.12 && duration - c.time > 0.12) edges.push(c);
  return edges.map((e, i) => { const end = edges[i + 1]?.time ?? duration; return { start: e.time, duration: end - e.time, transition: e.type }; });
}

/* ---------- Nhịp nhạc ---------- */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, half = len >> 1;
    for (let k = 0; k < half; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      for (let i = k; i < n; i += len) {
        const j = i + half, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
}
const HOP = 256, WIN = 1024;
/* low (nếu có) nhận riêng tiếng gõ trầm dưới 170 Hz: trống kick, bass. */
export function onsetEnvelope(x, low = null) {
  const frames = Math.max(0, Math.floor((x.length - WIN) / HOP) + 1), env = new Float32Array(frames);
  const win = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN));
  let prev = null;
  for (let f = 0; f < frames; f++) {
    const re = new Float32Array(WIN), im = new Float32Array(WIN), mag = new Float32Array(WIN / 2);
    for (let i = 0; i < WIN; i++) re[i] = x[f * HOP + i] * win[i];
    fft(re, im);
    let flux = 0, deep = 0;
    for (let k = 1; k < WIN / 2; k++) { mag[k] = Math.log1p(20 * Math.hypot(re[k], im[k])); if (prev) { const d = Math.max(0, mag[k] - prev[k]); flux += d; if (k < 9) deep += d; } }
    env[f] = flux;
    if (low) low[f] = deep;
    prev = mag;
  }
  return env;
}
export function detectBeat(x, sampleRate, ready = null) {
  const none = { bpm: 0, phase: 0, confidence: 0 };
  let energy = 0;
  for (let i = 0; i < x.length; i += 16) energy += x[i] * x[i];
  if (x.length < sampleRate * 3 || energy / (x.length / 16) < 1e-7) return none;
  const raw = ready || onsetEnvelope(x), rate = sampleRate / HOP, n = raw.length, env = new Float32Array(n), span = Math.round(rate * 0.4);
  let run = 0;
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = run += raw[i];
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - span), b = Math.min(n, i + span + 1); env[i] = Math.max(0, raw[i] - (prefix[b] - prefix[a]) / (b - a)); }
  const ac = lag => { let s = 0; for (let i = 0; i + lag < n; i++) s += env[i] * env[i + lag]; return s / (n - lag); };
  const zero = ac(0);
  if (!(zero > 0)) return none;
  let best = null;
  for (let lag = Math.floor(rate * 60 / 190); lag <= Math.ceil(rate * 60 / 60); lag++) {
    const bpm = 60 * rate / lag, prior = Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.7) ** 2), v = ac(lag), score = v * prior;
    if (!best || score > best.score) best = { bpm, score, v };
  }
  /* Tinh chỉnh tốc độ và pha bằng lược nhịp trên toàn bài. */
  const at = p => { const i = Math.floor(p), f = p - i; return i + 1 < n ? env[i] * (1 - f) + env[i + 1] * f : 0; };
  let fine = { sum: -1 };
  for (let b = best.bpm * 0.97; b <= best.bpm * 1.03; b += 0.05) {
    const period = rate * 60 / b;
    for (let ph = 0; ph < period; ph += 1.5) {
      let sum = 0, count = 0;
      for (let p = ph; p < n; p += period, count++) sum += at(p);
      if (sum / count > fine.sum) fine = { sum: sum / count, bpm: b, phase: ph };
    }
  }
  /* Đỉnh thông lượng xuất hiện khi tiếng gõ lọt vào nửa sau cửa sổ phân tích. */
  const period = 60 / fine.bpm, offset = WIN * 0.62 / sampleRate;
  return { bpm: Math.round(fine.bpm * 10) / 10, phase: ((fine.phase / rate + offset) % period + period) % period, confidence: Math.min(1, best.v / zero) };
}
export function beatAlignment(cutTimes, beat) {
  if (!beat.bpm || !cutTimes.length) return 0;
  const p = 60 / beat.bpm / 2;
  return cutTimes.filter(t => { const r = ((t - beat.phase) % p + p) % p; return Math.min(r, p - r) < 0.07; }).length / cutTimes.length;
}
/* Độ lớn của bài nhạc theo thời gian (0–1), để nhịp cắt lên xuống cùng bài hát. */
export function loudness(x, sampleRate, parts = 24) {
  const size = Math.floor(x.length / parts), v = Array.from({ length: parts }, (_, p) => { let e = 0; for (let i = p * size; i < (p + 1) * size; i += 8) e += x[i] * x[i]; return Math.sqrt(e / (size / 8 || 1)); }), hi = Math.max(...v), lo = Math.min(...v);
  return hi - lo < hi * 0.15 ? null : v.map(e => (e - lo) / (hi - lo));
}
