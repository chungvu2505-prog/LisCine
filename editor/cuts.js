/* Nhát cắt: phân loại từng điểm nối, đặt điểm ra vào theo hành động, khoảng lặng, ánh mắt, và cắt theo câu nhạc. Hàm thuần.
   Căn cứ: Murch (cảm xúc trước hết; chớp mắt là hết một ý); Smith & Henderson 2008 và Smith & Martin-Portugues 2017 (chuyển động ngay sau nhát cắt che nhát cắt);
   cắt ở một phần ba đầu hành động (Videomaker); Cutting 2010, 2016 (độ dài cảnh nối tiếp nhau theo sóng, cao trào ngắn dần rồi thả); nhạc: cắt theo câu, chừa chỗ giữ cảnh. */
import { alike, badShare, wave } from "./story.js";
import { curveMean } from "./ramp.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), hasFace = m => (m?.face?.v || 0) >= 0.45 && !m.face.back;
export const CUTS = {
  hook: ["Hook", "mở ngay giữa lúc có chuyện, không có khung chết"], gaze: ["Theo ánh mắt", "người nhìn, rồi thấy thứ họ nhìn"], react: ["Sang phản ứng", "từ chi tiết sang nét mặt"],
  action: ["Trong hành động", "ra khi động tác vừa bắt đầu, vào khi đang chuyển động"], breath: ["Nhịp thở", "chờ động tác lắng xuống rồi mới cắt"], match: ["Đồng dạng", "hai khung gần giống bố cục và màu"],
  contrast: ["Tương phản", "tĩnh sang động hoặc xa sang gần"], lift: ["Rơi vào cao trào nhạc", "cảnh đắt nhất rơi đúng lúc nhạc vỡ ra"], plain: ["Cắt thẳng", "đổi ý"]
};
const KINDS = ["gaze", "react", "action", "breath", "match", "contrast"];
/* Phong cách cắt. shot: ngắn nhất, dài nhất (giây). cuts: ưu tiên loại nhát cắt. lead: cắt sớm hơn phách bao nhiêu giây. */
export const CUT_STYLES = [
  { id: "breath", name: "Hơi thở, lắng cảm xúc", shot: [1.6, 4.2], arc: [0.35, 0.25, 0.45, 0.6, 0.85, 0.1], soft: ["dissolve"], rate: 25, vfx: 25, ramp: 12, sfx: 20, mood: "cinematic", bpm: 72, cuts: { breath: 1.6, gaze: 1.25, react: 1.25, match: 1.1, action: 0.6, contrast: 0.3 },
    summary: "Giữ cảnh lâu, chờ động tác lắng rồi mới cắt. Hợp phim ngắn, kỷ niệm, sản phẩm cao cấp.", source: "Walter Murch: cảm xúc chiếm 51% lý do của một nhát cắt, và chớp mắt đánh dấu hết một ý",
    roles: ["Không gian", "Gặp nhân vật", "Khoảng lặng", "Chạm cảm xúc", "Dư âm"], want: [{ calm: 0.25, detail: 0.1 }, { face: 0.3 }, { calm: 0.3 }, { face: 0.3, gaze: 0.35 }, { gaze: 0.35, calm: 0.25 }] },
  { id: "action", name: "Cắt trong hành động", shot: [0.7, 2.4], arc: [0.7, 0.45, 0.6, 0.8, 1, 0.3], soft: [], rate: 0, vfx: 20, ramp: 40, sfx: 40, mood: "energetic", bpm: 104, cuts: { action: 1.8, match: 1.1, breath: 0.7, gaze: 0.8, react: 0.8, contrast: 0.7 },
    summary: "Ra ở một phần ba đầu động tác, cảnh sau vào khi đang chuyển động, nên mắt không thấy vết cắt. Hợp quy trình, thể thao, nấu ăn.", source: "Smith & Henderson: nhát cắt trùng lúc bắt đầu chuyển động thì khoảng một phần ba không bị nhận ra; chuyển động ngay sau nhát cắt là quan trọng nhất",
    roles: ["Vào việc", "Chuẩn bị", "Đang làm", "Đỉnh động tác", "Kết quả"], want: [{ action: 0.35 }, { detail: 0.1 }, { action: 0.3 }, { action: 0.45 }, { beauty: 0.25, face: 0.2 }] },
  { id: "gaze", name: "Theo ánh mắt, kể chuyện", shot: [1.1, 3.2], arc: [0.5, 0.35, 0.5, 0.65, 0.95, 0.2], soft: ["dissolve"], rate: 15, vfx: 20, ramp: 18, sfx: 30, mood: "cinematic", bpm: 84, cuts: { gaze: 1.8, react: 1.6, breath: 1, action: 0.8, match: 0.8, contrast: 0.4 },
    summary: "Người nhìn, thứ họ nhìn, rồi nét mặt họ. Người xem tự ghép ra câu chuyện. Hợp vlog, giới thiệu tiệm, phỏng vấn.", source: "Tim Smith, thuyết chú ý trong dựng phim: người xem đưa mắt đi tìm thông tin và mang kỳ vọng qua nhát cắt",
    roles: ["Ai", "Ở đâu", "Họ nhìn gì", "Vì sao quan trọng", "Họ cảm thấy gì"], want: [{ face: 0.35 }, { detail: 0.2 }, { detail: 0.2, action: 0.15 }, { face: 0.25, beauty: 0.2 }, { gaze: 0.45, face: 0.3 }] },
  { id: "hook", name: "Hook mạnh, dồn rồi thả", shot: [0.6, 2.8], arc: [1, 0.55, 0.65, 0.85, 1, 0.25], soft: ["flash"], rate: 15, vfx: 40, ramp: 50, sfx: 60, mood: "energetic", bpm: 116, cuts: { contrast: 1.6, action: 1.4, match: 0.9, gaze: 0.8, react: 1, breath: 0.4 },
    summary: "Đưa khoảnh khắc mạnh nhất lên đầu, giữ lâu trước cao trào rồi dồn nhanh. Hợp TikTok, quảng cáo, trailer.", source: "TikTok: hơn 63% video có tỷ lệ bấm cao nhất cho thấy ý chính trong 3 giây đầu; No Film School: giữ lâu trước cao trào rồi mới tăng tốc",
    roles: ["Hook", "Lời hứa", "Diễn biến", "Dồn", "Thả"], want: [{ gaze: 0.35, action: 0.35, beauty: 0.25 }, { face: 0.2 }, {}, { action: 0.35 }, { gaze: 0.3, beauty: 0.25 }] },
  { id: "phrase", name: "Theo câu nhạc", shot: [0.6, 3.4], arc: [0.35, 0.5, 0.7, 0.8, 1, 0.3], soft: ["dissolve", "flash"], rate: 20, vfx: 35, ramp: 35, sfx: 15, mood: "cinematic", bpm: 92, cuts: { action: 1.2, match: 1.3, breath: 1.1, gaze: 1.1, react: 1.1, contrast: 1 },
    summary: "Nhạc êm thì giữ, nhạc dâng thì dồn, cảnh đắt nhất rơi đúng cao trào. Không cắt mọi phách. Hợp MV, video có nhạc riêng.", source: "Hướng dẫn dựng DaVinci Resolve: cắt theo câu nhạc, đoạn dâng và chỗ nghỉ; nghiên cứu nhạc: cảm giác nổi da gà hay đến lúc nhạc to dần hoặc nhạc cụ mới vào",
    roles: ["Dạo đầu", "Mở lòng", "Dâng lên", "Vỡ òa", "Lắng lại"], want: [{ calm: 0.2 }, { face: 0.2 }, { action: 0.2 }, { gaze: 0.25, action: 0.25, beauty: 0.15 }, { calm: 0.2, gaze: 0.25 }] }
];
export const cutStyle = id => CUT_STYLES.find(s => s.id === id) || null;
/* Chưa chọn thì máy đọc tư liệu rồi quyết. */
export function pickCutStyle(files, { type = "marketing", song = false } = {}) {
  if (song) return "phrase";
  const all = files.flatMap(f => f.moments.filter(m => !m.bad)), n = Math.max(1, all.length), faces = all.filter(hasFace).length / n, moving = all.filter(m => m.motion > 0.7).length / n;
  if (type === "film") return faces > 0.35 ? "gaze" : "breath";
  if (moving > 0.45) return type === "marketing" ? "hook" : "action";
  return faces > 0.2 ? "gaze" : moving > 0.2 ? "action" : "breath";
}

const near = (f, t) => f.moments.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, f.moments[0]);
/* Vừa có đỉnh chuyển động trong 1,4 giây trước và giờ đã dịu: động tác vừa thở ra. */
export function settled(f, t) { const now = near(f, t), was = f.moments.filter(m => m.t < t - 0.05 && m.t > t - 1.4); return was.length ? clamp((Math.max(...was.map(m => m.motion)) - now.motion) * 1.6, 0, 1) : 0; }
/* Loại nhát cắt giữa điểm ra của cảnh a và điểm vào của cảnh b. */
export function cutKind(a, b, weights = {}, lift = false) {
  if (!a) return { kind: "hook", score: 1 };
  if (lift) return { kind: "lift", score: 1 };
  const x = near(a.file, a.out), y = near(b.file, b.in), fx = hasFace(x), fy = hasFace(y), gap = x.sig && y.sig ? alike(x.sig, y.sig) : 1, way = Math.sign(x.dir || 0) * Math.sign(y.dir || 0);
  const v = {
    gaze: fx && !fy ? 0.72 : 0, react: !fx && fy ? 0.66 : 0, action: Math.min(x.motion, y.motion) * 0.85 + (way > 0 ? 0.12 : way < 0 ? -0.12 : 0), breath: settled(a.file, a.out) * 0.6 + 0.35 * (1 - Math.max(x.motion, y.motion)),
    match: gap > 0.03 ? clamp(0.75 - Math.abs(gap - 0.07) * 8, 0, 0.75) : 0, contrast: Math.abs(x.motion - y.motion) * 0.6 + (fx && fy ? Math.min(0.4, Math.abs(x.face.size - y.face.size)) : 0)
  };
  const best = KINDS.map(k => ({ kind: k, score: v[k] * (weights[k] ?? 1) })).sort((p, q) => q.score - p.score)[0];
  return best.score < 0.3 ? { kind: "plain", score: best.score } : best;
}
/* Điểm của một khung làm điểm vào hoặc điểm ra. p, n: chuyển động ngay trước và ngay sau. */
export function edgeScore(side, kind, { p, m, n, crisp = 1, face = false }) {
  const base = 0.4 * crisp;
  if (side === "in") return base + (["action", "hook", "contrast", "lift"].includes(kind) ? 0.5 * n + 0.6 * Math.max(0, n - p) : kind === "react" ? (face ? 0.35 : 0) - 0.15 * m : -0.25 * m);
  if (kind === "action" || kind === "contrast" || kind === "lift") return base + 0.9 * Math.max(0, m - p) + 0.35 * m - (m > n && m > p ? 0.25 : 0);
  if (kind === "gaze") return base + 0.4 * (1 - m) + (face ? 0.3 : 0);
  if (kind === "breath" || kind === "react" || kind === "match") return base + 0.55 * (1 - m) + 0.5 * Math.max(0, p - m);
  return base + 0.2 * (1 - m);
}
const spanOf = s => s.duration * curveMean(s.ramp || null);
/* Nhích cả đoạn trong clip để điểm vào và điểm ra cùng đúng lúc. Thời điểm cắt trên dòng thời gian không đổi nên vẫn đúng nhạc. */
export function tuneCuts(plan, files, { weights = {}, order = [], liftSlot = -1 } = {}) {
  const byId = new Map(files.map(f => [f.id, f])), out = plan.map(s => ({ ...s }));
  const end = s => ({ file: byId.get(s.fileId), in: s.sourceIn, out: s.sourceIn + spanOf(s) }), ok = s => s && (byId.get(s.fileId)?.moments.length || 0) > 2;
  const kindOf = i => !ok(out[i]) || i && !ok(out[i - 1]) ? { kind: "plain", score: 0 } : cutKind(i ? end(out[i - 1]) : null, end(out[i]), weights, out[i].slot === liftSlot && i > 0);
  const at = (f, t) => { const m = near(f, t); return { p: near(f, t - 0.22).motion, m: m.motion, n: near(f, t + 0.22).motion, crisp: m.crisp ?? 1, face: hasFace(m) }; };
  out.forEach((s, i) => {
    if (s.pinned || !ok(s)) return;
    const f = byId.get(s.fileId), span = spanOf(s), kin = kindOf(i).kind, kout = out[i + 1] ? kindOf(i + 1).kind : "breath", want = order[s.slot]?.t, others = out.filter((o, j) => j !== i && o.fileId === s.fileId).map(o => [o.sourceIn, o.sourceIn + spanOf(o)]);
    let best = s.sourceIn, top = -Infinity;
    for (let k = -14; k <= 14; k++) {
      const from = clamp(s.sourceIn + k * 0.05, 0, Math.max(0, f.duration - span)), to = from + span;
      let v = edgeScore("in", kin, at(f, from)) + edgeScore("out", kout, at(f, to)) - 2 * badShare(f, from, to) - 0.012 * Math.abs(k);
      if (want !== undefined && (want < from + span * 0.1 || want > to - span * 0.1)) v -= 1;
      if (f.duration > 3 && to > f.duration - 0.3) v -= 0.3;
      for (const [a, b] of others) v -= 3 * Math.max(0, Math.min(to, b) - Math.max(from, a)) / span;
      if (v > top + 1e-9) { top = v; best = from; }
    }
    s.sourceIn = best;
  });
  out.forEach((s, i) => { s.cut = kindOf(i).kind; });
  return out;
}
/* Soi từng khung quanh điểm vào và điểm ra (đo thật bằng video), chọn độ lệch tốt nhất. win: [{d, change, sharp}] cùng danh sách độ lệch d. */
export function pickFine(inside, outside, kin, kout) {
  const n = Math.min(inside.length, outside.length);
  if (n < 3) return 0;
  const norm = l => { const m = Math.max(0.012, ...l.map(x => x.change)), s = Math.max(1, ...l.map(x => x.sharp)); return l.map(x => ({ m: x.change / m, crisp: x.sharp / s })); }, a = norm(inside), b = norm(outside);
  let best = 0, top = -Infinity;
  for (let i = 1; i < n - 1; i++) {
    const f = (l, face) => ({ p: l[i - 1].m, m: l[i].m, n: l[i + 1].m, crisp: l[i].crisp, face }), v = edgeScore("in", kin, f(a)) + edgeScore("out", kout, f(b)) - 0.6 * Math.abs(inside[i].d);
    if (v > top + 1e-9) { top = v; best = inside[i].d; }
  }
  return best;
}

/* ---------- Nhạc ---------- */
/* Mỗi phách: độ to và độ nhấn. lift: phách nhạc vỡ ra mạnh nhất. bar: phách đầu ô nhịp. */
export function musicMap(x, rate, { bpm, phase, beats = null }) {
  if (!bpm) return null;
  const period = beats?.length > 4 ? (beats.at(-1) - beats[0]) / (beats.length - 1) : 60 / bpm, count = beats?.length > 4 ? beats.length - 1 : Math.floor((x.length / rate - phase) / period), rms = (from, to) => { let e = 0, n = 0; for (let i = Math.max(0, Math.floor(from * rate)); i < Math.min(x.length, to * rate); i += 4, n++) e += x[i] * x[i]; return n ? Math.sqrt(e / n) : 0; };
  if (count < 4) return null;
  const loud = [], accent = [];
  for (let k = 0; k < count; k++) { const t = beats?.[k] ?? phase + k * period; loud.push(rms(t, beats?.[k + 1] ?? t + period)); accent.push(Math.max(0, rms(t - 0.02, t + 0.12) - rms(t - 0.14, t - 0.02))); }
  const scale = l => { const hi = Math.max(...l), lo = Math.min(...l); return hi - lo < hi * 0.12 ? l.map(() => 0.5) : l.map(v => (v - lo) / (hi - lo)); }, L = scale(loud), A = scale(accent);
  const mean = (l, a, b) => { const s = l.slice(Math.max(0, a), b); return s.length ? s.reduce((p, v) => p + v, 0) / s.length : 0; };
  let lift = -1, swell = 0.18;
  for (let k = 4; k < count - 3; k++) { const v = mean(L, k, k + 8) - mean(L, k - 8, k) + 0.12 * A[k] + 0.1 * (L[k] - L[k - 1]); if (v > swell) { swell = v; lift = k; } }
  const sums = [0, 1, 2, 3].map(p => A.reduce((s, v, k) => s + (k % 4 === p ? v : 0), 0)), bar = lift >= 0 ? lift % 4 : sums.indexOf(Math.max(...sums));
  return { period, phase, loud: L.map(v => Math.round(v * 100) / 100), accent: A.map(v => Math.round(v * 100) / 100), lift, bar, ...(beats?.length > 4 && { beats }), peak: peakOf(L, lift) };
}
/* Phách mở đầu đoạn cao trào: chỗ nhạc vỡ ra, không có thì tám phách to nhất. */
function peakOf(L, lift) {
  if (lift >= 0 || L.length < 9) return lift;
  let best = 0, top = -1;
  for (let k = 0; k + 8 <= L.length; k++) { let s = 0; for (let i = k; i < k + 8; i++) s += L[i]; if (s > top + 0.05) { top = s; best = k; } }
  return best;
}
/* Bài dài hơn video: lấy đoạn có cao trào, đặt cao trào ở khoảng hai phần ba. */
export function songStart(map, seconds) {
  const n = Math.floor(seconds / map.period), last = Math.max(0, map.loud.length - n);
  if (map.lift < 0) {
    /* Không có chỗ vỡ ra rõ: lấy khúc đầy đặn nhất, mở ở đầu ô nhịp. */
    let best = Math.min(last, map.bar), top = -1;
    for (let k = map.bar; k <= last; k += 4) { let s = 0; for (let i = k; i < k + n; i++) s += map.loud[i] || 0; if (s > top * 1.04 + 1e-6) { top = s; best = k; } }
    return best;
  }
  const s = map.lift - Math.round(n * 0.64 / 4) * 4;
  return clamp(s, 0, last);
}
/* Khung cảnh theo nhạc: nhạc êm giữ lâu, nhạc dâng cắt dồn, ưu tiên phách nhấn và đầu câu, không cắt mọi phách. */
export function musicScenes({ map, from = 0, seconds, shot, arc, roles, soft = [], want = null, breath = 1 }) {
  const { period: p, loud, accent, lift, bar } = map, total = Math.min(Math.floor(seconds / p + 1e-6), loud.length - from), out = [], lo = Math.min(shot[0] * breath, seconds / 5), hi = Math.max(lo * 1.4, Math.min(shot[1] * breath, seconds / 3)), peak = lift - from, same = (n, s) => Math.abs(n * p - s.duration) < 0.01;
  const feel = b => { const l = loud.slice(from + b, from + b + 4), q = b / Math.max(1, total) * (arc.length - 1), i = Math.min(arc.length - 2, Math.floor(q)); return clamp(0.7 * l.reduce((s, v) => s + v, 0) / Math.max(1, l.length) + 0.3 * (arc[i] + (arc[i + 1] - arc[i]) * (q - i)), 0, 1); };
  for (let b = 0, i = 0; b < total - 1e-6 && i < 200; i++) {
    const e = feel(Math.floor(b)), coming = peak > b && peak <= total;
    let d = hi * (lo / hi) ** e * wave(i), best = null;
    /* Người xem quyết định ở lại trong ba giây đầu, nên cảnh mở không giữ quá lâu. */
    if (!i) d = Math.min(d, 2.4);
    /* Nín lại ngay trước cao trào để lúc nhạc vỡ ra có lực. */
    if (coming && (peak - b) * p <= hi * 1.3) d = Math.max(d, Math.min(hi * 1.3, (peak - b) * p));
    for (let n = e > 0.85 && lo < p * 0.75 && Number.isInteger(b) ? 0.5 : 1 - (b % 1); n <= Math.max(1, hi * 1.6 / p) + 1; n += n === 0.5 && Number.isInteger(b) ? 0.5 : 1) {
      const to = b + n, k = from + Math.round(to);
      if (to > total + 1e-6) break;
      const whole = Number.isInteger(to);
      let v = -1.5 * Math.abs(Math.log2(n * p / d)) + (whole ? 0.5 * (accent[k] || 0) + (((k - bar) % 4 + 4) % 4 === 0 ? 0.3 : 0) + (((k - bar) % 16 + 16) % 16 === 0 ? 0.25 : 0) : -0.2) - (whole && (loud[k] ?? 1) < 0.12 ? 0.4 : 0);
      if (coming) v += Math.abs(to - peak) < 0.01 ? (n * p <= hi * 1.35 ? 4 : -3) : to > peak ? -6 : 0;
      if (coming && to < peak && (peak - to) * p < lo) v -= 3;
      /* Ba cảnh dài bằng nhau liên tiếp nghe như máy đếm nhịp. */
      if (i > 1 && same(n, out.at(-1)) && same(n, out.at(-2))) v -= 1.2;
      if (total - to > 0 && (total - to) * p < lo) v -= 3;
      if (!best || v > best.v) best = { v, n };
    }
    const n = best ? best.n : total - b, start = b * p, step = Math.min(4, Math.floor(b / total * 5)), role = roles[step], isLift = peak > 0 && Math.abs(b - peak) < 0.01, turn = out.length && role !== out.at(-1).role;
    out.push({ start, duration: n * p, fx: n * p >= 1.8 && i % 2 === 0 ? (i % 4 ? "out" : "zoom") : "none", motion: 0.15 + 0.75 * e, energy: isLift ? 1 : Math.min(0.96, e), role, ...(want && { want: want[step] }), ...(isLift && { lift: true }), transition: turn && soft.length && !isLift && n * p > 1.2 ? soft[out.length % soft.length] : "none" });
    b += n;
  }
  /* Cảnh cuối đủ dài để cảm xúc đọng lại. */
  while (out.length > 4 && out.at(-1).duration < Math.min(2, hi * 0.55) && !out.at(-2).lift && !out.at(-1).lift) { const tail = out.pop(); out.at(-1).duration += tail.duration; }
  if (out.length > 1) { out.at(-1).role = roles[4]; if (want) out.at(-1).want = want[4]; }
  return out;
}
