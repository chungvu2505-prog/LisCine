import test from "node:test";
import assert from "node:assert/strict";
import { parseScript, docxText, fold } from "../editor/script.js";
import { shapeScenes } from "../editor/plan.js";

test("bóc tách cảnh, bối cảnh, thời gian, nhân vật, thoại, đạo cụ từ kịch bản Việt", () => {
  const s = parseScript(`QUÁN CÀ PHÊ CŨ

CẢNH 1: NỘI - QUÁN CÀ PHÊ - NGÀY
An lau quầy, nhìn ra cửa.
Đạo cụ: máy pha cà phê, ly sứ
AN
Hôm nay lại vắng.

Cảnh 2. Ngoại – Mặt tiền quán – hoàng hôn
Minh: Quán còn mở không anh?
Minh dừng xe trước cửa.`);
  assert.equal(s.length, 2);
  assert.deepEqual([s[0].place, s[0].time], ["NỘI - QUÁN CÀ PHÊ", "ngày"]);
  assert.deepEqual(s[0].characters, ["An"]);
  assert.deepEqual(s[0].props, ["máy pha cà phê", "ly sứ"]);
  assert.match(s[0].dialogue, /An: Hôm nay lại vắng/);
  assert.deepEqual([s[1].time, s[1].characters[0]], ["hoàng hôn", "Minh"]);
  assert.match(s[1].summary, /Minh dừng xe/);
});
test("kịch bản không chia cảnh thì mỗi đoạn là một cảnh", () => assert.equal(parseScript("Mở đầu bằng ly cà phê nóng.\n\nKhách bước vào quán.\n\nLogo hiện lên.").length, 3));
test("đọc chữ Word và tìm kiếm không dấu", () => {
  assert.equal(docxText("<w:p><w:r><w:t>Cảnh 1 &amp; 2</w:t></w:r></w:p><w:p><w:t>Đêm</w:t></w:p>"), "Cảnh 1 & 2\nĐêm\n");
  assert.equal(fold("Đặc tả Cà phê"), "dac ta ca phe");
});
test("thanh trượt tự động: nhịp cắt, chuyển cảnh, hiệu ứng", () => {
  const scenes = [1, 3, 1, 3, 1, 3].map((duration, i) => ({ duration, motion: i % 2 ? 0.1 : 0.9, transition: i === 2 ? "flash" : "none" }));
  assert.deepEqual(shapeScenes(scenes, { match: 0 }).map(s => s.duration), Array(6).fill(2));
  assert.deepEqual(shapeScenes(scenes, { match: 100 }).map(s => s.duration), [1, 3, 1, 3, 1, 3]);
  const soft = o => shapeScenes(scenes, o).filter(s => s.transition !== "none").length;
  assert.deepEqual([soft({ rate: 0 }), soft({ rate: 50 }), soft({ rate: 100 })], [0, 1, 5]);
  assert.deepEqual(shapeScenes(scenes, { vfx: 40 }).slice(0, 2).map(s => s.fx), [{ type: "pulse", amount: 40 }, { type: "zoom", amount: 40 }]);
  assert.ok(shapeScenes(scenes, { vfx: 0 }).every(s => s.fx.type === "none"));
});
