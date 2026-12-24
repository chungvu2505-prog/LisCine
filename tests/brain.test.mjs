import test from "node:test";
import assert from "node:assert/strict";
import { describe } from "../editor/scenes.js";
import { bestParts, keepBest } from "../editor/best.js";
import { classify, applyMarks, honour } from "../editor/segments.js";
import { CRITERIA, judge, polish, holdCurve, likeness } from "../editor/critic.js";
import { feats, lean, diffEdit, labelEvent, rateEvent, learned, evaluate, merge, cleanEvents, examples, labelReport } from "../editor/learn.js";
import { makeCues, checkCue, cleanLines, narrationPrompt, syllables, speakTime, cuesSrt, emphasis } from "../editor/cinema.js";
import { SegmentAnalysis, EditDecisionList, CinemaScript, validate, checkSegments, checkEDL, checkCinema } from "../editor/schema.js";
import { DIRECTION } from "../editor/styles.js";
import { look, writeScript, layOut, cast, timeShots, direct, weightsOf, isEnergetic } from "../editor/director.js";
const make = (id, duration, tone, m) => ({ id, duration, moments: Array.from({ length: Math.round(duration / 0.2) }, (_, i) => ({ t: 0.1 + i * 0.2, motion: 0.3, score: 0.5, crisp: 1, sharp: 20, steady: 0.8, light: 0.4, spread: 0.45, cam: "still", go: 0, sig: Array.from({ length: 18 }, (_, k) => (tone + k * 0.01) % 1), ...(typeof m === "function" ? m(i) : m) })) });
const files = describe([
  make("mat", 6, 0.5, i => ({ face: { v: 0.8, front: i > 15 ? 0.6 : 0, size: 0.35, x: 0.5 }, score: 0.7 })), make("tay", 6, 0.35, i => ({ spread: 0.3, motion: i === 14 ? 0.95 : 0.5, peak: i === 14 })), make("vat", 5, 0.7, { spread: 0.25, pop: 0.9, score: 0.8 }),
  make("rong", 6, 0.2, { spread: 0.8 }), make("nua", 6, 0.6, i => i < 15 ? { bad: "rung máy", steady: 0.1, cam: "shake", score: 0.1 } : { score: 0.7 }), make("mo", 5, 0.8, { crisp: 0.35, sharp: 5, score: 0.3, steady: 0.3 })
]);
const see = (id, from, len) => { const f = files.find(x => x.id === id); return f ? look(f, from, len) : null; };

test("phân loại đoạn: có nhãn, độ chắc, lý do; kín clip, không chồng, không vượt tệp", () => {
  const out = classify(files, bestParts(files)), all = out.flatMap(f => f.segments);
  for (const f of out) { const d = files.find(x => x.id === f.id).duration; assert.equal(f.segments[0].from, 0); assert.ok(Math.abs(f.segments.at(-1).to - d) < 0.02); f.segments.slice(1).forEach((s, i) => assert.ok(Math.abs(s.from - f.segments[i].to) < 0.02)); }
  for (const s of all) { assert.ok(s.confidence >= 0.5 && s.confidence <= 1, s.id + s.confidence); assert.ok(s.reasons.length); }
  const half = out.find(f => f.id === "nua").segments;
  assert.equal(half[0].label, "CUT"); assert.equal(half[0].reasons[0], "rung máy"); assert.ok(Math.abs(half[0].to - 3) < 0.3); assert.notEqual(half.at(-1).label, "CUT");
  assert.ok(all.some(s => s.label === "HIGHLIGHT"));
  assert.deepEqual(checkSegments({ version: 1, files: out.map(f => ({ file_id: f.id, name: f.id, duration: files.find(x => x.id === f.id).duration, segments: f.segments.map(({ guess, sure, ...s }) => s) })) }), []);
});
test("nhãn người dùng thắng máy: đoạn giữ không bị loại, đoạn bỏ không được dùng", () => {
  const marks = [{ from: 0, to: 3, label: "KEEP" }], own = describe(files.map(f => ({ id: f.id, duration: f.duration, marks: f.id === "nua" ? marks : f.id === "vat" ? [{ from: 0, to: 5, label: "CUT" }] : undefined, moments: applyMarks(f.moments, f.id === "nua" ? marks : f.id === "vat" ? [{ from: 0, to: 5, label: "CUT" }] : null) }))), found = honour(bestParts(own), own), kept = keepBest(own, found);
  assert.ok(kept.find(f => f.id === "nua").moments.filter(m => m.t < 3).every(m => !m.bad));
  assert.ok(kept.find(f => f.id === "vat").moments.every(m => m.bad));
  assert.equal(classify(own, found).find(f => f.id === "nua").segments[0].by, "user");
});
const run = (genre, seed = 0) => { const script = writeScript(files, { genre }), slots = layOut(script, 12), w = weightsOf(genre), energetic = isEnergetic(genre), picks = cast(files, slots, { weights: w, energetic, seed }), lengths = timeShots(picks, slots, { grid: 100, target: 12 }), plan = direct(picks, slots, lengths, { style: DIRECTION[genre], weights: w, amounts: { rate: 0, vfx: 0, ramp: 0 }, energetic }); return { script, slots, picks, lengths, plan, mark: { energyOf: s => slots[s.slot].energy, wantOf: s => slots[s.slot].want } }; };
test("giám khảo: trọng số đủ 100%, bản tốt hơn được điểm cao hơn, bản hỏng bị trừ", () => {
  assert.ok(Math.abs(Object.values(CRITERIA).reduce((s, c) => s + c[1], 0) - 1) < 1e-9);
  const { plan, mark } = run("luxury"), good = judge(plan, mark), dull = judge(plan.map(s => ({ ...s, fileId: "mo", see: see("mo", 1, 2) })), mark);
  assert.ok(good.total > dull.total + 0.15); assert.ok(good.parts.craft > dull.parts.craft && good.parts.variety > dull.parts.variety);
  for (const v of Object.values(good.parts)) assert.ok(v >= 0 && v <= 1);
});
test("đường giữ người xem luôn giảm, và cảnh kéo quá dài thì mất người nhanh hơn", () => {
  const shot = (id, d) => ({ duration: d, see: see(id, 1, 2), fileId: id }), cut = holdCurve([shot("vat", 2), shot("tay", 2), shot("mat", 2), shot("rong", 2)]), long = holdCurve([shot("vat", 8)]);
  cut.curve.slice(1).forEach((v, i) => assert.ok(v <= cut.curve[i])); assert.ok(cut.end > long.end);
});
test("sửa từng bước nhỏ: điểm chỉ tăng, tổng độ dài giữ nguyên, cảnh khóa đứng yên", () => {
  const { slots, picks, lengths, mark } = run("vlog"), fixed = [...picks]; fixed[1] = { ...picks[1], pin: { fileId: picks[1].f.id, duration: lengths[1] } };
  const score = (p, l) => { let at = 0; return judge(p.map((x, i) => { const s = { slot: x.slot, start: at, duration: l[i], see: x.v, role: slots[x.slot].role, fileId: x.f.id }; at += l[i]; return s; }), mark).total; }, out = polish(fixed, lengths, score, { step: 0.3 });
  assert.ok(out.score >= score(fixed, lengths)); assert.equal(out.picks[1], fixed[1]); assert.equal(out.lengths[1], lengths[1]);
  const sum = l => l.reduce((a, b) => a + b, 0); assert.ok(Math.abs(sum(out.lengths) - sum(lengths)) < 1e-6);
  out.picks.forEach((p, i) => assert.equal(p.slot, fixed[i].slot));
});
test("bản giống bản vừa chê bị nhận ra", () => { const { plan } = run("vlog"), old = plan.map(s => ({ fileId: s.fileId, at: s.start, from: s.sourceIn, to: s.sourceIn + s.duration })); assert.ok(likeness(plan, old) > 0.99); assert.equal(likeness(plan, old.map(o => ({ ...o, fileId: "khac" }))), 0); });

const shot = (id, fileId, start, duration = 2) => ({ id, fileId, start, duration, sourceIn: 1, sourceOut: 1 + duration }), base = { id: "b1", genre: "vlog", shots: [shot("1", "rong", 0), shot("2", "mo", 2), shot("3", "mat", 4), shot("4", "tay", 6)] };
test("đọc ra người dùng đã sửa gì: bỏ, đổi, rút ngắn, đưa lên đầu", () => {
  const clips = base.shots.map(s => ({ ...s }));
  assert.equal(diffEdit(base, clips, see).length, 0);
  assert.deepEqual(diffEdit(base, clips.filter(c => c.id !== "2"), see).map(e => e.why), ["drop"]);
  assert.equal(diffEdit(base, clips.slice(0, 1), see).length, 0, "xóa gần hết không tính là chấm từng cảnh");
  const swap = clips.map(c => c.id === "2" ? { ...c, fileId: "vat" } : c.id === "3" ? { ...c, duration: 1, sourceOut: 2 } : c), l = diffEdit(base, swap, see);
  assert.deepEqual(l.map(e => e.why || e.kind), ["swap", "tempo"]); assert.equal(l[1].ratio, 0.5);
  assert.ok(diffEdit(base, clips.map(c => c.id === "3" ? { ...c, start: -1 } : c), see).some(e => e.why === "hook" && e.win.face > e.lose.face));
});
test("học theo cặp: đúng hướng, bị chặn biên, ít dữ liệu thì nhẹ, trái chiều thì không áp dụng", () => {
  const face = feats(see("mat", 3, 2)), wide = feats(see("rong", 1, 2)), pair = (win, lose, i) => ({ kind: "pair", build: "b" + i, genre: "vlog", win, lose, weight: 1 }), many = Array.from({ length: 20 }, (_, i) => pair(wide, face, i));
  const one = learned(many.slice(0, 1)), all = learned(many);
  assert.ok(all.taste.wide > 0 && all.taste.face < 0); assert.ok(all.taste.wide > (one.taste.wide || 0));
  for (const v of Object.values(all.taste)) assert.ok(Math.abs(v) <= 0.4);
  assert.ok(lean(see("rong", 1, 2), all.taste) > lean(see("mat", 3, 2), all.taste));
  const check = evaluate(many); assert.ok(check.after > check.before);
  const mixed = learned(Array.from({ length: 20 }, (_, i) => i % 2 ? pair(wide, face, i) : pair(face, wide, i))); assert.ok(Math.abs(mixed.taste.wide || 0) < 0.12);
  assert.deepEqual(learned([]).taste, {}); assert.equal(learned([]).tempo, 1);
});
test("học làm đổi cách chọn cảnh thật", () => {
  const { slots } = run("film"), count = taste => cast(files, slots, { taste }).filter(p => p.f.id === "rong").length;
  assert.ok(count({ wide: 0.4, face: -0.4 }) >= count(null));
  const slot = [{ duration: 2, energy: 0.5, want: {}, role: "a" }]; assert.equal(cast(files, slot, { taste: { wide: 5 } })[0].f.id, "rong");
});
test("nhịp và tiêu chí học được; dựng lại cùng một bản không đếm trùng", () => {
  const t = Array.from({ length: 12 }, (_, i) => ({ kind: "tempo", build: "b1", ratio: 0.7 })), k = learned(t); assert.ok(k.tempo < 0.85 && k.tempo > 0.7);
  const rate = [rateEvent({ build: "1", up: true, score: { hook: 0.9, rhythm: 0.5 } }), rateEvent({ build: "2", up: false, score: { hook: 0.4, rhythm: 0.5 } })]; assert.ok(learned(rate).crit.hook > 1);
  const once = merge([], "b1", t, ["pair", "tempo"]); assert.equal(merge(once, "b1", t, ["pair", "tempo"]).length, once.length);
});
test("dữ liệu học nhập từ ngoài được lọc; ví dụ gửi AI và báo cáo nhãn", () => {
  const e = labelEvent({ build: "b", key: "k", seen: see("mat", 1, 2), from: "KEEP", to: "CUT", confidence: 0.8, peers: [see("vat", 1, 2)], note: "đổi nhãn" });
  assert.equal(e.lose.face, 1); assert.deepEqual(labelReport([e, { ...e, to: "KEEP" }]), { n: 2, right: 1 }); assert.deepEqual(examples([e]), ["đổi nhãn"]);
  assert.deepEqual(cleanEvents([{ kind: "la" }, null, { kind: "pair", win: { face: 1 } }, { kind: "tempo", ratio: -1 }]), []);
  const back = cleanEvents(JSON.parse(JSON.stringify([{ ...e, win: { ...e.win, face: 99, "<x>": 1 } }])))[0]; assert.equal(back.win.face, 1); assert.ok(!("<x>" in back.win));
});

test("đếm tiếng và giờ đọc tiếng Việt", () => { assert.equal(syllables("Chậm lại *một nhịp*, nghe tay mình."), 7); assert.equal(syllables("mở cửa từ 7 giờ"), 5); assert.equal(syllables("25 hạt"), 4); assert.ok(speakTime("một hai ba. bốn năm", 4) > 5 / 4); assert.deepEqual(emphasis("nghe *tay* mình"), ["tay"]); });
test("lời dẫn: giờ lấy từ bản dựng, AI không chen được mốc giờ, mã lạ và số bịa", () => {
  const { plan, script } = run("film"), cues = makeCues(plan, script), end = plan.at(-1).start + plan.at(-1).duration;
  assert.equal(cues[0].start, 0); assert.ok(Math.abs(cues.at(-1).end - end) < 0.06); for (const c of cues) assert.ok(c.pause_before + c.pause_after <= c.seconds * 0.5 + 0.11);
  const roomy = cues.map(c => ({ ...c, budget: 20 })), by = cleanLines({ lines: [{ cue: "L1", text: "Ở giây 3 có một người (0:05) đứng đợi 2,5 giây.", tone: "chậm" }, { cue: "L99", text: "bịa" }, { cue: "L2", text: "Một câu rất dài, " + "nói mãi không thôi ".repeat(8) + ", hết." }] }, roomy);
  assert.ok(!/\d:\d|2,5/.test(by.get("L1").text)); assert.ok(!by.has("L99")); assert.ok(syllables(by.get("L2").text) <= 22);
  assert.ok(checkCue({ ...roomy[0], text: "Giá chỉ 99 nghìn", by: "ai" }, "").warn.some(w => w.includes("99"))); assert.ok(!checkCue({ ...roomy[0], text: "Mở từ 7 giờ", by: "ai" }, "mở cửa 7 giờ").warn.some(w => w.includes("nguồn")));
  assert.ok(checkCue({ ...cues[0], text: "nói ".repeat(60) }).warn[0].includes("dài hơn"));
  const ask = narrationPrompt(cues, { genre: "Phim", facts: "Tiệm vòng" }); assert.ok(!/\d+[.,]\d+ ?(s|giây)/.test(ask)); assert.ok(ask.includes("Không viết mốc giờ"));
  assert.match(cuesSrt([{ ...cues[0], text: "Chào *bạn*" }]), /^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\nChào bạn/);
  assert.equal(makeCues(plan, script, { old: [{ ...cues[1], text: "lời của tôi", by: "user" }] })[1].text, "lời của tôi");
});
test("khuôn dữ liệu bắt được mốc giờ bịa, cảnh chồng, tệp không có", () => {
  const ev = (id, a, b, c, d, f = "x") => ({ id, file_id: f, file_name: f, source_in: a, source_out: b, record_in: c, record_out: d, speed: 1, role: "", reason: "", locked: false, by: "ai" }), edl = events => ({ version: 1, genre: "", duration: 4, events }), good = edl([ev("S1", 0, 2, 0, 2), ev("S2", 3, 5, 2, 4)]);
  assert.deepEqual(checkEDL(good, { x: 5 }), []); assert.match(checkEDL(good, { x: 4 }).join(), /ngoài tệp nguồn/); assert.match(checkEDL(edl([ev("S1", 0, 2, 0, 2), ev("S2", 0, 2, 1, 3)])).join(), /chồng/); assert.match(checkEDL(good, { y: 9 }).join(), /không tồn tại/); assert.match(checkEDL(edl([{ ...ev("S1", 0, 2, 0, 2), them: 1 }])).join(), /thừa/);
  const cue = { id: "L1", role: "", shots: ["S1"], start: 0, end: 2, text: "", emphasis: [], pause_before: 0, pause_after: 0, spoken_seconds: 0, syllables: 0, max_syllables: 3, tone: "", size: "", angle: "", camera: "", by: "" }, doc = c => ({ version: 1, title: "", genre: "", logline: "", cues: [c] });
  assert.deepEqual(checkCinema(doc(cue), good), []); assert.match(checkCinema(doc({ ...cue, end: 9 }), good).join(), /không khớp/); assert.match(checkCinema(doc({ ...cue, shots: ["S9"] }), good).join(), /không có/);
  for (const s of [SegmentAnalysis, EditDecisionList, CinemaScript]) assert.ok(validate(s, {}).length);
});
test("tệp schema trong repo khớp với khuôn đang dùng", async () => {
  const fs = await import("node:fs");
  for (const [f, s] of [["segment-analysis", SegmentAnalysis], ["edit-decision-list", EditDecisionList], ["cinema-script", CinemaScript]]) assert.deepEqual(JSON.parse(fs.readFileSync(new URL(`../schemas/${f}.json`, import.meta.url))), JSON.parse(JSON.stringify(s)));
});
