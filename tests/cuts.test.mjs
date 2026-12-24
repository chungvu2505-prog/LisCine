import test from "node:test";
import assert from "node:assert/strict";
import { CUT_STYLES, CUTS, cutKind, tuneCuts, pickFine, musicMap, songStart, musicScenes, pickCutStyle, settled } from "../editor/cuts.js";
import { emotionScenes, climaxOf } from "../editor/story.js";
import { detectBeat } from "../editor/analysis.js";
const none = { v: 0.1 }, someone = { v: 0.7, front: 0.4, size: 0.3 };
const clip = (id, motion, face = none, tone = 0.3) => ({ id, duration: 8, moments: Array.from({ length: 38 }, (_, i) => { const t = 0.25 + i * 0.2; return { t, motion: motion(t), score: 0.6, crisp: 1, dir: 0, face, sig: Array(18).fill(tone) }; }) });
const calm = () => 0.1, bump = at => t => 0.1 + 0.8 * Math.exp(-(((t - at) / 0.45) ** 2));

test("năm phong cách đầy đủ, có căn cứ, khung cảnh đúng thời lượng", () => {
  assert.deepEqual(CUT_STYLES.map(s => s.id), ["breath", "action", "gaze", "hook", "phrase"]);
  for (const s of CUT_STYLES) {
    assert.ok(s.source && s.summary && s.roles.length === 5 && s.want.length === 5 && Object.keys(s.cuts).every(k => k in CUTS));
    for (const seconds of [12, 30, 60]) {
      const l = emotionScenes("marketing", seconds, null, 1, s);
      assert.ok(Math.abs(l.reduce((n, x) => n + x.duration, 0) - seconds) < 0.05, s.id);
      l.forEach((x, i) => { assert.ok(x.duration > 0.3); if (i) assert.ok(Math.abs(x.start - l[i - 1].start - l[i - 1].duration) < 1e-6); });
    }
  }
  const h = emotionScenes("marketing", 30, null, 1, CUT_STYLES[3]), c = climaxOf(h), later = h.slice(c, -1);
  assert.ok(h[c - 1].duration > later.reduce((n, x) => n + x.duration, 0) / later.length, "giữ lâu trước cao trào");
});
test("phân loại nhát cắt", () => {
  const face = clip("a", calm, someone), thing = clip("b", calm, none, 0.8), act = clip("c", bump(3), none, 0.6), act2 = clip("d", bump(3), none, 0.2);
  assert.equal(cutKind(null, { file: face, in: 1 }).kind, "hook");
  assert.equal(cutKind({ file: face, out: 2 }, { file: thing, in: 1 }).kind, "gaze");
  assert.equal(cutKind({ file: thing, out: 2 }, { file: face, in: 1 }).kind, "react");
  assert.equal(cutKind({ file: act, out: 3 }, { file: act2, in: 3 }).kind, "action");
  assert.equal(cutKind({ file: act, out: 4.2 }, { file: thing, in: 1 }).kind, "breath");
  assert.equal(cutKind({ file: act, out: 3 }, { file: act2, in: 3 }, {}, true).kind, "lift");
  assert.ok(settled(act, 4.2) > 0.7 && settled(act, 1) === 0);
});
test("đặt điểm cắt: cắt ra lúc động tác đang lên, hoặc chờ lắng; giờ trên dòng thời gian giữ nguyên", () => {
  const files = [clip("a", bump(3)), clip("b", bump(3), none, 0.6)], plan = [{ slot: 0, start: 0, duration: 1.6, fileId: "a", sourceIn: 1.6 }, { slot: 1, start: 1.6, duration: 1.6, fileId: "b", sourceIn: 2.6 }];
  const quick = tuneCuts(plan, files, { weights: { action: 2, breath: 0.2, contrast: 0.2 } }), out = quick[0].sourceIn + 1.6;
  assert.equal(quick[1].cut, "action");
  assert.ok(out > 2.4 && out < 3.05, "ra trước đỉnh: " + out);
  const slow = tuneCuts([{ ...plan[0], sourceIn: 2.2 }, { ...plan[1], sourceIn: 5 }], files, { weights: { breath: 2, action: 0.3, contrast: 0 } });
  assert.equal(slow[1].cut, "breath");
  assert.ok(slow[0].sourceIn + 1.6 > 3.6, "chờ động tác lắng");
  assert.deepEqual(quick.map(s => [s.start, s.duration]), plan.map(s => [s.start, s.duration]));
  const pin = tuneCuts([{ ...plan[0], pinned: true }, plan[1]], files, { weights: { action: 2 } });
  assert.equal(pin[0].sourceIn, 1.6);
});
test("soi từng khung: vào lúc bắt đầu chuyển động, tránh khung nhòe", () => {
  const win = f => Array.from({ length: 11 }, (_, i) => ({ d: (i - 5) * 0.05, ...f(i) }));
  const rise = win(i => ({ change: i < 7 ? 0.005 : 0.08, sharp: 30 })), flat = win(() => ({ change: 0.005, sharp: 30 }));
  const d = pickFine(rise, flat, "action", "breath");
  assert.ok(d >= 0.05 && d <= 0.1, "lệch " + d);
  assert.equal(pickFine(flat, flat, "gaze", "breath"), 0);
  assert.notEqual(pickFine(win(i => ({ change: 0.005, sharp: i === 5 ? 4 : 30 })), flat, "gaze", "breath"), 0);
  assert.equal(pickFine([], [], "gaze", "breath"), 0);
});
/* Bài nhạc giả: 100 BPM, êm 32 phách rồi vỡ to. */
const rate = 22050, song = (seconds, dropBeat, bpm = 100) => { const x = new Float32Array(rate * seconds), p = 60 / bpm; for (let k = 0; k * p < seconds - 0.2; k++) for (let i = 0; i < rate * 0.12; i++) x[Math.floor(k * p * rate) + i] += (k >= dropBeat ? 0.8 : 0.16) * (k % 4 ? 0.7 : 1) * Math.sin(i * 0.05) * Math.exp(-i / 700); return x; };
test("bản đồ nhạc tìm đúng lúc vỡ ra; chọn đoạn nhạc có cao trào", () => {
  const x = song(60, 48), beat = detectBeat(x, rate), map = musicMap(x, rate, beat);
  assert.ok(Math.abs(beat.bpm - 100) < 1.5 || Math.abs(beat.bpm - 50) < 1);
  assert.ok(Math.abs(map.phase + map.lift * map.period - 48 * 0.6) < 0.7, "cao trào " + map.lift);
  const from = songStart(map, 20), at = (map.lift - from) * map.period;
  assert.ok(at > 8 && at < 16, "cao trào nằm khoảng hai phần ba: " + at);
  assert.equal(musicMap(x, rate, { bpm: 0, phase: 0 }), null);
});
test("cắt theo câu nhạc: rơi đúng cao trào, đúng phách, đoạn êm giữ lâu, không cắt mọi phách", () => {
  const x = song(60, 48), map = musicMap(x, rate, detectBeat(x, rate));
  for (const s of CUT_STYLES) for (const seconds of [12, 20, 30]) {
    const from = songStart(map, seconds), l = musicScenes({ map, from, seconds, ...s }), hit = l.findIndex(c => c.lift);
    assert.ok(hit > 0, s.id + seconds);
    assert.ok(Math.abs(l[hit].start - (map.lift - from) * map.period) < 1e-6);
    assert.equal(climaxOf(l), hit);
    for (const c of l) assert.ok(Math.abs(c.start / map.period * 2 - Math.round(c.start / map.period * 2)) < 1e-6);
    assert.ok(Math.abs(l.reduce((n, c) => n + c.duration, 0) - Math.floor(seconds / map.period + 1e-6) * map.period) < 1e-6, "đủ thời lượng");
    const mean = a => a.reduce((n, c) => n + c.duration, 0) / Math.max(1, a.length);
    assert.ok(mean(l.slice(0, hit)) > mean(l.slice(hit, -1)), "đoạn êm giữ lâu hơn " + s.id + seconds);
    assert.ok(l.length < seconds / map.period, "không cắt mọi phách");
  }
});
test("AI tự chọn phong cách theo tư liệu", () => {
  assert.equal(pickCutStyle([clip("a", calm)]), "breath");
  assert.equal(pickCutStyle([clip("a", calm, someone)]), "gaze");
  assert.equal(pickCutStyle([clip("a", () => 0.9)], { type: "mv" }), "action");
  assert.equal(pickCutStyle([clip("a", () => 0.9)]), "hook");
  assert.equal(pickCutStyle([clip("a", calm)], { song: true }), "phrase");
});
