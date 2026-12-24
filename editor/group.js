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
