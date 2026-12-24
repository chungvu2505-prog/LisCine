/* Chia mỗi clip thành các đoạn có nghĩa, xếp vào GIỮ, ĐẮT hay BỎ, kèm độ chắc và lý do. Hàm thuần.
   P(giữ) = σ((q − θ)/0,05), q là chất lượng trung bình của đoạn, θ là ngưỡng của chính clip đó.
   P(đắt | giữ) = σ((w − θw)/0,04), w là sức hút cao nhất trong đoạn, θw là mức 93% của toàn bộ tư liệu.
   P(giữ) < 0,5 thì BỎ; còn lại P(đắt) ≥ 0,5 thì ĐẮT, không thì GIỮ. Độ chắc là mắt xích yếu nhất: BỎ = 1 − P(giữ); ĐẮT và GIỮ = min(P(giữ), khả năng của nhãn đó). */
import { quality } from "./best.js";
import { look, describeShot } from "./director.js";
import { lean } from "./learn.js";
import { isMove } from "./analysis.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0, median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, sigmoid = x => 1 / (1 + Math.exp(-clamp(x, -30, 30))), r2 = v => Math.round(v * 100) / 100;
export const LABELS = { KEEP: "Giữ", HIGHLIGHT: "Đắt", CUT: "Bỏ" };
const KIND = { gaze: "nhìn vào ống kính", face: "nét mặt rõ", reveal: "nhân vật vừa lộ diện", action: "đúng đỉnh hành động", beauty: "vật nổi bật", calm: "khoảng lặng đẹp" };
const inside = (m, p) => m.t >= p.from - 1e-6 && m.t < p.to - 1e-6;
/* Người dùng đã chấm đoạn nào thì mọi bước sau phải theo. */
export const applyMarks = (moments, marks) => marks?.length ? moments.map(m => { const k = marks.find(p => inside(m, p)); if (!k) return m; const { bad, ...rest } = m; return k.label === "CUT" ? { ...rest, bad: "bạn chọn bỏ" } : { ...rest, held: true, ...(k.label === "HIGHLIGHT" && { star: true }) }; }) : moments;
/* Đưa đoạn người dùng giữ vào danh sách đoạn đẹp, kể cả khi máy đã loại. */
export function honour(found, files) {
  for (const f of found) { const held = files.find(x => x.id === f.id)?.marks?.filter(p => p.label !== "CUT") || []; for (const p of held) { f.parts = f.parts.filter(q => q.to <= p.from || q.from >= p.to || q.from < p.from || q.to > p.to); if (!f.parts.some(q => q.from <= p.from + 0.05 && q.to >= p.to - 0.05)) f.parts.push({ from: p.from, to: p.to, q: 1 }); delete f.dropped; } f.parts.sort((a, b) => a.from - b.from); }
  return found;
}
/* files đã qua describe(), found từ bestParts(). */
export function classify(files, found = [], { taste = null } = {}) {
  const wows = files.flatMap(f => f.moments.filter(m => !m.bad).map(m => m.wow ?? m.score)).sort((a, b) => a - b), high = wows[Math.floor(wows.length * 0.93)] ?? 0.6;
  return files.map(f => {
    const m = f.moments, best = found.find(x => x.id === f.id), end = f.duration;
    if (m.length < 4) return { id: f.id, segments: [{ id: "", from: 0, to: r2(end), label: "KEEP", confidence: 0.5, reasons: ["ảnh tĩnh hoặc clip rất ngắn"], score: 0.5, by: "ai" }] };
    const step = median(m.slice(1).map((x, i) => x.t - m[i].t)) || 0.2, q = m.map(quality), line = Math.max(Math.max(...q) * 0.8, median(q.filter(Boolean)) * 0.97) || 0.5, kept = x => best ? best.parts.some(p => x.t >= p.from && x.t <= p.to) : !x.bad;
    /* Ranh giới: chất lượng đổi trạng thái, máy bắt đầu hay dừng một cú máy, hoặc đoạn đã dài 6 giây. */
    const sort = x => x.bad ? "x" : (kept(x) ? "k" : "o") + (isMove(x.cam) ? x.cam : ""), runs = [];
    m.forEach((x, i) => { const s = sort(x), last = runs.at(-1); if (last && last.s === s && m[i].t - m[last.a].t < 6) last.b = i; else runs.push({ s, a: i, b: i }); });
    /* Mẩu dưới 0,6 giây nhập vào đoạn bên cạnh cùng trạng thái giữ hoặc bỏ; không có thì nhập vào đoạn dài hơn. */
    for (let i = 0; i < runs.length && runs.length > 1;) {
      const r = runs[i];
      if ((r.b - r.a + 1) * step >= 0.6) { i++; continue; }
      const near = [runs[i - 1], runs[i + 1]].filter(Boolean), to = near.find(n => n.s[0] === r.s[0]) || near.reduce((a, b) => b.b - b.a > a.b - a.a ? b : a);
      to.a = Math.min(to.a, r.a); to.b = Math.max(to.b, r.b); runs.splice(i, 1); i = Math.max(0, i - 1);
    }
    /* Đoạn người dùng đã chấm giữ nguyên ranh giới của họ. */
    let cuts = runs.map((r, i) => ({ from: i ? (m[r.a - 1].t + m[r.a].t) / 2 : 0, to: i < runs.length - 1 ? (m[r.b].t + m[r.b + 1].t) / 2 : end }));
    for (const p of f.marks || []) cuts = [...cuts.flatMap(c => c.to <= p.from || c.from >= p.to ? [c] : [{ from: c.from, to: p.from }, { from: p.to, to: c.to }].filter(x => x.to - x.from > 0.25)), { from: p.from, to: p.to, mark: p }].sort((a, b) => a.from - b.from);
    return { id: f.id, segments: cuts.map((c, i) => {
      const l = m.filter(x => inside(x, c)), list = l.length ? l : [m.reduce((a, b) => Math.abs(b.t - c.from) < Math.abs(a.t - c.from) ? b : a)], v = look(f, c.from, c.to - c.from), dead = list.filter(x => x.bad), badly = dead.length / list.length, score = mean(list.map(quality)) + 0.35 * lean(v, taste), wow = Math.max(...list.map(x => x.bad ? 0 : x.wow ?? x.score));
      let keep = sigmoid((score - line * 0.97) / 0.05);
      const chosen = mean(list.map(x => kept(x) ? 1 : 0)) >= 0.5;
      keep = badly > 0.5 ? Math.min(keep, 0.05) : chosen ? Math.max(keep, 0.56) : Math.min(keep, 0.44);
      const rich = sigmoid((wow - high) / 0.04), odds = { CUT: 1 - keep, HIGHLIGHT: Math.min(keep, rich), KEEP: Math.min(keep, 1 - rich) }, guess = keep < 0.5 ? "CUT" : rich >= 0.5 ? "HIGHLIGHT" : "KEEP", label = c.mark?.label || guess;
      const why = [], top = list.reduce((a, b) => (b.wow ?? 0) > (a.wow ?? 0) ? b : a), count = {};
      for (const x of dead) count[x.bad] = (count[x.bad] || 0) + 1;
      if (guess === "CUT") { const main = Object.entries(count).sort((a, b) => b[1] - a[1])[0]; why.push(badly > 0.3 && main ? main[0] : best?.dropped || (v.steady < 0.35 ? "máy chưa vững" : v.crisp < 0.65 ? "chưa vào nét" : v.light < 0.2 ? "hơi tối" : "không đẹp bằng đoạn khác của clip này")); }
      else { if (KIND[top.kind]) why.push(KIND[top.kind]); if (v.moving) why.push(v.lands ? "cú máy đi trọn rồi dừng" : "cú máy có chủ ý"); if (v.steady > 0.7 && !v.moving) why.push("máy vững"); if (v.crisp > 0.85) why.push("nét"); if (!why.length) why.push("đủ sạch để dùng"); }
      return { id: "", from: r2(c.from), to: r2(c.to), label, confidence: r2(c.mark ? 1 : odds[guess]), guess, sure: r2(odds[guess]), reasons: why.slice(0, 3), score: r2(clamp(score, 0, 1)), shot: describeShot(v), by: c.mark ? "user" : "ai" };
    }) };
  }).map(f => ({ ...f, segments: f.segments.reduce((l, s) => { const p = l.at(-1); /* Hai đoạn bỏ liền nhau cùng lý do thì gộp làm một. */ if (p && p.label === "CUT" && s.label === "CUT" && p.by === "ai" && s.by === "ai" && p.reasons[0] === s.reasons[0]) { const a = p.to - p.from, b = s.to - s.from, mix = k => r2((p[k] * a + s[k] * b) / (a + b)); l[l.length - 1] = { ...p, to: s.to, confidence: mix("confidence"), sure: mix("sure"), score: mix("score") }; } else l.push(s); return l; }, []) })).map((f, k) => ({ ...f, segments: f.segments.map((s, i) => ({ ...s, id: `C${k + 1}.${i + 1}` })) }));
}
/* Video nào hay, video nào dở. Lấy tám mốc tốt nhất của clip (khoảng 1,6 giây):
   điểm = 0,50·chất lượng + 0,35·sức hút + 0,15·tỷ lệ dùng được, mỗi phần đưa về 0–1. Từ 0,68 là Hay, dưới 0,52 là Dở. Mốc này LisCine chọn theo 20 clip quay thật. */
export const GRADES = { good: "Hay", fair: "Được", poor: "Dở" };
export function gradeFiles(files, rows, found = []) {
  return rows.map(r => {
    const f = files.find(x => x.id === r.id), good = f.moments.filter(m => !m.bad), top = get => mean(good.map(get).sort((a, b) => b - a).slice(0, 8)), use = r.segments.filter(s => s.label !== "CUT"), secs = use.reduce((s, x) => s + x.to - x.from, 0), q = clamp((top(quality) - 0.55) / 0.4, 0, 1), w = clamp((top(m => m.wow ?? m.score) - 0.25) / 0.35, 0, 1), u = clamp(secs / f.duration / 0.8, 0, 1), dropped = found.find(x => x.id === r.id)?.dropped;
    const score = use.length ? 0.5 * q + 0.35 * w + 0.15 * u : 0, mine = use.some(s => s.by === "user" && s.label === "HIGHLIGHT"), kind = mine ? "good" : dropped || score < 0.52 ? "poor" : score >= 0.68 ? "good" : "fair", star = [...use].sort((a, b) => b.score - a.score)[0], weak = q <= Math.min(w, u) ? "hình chưa đủ vững và nét" : w <= u ? "sức hút chưa cao" : "phần lớn clip không dùng được";
    return { id: r.id, score: r2(score), kind, why: dropped || (kind === "good" ? star.reasons.join(", ") : `${star ? star.reasons[0] + ", nhưng " : ""}${weak}`) };
  });
}
