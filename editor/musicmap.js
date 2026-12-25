/* Đọc bài nhạc: phách nào nên cắt, chỗ nào đổi đoạn nên chuyển cảnh, và khớp nhát cắt đang có vào nhạc. Hàm thuần. */
import { musicScenes } from "./cuts.js";
import { SNAP, localMap, nearBeat, offBeat, timeAt } from "./beats.js";
const mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0;
export const TURNS = { lift: ["Cao trào", "flash"], up: ["Nhạc dâng", "zoom"], down: ["Nhạc lắng", "dissolve"] };
const isBar = (map, k) => ((k - map.bar) % 4 + 4) % 4 === 0;
/* Sức nặng của một phách: tiếng nhấn, đầu ô nhịp, đầu câu bốn ô. */
export const weightAt = (map, k) => k < 0 || k >= map.loud.length ? 0 : 0.5 * (map.accent[k] || 0) + (isBar(map, k) ? 0.3 : 0) + (((k - map.bar) % 16 + 16) % 16 === 0 ? 0.25 : 0) + (k === map.lift ? 0.6 : 0);
/* Chỗ đổi đoạn: so độ to trung bình hai ô trước và hai ô sau, chỉ xét đầu ô nhịp. Thời gian tính theo bài nhạc. */
export function turnsOf(map) {
  const L = map.loud, list = [];
  for (let k = 4; k < L.length - 3; k++) if (isBar(map, k)) { const d = mean(L.slice(k, k + 8)) - mean(L.slice(Math.max(0, k - 8), k)); if (Math.abs(d) > 0.15) list.push({ k, d, kind: d > 0 ? "up" : "down" }); }
  const out = map.lift >= 0 ? [{ k: map.lift, d: 9, kind: "lift" }] : [];
  for (const x of list.sort((a, b) => Math.abs(b.d) - Math.abs(a.d))) if (out.every(o => Math.abs(o.k - x.k) >= 8)) out.push(x);
  return out.sort((a, b) => a.k - b.k).map(x => ({ ...x, t: timeAt(map, x.k) }));
}
/* Gợi ý cho đoạn [from, from + seconds] của bài: cuts và turns theo giây của bài nhạc. */
export function musicPoints(map, from, seconds, shot = [0.9, 3.2]) {
  if (!map) return { cuts: [], turns: [] };
  const first = Math.max(0, nearBeat(map, from)), left = Math.min(seconds, (map.loud.length - first) * map.period), here = localMap(map, first, left);
  const scenes = left > map.period * 4 ? musicScenes({ map: here, from: first, seconds: left, shot, arc: [0.4, 0.5, 0.7, 0.9, 0.3], roles: ["", "", "", "", ""] }) : [], film = s => { const k = first + s / here.period, a = Math.floor(k + 1e-6); return timeAt(map, a) + (k - a) * here.period; };
  return { cuts: scenes.slice(1).map(s => film(s.start)), turns: turnsOf(map).filter(x => x.t > from + 0.3 && x.t < from + seconds - 0.3) };
}
/* Dời các nhát cắt đang có vào phách gần và mạnh nhất, giữ nguyên thứ tự và nội dung cảnh.
   shots: {duration, max}; start: giây của bài nhạc ứng với đầu phim. Trả về độ dài mới của từng cảnh. */
export function fitCuts(shots, map, start) {
  const n = shots.length, T = [];
  for (let k = Math.max(0, nearBeat(map, start)); T.length < 1200 && k < map.loud.length; k++) if (timeAt(map, k) - start > 0.2) T.push({ t: timeAt(map, k) - start, w: weightAt(map, k) });
  if (n < 2 || !T.length) return shots.map(s => s.duration);
  let at = 0, prev = [{ t: 0, s: 0, back: null }];
  for (let i = 0; i < n - 1; i++) {
    const s = shots[i], lo = Math.max(0.4, s.duration * 0.55), hi = Math.min(s.max ?? Infinity, s.duration * 1.7);
    at += s.duration;
    const next = [];
    for (const b of T) {
      if (Math.abs(b.t - at) > 2.5) continue;
      let best = null;
      for (const p of prev) { const d = b.t - p.t; if (d < lo - 1e-6 || d > hi + 1e-6) continue; const v = p.s + b.w - 1.4 * Math.abs(Math.log2(d / s.duration)) - 0.25 * Math.abs(b.t - at); if (!best || v > best.s) best = { t: b.t, s: v, back: p }; }
      if (best) next.push(best);
    }
    /* Cảnh quá ngắn hoặc hết hình thì giữ nguyên độ dài, các nhát sau vẫn khớp tiếp. */
    prev = next.length ? next : prev.map(p => ({ t: p.t + s.duration, s: p.s - 1, back: p }));
  }
  let node = prev.reduce((a, b) => b.s > a.s ? b : a);
  const ends = [];
  while (node.back) { ends.unshift(node.t); node = node.back; }
  return shots.map((s, i) => i === n - 1 ? s.duration : ends[i] - (ends[i - 1] || 0));
}
/* Bao nhiêu nhát cắt rơi đúng phách, lệch không quá 80 phần nghìn giây. */
export const onBeat = (cuts, map, start) => cuts.length ? offBeat(cuts, map, start).filter(d => d <= SNAP).length / cuts.length : 0;
