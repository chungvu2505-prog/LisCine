/* Cắt dựng cảm xúc: tìm đoạn thừa, dựng cung cảm xúc theo loại video, đặt uốn tốc độ và tiếng động. Hàm thuần.
   Thứ tự ưu tiên khi chọn cảnh theo "Quy tắc số sáu" của Walter Murch: cảm xúc 51%, câu chuyện 23%, nhịp 10%, hướng mắt 7%. */
/* Độ dài cảnh lên xuống theo sóng dài ngắn chồng nhau: cảnh kề nhau dài gần nhau, thay vì xen kẽ đều đều. */
export const wave = i => 1 + 0.2 * Math.sin(i * 0.9 + 0.6) + 0.1 * Math.sin(i * 2.03 + 1) + 0.07 * Math.sin(i * 4.1);
export const WEIGHTS = { feel: 0.51, story: 0.23, rhythm: 0.1, eye: 0.07 };
export const STYLES = {
  marketing: { label: "Video Marketing / Quảng cáo", min: 0.6, max: 2.2, target: 30, mood: "energetic", arc: [0.9, 0.55, 0.6, 0.75, 1, 0.45], order: 0.5, ramp: 55, sfx: 70, vfx: 50, rate: 50, soft: ["zoom", "slide", "flash"], roles: ["Mở đầu giữ chân", "Giới thiệu", "Chi tiết", "Cao trào", "Kết và kêu gọi"] },
  mv: { label: "MV Ca nhạc", min: 0.5, max: 3.2, target: 45, mood: "happy", arc: [0.3, 0.5, 0.9, 0.45, 1, 0.35], order: 0.4, ramp: 70, sfx: 35, vfx: 60, rate: 50, soft: ["flash", "zoom", "dissolve"], roles: ["Dạo đầu", "Kể chuyện", "Điệp khúc", "Cao trào", "Lắng lại"] },
  film: { label: "Phim / Kịch bản tự do", min: 1.8, max: 6, target: 60, mood: "cinematic", arc: [0.2, 0.35, 0.45, 0.7, 1, 0.2], order: 1, ramp: 15, sfx: 40, vfx: 10, rate: 50, soft: ["dissolve", "black"], roles: ["Thiết lập", "Mở chuyện", "Đẩy cảm xúc", "Cao trào", "Dư âm"] }
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/* Dịch chuyển của cả khung giữa hai ảnh nhỏ, để phân biệt lia máy có chủ ý với rung tay. */
export function globalShift(a, b, w, h) {
  let best = [0, 0], low = Infinity;
  for (let dy = -2; dy <= 2; dy++) for (let dx = -4; dx <= 4; dx++) {
    let sum = 0, n = 0;
    for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x++) { sum += Math.abs(a[((y + dy) * w + x + dx) * 3 + 1] - b[(y * w + x) * 3 + 1]); n++; }
    const v = sum / n + 0.0015 * (Math.abs(dx) + Math.abs(dy));
    if (v < low) { low = v; best = [dx, dy]; }
  }
  return best;
}
/* samples: {t, sharp, mean, colour, motion, dx, dy, sig}. Trả về khoảnh khắc đã chấm điểm, chỗ thừa có ghi lý do. */
export function findMoments(samples, duration) {
  if (!samples.length) return [];
  const sharp = median(samples.map(s => s.sharp)), top = Math.max(1, ...samples.map(s => s.sharp)), move = median(samples.map(s => s.motion)), step = samples.length > 1 ? samples[1].t - samples[0].t : duration;
  let still = 0;
  return samples.map((s, i) => {
    still = s.motion < 0.05 && i ? still + step : 0;
    const near = samples.slice(Math.max(0, i - 2), i + 3);
    let flips = 0;
    for (let k = 1; k < near.length; k++) if (near[k].dx * near[k - 1].dx < 0 || near[k].dy * near[k - 1].dy < 0) flips++;
    /* Cú máy có chủ ý không bị coi là rung hay là đoạn thừa, dù khung hình đổi nhiều. */
    const moving = ["left", "right", "up", "down", "in", "out"].includes(s.cam), edge = !moving && Math.min(s.t, duration - s.t) < 0.45 && duration > 2.5 && s.motion > Math.max(0.35, move * 1.8), shaky = s.cam ? s.cam === "shake" : step < 0.6 && flips >= 3;
    const bad = s.mean < 0.05 ? "quá tối" : s.mean > 0.95 ? "cháy sáng" : sharp > 3 && s.sharp < sharp * 0.42 ? "mờ, mất nét" : shaky ? "rung máy" : edge ? "đầu cuối thừa" : still > 3 ? "đứng yên kéo dài" : "";
    const prev = samples[i - 1]?.motion ?? s.motion, next = samples[i + 1]?.motion ?? s.motion, peak = s.motion > prev && s.motion >= next && s.motion > move * 1.25;
    const score = clamp(0.42 * s.sharp / top + 0.22 * Math.max(0, 1 - Math.abs(s.mean - 0.45) * 1.8) + 0.12 * Math.min(1, s.colour * 2) + 0.14 * s.motion + (peak ? 0.1 : 0), 0, 1);
    return { t: s.t, motion: s.motion, score, rise: samples[i - 1] && samples[i - 1].mean < 0.05 ? 0 : Math.max(0, s.motion - prev), dir: s.dx || 0, sig: s.sig, crisp: Math.round(clamp(s.sharp / Math.max(1, sharp), 0, 1) * 100) / 100, ...(s.pop !== undefined && { pop: Math.round(s.pop * 100) / 100 }), ...(s.vx !== undefined && { vx: Math.round(s.vx * 10) / 10, vy: Math.round(s.vy * 10) / 10, jit: Math.round(s.jit * 100) / 100 }), ...(s.steady !== undefined && { steady: Math.round(s.steady * 100) / 100, light: Math.round(s.mean * 100) / 100, ...(s.spread !== undefined && { spread: Math.round(s.spread * 100) / 100 }), ...(s.cam && { cam: s.cam, go: Math.round(s.go) }), sharp: Math.round(s.sharp * 10) / 10 }), ...(s.face && { face: s.face }), ...(peak && { peak: true }), ...(bad && { bad }) };
  });
}
/* Tổng kết phần thừa để báo cho người dùng. */
export function wasteReport(files) {
  const why = {};
  let total = 0, waste = 0;
  for (const f of files) {
    const m = f.moments || [], step = m.length ? f.duration / m.length : 0;
    total += f.duration || 0;
    for (const x of m) if (x.bad) { waste += step; why[x.bad] = (why[x.bad] || 0) + step; }
  }
  return { total, waste, why: Object.entries(why).sort((a, b) => b[1] - a[1]) };
}
export const goodSeconds = f => f.moments?.length ? f.duration * f.moments.filter(m => !m.bad).length / f.moments.length : f.duration || 0;
/* Tỷ lệ thừa trong đoạn; chạm sát mép đoạn thừa cũng bị phạt vì giữa hai lần lấy mẫu có thể còn khung hỏng. */
export function badShare(file, from, to) {
  const all = file.moments || [], pad = all.length > 1 ? (all[1].t - all[0].t) * 1.05 : 0, near = all.filter(m => m.t >= from - pad && m.t <= to + pad), bad = near.filter(m => m.bad).length;
  return bad ? 0.35 + 0.65 * bad / near.length : 0;
}
export const alike = (a, b) => !a || !b ? 1 : a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

export function arcAt(arc, p) { const x = clamp(p, 0, 1) * (arc.length - 1), i = Math.min(arc.length - 2, Math.floor(x)), f = x - i; return arc[i] * (1 - f) + arc[i + 1] * f; }
/* Không có video mẫu: tự dựng khung cảnh theo cung cảm xúc. loud: độ lớn của bài nhạc (0–1) nếu có. */
export function emotionScenes(type, target, loud = null, breath = 1, recipe = null) {
  const base = recipe ? { ...STYLES[type], min: recipe.shot[0], max: recipe.shot[1], arc: recipe.arc, roles: recipe.roles, soft: recipe.soft } : STYLES[type], ease = type === "film" && !recipe ? breath ** 0.3 : breath, most = Math.max(0.8, Math.min(base.max * ease, target / 3.5)), style = { ...base, min: Math.min(base.min * ease, most * 0.6), max: most, soft: breath > 1.3 && !recipe ? ["dissolve", "zoom"] : base.soft }, arc = loud?.length > 3 ? loud : style.arc, out = [];
  for (let at = 0, i = 0; at < target - 0.05 && i < 120; i++) {
    const p = at / target, e = clamp(arcAt(arc, p), 0, 1), left = target - at, step = Math.min(4, Math.floor(p * 5)), role = style.roles[step];
    /* Độ dài không đều đặn: xen cảnh giữ lâu và cảnh lướt, để nhịp thở như người dựng. */
    const sway = recipe ? wave(i) : [1, 0.78, 1.28, 0.88, 1.12][i % 5];
    let d = clamp(style.max * (style.min / style.max) ** e * sway, style.min, style.max * 1.25);
    if (recipe && !i) d = Math.min(d, 2.4);
    if (left - d < style.min) d = left;
    const turn = i > 0 && role !== out[i - 1].role;
    /* Hiệu ứng tiết chế: cảnh giữ lâu thì phóng hoặc thu rất chậm, chỉ cảnh cao trào mới giật theo nhịp. */
    const slow = d >= 1.5 && i % 2 === 0, fx = slow ? (i % 4 ? "out" : "zoom") : e > 0.9 && breath < 1.2 && type !== "film" && !["cinematic", "chill"].includes(recipe?.mood) ? "pulse" : "none";
    out.push({ start: at, duration: d, fx, motion: 0.15 + 0.75 * e, energy: e, role, ...(recipe && { want: recipe.want[step], carry: true }), transition: turn && style.soft.length ? style.soft[out.filter(s => s.transition !== "none").length % style.soft.length] : "none" });
    at += d;
  }
  /* Cảnh cuối phải đủ dài để cảm xúc đọng lại. */
  while (out.length > 4 && out.at(-1).duration < style.max * 0.55) { const tail = out.pop(); out.at(-1).duration += tail.duration; }
  /* Giữ lâu ngay trước cao trào rồi mới dồn: lấy bớt thời gian của các cảnh sau. */
  if (recipe && out.length > 7) {
    const c = peakIndex(out), s = out[c - 1], room = out.slice(c, -1).filter(x => x.duration > style.min * 1.25), give = Math.min(s.duration * 0.45, room.reduce((n, x) => n + x.duration - style.min, 0) * 0.5), whole = room.reduce((n, x) => n + x.duration - style.min, 0);
    if (give > 0.1) { s.duration += give; for (const x of room) x.duration -= give * (x.duration - style.min) / whole; let t = 0; for (const x of out) { x.start = t; t += x.duration; } }
  }
  if (recipe && out.length) { out.at(-1).role = recipe.roles[4]; out.at(-1).want = recipe.want[4]; }
  if (out.length > 1 && type === "film" && !recipe) out.at(-1).transition = "black";
  return out;
}
function peakIndex(list) { return list.reduce((m, s, i) => (s.energy ?? s.motion ?? 0) > (list[m].energy ?? list[m].motion ?? 0) && i > list.length * 0.3 ? i : m, Math.min(list.length - 1, Math.floor(list.length * 0.3))); }
export const climaxOf = scenes => scenes.length ? peakIndex(scenes) : 0;
/* Chọn cảnh nào được uốn tốc độ. Ưu tiên cảnh mẫu hoặc AI đã chỉ ra, rồi tới cao trào, mở đầu và cảnh nhiều chuyển động. */
export function assignRamps(scenes, amount) {
  if (!amount) return scenes.map(s => ({ ...s, ramp: "none" }));
  const climax = climaxOf(scenes), fit = i => scenes[i].duration >= 0.75;
  const rank = scenes.map((s, i) => ({ i, v: (s.ramp && s.ramp !== "none" ? 3 : 0) + (i === climax ? 2 : 0) + (i === 0 ? 0.6 : 0) + (s.motion ?? 0.5) + (scenes[i + 1]?.transition && scenes[i + 1].transition !== "none" ? 0.5 : 0) })).filter(x => fit(x.i) && !["off", "slow"].includes(scenes[x.i].ramp)).sort((a, b) => b.v - a.v);
  const chosen = new Set(rank.slice(0, Math.max(1, Math.round(scenes.length * amount / 100 * 0.75))).map(x => x.i));
  return scenes.map((s, i) => ({ ...s, ramp: s.ramp === "slow" ? "slow" : !chosen.has(i) ? "none" : s.ramp && s.ramp !== "none" ? s.ramp : i === climax ? "hero" : i === 0 ? "in" : scenes[i + 1]?.transition && scenes[i + 1].transition !== "none" ? "out" : s.duration > 2.4 ? "bullet" : i % 2 ? "hero" : "in" }));
}
/* Nhận ra cảnh mẫu có uốn tốc độ từ mức chuyển động ở đầu, giữa, cuối cảnh. */
export function guessRamp([a, b, c]) {
  const hi = Math.max(a, b, c), lo = Math.max(0.02, Math.min(a, b, c));
  if (hi < 0.35 || hi / lo < 2.6) return "none";
  return b < a * 0.5 && b < c * 0.5 ? "hero" : a > c * 2 ? "in" : c > a * 2 ? "out" : "none";
}
/* Đặt tiếng động: {kind, at, length, rank}. Phim thì tiết chế, quảng cáo và MV thì rõ hơn. */
export function planSfx(slots, texts, { type, amount, climax, lengths }) {
  if (!amount) return [];
  const want = [], add = (kind, at, rank) => { const length = lengths[kind]; if (length) want.push({ kind, at: Math.max(0, at), length, rank }); };
  slots.forEach((s, i) => {
    if (s.sfx && s.sfx !== "none") add(s.sfx, s.sfx === "riser" ? s.start - lengths.riser : s.start, 3);
    if (i === climax && i) { add("riser", s.start - lengths.riser, 2.6); add(type === "film" ? "boom" : "impact", s.start, 2.8); }
    if (["slide", "zoom", "whip"].includes(s.transition)) add("whoosh", s.start - lengths.whoosh * 0.5, 2.2);
    if (s.transition === "flash") add(type === "film" ? "boom" : "impact", s.start, 2);
    if (["hero", "bullet"].includes(s.ramp?.type)) { add("whoosh", s.start - 0.05, 1.9); add("sub", s.start + s.duration * 0.36, 1.5); }
    if (s.ramp?.type === "in") add("whoosh", s.start - 0.05, 1.8);
    if (s.ramp?.type === "out") add("whoosh", s.start + s.duration - lengths.whoosh * 0.7, 1.8);
  });
  if (type !== "film") for (const t of texts) add("pop", t.start, 1.4); else for (const t of texts.slice(0, 1)) add("shimmer", t.start, 1.2);
  want.sort((a, b) => b.rank - a.rank);
  const kept = [];
  for (const w of want.slice(0, Math.max(1, Math.round(want.length * amount / 100)))) if (kept.every(k => w.at >= k.at + k.length || w.at + w.length <= k.at)) kept.push(w);
  return kept.sort((a, b) => a.at - b.at);
}
