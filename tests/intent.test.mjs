import test from "node:test";
import assert from "node:assert/strict";
import { cleanItem, understand } from "../editor/intent.js";
import { backSpot, behindSpot, makeTrack, placeAt, spotsOf, trackAt, underSign } from "../editor/track.js";
import { FIELDS, PARTICLES } from "../editor/vfx.js";
import { EFFECTS3 } from "../editor/intent.js";
import fs from "node:fs";
const ctx = { scenes: [{ start: 0, duration: 4 }, { start: 4, duration: 3 }, { start: 7, duration: 5 }], end: 12, now: 1 };
const one = (s, c = ctx) => { const u = understand(s, c); assert.equal(u.items.length, 1, s + " → " + JSON.stringify(u)); return { ...u.items[0], u }; };
test("hiểu đúng vật, chất liệu, chỗ đặt", () => {
  const crown = one("Đặt vương miện bằng bạc lên trên đầu cô ấy"); assert.equal(crown.shape, "crown"); assert.equal(crown.material, "silver"); assert.equal(crown.anchor, "head");
  const smoke = one("cho khói trầm bay lên từ tay"); assert.equal(smoke.fx, "smoke"); assert.equal(smoke.anchor, "hand");
  const ring = one("vòng trầm xoay quanh người"); assert.deepEqual([ring.shape, ring.material, ring.motion, ring.anchor], ["bracelet", "wood", "orbit", "body"]);
  const word = one("chữ “Bùng nổ mùa Hè” bằng vàng sau lưng người"); assert.equal(word.text, "Bùng nổ mùa Hè"); assert.equal(word.behind, true); assert.equal(word.material, "gold");
});
test("hiểu thời điểm và câu không dấu", () => {
  assert.deepEqual([one("tuyết rơi từ giây 2 đến giây 5").u.time.from, one("tuyết rơi từ giây 2 đến giây 5").u.time.to], [2, 5]);
  assert.equal(one("pháo hoa ở cảnh 2").u.time.from, 4); assert.equal(one("mưa ở cảnh cuối").u.time.from, 7);
  assert.equal(one("lua chay o duoi").fx, "fire");
});
test("hai vật nói chung một chỗ thì cùng nằm chỗ đó", () => { const u = understand("khói và lửa sau lưng", ctx); assert.equal(u.items.length, 2); assert.ok(u.items.every(i => i.behind)); });
test("chưa hiểu thì nói thật, không làm bừa", () => { const u = understand("con rồng phun nước", ctx); assert.ok(u.miss.includes("rồng")); assert.equal(u.items.length, 0); });
test("sửa bằng lời cái đang có", () => {
  const items = [{ id: "a", type: "vfx", fx: "smoke", size: 0.5, amount: 0.6, speed: 1 }, { id: "b", type: "object", shape: "crown", size: 0.3, speed: 1 }], c = { ...ctx, items, selected: "b" };
  assert.deepEqual(understand("bỏ khói", c).edits, [{ id: "a", drop: true }]);
  const big = understand("to hơn", c).edits; assert.equal(big[0].id, "b"); assert.ok(big[0].set.size > 0.3);
  assert.equal(understand("đổi màu đỏ", c).edits[0].set.color, "#ff3b30");
  assert.equal(understand("thêm bụi vàng", c).items[0].fx, "dust");
});
test("dữ liệu AI trả về được lọc, chỉ nhận thứ máy vẽ được", () => {
  assert.equal(cleanItem({ type: "object", shape: "dragon" }), null); assert.equal(cleanItem({ type: "vfx", fx: "<b>" }), null);
  const d = cleanItem({ type: "object", shape: "made", label: "Rồng", parts: [{ s: "sphere", p: [0, 0, 0], k: [9, 1, 1], c: "#ff0000" }, { s: "cone", p: [0, 1, 0], k: [1, 1, 1], c: "x" }, { s: "hack" }] });
  assert.equal(d.parts.length, 2); assert.equal(d.parts[0].k[0], 2); assert.equal(d.parts[1].c, "#cccccc");
  assert.deepEqual(cleanItem({ type: "vfx", fx: "smoke", x: 0.3, y: 0.7 }).at, [0.3, 0.7]);
});
test("mọi hiệu ứng trong danh mục đều có cách vẽ", () => { for (const k in EFFECTS3) assert.ok(k === "aura" || PARTICLES[k] || FIELDS[k], k); });
const pose = (x, y) => Array.from({ length: 17 }, (_, i) => ({ x: x + [0, 0.02, -0.02, 0.05, -0.05, 0.12, -0.12][i] || x, y: y + (i < 5 ? 0 : i < 7 ? 0.15 : i < 11 ? 0.3 : 0.5), v: 0.8 }));
test("bám người: mượt trong cảnh, nhảy đúng ở nhát cắt", () => {
  const l = Array.from({ length: 20 }, (_, i) => spotsOf(pose(i < 10 ? 0.3 : 0.7, 0.4), 0.5625)), t = makeTrack(l, "head", 0.2, [2]);
  assert.ok(Math.abs(trackAt(t, 1.95)[0] - 0.3) < 0.01); assert.ok(Math.abs(trackAt(t, 2.02)[0] - 0.7) < 0.01);
  l[4] = null; assert.ok(makeTrack(l, "head", 0.2, [2])); assert.equal(makeTrack(l.map(() => null), "head", 0.2), null);
  assert.ok(placeAt({ track: t, dx: 0.1 }, 0.5).x > 0.39);
  assert.ok(behindSpot(l)[1] < 0.4); assert.ok(backSpot(l)[1] > 0.5);
});
test("đổi cảnh bên dưới thì biết phải bám lại", () => { const c = [{ fileId: "x", start: 0, duration: 4, sourceIn: 0 }]; assert.notEqual(underSign(c, 0, 4), underSign([{ ...c[0], sourceIn: 1 }], 0, 4)); assert.equal(underSign(c, 0, 4), underSign([...c, { fileId: "y", start: 9, duration: 1 }], 0, 4)); });
test("ba bộ chữ 3D có đủ chữ tiếng Việt", () => { const all = "aăâbcdđeêghiklmnoôơpqrstuưvxy" + "àáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ0123456789!?.,"; for (const f of ["dam", "sang", "mem"]) { const { glyphs } = JSON.parse(fs.readFileSync(new URL(`../assets/type3d/${f}.json`, import.meta.url))); for (const c of all + all.toUpperCase()) assert.ok(glyphs[c]?.[1], f + " thiếu " + c); } });
