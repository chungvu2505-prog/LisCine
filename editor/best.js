/* Tìm đoạn đẹp nhất: mỗi clip chỉ giữ những đoạn liền mạch vừa vững, vừa nét, vừa có nội dung; phần còn lại là thừa. Hàm thuần. */
import { alike } from "./story.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0, median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const hasFace = m => (m.face?.v || 0) >= 0.45 && !m.face.back;
/* Chất lượng một mốc 0–1: vững 30%, nét 25%, sáng 10%, sức hút 35%. Đoạn hỏng bị loại hẳn. */
export function quality(m) {
  if (m.bad) return 0;
  const steady = m.steady ?? 0.6, crisp = Math.min(m.crisp ?? 1, hasFace(m) ? m.face.clear ?? 1 : 1), light = m.light === undefined ? 0.8 : clamp(1 - Math.abs(m.light - 0.38) * 1.7, 0, 1);
  const v = 0.3 * steady + 0.25 * crisp + 0.1 * light + 0.35 * clamp((m.wow ?? m.score) * 1.5, 0, 1);
  /* Quay lưng, hoặc máy đang quật mạnh, thì dù nét cũng không đẹp. */
  return v * (m.face?.back ? 0.35 : 1) * (steady < 0.18 ? 0.6 : 1) * (m.star ? 1.4 : 1);
}
const WHY = part => { const s = mean(part.map(m => m.steady ?? 0.6)), c = mean(part.map(m => m.crisp ?? 1)); return part.some(m => m.bad) ? "" : s < 0.3 ? "máy rung, đang chỉnh máy" : c < 0.6 ? "chưa vào nét" : part.some(m => m.face?.back) ? "quay lưng" : "không đẹp bằng đoạn đã giữ"; };
/* files đã qua describe(). Trả về từng clip: parts [{from, to, q}], dropped nếu bỏ cả clip, và hook là đoạn hút nhất toàn bộ tư liệu. */
export function bestParts(files, { need = 0 } = {}) {
  /* Tư liệu quá ít thì nới ngưỡng dần, để còn đủ hình mà dựng. */
  const clean = files.reduce((s, f) => s + (f.moments.length ? f.duration * f.moments.filter(m => !m.bad).length / f.moments.length : f.duration), 0), least = clean < 15 ? clean * 0.7 : 6;
  let found = null;
  for (const strict of [1, 0.88, 0.7, 0]) { found = sift(files, strict); if (found.reduce((s, f) => s + f.parts.reduce((n, p) => n + p.to - p.from, 0), 0) >= least) break; }
  return prune(files, found, need);
}
function sift(files, strict) {
  return files.map(f => {
    const m = f.moments;
    if (m.length < 4) return { id: f.id, parts: [{ from: 0, to: f.duration, q: 0.5 }], top: 0.5 };
    const step = median(m.slice(1).map((x, i) => x.t - m[i].t)), raw = m.map(quality), q = raw.map((v, i) => m[i].bad ? 0 : mean(raw.slice(Math.max(0, i - 2), i + 3)));
    /* Ngưỡng theo chính clip đó: giữ phần trên mức giữa, nhưng clip nào đều đẹp thì không bị cắt oan. */
    const peak = Math.max(...q), line = Math.max(peak * 0.8, median(q) * 0.97) * strict, parts = [];
    let from = -1, miss = 0;
    const close = end => { if (from >= 0) { const a = Math.max(0, m[from].t - step / 2), b = Math.min(f.duration, m[end].t + step / 2); if (b - a >= 0.7) parts.push({ from: a, to: b, q: mean(q.slice(from, end + 1)) }); } from = -1; miss = 0; };
    q.forEach((v, i) => {
      if (m[i].bad) { close(i - 1 - miss < from ? from : i - 1 - miss); return; }
      if (v >= line) { if (from < 0) from = i; miss = 0; }
      else if (from >= 0 && ++miss * step > 0.45) close(i - miss);
    });
    close(m.length - 1 - miss);
    const most = Math.max(1, Math.round(f.duration / 6)), rank = p => p.q * (0.8 + 0.2 * Math.min(1, (p.to - p.from) / 2.5));
    /* Đoạn đẹp quá dài thì chỉ giữ sáu giây hay nhất trong đó. */
    for (const p of parts) if (p.to - p.from > 6) { let best = -1, at = p.from; for (const x of m) if (x.t >= p.from && x.t + 6 <= p.to + step) { const v = mean(q.filter((_, i) => m[i].t >= x.t && m[i].t <= x.t + 6)); if (v > best + 0.004) { best = v; at = x.t - step / 2; } } p.from = Math.max(p.from, at); p.to = Math.min(p.to, p.from + 6); if (best > 0) p.q = best; }
    parts.sort((a, b) => rank(b) - rank(a));
    const kept = parts.slice(0, most).sort((a, b) => a.from - b.from);
    return { id: f.id, parts: kept, top: kept.length ? Math.max(...kept.map(rank)) : 0 };
  });
}
function prune(files, found, need) {
  /* Clip kém hẳn so với cả tư liệu, hoặc quay lại đúng cảnh đã có mà xấu hơn, thì bỏ cả clip. */
  const level = median(found.map(f => f.top)), seconds = f => f.parts.reduce((s, p) => s + p.to - p.from, 0), sigOf = f => { const p = f.parts[0], file = files.find(x => x.id === f.id), l = file.moments.filter(m => p && m.sig && m.t >= p.from && m.t <= p.to); return l.length ? l[0].sig.map((_, i) => mean(l.map(m => m.sig[i]))) : null; };
  let total = found.reduce((s, f) => s + seconds(f), 0);
  const drop = (f, why) => { const s = seconds(f); if (total - s < need || files.find(x => x.id === f.id).moments.some(m => m.star)) return; total -= s; f.dropped = why; f.parts = []; };
  for (const f of [...found].sort((a, b) => a.top - b.top)) if (f.top < level * 0.74) drop(f, "kém hẳn các clip khác");
  const live = found.filter(f => f.parts.length).map(f => ({ f, sig: sigOf(f) }));
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    if (a.f.dropped || b.f.dropped || !a.sig || !b.sig || alike(a.sig, b.sig) > 0.016) continue;
    const worse = a.f.top < b.f.top ? a : b;
    drop(worse.f, "trùng cảnh, giữ bản đẹp hơn");
  }
  return found;
}
/* Đoạn hút: hai giây đầu phải có chuyện ngay, vững và nét. */
export function hookOf(files, found) {
  let best = null;
  for (const f of files) for (const p of found.find(x => x.id === f.id)?.parts || []) for (const m of f.moments) {
    if (m.bad || m.t < p.from || m.t > p.to) continue;
    const v = 0.55 * (m.wow ?? m.score) * 1.4 + 0.3 * quality(m) + (["gaze", "reveal"].includes(m.kind) ? 0.14 : ["action", "beauty"].includes(m.kind) ? 0.1 : 0) + 0.06 * Math.min(1, m.motion);
    if (!best || v > best.v) best = { v, fileId: f.id, t: m.t, kind: m.kind || "" };
  }
  return best;
}
/* Đánh dấu phần ngoài đoạn đẹp là thừa, để mọi bước sau không cắt vào đó. */
export function keepBest(files, found) {
  return files.map(f => {
    const r = found.find(x => x.id === f.id);
    if (!r || f.moments.length < 4) return f;
    const out = f.moments.filter(m => !m.bad && !m.held && !r.parts.some(p => m.t >= p.from && m.t <= p.to)), runs = [];
    for (const m of out) { const l = runs.at(-1); if (l && f.moments.indexOf(m) - f.moments.indexOf(l.at(-1)) === 1) l.push(m); else runs.push([m]); }
    const why = new Map(runs.flatMap(l => { const w = r.dropped || WHY(l); return l.map(m => [m, w]); }));
    return { ...f, moments: f.moments.map(m => why.has(m) ? { ...m, bad: why.get(m) } : m) };
  });
}
