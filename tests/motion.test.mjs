import test from "node:test";
import assert from "node:assert/strict";
import { poseAt, withKey, withoutKey, shiftKeys, makeMove, MOVES, smooth, keyNear } from "../editor/motion.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
test("keyframe nối mượt: không vọt lố, vận tốc liền mạch, đứng yên hai đầu", () => {
  const c = { keys: [{ t: 0, zoom: 1, x: 0 }, { t: 1, zoom: 1.2, x: 0.2 }, { t: 3, zoom: 1.5, x: 0.3 }, { t: 4, zoom: 1.5, x: -0.1 }] };
  for (const k of c.keys) { near(poseAt(c, k.t).zoom, k.zoom); near(poseAt(c, k.t).x, k.x); }
  const dt = 0.01, v = (u, p) => (poseAt(c, u + dt)[p] - poseAt(c, u)[p]) / dt;
  for (let u = 0; u < 3.98; u += dt) { const p = poseAt(c, u); assert.ok(p.zoom >= 1 - 1e-9 && p.zoom <= 1.5 + 1e-9 && p.x <= 0.3 + 1e-9); assert.ok(Math.abs(v(u + dt, "x") - v(u, "x")) < 0.05, "gãy vận tốc ở " + u); }
  assert.ok(Math.abs(v(0, "zoom")) < 0.01 && Math.abs(v(3.98, "x")) < 0.05);
  near(poseAt({ ...c, ease: "linear" }, 0.5).x, 0.1);
  near(poseAt({ ...c, ease: "ease" }, 0.5).x, 0.1);
  near(poseAt(c, 9).x, -0.1);
  near(smooth(0.5), 0.5);
});
test("đặt, bỏ, tách keyframe không đụng tới bản cũ", () => {
  const c = {}, a = { keys: withKey(c, 1, { zoom: 1.3 }) }, b = { keys: withKey(a, 2, { x: 0.1 }) };
  assert.equal(c.keys, undefined); assert.equal(a.keys.length, 1); assert.equal(b.keys.length, 2);
  near(b.keys[1].zoom, 1.3);
  assert.equal(withKey(b, 1.03, { zoom: 2 }).length, 2);
  assert.equal(withoutKey(b, 1).length, 1);
  assert.equal(keyNear(b, 1.5), null);
  const right = { keys: shiftKeys(b.keys, -1.5) };
  for (const u of [0, 0.2, 0.5, 1]) near(poseAt(right, u).x, poseAt(b, u + 1.5).x);
  for (const id of Object.keys(MOVES)) for (const d of [0.4, 3, 12]) { const k = makeMove(id, d); assert.ok(k.length > 1 && k[0].t === 0 && Math.abs(k.at(-1).t - d) < 0.01 && k.every((x, i) => !i || x.t > k[i - 1].t), id); }
});
