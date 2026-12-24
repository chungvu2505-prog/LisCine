import test from "node:test";
import assert from "node:assert/strict";
import { stackOrder, layerOf, roomFor, layerGrade, toneActs, planFx, TONES, LAYER_FX, placeOf, PLACES } from "../editor/layers.js";
import { buildMerged, buildLut, newGrade, isManual, gradeFunction } from "../editor/color.js";
import { matchScript, beatsFrom } from "../editor/follow.js";
import { paceOf, speedFor, SPEEDS } from "../editor/pace.js";
import { magnetise } from "../editor/group.js";
import { writeScript, layOut, cast } from "../editor/director.js";
import { describe } from "../editor/scenes.js";

const T = (id, kind) => ({ id, kind });
test("thứ tự lớp: chữ, màu, hiệu ứng, hình phủ, hình chính, nhạc, tiếng động", () => {
  const tracks = [T("v1", "video"), T("t1", "text"), T("a1", "audio"), T("s1", "audio"), T("e1", "fx"), T("c1", "color"), T("v2", "video"), T("a2", "audio"), T("c2", "color")];
  assert.deepEqual(stackOrder(tracks).map(t => t.id), ["t1", "c2", "c1", "e1", "v2", "v1", "a1", "a2", "s1"]);
  assert.deepEqual(tracks.map(t => layerOf(t, tracks)), ["video", "text", "music", "sfx", "fx", "color", "over", "music", "color"]);
  const clips = [{ trackId: "c1", start: 0, duration: 5 }];
  assert.equal(roomFor(tracks, clips, "color", 2, 1).id, "c2");
  assert.equal(roomFor(tracks, clips, "color", 5, 1).id, "c1");
});
test("lớp phủ cả phim không bị nam châm kéo theo cảnh", () => {
  const c = (id, start, more) => ({ id, trackId: "v", start, duration: 2, sourceIn: 0, sourceOut: 2, kind: "video", ...more }), old = [c("a", 0), c("b", 2), c("mau", 0, { trackId: "c", kind: "color", whole: true }), c("hieu", 2, { trackId: "e", kind: "fx" })];
  assert.deepEqual(magnetise(old, old.filter(x => x.id !== "a").map(x => ({ ...x })), "v"), { b: 0, hieu: 0 });
});
test("LUT gộp bằng áp lần lượt từng lớp; độ đậm 0 là màu gốc; tông dựng sẵn không bị coi là chỉnh tay", () => {
  const a = layerGrade({ tone: "warm" }), b = layerGrade({ tone: "teal" }), f = gradeFunction(a), g = gradeFunction(b), lut = buildMerged([a, b], 5), i = (3 * 25 + 2 * 5 + 1) * 3, want = g(f([1 / 4, 2 / 4, 3 / 4]));
  want.forEach((v, k) => assert.ok(Math.abs(lut[i + k] - v) < 1e-5));
  const flat = buildLut({ ...a, mix: 0 }, 3);
  assert.ok(Math.abs(flat[3] - 0.5) < 1e-6 && Math.abs(flat[4]) < 1e-6);
  for (const k in TONES) assert.equal(isManual(layerGrade({ tone: k })), false, k);
  const noir = gradeFunction(layerGrade({ tone: "noir" }))([0.8, 0.3, 0.2]);
  assert.ok(Math.max(...noir) - Math.min(...noir) < 0.03);
  assert.equal(newGrade().mix, undefined);
});
test("tông theo mạch phim đổi đúng nhát cắt, phủ kín phim", () => {
  const l = toneActs([2, 5, 9, 13], 15);
  assert.deepEqual(l.map(x => x.start), [0, 5, 9]);
  assert.equal(l.reduce((s, x) => s + x.duration, 0), 15);
});
test("hiệu ứng: có khoảng nghỉ, mức 0 thì không có; làm lại ra bản khác", () => {
  const shots = Array.from({ length: 9 }, (_, i) => ({ start: i, duration: 1.2, motion: i % 2 ? 0.8 : 0.2, wow: 0.3 })), a = planFx(shots, { energetic: true, turn: 1, length: 10 }), b = planFx(shots, { energetic: true, turn: 2, length: 10 });
  assert.ok(a.shots.length > 2 && a.shots.length < shots.length);
  assert.notDeepEqual(a, b);
  assert.equal(planFx(shots, { amount: 0 }).shots?.length || 0, 0);
  for (const x of [...a.shots, a.whole, planFx(shots, { turn: 0, length: 9 }).whole].filter(Boolean)) assert.ok(LAYER_FX[x.type]);
  assert.equal(placeOf({ pose: PLACES.tr[1] }), "tr");
});
test("tốc độ tự động: đỉnh hành động thì uốn cong, cảnh lặng thì nhanh hơn, tiếng gốc thì giữ nguyên", () => {
  const v = { motion: 0.6, peak: { t: 3.2, motion: 0.8 }, face: 0, gaze: 0 }, o = { duration: 2, fps: 60, room: 3 };
  const hit = paceOf(v, o);
  assert.equal(hit.ramp.type, "hero"); assert.equal(hit.focus, 3.2);
  assert.ok(paceOf({ motion: 0.1, face: 0, gaze: 0 }, o).speed > 1);
  assert.ok(paceOf({ motion: 0.3, face: 0.9, gaze: 0 }, o).speed < 1);
  assert.equal(paceOf({ motion: 0.3, face: 0.9, gaze: 0 }, { ...o, fps: 25 }).speed >= 0.95, true);
  assert.deepEqual([paceOf(v, { ...o, heard: true }).speed, paceOf(v, { ...o, heard: true }).ramp], [1, null]);
  for (const k in SPEEDS) assert.ok(speedFor(k, v, o).why);
  assert.equal(speedFor("bullet", v, o).ramp.type, "bullet");
});
const moment = (t, more = {}) => ({ t, score: 0.6, motion: 0.3, light: 0.5, sharp: 1, crisp: 1, steady: 0.9, spread: 0.45, sig: Array(12).fill(0.5), ...more });
const clip = (id, name, more) => ({ id, name, duration: 5, moments: Array.from({ length: 25 }, (_, i) => moment(i * 0.2, more)) });
const SCENES = [{ id: "s0", title: "Cảnh 1", place: "Quán cà phê", time: "sáng", summary: "Khách bước vào quán", characters: [], props: [], seconds: 4 }, { id: "s1", title: "Cảnh 2", place: "Bếp", time: "", summary: "Đặc tả hạt cà phê rang", characters: [], props: [], seconds: 4 }, { id: "s2", title: "Cảnh 3", place: "Đường phố", time: "đêm", summary: "Toàn cảnh phố lên đèn", characters: [], props: [], seconds: 4 }];
test("theo kịch bản: số cảnh trong tên file thắng thứ tự quay; tên trùng nội dung; người dùng chỉ định thì theo", () => {
  const files = [clip("x", "canh 3.mov"), clip("y", "scene_01.mov"), clip("z", "Cảnh 2 lấy lại.mov")];
  assert.deepEqual(matchScript(SCENES, files).map(l => l[0].id), ["y", "z", "x"]);
  const named = [clip("p", "pho len den.mp4", { light: 0.12 }), clip("h", "hat rang.mp4"), clip("k", "khach vao quan.mp4")];
  assert.deepEqual(matchScript(SCENES, named).map(l => l[0].id), ["k", "h", "p"]);
  named[0].sceneId = "s0";
  const hand = matchScript(SCENES, named);
  assert.ok(hand[0].some(x => x.id === "p" && x.why === "bạn chọn"));
});
test("theo kịch bản: cảnh nào cũng có hình, thiếu clip thì mượn, không clip nào bị bỏ quên", () => {
  const two = matchScript(SCENES, [clip("a", "IMG_1.mov"), clip("b", "IMG_2.mov")]);
  assert.ok(two.every(l => l.length)); assert.equal(two.flat().filter(x => x.borrowed).length, 1);
  const many = matchScript(SCENES, Array.from({ length: 9 }, (_, i) => clip("c" + i, `IMG_${i}.mov`)));
  assert.equal(new Set(many.flat().map(x => x.id)).size, 9);
  assert.deepEqual(matchScript(SCENES, []).map(l => l.length), [0, 0, 0]);
});
test("theo kịch bản: phim đi đúng thứ tự cảnh, mỗi phần chỉ dùng clip của cảnh đó", () => {
  const raw = [clip("x", "canh 3.mov"), clip("y", "canh 1.mov"), clip("z", "canh 2.mov")], files = describe(raw.map(f => ({ ...f }))), map = matchScript(SCENES, raw), script = writeScript(files, { genre: "short", custom: beatsFrom(SCENES) }), slots = layOut(script, 9);
  for (const s of slots) s.only = new Set(map[SCENES.findIndex(p => p.id === script.beats[s.beat].sid)].map(x => x.id));
  const order = cast(files, slots, {}).map(p => p.f.id);
  assert.deepEqual([...new Set(order)], ["y", "z", "x"]);
  assert.deepEqual(order, [...order].sort((a, b) => "yzx".indexOf(a) - "yzx".indexOf(b)));
});
