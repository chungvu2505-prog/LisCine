import test from "node:test";
import assert from "node:assert/strict";
import { readHand, markHand, tuneHand, flow, handShare, handLevel } from "../editor/handheld.js";
import { fitCuts, musicPoints, turnsOf, onBeat } from "../editor/musicmap.js";
import { steady, shakeOf, LEVELS } from "../editor/stabilize.js";
const film = (id, fn, n = 40) => ({ id, duration: n * 0.2, moments: Array.from({ length: n }, (_, i) => ({ t: i * 0.2, score: 0.5, motion: 0.3, crisp: 1, cam: "hand", jit: 0.5, vx: 0, vy: 0, ...fn(i) })) });
test("quay tay: phân biệt thở nhẹ, chỉnh khung và giật máy", () => {
  const f = film("a", i => i >= 10 && i <= 12 ? { vx: 20 } : i === 30 ? { jit: 4 } : { vx: 3 * Math.sin(i) }), h = readHand(f);
  assert.deepEqual(h.map((x, i) => x.fix ? i : -1).filter(i => i >= 0), [10, 11, 12]);
  assert.equal(h[30].jolt, 1);
  assert.ok(h[20].calm > 0.7);
  const m = markHand(f);
  assert.equal(m.moments[11].bad, "đang chỉnh khung"); assert.equal(m.moments[30].bad, "giật máy"); assert.ok(!m.moments[20].bad);
  const pan = film("p", i => i >= 10 && i <= 25 ? { vx: 25, cam: "left" } : {});
  assert.ok(!readHand(pan)[15].fix);
  const wild = markHand(film("w", () => ({ jit: 5 })));
  assert.ok(wild.moments.filter(x => x.bad).length <= 18);
  assert.ok(handShare([f]) > 0.9 && handShare([film("t", () => ({ cam: "still", jit: 0.05 }))]) === 0);
});
test("quay tay: điểm cắt né chỗ giật, nối cùng đà, không đổi độ dài, không đụng cảnh khóa", () => {
  assert.ok(flow([20, 0], [18, 2]) > 0.4 && flow([20, 0], [-20, 0]) < -0.4 && flow([1, 0], [0, 2]) > 0);
  const a = film("a", i => i === 5 || i === 14 ? { jit: 5 } : {}), b = film("b", i => i < 18 ? { vx: -20, cam: "right" } : { vx: 20, cam: "left" }), plan = [{ fileId: "a", sourceIn: 1, duration: 1.4 }, { fileId: "b", sourceIn: 3, duration: 1 }, { fileId: "a", sourceIn: 5, duration: 1, pinned: true }], r = tuneHand(plan, [a, b]);
  const s = r.plan[0];
  assert.ok(s.sourceIn > 1.05 && s.sourceIn + 1.4 < 2.8, String(s.sourceIn));
  assert.deepEqual(r.plan.map(x => x.duration), [1.4, 1, 1]);
  assert.equal(r.plan[2].sourceIn, 5);
  assert.equal(handLevel({ face: 0.8 }), "hand"); assert.equal(handLevel({ face: 0, motion: 0.8 }), "mid");
});
test("ổn định kiểu quay tay: bớt run nhưng còn hơi thở, cắt ít khung", () => {
  const path = Array.from({ length: 200 }, (_, i) => ({ x: 0.012 * Math.sin(i / 50 * 2.2) + 0.002 * Math.sin(i * 2.1), y: 0.002 * Math.cos(i * 1.7), r: 0, s: 0 })), o = { fps: 50, w: 1, h: 0.56 }, hand = steady(path, { ...o, limit: LEVELS.hand[1], keep: true }), full = steady(path, { ...o, limit: LEVELS.mid[1] }), left = s => { const x = path.map((p, i) => p.x + s.fix[i].x); return Math.max(...x) - Math.min(...x); };
  assert.ok(hand.after < shakeOf(path, 50) * 0.3);
  assert.ok(left(hand) > 0.012, "còn hơi thở"); assert.ok(left(hand) > left(full));
  assert.ok(hand.zoom <= LEVELS.hand[1] + 0.001);
});
const song = { period: 0.5, phase: 0.1, bar: 0, lift: 32, loud: Array.from({ length: 80 }, (_, k) => k < 16 ? 0.2 : k < 32 ? 0.5 : k < 60 ? 1 : 0.15), accent: Array.from({ length: 80 }, (_, k) => k % 4 ? 0.2 : 0.9) };
test("nhạc: tìm đúng cao trào, chỗ dâng, chỗ lắng; gợi ý cắt nằm trên phách", () => {
  assert.deepEqual(turnsOf(song).map(x => [x.k, x.kind]), [[16, "up"], [32, "lift"], [60, "down"]]);
  const p = musicPoints(song, 0.1, 30);
  assert.ok(p.cuts.length > 6 && p.cuts.some(t => Math.abs(t - 16.1) < 0.01));
  for (const t of p.cuts) assert.ok(Math.abs((t - 0.1) / 0.25 - Math.round((t - 0.1) / 0.25)) < 1e-6);
  assert.deepEqual(musicPoints(null, 0, 10), { cuts: [], turns: [] });
});
test("khớp nhát cắt: mọi nhát rơi vào phách, không quá độ dài hình có, giữ số cảnh", () => {
  const shots = [1.3, 2.2, 0.9, 1.7, 3.1, 1.2, 2].map(duration => ({ duration, max: duration * 1.3 })), d = fitCuts(shots, song, 0.1), cuts = [];
  d.slice(0, -1).reduce((t, x) => { cuts.push(t + x); return t + x; }, 0);
  assert.equal(d.length, 7); assert.equal(onBeat(cuts, song, 0.1), 1);
  d.forEach((x, i) => assert.ok(x >= 0.4 && x <= shots[i].max + 1e-6));
  assert.ok(fitCuts([{ duration: 0.2, max: 0.2 }, { duration: 1 }], song, 0).every(Number.isFinite));
});
