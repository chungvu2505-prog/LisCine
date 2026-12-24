import test from "node:test";
import assert from "node:assert/strict";
import { grey, motionBetween, pathOf, steady, zoomFor, stabAt, pack, covers, shakeOf, gauss, LEVELS } from "../editor/stabilize.js";
const W = 160, H = 288, frame = (dx, dy, r = 0, s = 1) => { const d = new Uint8ClampedArray(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const X = i - W / 2 - dx, Y = j - H / 2 - dy, c = Math.cos(-r) / s, n = Math.sin(-r) / s, u = c * X - n * Y, v = n * X + c * Y, g = 128 + 40 * Math.sin(u / 5) * Math.cos(v / 7) + 30 * Math.sin(u / 11 + v / 13) + 25 * Math.cos(v / 4.3 - u / 17); d.set([g, g, g, 255], (j * W + i) * 4); } return grey(d, W, H); };
test("đo đúng dời, xoay, phóng giữa hai khung, dưới một điểm ảnh", () => {
  for (const [x, y, r, s] of [[3.4, -2.6, 0, 1], [-9, 5, 0, 1], [1, 1, 0.02, 1], [0, 0, 0, 1.02]]) { const m = motionBetween(frame(0, 0), frame(x, y, r, s)); assert.ok(Math.abs(m.x - x) < 0.35 && Math.abs(m.y - y) < 0.35, JSON.stringify(m)); assert.ok(Math.abs(m.r - r) < 0.004 && Math.abs(m.s - (s - 1)) < 0.004, JSON.stringify(m)); }
});
const shaky = (n, go = 0) => pathOf(Array.from({ length: n }, (_, i) => ({ x: 4 * Math.sin(i * 1.9) + go, y: 3 * Math.cos(i * 2.3), r: 0.004 * Math.sin(i * 1.3), s: 0 })), 288);
test("đường sửa mượt hơn hẳn, không hở mép, trong mức cắt khung", () => {
  for (const [k, [, limit]] of Object.entries(LEVELS)) { if (k === "off") continue; const s = steady(shaky(75), { fps: 25, w: 160 / 288, h: 1, limit }); assert.ok(s, k); assert.ok(s.zoom <= limit + 1e-9 && s.zoom >= zoomFor(s.fix, 160 / 288, 1)); assert.ok(s.after < s.before * 0.35, `${k} ${s.before} ${s.after}`); }
});
test("cú lia có chủ ý vẫn đi, chỉ mất phần run", () => {
  const p = shaky(75, 5), s = steady(p, { fps: 25, w: 160 / 288, h: 1, limit: 1.14 }), moved = i => p[i].x + s.fix[i].x; assert.ok(moved(70) - moved(5) > 0.8 * (p[70].x - p[5].x) - 0.05);
  assert.equal(steady(pathOf(Array.from({ length: 40 }, (_, i) => ({ x: i % 2 ? 40 : -40, y: 0, r: 0, s: 0 })), 288), { fps: 25, w: 0.55, h: 1, limit: 1.06 })?.zoom > 1.06, false);
  assert.ok(Math.abs(gauss([0, 1, 2, 3, 4, 5, 6, 7], 1)[0]) < 0.05, "đường thẳng không bị bẻ ở đầu");
  assert.ok(shakeOf(pathOf(Array(40).fill({ x: 2, y: 0, r: 0, s: 0 }), 288), 25) < 1e-9, "lia đều không phải là rung");
});
test("lưu và đọc theo giờ nguồn; đổi tệp hoặc kéo ra ngoài đoạn đã đo thì biết cần làm lại", () => {
  const s = steady(shaky(75), { fps: 25, w: 0.55, h: 1 }), c = { fileId: "a", sourceIn: 1.4, stab: pack(s, { from: 1, fps: 25, level: "mid", fileId: "a" }) }, v = stabAt(c, 1 + 10 / 25);
  assert.ok(Math.abs(v.x - s.fix[10].x) < 1e-4); assert.ok(covers(c, 2)); assert.ok(!covers(c, 4)); assert.equal(stabAt({ ...c, fileId: "b" }, 2), null); assert.ok(Number.isFinite(stabAt(c, 99).x));
});
