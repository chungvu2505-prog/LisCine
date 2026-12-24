import { curveMean, meanRate, makeRamp, slowest } from "./ramp.js";
import { WEIGHTS, badShare, alike, assignRamps, goodSeconds } from "./story.js";
/* Xếp các đoạn video của người dùng theo nhịp mẫu. Hàm thuần, chạy thử được bằng Node. */
export const MAX_SECONDS = 90, MIN_SLOT = 0.3;
export const TRANSITIONS = { none: "Cắt thẳng", dissolve: "Chồng mờ", black: "Qua màu đen", flash: "Chớp sáng", zoom: "Phóng xuyên", slide: "Trượt ngang", blur: "Nhòe mềm", whip: "Lia máy nhanh", light: "Ánh sáng tràn" };
export const EFFECTS = { none: "Không hiệu ứng", zoom: "Phóng chậm", out: "Thu chậm", pulse: "Nhấn theo nhịp", shake: "Rung máy", rgb: "Tách màu", grain: "Hạt phim" };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function transitionLength(type, slot) {
  const base = { none: 0, dissolve: 0.8, black: 0.8, flash: 0.4, zoom: 0.6, slide: 0.6, blur: 0.7, whip: 0.45, light: 0.9 }[type] ?? 0;
  return Math.min(base, slot * 0.5);
}
/* Độ dài từng cảnh: theo mẫu, nhân với tốc độ, rồi khớp vào nửa phách gần nhất. */
export function slotDurations(scenes, { pace = 1, bpm = 0, factors = [], limit = MAX_SECONDS }) {
  const half = bpm ? 30 / bpm : 0, out = [];
  let total = 0, owed = 0;
  for (let i = 0; i < scenes.length; i++) {
    let d = scenes[i].duration * pace * clamp(factors[i] || 1, 0.5, 2);
    /* Phần làm tròn dồn sang cảnh sau, để các cảnh không bị ép thành dài bằng nhau. */
    const wish = d + (scenes[i].carry ? owed : 0);
    if (half) { const n = Math.max(1, Math.round(wish / half)) * half; owed = clamp(wish - n, -half, half); d = n; }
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
const inPoint = (file, t, dur, at = 0.4) => clamp(t - dur * at, 0, Math.max(0, file.duration - dur));
const momentAt = (file, t) => file.moments.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, file.moments[0]);

/* Chấm từng khoảnh khắc cho một ô, cao nhất đứng đầu. dur là số giây nguồn cần dùng, at là vị trí đặt đỉnh hành động. */
export function rankMoments(files, { dur, motion = 0.5, progress = 0.5, used = [], lastFile = null, last = null, order = 0.5, at = 0.4 }) {
  const list = [];
  files.forEach((file, n) => {
    const place = files.length > 1 ? n / (files.length - 1) : 0.5;
    for (const m of file.moments) {
      const len = Math.min(dur, file.duration), start = inPoint(file, m.t, len, at), reuse = overlap(used, file.id, start, start + len), feel = m.feel ?? m.score;
      const first = m.sig && last?.sig ? momentAt(file, start) : m, eye = !last || !last.dir || !first.dir ? 0.5 : Math.sign(first.dir) === Math.sign(last.dir) ? 1 : 0;
      /* Hai khung gần giống nhau đứng cạnh nhau tạo cảm giác giật hình. */
      const jump = last?.sig && first.sig && alike(last.sig, first.sig) < 0.045 ? 0.25 : 0;
      list.push({
        fileId: file.id, sourceIn: start, length: len, t: m.t,
        score: WEIGHTS.feel * feel + WEIGHTS.story * order * 2 * (1 - Math.abs(place - progress)) + WEIGHTS.rhythm * (1 - Math.abs(m.motion - motion)) * 1.6 + WEIGHTS.eye * eye + (m.peak && motion > 0.45 ? 0.06 : 0)
          - 1.1 * badShare(file, start, start + len) - jump - (file.id === lastFile ? 0.12 : 0) - 2 * reuse - (len < dur - 0.01 ? 0.6 : 0)
      });
    }
  });
  return list.sort((a, b) => b.score - a.score);
}
/* Nhích điểm vào vài khung để cắt khi hành động đang diễn ra và không dính đoạn thừa. */
export function refineIn(file, start, len, used = []) {
  let best = start, top = -Infinity;
  for (let k = -4; k <= 4; k++) {
    const s = clamp(start + k * 0.1, 0, Math.max(0, file.duration - len)), a = momentAt(file, s), b = momentAt(file, s + len);
    const v = (a.rise || 0) + 0.35 * b.motion - 2 * badShare(file, s, s + len) - 3 * overlap(used, file.id, s, s + len) - 0.03 * Math.abs(k);
    if (v > top + 1e-9) { top = v; best = s; }
  }
  return best;
}
/* order: gợi ý của AI theo từng ô {fileId,t}; pinned: các cảnh người dùng đã khóa theo số ô. */
export function buildPlan({ scenes, files, pace = 1, bpm = 0, order = [], factors = [], pinned = new Map(), transitions = true, limit = MAX_SECONDS, rampAmount = 100, story = 0.5 }) {
  const available = files.reduce((s, f) => s + goodSeconds(f), 0), durations = slotDurations(scenes, { pace, bpm, factors, limit: Math.min(limit, Math.max(MIN_SLOT, available)) });
  for (const slot of pinned.keys()) if (slot >= durations.length) durations[slot] = 0;
  const used = [], half = bpm ? 30 / bpm : 0, slots = [], byId = new Map(files.map(f => [f.id, f])), chosen = assignRamps(scenes, rampAmount);
  for (const p of pinned.values()) used.push({ fileId: p.fileId, start: p.sourceIn, end: p.sourceIn + p.duration * meanRate(p) });
  let start = 0, lastFile = null, last = null;
  for (let i = 0; i < durations.length; i++) {
    const pin = pinned.get(i), scene = scenes[i];
    if (!pin && !durations[i]) continue;
    let dur = pin ? pin.duration : durations[i], pick = pin, ramp = pin ? pin.ramp : dur >= 0.7 ? makeRamp(chosen[i]?.ramp, 45 + rampAmount * 0.6) : null;
    if (!pin) {
      const find = need => {
        const hint = order[i], file = hint && byId.get(hint.fileId), at = slowest(ramp);
        if (file) { const len = Math.min(need, file.duration), from = inPoint(file, hint.t, len, at); if (overlap(used, file.id, from, from + len) < 0.25) return { fileId: file.id, sourceIn: from, length: len }; }
        return rankMoments(files, { dur: need, motion: scene?.motion ?? 0.5, progress: durations.length > 1 ? i / (durations.length - 1) : 0.5, used, lastFile, last, order: story, at })[0];
      };
      pick = find(dur * curveMean(ramp));
      /* Không đủ nguồn để uốn thì giữ tốc độ thường, không ép cảnh lặp lại. */
      if (ramp && pick && pick.length < dur * curveMean(ramp) - 0.02) { ramp = null; pick = find(dur); }
      if (!pick) break;
      /* Hết đoạn chưa dùng đủ dài thì rút ngắn cảnh chứ không chiếu lại hình cũ. */
      for (let k = 0; k < 4 && dur > 0.6; k++) {
        const span = dur * curveMean(ramp);
        if (overlap(used, pick.fileId, pick.sourceIn, pick.sourceIn + span) < 0.12) break;
        const less = half ? Math.floor(dur * 0.75 / half) * half : dur * 0.75;
        if (less < 0.5) break;
        dur = less;
        pick = find(dur * curveMean(ramp)) || pick;
      }
      if (!ramp && pick.length < dur - 1e-6) dur = half && pick.length >= half ? Math.floor(pick.length / half + 1e-6) * half : pick.length;
      const file = byId.get(pick.fileId), span = dur * curveMean(ramp);
      if (!ramp) pick = { ...pick, sourceIn: refineIn(file, pick.sourceIn, span, used) };
      used.push({ fileId: pick.fileId, start: pick.sourceIn, end: pick.sourceIn + span });
      last = momentAt(file, pick.sourceIn + span);
    }
    const type = pin ? pin.transition : !slots.length || !transitions ? "none" : (scene?.transition in TRANSITIONS ? scene.transition : "none");
    slots.push({ slot: i, start, duration: dur, fileId: pick.fileId, sourceIn: pick.sourceIn, transition: type, fx: pin ? pin.fx : scene?.fx, ramp: ramp || null, sfx: scene?.sfx, role: scene?.role || "", reason: order[i]?.reason || "", pinned: !!pin });
    start += dur;
    lastFile = pick.fileId;
  }
  return slots;
}
