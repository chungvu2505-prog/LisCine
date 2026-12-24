/* Bộ luật dựng phim. Người dùng "dạy" máy bằng một tệp JSON; máy đọc tệp đó để chấm, trừ điểm, cảnh báo hoặc loại hẳn một bản dựng. Hàm thuần, trừ phần lưu ở cuối.
   Bộ có sẵn do người dùng LisCine soạn: rules/cinema_v1_anti_slop.json. */
import { alike } from "./story.js";
import { isMove } from "./analysis.js";
import { curveMean } from "./ramp.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0, vn = v => v.toFixed(1).replace(".", ",");
export const CINEMA = {
  ruleset_id: "cinema_v1_anti_slop", name: "Cinema Standard (Anti-Slop)",
  weights: { emotion: 0.51, story_progression: 0.23, rhythm: 0.1, eye_trace: 0.07, plane_2d: 0.05, space_3d: 0.04 },
  constraints: { require_new_info_per_cut: true, preserve_dramatic_pauses_sec: [0.35, 1.2], prefer_j_l_cuts: true, forbid_periodic_autocut: true, min_angle_or_scale_delta_deg: 30, axis_180_policy: "warn_unless_motivated", hook_requires_payoff: true, teleprompter_tags: ["BEAT", "EMPHASIS", "LOWER", "HOLD_EYE"] },
  hard_gates: { reject_ungrounded_timestamps: true, max_consecutive_talking_head_sec: 25 }
};
export const TAGS = { BEAT: "nghỉ một nhịp", EMPHASIS: "nhấn chữ ngay sau", LOWER: "hạ giọng", HOLD_EYE: "giữ mắt vào ống kính" }, AXIS = ["off", "warn_unless_motivated", "forbid"];
/* Tên luật để hiện cho người dùng. */
export const RULE_NAMES = { new_info: "Mỗi nhát cắt có thông tin mới", pause: "Giữ khoảng lặng", jl: "Tiếng đi trước hoặc sau hình (J/L)", periodic: "Không cắt đều như máy", scale: "Đổi góc hoặc cỡ cảnh đủ rõ", axis: "Trục 180 độ", payoff: "Mở đầu phải có hồi đáp", talking: "Người nói liền mạch", source: "Mốc giờ có thật" };
const flag = (v, d) => typeof v === "boolean" ? v : d, num = (v, lo, hi, d) => typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : d;
/* Đọc bộ luật từ ngoài: chỉ nhận trường biết dùng, và nói rõ trường nào chưa hiểu. Trả về null nếu không phải bộ luật. */
export function cleanRules(raw) {
  if (!raw || typeof raw !== "object" || !raw.weights || typeof raw.weights !== "object") return null;
  const w = Object.fromEntries(Object.keys(CINEMA.weights).map(k => [k, num(raw.weights[k], 0, 1000, 0)])), sum = Object.values(w).reduce((s, v) => s + v, 0);
  if (!(sum > 0)) return null;
  const c = raw.constraints || {}, g = raw.hard_gates || {}, d = CINEMA.constraints, pause = Array.isArray(c.preserve_dramatic_pauses_sec) ? c.preserve_dramatic_pauses_sec : [0, 0], lo = num(pause[0], 0, 5, 0), unknown = [...(Array.isArray(raw.unknown) ? raw.unknown : []), ...Object.keys(raw.weights).filter(k => !(k in w)), ...Object.keys(c).filter(k => !(k in d)), ...Object.keys(g).filter(k => !(k in CINEMA.hard_gates)), ...Object.keys(raw).filter(k => !["ruleset_id", "name", "weights", "constraints", "hard_gates", "unknown", "$schema", "version", "description"].includes(k))].map(k => String(k).slice(0, 60)).slice(0, 20);
  return {
    ruleset_id: String(raw.ruleset_id || "").replace(/[^\w-]/g, "").slice(0, 60) || "luat_" + Math.random().toString(36).slice(2, 8), name: String(raw.name || raw.ruleset_id || "Bộ luật của tôi").replace(/\s+/g, " ").slice(0, 60),
    weights: Object.fromEntries(Object.entries(w).map(([k, v]) => [k, Math.round(v / sum * 10000) / 10000])),
    constraints: { require_new_info_per_cut: flag(c.require_new_info_per_cut, false), preserve_dramatic_pauses_sec: [lo, Math.max(lo, num(pause[1], 0, 10, lo))], prefer_j_l_cuts: flag(c.prefer_j_l_cuts, false), forbid_periodic_autocut: flag(c.forbid_periodic_autocut, false), min_angle_or_scale_delta_deg: num(c.min_angle_or_scale_delta_deg, 0, 90, 0), axis_180_policy: AXIS.includes(c.axis_180_policy) ? c.axis_180_policy : "off", hook_requires_payoff: flag(c.hook_requires_payoff, false), teleprompter_tags: (Array.isArray(c.teleprompter_tags) ? c.teleprompter_tags : []).filter(t => Object.hasOwn(TAGS, t)) },
    /* Mốc giờ bịa luôn bị loại, bộ luật không tắt được điều này. */
    hard_gates: { reject_ungrounded_timestamps: true, max_consecutive_talking_head_sec: num(g.max_consecutive_talking_head_sec, 0, 600, 0) }, ...(unknown.length && { unknown })
  };
}

/* ---------- Soi một bản dựng ---------- */
const near = (a, b) => a?.last && b?.sig ? alike(a.last, b.sig) : 1;
/* Hai cảnh liền nhau có đưa ra điều gì mới: chủ thể, cỡ cảnh, bối cảnh, hay loại khoảnh khắc. */
export const newInfo = (a, b) => !a || !b || near(a, b) >= 0.06 || a.size !== b.size || a.face > 0.4 !== b.face > 0.4 || !!b.peak && !a.peak;
/* Quy tắc 30 độ. Máy không đo được góc quay từ hình, nên dùng thay đổi cỡ chủ thể và bố cục làm thước đo: 30 độ ứng với chủ thể to nhỏ hơn 1,3 lần, hoặc bố cục đổi rõ. */
export function scaleDelta(a, b) { const s = a.head && b.head ? Math.max(a.head / b.head, b.head / a.head) - 1 : Math.abs(a.size - b.size) * 0.5; return Math.min(90, 100 * Math.max(s, (near(a, b) - 0.02) * 4, Math.abs(a.size - b.size) * 0.35)); }
const talking = v => v && v.face > 0.6 && v.size > 0 && v.size < 3 && !v.moving && v.motion < 0.6;
/* plan: [{start, duration, sourceIn, ramp, role, fileId, see}]. durations: độ dài từng tệp nguồn. energyOf: năng lượng kịch bản muốn. */
export function audit(plan, rules = CINEMA, { energyOf = s => s.energy ?? 0.5, durations = null, sound = false } = {}) {
  const c = rules.constraints, notes = [], n = plan.length, len = plan.map(s => s.duration), add = (rule, index, text, cost = 0) => notes.push({ rule, at: Math.round((plan[index]?.start || 0) * 100) / 100, index, text, cost });
  let blocked = "";
  for (let i = 1; i < n; i++) {
    const a = plan[i - 1].see, b = plan[i].see;
    if (!a || !b) continue;
    const same = plan[i].fileId === plan[i - 1].fileId || a.face > 0.4 && b.face > 0.4 && near(a, b) < 0.12;
    if (c.require_new_info_per_cut && !newInfo(a, b)) add("new_info", i, `cảnh ${i + 1} gần như lặp lại cảnh ${i}`, 0.03);
    else if (c.min_angle_or_scale_delta_deg && same && scaleDelta(a, b) < c.min_angle_or_scale_delta_deg) add("scale", i, `cảnh ${i} và ${i + 1} cùng chủ thể mà khung gần giống nhau, dễ thấy giật`, 0.02);
    if (c.axis_180_policy !== "off") {
      const faces = a.face > 0.4 && b.face > 0.4 && Math.abs(a.turn || 0) > 0.3 && Math.abs(b.turn || 0) > 0.3 && Math.sign(a.turn) !== Math.sign(b.turn) && near(a, b) < 0.16, cams = isMove(a.cam) && isMove(b.cam) && { left: "right", right: "left" }[a.cam] === b.cam;
      /* Có lý do: sang phần mới, hoặc cảnh sau là phản ứng nhìn thẳng ống kính. */
      if ((faces || cams) && plan[i].role === plan[i - 1].role && !(b.gaze > 0.15)) add("axis", i, faces ? `người ở cảnh ${i} và ${i + 1} đổi hướng nhìn đột ngột` : `máy lia ngược chiều giữa cảnh ${i} và ${i + 1}`, c.axis_180_policy === "forbid" ? 0.05 : 0);
    }
  }
  if (c.forbid_periodic_autocut && n > 3) {
    const m = mean(len), vary = Math.sqrt(mean(len.map(x => (x - m) ** 2))) / m, run = len.findIndex((v, i) => i > 1 && Math.abs(v - len[i - 1]) < 0.05 && Math.abs(v - len[i - 2]) < 0.05);
    if (vary < 0.15) add("periodic", 0, "các cảnh dài gần bằng nhau, nghe như máy đếm nhịp", 0.06); else if (run > 0) add("periodic", run, `ba cảnh ${run - 1}, ${run}, ${run + 1} dài bằng nhau`, 0.03);
  }
  const [lo] = c.preserve_dramatic_pauses_sec;
  if (lo > 0) for (const i of pauseSpots(plan, energyOf)) { const t = tailOf(plan[i]); if (t !== null && t < lo - 0.02) add("pause", i, `cảnh ${i + 1} cắt chỉ ${vn(Math.max(0, t))} giây sau đỉnh cảm xúc`, 0.03); }
  if (c.hook_requires_payoff && n > 3 && plan[0].see) {
    const a = plan[0], power = v => v?.top?.wow ?? v?.top?.score ?? 0, late = plan.slice(Math.ceil(n * 0.5));
    if (!late.some(s => s.see && (s.fileId === a.fileId || a.see.face > 0.4 && s.see.face > 0.4 || alike(a.see.sig, s.see.sig) < 0.075) && power(s.see) >= power(a.see) * 0.7)) add("payoff", 0, "hình mở đầu không được nhắc lại ở nửa sau", 0.05);
  }
  const most = rules.hard_gates.max_consecutive_talking_head_sec;
  let talk = 0;
  plan.forEach((s, i) => { talk = talking(s.see) ? talk + s.duration : 0; if (most && talk > most && !blocked) { blocked = "talking"; add("talking", i, `người nói liền ${vn(talk)} giây, quá mức ${most} giây`, 1); } });
  if (durations) plan.forEach((s, i) => { const d = durations.get(s.fileId); if (d === undefined || s.sourceIn < -0.01 || s.sourceIn + s.duration * curveMean(s.ramp || null) > d + 0.12) { blocked = "source"; add("source", i, `cảnh ${i + 1} lấy hình ngoài tệp nguồn`, 1); } });
  return { notes, blocked, penalty: Math.min(blocked ? 9 : 0.3, notes.reduce((s, x) => s + x.cost, 0)), jl: !c.prefer_j_l_cuts ? "off" : sound ? "on" : "music" };
}
const pauseSpots = (plan, energyOf) => { const top = plan.reduce((m, s, i) => energyOf(s) > energyOf(plan[m]) ? i : m, 0); return [...new Set([top, plan.length - 1])].filter(i => i >= 0); };
/* Bao lâu từ đỉnh hành động tới lúc cắt. null: cảnh không có đỉnh rõ. */
const tailOf = s => !s.see?.peak || s.ramp ? null : s.see.peak.t < s.sourceIn || s.see.peak.t > s.sourceIn + s.duration ? null : s.sourceIn + s.duration - s.see.peak.t;
/* Chừa khoảng lặng sau đỉnh cảm xúc: lùi điểm vào về sau, độ dài cảnh giữ nguyên nên không lệch nhạc. */
export function keepPauses(plan, rules, energyOf, durations) {
  const [lo] = rules.constraints.preserve_dramatic_pauses_sec;
  if (!(lo > 0)) return 0;
  let moved = 0;
  for (const i of pauseSpots(plan, energyOf)) {
    const s = plan[i], t = s.pinned ? null : tailOf(s);
    if (t === null || t >= lo) continue;
    const by = Math.min(lo - t, s.see.peak.t - s.sourceIn - 0.1, (durations.get(s.fileId) || 0) - s.sourceIn - s.duration);
    if (by > 0.03) { s.sourceIn += by; moved++; }
  }
  return moved;
}
/* Cắt J và L khi phim giữ tiếng gốc: hình đổi ở nhát cắt, tiếng đổi sớm hoặc muộn hơn một chút.
   Trong một phần kịch bản, tiếng cảnh sau vào trước hình (J). Sang phần mới hoặc sau nét mặt, tiếng cảnh trước nán lại (L). */
export function soundEdits(plan, durations, most = 0.4) {
  const at = plan.map(s => s.start), span = s => s.duration * curveMean(s.ramp || null), out = [];
  for (let i = 1; i < plan.length; i++) {
    const a = plan[i - 1], b = plan[i], room = Math.min(most, a.duration * 0.3, b.duration * 0.3);
    if (a.ramp || b.ramp || room < 0.12) continue;
    const early = b.role === a.role && !(a.see?.face > 0.4 && !(b.see?.face > 0.4)), shift = early ? -Math.min(room, b.sourceIn) : Math.min(room, (durations.get(a.fileId) || 0) - a.sourceIn - a.duration);
    if (Math.abs(shift) >= 0.12) at[i] += shift;
  }
  plan.forEach((s, i) => { const from = at[i], to = i + 1 < plan.length ? at[i + 1] : s.start + s.duration; out.push({ fileId: s.fileId, start: from, duration: to - from, sourceIn: Math.max(0, s.sourceIn + (from - s.start)), kind: Math.abs(from - s.start) < 0.01 ? "" : from < s.start ? "J" : "L", ramp: !!s.ramp, span: span(s) }); });
  return out;
}
/* Luật viết thành lời để gửi kèm cho AI. */
export function rulesText(rules) {
  const c = rules.constraints, w = Object.entries(rules.weights).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${{ emotion: "cảm xúc", story_progression: "câu chuyện tiến lên", rhythm: "nhịp", eye_trace: "hướng mắt", plane_2d: "bố cục hai chiều", space_3d: "không gian ba chiều" }[k]} ${Math.round(v * 100)}%`).join(", ");
  return [`Ưu tiên: ${w}`, c.require_new_info_per_cut && "mỗi nhát cắt phải cho người xem một thông tin mới, không thì đừng cắt", c.hook_requires_payoff && "điều gợi ra ở cảnh mở đầu phải được trả lời ở nửa sau", c.preserve_dramatic_pauses_sec[0] > 0 && "sau đỉnh cảm xúc phải chừa khoảng lặng", c.min_angle_or_scale_delta_deg && "hai cảnh liền nhau cùng chủ thể phải khác góc hoặc cỡ cảnh rõ rệt", c.axis_180_policy !== "off" && "không vượt trục 180 độ nếu không có lý do", c.forbid_periodic_autocut && "không cắt đều đặn"].filter(Boolean).join("; ") + ".";
}

/* ---------- Lưu trên thiết bị ---------- */
const PLACE = "liscine-rules", read = () => { try { return JSON.parse(localStorage.getItem(PLACE)) || {}; } catch { return {}; } }, write = v => { try { localStorage.setItem(PLACE, JSON.stringify(v)); return true; } catch { return false; } };
export const allRules = () => [CINEMA, ...(Array.isArray(read().mine) ? read().mine : []).map(cleanRules).filter(Boolean).filter(r => r.ruleset_id !== CINEMA.ruleset_id)];
export const activeRules = () => allRules().find(r => r.ruleset_id === read().active) || CINEMA;
export const useRules = id => write({ ...read(), active: id });
export function addRules(r) { const mine = allRules().slice(1).filter(x => x.ruleset_id !== r.ruleset_id), own = r.ruleset_id === CINEMA.ruleset_id ? { ...r, ruleset_id: r.ruleset_id + "_ban_cua_toi" } : r; return write({ mine: [...mine.filter(x => x.ruleset_id !== own.ruleset_id), own].slice(-20), active: own.ruleset_id }); }
export const dropRules = id => write({ mine: allRules().slice(1).filter(x => x.ruleset_id !== id), active: CINEMA.ruleset_id });
