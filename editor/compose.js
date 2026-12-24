/* Soạn nhạc nền theo bản dựng: chọn BPM hợp nhát cắt, chia 4 chặng, viết hòa âm, giai điệu, trống. Hàm thuần, không phát ra tiếng. */
import { writeScore, SCORES } from "./score.js";
import { GENRES, STYLES, PROGS, GROOVES, SONG_ARC, ENDING_RULES } from "./genres.js";
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), round3 = v => Math.round(v * 1000) / 1000;
export function random(seed) { let s = (Math.abs(Math.round(seed)) * 7919 + 17) % 2147483647 || 7; return () => (s = s * 16807 % 2147483647) / 2147483647; }
export const CONTROLS = { space: 50, tight: 55, arc: "build" };

/* BPM trong khoảng của thể loại sao cho nhiều nhát cắt rơi gần phách nhất. */
export function fitBpm([lo, hi], cuts, want = (lo + hi) / 2) {
  let best = want, low = Infinity;
  for (let bpm = lo; bpm <= hi + 1e-6; bpm += 0.25) {
    const beat = 60 / bpm;
    let miss = 0;
    for (const t of cuts) { const x = t / beat, whole = Math.abs(x - Math.round(x)) * beat, half = Math.abs(x * 2 - Math.round(x * 2)) * beat / 2; miss += Math.min(whole, half + 0.03, 0.12); }
    const v = miss / Math.max(1, cuts.length) + 0.012 * Math.abs(bpm - want) / Math.max(1, hi - lo);
    if (v < low - 1e-9) { low = v; best = bpm; }
  }
  return best;
}
/* Nhịp co giãn rất nhẹ (tối đa 2,5%) để phách rơi đúng nhát cắt. Trả về hàm phách → giây. */
export function warpBeats(bpm, cuts, duration, tight = 55) {
  const beat = 60 / bpm, room = 0.025, anchors = [[0, 0]], reach = 0.03 + 0.07 * tight / 100;
  for (const t of [...cuts].sort((a, b) => a - b)) {
    const [b0, t0] = anchors.at(-1), b = b0 + Math.round((t - t0) / beat), step = b - b0;
    if (step < 2 || t > duration - 0.5) continue;
    const pace = (t - t0) / step;
    if (Math.abs(pace / beat - 1) <= room && Math.abs(t - t0 - step * beat) <= reach * Math.max(1, step / 8)) anchors.push([b, t]);
  }
  const at = b => { let i = anchors.length - 1; while (i > 0 && anchors[i][0] > b) i--; const [b0, t0] = anchors[i], next = anchors[i + 1]; return t0 + (b - b0) * (next ? (next[1] - t0) / (next[0] - b0) : beat); };
  at.anchors = anchors;
  return at;
}
const outside = (v, [lo, hi]) => Math.max(0, lo - v, v - hi);
/* Chia 4 chặng theo phách. Hợp âm chốt rơi trước khi hết phim một nhịp thở để đuôi ngân kịp tắt. */
export function planSections(at, duration, bpm, { cuts = [], climax = null } = {}) {
  const beat = 60 / bpm, all = Math.floor(duration / beat), ring = clamp(duration * 0.045, 1.1, 3.2);
  let best = null;
  const near = t => cuts.reduce((m, c) => Math.min(m, Math.abs(c - t)), 9), meter = n => n % 4 === 0 ? 0 : n % 2 === 0 ? 0.16 : 0.5;
  for (let end = all; end >= Math.max(4, all - Math.ceil((ring + 3.6) / beat)); end--) {
    const left = duration - at(end);
    if (left < Math.min(ring, duration * 0.12)) continue;
    const tail = 0.5 * Math.max(0, left / ring - 1.6);
    for (let o = Math.max(3, Math.floor(all * 0.8)); o < end; o++) {
      const out = outside(1 - at(o) / duration, SONG_ARC.outro);
      if (out > 0.12) continue;
      for (let c = Math.max(2, Math.floor(all * 0.55)); c < o; c++) {
        const peak = outside((at(o) - at(c)) / duration, SONG_ARC.climax);
        if (peak > 0.1) continue;
        const pull = climax === null ? 0 : Math.min(1, Math.abs(at(c) - climax) / duration * 5), cut = cuts.length ? Math.min(0.5, near(at(c))) : 0;
        for (let a = 1; a < c && at(a) < duration * 0.16; a++) {
          const v = 26 * (out + peak + outside(at(a) / duration, SONG_ARC.intro) + outside((at(c) - at(a)) / duration, SONG_ARC.body)) + tail + pull + cut * 1.4 + (cuts.length ? Math.min(0.5, near(at(a))) * 0.5 : 0) + meter(a) * 0.7 + meter(c - a) + meter(o - c) + meter(end - o) * 0.6 + a * 1e-4;
          if (!best || v < best.v) best = { v, a, c, o, end };
        }
      }
    }
  }
  if (!best) { const end = Math.max(4, all - 1); best = { a: 1, c: Math.max(2, Math.round(end * 0.65)), o: Math.max(3, Math.round(end * 0.85)), end }; }
  const { a, c, o, end } = best, half = a + Math.max(1, Math.round((c - a) / 2 / 4) * 4 || Math.round((c - a) / 2)), mid = half < c ? half : a + Math.ceil((c - a) / 2);
  const raw = [["intro", 0, a], ["bodyA", a, mid], ["bodyB", mid, c], ["climax", c, o], ["outro", o, end]].filter(x => x[2] > x[1]);
  return raw.map(([id, from, to], i) => ({ id, from, to, start: round3(at(from)), end: round3(i === raw.length - 1 ? duration : at(to)) }));
}
/* ---------- Hòa âm ---------- */
const CHORDS = { "": [0, 4, 7], m: [0, 3, 7], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], M9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], 9: [0, 4, 7, 10, 14], 13: [0, 4, 10, 14, 21], 69: [0, 4, 7, 9, 14], s2: [0, 2, 7], s4: [0, 5, 7], h: [0, 3, 6, 10], 5: [0, 7, 12] };
export const parse = text => text.split(" ").map(x => { const [head, low] = x.split("/"), [r, k = ""] = head.split(":"); return { root: Number(r), tones: CHORDS[k], kind: k, ...(low !== undefined && { bass: Number(low) }) }; });
/* Dàn hợp âm gần thế bấm trước nhất để các bè chuyển mượt. */
export function voice(chord, key, last, centre = 60, count = 4) {
  const tones = [...new Set(chord.tones.map(x => (x + chord.root) % 12))].slice(0, count + 1), pcs = tones.length > count ? tones.filter((_, i) => i !== 2) : tones;
  const prev = last || pcs.map((_, i) => centre - 5 + i * 4), used = new Set(), out = [];
  for (const [i, pc] of pcs.entries()) {
    const aim = prev[Math.min(i, prev.length - 1)], base = key + pc, options = [];
    for (let n = base - 48; n <= base + 60; n += 12) if (n >= centre - 12 && n <= centre + 14 && !used.has(n)) options.push(n);
    const n = options.reduce((a, b) => Math.abs(b - (aim * 0.6 + (centre - 5 + i * 4) * 0.4)) < Math.abs(a - (aim * 0.6 + (centre - 5 + i * 4) * 0.4)) ? b : a, options[0]);
    used.add(n);
    out.push(n);
  }
  return out.sort((a, b) => a - b);
}
/* ---------- Giai điệu ---------- */
const MOTIFS = {
  slow: [[0, 8], [0, 6, 12], [4, 10], [0, 10]], mid: [[0, 6, 10], [0, 4, 7, 12], [2, 6, 8, 14], [0, 3, 6, 12]], busy: [[0, 3, 6, 8, 11, 14], [0, 2, 4, 7, 10, 12], [2, 3, 6, 8, 10, 14], [0, 4, 6, 7, 10, 14]]
};
const SHAPES = [[0, 1, 2, 1, 3, 2], [2, 1, 0, 1, 2, 4], [0, 2, 1, 3, 2, 0], [4, 3, 1, 2, 0, 1], [0, 0, 2, 3, 2, 1], [1, 3, 4, 2, 1, 0]];
const RANGE = { cello: 57, horn: 60, drive: 60, trumpet: 69, rhodes: 70, nylon: 67, steel: 67, clean: 67, muted: 64, piano: 74, soft: 74, violin: 74, vibes: 74, marimba: 72, flute: 77, bamboo: 74, bell: 79, pluck: 72, leadsoft: 69 };
function tune(rand, chords, key, minor, inst, feel) {
  const scale = minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9], centre = RANGE[inst] || 72, ladder = [];
  for (let n = centre - 10; n <= centre + 12; n++) if (scale.includes(((n - key) % 12 + 12) % 12)) ladder.push(n);
  const pick = l => l[Math.floor(rand() * l.length)], base = Math.round(ladder.length * 0.3), A = [pick(MOTIFS[feel]), pick(SHAPES)], B = [pick(MOTIFS[feel]), pick(SHAPES)];
  /* Câu bốn ô: A, A nhích lên, B, rồi về nghỉ ở nốt hợp âm. */
  return chords.map((c, bar) => {
    const [steps, shape] = bar % 4 === 2 ? B : A, last = bar % 4 === 3, lift = bar % 4 === 1 ? 1 : 0, list = last ? steps.slice(0, Math.max(1, Math.ceil(steps.length / 2))) : steps;
    const inChord = n => c.tones.some(x => ((n - key - c.root - x) % 12 + 12) % 12 === 0);
    return list.map((s, i) => {
      let n = ladder[clamp(base + shape[i % 6] + lift, 0, ladder.length - 1)];
      if (s % 8 === 0 || i === list.length - 1) { for (let k = 0; k < 5; k++) { if (inChord(n + k)) { n += k; break; } if (inChord(n - k)) { n -= k; break; } } }
      return { step: s, note: n, len: (list[i + 1] ?? (last ? 16 : 16 + steps[0])) - s, vel: s % 8 === 0 ? 0.86 : 0.7 };
    });
  });
}
/* ---------- Kiểu đệm ---------- */
/* Trả về [bước, số thứ tự bè hoặc "all", độ dài, lực, lệch giây]. */
const PLAY = {
  chank: () => [[2, "all", 0.7, 0.6], [6, "all", 0.7, 0.75], [7, "all", 0.5, 0.45], [10, "all", 0.7, 0.62], [13, "all", 0.6, 0.55], [14, "all", 0.7, 0.72]],
  stab: () => [[0, "all", 1.6, 0.72], [3, "all", 1.4, 0.62], [6, "all", 2, 0.74], [10, "all", 1.4, 0.6], [13, "all", 1.6, 0.66]],
  arp8: v => Array.from({ length: 8 }, (_, i) => [i * 2, [0, 2, 1, 3, 2, 1, 3, 2][i] % v, 2.4, i % 4 ? 0.56 : 0.72]),
  arp16: v => Array.from({ length: 16 }, (_, i) => [i, [0, 1, 2, 3, 2, 1, 2, 1][i % 8] % v, 1.6, i % 4 ? 0.44 + 0.1 * (i % 2) : 0.7]),
  pulse8: v => Array.from({ length: 8 }, (_, i) => [i * 2, i % 2 ? Math.min(2, v - 1) : 0, 1.6, i % 4 ? 0.5 : 0.7]).concat([[0, 1, 1.6, 0.55], [8, 1, 1.6, 0.5]]),
  strum: () => [[0, "down", 7, 0.8], [6, "up", 1.8, 0.5], [8, "down", 3.6, 0.7], [10, "up", 1.8, 0.48], [12, "down", 1.8, 0.62], [14, "up", 1.8, 0.52]],
  finger: v => [[0, "bass", 8, 0.75], [2, 2 % v, 4, 0.52], [4, 1, 4, 0.56], [6, 3 % v, 5, 0.6], [8, "bass5", 8, 0.62], [10, 2 % v, 4, 0.52], [12, 3 % v, 4, 0.56], [14, 1, 3, 0.48]],
  roll: v => [[0, "bass", 14, 0.7], [2, "bass5", 6, 0.46], [4, 0, 6, 0.5], [6, 1, 6, 0.54], [8, 2 % v, 8, 0.6], [10, 1, 5, 0.46], [12, 3 % v, 5, 0.52], [14, 1, 4, 0.42]],
  lazy: () => [[0, "roll", 7, 0.7], [7, "all", 2.4, 0.46], [10, "roll", 5.4, 0.56]],
  sparse: v => [[0, "roll", 12, 0.56], [6, v - 1, 7, 0.46], [11, 1, 6, 0.4]],
  zen: v => [[0, "bass", 15, 0.62], [3, 0, 9, 0.5], [6, 2 % v, 9, 0.56], [7, v - 1, 9, 0.44], [12, 1, 6, 0.38]],
  syncop: () => [[0, "all", 1.6, 0.74], [3, "all", 1.6, 0.64], [6, "all", 1.6, 0.7], [9, "all", 1.4, 0.55], [12, "all", 1.8, 0.66]],
  swellchop: () => [[0, "all", 5, 0.74], [6, "all", 1.2, 0.6], [8, "all", 1.2, 0.5], [10, "all", 5.4, 0.7]],
  bossa: () => [[0, "bass", 5, 0.66], [0, "top", 2.4, 0.56], [3, "top", 2.4, 0.62], [6, "top", 1.8, 0.5], [8, "bass5", 5, 0.58], [10, "top", 2.6, 0.62], [13, "top", 2.4, 0.5]],
  ostinato: v => Array.from({ length: 16 }, (_, i) => [i, [0, 0, 1, 0, 0, 1, 0, 2][i % 8] % v, 0.9, i % 4 ? 0.5 : 0.82]),
  power: () => Array.from({ length: 8 }, (_, i) => [i * 2, "all", 1.9, i % 4 ? 0.62 : 0.82])
};
const TIMBRE = { keys: { ostinato: 55, power: 47 } };

/* Mật độ từng chặng theo ba kiểu diễn biến năng lượng. */
export const ENERGY = { flat: { intro: 0.3, bodyA: 0.6, bodyB: 0.64, climax: 0.76, outro: 0.42 }, build: { intro: 0.2, bodyA: 0.45, bodyB: 0.7, climax: 1, outro: 0.4 }, climax: { intro: 0.18, bodyA: 0.4, bodyB: 0.55, climax: 1.12, outro: 0.34 } };

export function compose({ genre = "vlog", style = null, duration, cuts = [], climax = null, bpm = 0, controls = {}, seed = 1, feel = [] }) {
  const g = GENRES[genre] || GENRES.vlog, name = STYLES[style] ? style : g.styles[0], s = STYLES[name], ctl = { ...CONTROLS, ...controls }, rand = random(seed * 31 + name.length * 7), prog = PROGS[s.prog], groove = GROOVES[s.groove];
  const inner = cuts.filter(t => t > 0.4 && t < duration - 0.4), gaps = inner.map((t, i) => t - (inner[i - 1] || 0)).sort((a, b) => a - b), shot = gaps[gaps.length >> 1] || (g.shot[0] + g.shot[1]) / 2;
  /* Cắt càng dày thì nhịp càng nhanh trong khoảng của thể loại. */
  const range = SCORES[name]?.tempo || g.bpm, pace = clamp(1 - (shot - g.shot[0]) / Math.max(0.5, g.shot[1] - g.shot[0]), 0, 1), want = range[0] + (range[1] - range[0]) * (0.2 + 0.6 * pace), speed = bpm || fitBpm(range, inner, want);
  const at = bpm ? Object.assign(b => b * 60 / speed, { anchors: [[0, 0]] }) : warpBeats(speed, inner, duration, ctl.tight), beat = 60 / speed, sections = planSections(at, duration, speed, { cuts: inner, climax });
  const tail = round3(clamp(3 + (120 - speed) / 30, 3, 5)), end = sections.at(-1).to, energy = ENERGY[ctl.arc] || ENERGY.build, key = s.key + (seed % 3 === 1 ? 0 : seed % 3 === 2 ? 2 : -2), events = [], minor = !!prog.minor;
  const add = (l, i, t, d, n, v, p = 0, more = null) => { if (v > 0.02 && t >= -1e-6 && t < duration + 0.5) events.push({ l, i, t: Math.max(0, round3(t)), d: round3(Math.max(0.03, d)), n, v: round3(clamp(v, 0, 1)), p, ...more }); };
  const human = amount => (rand() - 0.5) * amount, swing = (s.swing ?? groove.swing) || 0, time = (b, step) => at(b + step / 4 + (step % 2 ? swing / 12 * 2 : 0));
  const progress = { intro: parse(prog.A), bodyA: parse(prog.A), bodyB: parse(prog.B), climax: parse(prog.C), outro: parse(prog.K) }, tonic = progress.outro.at(-1);
  const lead = s.lead, calm = speed < 84 || ["still", "zen"].includes(s.groove), quiet = ctl.space < 34;
  let last = null, lastKeys = null;
  const chordsOf = [];
  /* Phong cách nhạc phim do score.js viết: có chủ đề, sắc thái và khoảng lặng, thay cho cách xếp vòng lặp. */
  const film = SCORES[name] ? writeScore({ style: name, sections, progress, key, at, bpm: speed, add, rand, voice, controls: ctl, energy, feel, duration }) : null;
  if (film) { last = film.last; chordsOf.push(...film.chords); }
  for (const x of film ? [] : sections) {
    const bars = Math.ceil((x.to - x.from) / 4), own = progress[x.id], e = energy[x.id], out = x.id === "outro";
    /* Chặng kết: rải các hợp âm trước chủ âm, hợp âm chủ để dành cho phách cuối cùng. */
    const chords = Array.from({ length: bars }, (_, b) => out ? own[Math.min(own.length - 2, Math.floor(b * (own.length - 1) / bars))] : own[(calm && bars > 4 ? b >> 1 : b) % own.length]);
    const melody = tune(random(seed * 13 + (x.id === "bodyB" || x.id === "climax" ? 5 : 0)), chords, key, minor, lead, calm ? "slow" : e > 0.95 ? "busy" : "mid");
    for (let b = 0; b < bars; b++) {
      const from = x.from + b * 4, size = Math.min(4, x.to - from), chord = chords[b], until = from + size, fade = out ? 1 - 0.55 * (from - x.from) / Math.max(1, x.to - x.from) : 1, final = b === bars - 1;
      chordsOf.push({ beat: from, root: chord.root, kind: chord.kind });
      const split = out && bars === 1 && own.length > 2 ? own.slice(0, -1) : [chord], piece = size / split.length;
      split.forEach((c, k) => {
        const t0 = from + k * piece, notes = last = voice(c, key, last, 60, 4), sec = at(t0 + piece) - at(t0);
        /* Lớp nền */
        for (const inst of s.pad) if (inst !== "none") for (const [i, n] of notes.entries()) add("pad", inst, at(t0) + human(0.01), sec + 0.35, n + (inst === "glass" ? 12 : 0), (0.4 + 0.34 * Math.min(1, e)) * fade, (i / Math.max(1, notes.length - 1) - 0.5) * 0.9);
        if (e >= 0.95 && s.extra) { const top = notes.slice(-2); for (const n of top) add("pad", s.extra === "drive" ? "strings" : ["brass", "horn", "strings", "violin", "choir", "saws", "cello"].includes(s.extra) ? s.extra : "strings", at(t0), sec + 0.15, n + (s.extra === "cello" ? -12 : n < 64 ? 12 : 0), 0.62 * fade, 0.25); }
        /* Lớp trầm */
        const root = key + c.root, low = root - 12 * Math.ceil((root - 43) / 12);
        if (x.id !== "intro" || e > 0.28) for (let step = 0; step < piece * 4; step++) {
          const q = groove.bass[(k * piece * 4 + step) % 16];
          if (q === "." || e < 0.42 && step % 8) continue;
          const octave = q === "o", v = octave ? 0.7 : Number(q) / 10;
          let hold = 1; while (step + hold < piece * 4 && groove.bass[(k * piece * 4 + step + hold) % 16] === ".") hold++;
          const walk = s.groove === "brush" && step === 8 ? c.tones[1] : ["bossa", "folk"].includes(s.groove) && step === 8 ? 7 : 0;
          add("low", s.bass === "cellobass" ? "cello" : s.bass, time(t0, step) + human(0.006), (at(t0 + (step + Math.min(hold, calm ? 15 : 8)) / 4) - at(t0 + step / 4)) * (["disco", "synthwave", "rock"].includes(s.groove) ? 0.8 : 0.96), low + (octave ? 12 : 0) + walk + (s.bass === "cellobass" && low < 36 ? 12 : 0), v * fade * (0.75 + 0.25 * Math.min(1, e)));
        }
        /* Lớp đệm */
        const [inst, how] = s.keys, base = TIMBRE.keys[how] || (["guzheng", "nylon", "steel", "soft"].includes(inst) ? 60 : 63), v4 = lastKeys = voice(c, key, lastKeys, base, how === "power" ? 3 : 4), kv = 0.62 + 0.3 * Math.min(1, e);
        if (x.id === "intro" ? e > 0.1 : true) for (const [step, who, len, vel] of PLAY[how](v4.length)) {
          if (step >= piece * 4 || x.id === "intro" && how !== "sparse" && how !== "zen" && step % 8 && how !== "finger" && how !== "roll" && !how.startsWith("arp")) continue;
          if (final && out && step > piece * 2 + 1) continue;
          const t = time(t0, step) + human(0.012), d = (at(t0 + (step + len) / 4) - at(t0 + step / 4)), v = vel * kv * fade * (0.92 + rand() * 0.16), group = who === "all" ? v4 : who === "top" ? v4.slice(-3) : who === "roll" ? v4 : who === "down" ? v4 : who === "up" ? [...v4].reverse().slice(0, 3) : null;
          if (group) group.forEach((n, i) => add("tune", inst, t + (who === "roll" ? i * 0.028 : who === "down" ? i * 0.013 : who === "up" ? i * 0.01 : 0), d, n, v * (who === "roll" ? 0.9 : 0.82), (i / 3 - 0.5) * 0.5));
          else add("tune", inst, t, d, who === "bass" ? low + 12 : who === "bass5" ? low + 19 : v4[Math.min(who, v4.length - 1)] + (how.startsWith("arp") && inst !== "pizz" ? 12 * (e > 0.65 && step % 16 > 11 ? 1 : 0) : 0), v, ((step % 8) / 8 - 0.4) * 0.6);
        }
      });
      /* Giai điệu: thân bài 1 nói một câu rồi nghỉ một câu; cao trào thêm quãng tám. Làm nền cho lời thoại thì bớt hẳn. */
      const sing = !quiet && x.id !== "intro" && (x.id === "bodyA" ? b % 4 < 2 || bars < 4 : x.id === "outro" ? b === 0 : true);
      if (sing) for (const m of melody[b]) if (m.step < size * 4 && !(out && m.step > 6)) {
        const t = time(from, m.step) + human(0.014), d = Math.min(at(from + (m.step + m.len) / 4) - at(from + m.step / 4), 3.2) * 0.95, v = m.vel * (0.7 + 0.25 * Math.min(1, e)) * fade;
        add("tune", lead, t, d, m.note, v, 0.12);
        if (e >= 0.95 && !["cello", "horn"].includes(lead)) add("tune", lead === "drive" ? "drive" : lead, t + 0.006, d, m.note + 12 > 88 ? m.note - 12 : m.note + 12, v * 0.42, -0.25);
      }
      /* Trống */
      const drums = x.id === "intro" ? {} : e >= 0.62 ? groove.B : groove.A, grip = 0.55 + 0.45 * Math.min(1, ctl.tight / 60), soft = ctl.tight < 20;
      const breath = ctl.arc !== "flat" && x.id === "bodyB" && final && !calm;
      for (const [part, line] of Object.entries(drums)) for (let step = 0; step < size * 4; step++) {
        const q = line[step];
        if (q === "." || soft && "ks".includes(part) && step % 8 || out && ("so".includes(part) || final && step > 7) || breath && step >= size * 4 - 4 && part !== "h") continue;
        const v = Number(q) / 9 * grip * fade * (part === "k" ? 0.95 : part === "s" ? 0.82 : part === "p" ? 0.55 : 0.5) * (0.93 + rand() * 0.14) * (0.72 + 0.28 * Math.min(1, e));
        add("beat", groove.kit[part], time(from, step) + (part === "s" && swing ? 0.008 : 0) + human("ks".includes(part) ? 0.004 : 0.01), 0.4, 0, v, part === "h" ? 0.22 : part === "o" ? -0.2 : part === "p" ? -0.35 : 0);
      }
      /* Câu lấp trống ở cuối chặng */
      if (final && ["bodyA", "climax"].includes(x.id) && !calm && !soft && size >= 2) for (const [i, step] of [size * 4 - 4, size * 4 - 3, size * 4 - 2, size * 4 - 1].entries()) add("beat", ["live.tomhi", "live.tomhi", "live.tomlo", "live.tomlo"][i], time(from, step), 0.4, 0, (0.3 + i * 0.07) * grip * fade, 0.3 - i * 0.2);
    }
    /* Chuyển pha: dâng trước, chạm đúng đầu chặng. */
    if (x.id !== "intro") {
      const t = at(x.from), big = x.id === "climax", room = t - (sections[sections.indexOf(x) - 1]?.start || 0), rise = Math.min(big ? beat * 8 : beat * 4, room * 0.9, big ? 5 : 2.6);
      if (!out) add("fx", big && !calm ? "riser" : "swell", t - rise, rise, 0, big ? 0.75 : calm ? 0.34 : 0.42);
      if (big) { add("fx", calm ? "bloom" : "impact", t, 2.6, 0, 0.35 + 0.4 * Math.min(1, e)); add("beat", calm ? "hall.cym" : "live.crash", t, 2.4, 0, calm ? 0.28 : 0.55, 0.2); } else if (!out && ctl.tight > 30) add("beat", calm ? "live.tri" : "live.crash", t, 2.2, 0, calm ? 0.22 : 0.3, -0.2);
    }
  }
  /* Nhấn đúng nhát cắt: cảnh đổi ở đâu thì có một tiếng chạm nhẹ ở đó. */
  const spare = film || ctl.tight < 35 ? [] : inner.filter((t, i) => i === 0 || t - inner[i - 1] > 0.25), hits = [];
  for (const t of spare) {
    const x = sections.find(k => t >= k.start && t < k.end);
    if (!x || x.id === "intro" && ctl.tight < 70 || t > at(end) - 0.05) continue;
    const kick = events.some(v => v.i === groove.kit.k && Math.abs(v.t - t) < 0.05), power = (ctl.tight - 25) / 75 * (x.id === "outro" ? 0.6 : 1);
    if (!kick && !calm) add("beat", groove.kit.k, t, 0.4, 0, 0.55 * power);
    add("beat", calm ? "live.tri" : ctl.tight > 70 ? "live.splash" : "live.tamb", t, 1, 0, (calm ? 0.2 : 0.3) * power, 0.3);
    hits.push(round3(t));
  }
  /* Hợp âm chốt: chủ âm, đủ lớp, ngân tự nhiên qua hết phim. */
  const t = at(end), ring = duration - t + tail, home = voice(tonic, key, last, 60, 4), root = key + tonic.root, low = root - 12 * Math.ceil((root - 43) / 12);
  for (const inst of s.pad) if (inst !== "none") home.forEach((n, i) => add("pad", inst, t, ring * 0.72, n, 0.46, (i / 3 - 0.5) * 0.8));
  if (film) for (const e of events) if (e.t >= t - 0.02) e.v *= 0.62;
  home.forEach((n, i) => add("tune", film ? "soft" : s.keys[0], t + i * 0.03, ring * 0.8, n, 0.6, (i / 3 - 0.5) * 0.5));
  if (!["piano", "soft"].includes(s.keys[0])) [home[0], home.at(-1)].forEach(n => add("tune", calm ? "soft" : "piano", t + 0.01, ring * 0.8, n, 0.42));
  add("low", s.bass === "cellobass" ? "cello" : s.bass, t, Math.min(ring * 0.7, 3.4), low + (s.bass === "cellobass" && low < 36 ? 12 : 0), 0.66);
  add("beat", calm ? "live.tri" : groove.kit.k, t, 0.6, 0, calm ? 0.24 : 0.5);
  if (!calm) add("beat", "hall.cym", t, 2.4, 0, 0.26);
  chordsOf.push({ beat: end, root: tonic.root, kind: tonic.kind });
  events.sort((a, b) => a.t - b.t);
  return { genre: g.id, style: name, bpm: Math.round(speed * 100) / 100, key, minor, duration, tail, total: round3(duration + tail), ...(film && { film: true, hush: film.hush }), sections, resolve: round3(t), hits, chords: chordsOf, events, controls: ctl, seed, sound: { verb: s.verb, duck: groove.duck || 0, dusty: s.dusty || 0, kick: groove.kit.k }, beats: at.anchors };
}
/* Bản mô tả cấu trúc để lưu hoặc mang sang công cụ khác. */
export function describeSong(song) {
  const g = GENRES[song.genre], part = id => song.sections.filter(s => s.id.startsWith(id)), s = STYLES[song.style], span = id => { const l = part(id); return { start: l[0]?.start ?? 0, end: l.at(-1)?.end ?? 0, percent: Math.round(((l.at(-1)?.end ?? 0) - (l[0]?.start ?? 0)) / song.duration * 100) }; };
  return { ui_language: "vi", category: g.name, bpm: song.bpm, style: song.style, mood: g.mood, arrangement: g.arrangement, ending_rules: ENDING_RULES, video_duration: song.duration, music_duration: song.total, duration_buffer: song.tail,
    song_arc: { intro: span("intro"), body: { ...span("body"), parts: part("body").map(({ start, end }) => ({ start, end })) }, climax: span("climax"), outro: { ...span("outro"), final_chord: song.resolve } },
    arrangement_layers: { base: s.pad.filter(x => x !== "none"), rhythm: [...new Set(Object.values(GROOVES[s.groove].kit))], melody: [s.keys[0], s.lead], low: [s.bass] },
    transitions_sfx: { risers: song.events.filter(e => ["riser", "swell"].includes(e.i)).map(e => ({ start: e.t, peak: round3(e.t + e.d) })), clean_midrange: song.controls.space < 60 }, cut_accents: song.hits, user_controls: { vocal_space: song.controls.space, beat_tightness: song.controls.tight, energy_arc: song.controls.arc } };
}
