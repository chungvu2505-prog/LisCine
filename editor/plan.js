/* Xếp các đoạn video của người dùng theo nhịp mẫu. Hàm thuần, chạy thử được bằng Node. */
export const MAX_SECONDS = 90, MIN_SLOT = 0.3;
export const TRANSITIONS = { none: "Cắt thẳng", dissolve: "Chồng mờ", black: "Qua màu đen", flash: "Chớp sáng", zoom: "Phóng vào", slide: "Trượt ngang" };
export const EFFECTS = { none: "Không hiệu ứng", zoom: "Phóng chậm", out: "Thu chậm", pulse: "Giật theo nhịp", shake: "Rung máy", rgb: "Tách màu", grain: "Hạt phim" };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function transitionLength(type, slot) {
  const base = { none: 0, dissolve: 0.5, black: 0.5, flash: 0.25, zoom: 0.3, slide: 0.35 }[type] ?? 0;
  return Math.min(base, slot * 0.5);
}
/* Độ dài từng cảnh: theo mẫu, nhân với tốc độ, rồi khớp vào nửa phách gần nhất. */
export function slotDurations(scenes, { pace = 1, bpm = 0, factors = [], limit = MAX_SECONDS }) {
  const half = bpm ? 30 / bpm : 0, out = [];
  let total = 0;
  for (let i = 0; i < scenes.length; i++) {
    let d = scenes[i].duration * pace * clamp(factors[i] || 1, 0.5, 2);
    d = half ? Math.max(1, Math.round(d / half)) * half : d;
    while (d < MIN_SLOT) d += half || MIN_SLOT;
    if (total + d > limit + 1e-6) {
      const rest = half ? Math.floor((limit - total) / half + 1e-6) * half : limit - total;
      if (rest >= MIN_SLOT) out.push(rest);
      break;
    }
    out.push(d);
    total += d;
  }
  return out;
}
/* Ba thanh trượt tự động: khớp nhịp cắt (0–100), tần suất chuyển cảnh (50 = như mẫu), cường độ hiệu ứng (0–100). */
export function shapeScenes(scenes, { match = 100, rate = 50, vfx = 50, transition = "" }) {
  const avg = scenes.reduce((s, x) => s + x.duration, 0) / Math.max(1, scenes.length), kinds = {};
  const out = scenes.map(s => ({ ...s, duration: avg + (s.duration - avg) * match / 100, transition: s.transition || "none" }));
  if (transition) out.forEach(s => { if (s.transition !== "none") s.transition = transition; });
  for (const s of out) if (s.transition !== "none") kinds[s.transition] = (kinds[s.transition] || 0) + 1;
  const common = transition || Object.entries(kinds).sort((a, b) => b[1] - a[1])[0]?.[0] || "dissolve", cuts = out.slice(1);
  const soft = cuts.filter(s => s.transition !== "none"), plain = cuts.filter(s => s.transition === "none");
  const spread = (list, n) => new Set(Array.from({ length: n }, (_, i) => list[Math.floor((i + 0.5) * list.length / n)]));
  if (rate < 50) { const keep = spread(soft, Math.round(soft.length * rate / 50)); for (const s of soft) if (!keep.has(s)) s.transition = "none"; }
  else for (const s of spread(plain, Math.round(plain.length * (rate - 50) / 50))) if (s) s.transition = common;
  for (const s of out) {
    /* Chưa có AI thì ước lượng từ chuyển động của mẫu: cảnh nhanh, ngắn thì giật theo nhịp; cảnh tĩnh thì phóng chậm. */
    const guess = s.motion > 0.65 && s.duration < 1.2 ? "pulse" : s.motion < 0.25 && s.duration > 1.2 ? "zoom" : "none", type = s.fx in EFFECTS ? s.fx : guess;
    s.fx = { type: vfx > 0 ? type : "none", amount: vfx };
  }
  return out;
}
export function overlap(used, fileId, start, end) {
  let most = 0;
  for (const u of used) if (u.fileId === fileId) most = Math.max(most, Math.min(end, u.end) - Math.max(start, u.start));
  return Math.max(0, most) / Math.max(0.01, end - start);
}
const inPoint = (file, t, dur) => clamp(t - dur * 0.4, 0, Math.max(0, file.duration - dur));

/* Chấm từng khoảnh khắc cho một ô trên dòng thời gian, cao nhất đứng đầu. */
export function rankMoments(files, { dur, motion = 0.5, progress = 0.5, used = [], lastFile = null }) {
  const list = [];
  files.forEach((file, order) => {
    const place = files.length > 1 ? order / (files.length - 1) : 0.5;
    for (const m of file.moments) {
      const len = Math.min(dur, file.duration), start = inPoint(file, m.t, len), reuse = overlap(used, file.id, start, start + len);
      list.push({
        fileId: file.id, sourceIn: start, length: len,
        score: m.score - 0.3 * Math.abs(m.motion - motion) - 0.2 * Math.abs(place - progress) - (file.id === lastFile ? 0.12 : 0) - 2 * reuse - (len < dur - 0.01 ? 0.6 : 0)
      });
    }
  });
  return list.sort((a, b) => b.score - a.score);
}
/* order: gợi ý của AI theo từng ô {fileId,t}; pinned: các cảnh người dùng đã khóa theo số ô. */
export function buildPlan({ scenes, files, pace = 1, bpm = 0, order = [], factors = [], pinned = new Map(), transitions = true, mainTransition = "", limit = MAX_SECONDS }) {
  const available = files.reduce((s, f) => s + f.duration, 0), durations = slotDurations(scenes, { pace, bpm, factors, limit: Math.min(limit, available) });
  for (const slot of pinned.keys()) if (slot >= durations.length) durations[slot] = 0;
  const used = [], half = bpm ? 30 / bpm : 0, slots = [];
  const byId = new Map(files.map(f => [f.id, f]));
  for (const p of pinned.values()) used.push({ fileId: p.fileId, start: p.sourceIn, end: p.sourceIn + p.duration * (p.speed || 1) });
  let start = 0, lastFile = null;
  for (let i = 0; i < durations.length; i++) {
    const pin = pinned.get(i);
    if (!pin && !durations[i]) continue;
    let dur = pin ? pin.duration : durations[i], pick = pin;
    if (!pin) {
      const hint = order[i], file = hint && byId.get(hint.fileId);
      if (file) {
        const len = Math.min(dur, file.duration), at = inPoint(file, hint.t, len);
        if (overlap(used, file.id, at, at + len) < 0.25) pick = { fileId: file.id, sourceIn: at, length: len };
      }
      pick ||= rankMoments(files, { dur, motion: scenes[i]?.motion ?? 0.5, progress: durations.length > 1 ? i / (durations.length - 1) : 0.5, used, lastFile })[0];
      if (!pick) break;
      if (pick.length < dur - 1e-6) dur = half && pick.length >= half ? Math.floor(pick.length / half + 1e-6) * half : pick.length;
      used.push({ fileId: pick.fileId, start: pick.sourceIn, end: pick.sourceIn + dur });
    }
    const wanted = pin ? pin.transition : !slots.length || !transitions ? "none" : (scenes[i]?.transition in TRANSITIONS ? scenes[i].transition : "none");
    const type = !pin && wanted !== "none" && mainTransition ? mainTransition : wanted;
    slots.push({ slot: i, start, duration: dur, fileId: pick.fileId, sourceIn: pick.sourceIn, transition: type, fx: pin ? pin.fx : scenes[i]?.fx, reason: order[i]?.reason || "", pinned: !!pin });
    start += dur;
    lastFile = pick.fileId;
  }
  return slots;
}
