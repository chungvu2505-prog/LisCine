import test from "node:test";
import assert from "node:assert/strict";
import { cameraStep, cameraPath, profiles, sharpSpread, isMove } from "../editor/analysis.js";
import { DIRECTION, guessGenre } from "../editor/styles.js";
import { GENRES } from "../editor/genres.js";
import { TRANSITIONS } from "../editor/plan.js";
import { cutStyle } from "../editor/cuts.js";
import { describe } from "../editor/scenes.js";
import { curveMean } from "../editor/ramp.js";
import { writeScript, layOut, cast, timeShots, direct, tellScript, weightsOf, isEnergetic, joinCam, slowLimit, chooseRamp, look, survey } from "../editor/director.js";
/* Một khung có hoa văn, dịch ngang x điểm và phóng z lần. */
const W = 120, H = 200, scene = (x, z = 1, y = 0) => { const d = new Uint8ClampedArray(W * H * 4); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = (i - W / 2) / z + W / 2 - x, v = (j - H / 2) / z + H / 2 - y, c = 128 + 50 * Math.sin(u / 7) + 40 * Math.sin(u / 17 + 1) + 30 * Math.sin(v / 11) + 25 * Math.sin(v / 23 + 2); d.set([c, c, c, 255], (j * W + i) * 4); } return d; };
const camOf = list => { const p = list.map(s => profiles(s, W, H)); return cameraPath(p.map((x, i) => i ? cameraStep(p[i - 1], x) : { x: 0, y: 0, mx: 0, my: 0, z: 0 }), 0.1); };
const most = path => { const c = {}; for (const x of path.slice(3, -3)) c[x.cam] = (c[x.cam] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; };
test("phân biệt cú máy có chủ ý với rung tay và đứng yên", () => {
  const n = 24, noise = i => [2.4, -2.8, 1.9, -2.2, 3, -2.6][i % 6];
  assert.equal(most(camOf(Array.from({ length: n }, () => scene(0)))), "still");
  assert.equal(most(camOf(Array.from({ length: n }, (_, i) => scene(i * 1.5)))), "left");
  assert.equal(most(camOf(Array.from({ length: n }, (_, i) => scene(-i * 1.5 + 0.3 * noise(i) / 3)))), "right");
  assert.equal(most(camOf(Array.from({ length: n }, (_, i) => scene(0, 1.012 ** i)))), "in");
  assert.equal(most(camOf(Array.from({ length: n }, (_, i) => scene(noise(i))))), "shake");
  assert.ok(sharpSpread(scene(0), W, H) > 0.9);
});
/* Tư liệu giả: mỗi file một kiểu. */
const make = (id, duration, o) => ({ id, duration, moments: Array.from({ length: Math.round(duration / 0.2) }, (_, i) => ({ t: 0.1 + i * 0.2, motion: 0.3, score: 0.5, crisp: 1, sharp: 20, steady: 0.8, light: 0.4, spread: 0.45, cam: "still", go: 0, rise: 0, dir: 0, sig: Array.from({ length: 18 }, (_, k) => ((o.tone || 0.3) + k * 0.01 * (o.mix || 1)) % 1), ...(typeof o.m === "function" ? o.m(i) : o.m) })) });
const files = describe([
  make("rong", 6, { tone: 0.2, m: i => ({ spread: 0.8, cam: i > 4 && i < 20 ? "left" : "still", go: i > 4 && i < 20 ? 20 : 0, motion: 0.5 }) }), make("nguoi", 6, { tone: 0.5, m: i => ({ face: { v: 0.8, front: i > 15 ? 0.5 : 0, size: 0.35, x: 0.5 } }) }), make("tay", 6, { tone: 0.35, m: i => ({ spread: 0.3, motion: i === 14 ? 0.95 : 0.5, peak: i === 14 }) }),
  make("vat", 5, { tone: 0.7, m: { spread: 0.25, pop: 0.9, score: 0.8 } }), make("nguoi2", 5, { tone: 0.55, mix: 2, m: { face: { v: 0.8, front: 0, size: 0.2, x: 0.4 } } }), make("rung", 5, { tone: 0.15, m: { cam: "shake", steady: 0.1, score: 0.7 } }), make("vat2", 5, { tone: 0.8, mix: 3, m: { spread: 0.3 } }), make("rong2", 6, { tone: 0.25, mix: 2, m: { spread: 0.7 } })
]);
const run = (genre, more = {}) => { const script = writeScript(files, { genre }), st = DIRECTION[genre], energetic = isEnergetic(genre), weights = weightsOf(genre), slots = layOut(script, 16), picks = cast(files, slots, { tell: st.tell, weights, energetic, ...more }), lengths = timeShots(picks, slots, { grid: 100, target: 16 }), plan = direct(picks, slots, lengths, { style: st, weights, amounts: { ...st, ...more.amounts }, energetic, fpsOf: () => 50 }); return { script, slots, picks, plan }; };
test("16 thể loại đều có dàn ý 5 phần hợp lệ", () => {
  assert.deepEqual(Object.keys(DIRECTION).sort(), Object.keys(GENRES).sort());
  for (const [k, d] of Object.entries(DIRECTION)) { assert.equal(d.beats.length, 5, k); assert.ok(Math.abs(d.beats.reduce((s, b) => s + b.share, 0) - 1) < 1e-6, k); assert.ok(d.soft.every(t => t in TRANSITIONS) && cutStyle(d.cut) && d.shot[0] < d.shot[1], k); assert.equal(new Set(d.beats.map(b => b.name)).size, 5); }
  assert.ok(DIRECTION[guessGenre(survey(files))]);
});
test("dựng theo kịch bản: đủ phần, liền mạch, không lặp hình, tránh máy rung", () => {
  for (const genre of Object.keys(DIRECTION)) {
    const { plan, script } = run(genre);
    assert.ok(plan.length >= 4, genre);
    plan.forEach((s, i) => { const f = files.find(x => x.id === s.fileId), len = s.duration * curveMean(s.ramp); assert.ok(s.sourceIn >= -1e-6 && s.sourceIn + len <= f.duration + 0.06, `${genre} ${s.fileId}`); if (i) assert.ok(Math.abs(s.start - plan[i - 1].start - plan[i - 1].duration) < 1e-6); });
    plan.forEach((a, i) => plan.slice(i + 1).forEach(b => { if (a.fileId === b.fileId) { const x = a.sourceIn + a.duration * curveMean(a.ramp), y = b.sourceIn + b.duration * curveMean(b.ramp); assert.ok(Math.min(x, y) - Math.max(a.sourceIn, b.sourceIn) < 0.45 * Math.min(a.duration, b.duration), `${genre} lặp ${a.fileId}`); } }));
    assert.ok(plan.slice(1).every((s, i) => s.fileId !== plan[i].fileId), genre);
    assert.ok(plan.filter(s => s.fileId === "rung").length <= 1, genre);
    assert.ok(plan.slice(1).filter(s => s.transition !== "none").every(s => s.turn && DIRECTION[genre].soft.includes(s.transition)), genre);
    assert.ok(plan.filter(s => s.transition !== "none").length <= Math.ceil(plan.length / 3) + 1, genre);
    const told = tellScript(script, plan);
    assert.ok(told.beats.length >= 3 && told.beats.every(b => b.shots.every(x => x.text)), genre);
  }
  assert.ok(run("film").plan.slice(0, 3).some(s => ["rong", "rong2"].includes(s.fileId)), "phim mở bằng không gian");
});
test("sửa kịch bản thì bản dựng theo đúng: bỏ phần, đổi thứ tự", () => {
  const beats = DIRECTION.film.beats.filter((_, i) => i !== 2).reverse(), script = writeScript(files, { genre: "film", custom: beats }), slots = layOut(script, 16);
  assert.deepEqual([...new Set(slots.map(s => s.role))], beats.map(b => b.name));
  assert.ok(Math.abs(slots.reduce((s, x) => s + x.duration, 0) - 16) < 1e-6);
});
test("gợi ý của AI, cảnh khóa, hướng máy và giới hạn làm chậm", () => {
  const slots = layOut(writeScript(files, { genre: "vlog" }), 16), picks = cast(files, slots, { hints: [undefined, { fileId: "vat2", t: 2.5 }] });
  assert.equal(picks[1].f.id, "vat2");
  const pin = { fileId: "vat", sourceIn: 1, sourceOut: 2.5, duration: 1.5, transition: "none", fx: { type: "none" } }, held = cast(files, slots, { pinned: new Map([[2, pin]]) });
  assert.equal(held.find(p => p.slot === 2).pin, pin);
  assert.ok(joinCam("left", "left") > joinCam("left", "up") && joinCam("left", "right") === 0);
  assert.equal(slowLimit(25), 0.96); assert.ok(slowLimit(120) <= 0.25);
  const p = { f: files[2], from: 1, len: 2, v: look(files[2], 1.5, 2.5) }, slot = { energy: 0.95 };
  assert.ok(Math.min(...chooseRamp(p, 2, slot, { amount: 80, energetic: true, fps: 100 }).points) < 0.7);
  const low = chooseRamp(p, 2, slot, { amount: 80, energetic: true, fps: 25 });
  assert.ok(!low || Math.min(...low.points) >= 0.95);
  assert.ok(isMove("in") && !isMove("hand"));
});
test("video sôi động luôn có ít nhất một cảnh uốn tốc độ, kể cả khi tư liệu tĩnh", () => {
  const dull = describe(["a", "b", "c", "d"].map((id, i) => make(id, 6, { tone: 0.2 + i * 0.15, m: { motion: 0.2 } }))), script = writeScript(dull, { genre: "advert" }), st = DIRECTION.advert, slots = layOut(script, 9), picks = cast(dull, slots, { energetic: true }), lengths = timeShots(picks, slots, { target: 9 });
  const go = ramp => direct(picks, slots, lengths, { style: st, amounts: { ...st, ramp }, energetic: true, fpsOf: () => 25 }).filter(s => s.ramp).length;
  assert.ok(go(st.ramp) >= 1); assert.equal(go(0), 0);
});
