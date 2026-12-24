import test from "node:test";
import assert from "node:assert/strict";
import { frameFeature, detectCuts, cutsToScenes, detectBeat, beatAlignment } from "../editor/analysis.js";
import { buildPlan, slotDurations, overlap } from "../editor/plan.js";
import { sanitize } from "../editor/gemini.js";

const solid = (r, g, b, shift = 0) => { const a = new Uint8ClampedArray(32 * 18 * 4); for (let i = 0; i < 576; i++) { const k = ((i + shift) % 32) * 2; a.set([r + k, g + k, b + k, 255], i * 4); } return frameFeature(a); };
const mix = (a, b, q) => solid(...a.map((v, i) => v + (b[i] - v) * q));

test("tìm đúng điểm cắt, chớp sáng, qua đen, chồng mờ và bỏ qua chuyển động nhẹ", () => {
  const A = [150, 40, 30], B = [30, 60, 150], frames = [];
  const hold = (c, n) => { for (let i = 0; i < n; i++) frames.push(solid(...c, i % 3)); };
  hold(A, 12); hold(B, 12);
  frames.push(solid(190, 190, 190)); hold(A, 12);
  frames.push(solid(-60, -60, -60)); hold(B, 14);
  for (let i = 1; i < 9; i++) frames.push(mix(B, [160, 170, 60], i / 9));
  hold([160, 170, 60], 14);
  assert.deepEqual(detectCuts(frames).map(c => c.type), ["cut", "flash", "black", "dissolve"]);
  assert.deepEqual(detectCuts(Array.from({ length: 40 }, (_, i) => solid(...A, i % 4))), []);
});
test("đổi điểm cắt thành danh sách cảnh", () => {
  const s = cutsToScenes([{ time: 1, type: "cut" }, { time: 1.05, type: "cut" }, { time: 3, type: "flash" }], 5);
  assert.deepEqual(s.map(x => x.duration), [1, 2, 2]);
  assert.equal(s[2].transition, "flash");
});
for (const [bpm, phase] of [[120, 0.2], [96, 0], [140, 0.3]]) test(`nhận ra nhịp ${bpm} BPM và vị trí phách`, () => {
  const sr = 22050, x = new Float32Array(sr * 16);
  for (let t = phase; t < 16; t += 60 / bpm) for (let i = 0, p = Math.round(t * sr); i < 1500 && p + i < x.length; i++) x[p + i] += Math.sin(i * 0.12) * Math.exp(-i / 300);
  const b = detectBeat(x, sr), period = 60 / bpm, r = Math.abs(b.phase - phase % period);
  assert.ok(Math.abs(b.bpm - bpm) < 0.5, `${b.bpm}`);
  assert.ok(Math.min(r, period - r) < 0.03, `pha ${b.phase}`);
  assert.equal(beatAlignment([phase + period * 2, phase + period * 5], b), 1);
});
test("im lặng thì không bịa ra nhịp", () => assert.equal(detectBeat(new Float32Array(22050 * 8), 22050).bpm, 0));

const moments = d => Array.from({ length: Math.floor(d * 2) }, (_, i) => ({ t: i / 2 + 0.25, score: 0.5 + (i % 3) * 0.1, motion: 0.5 }));
const files = [["a", 12], ["b", 8], ["c", 1]].map(([id, duration]) => ({ id, duration, moments: moments(duration) }));
const scenes = [1.1, 0.4, 2.2, 0.6, 1.4].map((duration, i) => ({ duration, motion: 0.5, transition: i === 2 ? "flash" : "none" }));
test("mọi cảnh rơi đúng nửa phách, liền nhau và nằm trong nguồn", () => {
  const plan = buildPlan({ scenes, files, bpm: 120 });
  assert.equal(plan.length, 5);
  let t = 0;
  for (const s of plan) {
    assert.ok(Math.abs(s.start - t) < 1e-6);
    assert.ok(Math.abs(s.duration / 0.25 - Math.round(s.duration / 0.25)) < 1e-6);
    assert.ok(s.sourceIn >= 0 && s.sourceIn + s.duration <= files.find(f => f.id === s.fileId).duration + 1e-6);
    t += s.duration;
  }
  assert.equal(plan[2].transition, "flash");
  plan.forEach((s, i) => assert.equal(overlap(plan.slice(0, i).map(p => ({ fileId: p.fileId, start: p.sourceIn, end: p.sourceIn + p.duration })), s.fileId, s.sourceIn, s.sourceIn + s.duration), 0));
});
test("theo gợi ý của AI, giữ cảnh đã khóa và không dài hơn tư liệu", () => {
  const order = [{ fileId: "b", t: 4 }], pinned = new Map([[3, { fileId: "a", sourceIn: 7, duration: 1.25, transition: "zoom" }]]);
  const plan = buildPlan({ scenes, files, bpm: 120, order, factors: [2], pinned });
  assert.equal(plan[0].fileId, "b");
  assert.equal(plan[0].duration, 2.25);
  assert.deepEqual([plan[3].sourceIn, plan[3].duration, plan[3].transition], [7, 1.25, "zoom"]);
  assert.ok(buildPlan({ scenes: Array(50).fill({ duration: 2 }), files }).reduce((s, x) => s + x.duration, 0) <= 21.01);
  assert.ok(slotDurations(scenes, { pace: 0.1, bpm: 120 }).every(d => d >= 0.3));
});
test("lọc kết quả AI sai định dạng", () => {
  const frames = [{ id: "1.1", fileId: "a", t: 1 }];
  const r = sanitize({ style: { name: "x".repeat(200), mood: "lạ" }, slots: [{ slot: 1, frame: "1.1", factor: 9 }, { slot: 2, frame: "9.9", factor: "a" }, { slot: 99, frame: "1.1" }], sampleTransitions: [{ cut: 2, type: "nổ" }, { cut: 3, type: "zoom" }], texts: [{ from: 1, to: 50, text: " Chào  bạn ", position: "?" }, { from: -1, to: 1, text: "x" }] }, { sceneCount: 5, slotCount: 4, frames });
  assert.equal(r.style.mood, "");
  assert.equal(r.style.name.length, 60);
  assert.equal(r.order.filter(Boolean).length, 1);
  assert.equal(r.factors[0], 2);
  assert.deepEqual([...r.transitions], [[2, "zoom"]]);
  assert.deepEqual(r.texts, [{ from: 0, to: 3, text: "Chào bạn", role: "info", position: "bottom" }]);
  assert.deepEqual(sanitize(null, { sceneCount: 1, slotCount: 1, frames }).texts, []);
});
