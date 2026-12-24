import test from "node:test";
import assert from "node:assert/strict";
import { readPose, describe, keyMoments, arrange, breathOf, partsOf } from "../editor/scenes.js";
import { emotionScenes, climaxOf } from "../editor/story.js";
import { slotDurations } from "../editor/plan.js";

const pose = pts => { const d = new Float32Array(51); pts.forEach(([x, y, v], i) => { d[i * 3] = y; d[i * 3 + 1] = x; d[i * 3 + 2] = v; }); return d; };
test("đọc khuôn mặt: nhìn vào ống kính, nhìn nghiêng, quay lưng, không có người", () => {
  const front = readPose(pose([[0.5, 0.3, 0.8], [0.53, 0.28, 0.8], [0.47, 0.28, 0.8], [0.57, 0.3, 0.8], [0.43, 0.3, 0.8], [0.65, 0.5, 0.8], [0.35, 0.5, 0.8]]));
  assert.ok(front.front > 0.9 && front.size > 0.2);
  const side = readPose(pose([[0.6, 0.3, 0.8], [0.58, 0.28, 0.8], [0.57, 0.28, 0.8], [0.45, 0.3, 0.8], [0.47, 0.3, 0.8], [0.5, 0.5, 0.8], [0.42, 0.5, 0.8]]));
  assert.equal(side.front, 0);
  const back = readPose(pose([[0.5, 0.3, 0.6], [0.47, 0.28, 0.6], [0.53, 0.28, 0.6], [0.43, 0.3, 0.8], [0.57, 0.3, 0.8], [0.35, 0.5, 0.8], [0.65, 0.5, 0.8]]));
  assert.equal(back.front, 0, "quay lưng không phải nhìn vào ống kính");
  assert.ok(back.back && !front.back && !side.back);
  assert.equal(readPose(pose(Array(7).fill([0.5, 0.5, 0.15]))).size, 0);
});
const none = { v: 0.1, front: 0, size: 0, x: 0.5 }, side = { v: 0.7, front: 0, size: 0.25, x: 0.5, clear: 1 }, gaze = { ...side, front: 0.6 };
const clip = (id, tone, face, extra = {}) => ({ id, duration: 8, moments: Array.from({ length: 38 }, (_, i) => ({ t: 0.25 + i * 0.2, motion: 0.4, score: 0.6, crisp: 1, pop: 0.2, dir: 0, sig: Array(18).fill(tone), face, ...extra[i] })) });
const around = (from, to, o) => Object.fromEntries(Array.from({ length: to - from }, (_, i) => [from + i, o]));
const files = () => [clip("a", 0.3, side), clip("b", 0.4, none, { 20: { peak: true, motion: 0.9 } }), clip("c", 0.35, side, around(10, 20, { face: gaze })), clip("d", 0.5, none, around(0, 38, { pop: 0.7 })), clip("e", 0.45, side), clip("f", 0.6, none), clip("g", 0.32, side, around(0, 38, { face: { ...gaze, clear: 0.4 } }))];

test("nhận ra khoảnh khắc: ánh mắt, đỉnh hành động, vật nổi bật; mặt mờ không tính", () => {
  const d = describe(files()), kinds = id => keyMoments(d.find(f => f.id === id)).map(k => k.kind);
  assert.ok(kinds("c").includes("gaze"));
  assert.ok(kinds("b").includes("action"));
  assert.ok(kinds("d").includes("beauty"));
  assert.ok(!kinds("g").includes("gaze"));
  for (const f of d) { const k = keyMoments(f); for (let i = 1; i < k.length; i++) assert.ok(k[i].t - k[i - 1].t >= 1.59); }
});
test("tự xếp thứ tự: ánh mắt để dành cho cao trào hoặc kết, không lặp hình, xen người với chi tiết, không theo tên file", () => {
  const d = describe(files()), scenes = emotionScenes("marketing", 20, null, 1.4), durations = slotDurations(scenes, { bpm: 92 }), order = arrange({ scenes, files: d, durations, type: "marketing" });
  assert.equal(order.length, durations.length);
  assert.ok(order.every(Boolean));
  assert.ok([order[climaxOf(scenes.slice(0, durations.length))].kind, order.at(-1).kind].includes("gaze"), "ánh mắt nằm ở cao trào hoặc cảnh kết");
  for (let i = 1; i < order.length; i++) assert.notEqual(order[i].fileId, order[i - 1].fileId, "hai cảnh liền nhau cùng một clip");
  const spans = order.map((o, i) => { const s = Math.max(0, Math.min(8 - durations[i], o.t - durations[i] * 0.4)); return [o.fileId, s, s + durations[i]]; });
  for (let i = 0; i < spans.length; i++) for (let j = 0; j < i; j++) if (spans[i][0] === spans[j][0]) assert.ok(Math.min(spans[i][2], spans[j][2]) - Math.max(spans[i][1], spans[j][1]) < 0.35);
  assert.ok(new Set(order.map(o => o.fileId)).size >= 6, "dùng nhiều clip khác nhau");
  const again = arrange({ scenes, files: d, durations, type: "marketing" });
  assert.deepEqual(again, order, "cùng tư liệu thì ra cùng kết quả");
});
test("gắn sao thì khoảnh khắc đó được đưa vào cao trào hoặc được ưu tiên hơn hẳn", () => {
  const list = files(), before = describe(list).find(f => f.id === "e").moments[15].wow;
  list[4].moments[15].star = true;
  const d = describe(list), scenes = emotionScenes("marketing", 20), durations = slotDurations(scenes, { bpm: 0 });
  assert.ok(d.find(f => f.id === "e").moments[15].wow > before + 0.25);
  assert.ok(arrange({ scenes, files: d, durations }).some(o => o?.fileId === "e" && Math.abs(o.t - list[4].moments[15].t) < 0.7));
  assert.ok(climaxOf(scenes) > 0);
});
test("tư liệu êm cắt thong thả hơn; khung mẫu không có vai trò vẫn chia được phần", () => {
  const quiet = [{ moments: Array(10).fill({ motion: 0.2 }) }], busy = [{ moments: Array(10).fill({ motion: 0.95 }) }];
  assert.ok(breathOf(quiet) > 1.7 && breathOf(busy) === 1);
  const p = partsOf(Array(10).fill({ duration: 1 }), "marketing");
  assert.equal(p[0], "hook"); assert.ok(p.includes("peak")); assert.equal(p.at(-1), "end");
});
