import test from "node:test";
import assert from "node:assert/strict";
import { MODES, modeBits, viralSlots, viralTurns } from "../editor/modes.js";
import { duckAt, joinSpans, lufs, normalize, speechSpans, truePeak } from "../editor/loudness.js";
import { toI420 } from "../editor/yuv.js";
import { auditViralReadiness, captionChunks, hookIdeas, hookScore, outside, rankHooks, shotTags, themeCheck, topicWords } from "../editor/viral.js";
const rate = 48000, sine = (f, amp, s) => Float32Array.from({ length: rate * s }, (_, i) => amp * Math.sin(2 * Math.PI * f * i / rate)), near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} ≈ ${b}`);
test("LUFS đúng chuẩn: sin 997 Hz hai kênh ở -23 dBFS là -23 LUFS", () => { const x = sine(997, 10 ** (-23 / 20), 5); near(lufs([x, x], rate), -23, 0.1); near(lufs([x], rate), -26, 0.1); assert.equal(lufs([new Float32Array(rate)], rate), -Infinity); });
test("đỉnh thật cao hơn đỉnh mẫu", () => { const x = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(Math.PI / 2 * i + Math.PI / 4)); near(truePeak([x]), 0, 0.35); });
test("chuẩn hóa về -14 LUFS, đỉnh không quá -1 dBTP, kể cả tiếng có đỉnh nhọn", () => {
  const make = () => { const x = sine(220, 0.05, 8); for (let k = 0; k < 8; k++) for (let i = 0; i < 2400; i++) x[k * rate + i] += 0.7 * Math.exp(-i / 400) * Math.sin(i * 0.3); return x; }, a = make(), b = make(), r = normalize([a, b], rate, { target: -14, peak: -1 });
  near(r.after, -14, 0.5); assert.ok(truePeak([a, b]) <= -0.95, String(truePeak([a, b])));
  const q = sine(300, 0.6, 3), s = normalize([q, q.slice()], rate, { target: -17 }); near(s.after, -17, 0.3);
});
test("hạ nhạc 12 dB khi có lời, vào 120 ms, nhả 350 ms", () => { const s = joinSpans([[2, 3], [3.4, 5], [9, 10]]); assert.deepEqual(s, [[2, 5], [9, 10]]); near(20 * Math.log10(duckAt(s, 4)), -12, 0.01); assert.equal(duckAt(s, 1.8), 1); assert.equal(duckAt(s, 5.4), 1); assert.ok(duckAt(s, 5.17) > duckAt(s, 5) && duckAt(s, 5.17) < 1); });
test("tìm chỗ có tiếng nói", () => { const x = new Float32Array(rate * 4); x.set(sine(200, 0.3, 1), rate); x.set(sine(200, 0.3, 1), rate * 2.5); const s = speechSpans(x, rate); assert.equal(s.length, 2); near(s[0][0], 1, 0.05); near(s[1][1], 3.5, 0.05); });
test("màu BT.709 dải truyền hình", () => { const px = (r, g, b) => { const a = new Uint8ClampedArray(16); for (let i = 0; i < 4; i++) a.set([r, g, b, 255], i * 4); return [...toI420(a, 2, 2)].slice(3); }; assert.deepEqual(px(255, 255, 255), [235, 128, 128]); assert.deepEqual(px(0, 0, 0), [16, 128, 128]); const [y, u, v] = px(255, 0, 0); near(y, 63, 1); near(u, 102, 1); near(v, 240, 1); });
test("bốn chặng của clip ngắn: hook gọn, cảnh giữa 1 đến 2,5 giây", () => {
  for (const T of [15, 30, 60]) { const s = viralSlots(T); near(s.reduce((n, x) => n + x.duration, 0), T, 0.01); assert.equal(s[0].role, "Hook"); assert.ok(s[0].duration <= 2.25); assert.equal(s.at(-1).role, "Kết"); assert.ok(s.every(x => x.duration >= 1 && x.duration <= 2.7), JSON.stringify(s.map(x => x.duration))); }
  const t = viralTurns(viralSlots(15), false); assert.equal(t.filter(x => x !== "none").length, 2);
});
test("tốc độ bit nằm trong khoảng của chế độ", () => { for (const m of Object.values(MODES)) for (const fps of [24, 30, 60]) for (const quality of [0.5, 1, 1.8]) { const b = modeBits(m, { width: 1920, height: 1080, fps, quality }) / 1e6; assert.ok(b >= m.limit[0] - 0.01 && b <= m.limit[1] + 0.01, b + ""); } });
const m = (o = {}) => ({ t: 1, motion: 0.3, light: 0.45, crisp: 1, spread: 0.3, pop: 0.3, steady: 0.8, sig: Array(18).fill(0.4), ...o });
test("hook: tối, mờ, logo bị cắt thì bị cấm; có người và nét thì lên đầu", () => {
  assert.equal(hookScore(m({ light: 0.1 })).banned, "tối"); assert.equal(hookScore(m({ crisp: 0.3 })).banned, "mờ"); assert.ok(hookScore(m(), { tags: { role: "HERO", flags: ["edge"] } }).banned);
  const files = [{ id: "toi", moments: [m({ light: 0.12, motion: 1 })] }, { id: "vat", moments: [m({ spread: 0.7 })] }, { id: "nguoi", moments: [m({ face: { v: 0.9, x: 0.5, size: 0.3, clear: 1 } })] }], r = rankHooks(files);
  assert.equal(r[0].fileId, "nguoi"); assert.ok(!r.some(x => x.fileId === "toi"));
});
test("gắn thẻ trên máy; thẻ Gemini được ưu tiên", () => { const f = { width: 1920, height: 1080, moments: Array.from({ length: 5 }, () => m({ face: { v: 0.9, x: 0.9, size: 0.2 } })) }, t = shotTags(f); assert.equal(t.role, "HUMAN"); assert.ok(t.flags.includes("edge")); assert.equal(shotTags(f, { ai: { role: "ACTION" } }).role, "ACTION"); });
test("chủ đề: báo khi tên dự án không khớp cảnh; chưa có nhãn thì không đoán", () => {
  assert.deepEqual(topicWords("Trà đạo và đá quý"), ["trà đạo", "đá quý"]);
  assert.equal(themeCheck("Trà đạo", []), null);
  const bad = themeCheck("Trà đạo", ["vòng tay đá", "nhẫn ngọc", "kệ gỗ"]); assert.equal(bad.ok, false); assert.deepEqual(bad.missing, ["trà đạo"]);
  assert.equal(themeCheck("Vòng ngọc", ["vòng tay ngọc xanh"]).ok, true);
});
test("phụ đề cụm ngắn bám theo tiếng", () => { const c = captionChunks("Mỗi viên đá là một câu chuyện, được chọn bằng tay từng ngày.", [[1, 3], [4, 6]]); assert.ok(c.every(x => x.text.split(" ").length <= 5)); assert.equal(c.map(x => x.text).join(" "), "Mỗi viên đá là một câu chuyện, được chọn bằng tay từng ngày."); assert.ok(c[0].start >= 1 && c.at(-1).start + c.at(-1).duration <= 6.2); for (let i = 1; i < c.length; i++) assert.ok(c[i].start >= c[i - 1].start + c[i - 1].duration - 1e-6); });
test("gợi ý câu mở chỉ dùng chữ người dùng đã đặt", () => { assert.deepEqual(hookIdeas("Dự án chưa đặt tên"), []); const l = hookIdeas("Vòng ngọc Miên Gems"); assert.equal(l.length, 3); assert.ok(l.every(x => x.split(" ").length <= 8)); });
test("kiểm tra trước khi xuất: điểm và cách sửa", () => {
  const ok = { light: 120, hook: true, unsafe: 0, lufs: -14.2, target: -14, tv: true, layers: 2, overlay: 0, cta: true, theme: null };
  assert.equal(auditViralReadiness(ok).score, 100);
  const bad = auditViralReadiness({ ...ok, fade: true, hook: false, overlay: 1, cta: false, layers: 1 }); assert.equal(bad.score, 100 - 40 - 30); assert.ok(bad.list.every(x => x.fix));
  assert.equal(auditViralReadiness({ ...ok, cta: false, loop: true }).score, 100);
  assert.ok(outside({ x: 0.2, y: 0.05, w: 0.5, h: 0.1 })); assert.ok(outside({ x: 0.3, y: 0.4, w: 0.65, h: 0.1 })); assert.ok(!outside({ x: 0.1, y: 0.3, w: 0.7, h: 0.1 }));
});
