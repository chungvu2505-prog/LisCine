/* Nhận diện khoảnh khắc đắt và tự xếp thứ tự cảnh khi chưa có kịch bản. Hàm thuần, chạy thử được bằng Node. */
import { alike, badShare, climaxOf } from "./story.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
export const KEYS = { gaze: "Nhìn vào ống kính", face: "Nét mặt", reveal: "Lộ diện", action: "Đỉnh hành động", beauty: "Vật nổi bật", calm: "Khoảng lặng" };

/* 17 điểm của MoveNet {y, x, tin cậy} → khuôn mặt: độ tin cậy, quay về ống kính (0–1), cỡ đầu so với chiều cao khung, vị trí ngang. */
export function readPose(d, { left = 0, top = 0, w = 1, h = 1 } = {}) {
  const at = i => ({ y: (d[i * 3] - top) / h, x: (d[i * 3 + 1] - left) / w, v: d[i * 3 + 2] }), [nose, le, re, la, ra, ls, rs] = [0, 1, 2, 3, 4, 5, 6].map(at), v = (nose.v + le.v + re.v + la.v + ra.v) / 5;
  if (v < 0.45) return { v: Math.round(v * 100) / 100, front: 0, size: 0, x: 0.5 };
  const ear = Math.abs(la.x - ra.x) * w, a = Math.abs(nose.x - la.x), b = Math.abs(nose.x - ra.x), between = (nose.x - la.x) * (nose.x - ra.x) < 0;
  const neck = Math.max(0, (ls.y + rs.y) / 2 - nose.y);
  const r = n => Math.round(n * 100) / 100;
  return { v: r(v), front: between && nose.x > 0.1 && nose.x < 0.9 && ear > 0.02 && la.x > ra.x && Math.min(nose.v, le.v, re.v) > 0.4 ? r(Math.min(a, b) / Math.max(a, b, 1e-6)) : 0, size: r(clamp(neck * 1.3, 0.05, 1)), x: r(nose.x), y: r(nose.y), turn: r(clamp((nose.x - (la.x + ra.x) / 2) * w / Math.max(ear / 2, 0.03), -1, 1)), ...(between && ear > 0.02 && la.x < ra.x && { back: true }) };
}
/* Khung có thể nét ở hậu cảnh mà mặt người lại mờ: tính theo chỗ mờ hơn. */
const sharpOf = m => Math.min(m.crisp ?? 1, hasFace(m) ? m.face.clear ?? 1 : 1);
/* Mức mất nét trung bình của đoạn (0 là nét đều). */
const soft = (f, a, b) => { const l = f.moments.filter(m => m.t >= a - 0.1 && m.t <= b + 0.1); return l.length ? l.reduce((s, m) => s + 1 - sharpOf(m), 0) / l.length : 0; };
/* Cuối clip máy hay bị hạ xuống, và khung đầu khác hẳn khung cuối là đang lia qua chỗ khác. */
const stray = (f, a, b) => { const l = f.moments.filter(m => m.t >= a - 0.1 && m.t <= b + 0.1), drift = l.length > 1 && l[0].sig ? alike(l[0].sig, l.at(-1).sig) : 0; const away = l.some(m => m.face?.back) ? 0.35 : 0; return away + (f.duration > 3 && b > f.duration - 0.35 ? 0.35 : 0) + Math.max(0, drift - 0.09) * 2.5; };
const hasFace = m => (m.face?.v || 0) >= 0.45;
/* Thêm sức hút "wow" (0–1) và loại khoảnh khắc cho từng mốc, so sánh trên toàn bộ tư liệu chứ không chỉ trong một clip. */
export function describe(list) {
  /* Máy dò nét giữa chừng: so với lúc nét nhất của chính clip đó mà tụt quá nửa thì là hình hỏng, không phải phong cách. */
  const files = list.map(f => { const sharp = f.moments.map(m => m.sharp || 0).sort((a, b) => a - b), top = sharp[Math.floor(sharp.length * 0.85)] || 0; return top > 6 ? { ...f, moments: f.moments.map(m => !m.bad && !m.held && m.sharp !== undefined && !["whip", "left", "right", "up", "down"].includes(m.cam) && m.sharp / top < 0.43 ? { ...m, bad: "mờ, mất nét" } : m) } : f; });
  const all = files.flatMap(f => f.moments.filter(m => m.sig && !m.bad)), middle = all[0]?.sig.map((_, i) => median(all.map(m => m.sig[i])));
  const far = m => middle && m.sig ? alike(m.sig, middle) : 0, spread = Math.max(0.02, ...all.map(far)), typical = median(all.map(m => m.motion));
  const nit = Math.max(0.01, ...all.map(m => m.pop || 0));
  return files.map(f => ({ ...f, moments: f.moments.map((m, i, list) => {
    const face = hasFace(m) && !m.face.back, was = list.slice(Math.max(0, i - 4), i), rare = far(m) / spread, vivid = (m.pop || 0) / nit, front = face && sharpOf(m) > 0.6 ? m.face.front : 0, near = face ? clamp(m.face.size * 2, 0, 1) : 0;
    /* Trước đó bị che, mờ hoặc chưa có mặt, giờ rõ mặt: cảnh lộ diện. */
    const reveal = face && was.length > 2 && was.filter(x => x.bad || !hasFace(x)).length >= was.length - 1, turn = front > 0.15 && was.some(x => hasFace(x) && x.face.front < 0.05);
    const kind = m.bad ? "" : front > 0.15 ? "gaze" : reveal ? "reveal" : m.peak && m.motion > Math.max(0.35, typical) ? "action" : face ? m.motion < typical * 0.7 ? "calm" : "face" : m.score > 0.5 && (vivid > 0.45 || rare > 0.45) ? "beauty" : "";
    const base = m.feel ?? m.score, wow = clamp(0.4 * base + 0.17 * rare + 0.13 * vivid + 0.13 * Math.min(1, front * 2.5) + 0.09 * near + (turn ? 0.1 : 0) + (reveal ? 0.08 : 0) + (m.peak ? 0.08 : 0) + (m.star ? 0.3 : 0), 0, 1) * (0.45 + 0.55 * sharpOf(m));
    return { ...m, wow: m.bad ? 0 : wow, ...(kind && { kind }) };
  }) }));
}
/* Các mốc đắt nhất của một clip, cách nhau đủ xa để không báo trùng. */
export function keyMoments(file, gap = 1.6) {
  const kept = [], most = Math.max(1, Math.min(6, Math.round((file.duration || 1) / 3)));
  for (const m of file.moments.filter(m => m.kind).sort((a, b) => b.wow - a.wow)) if (kept.length < most && kept.every(k => Math.abs(k.t - m.t) >= gap && !(k.kind === m.kind && Math.abs(k.t - m.t) < gap * 2))) kept.push(m);
  return kept.sort((a, b) => a.t - b.t);
}
/* Tư liệu êm thì cắt thong thả hơn, tư liệu nhiều hành động thì cắt dồn: hệ số nhân độ dài cảnh, 1 đến 1,8. */
export const breathOf = files => { const m = files.flatMap(f => f.moments.filter(x => !x.bad).map(x => x.motion)); return m.length < 5 ? 1 : 1 + clamp((0.85 - median(m)) * 1.6, 0, 0.8); };

/* Vai trò của từng ô: mở đầu bắt mắt, thân kể theo trình tự quay, cao trào giữ cảnh đắt nhất, kết lắng lại. */
const PART = { hook: { wow: 0.55, tell: 0, move: 0.25 }, set: { wow: 0.05, tell: 0.45, move: 0.05 }, body: { wow: 0.12, tell: 0.4, move: 0.1 }, peak: { wow: 0.95, tell: 0.05, move: 0.3 }, end: { wow: 0.6, tell: 0, move: -0.3 } };
export function partsOf(list, type) {
  /* Khung theo video mẫu không có vai trò sẵn: chia năm phần theo vị trí. */
  const scenes = list.map((s, i) => s.role ? s : { role: "p" + Math.min(4, Math.floor(i / list.length * 5)) });
  const n = scenes.length, roles = [...new Set(scenes.map(s => s.role))];
  return scenes.map((s, i) => i === n - 1 ? "end" : s.role === roles.at(-1) && roles.length > 3 ? "end" : s.role === roles.at(-2) && roles.length > 3 ? "peak" : s.role === roles[0] ? type === "marketing" && i < 3 ? "hook" : "set" : "body");
}
const wanted = (m, want, someone) => { const face = hasFace(m); return (face ? want.face || 0 : someone ? -Math.max(0, want.detail || 0) * 0.5 : want.detail || 0) + (m.kind === "calm" || !face && m.motion < 0.3 ? want.calm || 0 : 0) + (["gaze", "action", "beauty"].includes(m.kind) ? want[m.kind] || 0 : 0); };
/* scenes: khung cảnh; durations: số giây mỗi ô. Dò nhiều phương án song song (beam search), trả về {fileId, t, reason} cho từng ô. */
export function arrange({ scenes, files, durations, type = "marketing", width = 14, cuts = {}, hook = null }) {
  const parts = partsOf(scenes.slice(0, durations.length), type), body = parts.flatMap((p, i) => p === "set" || p === "body" ? [i] : []), pool = [], n = files.length;
  files.forEach((f, k) => {
    let last = -1;
    for (const m of f.moments) if (!m.bad && (m.kind || m.t - last >= 0.55)) { pool.push({ m, f, k, place: n > 1 ? k / (n - 1) : 0.5 }); last = m.t; }
  });
  if (!pool.length) return [];
  const most = Math.max(...pool.map(p => p.m.wow || 0)), least = Math.min(...pool.map(p => p.m.wow || 0)), wow = p => ((p.m.wow || 0) - least) / Math.max(0.01, most - least);
  const top = climaxOf(scenes.slice(0, durations.length)), end = durations.length - 1, enough = durations.length <= n * 1.5;
  const single = pool.map(p => ({ ...p, w: wow(p), face: hasFace(p.m), size: hasFace(p.m) ? p.m.face.size : -1 }));
  const choices = i => {
    const part = parts[i], rule = PART[part], d = durations[i], along = body.length > 1 && body.includes(i) ? body.indexOf(i) / (body.length - 1) : 0.5;
    return single.map(p => {
      const start = clamp(p.m.t - d * 0.4, 0, Math.max(0, p.f.duration - d));
      let s = 0.35 * (p.m.feel ?? p.m.score) + rule.wow * p.w + rule.move * p.m.motion - 1.1 * badShare(p.f, start, start + d) - 0.9 * soft(p.f, start, start + d) - stray(p.f, start, start + d) - (p.f.duration < d - 0.01 ? 0.6 : 0);
      if (scenes[i].energy === undefined && scenes[i].motion !== undefined) s += 0.2 * (1 - Math.abs(p.m.motion - scenes[i].motion));
      if (rule.tell) s += rule.tell * (1 - Math.min(1, Math.abs(p.place - along) * 1.6));
      /* Cảnh quá đắt mà dùng sớm trong thân bài thì cao trào mất lực. */
      if (part === "set" || part === "body") s -= 0.28 * Math.max(0, p.w - 0.55);
      if (part === "set" && p.face) s += 0.08;
      if (i === end) s += p.m.kind === "gaze" ? 0.55 : p.face ? 0.3 : p.m.motion < 0.4 ? 0.1 : -0.1;
      if (i === top) s += 0.5 * p.w + (p.m.kind === "gaze" ? 0.45 : p.face ? 0.15 : p.m.kind === "action" ? 0.1 : -0.2);
      /* Công thức dựng nói rõ phần này cần cảnh gì. */
      if (scenes[i].want) s += wanted(p.m, scenes[i].want, p.f.moments.some(m => m.t >= start - 0.1 && m.t <= start + d + 0.1 && hasFace(m)));
      if (i === 0 && ["gaze", "reveal", "beauty", "action"].includes(p.m.kind)) s += 0.15;
      return { p, start, s };
    }).sort((a, b) => b.s - a.s);
  };
  /* Cảnh cao trào và cảnh kết được chọn trước rồi mới xếp phần còn lại, để không cảnh nào dùng mất. */
  const held = new Map(), clash = (p, start, d, but) => [...held].some(([i, h]) => i !== but && h.p.k === p.k && Math.min(start + d, h.start + durations[i]) - Math.max(start, h.start) > 0.12 * d);
  /* Đoạn hút nhất đứng đầu video, vào ngay lúc đang có chuyện. */
  const first = hook && single.filter(p => p.f.id === hook.fileId).sort((a, b) => Math.abs(a.m.t - hook.t) - Math.abs(b.m.t - hook.t))[0];
  if (first) { const d = durations[0], at = [0.25, 0.1, 0.45, 0.7].map(k => clamp(hook.t - d * k, 0, Math.max(0, first.f.duration - d))).sort((a, b) => badShare(first.f, a, a + d) - badShare(first.f, b, b + d))[0]; held.set(0, { p: first, start: at, s: 1 }); }
  for (const i of new Set([top, end])) if (!held.has(i)) { const best = choices(i).find(c => !clash(c.p, c.start, durations[i]) && ![...held.values()].some(h => h.p.k === c.p.k && n > 3)); if (best) held.set(i, best); }
  let beam = [{ score: 0, picks: [], count: new Map() }];
  for (let i = 0; i < durations.length; i++) {
    const part = parts[i], rule = PART[part], d = durations[i], next = [], fits = held.has(i) ? [held.get(i)] : choices(i).filter(c => !clash(c.p, c.start, d, i));
    for (const b of beam) {
      const real = b.picks.filter(Boolean), last = real.at(-1), before = real.at(-2), part2 = [];
      for (const { p, start, s } of fits) {
        if (part2.length > 40) break;
        let v = s, busy = 0;
        for (const u of b.picks) if (u && u.p.k === p.k) busy = Math.max(busy, Math.min(start + d, u.start + u.d) - Math.max(start, u.start));
        if (busy > 0.12 * d && !held.has(i)) continue;
        const times = b.count.get(p.k) || 0;
        v -= (enough ? 0.55 : 0.25) * times * (i === top || i === end ? 0.3 : 1);
        if (last) {
          if (last.p.k === p.k) v -= 0.7;
          else if (before?.p.k === p.k) v -= 0.12;
          if (last.p.m.sig && p.m.sig && alike(last.p.m.sig, p.m.sig) < 0.06) v -= 0.3;
          /* Người rồi tới chi tiết: người xem thấy ai đó nhìn, rồi thấy thứ họ nhìn. */
          if (last.p.face !== p.face) v += 0.16 * (cuts[last.p.face ? "gaze" : "react"] ?? 1);
          else if (p.face && Math.abs(last.p.size - p.size) < 0.12) v -= 0.14;
          if (!p.face && !last.p.face && before && !before.p.face) v -= 0.12;
          /* Trong thân bài, hai clip quay gần nhau thường cùng một ý. */
          if (rule.tell && Math.abs(last.p.k - p.k) <= 2) v += 0.1;
          if (rule.tell && p.k < last.p.k - 2) v -= 0.12;
          /* Hai cảnh cùng đà chuyển động, cùng bố cục, hoặc tương phản hẳn: cộng theo phong cách cắt. */
          v += 0.1 * ((cuts.action ?? 1) - 0.4) * Math.min(last.p.m.motion, p.m.motion) + 0.08 * ((cuts.contrast ?? 1) - 0.5) * Math.abs(last.p.m.motion - p.m.motion);
          if (last.p.m.sig && p.m.sig && Math.abs(alike(last.p.m.sig, p.m.sig) - 0.09) < 0.025) v += 0.08 * (cuts.match ?? 1);
          const a = last.p.m.dir, c = p.m.dir;
          if (a && c && Math.sign(a) !== Math.sign(c)) v -= 0.04;
        }
        part2.push({ v, p, start });
      }
      part2.sort((x, y) => y.v - x.v);
      for (const c of part2.slice(0, 7)) next.push({ score: b.score + c.v, picks: [...b.picks, { p: c.p, start: c.start, d }], count: new Map(b.count).set(c.p.k, (b.count.get(c.p.k) || 0) + 1) });
      /* Hết đoạn trống thì để ô này cho bước xếp thô, vẫn giữ chỗ cảnh kết. */
      if (!part2.length) next.push({ ...b, score: b.score - 1, picks: [...b.picks, null] });
    }
    beam = next.sort((a, b) => b.score - a.score).slice(0, width);
  }
  const why = { hook: "mở đầu bắt mắt", set: "giới thiệu", body: "kể tiếp", peak: "để dành cho cao trào", end: "khép lại" };
  return beam[0].picks.map((c, i) => c && ({ fileId: c.p.f.id, t: c.p.m.t, kind: c.p.m.kind || "", reason: [i === 0 && first ? "đoạn hút nhất" : "", KEYS[c.p.m.kind]?.toLowerCase(), why[parts[i]]].filter(Boolean).join(", ") }));
}
