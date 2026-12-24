import test from "node:test";
import assert from "node:assert/strict";
import { bitrateOf, captionText, cleanChoice, DEFAULTS, lengthText, megabytes, CONTAINERS, CODECS } from "../editor/formats.js";
test("tốc độ bit tăng theo cỡ và mức nét; dung lượng, thời lượng viết dễ đọc", () => {
  const base = { width: 1080, height: 1920, fps: 30, codec: "avc", quality: "normal" };
  assert.equal(bitrateOf(base), 12e6);
  assert.ok(bitrateOf({ ...base, quality: "high" }) > 2e7 && bitrateOf({ ...base, codec: "hevc" }) < 8.1e6 && bitrateOf({ ...base, width: 2160, height: 3840 }) > 3e7);
  assert.equal(lengthText(84), "1 phút 24 giây"); assert.equal(megabytes(128 * 1048576), "128 MB");
  for (const c of Object.values(CONTAINERS)) for (const k of c.codecs) assert.ok(CODECS[k]);
});
test("phụ đề đúng khuôn, giữ dấu tiếng Việt; lựa chọn lạ bị bỏ", () => {
  const list = [{ kind: "text", text: "Trầm hương\n\nngày mới", start: 3661.5, duration: 1.25 }, { kind: "text", text: " ", start: 0, duration: 1 }, { kind: "video" }, { kind: "text", text: "Mở đầu", start: 0.04, duration: 2 }];
  assert.equal(captionText(list, "srt"), "1\n00:00:00,040 --> 00:00:02,040\nMở đầu\n\n2\n01:01:01,500 --> 01:01:02,750\nTrầm hương\nngày mới\n");
  assert.ok(captionText(list, "vtt").startsWith("WEBVTT\n\n1\n00:00:00.040"));
  assert.equal(captionText(list, "txt"), "Mở đầu\nTrầm hương\nngày mới\n");
  assert.deepEqual(cleanChoice({ box: "exe", codec: "constructor", video: "x", gif: true, size: "2160" }), { ...DEFAULTS, gif: true, size: "2160" });
  assert.deepEqual(cleanChoice(null), DEFAULTS);
});
