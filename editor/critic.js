/* Giám khảo: chấm một bản dựng theo trọng số của bộ luật đang dùng, trừ điểm khi phạm luật, dựng nhiều bản rồi chọn bản cao điểm nhất. Hàm thuần.
   Sáu tiêu chí theo Quy tắc số sáu của Murch; trọng số lấy từ rules.js nên người dùng đổi được. */
import { alike } from "./story.js";
import { join, joinCam, STEP } from "./director.js";
import { feats } from "./learn.js";
import { CINEMA, audit } from "./rules.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0, EPS = 1e-6;
export const CRITERIA = {
  emotion: ["Cảm xúc", "emotion", "hình đắt được dùng đủ lâu, mở đầu có chuyện ngay, người xem còn muốn ở lại"], story: ["Câu chuyện", "story_progression", "mỗi phần có đúng loại cảnh nó cần, và hình mạnh dần đúng chỗ"], rhythm: ["Nhịp", "rhythm", "cảnh dài ngắn xen nhau, chỗ dồn thì ngắn"],
  eye: ["Hướng mắt", "eye_trace", "mắt người xem không phải nhảy xa qua nhát cắt"], plane: ["Bố cục 2D", "plane_2d", "hướng nhìn và hướng máy nối vào nhau"], space: ["Không gian 3D", "space_3d", "cỡ cảnh đổi đủ rõ giữa hai cảnh"]
};
const wowOf = v => v ? v.top.wow ?? v.top.score ?? 0.5 : 0.4, sound = v => v ? v.moving ? 0.6 + 0.4 * v.steady : v.steady : 0.7;
const spread = l => { const m = mean(l); return m ? Math.sqrt(mean(l.map(x => (x - m) ** 2))) / m : 0; };
function alongside(a, b) { const x = mean(a), y = mean(b), d = Math.sqrt(a.reduce((s, v) => s + (v - x) ** 2, 0) * b.reduce((s, v) => s + (v - y) ** 2, 0)); return d > EPS ? a.reduce((s, v, i) => s + (v - x) * (b[i] - y), 0) / d : 0; }
/* Đường giữ người xem. Mỗi 0,1 giây: sức hút I = (hình đắt, chuyển động, độ sạch, độ mới) × độ chán khi cảnh ở lại quá lâu.
   Tỷ lệ rời đi h = 0,008 + 0,09·(1 − I), gấp đôi trong 3 giây đầu. Còn lại R(t) = exp(−Σ h·dt). Đây là ước lượng để so các bản với nhau, không phải số đo người xem thật. */
export function holdCurve(plan, { patience = 2.4 } = {}) {
  const curve = [], pull = plan.map(() => []);
  let left = 0, t = 0;
  plan.forEach((s, i) => {
    const v = s.see, near = plan.slice(Math.max(0, i - 4), i).map(p => p.see?.sig && v?.sig ? clamp(alike(p.see.sig, v.sig) / 0.12, 0, 1) : 0.7), fresh = near.length ? Math.min(...near) : 1, base = clamp(0.5 * Math.min(1, wowOf(v) * 1.5) + 0.18 * Math.min(1, v?.motion ?? 0.3) + 0.14 * sound(v) * (v?.crisp ?? 1) + 0.18 * fresh, 0, 1);
    /* Mặt người và cú máy đang đi thì xem được lâu hơn hình tĩnh. */
    const ready = patience * (1 + 0.4 * (v?.face || 0) + 0.5 * (v?.moving ? 1 : 0) + 0.3 * Math.min(1, (v?.gaze || 0) * 2));
    for (let a = 0; a < s.duration - EPS; a += 0.1) { const tired = a < ready ? 1 : Math.exp(-(a - ready) / ready), I = base * tired; left += (0.008 + 0.09 * (1 - I)) * (t < 3 ? 2 : 1) * 0.1; pull[i].push(I); if (Math.round(t * 10) % 5 === 0) curve.push(Math.round(Math.exp(-left) * 1000) / 1000); t += 0.1; }
  });
  return { curve, end: Math.exp(-left), pull: pull.map(mean) };
}
/* Đoạn này đúng thứ phần kịch bản đó cần tới đâu: trung bình có trọng số của các đặc trưng được yêu cầu. */
const seenFeats = new WeakMap(), featsOf = v => { if (!seenFeats.has(v)) seenFeats.set(v, feats(v)); return seenFeats.get(v); };
export function fits(v, want) { const list = Object.entries(want || {}).filter(([, w]) => w > 0); if (!v || !list.length) return 0.6; const f = featsOf(v), all = list.reduce((s, [, w]) => s + w, 0); return clamp(list.reduce((s, [k, w]) => s + w * (f[k] ?? 0), 0) / all * 1.15, 0, 1); }
/* plan: [{start, duration, see, role, fileId}], energyOf(s): mức năng lượng kịch bản muốn ở cảnh đó. */
export function judge(plan, { energyOf = s => s.energy ?? 0.5, wantOf = s => s.want, best = 0.6, patience = 2.4, energetic = false, weights = {}, cuts = {}, rules = CINEMA, durations = null, heard = false } = {}) {
  const n = plan.length, total = plan.reduce((s, x) => s + x.duration, 0) || 1, wow = plan.map(s => clamp(wowOf(s.see) / Math.max(0.2, best), 0, 1)), energy = plan.map(energyOf), len = plan.map(s => s.duration), hold = holdCurve(plan, { patience });
  let at = 0;
  const open = plan.flatMap((s, i) => { const time = Math.max(0, Math.min(3, at + s.duration) - at); at += s.duration; return time > 0.05 ? [{ time, i }] : []; }), openTime = open.reduce((s, o) => s + o.time, 0) || 1, force = i => { const v = plan[i].see; return clamp(0.55 * wow[i] + 0.2 * Math.min(1, v?.open ?? 1, (v?.worst ?? 1) * 1.6) + 0.25 * Math.max(Math.min(1, (v?.gaze || 0) * 2.5), v?.peak ? 1 : 0, v?.moving ? 0.8 : 0, 0.7 * (v?.motion || 0)), 0, 1); };
  /* Khung đầu tiên quan trọng nhất, nên cảnh 1 được tính gấp đôi. */
  const hook = open.reduce((s, o) => s + force(o.i) * o.time * (o.i ? 1 : 2), 0) / open.reduce((s, o) => s + o.time * (o.i ? 1 : 2), 0) * (energetic && open.length < 2 && openTime > 2.5 ? 0.85 : 1);
  /* Cảm xúc: hình đắt tính theo giây, cộng thêm việc cảnh đắt nhất rơi đúng cao trào. */
  const top = energy.reduce((m, v, i) => v > energy[m] ? i : m, 0), emotion = clamp(0.75 * wow.reduce((s, v, i) => s + v * len[i], 0) / total + 0.25 * Math.max(wow[top] || 0, 0.9 * (wow[top + 1] || 0)), 0, 1);
  const power = plan.map((s, i) => 0.55 * wow[i] + 0.25 * Math.min(1, s.see?.motion ?? 0.3) + 0.2 * clamp(1 - len[i] / (patience * 2), 0, 1)), match = mean(plan.map(s => fits(s.see, wantOf(s)))), story = clamp(0.5 * (n > 2 ? 0.5 + 0.5 * alongside(power, energy) : 0.6) + 0.5 * match, 0, 1);
  const vary = clamp(1 - Math.abs(spread(len) - 0.34) / 0.4, 0, 1), equal = len.filter((v, i) => i > 1 && Math.abs(v - len[i - 1]) < 0.05 && Math.abs(v - len[i - 2]) < 0.05).length, rhythm = clamp(0.55 * vary + 0.45 * (n > 2 ? 0.5 - 0.5 * alongside(len, energy) : 0.6) - 0.15 * equal, 0, 1);
  const pairs = plan.slice(1).map((s, i) => [plan[i].see, s.see, s, plan[i]]).filter(([a, b]) => a && b), joins = plan.slice(1).map((s, i) => plan[i].see && s.see ? clamp((join(plan[i].see, s.see, { same: plan[i].fileId === s.fileId, newBeat: plan[i].role !== s.role, weights: cuts }) + 0.2) / 0.85, 0, 1) : 0.6), over = f => pairs.length ? mean(pairs.map(f)) : 0.6;
  /* Hướng mắt: khoảng cách giữa điểm nhìn cuối cảnh trước và đầu cảnh sau. Không có mặt người thì dựa vào độ nối chung. */
  const eye = over(([a, b, s, p]) => { const x = a.eyeOut, y = b.eyeIn; return x && y ? clamp(1.1 - Math.hypot(x.x - y.x, x.y - y.y) / 0.45, 0, 1) : joins[plan.indexOf(s) - 1] ?? 0.6; });
  const plane = over(([a, b]) => { const t = Math.abs(a.turn) > 0.3 && Math.abs(b.turn) > 0.3 ? (Math.sign(a.turn) === Math.sign(b.turn) ? 0.75 : 0.4) : 0.65; return clamp(0.5 * t + 0.5 * joinCam(a.cam, b.cam) + 0.15 * (1 - Math.abs(a.light - b.light) * 2), 0, 1); });
  const space = over(([a, b]) => STEP[a.size][b.size]);
  const craft = plan.reduce((s, x) => s + (x.see ? clamp(0.5 * sound(x.see) + 0.5 * x.see.crisp - 0.8 * x.see.bad - (x.see.cam === "shake" ? 0.4 : 0), 0, 1) : 0.8) * x.duration, 0) / total;
  const files = new Set(plan.map(s => s.fileId)).size, sizes = [0, 1, 2, 3].map(k => plan.filter(s => s.see?.size === k).length / n).filter(Boolean), variety = clamp(0.6 * files / n + 0.4 * -sizes.reduce((s, p) => s + p * Math.log(p), 0) / Math.log(3), 0, 1), stay = clamp((hold.end ** (20 / Math.max(8, total)) - 0.25) / 0.4, 0, 1);
  /* Ba mặt của cảm xúc: hình chạm người xem 47%, mở đầu 27%, giữ người xem 26%. */
  const parts = { emotion: 0.47 * emotion + 0.27 * clamp(hook, 0, 1) + 0.26 * stay, story, rhythm, eye, plane, space }, w = Object.fromEntries(Object.entries(CRITERIA).map(([k, c]) => [k, rules.weights[c[1]] * (weights[k] || 1)])), whole = Object.values(w).reduce((s, v) => s + v, 0) || 1;
  for (const k in parts) parts[k] = Math.round(parts[k] * 1000) / 1000;
  const law = audit(plan, rules, { energyOf, durations, sound: heard });
  /* Hình rung, mờ hoặc lặp clip là lỗi nền, trừ thẳng vào tổng chứ không cho bù bằng tiêu chí khác. */
  const raw = Object.entries(parts).reduce((s, [k, v]) => s + v * w[k], 0) / whole - 0.12 * (1 - clamp(craft, 0, 1)) - 0.05 * (1 - variety);
  return { total: law.blocked ? -1 : clamp(raw - law.penalty, 0, 1), parts, inner: { craft, variety, hook: clamp(hook, 0, 1), hold: stay }, joins, hold, power, law };
}
/* Sửa bản dựng từng bước nhỏ: đổi chỗ hai cảnh, hoặc chuyển nửa phách từ cảnh yếu sang cảnh mạnh. Chỉ giữ thay đổi làm tổng điểm tăng.
   Độ dài toàn phim không đổi; cảnh khóa đứng yên; không cảnh nào dài hơn phần nguồn còn lại. */
export function polish(picks, lengths, score, { step = 0.25, low = 0.45, rounds = 3, swap = true } = {}) {
  let p = [...picks], l = [...lengths], best = score(p, l), moves = 0;
  const free = i => !p[i].pin, roomy = (x, d) => x.pin || !x.f?.duration || x.from + d <= x.f.duration + EPS || x.f.duration >= d;
  for (let r = 0; r < rounds; r++) {
    let better = false;
    const attempt = (np, nl) => { const v = score(np, nl); if (v > best + 0.0015) { best = v; p = np; l = nl; moves++; better = true; } };
    if (swap) for (let i = 0; i < p.length; i++) for (let j = i + 1; j < Math.min(p.length, i + 6); j++) {
      if (!free(i) || !free(j) || !roomy(p[i], l[j]) || !roomy(p[j], l[i])) continue;
      const np = [...p]; np[i] = { ...p[j], slot: p[i].slot }; np[j] = { ...p[i], slot: p[j].slot }; attempt(np, l);
    }
    if (step) for (let i = 0; i < p.length; i++) for (const j of [i - 1, i + 1, i + 2]) {
      if (j < 0 || j >= p.length || i === j || !free(i) || !free(j) || l[i] - step < low - EPS || !roomy(p[j], l[j] + step)) continue;
      const nl = [...l]; nl[i] -= step; nl[j] += step; attempt(p, nl);
    }
    if (!better) break;
  }
  return { picks: p, lengths: l, score: best, moves };
}
/* Điểm mạnh nhất và chỗ yếu nhất, nói bằng lời. */
export function verdict(result, plan) {
  const rank = Object.entries(result.parts).sort((a, b) => b[1] - a[1]), weak = result.hold.pull.reduce((m, v, i, l) => v < l[m] ? i : m, 0);
  return { good: rank.slice(0, 2).map(([k]) => CRITERIA[k][0].toLowerCase()), poor: rank.at(-1)[1] < 0.6 ? CRITERIA[rank.at(-1)[0]][0].toLowerCase() : "", weak: plan.length > 2 ? { index: weak, at: plan[weak].start, pull: result.hold.pull[weak] } : null };
}
/* Bản mới giống bản người dùng vừa chê tới đâu: phần thời gian dùng lại đúng hình đó ở gần đúng chỗ đó. */
export const likeness = (plan, old) => { const total = plan.reduce((s, x) => s + x.duration, 0) || 1; return plan.filter(x => old.some(o => o.fileId === x.fileId && Math.min(o.to, x.sourceIn + x.duration) - Math.max(o.from, x.sourceIn) > 0.3 * x.duration && Math.abs(o.at - x.start) < 0.15 * total)).reduce((s, x) => s + x.duration, 0) / total; };
