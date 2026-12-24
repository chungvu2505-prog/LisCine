import test from "node:test";
import assert from "node:assert/strict";
import { bestParts, hookOf, keepBest } from "../editor/best.js";
import { describe } from "../editor/scenes.js";
import { frameShift, steadiness } from "../editor/analysis.js";
import { touched, fitShift, insertGroup, removeAndClose, magnetise } from "../editor/group.js";
const clip = (id, seconds, f, tone = 0.3) => ({ id, duration: seconds, moments: Array.from({ length: Math.floor((seconds - 0.2) / 0.2) }, (_, i) => { const t = 0.1 + i * 0.2; return { t, motion: 0.4, score: 0.6, crisp: 1, steady: 0.8, light: 0.4, pop: 0.3, dir: 0, sig: Array(18).fill(tone), face: { v: 0.1 }, ...f(t) }; }) });
const inside = (r, t) => r.parts.some(p => t > p.from && t < p.to);

test("đo rung: lia đều là vững, rung tay là không vững", () => {
  const wave = d => ({ col: Float32Array.from({ length: 240 }, (_, i) => 100 + 40 * Math.sin((i - d) / 9) + 20 * Math.sin((i - d) / 23)), row: Float32Array.from({ length: 300 }, (_, i) => 90 + 30 * Math.sin(i / 11)) });
  const [dx, dy] = frameShift(wave(0), wave(3.4));
  assert.ok(Math.abs(dx - 3.4 / 2.4) < 0.15 && Math.abs(dy) < 0.05, dx + " " + dy);
  const mid = l => steadiness(l, 0.1)[15];
  assert.ok(mid(Array.from({ length: 30 }, () => [1.5, 0])) > 0.95, "lia đều");
  assert.ok(mid(Array.from({ length: 30 }, (_, i) => [i % 2 ? 2 : -2, 0])) < 0.2, "rung");
});
test("chỉ giữ đoạn vững và nét, bỏ đầu cuối chỉnh máy, có ghi lý do", () => {
  const a = clip("a", 10, t => t < 3 ? { steady: 0.1 } : t > 7 ? { crisp: 0.3 } : {}), files = describe([a, clip("long", 20, () => ({}), 0.6)]), found = bestParts(files), r = found[0];
  assert.ok(inside(r, 5) && !inside(r, 1.5) && !inside(r, 8.5), JSON.stringify(r.parts));
  assert.ok(found[1].parts.every(p => p.to - p.from <= 6.01), "đoạn dài chỉ giữ sáu giây hay nhất");
  assert.ok(r.parts[0].from > 2.4 && r.parts.at(-1).to < 7.7);
  const k = keepBest(files, found)[0];
  assert.match(k.moments.find(m => m.t > 1).bad, /rung/);
  assert.match(k.moments.find(m => m.t > 8.5).bad, /nét/);
  assert.ok(!k.moments.find(m => m.t > 5).bad);
});
test("bỏ cả clip kém, giữ một bản khi trùng cảnh, nhưng không bỏ khi thiếu tư liệu hoặc đã gắn sao", () => {
  const list = () => [clip("a", 6, () => ({}), 0.2), clip("b", 6, () => ({}), 0.4), clip("c", 6, () => ({}), 0.6), clip("x", 6, () => ({ steady: 0.05, crisp: 0.3, score: 0.2 }), 0.8), clip("a2", 6, () => ({ steady: 0.6 }), 0.2)];
  const by = (l, o) => Object.fromEntries(bestParts(describe(l), o).map(f => [f.id, f]));
  const r = by(list(), {});
  assert.match(r.x.dropped, /kém/); assert.match(r.a2.dropped, /trùng/); assert.ok(!r.a.dropped);
  assert.ok(!by(list(), { need: 60 }).x.dropped);
  const star = list(); star[3].moments[4].star = true;
  assert.ok(!by(star, {}).x.dropped);
});
test("clip đều đẹp không bị cắt oan; đoạn hút là ánh mắt trong đoạn đẹp", () => {
  const even = clip("a", 5, () => ({})), look = clip("b", 8, t => ({ face: { v: 0.7, front: t > 4 && t < 5.5 ? 0.6 : 0, size: 0.3, clear: 1 } }), 0.5), files = describe([even, look]), found = bestParts(files);
  assert.ok(found[0].parts[0].to - found[0].parts[0].from > 4);
  const h = hookOf(files, found);
  assert.equal(h.fileId, "b"); assert.ok(h.t >= 3.9 && h.t <= 5.6);
});
const c = (id, start, duration, trackId = "v") => ({ id, start, duration, trackId });
const row = [c("a", 0, 2), c("b", 2, 1), c("d", 3, 3), c("e", 6, 1), c("m", 0, 7, "s")];
test("quét chọn đúng đoạn và đúng lớp", () => {
  const rows = [{ id: "v", top: 0, bottom: 58 }, { id: "s", top: 58, bottom: 116 }];
  assert.deepEqual(touched(row, rows, { x1: 1.5, x2: 3.2, y1: 5, y2: 40 }), ["a", "b", "d"]);
  assert.deepEqual(touched(row, rows, { x1: 2, x2: 3, y1: 5, y2: 40 }), ["b"]);
  assert.deepEqual(touched(row, rows, { x1: 6.5, x2: 9, y1: 30, y2: 90 }), ["e", "m"]);
});
test("dời, chèn và xóa dồn cả nhóm không đè nhau", () => {
  assert.equal(fitShift(row, new Set(["e"]), 5), 5);
  assert.equal(fitShift(row, new Set(["a", "b"]), -9), 0);
  assert.ok(Math.abs(fitShift(row, new Set(["a", "b"]), 6) - 7) < 1e-6);
  const n = insertGroup(row, new Set(["a", "b"]), "v", 6.2);
  assert.deepEqual(n, { d: 0, e: 6, a: 3, b: 5 });
  const gone = removeAndClose(row, new Set(["b", "e"]));
  assert.deepEqual(gone, { a: 0, d: 2, m: 0 });
});

test("nam châm: lớp chính luôn nối liền, chữ và tiếng động đi theo cảnh, nhạc đứng yên", () => {
  const c = (id, trackId, start, duration, extra = {}) => ({ id, trackId, start, duration, kind: "video", sourceIn: 0, sourceOut: duration, ...extra });
  const old = [c("a", "v", 0, 4), c("b", "v", 4, 2), c("d", "v", 6, 6), c("chu", "t", 7, 2, { kind: "text" }), c("tieng", "s", 4.5, 0.5, { kind: "audio", sfx: "whoosh" }), c("nhac", "m", 0, 12, { kind: "audio" })];
  assert.deepEqual(magnetise(old, old.filter(x => x.id !== "a"), "v"), { b: 0, d: 2, chu: 3, tieng: 0.5 });
  assert.deepEqual(magnetise(old, old.filter(x => x.id !== "a"), "v", { link: false }), { b: 0, d: 2 });
  assert.deepEqual(magnetise(old, old.filter(x => x.id !== "a"), "v", { fixed: new Set(["t"]) }), { b: 0, d: 2, tieng: 0.5 });
  /* Kéo dài cảnh giữa sang trái quá cả cảnh đầu vẫn giữ thứ tự. */
  const longer = old.map(x => x.id === "b" ? { ...x, start: -2, duration: 8 } : x);
  assert.deepEqual(magnetise(old, longer, "v", { keepOrder: true, link: false }), { b: 4, d: 12 });
  /* Cắt 1 giây đầu của cảnh cuối: chữ vẫn nằm đúng trên hình cũ. */
  const cut = old.map(x => x.id === "d" ? { ...x, start: 7, duration: 5, sourceIn: 1 } : x);
  assert.deepEqual(magnetise(old, cut, "v", { keepOrder: true }), { d: 6, chu: 6 });
});
