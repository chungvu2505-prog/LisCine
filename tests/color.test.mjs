import test from "node:test";
import assert from "node:assert/strict";
import { newGrade, gradeFunction, buildLut, cubeText, toneCurve, labStats, gainsOf, sliderOf, suggest, zeroValues, isManual, transferGrade, similarity, linear, encode, correct } from "../editor/color.js";
const scene = (map, n = 900) => { const px = new Uint8Array(n * 3); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < n; i++) { const y = 0.05 + 0.8 * r(), c = [y + 0.08 * (r() - 0.5), y + 0.08 * (r() - 0.5), y + 0.08 * (r() - 0.5)]; map(c).forEach((v, k) => { px[i * 3 + k] = Math.max(0, Math.min(255, Math.round(v * 255))); }); } return px; };
const chroma = px => { const { mean } = labStats(px); return Math.hypot(mean[1], mean[2]); };
const apply = (px, g) => { const f = gradeFunction(g); const o = new Uint8Array(px.length); for (let i = 0; i < px.length; i += 3) f([px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]).forEach((v, k) => { o[i + k] = Math.round(v * 255); }); return o; };

test("không chỉnh gì thì màu giữ nguyên", () => {
  const f = gradeFunction(newGrade());
  for (const c of [[0, 0, 0], [1, 1, 1], [0.2, 0.5, 0.9], [1, 0, 0]]) f(c).forEach((v, k) => assert.ok(Math.abs(v - c[k]) < 1e-3, `${c} → ${f(c)}`));
});
test("cân bằng trắng tự động khử ám vàng và ám xanh", () => {
  for (const cast of [[1.25, 1, 0.65], [0.75, 1.02, 1.3]]) {
    const px = scene(c => c.map((v, k) => encode(linear(v) * cast[k]))), g = newGrade(px);
    assert.ok(chroma(apply(px, g)) < chroma(px) * 0.45, `${chroma(px)} → ${chroma(apply(px, g))}`);
  }
  const s = sliderOf(gainsOf(40, -25));
  assert.ok(Math.abs(s.temp - 40) < 1e-6 && Math.abs(s.tint + 25) < 1e-6);
});
test("cảnh tối được nâng sáng, cảnh sáng được hạ, không cháy", () => {
  const dark = scene(c => c.map(v => v * 0.35)), bright = scene(c => c.map(v => 0.45 + v * 0.62));
  assert.ok(suggest(dark).exposure > 0.3);
  assert.ok(suggest(bright).exposure < 0);
  const out = apply(dark, newGrade(dark));
  assert.ok(labStats(out).mean[0] > labStats(dark).mean[0] + 8);
  assert.ok(out.filter(v => v >= 254).length / out.length < 0.02);
});
test("đường cong sáng không bao giờ đảo tối sáng", () => {
  for (const s of [-100, 100]) for (const h of [-100, 100]) for (const b of [-100, 100]) for (const w of [-100, 100]) for (const c of [-100, 0, 100]) {
    let last = -1;
    for (let x = 0; x <= 1; x += 0.02) { const y = toneCurve(x, { shadows: s, highlights: h, blacks: b, whites: w, contrast: c }); assert.ok(y >= last - 1e-9 && y >= 0 && y <= 1); last = y; }
  }
});
test("áp màu mẫu kéo sắc độ về gần mẫu nhưng giữ độ sáng gốc", () => {
  const px = scene(c => c), look = labStats(scene(([r, g, b]) => [r * 0.95 + 0.04, g * 0.85, b * 0.55])), g = newGrade(px, look);
  g.match = 100;
  const before = labStats(px), after = labStats(apply(px, g)), d = s => Math.hypot(s.mean[1] - look.mean[1], s.mean[2] - look.mean[2]);
  assert.ok(d(after) < d(before) * 0.5, `${d(before)} → ${d(after)}`);
  assert.ok(Math.abs(after.mean[0] - labStats(px, x => correct(x, g)).mean[0]) < 10);
  assert.deepEqual(apply(px, { ...g, steps: { wb: false, light: false, style: false } }), px);
});
test("LUT .cube đúng định dạng, đủ điểm và nằm trong 0–1", () => {
  const g = newGrade(scene(c => c)); g.wheels.high = [0.6, 0.2, 0.3]; g.v.saturation = 60;
  const lut = buildLut(g, 17), lines = cubeText(lut, 17, 'Thử "x"').trimEnd().split("\n");
  assert.equal(lines.length, 4 + 17 ** 3);
  assert.ok(lines.slice(4).every(l => /^[01]\.\d{6} [01]\.\d{6} [01]\.\d{6}$/.test(l) && l.split(" ").every(v => +v <= 1)));
});
test("nhận biết chỉnh tay và chép màu sang cảnh tương tự", () => {
  const a = newGrade(scene(c => c)), b = newGrade(scene(c => c.map(v => v * 0.5)));
  assert.equal(isManual(a), false);
  a.v = { ...a.v, contrast: a.ai.contrast + 20 };
  assert.equal(isManual(a), true);
  const t = transferGrade(a, b);
  assert.equal(t.v.contrast, b.ai.contrast + 20);
  assert.equal(t.v.exposure, b.ai.exposure);
  assert.ok(similarity(a.px, a.px) > 0.99 && similarity(a.px, scene(([r]) => [r, r * 0.3, 0.1])) < 0.4);
});
