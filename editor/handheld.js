/* Dựng cho cảnh quay tay: tách "hơi tay" sống động khỏi cú giật và lúc chỉnh khung, rồi đặt điểm vào, điểm ra theo đà máy. Hàm thuần.
   Vận tốc tính bằng phần trăm bề rộng khung mỗi giây; ngưỡng rút từ 20 clip quay tay thật (gia tốc giữa 21, mức 90% là 77; độ run giữa 0,6, mức 90% là 1,7). */
import { curveMean } from "./ramp.js";
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0;
const MOVES = ["left", "right", "up", "down", "in", "out"], kept = new WeakMap();
/* Từng mốc: jolt là mức giật 0–1, fix là đang chỉnh khung, calm là khung thở nhẹ. */
export function readHand(file) {
  if (kept.has(file.moments)) return kept.get(file.moments);
  const m = file.moments, speed = x => Math.hypot(x.vx || 0, x.vy || 0), out = m.map((x, i) => {
    const a = m[Math.max(0, i - 1)], b = m[Math.min(m.length - 1, i + 1)], dt = Math.max(0.05, b.t - a.t), acc = Math.hypot((b.vx || 0) - (a.vx || 0), (b.vy || 0) - (a.vy || 0)) / dt;
    return { t: x.t, vx: x.vx || 0, vy: x.vy || 0, sp: speed(x), acc, jolt: Math.max(clamp((acc - 65) / 75), clamp(((x.jit || 0) - 1.5) / 1.5)), fix: false };
  });
  /* Chỉnh khung: đang đứng thở, máy bỗng dời một cái ngắn rồi lại đứng. Cú lia có chủ ý thì kéo dài hơn. */
  for (let i = 1; i < out.length; i++) {
    if (out[i].sp <= 14 || MOVES.includes(m[i].cam)) continue;
    let j = i;
    while (j + 1 < out.length && out[j + 1].sp > 11) j++;
    const before = out.slice(Math.max(0, i - 3), i), after = out.slice(j + 1, j + 4);
    if (out[j].t - out[i].t < 0.95 && before.length && after.length && mean(before.map(x => x.sp)) < 9 && mean(after.map(x => x.sp)) < 9) for (let k = i; k <= j; k++) out[k].fix = true;
    i = j;
  }
  for (const x of out) x.calm = clamp(1 - x.sp / 16) * (1 - x.jolt) * (x.fix ? 0.3 : 1);
  kept.set(m, out);
  return out;
}
/* Bao nhiêu phần tư liệu là quay tay: máy có hơi thở, không đứng trên chân. */
export function handShare(files) { const l = files.flatMap(f => f.moments || []).filter(m => m.vx !== undefined); return l.length ? l.filter(m => m.cam !== "still" || (m.jit || 0) > 0.25).length / l.length : 0; }
/* Đánh dấu chỗ giật và chỗ chỉnh khung là thừa. Clip nào giật gần hết thì chỉ bỏ phần nặng nhất, vẫn chừa hình để dựng. */
export function markHand(file) {
  if (!file.moments?.some(m => m.vx !== undefined)) return file;
  const h = readHand(file), good = file.moments.filter(m => !m.bad).length, hurt = file.moments.map((m, i) => ({ i, v: m.bad || m.held || m.star ? 0 : Math.max(h[i].jolt, h[i].fix ? 0.8 : 0) })).filter(x => x.v >= 0.6).sort((a, b) => b.v - a.v).slice(0, Math.floor(good * 0.45)), set = new Map(hurt.map(x => [x.i, h[x.i].fix ? "đang chỉnh khung" : "giật máy"]));
  return set.size ? { ...file, moments: file.moments.map((m, i) => set.has(i) ? { ...m, bad: set.get(i) } : m) } : file;
}
/* Chất tay của một đoạn 0–1: êm, liền đà, không giật ở giữa. */
export function handOf(file, from, len) { const l = readHand(file).filter(x => x.t >= from - 0.05 && x.t <= from + len + 0.05); return l.length ? clamp(1 - 0.7 * mean(l.map(x => x.jolt)) - 0.5 * Math.max(...l.map(x => x.jolt)) - 0.4 * mean(l.map(x => x.fix ? 1 : 0))) : 0.6; }
const around = (h, a, b) => { const l = h.filter(x => x.t >= a - 1e-6 && x.t <= b + 1e-6); return l.length ? l : [h.reduce((p, q) => Math.abs(q.t - (a + b) / 2) < Math.abs(p.t - (a + b) / 2) ? q : p, h[0])]; };
/* Đà máy ngay trước điểm ra (hoặc ngay sau điểm vào). */
const push = l => [mean(l.map(x => x.vx)), mean(l.map(x => x.vy))];
/* Hai đà nối nhau: cùng hướng hoặc cùng đứng yên thì êm, ngược hướng thì vấp. */
export function flow(a, b) {
  const p = Math.hypot(...a), q = Math.hypot(...b);
  if (p < 7 && q < 7) return 0.5;
  if (Math.min(p, q) < 5) return 0.05 - Math.max(0, Math.max(p, q) - 20) / 90;
  const same = (a[0] * b[0] + a[1] * b[1]) / (p * q);
  return 0.55 * same * (0.5 + 0.5 * Math.min(p, q) / Math.max(p, q));
}
const span = s => s.duration * curveMean(s.ramp || null);
/* Nhích từng cảnh trong clip của nó (độ dài trên phim giữ nguyên, nên vẫn đúng nhạc): tránh giật ở hai mép và ở giữa, giữ nét mặt và khoảnh khắc đắt, nối đà máy với cảnh trước. */
export function tuneHand(plan, files, { reach = 0.9 } = {}) {
  const byId = new Map(files.map(f => [f.id, f])), options = plan.map((s, i) => {
    const f = byId.get(s.fileId), len = span(s), fixed = [{ from: s.sourceIn, v: 0, a: [0, 0], b: [0, 0] }];
    if (!f || (f.moments?.length || 0) < 4 || f.moments[0].vx === undefined) return fixed;
    const h = readHand(f), other = plan.filter((o, j) => j !== i && o.fileId === s.fileId).map(o => [o.sourceIn, o.sourceIn + span(o)]), top = s.see?.top?.t, out = [];
    for (let k = s.pinned ? 0 : -Math.round(reach / 0.08); k <= (s.pinned ? 0 : Math.round(reach / 0.08)); k++) {
      const from = s.sourceIn + k * 0.08, to = from + len;
      if (k && (from < 0.02 || to > (f.duration || 0) - 0.05)) continue;
      const enter = around(h, from, from + 0.3), leave = around(h, to - 0.3, to), inside = around(h, from, to), marks = f.moments.filter(m => m.t >= from && m.t <= to);
      let v = -2.4 * Math.max(...enter.map(x => x.jolt)) - 2.2 * Math.max(...leave.map(x => x.jolt)) - 2 * mean(inside.map(x => x.jolt)) - 0.8 * mean(inside.map(x => x.fix ? 1 : 0)) - 0.25 * Math.abs(k * 0.08);
      /* Vào khi khung đã yên hoặc đang đi đều; ra ngay sau khi máy vừa lắng, trước khi tay chỉnh khung tiếp. */
      v += 0.25 * enter[0].calm + 0.3 * leave.at(-1).calm - (around(h, to, to + 0.15).some(x => x.fix) ? 0 : 0.02);
      if (marks.length) v += 0.35 * mean(marks.map(m => (m.face?.v || 0) >= 0.45 && !m.face.back ? m.face.clear ?? 1 : 0)) + 0.3 * mean(marks.map(m => Math.min(1, m.crisp ?? 1))) - 1.5 * marks.filter(m => m.bad).length / marks.length;
      if (top !== undefined && top >= s.sourceIn && top <= s.sourceIn + len && (top < from + len * 0.08 || top > to - len * 0.08)) v -= 0.7;
      for (const [a, b] of other) { const now = Math.max(0, Math.min(to, b + 0.1) - Math.max(from, a - 0.1)), was = Math.max(0, Math.min(s.sourceIn + len, b + 0.1) - Math.max(s.sourceIn, a - 0.1)); v -= 4 * Math.max(0, now - was) / len; }
      out.push({ from, v, a: push(enter), b: push(leave), jolt: Math.max(...enter.map(x => x.jolt), ...leave.map(x => x.jolt)) });
    }
    return out.length ? out : fixed;
  });
  /* Chọn cho cả chuỗi một lượt (quy hoạch động), vì điểm ra của cảnh này quyết định điểm vào của cảnh sau. */
  let rows = options[0]?.map(o => ({ s: o.v, back: -1 })) || [];
  const all = [rows];
  for (let i = 1; i < plan.length; i++) all.push(rows = options[i].map(o => { let s = -Infinity, back = 0; options[i - 1].forEach((p, k) => { const v = all[i - 1][k].s + 0.6 * flow(p.b, o.a); if (v > s) { s = v; back = k; } }); return { s: s + o.v, back }; }));
  const out = plan.map(s => ({ ...s }));
  let k = rows.reduce((b, r, i) => r.s > rows[b].s ? i : b, 0), moved = 0, joined = 0;
  for (let i = plan.length - 1; i >= 0; i--) { const o = options[i][k]; if (Math.abs(o.from - plan[i].sourceIn) > 0.03) moved++; if (i) { const p = options[i - 1][all[i][k].back]; if (Math.hypot(...p.b) >= 7 && flow(p.b, o.a) > 0.2) joined++; } out[i].sourceIn = o.from; k = all[i][k].back; }
  return { plan: out, moved, joined };
}
/* Nhịp cho quay tay: giữ cảnh lâu hơn một chút, cắt lúc thở, lúc ánh mắt và nét mặt đổi. */
export const HAND_CUTS = { breath: 1.35, gaze: 1.25, react: 1.25, action: 1.1, match: 0.95, contrast: 0.6 }, HAND_BREATH = 1.12;
export const handWeights = w => Object.fromEntries(Object.keys(HAND_CUTS).map(k => [k, (w[k] ?? 1) * HAND_CUTS[k]]));
/* Nét mặt và khoảnh khắc lắng thì giữ hơi tay cho gần người xem; cảnh còn lại làm êm theo mức đề xuất. */
export const handLevel = see => (see?.face || 0) > 0.35 || (see?.motion ?? 1) < 0.3 ? "hand" : "mid";
