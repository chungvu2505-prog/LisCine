import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { jobFrom } from "../mien/queue.js";
import { ORDER, SHOTS, THEMES, advice, captionText, guessSlot, layout, newJob, retime, risky, scriptFromStory, status, titles, tooFast } from "../mien/kit.js";
const clip = (duration, fps = 60, good = () => 0.6, more = {}) => ({ duration, fps, moments: Array.from({ length: Math.floor(duration * 10) }, (_, i) => ({ t: i / 10, score: good(i / 10), steady: 0.8, crisp: 0.9, light: 0.4, motion: 0.3, spread: 0.4, ...more })) });
const full = () => { const job = newJob(THEMES[0]), info = {}; for (const k of ORDER) { info[k] = clip(k === "xau" ? 12 : 7); job.files[k] = [k]; } return { job, info }; };
test("đủ năm cảnh: 9 cảnh đúng thứ tự, 15 đến 22 giây, mở và kết bằng chiếc vòng, không lặp lại hình", () => {
  const { job, info } = full(), l = layout(job, info);
  assert.deepEqual(l.map(s => s.slot), ["vong", "den", "chon", "chon", "xau", "xau", "xau", "tra", "vong"]);
  const end = l.at(-1).start + l.at(-1).duration;
  assert.ok(end > 15 && end < 22, end);
  for (const [i, a] of l.entries()) { assert.ok(a.sourceIn + a.duration * a.speed <= info[a.fileId].duration + 0.01); for (const b of l.slice(0, i)) if (a.fileId === b.fileId) assert.ok(Math.min(a.sourceIn + a.duration * a.speed, b.sourceIn + b.duration * b.speed) - Math.max(a.sourceIn, b.sourceIn) < 0.35, `${b.i} và ${a.i} trùng hình`); }
});
test("chỉ có cảnh xâu và cảnh quán vẫn dựng được; cảnh thiếu được báo rõ", () => {
  const { job, info } = full(); for (const k of ["vong", "chon", "tra"]) job.files[k] = [];
  assert.deepEqual(status(job).missing, ["vong", "chon", "tra"]); assert.equal(status(job).ready, true);
  const l = layout(job, info); assert.ok(l.length >= 6); assert.ok(l.filter(s => s.lent).every(s => s.line !== undefined));
  assert.equal(titles(l, job.script).length, 5);
  assert.equal(status(newJob(THEMES[0])).ready, false); assert.deepEqual(layout(newJob(THEMES[0]), {}), []);
});
test("chọn đoạn đẹp, tránh đoạn hỏng; Đổi đoạn ra hình khác; quay 60 hình thì chiếu chậm", () => {
  const { job, info } = full(); info.xau = clip(12, 60, t => t > 6 && t < 11 ? 0.9 : 0.2);
  const l = layout(job, info); assert.ok(l.filter(s => s.slot === "xau").every(s => s.sourceIn > 5)); assert.equal(l[4].speed, 0.5); assert.equal(l[1].speed, 1);
  const other = layout({ ...job, swap: { 4: 1 } }, info); assert.notEqual(other[4].sourceIn, l[4].sourceIn);
  info.den = clip(6); info.den.moments.forEach(m => { m.light = m.t < 3 ? 0.12 : 0.5; }); const d = layout(job, info)[1]; assert.ok(d.sourceIn < 3 && d.sourceIn + d.duration > 3, "phải thấy khoảnh khắc đèn sáng lên");
});
test("mọi kịch bản mẫu đọc kịp, không hứa chữa bệnh hay đổi vận, có lời kêu gọi", () => {
  const { job, info } = full(), l = layout(job, info);
  assert.ok(THEMES.length >= 10); assert.equal(new Set(THEMES.map(t => t.id)).size, THEMES.length);
  for (const t of THEMES) { const s = newJob(t).script; assert.deepEqual(risky(s), []); assert.deepEqual(tooFast(titles(l, s)).map(x => x.text), [], t.id); assert.ok(captionText(s).includes("#miengems")); }
  assert.deepEqual(risky({ hook: "Đá này chữa bệnh", lines: ["chiêu tài"], cta: "", caption: "" }), ["chữa bệnh", "chiêu tài"]);
});
test("chuyện thật: trích đúng ý đầu, không thêm chi tiết", () => {
  const s = scriptFromStory('Em vừa nghỉ việc, chưa dám nói với mẹ. Em 27 tuổi.', { stone: "thạch anh hồng" });
  assert.equal(s.hook, "Có bạn kể: “Em vừa nghỉ việc, chưa dám nói với mẹ”"); assert.match(s.lines[0], /thạch anh hồng/); assert.doesNotMatch(s.caption, /27/);
});
test("theo nhạc: độ dài mới không vượt quá hình có thật", () => { const { job, info } = full(), l = layout(job, info), r = retime(l, l.map(() => 99)); for (const s of r) assert.ok(s.sourceIn + s.duration * s.speed <= info[s.fileId].duration + 0.01); });
test("đoán cảnh và học từ số liệu", () => {
  assert.equal(guessSlot({ skin: 0.3, motion: 0.4, spread: 0.4 }), "xau"); assert.equal(guessSlot({ skin: 0.02, motion: 0.1, spread: 0.7 }), "den"); assert.equal(guessSlot({ skin: 0.02, motion: 0.1, spread: 0.3 }), "vong");
  const jobs = THEMES.slice(0, 3).map(newJob); assert.deepEqual(advice(jobs), { ready: false, need: 3 });
  jobs[0].stats = { views: 200, likes: 10 }; jobs[1].stats = { views: 1500, likes: 40 }; jobs[2].stats = { views: 300, likes: 20, comments: 30 };
  const a = advice(jobs); assert.equal(a.top, THEMES[1].title); assert.equal(a.deep, THEMES[2].title); assert.equal(a.times, 5); assert.equal(a.few, true);
});
test("bản ngoại tuyến có đủ file, mọi cảnh có hướng dẫn quay", () => {
  const list = JSON.parse(readFileSync(new URL("../mien/sw.js", import.meta.url), "utf8").match(/const FILES = (\[[\s\S]*?\]);/)[1]);
  for (const f of list) assert.ok(existsSync(new URL("../mien/" + f, import.meta.url)), f);
  for (const f of readdirSync(new URL("../mien", import.meta.url))) if (/\.(js|css|html)$/.test(f) && f !== "sw.js") assert.ok(list.includes("./" + f), f);
  /* Mọi file được gọi tới, kể cả gọi gián tiếp, đều nằm trong bản ngoại tuyến. */
  const seen = new Set(), walk = url => { if (seen.has(url.href)) return; seen.add(url.href); for (const m of readFileSync(url, "utf8").matchAll(/^import .*? from "(\..*?)";/gm)) walk(new URL(m[1], url)); };
  walk(new URL("../mien/app.js", import.meta.url));
  const have = new Set(list.map(f => new URL(f, new URL("../mien/", import.meta.url)).href)); for (const f of seen) assert.ok(have.has(f), f);
  for (const k of ORDER) assert.ok(SHOTS[k].how && SHOTS[k].sec && SHOTS[k].name);
});
test("khung 30 giây: 12 cảnh, bốn dòng chữ đọc kịp, không lặp hình", () => {
  const plan = { title: "Kể chuyện", seconds: 30, script: { hook: "Kể mình nghe một chuyện, mình xâu cho bạn một chiếc vòng", lines: ["Tiệm mình nhỏ, nằm trên một tầng cao", "Chuyện vui, chuyện buồn đều được", "Mình đọc rồi chọn đá theo chuyện đó", "Bạn cho phép thì mình mới kể lại"], cta: "Chuyện của bạn là gì?" } }, job = jobFrom({ id: "x" }, 0, plan, newJob(THEMES[0]));
  for (const fps of [30, 60]) {
    const info = { v1: clip(8, fps), v2: clip(8, fps), d: clip(10, fps), c: clip(15, fps), x1: clip(12, fps), x2: clip(12, fps), t: clip(8, fps) };
    job.files = { vong: ["v1", "v2"], den: ["d"], chon: ["c"], xau: ["x1", "x2"], tra: ["t"] };
    const l = layout(job, info), end = l.at(-1).start + l.at(-1).duration, t = titles(l, job.script);
    assert.equal(l.length, 12); assert.ok(Math.abs(end - 30) < 0.5, end); assert.equal(t.length, 6); assert.deepEqual(tooFast(t).map(x => x.text), []);
    for (const [i, a] of l.entries()) for (const b of l.slice(0, i)) if (a.fileId === b.fileId) assert.ok(Math.min(a.sourceIn + a.duration * a.speed, b.sourceIn + b.duration * b.speed) - Math.max(a.sourceIn, b.sourceIn) < 0.35, `${b.i} và ${a.i} trùng hình ở ${fps}`);
  }
  assert.equal(titles(layout({ ...full().job, seconds: 30 }, full().info), newJob(THEMES[0]).script).length, 5);
});
