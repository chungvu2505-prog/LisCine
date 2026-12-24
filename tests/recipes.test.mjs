import test from "node:test";
import assert from "node:assert/strict";
import { cleanRecipe, recipeFromSample, riskyWords, findRecipe } from "../editor/recipes.js";
import { CUT_STYLES } from "../editor/cuts.js";
import { recipeGrade, isManual, gradeFunction } from "../editor/color.js";

test("tệp nhập lạ bị lọc sạch", () => {
  assert.equal(cleanRecipe({}), null);
  assert.equal(cleanRecipe([]), null);
  const r = cleanRecipe({ name: "x", type: "constructor", cut: "__proto__", shot: [1e9, -5], bpm: "abc", rate: 900, soft: ["hack", "zoom"], want: [{ face: 99, evil: 1 }], wheels: { high: [9, 9, 9], bad: [1, 1, 1] }, id: "\"><img>", mood: "?", color: { temp: Infinity, contrast: 500 } });
  assert.equal(r.type, "marketing"); assert.equal(r.cut, undefined); assert.equal(r.rate, 100); assert.deepEqual(r.soft, ["zoom"]); assert.deepEqual(r.want[0], { face: 1 });
  assert.deepEqual(r.wheels, { high: [0.5, 0.5, 0.5] }); assert.match(r.id, /^[\w-]+$/); assert.ok(r.shot[1] > r.shot[0]); assert.ok(Number.isFinite(r.bpm)); assert.equal(r.color.contrast, 60);
});
test("học từ video mẫu: nhịp, chuyển cảnh và thời lượng giữ đúng", () => {
  const scenes = [2, 1, 0.5, 0.5, 3].map((d, i, l) => ({ start: l.slice(0, i).reduce((a, b) => a + b, 0), duration: d, motion: d < 1 ? 0.9 : 0.2, transition: i === 2 ? "flash" : "none", fx: "none" }));
  const r = recipeFromSample({ name: "a.mp4", duration: 7, scenes, beat: { bpm: 100, confidence: 0.5 } }, { name: "Hot", type: "marketing" });
  assert.equal(r.seconds, 7); assert.equal(r.bpm, 100); assert.deepEqual(r.soft, ["flash"]); assert.equal(r.cut, "action"); assert.ok(r.shot[0] <= 0.6 && r.shot[1] >= 2.5); assert.ok(Math.max(...r.arc.slice(5, 7)) > r.arc[0]);
});
test("tông màu đã học: không bị tính là chỉnh tay, không đảo sáng tối", () => {
  const px = new Uint8Array(Array.from({ length: 900 }, (_, i) => 40 + (i * 7) % 170)), g = recipeGrade(px, { look: { stats: { mean: [45, 6, 14], std: [20, 6, 9] } } }), f = gradeFunction(g);
  assert.equal(isManual(g), false);
  let last = -1;
  for (let i = 0; i <= 20; i++) { const c = f([i / 20, i / 20, i / 20]), y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; assert.ok(y >= last - 0.004); last = y; }
});
test("tìm phong cách và từ rủi ro", () => {
  assert.equal(findRecipe("breath"), CUT_STYLES[0]);
  assert.equal(findRecipe("khong-co"), null);
  assert.deepEqual(riskyWords("Cam kết 100% đổi vận"), ["đổi vận", "cam kết", "100%"]);
});
