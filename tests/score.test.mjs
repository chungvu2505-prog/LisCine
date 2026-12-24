import test from "node:test";
import assert from "node:assert/strict";
import { SCORES, theme, feeling, pickStyle, styleName } from "../editor/score.js";
import { STYLES, PROGS, GENRES } from "../editor/genres.js";
import { compose, parse } from "../editor/compose.js";
import { BANK } from "../editor/bank.js";
import { sustain } from "../editor/synth.js";
const all = Object.keys(SCORES), make = (style, more = {}) => compose({ genre: "film", style, duration: 40, cuts: [4, 9, 13, 18, 24, 28, 33], climax: 28, seed: 3, ...more });
const lead = (song, id) => { const x = song.sections.find(s => s.id === id), s = SCORES[song.style]; return song.events.filter(e => e.l === "tune" && e.p !== undefined && e.t >= x.start - 0.03 && e.t < x.end && [s.solo, s.lead, s.high].includes(e.i) && [0, 0.1, 0.15, -0.15].includes(e.p)); };
test("nhạc phim: mỗi phong cách có đủ nhạc cụ thật và nằm trong thể loại hợp", () => {
  for (const k of all) { const s = SCORES[k]; assert.ok(STYLES[k] && PROGS[STYLES[k].prog], k); for (const i of [s.solo, s.lead, s.high, s.counter, ...s.pads, ...s.glow, s.figure[0]]) assert.ok(BANK[i], `${k} ${i}`); assert.ok(Object.values(GENRES).some(g => g.styles.includes(k))); assert.notEqual(styleName(k), k); }
  for (const g of ["film", "luxury", "zen", "travel", "reveal"]) for (let i = 0; i < 6; i++) assert.ok(SCORES[pickStyle(g, GENRES[g].styles, i)], g);
  assert.equal(pickStyle("dance", GENRES.dance.styles, 1), GENRES.dance.styles[1]);
});
test("một chủ đề hát được: chủ yếu liền bậc, một đỉnh, nghỉ ở nốt hợp âm", () => {
  for (const k of all) for (let n = 1; n < 25; n++) {
    let s = n * 977 + 3; const rand = () => (s = s * 16807 % 2147483647) / 2147483647, p = PROGS[STYLES[k].prog], chords = [...parse(p.A), ...parse(p.B)].slice(0, 8), t = theme(rand, chords, 50, SCORES[k].scale, 72), flat = t.flat(), leaps = flat.slice(1).filter((x, i) => Math.abs(x.note - flat[i].note) > 5).length;
    assert.ok(leaps <= flat.length * 0.34, `${k} ${n} nhảy ${leaps}/${flat.length}`);
    for (const x of flat) assert.ok(x.note >= 58 && x.note <= 88 && SCORES[k].scale.includes(((x.note - 50) % 12 + 12) % 12));
    const end = t.at(-1)[0], c = chords.at(-1); assert.ok(c.tones.slice(0, 3).some(x => ((end.note - 50 - c.root - x) % 12 + 12) % 12 === 0), `${k} ${n} câu chưa nghỉ`);
    /* Nốt trì hoãn luôn được giải xuống một bậc. */
    for (const bar of t) if (bar[0].lean) assert.ok(bar[0].note - bar[1].note > 0 && bar[0].note - bar[1].note <= 2);
  }
});
test("dàn nhạc vào dần, nín thở trước cao trào, cao trào cao và dày hơn thân bài", () => {
  for (const k of all) for (const seed of [1, 2, 3, 7]) {
    const song = make(k, { seed }), [h0, h1] = song.hush, kinds = id => new Set(song.events.filter(e => { const x = song.sections.find(s => s.id === id); return e.t >= x.start - 0.03 && e.t < x.end - 0.1; }).map(e => e.i)).size, high = id => Math.max(...lead(song, id).map(e => e.n));
    assert.ok(h1 - h0 > 0.4 && h1 - h0 < 1.2);
    for (const e of song.events) if (["pad", "tune", "low"].includes(e.l) && e.i !== "tremolo" && e.t < h1 - 0.05) assert.ok(e.t + e.d <= h0 + 0.05 || e.t >= h1 - 0.05, `${k} ${e.i} ngân qua chỗ nín`);
    assert.ok(kinds("climax") > kinds("bodyA") && kinds("bodyA") >= kinds("intro"), k); assert.ok(high("climax") >= high("bodyA"), `${k} ${seed}`);
    assert.ok(song.events.some(e => e.s) && song.events.every(e => Number.isFinite(e.t + e.d + e.v + (e.n || 0)) && e.v <= 1 && e.d > 0));
  }
});
test("nhạc đi theo cảm xúc của hình", () => {
  const S = [{ id: "bodyA", start: 0, end: 20 }], E = { bodyA: 0.5 }, up = feeling(S, E, [{ t: 4, e: 0.1 }, { t: 14, e: 1 }]), none = feeling(S, E); assert.ok(up(4) < none(4) && up(14) > none(14));
  const force = f => make("emotional theme", { feel: f }).events.filter(e => e.i === "cello" && e.t > 5 && e.t < 14).reduce((s, e) => s + e.v, 0); assert.ok(force([{ t: 0, e: 1 }, { t: 40, e: 1 }]) > force([{ t: 0, e: 0 }, { t: 40, e: 0 }]));
});
test("nốt dài được nối vòng, không đứt và không vọt", () => {
  const x = Float32Array.from({ length: 44100 * 3 }, (_, i) => 0.5 * Math.sin(i * 0.05)), y = sustain(x, 44100 * 9, 44100); assert.equal(y.length, 44100 * 9); assert.equal(sustain(x, 100, 44100), x);
  for (let i = 0; i + 4410 < y.length; i += 4410) { let m = 0; for (let k = i; k < i + 4410; k++) m = Math.max(m, Math.abs(y[k])); assert.ok(m < 0.75, i); }
});
