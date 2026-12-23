import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const editor = html.slice(html.indexOf('id="panel-edit"'), html.indexOf('id="panel-template"'));
const editorJs = readFileSync(new URL("../editor-workspace.js", import.meta.url), "utf8");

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
test("mục Dựng không còn chữ Trung và nhãn tiếng Anh", () => {
  assert.doesNotMatch(editor, /[\u3400-\u9fff]/u);
  const visible = editor.replace(/<[^>]*>/g, " ").replace(/&[a-z]+;/gi, " ");
  assert.doesNotMatch(visible, /\b(?:Media|Preview|Inspector|Track|Zoom|Timeline|Audio|Import|Export|Split|Delete|Player|clip)\b/i);
  assert.match(editor, /LisCine/);
  assert.doesNotMatch(editorJs, /Chọn một clip|Nguồn: |Bảng thông số|♫ AUDIO| · Video/);
});
test("các chức năng nâng cao được gom trong nút Thêm", () => {
  const nav = editor.match(/<div class="editor-nav">([\s\S]*?)<\/div>/)?.[1] || "";
  assert.match(nav, /Thêm/);
  assert.match(editor, /class="editor-add-menu"[\s\S]*Sắp có/);
  assert.match(editor, /id="editorExport"[^>]*disabled/);
});
test("Đợt 2 có cắt tỉa, phát âm thanh, lịch sử và lưu dự án", () => {
  for (const pattern of [/editor-trim-handle/,/function splitSelected/,/function undo/,/function redo/,/function syncAudio/,/indexedDB\.open\("liscine-editor-v1"/,/function saveProject/,/function openProject/]) assert.match(editorJs,pattern);
  assert.match(editor,/id="editorSaveProject"/);
  assert.match(editor,/id="editorOpenProject"/);
  assert.match(editor,/id="editorTimelineScroll"/);
});
