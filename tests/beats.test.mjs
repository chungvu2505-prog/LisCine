import test from "node:test";
import assert from "node:assert/strict";
import { SNAP, localMap, nearBeat, offBeat, readBeats, timeAt } from "../editor/beats.js";
import { musicMap, musicScenes, songStart } from "../editor/cuts.js";
import { fitCuts, musicPoints, onBeat } from "../editor/musicmap.js";
import { moodOf, MOODS, typed } from "../editor/library.js";
const rate = 22050;
/* Bài giả có trống trầm ở phách và hi-hat xen giữa; bpm chạy từ a tới b; nửa sau to hơn. */
function song(a, b, seconds) {
  const x = new Float32Array(rate * seconds), truth = []; let seed = 7; const noise = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1;
  const hit = (at, f, d, v, n = 0) => { for (let i = 0; i < d * rate; i++) { const k = Math.floor(at * rate) + i; if (k < x.length) x[k] += v * Math.exp(-5 * i / (d * rate)) * (n ? noise() : Math.sin(2 * Math.PI * f * i / rate)); } };
  for (let t = 0.37; t < seconds - 0.4;) { const p = 60 / (a + (b - a) * t / seconds), v = t > seconds / 2 ? 0.7 : 0.35; truth.push(t); hit(t, 60, 0.2, v); hit(t + p / 2, 0, 0.04, 0.12, 1); t += p; }
  return { x, truth };
}
const gap = (list, truth) => list.map(t => Math.min(...truth.map(u => Math.abs(u - t))));
test("nhạc đều: BPM đúng, phách lệch dưới 25 phần nghìn giây, không rơi vào hi-hat", () => {
  const { x, truth } = song(118, 118, 40), r = readBeats(x, rate), d = gap(truth, r.beats);
  assert.ok(Math.abs(r.bpm - 118) < 0.3, r.bpm);
  assert.ok(r.even && Math.max(...d) < 0.025, Math.max(...d));
});
test("nhạc nhanh dần từ 92 lên 99: beats bám theo, lưới đều thì không thể", () => {
  const { x, truth } = song(92, 99, 60), r = readBeats(x, rate), d = gap(truth, r.beats).sort((a, b) => a - b);
  assert.equal(r.even, false);
  assert.ok(d[Math.floor(d.length * 0.95)] < 0.04, d.at(-1));
  assert.ok(r.beats.every((t, k) => !k || t > r.beats[k - 1]));
});
test("cao trào, đoạn nhạc và nhát cắt đều bám beats thật", () => {
  const { x, truth } = song(92, 99, 60), map = musicMap(x, rate, readBeats(x, rate));
  assert.ok(Math.abs(timeAt(map, map.peak) - 30) < 1.6, timeAt(map, map.peak));
  const from = songStart(map, 15), here = localMap(map, from, 15), start = here.phase + from * here.period, cuts = musicScenes({ map: here, from, seconds: 15, shot: [1, 2.5], arc: [0.4, 0.5, 0.7, 0.9, 0.3], roles: ["", "", "", "", ""] }).slice(1).map(s => s.start);
  assert.ok(start < 30 && start + 15 > 30, "đoạn lấy phải chứa cao trào");
  const whole = cuts.filter(t => Math.abs((t / here.period) % 1 - 0.5) > 0.4);
  assert.ok(whole.length > 4 && Math.max(...gap(whole.map(t => t + start), truth)) <= SNAP);
  const need = fitCuts([1.3, 2.2, 0.9, 1.7, 3.1, 1.2, 2].map(duration => ({ duration })), map, start), ends = []; need.reduce((a, d) => { ends.push(a + d); return a + d; }, 0);
  assert.equal(onBeat(ends.slice(0, -1), map, start), 1);
  assert.ok(Math.max(...offBeat(ends.slice(0, -1), map, start)) < 1e-6);
  assert.ok(musicPoints(map, start, 15).cuts.every(t => t > start && t < start + 15.5));
  assert.equal(nearBeat(map, timeAt(map, 9) + 0.1), 9);
});
test("im lặng hoặc quá ngắn thì không bịa ra nhịp", () => {
  assert.deepEqual(readBeats(new Float32Array(rate * 10), rate).beats, []);
  assert.equal(readBeats(new Float32Array(rate), rate).bpm, 0);
});
test("kho nhạc: bốn mood, đoán mood theo thể loại, nhận file thiếu loại", () => {
  assert.equal(Object.keys(MOODS).length, 4);
  assert.equal(moodOf("zen"), "zen"); assert.equal(moodOf("luxury"), "lux"); assert.equal(moodOf("film"), "cine"); assert.equal(moodOf("advert"), "fast"); assert.equal(moodOf(""), "");
  assert.equal(typed({ name: "a.MP3", type: "" }), "audio/mpeg"); assert.equal(typed({ name: "a.m4a", type: "audio/x-m4a" }), "audio/x-m4a"); assert.equal(typed({ name: "a.pdf", type: "application/pdf" }), "");
});
