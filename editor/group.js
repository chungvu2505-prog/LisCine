/* Chọn nhiều cảnh trên dòng thời gian: tính vùng quét, dời nhóm, chèn, xóa dồn. Hàm thuần. */
const endOf = c => c.start + c.duration, EPS = 1e-4;
/* Khung quét chạm vào đoạn nào thì chọn đoạn đó. rows: {id, top, bottom}; box: {x1,x2} theo giây, {y1,y2} theo điểm ảnh. */
export function touched(clips, rows, box) {
  const hit = new Set(rows.filter(r => r.bottom > box.y1 && r.top < box.y2).map(r => r.id));
  return clips.filter(c => hit.has(c.trackId) && endOf(c) > box.x1 && c.start < box.x2).map(c => c.id);
}
/* Dời cả nhóm một khoảng dt gần mong muốn nhất mà không đè lên đoạn khác. */
export function fitShift(clips, ids, dt) {
  const mine = clips.filter(c => ids.has(c.id)), rest = clips.filter(c => !ids.has(c.id)), low = 0 - Math.min(...mine.map(c => c.start));
  const fits = d => d >= low - EPS && mine.every(c => rest.every(o => o.trackId !== c.trackId || c.start + d >= endOf(o) - EPS || endOf(c) + d <= o.start + EPS));
  const want = Math.max(low, dt);
  if (fits(want)) return want;
  const options = mine.flatMap(c => rest.filter(o => o.trackId === c.trackId).flatMap(o => [endOf(o) - c.start, o.start - endOf(c)])).concat(low, 0).filter(fits);
  return options.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a, 0) + 0;
}
/* Thả nhóm vào giữa một lớp hình đã kín: rút nhóm ra, dồn khoảng trống, rồi chèn vào mép gần nhất và đẩy phần sau ra. Trả về {id: start}. */
export function insertGroup(clips, ids, trackId, at) {
  const own = clips.filter(c => c.trackId === trackId), mine = own.filter(c => ids.has(c.id)).sort((a, b) => a.start - b.start), rest = own.filter(c => !ids.has(c.id)).map(c => ({ id: c.id, start: c.start, duration: c.duration })).sort((a, b) => a.start - b.start), size = mine.reduce((s, c) => s + c.duration, 0);
  for (const m of [...mine].reverse()) for (const r of rest) if (r.start >= endOf(m) - EPS) r.start -= m.duration;
  /* Vị trí thả tính theo dòng thời gian cũ, quy về dòng thời gian đã rút nhóm ra. */
  at -= mine.filter(m => endOf(m) <= at + EPS).reduce((s, m) => s + m.duration, 0);
  const edges = [0, ...rest.flatMap(r => [r.start, endOf(r)])], edge = edges.reduce((a, b) => Math.abs(b - at) < Math.abs(a - at) ? b : a, edges[0]), out = {};
  for (const r of rest) out[r.id] = r.start >= edge - EPS ? r.start + size : r.start;
  let t = edge;
  for (const m of mine) { out[m.id] = t; t += m.duration; }
  return out;
}
/* Xóa rồi dồn các đoạn phía sau trên cùng lớp để không để lại khoảng đen. */
export function removeAndClose(clips, ids) {
  const gone = clips.filter(c => ids.has(c.id)), out = {};
  for (const c of clips) if (!ids.has(c.id)) out[c.id] = c.start - gone.filter(g => g.trackId === c.trackId && endOf(g) <= c.start + EPS).reduce((s, g) => s + g.duration, 0);
  return out;
}
/* Nam châm lớp chính: các cảnh của lớp chính luôn nối liền từ giây 0; chữ, tiếng động và hình phụ đi theo cảnh mà chúng nằm trên. Nhạc nền đứng yên.
   old: các đoạn trước thao tác; keepOrder: giữ thứ tự cũ (khi kéo mép). Trả về {id: start} của những đoạn phải dời. */
export function magnetise(old, clips, main, { link = true, keepOrder = false, fixed = new Set() } = {}) {
  const was = new Map(old.map(c => [c.id, c])), at = c => keepOrder && was.get(c.id)?.trackId === main ? was.get(c.id).start : c.start, out = {}, now = new Map();
  let t = 0;
  for (const c of clips.filter(c => c.trackId === main).sort((a, b) => at(a) - at(b))) { now.set(c.id, { ...c, start: t }); if (Math.abs(c.start - t) > EPS) out[c.id] = t; t += c.duration; }
  if (!link) return out;
  const hosts = old.filter(c => c.trackId === main), moved = new Set();
  for (const c of clips) {
    const o = was.get(c.id);
    if (c.trackId === main || c.whole || fixed.has(c.trackId) || c.kind === "audio" && !c.sfx || !o || o.trackId !== c.trackId || Math.abs(o.start - c.start) > EPS) continue;
    const host = hosts.find(h => o.start >= h.start - EPS && o.start < endOf(h) - EPS), next = host && now.get(host.id);
    if (!next) continue;
    /* Cắt đầu cảnh thì phần hình bên dưới dịch sang trái, đoạn đi kèm dịch theo đúng hình đó. */
    const cut = ((next.sourceIn || 0) - (host.sourceIn || 0)) * host.duration / Math.max(EPS, (host.sourceOut || 0) - (host.sourceIn || 0) || host.duration);
    const want = Math.max(next.start, Math.min(endOf(next) - 0.1, next.start + o.start - host.start - cut));
    if (Math.abs(want - c.start) > EPS) { out[c.id] = want; moved.add(c.trackId); }
  }
  for (const id of moved) {
    let end = 0;
    for (const c of clips.filter(c => c.trackId === id).map(c => ({ id: c.id, was: c.start, start: out[c.id] ?? c.start, duration: c.duration })).sort((a, b) => a.start - b.start)) {
      const start = Math.max(c.start, end - EPS > c.start ? end : c.start);
      if (Math.abs(start - c.was) > EPS) out[c.id] = start; else delete out[c.id];
      end = start + c.duration;
    }
  }
  return out;
}
