import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("LUT 3D đặt cờ lật ảnh GPU về 0 trước texImage3D", () => {
  const start = app.indexOf("function syncWebGLLut");
  const upload = app.indexOf("gl.texImage3D", start);
  const reset = app.slice(start, upload).search(/gl\.pixelStorei\(gl\.UNPACK_FLIP_Y_WEBGL,\s*0\)/);
  assert.ok(start >= 0 && upload > start);
  assert.ok(reset >= 0);
});
test("luồng video đặt lại cờ lật về 1 trước texImage2D", () => {
  const start = app.indexOf("function drawLutVideoFrame");
  const upload = app.indexOf("gl.texImage2D", start);
  const reset = app.slice(start, upload).search(/gl\.pixelStorei\(gl\.UNPACK_FLIP_Y_WEBGL,\s*1\)/);
  assert.ok(start >= 0 && upload > start);
  assert.ok(reset >= 0);
});
test("giao diện mới 100% tiếng Việt, đủ 3 bước và không dùng nền đen tuyệt đối", () => {
  assert.doesNotMatch(html, /[\u3400-\u9fff]/u);
  const visible = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]*>/g, " ");
  assert.doesNotMatch(visible, /\b(?:Media|Preview|Inspector|Track|Zoom|Timeline|Audio|Import|Export|Split|Delete|Player|Save|Undo|Redo)\b/i);
  for (const label of ["Tiền kỳ &amp; Kịch bản", "Dựng phim theo mẫu", "Chỉnh màu thông minh", "Xuất dự án"]) assert.ok(html.includes(label), label);
  const css = readFileSync(new URL("../liscine.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /#000(?:000)?\b/);
  for (const color of ["#0E0F12", "#16181D", "#1F222A", "#2B2F3A", "#F1F3F5", "#9BA1A6", "#3B82F6", "#8B5CF6", "#F59E0B", "#10B981"]) assert.ok(css.includes(color), color);
});
test("bản ngoại tuyến có đủ mọi tệp ứng dụng cần", () => {
  const list = JSON.parse(readFileSync(new URL("../sw.js", import.meta.url), "utf8").match(/const SHELL=(\[.*?\]);/s)[1]);
  for (const f of list) if (f !== "./") assert.ok(existsSync(new URL("../" + f, import.meta.url)), f);
  for (const f of readdirSync(new URL("../editor", import.meta.url))) assert.ok(list.includes("./editor/" + f), f);
});
