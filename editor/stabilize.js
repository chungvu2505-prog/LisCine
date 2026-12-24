/* Ổn định hình: đo đường đi của máy qua từng khung, làm mượt đường đó, rồi dời khung ngược lại và phóng vừa đủ để che mép.
   Theo hướng "khung cắt đi trên một đường máy mượt" (Grundmann, Kwatra, Essa, CVPR 2011): ưu tiên đứng yên, rồi trôi đều, rồi mới tới cong mềm.
   Đo bằng khớp từng ô ảnh nhỏ, nên người đi lại trong khung không kéo lệch cả hình. Phần tính là hàm thuần. */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, r5 = v => Math.round(v * 1e5) / 1e5;
/* Phần khung được phép cắt để đổi lấy độ mượt. */
export const LEVELS = { off: ["Tắt", 0], hand: ["Giữ hơi tay (handheld)", 1.1], low: ["Ít cắt khung", 1.06], mid: ["Đề xuất", 1.14], high: ["Mượt nhất", 1.25] };

/* ---------- Đo ---------- */
/* Ảnh xám và bản thu nhỏ bốn lần. */
export function grey(data, w, h) {
  const g = new Float32Array(w * h), W = w >> 2, H = h >> 2, s = new Float32Array(W * H);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = data[j] * 0.3 + data[j + 1] * 0.59 + data[j + 2] * 0.11;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let b = 0; b < 4; b++) { const o = (y * 4 + b) * w + x * 4; v += g[o] + g[o + 1] + g[o + 2] + g[o + 3]; } s[y * W + x] = v / 16; }
  return { g, s, w, h, W, H };
}
function sad(a, b, w, ax, ay, bx, by, n, best) { let v = 0; for (let y = 0; y < n; y++) { let p = (ay + y) * w + ax, q = (by + y) * w + bx; for (let x = 0; x < n; x++, p++, q++) v += Math.abs(a[p] - b[q]); if (v > best) return v; } return v; }
/* Dịch chuyển từng ô từ khung a sang khung b, chính xác dưới một điểm ảnh. */
function tracks(a, b) {
  const out = [], n = 16, cols = Math.max(5, Math.round(a.w / 34)), rows = Math.max(5, Math.round(a.h / 34)), R = 5;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = Math.round(10 + (a.w - 20 - n) * c / (cols - 1)), y = Math.round(10 + (a.h - 20 - n) * r / (rows - 1));
    /* Ô trơn như tường trắng thì khớp đâu cũng được, bỏ qua. */
    let gx = 0, gy = 0; for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) { const p = (y + j) * a.w + x + i; gx += Math.abs(a.g[p + 1] - a.g[p - 1]); gy += Math.abs(a.g[p + a.w] - a.g[p - a.w]); }
    const rich = Math.min(gx, gy) / 64; if (rich < 2.2) continue;
    /* Tìm thô trên bản thu nhỏ. */
    const m = 6, X = clamp((x >> 2) - 1, 0, a.W - m), Y = clamp((y >> 2) - 1, 0, a.H - m); let low = Infinity, u = 0, v = 0;
    for (let d = 0; d <= R; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== d) continue; const bx = X + i, by = Y + j; if (bx < 0 || by < 0 || bx > a.W - m || by > a.H - m) continue; const s = sad(a.s, b.s, a.W, X, Y, bx, by, m, low); if (s < low) { low = s; u = i; v = j; } }
    let fine = Infinity, du = u * 4, dv = v * 4; const cu = du, cv = dv, at = (i, j) => { const bx = x + i, by = y + j; return bx < 0 || by < 0 || bx > a.w - n || by > a.h - n ? Infinity : sad(a.g, b.g, a.w, x, y, bx, by, n, Infinity); };
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const bx = x + cu + i, by = y + cv + j; if (bx < 0 || by < 0 || bx > a.w - n || by > a.h - n) continue; const s = sad(a.g, b.g, a.w, x, y, bx, by, n, fine); if (s < fine) { fine = s; du = cu + i; dv = cv + j; } }
    if (!Number.isFinite(fine) || fine / (n * n) > 22) continue;
    const bend = (p, q) => { const k = p + q - 2 * fine; return Number.isFinite(k) && k > 1e-6 ? clamp((p - q) / (2 * k), -0.5, 0.5) : 0; };
    out.push({ x: x + n / 2 - a.w / 2, y: y + n / 2 - a.h / 2, u: du + bend(at(du - 1, dv), at(du + 1, dv)), v: dv + bend(at(du, dv - 1), at(du, dv + 1)) });
  }
  return out;
}
/* Khớp phép dời, xoay, phóng chung cho cả khung; ô nào đi ngược số đông thì mất dần tiếng nói. */
export function fitMotion(list) {
  if (list.length < 6) return null;
  const mu = median(list.map(p => p.u)), mv = median(list.map(p => p.v)); let q = list.filter(p => Math.hypot(p.u - mu, p.v - mv) < 6), m = { x: mu, y: mv, r: 0, s: 0 };
  if (q.length < 6) return { ...m, trust: q.length / list.length };
  for (let k = 0; k < 6; k++) {
    let sw = 0, sx = 0, sy = 0, su = 0, sv = 0; const w = q.map(p => { const e = Math.hypot(p.u - (m.x + m.s * p.x - m.r * p.y), p.v - (m.y + m.r * p.x + m.s * p.y)); return 1 / (1 + (e / 0.45) ** 2); });
    q.forEach((p, i) => { sw += w[i]; sx += w[i] * p.x; sy += w[i] * p.y; su += w[i] * p.u; sv += w[i] * p.v; }); sx /= sw; sy /= sw; su /= sw; sv /= sw;
    let d = 0, a = 0, b = 0; q.forEach((p, i) => { const X = p.x - sx, Y = p.y - sy, U = p.u - su, V = p.v - sv; d += w[i] * (X * X + Y * Y); a += w[i] * (X * U + Y * V); b += w[i] * (X * V - Y * U); });
    const s = d ? a / d : 0, r = d ? b / d : 0; m = { s, r, x: su - (s * sx - r * sy), y: sv - (r * sx + s * sy), trust: sw / q.length };
  }
  return m;
}
export const motionBetween = (a, b) => fitMotion(tracks(a, b));

/* ---------- Làm mượt ---------- */
/* Cộng dồn chuyển động thành đường máy; đơn vị là phần của cạnh dài. */
export function pathOf(steps, size) {
  const p = [{ x: 0, y: 0, r: 0, s: 0 }];
  for (const m of steps) { const l = p.at(-1), k = m || { x: 0, y: 0, r: 0, s: 0 }, c = Math.cos(k.r) * (1 + k.s), n = Math.sin(k.r) * (1 + k.s); p.push({ x: c * l.x - n * l.y + k.x / size, y: n * l.x + c * l.y + k.y / size, r: l.r + k.r, s: l.s + Math.log(1 + k.s) }); }
  return p;
}
const KEYS = ["x", "y", "r", "s"];
const line = v => { const n = v.length, mx = (n - 1) / 2, my = v.reduce((a, b) => a + b, 0) / n; let a = 0, b = 0; v.forEach((y, i) => { a += (i - mx) * (y - my); b += (i - mx) ** 2; }); const k = b ? a / b : 0; return v.map((_, i) => my + k * (i - mx)); };
const flat = v => { const m = (Math.max(...v) + Math.min(...v)) / 2; return v.map(() => m); };
/* Hai đầu được nối dài bằng ảnh đối xứng qua điểm cuối, để đường không bị kéo về giữa. */
export function gauss(v, sigma) { const n = v.length, R = Math.ceil(sigma * 3), at = i => i < 0 ? 2 * v[0] - v[Math.min(n - 1, -i)] : i >= n ? 2 * v[n - 1] - v[Math.max(0, 2 * n - 2 - i)] : v[i]; return v.map((_, i) => { let s = 0, w = 0; for (let j = -R; j <= R; j++) { const g = Math.exp(-0.5 * (j / sigma) ** 2); s += g * at(i + j); w += g; } return s / w; }); }
/* Phép sửa cho từng khung: đưa hình từ đường thật về đường mượt. */
function correction(path, soft) { return path.map((c, i) => { const p = soft[i], k = Math.exp(p.s - c.s), r = p.r - c.r, cs = Math.cos(r) * k, sn = Math.sin(r) * k; return { x: p.x - (cs * c.x - sn * c.y), y: p.y - (sn * c.x + cs * c.y), r, k }; }); }
/* Phải phóng bao nhiêu để mép khung không lộ ra. w, h tính theo cạnh dài bằng 1. */
export function zoomFor(fix, w, h) {
  let need = 1;
  for (const f of fix) for (const [X, Y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    let lo = 1, hi = 3;
    const inside = z => { const px = X * w / 2 / z - f.x, py = Y * h / 2 / z - f.y, c = Math.cos(-f.r) / f.k, s = Math.sin(-f.r) / f.k; return Math.abs(c * px - s * py) <= w / 2 && Math.abs(s * px + c * py) <= h / 2; };
    if (inside(need)) continue;
    lo = need; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; } need = hi;
  }
  return need;
}
export function shakeOf(path, fps) { let s = 0, n = 0; const f = Math.max(1, Math.round(fps / 15)); for (let i = f * 2; i < path.length; i++) { s += Math.hypot(...["x", "y"].map(k => path[i][k] - 2 * path[i - f][k] + path[i - 2 * f][k])); n++; } return n ? s / n * 100 : 0; }
/* Chọn đường mượt mà vẫn nằm trong mức cắt khung cho phép. */
export function steady(path, { fps, w, h, limit = 1.14, keep = false }) {
  const take = fn => { const l = Object.fromEntries(KEYS.map(k => [k, fn(path.map(p => p[k]))])); return path.map((_, i) => Object.fromEntries(KEYS.map(k => [k, l[k][i]]))); }, secs = path.length / fps;
  /* keep: chỉ gỡ phần run nhanh, chừa nhịp thở chậm của người cầm máy; không khóa cứng khung. */
  const tries = keep ? [0.45, 0.34, 0.25, 0.18, 0.12].map(s => ["soft", () => take(v => gauss(v, s * fps))]) : [["lock", () => take(flat)], ["glide", () => take(line)], ...[1.6, 1.1, 0.8, 0.55, 0.4, 0.28, 0.18, 0.11].filter(s => s < Math.max(0.3, secs)).map(s => ["soft", () => take(v => gauss(v, s * fps))])];
  /* Càng mượt càng tốt, nhưng cắt khung cũng là mất hình: chọn chỗ tổng hai cái giá đó thấp nhất. */
  const price = limit > 1.2 ? 0.2 : 0.55, before = shakeOf(path, fps);
  let best = null;
  for (const [mode, make] of tries) {
    const soft = make(), fix = correction(path, soft), zoom = zoomFor(fix, w, h);
    if (zoom > limit) continue;
    const after = shakeOf(soft, fps), cost = after + price * (zoom - 1);
    if (!best || cost < best.cost) best = { cost, mode, zoom: Math.min(limit, zoom + 0.004), fix, before, after };
  }
  return best;
}
/* Gói lại để lưu trong cảnh. */
export const pack = (s, { from, fps, level, fileId }) => ({ level, fileId, from: r5(from), fps, to: r5(from + (s.fix.length - 1) / fps), zoom: r5(s.zoom), mode: s.mode, before: Math.round(s.before * 1000) / 1000, after: Math.round(s.after * 1000) / 1000, x: s.fix.map(f => r5(f.x)), y: s.fix.map(f => r5(f.y)), r: s.fix.map(f => r5(f.r)), k: s.fix.map(f => r5(f.k)) });
export const covers = (c, span) => !!c.stab && c.stab.fileId === c.fileId && c.sourceIn >= c.stab.from - 0.05 && c.sourceIn + span <= c.stab.to + 0.08;
/* Phép sửa tại một thời điểm của tệp nguồn. */
export function stabAt(c, t) {
  const s = c.stab;
  if (!s || s.fileId !== c.fileId) return null;
  const p = clamp((t - s.from) * s.fps, 0, s.x.length - 1), i = Math.min(s.x.length - 2, Math.floor(p)), f = p - i, g = l => l.length < 2 ? l[0] : l[i] + (l[i + 1] - l[i]) * f;
  return { x: g(s.x), y: g(s.y), r: g(s.r), k: g(s.k), zoom: s.zoom };
}

/* ---------- Đọc tệp ---------- */
/* Đọc mọi khung trong đoạn [from, to] rồi trả về đường máy. Đoạn quá 60 khung/giây thì bỏ cách khung. */
export async function measure(blob, from, to, { signal, tick = () => {} } = {}) {
  if (typeof VideoDecoder === "undefined") throw new Error("Trình duyệt này chưa ổn định được hình. Hãy cập nhật iPadOS.");
  const mb = await import("../vendor/mediabunny.min.js"), input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(blob) });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !await track.canDecode()) throw new Error("Không đọc được video này để ổn định.");
    const W = track.displayWidth, H = track.displayHeight, k = 288 / Math.max(W, H), w = Math.round(W * k) & ~3, h = Math.round(H * k) & ~3, first = await track.getFirstTimestamp(), cv = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = cv.getContext("2d", { willReadFrequently: true });
    const steps = [], times = []; let last = null, n = 0;
    for await (const f of new mb.CanvasSink(track, { width: w, height: h, fit: "fill", poolSize: 2 }).canvases(first + from, first + to)) {
      if (signal?.aborted) throw Object.assign(new Error("Đã dừng"), { stopped: true });
      const t = f.timestamp - first;
      if (times.length && t - times.at(-1) < 1 / 34) continue;
      x.drawImage(f.canvas, 0, 0, w, h);
      const now = grey(x.getImageData(0, 0, w, h).data, w, h);
      if (last) steps.push(motionBetween(last, now));
      last = now; times.push(t);
      if (++n % 6 === 0) { tick((t - from) / (to - from)); await new Promise(r => setTimeout(r)); }
    }
    if (times.length < 6) return null;
    const fps = (times.length - 1) / (times.at(-1) - times[0]), size = Math.max(w, h);
    return { path: pathOf(steps, size), from: times[0], fps, w: w / size, h: h / size, lost: steps.filter(s => !s).length / steps.length };
  } finally { input.dispose?.(); }
}
/* Trọn gói cho một cảnh. Trả về null nếu hình vốn đã vững hoặc không cứu được. */
export async function stabilizeClip(c, file, span, level = "mid", more = {}) {
  const pad = 0.4, from = Math.max(0, c.sourceIn - pad), to = Math.min(file.duration, c.sourceIn + span + pad), m = await measure(file.blob, from, to, more);
  if (!m || m.lost > 0.4) return null;
  const s = steady(m.path, { fps: m.fps, w: m.w, h: m.h, limit: LEVELS[level][1], keep: level === "hand" });
  return s && pack(s, { from: m.from, fps: r5(m.fps), level, fileId: c.fileId });
}
