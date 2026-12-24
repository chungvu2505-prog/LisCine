import test from "node:test";
import assert from "node:assert/strict";
import { makeRamp, meanRate, sourceOffset, timelineOffset, rateAt, slowest, splitRamp, curveMean, RAMPS } from "../editor/ramp.js";
import { STYLES, emotionScenes, findMoments, wasteReport, assignRamps, planSfx, guessRamp, globalShift, climaxOf } from "../editor/story.js";
import { buildPlan, refineIn } from "../editor/plan.js";
import { textStyle, spreadLines } from "../editor/text.js";
import { SFX_LENGTH } from "../editor/sfx.js";
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test("đường cong tốc độ: đi hết đúng số giây nguồn, đảo ngược được, tách đôi khớp nhau", () => {
  for (const type of Object.keys(RAMPS)) {
    const c = { duration: 3, speed: 1.2, ramp: makeRamp(type, 80) };
    near(sourceOffset(c, 3), 3 * meanRate(c));
    for (const u of [0.4, 1.5, 2.7]) near(timelineOffset(c, sourceOffset(c, u)), u);
    let last = -1;
    for (let u = 0; u <= 3; u += 0.1) { const s = sourceOffset(c, u); assert.ok(s > last); last = s; }
  }
  const hero = { duration: 2, ramp: makeRamp("hero") }, [a, b] = splitRamp(hero.ramp, 0.4);
  assert.ok(rateAt(hero, 1) < 0.5 && rateAt(hero, 0) > 2.5);
  near(slowest(hero.ramp), 0.5);
  near(0.8 * curveMean(a) + 1.2 * curveMean(b), sourceOffset(hero, 2), 0.06);
});
const sample = (t, o = {}) => ({ t, sharp: 20, mean: 0.45, colour: 0.4, motion: 0.3, dx: 0, dy: 0, sig: [t], ...o });
test("chỉ ra đoạn thừa: mờ, tối, rung, đứng yên; chuyển động có chủ ý không bị coi là rung", () => {
  const list = Array.from({ length: 50 }, (_, i) => sample(i * 0.2 + 0.1, i >= 5 && i < 9 ? { sharp: 3 } : i >= 12 && i < 15 ? { mean: 0.01 } : i >= 20 && i < 27 ? { dx: i % 2 ? 2 : -2 } : i >= 30 ? { motion: 0.01 } : { dx: 1 }));
  const m = findMoments(list, 10), at = i => m[i].bad || "";
  assert.equal(at(6), "mờ, mất nét"); assert.equal(at(13), "quá tối"); assert.equal(at(23), "rung máy"); assert.equal(at(48), "đứng yên kéo dài");
  assert.equal(at(2), ""); assert.equal(at(17), "");
  const r = wasteReport([{ duration: 10, moments: m }]);
  assert.ok(r.waste > 2 && r.waste < 6 && r.why.length === 4);
});
test("đo đúng hướng lia máy", () => {
  const w = 32, h = 18, make = s => Float32Array.from({ length: w * h * 3 }, (_, i) => { const p = Math.floor(i / 3), x = p % w + s, y = Math.floor(p / w); return (Math.sin(x * 0.7) + Math.cos(y * 0.9 + x * 0.2)) / 4 + 0.5; });
  assert.deepEqual(globalShift(make(0), make(2), w, h), [2, 0]);
});
test("cung cảm xúc: đúng thời lượng, phim giữ lâu hơn quảng cáo, cao trào cắt nhanh nhất", () => {
  const avg = t => { const s = emotionScenes(t, 40); near(s.reduce((x, y) => x + y.duration, 0), 40, 0.01); return 40 / s.length; };
  assert.ok(avg("film") > 2 && avg("film") > avg("marketing") * 1.8);
  const f = emotionScenes("film", 60), climax = f[climaxOf(f)];
  assert.ok(climax.duration < f[0].duration * 0.75);
  assert.equal(climax.role === "Cao trào" || climax.role === "Dư âm", true);
  const loud = emotionScenes("mv", 40, [0, 0, 0, 1, 1, 1]);
  assert.ok(loud.filter(s => s.start < 15).length < loud.filter(s => s.start > 24).length);
});
test("uốn tốc độ theo mức yêu cầu; nhận ra uốn ở mẫu", () => {
  const s = emotionScenes("marketing", 30), n = a => assignRamps(s, a).filter(x => x.ramp !== "none").length;
  assert.equal(n(0), 0); assert.ok(n(30) < n(90)); assert.equal(assignRamps(s, 10)[climaxOf(s)].ramp, "hero");
  assert.deepEqual([[1, 0.1, 0.9], [0.9, 0.3, 0.1], [0.1, 0.2, 0.9], [0.5, 0.45, 0.5]].map(guessRamp), ["hero", "in", "out", "none"]);
});
const footage = ["a", "b", "c"].map((id, n) => ({ id, duration: 14, moments: Array.from({ length: 70 }, (_, i) => ({ t: i * 0.2 + 0.1, score: 0.5 + 0.3 * Math.sin(i + n), motion: 0.5 + 0.4 * Math.sin(i / 3), rise: 0.1, dir: 1, sig: [n * 0.3, i / 70], ...(i > 20 && i < 35 && { bad: "mờ, mất nét" }) })) }));
test("bản dựng tránh đoạn thừa, dùng đúng nguồn, không lặp", () => {
  const plan = buildPlan({ scenes: emotionScenes("marketing", 20), files: footage, bpm: 120, rampAmount: 60 }), used = [];
  assert.ok(plan.filter(s => s.ramp).length >= 3);
  let bad = 0, total = 0;
  for (const s of plan) {
    const f = footage.find(x => x.id === s.fileId), end = s.sourceIn + s.duration * curveMean(s.ramp);
    assert.ok(s.sourceIn >= -1e-6 && end <= f.duration + 0.02, `${s.sourceIn}–${end}`);
    for (const m of f.moments) if (m.t > s.sourceIn && m.t < end) { total++; if (m.bad) bad++; }
    used.push([s.fileId, s.sourceIn, end]);
  }
  assert.ok(bad / total < 0.06, `${bad}/${total}`);
  for (let i = 0; i < used.length; i++) for (let j = 0; j < i; j++) if (used[i][0] === used[j][0]) assert.ok(Math.min(used[i][2], used[j][2]) - Math.max(used[i][1], used[j][1]) < 0.35, "lặp cảnh");
  const f = { duration: 6, moments: Array.from({ length: 30 }, (_, i) => ({ t: i * 0.2 + 0.1, motion: i >= 11 ? 0.8 : 0.1, rise: i === 11 ? 0.7 : 0 })) };
  assert.ok(Math.abs(refineIn(f, 2, 1) - 2.3) < 0.15);
});
test("tiếng động không chồng nhau, giảm theo mức; chữ theo loại video", () => {
  const slots = Array.from({ length: 8 }, (_, i) => ({ start: i * 2, duration: 2, transition: i % 2 ? "zoom" : "none", ramp: i === 4 ? makeRamp("hero") : null })), o = { type: "marketing", climax: 5, lengths: SFX_LENGTH }, all = planSfx(slots, [{ start: 0 }], { ...o, amount: 100 });
  assert.ok(all.some(s => s.kind === "riser") && all.some(s => s.kind === "whoosh") && all.some(s => s.kind === "pop"));
  for (let i = 1; i < all.length; i++) assert.ok(all[i].at >= all[i - 1].at + all[i - 1].length - 1e-6);
  assert.ok(planSfx(slots, [], { ...o, amount: 25 }).length < all.length);
  assert.equal(planSfx(slots, [], { ...o, amount: 0 }).length, 0);
  assert.equal(textStyle("marketing", "hook", "Giảm giá sốc").text, "GIẢM GIÁ SỐC");
  assert.notEqual(textStyle("film", "hook", "Quán cũ").font, textStyle("marketing", "hook", "Quán cũ").font);
  const t = spreadLines(["Mở", "Giữa", "Kết"], slots);
  assert.deepEqual(t.map(x => x.role), ["hook", "info", "cta"]);
  near(t[2].start + t[2].duration, 16);
});
