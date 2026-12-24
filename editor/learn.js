/* Học từ những chỗ người dùng sửa. Mỗi lần sửa thành một cặp "thích hơn / kém hơn", rồi học trọng số bằng hồi quy logistic theo cặp. Hàm thuần, trừ phần đọc ghi ở cuối.
   Ý tưởng lấy cặp từ bản dựng so với tư liệu thô: Sun, Farhadi, Seitz, "Ranking Domain-Specific Highlights by Analyzing Edited Videos", ECCV 2014. */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0, sigmoid = x => 1 / (1 + Math.exp(-x)), r3 = v => Math.round(v * 1000) / 1000;
export const FEATURES = { steady: "máy vững", crisp: "hình nét", wow: "hình bắt mắt", face: "có người", gaze: "nhìn ống kính", action: "có hành động", detail: "cận chi tiết", wide: "khung rộng", move: "cú máy lia, đẩy", calm: "khoảng lặng", beauty: "vật nổi bật", bright: "hình sáng" };
const KEYS = Object.keys(FEATURES);
/* Mức có sẵn trước khi học, cùng tỷ lệ với rate() trong director.js. */
export const PRIOR = { steady: 0.3, crisp: 0.3, wow: 0.55 };
/* Đặc trưng 0–1 của một đoạn, lấy từ look(). */
export function feats(v) {
  if (!v) return null;
  const wow = v.top.wow ?? v.top.score;
  return Object.fromEntries(Object.entries({ steady: v.steady, crisp: v.crisp, wow, face: v.face, gaze: Math.min(1, v.gaze * 2), action: v.peak ? 1 : v.moving ? 0 : 0.6 * v.motion, detail: v.size === 0 ? 1 : 0, wide: v.size === 3 ? 1 : 0, move: v.moving ? 1 : 0, calm: 1 - v.motion, beauty: v.top.kind === "beauty" ? 1 : 0, bright: v.light }).map(([k, x]) => [k, r3(clamp(x, 0, 1))]));
}
const dot = (w, f) => KEYS.reduce((s, k) => s + (w[k] || 0) * (f[k] || 0), 0);
/* Điểm cộng thêm cho một đoạn theo sở thích đã học. */
const known = new WeakMap();
export const lean = (v, taste) => { if (!v || !taste) return 0; if (!known.has(v)) known.set(v, feats(v)); return dot(taste, known.get(v)); };
const average = list => Object.fromEntries(KEYS.map(k => [k, r3(mean(list.map(f => f[k])))]));

/* ---------- So bản AI với bản người dùng đã sửa ---------- */
/* base: {id, genre, shots: [{id, fileId, sourceIn, sourceOut, duration, start}]}. seeOf(fileId, from, len) trả về look() của đoạn đó. */
export function diffEdit(base, clips, seeOf, tell = () => "") {
  if (!base?.shots?.length) return [];
  const now = new Map(clips.map(c => [c.id, c])), alive = base.shots.filter(s => now.has(s.id)), out = [];
  /* Gần như xóa hết là làm lại từ đầu, không phải chấm từng cảnh. */
  if (alive.length < base.shots.length * 0.4 || alive.length < 2) return [];
  const f = s => feats(seeOf(s.fileId, s.sourceIn, Math.max(0.2, s.sourceOut - s.sourceIn))), text = s => tell(seeOf(s.fileId, s.sourceIn, Math.max(0.2, s.sourceOut - s.sourceIn))), add = (why, win, lose, weight, note) => { if (win && lose && KEYS.some(k => Math.abs(win[k] - lose[k]) > 0.01)) out.push({ kind: "pair", build: base.id, genre: base.genre, why, win, lose, weight, note }); };
  const same = s => { const c = now.get(s.id); return c.fileId === s.fileId && Math.min(c.sourceOut, s.sourceOut) - Math.max(c.sourceIn, s.sourceIn) > 0.3 * (s.sourceOut - s.sourceIn); };
  const kept = alive.filter(same).map(f).filter(Boolean), middle = kept.length ? average(kept) : null;
  for (const s of base.shots) {
    const c = now.get(s.id);
    if (!c) { add("drop", middle, f(s), 1, `bỏ cảnh: ${text(s)}`); continue; }
    if (!same(s)) add("swap", f(c), f(s), 1.2, `đổi “${text(s)}” thành “${text(c)}”`);
    else if (Math.abs(Math.log(c.duration / s.duration)) > 0.08 && !(c.ramp && s.ramped)) out.push({ kind: "tempo", build: base.id, genre: base.genre, ratio: r3(clamp(c.duration / s.duration, 0.3, 3)), note: `${c.duration < s.duration ? "rút ngắn" : "kéo dài"} cảnh ${s.duration.toFixed(1)}s còn ${c.duration.toFixed(1)}s` });
    if (c.pinned && !s.pinned) add("pin", f(c), middle, 0.6, `khóa giữ cảnh: ${text(c)}`);
  }
  /* Đưa cảnh khác lên mở đầu là nhận xét rõ nhất về hook. */
  const order = l => [...l].sort((a, b) => a.start - b.start), was = order(alive)[0], first = order(alive.map(s => now.get(s.id)))[0];
  if (was && first && was.id !== first.id) { const a = now.get(was.id); add("hook", f(first), f(a), 1, `mở đầu bằng “${text(first)}” thay cho “${text(a)}”`); }
  return out;
}
/* Người dùng sửa nhãn một đoạn. peers: đặc trưng các đoạn đang mang nhãn ngược lại. */
export function labelEvent({ build, genre = "", key, seen, from, to, confidence, peers = [], note = "" }) {
  const own = feats(seen), other = peers.map(feats).filter(Boolean);
  return { kind: "label", build, key, genre, from, to, confidence, ...(own && other.length && { win: to === "CUT" ? average(other) : own, lose: to === "CUT" ? own : average(other) }), weight: 0.8, note };
}
export const rateEvent = ({ build, genre = "", up, score }) => ({ kind: "rate", build, genre, up, score });

/* ---------- Học ---------- */
const MOST = 0.4;
function fit(pairs, { keys, bound, steps = 80, rate = 0.35, shrink = 0.06 }) {
  const w = Object.fromEntries(keys.map(k => [k, 0]));
  if (!pairs.length) return w;
  const total = pairs.reduce((s, p) => s + p.weight, 0);
  for (let n = 0; n < steps; n++) {
    const g = Object.fromEntries(keys.map(k => [k, 0]));
    /* Hàm mất mát: −log σ(w·(thắng − thua)). Nhân 3 để chênh lệch 0–1 đủ sức kéo. */
    for (const p of pairs) { const m = 1 - sigmoid(3 * keys.reduce((s, k) => s + ((p.prior?.[k] || 0) + w[k]) * p.d[k], 0)); for (const k of keys) g[k] += p.weight * m * p.d[k] / total; }
    for (const k of keys) w[k] = clamp(w[k] + rate * (g[k] - shrink * w[k]), -bound, bound);
  }
  return w;
}
const pairsOf = (events, genre) => events.filter(e => e.win && e.lose).map(e => ({ d: Object.fromEntries(KEYS.map(k => [k, (e.win[k] || 0) - (e.lose[k] || 0)])), weight: (e.weight || 1) * (genre && e.genre && e.genre !== genre ? 0.5 : 1), prior: PRIOR }));
const hits = (pairs, w) => pairs.length ? pairs.filter(p => KEYS.reduce((s, k) => s + ((PRIOR[k] || 0) + (w[k] || 0)) * p.d[k], 0) > 0).length / pairs.length : 0;
/* Chấm chéo 5 phần: học trên 4 phần, đoán phần còn lại. Đây là con số trung thực, không phải độ khớp với chính dữ liệu đã học. */
export function evaluate(events, genre = "") {
  const pairs = pairsOf(events, genre), n = pairs.length;
  if (n < 5) return { n, before: null, after: null };
  let after = 0;
  for (let k = 0; k < 5; k++) { const test = pairs.filter((_, i) => i % 5 === k), w = fit(pairs.filter((_, i) => i % 5 !== k), { keys: KEYS, bound: MOST }); after += hits(test, w) * test.length; }
  return { n, before: hits(pairs, {}), after: after / n };
}
/* Tổng hợp mọi thứ đã học. Ít dữ liệu thì áp dụng nhẹ; chấm chéo mà kém hơn lúc chưa học thì không áp dụng. */
export function learned(events, genre = "") {
  const pairs = pairsOf(events, genre), check = evaluate(events, genre), raw = fit(pairs, { keys: KEYS, bound: MOST }), trust = pairs.length / (pairs.length + 4), safe = check.after === null || check.after >= check.before - 1e-9;
  const logs = events.filter(e => e.kind === "tempo").map(e => ({ v: Math.log(e.ratio), w: genre && e.genre && e.genre !== genre ? 0.5 : 1 })), heavy = logs.reduce((s, x) => s + x.w, 0);
  /* Khen và chê cả bản: học xem người dùng coi trọng tiêu chí nào của giám khảo. */
  const rates = events.filter(e => e.kind === "rate" && e.score), up = rates.filter(e => e.up), down = rates.filter(e => !e.up), names = Object.keys(rates.at(-1)?.score || {}), votes = up.flatMap(a => down.map(b => ({ d: Object.fromEntries(names.map(k => [k, (a.score[k] || 0) - (b.score[k] || 0)])), weight: 1 })));
  const crit = votes.length ? Object.fromEntries(Object.entries(fit(votes, { keys: names, bound: 0.6 })).map(([k, v]) => [k, r3(Math.exp(v * votes.length / (votes.length + 3)))])) : {};
  return { count: events.length, pairs: pairs.length, check, safe, taste: safe && pairs.length ? Object.fromEntries(KEYS.map(k => [k, r3(raw[k] * trust)]).filter(([, v]) => Math.abs(v) >= 0.01)) : {}, tempo: heavy ? r3(clamp(Math.exp(logs.reduce((s, x) => s + x.v * x.w, 0) / heavy * heavy / (heavy + 4)), 0.6, 1.6)) : 1, crit };
}
/* Độ chính xác nhãn GIỮ/ĐẮT/BỎ: chỉ tính trên những đoạn người dùng đã xem và chấm. */
export function labelReport(events) { const l = events.filter(e => e.kind === "label"); return { n: l.length, right: l.filter(e => e.from === e.to).length }; }
/* Vài lần sửa gần nhất, viết thành ví dụ để gửi kèm cho AI. */
export const examples = (events, genre = "", most = 6) => [...events].reverse().filter(e => e.note).sort((a, b) => (b.genre === genre) - (a.genre === genre)).slice(0, most).map(e => e.note);
/* Thay toàn bộ sự kiện của một bản dựng, nên gọi nhiều lần cũng không đếm trùng. */
export function merge(events, build, fresh, kinds) { return [...events.filter(e => !(e.build === build && kinds.includes(e.kind))), ...fresh.map(e => ({ at: Date.now(), ...e }))].slice(-400); }

/* ---------- Lưu trên thiết bị ---------- */
const PLACE = "liscine-learn", KINDS = ["pair", "tempo", "label", "rate"], LABELS = ["KEEP", "CUT", "HIGHLIGHT"], short = (v, n) => String(v ?? "").slice(0, n), numbers = (o, lo, hi) => o && typeof o === "object" ? Object.fromEntries(Object.entries(o).slice(0, 20).filter(([k, v]) => /^[a-z]{2,12}$/.test(k) && Number.isFinite(v)).map(([k, v]) => [k, clamp(v, lo, hi)])) : null;
export function cleanEvents(list) {
  return (Array.isArray(list) ? list : []).slice(-400).flatMap(e => {
    if (!e || !KINDS.includes(e.kind)) return [];
    const base = { kind: e.kind, at: Number(e.at) || 0, build: short(e.build, 40), genre: short(e.genre, 20), note: short(e.note, 200) }, win = numbers(e.win, 0, 1), lose = numbers(e.lose, 0, 1), weight = clamp(Number(e.weight) || 1, 0.1, 2), pair = win && lose ? { win, lose } : {};
    if (e.kind === "pair") return win && lose ? [{ ...base, ...pair, weight, why: short(e.why, 10) }] : [];
    if (e.kind === "tempo") return Number(e.ratio) > 0 ? [{ ...base, ratio: clamp(Number(e.ratio), 0.3, 3) }] : [];
    if (e.kind === "label") return LABELS.includes(e.from) && LABELS.includes(e.to) ? [{ ...base, ...pair, weight, key: short(e.key, 80), from: e.from, to: e.to, confidence: clamp(Number(e.confidence) || 0, 0, 1) }] : [];
    return [{ ...base, up: !!e.up, score: numbers(e.score, 0, 1) || {} }];
  });
}
export const readEvents = () => { try { return cleanEvents(JSON.parse(localStorage.getItem(PLACE))?.events); } catch { return []; } };
export const writeEvents = events => { try { localStorage.setItem(PLACE, JSON.stringify({ version: 1, events })); return true; } catch { return false; } };
