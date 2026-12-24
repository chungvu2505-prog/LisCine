/* Soạn nhạc phim: một chủ đề hát được, hòa âm có căng có giải, dàn nhạc vào dần, cường độ đi theo cảm xúc của bản dựng. Hàm thuần.
   Căn cứ: nghiên cứu cảm giác nổi da gà (Sloboda 1991; Guhn 2007; Grewe 2007; Bannister 2018) gắn với đoạn dâng, nhạc cụ mới vào, nốt trì hoãn, hợp âm bất ngờ, một tiếng solo đối lại cả dàn;
   nhạc phim đổi theo cảm xúc trong cảnh (Berklee). Chủ đề và hòa âm đều do máy viết mới, không lấy giai điệu có sẵn. */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), mix = (a, b, q) => a + (b - a) * clamp(q, 0, 1);
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], PENTA = [0, 3, 5, 7, 10];
/* solo: người kể mở đầu và khép lại. lead: chủ đề ở thân bài. high: hát chồng quãng tám ở cao trào. counter: bè đối. figure: hình đệm. */
export const SCORES = {
  "emotional theme": { name: "Chủ đề cảm xúc", tempo: [64, 78], scale: MINOR, solo: "piano", lead: "cello", high: "violin", counter: "horn", pads: ["legato"], glow: ["ooh"], figure: ["soft", "flow"], drums: "heart" },
  "epic orchestral": { name: "Sử thi dàn nhạc", tempo: [78, 96], scale: MINOR, solo: "oboe", lead: "horn", high: "violin", counter: "cello", pads: ["legato"], glow: ["choir", "brass"], figure: ["cello", "drive"], drums: "war" },
  "ancient empire": { name: "Đế chế cổ đại", tempo: [74, 90], scale: DORIAN, solo: "panflute", lead: "panflute", high: "dulcimer", counter: "cello", pads: ["legato"], glow: ["ooh"], figure: ["kalimba", "tribal"], drums: "tribe", drone: true, bend: 160 },
  "intimate piano": { name: "Piano tâm sự", tempo: [62, 76], scale: MAJOR, solo: "soft", lead: "piano", high: "violin", counter: "cello", pads: ["legato"], glow: ["legato"], figure: ["soft", "flow"], drums: "none" },
  "eastern memory": { name: "Hoài niệm Á Đông", tempo: [58, 72], scale: PENTA, solo: "bamboo", lead: "violin", high: "bamboo", counter: "cello", pads: ["legato"], glow: ["ooh"], figure: ["guzheng", "ripple"], drums: "temple", drone: true, bend: 180 }
};
/* Những thể loại nên dùng nhạc phim khi người dùng chưa chọn phong cách. */
export const FILMIC = new Set(["film", "luxury", "zen", "travel", "reveal"]);
export const styleName = k => SCORES[k]?.name || k;
export function pickStyle(genre, styles, seed) { const film = styles.filter(k => SCORES[k]), list = FILMIC.has(genre) && film.length ? film : styles; return list[seed % list.length]; }
const DRUMS = {
  none: [], heart: [["taiko.36", "5.......3.......", 0.78, 0]], temple: [["taiko.36", "6...............", 0.5, 0], ["live.blocklo", "......3.....2...", 0.6, 0.3], ["taiko.48", "........4.....3.", 0.82, -0.2]],
  war: [["taiko.36", "9.......7..5....", 0.5, 0], ["taiko.43", "....5.5.....5.56", 0.66, -0.3], ["taiko.48", "..3...3...3...44", 0.84, 0.3], ["hall.snare", "..........3.3434", 0.92, 0.15]],
  tribe: [["taiko.36", "8.....5.6..4....", 0.42, 0], ["live.congalo", "..5...6...5..6.4", 0.3, -0.35], ["live.conga", "....6..4....6.44", 0.46, 0.35], ["live.shaker", "3.2.3.2.3.2.3.2.", 0.26, 0.5], ["live.block", "4...2...4..2..2.", 0.62, -0.5], ["taiko.55", "......4.....4.5.", 0.8, 0.2]]
};
/* Quãng giọng đẹp nhất của từng nhạc cụ khi hát chủ đề. */
const SING = { brass: 60, piano: 74, soft: 74, cello: 59, horn: 60, violin: 77, oboe: 71, panflute: 74, bamboo: 74, dulcimer: 72, guzheng: 69 };
const VIBRATO = { violin: 16, cello: 13, oboe: 9, panflute: 12, bamboo: 15, horn: 4 }, SUNG = new Set(["cello", "horn", "violin", "oboe", "panflute", "bamboo"]);
/* Tiết tấu từng ô, tính bằng phách. Ý nhạc hai ô, sau đó nhắc lại, chia nhỏ, rồi nghỉ. */
const IDEAS = [[[3, 1], [4]], [[1.5, 0.5, 2], [3, 1]], [[2, 1, 1], [4]], [[1, 1, 2], [3, 1]], [[2, 2], [2.5, 0.5, 1]]], RUNS = [[1.5, 0.5, 1, 1], [1, 1, 1, 1], [2, 1, 1], [1, 0.5, 0.5, 2]];
/* Đường đi của chủ đề trong tám ô: ngỏ lời, nhắc lại cao hơn một bậc, dâng tới một đỉnh duy nhất ở ô sáu, rồi hạ về. */
const SHAPES = [[0, 2, 1, 3, 4, 6, 3, 0], [2, 0, 3, 1, 4, 6, 4, 2], [0, 1, 2, 2, 5, 6, 3, 1]];

const near = (ladder, n, ok) => { let best = 0, low = 99; ladder.forEach((x, i) => { if (ok && !ok(x)) return; const d = Math.abs(x - n); if (d < low) { low = d; best = i; } }); return best; };
export function theme(rand, chords, key, scale, centre, big = false) {
  const ladder = [], pick = l => l[Math.floor(rand() * l.length)], idea = pick(IDEAS), run = pick(RUNS), run2 = pick(RUNS), own = pick(SHAPES), shape = big ? [3, 6, 4, 5, 6, 7, 4, 2] : own, leap = 3 + Math.floor(rand() * 2);
  for (let n = centre - 12; n <= centre + 14; n++) if (scale.includes(((n - key) % 12 + 12) % 12)) ladder.push(n);
  const has = c => n => c.tones.slice(0, 3).some(x => ((n - key - c.root - x) % 12 + 12) % 12 === 0), base = near(ladder, centre - 4) + (big ? 2 : 0), step = scale.length < 6 ? 0.72 : 1, rhythm = b => [idea[0], idea[1], idea[0], idea[1], run, run2, [1.5, 0.5, 1, 1], [4]][b % 8];
  const aim = b => { const c = chords[b % chords.length]; return near(ladder, ladder[clamp(base + Math.round(shape[b % 8] * step), 0, ladder.length - 1)], has(c)); };
  return chords.map((c, b) => {
    const r = rhythm(b), from = aim(b), to = b + 1 < chords.length ? aim(b + 1) : aim(b), out = [];
    /* Nốt trì hoãn: vào phách mạnh cao hơn hợp âm một bậc rồi hạ xuống. Đây là chỗ nhạc "nhói". */
    const lean = r.length > 1 && b % 2 === 1 && from + 1 < ladder.length && ladder[from + 1] - ladder[from] <= 2;
    let at = 0, i = lean ? from + 1 : from;
    r.forEach((len, k) => {
      out.push({ beat: at, len, note: ladder[clamp(i, 0, ladder.length - 1)], lean: lean && k === 0, top: b % 8 === 5 && k === 0 });
      at += len;
      const left = r.length - k - 1;
      if (!left) return;
      if (lean && k === 0) { i = from; return; }
      /* Ý mở đầu nhảy một quãng rộng rồi đi liền bậc ngược lại, như một tiếng gọi. */
      if (b % 4 === 0 && k === 0) { i = Math.min(ladder.length - 1, i + leap); return; }
      const gap = to - i; i += gap === 0 ? (rand() < 0.5 ? 1 : -1) : Math.sign(gap) * Math.min(Math.abs(gap), Math.max(1, Math.round(Math.abs(gap) / (left + 1))));
    });
    return out;
  });
}
/* Cường độ 0–1 tại mỗi thời điểm: khung bốn chặng, cộng cảm xúc từng cảnh của bản dựng. */
export function feeling(sections, energy, feel = []) {
  const span = { intro: [0.9, 1.15], bodyA: [0.82, 1.1], bodyB: [0.88, 1.24], climax: [1, 1.02], outro: [1.05, 0.55] };
  const mood = t => { if (feel.length < 2) return 0.5; let s = 0, w = 0; for (const f of feel) { const g = Math.exp(-0.5 * ((t - f.t) / 1.6) ** 2); s += g * f.e; w += g; } return w > 1e-6 ? s / w : 0.5; };
  return t => { const x = sections.find(k => t < k.end) || sections.at(-1), q = clamp((t - x.start) / Math.max(0.1, x.end - x.start), 0, 1), [a, b] = span[x.id]; return clamp((energy[x.id] ?? 0.5) * mix(a, b, q) + (x.id === "climax" ? 0 : 0.2 * (mood(t) - 0.5)), 0.12, 1); };
}
/* Viết toàn bộ phần thân. add(lớp, nhạc cụ, giây, độ dài, nốt, lực, trái phải, sắc thái). */
export function writeScore({ style, sections, progress, key, at, bpm, add, rand, voice, controls, energy, feel, duration }) {
  const s = SCORES[style], level = feeling(sections, energy, feel), quiet = controls.space < 34, beat = 60 / bpm, bars = [];
  for (const x of sections) {
    const n = Math.ceil((x.to - x.from) / 4), own = progress[x.id], out = x.id === "outro";
    for (let b = 0; b < n; b++) { const from = x.from + b * 4, size = Math.min(4, x.to - from); bars.push({ x, b, n, from, size, chord: out ? own[Math.min(own.length - 2, Math.floor(b * (own.length - 1) / n))] : own[b % own.length] }); }
  }
  const top = sections.find(x => x.id === "climax"), before = sections.find(x => x.id === "bodyB") || sections[1];
  /* Nín thở: gần một phách im lặng ngay trước cao trào, chỉ còn tiếng vang. */
  const hush = controls.arc !== "flat" && top && top.start - before.start > beat * 5 ? [top.start - beat * 0.85, top.start] : null;
  const put = (l, i, t, d, n, v, p = 0, x = {}) => { if (hush && t < hush[1] - 0.02) { if (t >= hush[0] - 0.02) return; d = Math.min(d, hush[0] - t); } add(l, i, t, d, n, v, p, x); };

  /* ---------- Lớp nền: nốt chung giữa hai hợp âm được ngân tiếp, không đánh lại ---------- */
  let last = null;
  const held = new Map(), stop = (id, t) => { const h = held.get(id); if (!h) return; held.delete(id); const a = level(h.t), b = level(t); put(h.l, h.i, h.t, t - h.t + 0.3, h.n, h.v * (0.42 + 0.5 * Math.max(a, b)), h.p, { s: [clamp((0.42 + 0.5 * a) / (0.42 + 0.5 * Math.max(a, b)), 0.3, 1) * (h.first ? 0.6 : 1), clamp((0.42 + 0.5 * b) / (0.42 + 0.5 * Math.max(a, b)), 0.3, 1)] }); };
  const lines = [];
  bars.forEach((bar, k) => {
    const { x, chord, from, size } = bar, t = at(from), end = at(from + size), e = level((t + end) / 2), notes = last = voice(chord, key, last, 59, 4), third = notes.find(n => [3, 4].includes(((n - key - chord.root) % 12 + 12) % 12));
    /* Hợp âm treo rồi mới giải: bè giữa giữ quãng bốn nửa ô, sau đó hạ về quãng ba. */
    const hang = third && size === 4 && (bar.b % 4 === 1 || x.id === "climax" && bar.b % 2 === 0) && e > 0.38 && chord.kind !== "s4", want = new Map();
    if (x.id !== "intro" || k > 0 || s.drone) for (const inst of s.pads) notes.forEach((n, i) => { if (hang && n === third) return; want.set(inst + n, { l: "pad", i: inst, n, v: 0.8, p: (i / 3 - 0.5) * 0.9 }); });
    if (e > 0.84) for (const inst of s.glow) notes.slice(-3).forEach((n, i) => want.set("+" + inst + n, { l: "pad", i: inst, n: n + (inst === "brass" ? 0 : n < 62 ? 12 : 0), v: inst === "brass" ? 0.5 : 0.62, p: (1 - i) * 0.5 }));
    const root = key + chord.root, low = (chord.bass === undefined ? root : key + chord.bass), foot = low - 12 * Math.ceil((low - 43) / 12);
    if (x.id !== "intro" || s.drone) { want.set("bass" + foot, { l: "low", i: "cello", n: Math.max(36, foot + (foot < 36 ? 12 : 0)), v: 0.92, p: 0 }); if (e > 0.6) want.set("deep" + foot, { l: "low", i: "sub", n: foot, v: 0.42, p: 0 }); }
    for (const [id, h] of [...held]) if (!want.has(id) || t - h.t > 11 || x === top && !bar.b) stop(id, t);
    for (const [id, w] of want) if (!held.has(id)) held.set(id, { ...w, t, first: !k });
    if (hang) { const up = third + (((third - key - chord.root) % 12 + 12) % 12 === 3 ? 2 : 1), v = 0.4 + 0.34 * e, half = at(from + 2), inst = e > 0.55 ? s.counter : s.pads[0]; put(inst === s.pads[0] ? "pad" : "tune", inst, t, half - t + 0.08, up, v, -0.3, { s: [0.7, 1], vib: VIBRATO[inst] || 0 }); put(inst === s.pads[0] ? "pad" : "tune", inst, half, end - half + 0.15, third, v * 0.86, -0.3, { s: [1, 0.72], vib: VIBRATO[inst] || 0 }); }
    lines.push({ ...bar, t, end, e, notes, foot, hang });
  });
  for (const id of [...held.keys()]) stop(id, at(bars.at(-1).from + bars.at(-1).size));

  /* ---------- Hình đệm ---------- */
  const [figure, how] = s.figure;
  for (const L of lines) {
    const { x, from, size, e, notes, foot, chord } = L, up = [foot + 12, foot + 19, ...notes.map(n => n + (n < 58 ? 12 : 0)).sort((a, b) => a - b)], out = x.id === "outro", hit = (step, n, len, v, p = 0, more = {}) => { if (step < size * 4) put("tune", figure, at(from + step / 4) + (rand() - 0.5) * 0.016, Math.max(0.08, len * beat / 4), n, v * (0.5 + 0.5 * e), p, more); };
    if (how === "flow") { if (x.id === "intro" && L.b > 0 && s.solo === "piano" || x.id !== "intro") for (const [i, j] of [0, 1, 2, 3, 4, 3, 5, 3].entries()) if (e > 0.45 || i % 2 === 0) hit(i * 2, up[Math.min(j, up.length - 1)], i ? 5 : 12, (i ? 0.33 + 0.05 * (i % 3) : 0.52) * (out ? 0.8 : 1), (i / 7 - 0.5) * 0.5); }
    else if (how === "drive") { if (e > 0.42 && !out) for (let i = 0; i < 16; i += e > 0.72 ? 1 : 2) hit(i, [foot + 12, foot + 12, foot + 19, foot + 12, foot + 24, foot + 12, foot + 19, foot + 12][(e > 0.72 ? i : i / 2) % 8], 0.9, i % 4 ? 0.42 : 0.7, 0.25, { a: 0.012 }); if (e > 0.42 && !out) for (const i of [0, 6, 12]) put("tune", "pizz", at(from + i / 4), 0.4, notes.at(-2) + 12, i < size * 4 ? 0.36 * e : 0, -0.3); }
    else if (how === "tribal") { const P = [0, 7, 10, 12, 15, 19].map(n => key + 12 + n), beatIn = x.id === "intro" ? [0, 6, 10] : e > 0.6 ? [0, 3, 4, 6, 8, 10, 11, 14] : [0, 3, 6, 8, 11, 14]; for (const [i, step] of beatIn.entries()) hit(step, P[[0, 2, 1, 3, 1, 4, 2, 3][(i + L.b * 3) % 8]], 6, step % 8 ? 0.46 : 0.64, i % 2 ? 0.35 : -0.3); }
    else if (how === "ripple") { const P = notes.map(n => n + 12); for (const [i, step] of (e > 0.55 ? [0, 1, 2, 3, 6, 8, 11, 14] : [0, 1, 2, 8, 11]).entries()) hit(step, step === 0 ? foot + 12 : P[(i + L.b) % P.length], 9, step ? 0.44 : 0.62, (i % 4 - 1.5) * 0.25); }
  }

  /* ---------- Chủ đề: cùng một giai điệu đi suốt phim, mỗi lần trở lại lớn hơn ---------- */
  const seedOf = (() => { const v = rand(); return () => { let k = Math.floor(v * 1e6) + 11; return () => (k = k * 16807 % 2147483647) / 2147483647; }; })();
  const sing = (list, inst, { shift = 0, gain = 1, pan = 0.1, from = 0, some = () => true, late = 0, big = false } = {}) => {
    const tune = theme(seedOf(), Array.from({ length: from + list.length }, (_, i) => list[Math.max(0, i - from)].chord), key, s.scale, SING[inst] || 72, big).slice(from), long = SUNG.has(inst);
    list.forEach((L, b) => tune[b].forEach((m, k) => {
      if (m.beat >= L.size || !some(L, m)) return;
      const t0 = at(L.from + m.beat), len = at(L.from + Math.min(L.size, m.beat + m.len)) - t0, e = level(t0), first = k === 0 && b === 0;
      put("tune", inst, t0 + late + (rand() - 0.5) * 0.02 + (m.lean ? 0.015 : 0), len + (long ? 0.09 : 0.5), m.note + shift, gain * (long ? 1 : 1.3) * (0.5 + 0.42 * e) * (m.lean || m.top ? 1.12 : m.beat % 2 ? 0.88 : 1), pan, long ? { s: len > beat * 1.6 ? [0.68, 1] : [0.86, 0.95], vib: len > 0.5 ? VIBRATO[inst] || 0 : 0, ...(s.bend && len > 0.6 && (m.lean || first || b % 2 === 0 && k === 0) && { bend: -s.bend }) } : {});
    }));
  };
  const part = id => lines.filter(L => L.x.id === id);
  if (!quiet || s.solo !== "piano") sing(part("intro"), s.solo, { gain: 0.72, pan: 0 });
  const A = part("bodyA"), B = part("bodyB"), C = part("climax"), K = part("outro");
  sing(A, quiet ? s.solo : s.lead, { gain: quiet ? 0.42 : 0.95, some: (L, m) => !quiet || m.len >= 2 });
  if (!quiet) {
    sing(B, s.lead, { gain: 0.92, from: 4 });
    /* Nhạc cụ thứ hai vào ở thân bài 2, hát đáp ở quãng cao. */
    sing(B, s.high, { gain: 0.5, from: 4, pan: -0.25, late: 0.012, some: L => L.b >= Math.ceil(B.length / 2) });
    sing(C, s.lead, { gain: 1.04, pan: 0.15, big: true }); sing(C, s.high, { gain: 0.96, pan: -0.15, late: 0.008, big: true });
    if (s.drums === "war") sing(C, "brass", { gain: 0.6, pan: 0.35, big: true });
  }
  sing(K.slice(0, 2), s.solo, { gain: 0.66, pan: 0, some: (L, m) => m.beat < 3 });

  /* ---------- Trống và điểm nhấn ---------- */
  const soft = controls.tight < 20;
  for (const L of lines) if (L.x.id !== "intro") {
    for (const [inst, line, need, pan] of DRUMS[s.drums]) if (L.e >= need) for (let step = 0; step < L.size * 4; step++) { const q = line[step]; if (q === "." || soft && step % 8 || L.x.id === "outro" && (step > 9 || L.b === L.n - 1 && step > 3)) continue; put("beat", inst, at(L.from + step / 4) + (rand() - 0.5) * 0.012, 0.6, 0, Number(q) / 9 * (0.42 + 0.58 * L.e) * (0.9 + rand() * 0.18), pan); }
    if (s.drums === "war" && L.e > 0.6 && L.b % 2 === 0) put("low", "timpani", at(L.from), 1.6, L.foot < 36 ? L.foot + 12 : L.foot, 0.5 * L.e);
  }
  if (top) {
    const rise = Math.min(beat * 6, (top.start - before.start) * 0.8, 5), end = hush ? hush[0] : top.start;
    add("fx", "swell", Math.max(0, end - rise), rise, 0, 0.4);
    if (s.drums !== "none") { const n = notesFor(lines, before, key); n.forEach((v, i) => put("pad", "tremolo", Math.max(0, end - rise), rise, v, 0.5, (i - 0.5) * 0.7, { s: [0.12, 1] })); }
    add("beat", "hall.cym", top.start, 2.4, 0, s.drums === "none" ? 0.2 : 0.42, 0.15); add("fx", s.drums === "war" || s.drums === "tribe" ? "impact" : "bloom", top.start, 2.8, 0, s.drums === "war" ? 0.62 : 0.4);
    if (s.drums === "war") add("low", "timpani", top.start, 2.2, lines.find(L => L.x === top).foot + (lines.find(L => L.x === top).foot < 36 ? 12 : 0), 0.85);
  }
  for (const x of sections.slice(1)) if (x !== top && x.id !== "outro") add("fx", "swell", Math.max(0, x.start - beat * 2), Math.min(beat * 2, x.start), 0, 0.22);
  return { last, chords: lines.map(L => ({ beat: L.from, root: L.chord.root, kind: L.chord.kind })), hush: hush && [Math.round(hush[0] * 1000) / 1000, Math.round(hush[1] * 1000) / 1000] };
}
function notesFor(lines, x) { const L = lines.filter(l => l.x === x).at(-1) || lines[0]; return [L.notes.at(-1), L.notes.at(-2) + 12].filter(n => n < 82); }
