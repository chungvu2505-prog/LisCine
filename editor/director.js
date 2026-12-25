/* Đạo diễn: xem hết tư liệu, viết kịch bản 5 phần theo thể loại, chọn đoạn cho từng cảnh, rồi quyết định điểm cắt, chuyển cảnh, hiệu ứng, tốc độ. Hàm thuần.
   Căn cứ: Murch (cảm xúc, câu chuyện, nhịp, hướng mắt); bảng nối cỡ cảnh và hướng máy của "Energy-Based Shot Assembly" (arXiv 2511.02505);
   quy tắc Kuleshov nhảy hai nấc cỡ cảnh (arXiv 1907.07345); mở bằng khung rộng, "start wide" (Leake và cộng sự, Stanford 2017). */
import { alike, badShare, wave } from "./story.js";
import { styleOf, guessGenre } from "./styles.js";
import { cutStyle, cutKind, edgeScore } from "./cuts.js";
import { RAMPS, makeRamp, curveMean, sourceOffset, slowest } from "./ramp.js";
import { CAMERA, isMove } from "./analysis.js";
import { lean } from "./learn.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0, median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const hasFace = m => (m?.face?.v || 0) >= 0.45 && !m.face.back, EPS = 1e-6;
export const SIZES = ["cận chi tiết", "cận mặt", "trung cảnh", "toàn cảnh"];

/* ---------- Xem tư liệu ---------- */
/* Nét so với lúc nét nhất của chính clip đó: máy đang dò nét thì cả đoạn mờ cũng lộ ra. */
const bestSharp = new WeakMap();
function clear(file, m) {
  if (!bestSharp.has(file)) { const l = file.moments.map(x => x.sharp || 0).sort((a, b) => a - b); bestSharp.set(file, l[Math.floor(l.length * 0.85)] || 0); }
  const top = bestSharp.get(file), own = top && m.sharp !== undefined ? clamp(m.sharp / top * 1.15, 0, 1) : 1;
  return Math.min(m.crisp ?? 1, own, hasFace(m) ? m.face.clear ?? 1 : 1);
}
/* Đoạn [from, from + len] của một file nói lên điều gì. */
export function look(file, from, len) {
  const to = from + len, all = file.moments, l = all.filter(m => m.t >= from - 0.05 && m.t <= to + 0.05), m = l.length ? l : [all.reduce((a, b) => Math.abs(b.t - from) < Math.abs(a.t - from) ? b : a, all[0])];
  const faces = m.filter(hasFace), face = faces.length / m.length, size = median(faces.map(x => x.face.size)), eyes = l => { const f = l.filter(hasFace); return f.length ? { x: mean(f.map(x => x.face.x ?? 0.5)), y: mean(f.map(x => x.face.y ?? 0.4)) } : null; }, spread = mean(m.map(x => x.spread ?? 0.45)), count = {};
  for (const x of m) if (x.cam) count[x.cam] = (count[x.cam] || 0) + 1;
  const [cam, times] = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || ["", 0], main = times / m.length >= 0.5 ? cam : Object.keys(count).length > 2 ? "hand" : cam, end = m.slice(-Math.max(1, Math.round(0.4 / 0.2)));
  const crisp = m.map(x => clear(file, x)), top = m.reduce((a, b) => (b.wow ?? b.score) > (a.wow ?? a.score) ? b : a, m[0]), moving = isMove(main);
  /* Cú máy đi trọn: bắt đầu trong đoạn hoặc ngay trước đó, và dừng lại ở một hình nét. */
  const lands = moving && mean(end.map(x => x.go || 0)) < 0.6 * Math.max(...m.map(x => x.go || 0), 1) && mean(end.map(x => x.crisp ?? 1)) > 0.6;
  return {
    m, face, head: face > 0.4 ? size : 0, turn: mean(faces.map(x => x.face.turn || 0)), eyeIn: eyes(m.slice(0, 3)), eyeOut: eyes(m.slice(-3)), size: face > 0.4 ? size > 0.29 ? 1 : size > 0.13 ? 2 : 3 : spread < 0.42 ? 0 : spread > 0.52 ? 3 : 2, cam: main, moving, lands, top, motion: mean(m.map(x => x.motion)), crisp: mean(crisp), worst: Math.min(...crisp), steady: mean(m.map(x => x.steady ?? 0.6)),
    light: mean(m.map(x => x.light ?? 0.4)), open: Math.min(...crisp.slice(0, 2)), gaze: Math.max(0, ...m.map(x => x.kind === "gaze" ? x.face.front : 0)), peak: m.find(x => x.peak && x.motion > 0.35) || null, pop: mean(m.map(x => x.pop || 0)), sig: m[0].sig, last: m.at(-1).sig, bad: badShare(file, from, to), star: m.some(x => x.star), hold: mean(m.map(x => x.hold || 0)), go: mean(m.map(x => x.go || 0))
  };
}
/* Tổng kết tư liệu: tỷ lệ cảnh có người, cận, rộng, động, lặng; và các nhóm clip cùng bối cảnh. */
export function survey(files) {
  const all = files.flatMap(f => f.moments.filter(m => !m.bad)), n = Math.max(1, all.length), share = f => all.filter(f).length / n;
  const groups = [], of = new Map();
  for (const f of files) {
    const good = f.moments.filter(m => !m.bad && m.sig), sig = good[0]?.sig.map((_, i) => mean(good.map(m => m.sig[i]))) || null;
    let best = null, low = 0.055;
    if (sig) for (const g of groups) { const d = alike(g.sig, sig) - (g.last === files.indexOf(f) - 1 ? 0.015 : 0); if (d < low) { low = d; best = g; } }
    if (best) { best.files.push(f.id); best.last = files.indexOf(f); } else groups.push(best = { files: [f.id], sig, last: files.indexOf(f) });
    of.set(f.id, groups.indexOf(best));
  }
  let moves = 0;
  for (const f of files) f.moments.forEach((m, i) => { if (isMove(m.cam) && m.cam !== f.moments[i - 1]?.cam) moves++; });
  return { clips: files.length, seconds: files.reduce((s, f) => s + f.duration, 0), people: files.filter(f => f.moments.filter(hasFace).length > f.moments.length * 0.25).length, moves, face: share(hasFace), gaze: share(m => m.kind === "gaze"), detail: share(m => !hasFace(m) && (m.spread ?? 0.45) < 0.42), wide: share(m => !hasFace(m) && (m.spread ?? 0.45) > 0.52), move: share(m => isMove(m.cam)), action: share(m => m.motion > 0.75 && !isMove(m.cam)), calm: share(m => m.motion < 0.45), beauty: share(m => m.kind === "beauty"), groups, groupOf: of };
}

/* ---------- Kịch bản ---------- */
const HAVE = { face: s => s.face, gaze: s => s.gaze * 3, action: s => s.action * 1.5 + 0.05, detail: s => s.detail, wide: s => s.wide * 1.5, move: s => s.move * 1.5, beauty: s => s.beauty + 0.1, calm: s => s.calm };
const NEED = { face: "cảnh có người", gaze: "ánh mắt nhìn ống kính", action: "tay đang làm, hành động rõ", detail: "cận cảnh chi tiết", wide: "khung rộng thấy không gian", move: "cú lia hoặc đẩy máy" };
/* Dàn ý theo thể loại, rút gọn theo tư liệu thật có. custom: các phần người dùng đã sửa. */
export function writeScript(files, { genre = "", type = "", custom = null } = {}) {
  const facts = survey(files), id = genre || guessGenre(facts, type), style = styleOf(id), beats = (custom?.length ? custom : style.beats).map(b => ({ ...b, want: { ...b.want } }));
  const missing = Object.keys(NEED).filter(k => beats.some(b => (b.want[k] || 0) >= 0.3) && HAVE[k](facts) < 0.04);
  /* Tư liệu không có loại cảnh nào thì dồn mong muốn đó sang thứ gần nhất đang có. */
  const swap = { gaze: "face", face: "action", wide: "move", move: "beauty", action: "detail", detail: "beauty" };
  for (const b of beats) for (const k of missing) if (b.want[k]) { b.want[swap[k]] = (b.want[swap[k]] || 0) + b.want[k] * 0.7; delete b.want[k]; }
  const whole = beats.reduce((s, b) => s + b.share, 0) || 1;
  for (const b of beats) b.share /= whole;
  return { genre: id, guessed: !genre, fixed: !!custom?.length, beats, missing: missing.map(k => NEED[k]), facts: { clips: facts.clips, seconds: facts.seconds, people: facts.people, moves: facts.moves, places: facts.groups.length }, survey: facts };
}
/* Chia kịch bản thành các ô cảnh, độ dài theo năng lượng từng phần. */
export function layOut(script, target, { breath = 1, shot = null, gentle = false } = {}) {
  const style = styleOf(script.genre), [a, b] = shot || style.shot, lo = Math.min(a * breath, target / 6), hi = Math.max(lo * 1.4, Math.min(b * breath, target / (target <= 20 && gentle ? 4.6 : 3.2))), out = [];
  /* Phim quá ngắn cho đủ 5 phần thì bỏ bớt phần giữa, thà ít mà mỗi cảnh kịp thở. Kịch bản người dùng đã sửa thì giữ nguyên. */
  const beats = [...script.beats];
  while (!script.fixed && beats.length > 3 && target / beats.length < a * breath) { const mid = beats.slice(1, -1), peak = mid.reduce((x, y) => y.energy > x.energy ? y : x), drop = mid.filter(x => x !== peak).reduce((x, y) => y.share < x.share ? y : x); beats.splice(beats.indexOf(drop), 1); }
  const whole = beats.reduce((s, x) => s + x.share, 0);
  let at = 0;
  beats.forEach((beat, k) => {
    const room = beat.share / whole * target, one = hi * (lo / hi) ** clamp(beat.energy, 0, 1), n = Math.max(1, Math.round(room / one)), raw = Array.from({ length: n }, (_, i) => wave(out.length + i)), sum = raw.reduce((s, v) => s + v, 0);
    raw.forEach((w, i) => {
      const duration = room * w / sum;
      out.push({ start: at, duration, beat: k, role: beat.name, energy: clamp(beat.energy + (n > 1 ? 0.12 * (i / (n - 1) - 0.5) : 0), 0, 1), want: beat.want, first: !i, last: i === n - 1 });
      at += duration;
    });
  });
  return out;
}

/* ---------- Chọn đoạn ---------- */
/* Nối cỡ cảnh: nhảy hai nấc là đẹp nhất, cùng cỡ thì nhàm, từ chi tiết nhảy thẳng ra toàn cảnh thì hụt. */
export const STEP = [[0.45, 0.9, 1, 0.45], [1, 0.3, 0.8, 0.7], [1, 1, 0.4, 0.8], [0.4, 0.7, 1, 0.35]];
const AGAINST = { left: "right", right: "left", up: "down", down: "up", in: "out", out: "in" };
export const joinCam = (a, b) => !isMove(a) || !isMove(b) ? 0.6 : a === b ? 1 : AGAINST[a] === b ? 0 : 0.5;
/* Điểm riêng của một đoạn khi đặt vào một ô. */
export function rate(v, slot, { place = 0.5, along = 0.5, tell = 0.3, energetic = false, taste = null, gentle = false } = {}) {
  const w = slot.want || {}, wow = v.top.wow ?? v.top.score, steady = v.moving ? 0.6 + 0.4 * v.steady : v.steady;
  let s = 0.3 * steady + 0.3 * v.crisp + 0.55 * wow + 0.12 * (1 - Math.abs(v.light - 0.4) * 1.8) - 1.5 * v.bad - 0.9 * Math.max(0, 0.55 - v.worst) - 2 * Math.max(0, 0.2 - v.light) - (v.cam === "shake" ? 1.1 : 0) - (v.cam === "whip" && !energetic ? 0.35 : 0);
  s += (w.face || 0) * v.face + (w.gaze || 0) * Math.min(1, v.gaze * 2) + (w.action || 0) * (v.peak ? 1 : 0.6 * v.motion) + (w.beauty || 0) * (v.top.kind === "beauty" ? 1 : wow) + (w.detail || 0) * (v.size === 0 ? 1 : v.face > 0.4 ? -0.4 : 0.3) + (w.wide || 0) * (v.size === 3 ? 1 : v.size === 2 && v.face < 0.4 ? 0.45 : 0) + (w.move || 0) * (v.moving ? 1 : 0) + (w.calm || 0) * (1 - v.motion);
  /* Một cú máy có chủ ý và dừng đúng chỗ là hình có giá trị; bị cắt ngang giữa chừng thì phí. */
  s += v.moving ? (v.lands ? 0.22 : 0.05) * (0.5 + v.crisp / 2) : 0;
  s += tell * 0.7 * (1 - Math.min(1, Math.abs(place - along) * 1.7)) + (v.star ? 0.6 : 0);
  /* Đồ vật đang nằm trên tay: đúng là hành động, và là lúc người với vật gặp nhau. */
  if (v.hold) s += v.hold * (0.12 + 0.6 * (w.action || 0) + 0.6 * (w.face || 0));
  /* Phim chậm mà máy lia nhanh thì mắt không kịp nghỉ trên món đồ. */
  if (gentle) s -= 0.45 * clamp((v.go - 14) / 16, 0, 1);
  /* Sở thích học được từ những lần người dùng sửa. */
  if (taste) s += lean(v, taste);
  /* Hình quá đắt mà dùng sớm thì cao trào mất lực, trừ hook. */
  if (slot.energy < 0.6) s -= 0.18 * Math.max(0, wow - 0.55);
  return s;
}
/* Điểm nối hai đoạn. */
export function join(a, b, { same = false, sameGroup = false, newBeat = false, weights = {} } = {}) {
  let v = 0.3 * STEP[a.size][b.size] + 0.16 * joinCam(a.cam, b.cam);
  if (same) v -= 0.8;
  const gap = a.last && b.sig ? alike(a.last, b.sig) : 1;
  if (gap < 0.06) v -= 0.65;
  /* Trong một phần, ở lại cùng bối cảnh để thành một chuỗi; sang phần mới thì đổi bối cảnh. */
  v += sameGroup === !newBeat ? 0.12 : 0;
  if (a.face > 0.4 !== b.face > 0.4) v += 0.12 * (weights[a.face > 0.4 ? "gaze" : "react"] ?? 1);
  v += 0.12 * ((weights.action ?? 1) - 0.4) * Math.min(a.motion, b.motion) - (newBeat ? 0 : 0.1 * Math.abs(a.light - b.light));
  return v;
}
/* Chọn đoạn cho mọi ô cùng lúc (beam search). hints: gợi ý {fileId, t} của AI. pinned: cảnh người dùng đã khóa. */
export function cast(files, slots, { tell = 0.3, weights = {}, hints = [], pinned = new Map(), hook = null, hookPower = 0.45, openLight = 0, loop = null, energetic = false, flexible = true, width = 16, seed = 0, taste = null, gentle = false, cache = new Map() } = {}) {
  const facts = survey(files), n = files.length, order = new Map(files.map((f, i) => [f.id, i])), free = (f, from, to, used) => used.every(u => u.id !== f.id || Math.min(to, u.to) - Math.max(from, u.from) < 0.08 * (to - from));
  const windows = d => {
    const key = Math.round(d * 5);
    if (!cache.has(key)) cache.set(key, files.flatMap(f => {
      const len = Math.min(d, f.duration), step = Math.max(0.2, (f.duration - len) / 60), l = [];
      for (let t = 0; t <= f.duration - len + EPS; t += step) l.push({ f, from: t, len, v: look(f, t, len) });
      return l.length ? l : [{ f, from: 0, len, v: look(f, 0, len) }];
    }));
    return cache.get(key);
  };
  const taken = [...pinned.values()].map(p => ({ id: p.fileId, from: p.sourceIn, to: p.sourceIn + (p.sourceOut - p.sourceIn || p.duration) })), top = slots.reduce((m, s, i) => (s.energy ?? 0) > (slots[m].energy ?? 0) ? i : m, 0), end = slots.length - 1;
  const options = slots.map((s, i) => {
    /* Dựng theo kịch bản: phần này chỉ được lấy các clip thuộc cảnh đó. */
    const open = windows(s.duration), own = s.only ? open.filter(w => s.only.has(w.f.id)) : open;
    const along = slots.length > 1 ? i / (slots.length - 1) : 0.5, hint = hints[i], every = (own.length ? own : open).map(w => {
      const place = n > 1 ? order.get(w.f.id) / (n - 1) : 0.5;
      let v = rate(w.v, s, { place, along, tell, energetic, taste, gentle }) - (w.len < s.duration - 0.05 ? 0.6 * (1 - w.len / s.duration) : 0) - (w.f.duration > 3 && w.from + w.len > w.f.duration - 0.25 ? 0.2 : 0);
      if (hint && hint.fileId === w.f.id && hint.t >= w.from - 0.1 && hint.t <= w.from + w.len + 0.1) v += 1.1 - 0.5 * Math.abs((hint.t - w.from) / w.len - 0.45);
      if (i === 0 && hook && hook.fileId === w.f.id && hook.t >= w.from && hook.t <= w.from + w.len * 0.6) v += hookPower;
      if (s.like) v += (s.like.cam ? 0.3 * (s.like.cam === w.v.cam ? 1 : isMove(s.like.cam) === w.v.moving ? 0.4 : 0) : 0) + (s.like.size === undefined ? 0 : 0.35 * (1 - Math.abs(s.like.size - w.v.size) / 3)) + 0.25 * (1 - Math.abs((s.motion ?? 0.5) - w.v.motion));
      /* Khung đầu tiên người xem thấy phải nét và đủ sáng. */
      if (i === 0) v -= 3 * Math.max(0, 0.92 - w.v.open) + 1.5 * Math.max(0, 0.26 - w.v.m[0].light);
      if (i === top && slots.length > 3) v += 0.4 * (w.v.top.wow ?? 0.5);
      return { ...w, s: v + (seed ? 0.05 * Math.sin((order.get(w.f.id) + 1) * 12.9898 * seed + i * 78.233) : 0) };
    }).filter(w => free(w.f, w.from, w.from + w.len, taken)).sort((a, b) => b.s - a.s), fine = every.filter(w => w.v.bad < 0.5 && w.v.cam !== "shake"), lit = i === 0 && openLight ? (fine.length ? fine : every).filter(w => w.v.m.slice(0, 3).every(m => (m.light ?? 0.4) >= openLight)) : [], list = lit.length ? lit : fine.length ? fine : every, kept = [], per = new Map();
    /* Mỗi file góp vài đoạn khác nhau, để có nhiều phương án thật sự. */
    for (const w of list) { const c = per.get(w.f.id) || []; if (c.length < 3 && c.every(x => Math.abs(x - w.from) > w.len * 0.5)) { kept.push(w); per.set(w.f.id, [...c, w.from]); } if (kept.length >= 36) break; }
    return kept;
  });
  let beam = [{ score: 0, picks: [], used: [], count: new Map() }];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i], next = [];
    if (pinned.has(i)) { const p = pinned.get(i), f = files.find(x => x.id === p.fileId), v = f && look(f, p.sourceIn, p.duration); beam = beam.map(b => ({ ...b, picks: [...b.picks, { pin: p, f, from: p.sourceIn, len: p.duration, v }] })); continue; }
    for (const b of beam) {
      const last = b.picks.at(-1), first = b.picks[0], found = [];
      for (const w of options[i]) {
        if (!free(w.f, w.from, w.from + w.len, b.used)) continue;
        const times = b.count.get(w.f.id) || 0;
        let v = w.s - (n >= slots.length * 0.6 ? 0.42 : 0.2) * times;
        if (last?.v) v += join(last.v, w.v, { same: last.f.id === w.f.id, sameGroup: facts.groupOf.get(last.f.id) === facts.groupOf.get(w.f.id), newBeat: s.role !== slots[i - 1].role, weights });
        /* Cảnh cuối gọi lại bối cảnh của cảnh đầu: câu chuyện khép thành vòng. */
        if (i === end && first?.v && slots.length > 4 && first.f.id !== w.f.id && facts.groupOf.get(first.f.id) === facts.groupOf.get(w.f.id)) v += 0.15;
        /* Nối vòng: khung cuối giống khung đầu về sáng và màu. */
        if (loop && i === end && first?.v) v += 0.9 * loop(w.v.last, first.v.sig);
        found.push({ v, w });
      }
      found.sort((x, y) => y.v - x.v);
      for (const { v, w } of found.slice(0, 6)) next.push({ score: b.score + v, picks: [...b.picks, w], used: [...b.used, { id: w.f.id, from: w.from, to: w.from + w.len }], count: new Map(b.count).set(w.f.id, (b.count.get(w.f.id) || 0) + 1) });
      if (!found.length) next.push({ ...b, score: b.score - 2, picks: [...b.picks, null] });
    }
    beam = next.sort((a, b) => b.score - a.score).slice(0, width);
  }
  const picks = beam[0].picks.map((p, i) => p && { ...p, slot: i });
  return flexible ? picks.filter(Boolean) : picks;
}
/* Mỗi cảnh sống bao lâu là do nội dung: cú máy cần đi trọn, ánh mắt cần được giữ, chi tiết tĩnh thì xem xong là đi. */
export function timeShots(picks, slots, { grid = 0, target, offset = 0 }) {
  const wish = picks.map(p => {
    const d = slots[p.slot].duration;
    if (p.pin) return p.pin.duration;
    if (p.v.moving) { let a = p.from, b = p.from + p.len; const m = p.f.moments; for (const x of m) if (x.cam === p.v.cam && x.t > b && x.t < b + d * 0.7 && !x.bad) b = Math.max(b, x.t + 0.3); return clamp(b - a, d * 0.85, d * 1.6); }
    return d * (p.v.gaze > 0.15 ? 1.2 : p.v.face > 0.4 ? 1.08 : p.v.size === 0 && p.v.motion < 0.35 ? 0.85 : 1);
  }), loose = picks.reduce((s, p, i) => s + (p.pin ? 0 : wish[i]), 0), fixed = picks.reduce((s, p) => s + (p.pin ? p.pin.duration : 0), 0), k = loose ? clamp((target - fixed) / loose, 0.6, 1.5) : 1, out = [];
  let at = 0;
  const half = grid ? 30 / grid : 0;
  picks.forEach((p, i) => {
    let to = at + (p.pin ? wish[i] : Math.min(wish[i] * k, p.v ? p.f.duration : 1e9));
    /* Chốt nhát cắt vào phách; cảnh dài từ một phách trở lên thì ưu tiên phách chẵn. */
    if (half && !p.pin) { const unit = to - at >= half * 3 ? half * 2 : half, n = Math.round((to - offset) / unit); to = offset + n * unit; const same = l => l !== undefined && Math.abs(l - (to - at)) < 0.02; /* Ba cảnh dài bằng nhau liên tiếp nghe như máy đếm nhịp. */ if (same(out.at(-1)) && same(out.at(-2))) to += i % 2 || to - at < half * 1.5 ? half : -half; while (to - at < 0.38) to += half; if (to - at > p.f.duration + EPS) to = at + Math.max(half, Math.floor(p.f.duration / half + EPS) * half); }
    out.push(to - at);
    at = to;
  });
  return out;
}

/* ---------- Tốc độ, điểm vào, chuyển cảnh, hiệu ứng ---------- */
/* Khung quay được bao nhiêu hình mỗi giây thì chỉ làm chậm tới mức còn đủ hình, để đoạn chậm không giật. */
export const slowLimit = fps => fps ? clamp(24 / fps, 0.25, 1) : 0.6;
export function chooseRamp(p, d, slot, { amount, energetic, fps }) {
  if (!amount || d < 0.7 || p.pin) return null;
  const floor = slowLimit(fps), v = p.v, keep = r => { const points = r.points.map(x => Math.round(Math.max(floor, x) * 100) / 100); return Math.max(...points) - Math.min(...points) < 0.12 && Math.abs(points[0] - 1) < 0.12 ? null : { type: r.type, points }; };
  const strong = 35 + amount * 0.65;
  if (slot.ramp && !["none", "off"].includes(slot.ramp)) return keep(makeRamp(slot.ramp, strong));
  if (slot.ramp === "off") return null;
  if (slot.curve) return keep({ type: "custom", points: slot.curve.map(x => clamp(x ** (strong / 100), 0.2, 6)) });
  /* Cú máy dài mà ô ngắn: lướt nhanh đoạn đi, chậm lại khi tới đích. */
  if (v.moving && v.lands && p.f.duration - p.from > d * 1.4) return keep(makeRamp(energetic ? "in" : "in", energetic ? strong : strong * 0.45));
  if (v.peak?.motion > 0.5 && v.motion > 0.35 && slot.energy > 0.55) return keep(makeRamp(energetic ? "hero" : "slow", strong));
  if (energetic && slot.last && slot.energy > 0.5 && v.motion > 0.5) return keep(makeRamp("out", strong * 0.8));
  /* Nhịp êm: chỉ làm chậm nhẹ nét mặt, bàn tay, vật đẹp ở phần cảm xúc nhất. */
  if (!energetic && slot.energy > 0.6 && (v.face > 0.4 || v.top.kind === "beauty") && v.motion > 0.25) return keep(makeRamp("slow", strong));
  return null;
}
export function direct(picks, slots, lengths, { style, weights = {}, amounts, energetic, fpsOf = () => 0, liftSlot = -1 }) {
  const n = picks.length, byRamp = [], soft = [];
  let at = 0;
  const plan = picks.map((p, i) => { const s = slots[p.slot], d = lengths[i], x = { slot: p.slot, start: at, duration: d, fileId: p.pin?.fileId ?? p.f.id, sourceIn: p.from, transition: p.pin?.transition || "none", fx: p.pin?.fx, ramp: p.pin?.ramp || null, sfx: s.sfx, role: s.role, pinned: !!p.pin }; at += d; return x; });
  /* Tốc độ: ưu tiên chỗ có lý do rõ nhất, số cảnh theo mức của thể loại. */
  picks.forEach((p, i) => { const s = slots[p.slot], r = p.f && chooseRamp(p, lengths[i], s, { amount: amounts.ramp, energetic, fps: fpsOf(p.f.id) }); if (r) byRamp.push({ i, r, v: (s.ramp || s.curve ? 3 : 0) + (p.v.moving && p.v.lands ? 0.7 : 0) + (p.v.peak ? 0.8 : 0) + s.energy }); });
  /* Video sôi động mà không cảnh nào có đỉnh rõ: vẫn uốn một cảnh nhiều chuyển động nhất, gần cao trào nhất. */
  if (!byRamp.length && energetic && amounts.ramp >= 30 && !slots.some(s => s.transition !== undefined)) {
    const c = picks.flatMap((p, i) => { const r = p.pin || !p.v || lengths[i] < 0.6 ? null : makeRamp("in", 35 + amounts.ramp * 0.4); if (!r) return []; const floor = slowLimit(fpsOf(p.f.id)), points = r.points.map(x => Math.round(Math.max(floor, x) * 100) / 100); return p.f.duration >= lengths[i] * curveMean({ points }) + 0.05 ? [{ i, r: { type: r.type, points }, v: p.v.motion + slots[p.slot].energy }] : []; }).sort((a, b) => b.v - a.v)[0];
    if (c) byRamp.push(c);
  }
  byRamp.sort((a, b) => b.v - a.v);
  for (const { i, r } of byRamp.slice(0, Math.max(1, Math.round(n * amounts.ramp / 100)))) if (picks[i].f.duration >= lengths[i] * curveMean(r) + 0.05) plan[i].ramp = r;
  /* Điểm vào: dò quanh đoạn đã chọn, tính cả hai mép cắt và điểm rơi của đỉnh hành động. */
  const info = picks.map(p => p.v), edge = (f, t) => { const m = f.moments.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, f.moments[0]), g = k => f.moments.reduce((a, b) => Math.abs(b.t - t - k) < Math.abs(a.t - t - k) ? b : a, f.moments[0]).motion; return { p: g(-0.22), m: m.motion, n: g(0.22), crisp: clear(f, m), face: hasFace(m) }; }, span = i => plan[i].duration * curveMean(plan[i].ramp), ends = i => ({ file: picks[i].f, in: plan[i].sourceIn, out: plan[i].sourceIn + span(i) }), ok = i => i >= 0 && i < n && picks[i].f?.moments.length > 2, kind = i => !ok(i) || i && !ok(i - 1) ? "plain" : cutKind(i ? ends(i - 1) : null, ends(i), weights, picks[i].slot === liftSlot && i > 0).kind;
  picks.forEach((p, i) => {
    if (p.pin || !ok(i)) { if (!p.pin && p.f) plan[i].sourceIn = clamp(p.from, 0, Math.max(0, p.f.duration - span(i))); return; }
    const seek = () => {
    const f = p.f, len = span(i), kin = kind(i), kout = i + 1 < n ? kind(i + 1) : "breath", r = plan[i].ramp, peak = p.v.peak || (p.v.gaze > 0.15 ? p.v.top : null), drop = sourceOffset({ duration: plan[i].duration, ramp: r, speed: 1 }, slowest(r) * plan[i].duration);
    let best = clamp(p.from, 0, Math.max(0, f.duration - len)), top = -Infinity;
    for (let k = -18; k <= 18; k++) {
      const from = clamp(p.from + (p.len - len) * 0.35 + k * 0.08, 0, Math.max(0, f.duration - len)), v = look(f, from, len);
      let s = 0.8 * rate(v, slots[p.slot], { energetic }) + 0.7 * edgeScore("in", kin, edge(f, from)) + 0.7 * edgeScore("out", kout, edge(f, from + len)) - 0.006 * Math.abs(k) - (i ? 0.9 : 3) * Math.max(0, 0.92 - v.open) - (f.duration > 3 && from + len > f.duration - 0.25 ? 0.25 : 0);
      if (peak) s += (peak.t < from + 0.1 * len || peak.t > from + 0.92 * len ? -0.5 : 0) + (r ? -0.35 * Math.min(1, Math.abs(from + drop - peak.t)) : 0);
      plan.forEach((o, j) => { if (j !== i && o.fileId === f.id) s -= 4 * Math.max(0, Math.min(from + len, o.sourceIn + span(j)) - Math.max(from, o.sourceIn)) / len; });
      if (s > top + 1e-9) { top = s; best = from; }
    }
    plan[i].sourceIn = best;
    info[i] = look(f, best, len);
    };
    seek();
    /* Uốn tốc độ lấy thêm hình ở nguồn; nếu phần lấy thêm bị mờ hay hỏng thì bỏ uốn, giữ hình sạch. */
    if (plan[i].ramp && (info[i].worst < 0.5 || info[i].bad > 0)) { const had = plan[i].ramp, was = plan[i].sourceIn, seen = info[i]; plan[i].ramp = null; seek(); if (info[i].worst <= seen.worst + 0.05 && info[i].bad >= seen.bad) { plan[i].ramp = had; plan[i].sourceIn = was; info[i] = seen; } }
  });
  plan.forEach((x, i) => { x.cut = i ? kind(i) : "hook"; });
  /* Chuyển cảnh phải có lý do: đổi phần, hai cú máy cùng hướng, hoặc khép lại. Còn lại cắt thẳng. */
  const given = slots.some(s => s.transition !== undefined);
  if (given) plan.forEach((x, i) => { if (!x.pinned) x.transition = i ? slots[x.slot].transition || "none" : "none"; });
  else if (amounts.rate > 0) {
    const allow = style.soft;
    for (let i = 1; i < n; i++) {
      if (plan[i].pinned || !info[i] || !info[i - 1] || picks[i].slot === liftSlot) continue;
      const a = info[i - 1], b = info[i], turn = plan[i].role !== plan[i - 1].role, along = isMove(a.cam) && a.cam === b.cam, side = ["left", "right"].includes(a.cam), calm = a.motion < 0.55 && b.motion < 0.6, last = plan[i].role === plan.at(-1).role && turn, short = Math.min(lengths[i], lengths[i - 1]);
      const add = (type, v, why) => { if (allow.includes(type) && short > (type === "whip" || type === "flash" ? 0.45 : 0.9)) soft.push({ i, type, v: v - 0.12 * allow.indexOf(type), why }); };
      if (along && side) { add("whip", 1.1, "hai cú lia cùng hướng nối thành một"); add("slide", 0.85, "hai cú lia cùng hướng"); }
      if (a.cam === "in" && turn) add("zoom", 1, "đẩy máy xuyên sang cảnh sau");
      if (last && !energetic) add("black", 1.05, "khép lại câu chuyện");
      if (turn) { add("dissolve", calm ? 0.95 : 0.55, "sang phần mới, nhịp còn êm"); add("light", b.light > 0.42 ? 0.9 : 0.6, "sang phần mới, ánh sáng dẫn mắt"); add("blur", 0.75, "sang phần mới"); add("slide", 0.6, "sang phần mới"); add("zoom", energetic ? 0.8 : 0.4, "lao vào phần mới"); if (slots[plan[i].slot].energy > 0.8) add("flash", 1, "bật lên đúng cao trào"); }
      else if (calm && lengths[i] > 2.2) add("dissolve", 0.35, "thời gian trôi");
    }
    soft.sort((x, y) => y.v - x.v);
    /* Dùng ít thì mới đắt: tối đa khoảng một phần ba số nhát cắt, không đứng sát nhau, đổi kiểu khi có thể. */
    const most = Math.round((n - 1) * amounts.rate / 100 * 0.8), put = new Map();
    for (const c of soft) { if (put.size >= most) break; if (put.has(c.i) || put.has(c.i - 1) || put.has(c.i + 1)) continue; if ([...put.values()].filter(x => x.type === c.type).length > Math.max(1, most * 0.6)) continue; put.set(c.i, c); }
    for (const [i, c] of put) { plan[i].transition = c.type; plan[i].turn = c.why; }
  }
  /* Hiệu ứng: máy đã chuyển động thì để yên; cảnh tĩnh giữ lâu thì đẩy hoặc kéo rất chậm; nhấn theo nhịp chỉ ở cao trào của video sôi động. */
  const fxLeft = { n: Math.round(n * Math.min(1, amounts.vfx / 100 * 1.6)) };
  plan.map((x, i) => ({ x, i, d: x.duration })).sort((a, b) => slots[b.x.slot].energy * 0.4 + b.d - slots[a.x.slot].energy * 0.4 - a.d).forEach(({ x, i, d }) => {
    if (x.pinned) return;
    const s = slots[x.slot], v = info[i];
    /* Sao chép từ mẫu; mẫu đẩy máy mà cảnh của mình vốn đã có cú máy thì không chồng thêm phóng. */
    if (s.fx !== undefined) { const type = s.fx?.type ?? s.fx; x.fx = { type: !amounts.vfx || v?.moving && ["zoom", "out"].includes(type) ? "none" : type, amount: amounts.vfx }; return; }
    let type = "none";
    if (v && amounts.vfx && !x.ramp && fxLeft.n > 0) { if (energetic && s.energy > 0.9 && d < 1.4) type = "pulse"; else if (!v.moving && d > 1.3 && v.motion < 0.7) type = v.face > 0.4 || v.size === 3 || s.energy > 0.6 ? "zoom" : i === n - 1 || i % 2 ? "out" : "zoom"; }
    if (type !== "none") fxLeft.n--;
    x.fx = { type, amount: Math.round(clamp(amounts.vfx * (type === "zoom" || type === "out" ? 0.8 + 0.12 * d : 1), 0, 100)) };
  });
  plan.forEach((x, i) => { x.see = info[i] || null; });
  return plan;
}

/* ---------- Viết ra lời ---------- */
const FEEL = { gaze: "nhìn vào ống kính", face: "nét mặt", reveal: "vừa lộ diện", action: "đỉnh động tác", beauty: "vật nổi bật", calm: "khoảng lặng" };
export function describeShot(v, labels = []) {
  if (!v) return "ảnh tĩnh";
  const who = labels.length ? labels.slice(0, 2).join(", ") : v.face > 0.4 ? "nhân vật" : v.size === 0 ? "chi tiết" : "không gian và đồ vật", feel = FEEL[v.top.kind];
  return [`${SIZES[v.size][0].toUpperCase()}${SIZES[v.size].slice(1)}`, who === "chi tiết" && v.size === 0 ? "" : who, feel && !(who === "nhân vật" && feel === "nét mặt") ? feel : "", CAMERA[v.cam] && v.cam !== "hand" && v.cam !== "shake" ? CAMERA[v.cam] : ""].filter(Boolean).join(", ");
}
const list = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " và " + l.at(-1);
export function tellScript(script, plan, labelsOf = () => []) {
  const f = script.facts, beats = script.beats.map(b => ({ name: b.name, idea: b.idea, shots: [] }));
  for (const x of plan) { const b = beats.find(b => b.name === x.role); if (b) b.shots.push({ at: x.start, seconds: x.duration, fileId: x.fileId, from: x.sourceIn, text: describeShot(x.see, labelsOf(x.fileId)), turn: x.turn || "", ramp: x.ramp ? RAMPS[x.ramp.type][0].toLowerCase() : "" }); }
  const has = [f.people && `${f.people} clip có người`, f.moves && `${f.moves} cú máy có chủ ý`, f.places > 1 && `${f.places} bối cảnh`].filter(Boolean);
  const live = beats.filter(b => b.shots.length);
  return { logline: live.length > 2 ? `${live.map(b => b.name).join(" → ")}. Mở đầu: ${live[0].shots[0].text.toLowerCase()}. Khép lại: ${live.at(-1).shots.at(-1).text.toLowerCase()}.` : live[0]?.idea || "", facts: `Đã xem ${f.clips} clip, ${Math.round(f.seconds)} giây${has.length ? ": " + list(has) : ""}.`, beats: live, missing: script.missing };
}
export const weightsOf = genre => cutStyle(styleOf(genre).cut)?.cuts || {};
export const isEnergetic = genre => styleOf(genre).cut === "hook" || ["event", "travel"].includes(genre);
