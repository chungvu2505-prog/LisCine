import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const editor = html.slice(html.indexOf('id="panel-edit"'), html.indexOf('id="panel-template"'));
const editorJs = readFileSync(new URL("../editor-workspace.js", import.meta.url), "utf8");

test("LUT 3D được nạp với cờ lật ảnh GPU đặt về 0 trước texImage3D", () => {
  const start = app.indexOf("function syncWebGLLut");
  const upload = app.indexOf("gl.texImage3D", start);
  const reset = app.slice(start, upload).search(/gl\.pixelStorei\(gl\.UNPACK_FLIP_Y_WEBGL,\s*0\)/);
  assert.ok(start >= 0 && upload > start, "phải tìm thấy hàm nạp LUT 3D");
  assert.ok(reset >= 0, "phải đặt UNPACK_FLIP_Y_WEBGL về 0 trước khi nạp LUT 3D");
});

test("luồng nạp khung hình video đặt lại cờ lật về 1 trước texImage2D", () => {
  const start = app.indexOf("function drawLutVideoFrame");
  const upload = app.indexOf("gl.texImage2D", start);
  const reset = app.slice(start, upload).search(/gl\.pixelStorei\(gl\.UNPACK_FLIP_Y_WEBGL,\s*1\)/);
  assert.ok(start >= 0 && upload > start, "phải tìm thấy luồng nạp khung hình video");
  assert.ok(reset >= 0, "phải đặt lại cờ lật ảnh video về 1 trước texImage2D");
});

test("mục Dựng không còn ký tự tiếng Trung", () => {
  assert.doesNotMatch(editor, /[\u3400-\u9fff]/u);
});

test("nhãn giao diện mục Dựng dùng tiếng Việt", () => {
  const visible = editor.replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/gi, " ");
  assert.doesNotMatch(visible, /\b(?:Media|Preview|Inspector|Track|Zoom|Timeline|Audio|Import|Export|Split|Delete|Player|clip)\b/i);
  assert.match(editor, /LisCine/);
  assert.doesNotMatch(editor, /LISCINE|LisCine\s*<small>V\d+/);
  assert.doesNotMatch(editorJs, /Chọn một clip|Nguồn: |Bảng thông số|♫ AUDIO| · Video/);
});

test("các công cụ chưa hoạt động phải được ẩn hoặc ghi Sắp có và vô hiệu hóa", () => {
  const nav = editor.match(/<div class="editor-nav">([\s\S]*?)<\/div>/)?.[1] || "";
  assert.match(nav, /Sắp có/);
  for (const button of nav.matchAll(/<button\b[\s\S]*?<\/button>/g)) {
    if (!button[0].includes("data-panel=") && !button[0].includes('class="active"')) {
      assert.match(button[0], /disabled/);
      assert.match(button[0], /Sắp có/);
    }
  }
  const exportButton = editor.match(/<button[^>]*id="editorExport"[^>]*>[\s\S]*?<\/button>/)?.[0] || "";
  assert.match(exportButton, /disabled/);
  assert.match(exportButton, /Sắp có/);
});
