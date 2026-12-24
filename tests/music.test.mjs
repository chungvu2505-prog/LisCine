import test from "node:test";
import assert from "node:assert/strict";
import { GENRES, STYLES, PROGS, GROOVES, ENDING_RULES, SONG_ARC, genreOfMood, suggestGenre } from "../editor/genres.js";
import { compose, describeSong, fitBpm, warpBeats, voice, parse } from "../editor/compose.js";
import { BANK } from "../editor/bank.js";
import { existsSync } from "node:fs";
const cutsFor = (g, T) => { const out = []; let t = 0, k = 0; while (t < T - 1) { t += g.shot[0] + (g.shot[1] - g.shot[0]) * ((k++ * 0.37) % 1); if (t < T - 0.5) out.push(t); } return out; };
test("16 thể loại, mỗi phong cách đều có nhịp, hòa âm và tiếng nhạc cụ thật", () => {
  assert.equal(Object.keys(GENRES).length, 16);
  for (const g of Object.values(GENRES)) { assert.ok(g.bpm[0] < g.bpm[1] && g.styles.length >= 2 && g.mood.length && g.arrangement.length); for (const s of g.styles) assert.ok(STYLES[s] && PROGS[STYLES[s].prog] && GROOVES[STYLES[s].groove], s); }
  for (const name of Object.keys(BANK)) assert.ok(existsSync(new URL(`../assets/music/${name}.mp3`, import.meta.url)), name);
  const drums = new Set(BANK.drums.map(x => x[0])), taiko = new Set(BANK.taiko.map(x => "taiko." + x[0]));
  for (const g of Object.values(GROOVES)) for (const k of Object.values(g.kit)) assert.ok(drums.has(k) || taiko.has(k), k);
  for (const m of ["energetic", "chill", "cinematic", "happy", "?"]) for (const t of ["marketing", "mv", "film"]) assert.ok(GENRES[genreOfMood(m, t)]);
  for (const shot of [0.5, 1.4, 2.2, 3, 5]) for (const type of ["marketing", "mv", "film"]) assert.ok(GENRES[suggestGenre({ shot, type })]);
});
test("đủ 4 chặng đúng tỷ lệ, kết về chủ âm trước khi hết phim và có 3 đến 5 giây đuôi ngân", () => {
  for (const g of Object.values(GENRES)) for (const style of g.styles) for (const T of [16, 30, 61]) {
    const song = compose({ genre: g.id, style, duration: T, cuts: cutsFor(g, T), climax: T * 0.7 }), d = describeSong(song), name = `${style} ${T}`;
    assert.deepEqual(song.sections.map(s => s.id), ["intro", "bodyA", "bodyB", "climax", "outro"], name);
    for (const [id, [lo, hi]] of Object.entries(SONG_ARC)) { const p = (d.song_arc[id].end - d.song_arc[id].start) / T, room = T < 20 ? 0.04 : 0.02; assert.ok(p > lo - room && p < hi + room, `${name} ${id} ${p.toFixed(3)}`); }
    assert.ok(song.tail >= 3 && song.tail <= 5 && Math.abs(song.total - T - song.tail) < 0.01);
    assert.ok(song.resolve < T - 0.8 && song.resolve > T * 0.8, name);
    assert.equal(song.chords.at(-1).root, 0);
    /* Không có nốt nào bắt đầu sau hợp âm chốt, trừ chính nó. */
    assert.ok(song.events.every(e => e.t <= song.resolve + 0.2 && Number.isFinite(e.t + e.d + e.v)), name);
    assert.ok(song.events.filter(e => e.t < song.sections[0].end - 0.05).every(e => e.l !== "beat"), name);
    for (const l of ["tune", "low", "beat", "fx"]) assert.ok(song.events.some(e => e.l === l), `${name} thiếu lớp ${l}`);
  }
  assert.deepEqual(ENDING_RULES.forbid, ["abrupt ending", "mid-phrase cut", "hard chop", "sudden stop"]);
});
test("nhịp bám nhát cắt, ba thanh chỉnh đều có tác dụng", () => {
  const cuts = [2, 4, 5, 7, 9, 12, 14, 15, 18, 20];
  assert.equal(fitBpm([110, 130], cuts), 120);
  const at = warpBeats(100, [6.05, 12.02], 30, 80);
  assert.ok(Math.abs(at(10) - 6.05) < 1e-9 && Math.abs(at(20) - 12.02) < 1e-9);
  const make = controls => compose({ genre: "short", style: "nu-disco", duration: 24, cuts, controls }), loud = (s, l, id) => { const x = s.sections.find(k => k.id === id); return s.events.filter(e => e.l === l && e.t >= x.start && e.t < x.end).reduce((n, e) => n + e.v, 0) / (x.end - x.start); };
  assert.ok(make({ tight: 90 }).hits.length > 5 && make({ tight: 10 }).hits.length === 0);
  assert.ok(loud(make({ tight: 90 }), "beat", "bodyB") > loud(make({ tight: 5 }), "beat", "bodyB") * 1.3);
  const lead = s => s.events.filter(e => e.i === STYLES["nu-disco"].lead).length;
  assert.ok(lead(make({ space: 100 })) > lead(make({ space: 5 })) + 10);
  const jump = arc => loud(make({ arc }), "beat", "climax") / loud(make({ arc }), "beat", "bodyA");
  assert.ok(jump("climax") > jump("flat"));
  assert.notDeepEqual(compose({ genre: "zen", duration: 30, seed: 1 }).events, compose({ genre: "zen", duration: 30, seed: 2 }).events);
});
test("hợp âm nối nhau bằng bước nhỏ, trong tầm bấm", () => {
  let last = null, moves = [];
  for (const c of parse("0:m9 8:M7 3 10:s4 5:m7 7 0:m9")) { const v = voice(c, 50, last); assert.ok(v.every(n => n >= 46 && n <= 76) && new Set(v).size === v.length); if (last) moves.push(v.slice(0, 3).reduce((s, n, i) => s + Math.abs(n - last[i]), 0) / 3); last = v; }
  assert.ok(moves.reduce((a, b) => a + b) / moves.length < 5, moves.join());
});
