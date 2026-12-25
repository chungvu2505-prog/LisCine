import test from "node:test";
import assert from "node:assert/strict";
import { arcOf, fadeKeys, slowRate, stretch, subject } from "../editor/slowmo.js";
const file = { id: "a", duration: 4, marks: [{ from: 1, to: 2, label: "KEEP" }], moments: Array.from({ length: 20 }, (_, i) => ({ t: 0.1 + i * 0.2, motion: 0.8, score: 0.5, steady: 0.25, spread: 0.25, cam: "shake", go: 40, vx: 40, vy: 0, jit: 1.8, bad: "rung máy" })) };
test("làm chậm tới mức vẫn đủ hình", () => { assert.equal(slowRate(60), 0.5); assert.equal(slowRate(120), 0.3); assert.equal(slowRate(30), 0.7); assert.equal(slowRate(0), 0.7); });
test("kéo giãn: thời gian dài ra, rung và tốc độ lia giảm, rung nhẹ thì dùng lại được", () => {
  const s = stretch(file, 0.5); assert.equal(s.duration, 8); assert.ok(Math.abs(s.moments[1].t - 0.6) < 1e-9); assert.equal(s.moments[0].go, 20); assert.ok(s.moments[0].steady > 0.5); assert.equal(s.moments[0].cam, "hand"); assert.equal(s.moments[0].bad, undefined); assert.deepEqual([s.marks[0].from, s.marks[0].to], [2, 4]);
  assert.equal(file.moments[0].bad, "rung máy"); assert.equal(stretch(file, 1), file);
  assert.equal(stretch({ ...file, moments: [{ ...file.moments[0], bad: "mờ, mất nét" }] }, 0.5).moments[0].bad, "mờ, mất nét");
});
test("món đồ trên tay đáng giá hơn, một khung báo nhầm thì không tính", () => {
  const plain = subject(file, [{ t: 1, hand: false }, { t: 3, hand: true }]).moments[0], held = subject(file, [{ t: 1, hand: true }, { t: 2, hand: true }, { t: 3, hand: true }]).moments[0];
  assert.equal(plain.hold, undefined); assert.equal(held.hold, 1); assert.ok(held.feel > plain.feel);
  const wide = subject({ ...file, moments: [{ ...file.moments[0], spread: 1 }] }).moments[0]; assert.ok(wide.feel < plain.feel);
});
test("mở bằng không gian, cao trào là cảnh trên tay", () => {
  const see = (size, hold = 0) => ({ size, hold, motion: 0.2 }), plan = l => l.map((s, i) => ({ start: i * 2.5, duration: 2.5, see: s })), good = plan([see(3), see(0), see(0), see(0, 1), see(2)]), poor = plan([see(0, 1), see(0), see(0), see(3), see(2)]);
  assert.ok(arcOf(good) > arcOf(poor) + 0.05); assert.ok(arcOf(good.map((s, i) => i === 1 ? { ...s, duration: 6 } : s)) < arcOf(good));
});
test("mờ vào ở đầu, tắt dần ở cuối", () => { assert.deepEqual(fadeKeys(3, true, false).map(k => k.alpha), [0, 1]); const l = fadeKeys(3, false, true); assert.equal(l.at(-1).t, 3); assert.equal(l.at(-1).alpha, 0); assert.equal(fadeKeys(3, false, false), null); });
