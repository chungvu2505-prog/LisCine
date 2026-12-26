import test from "node:test";
import assert from "node:assert/strict";
import { blocked, idIn, isoLocal, jobFrom, postArgs, readChannels, readMetrics, suggest } from "../mien/queue.js";
const ok = { text: "Tiệm nhỏ\n#miengems", ytTitle: "", dueAt: "2026-12-27T20:30:00+07:00", remind: false, promo: true };
test("Lệnh hẹn đăng đúng từng kênh", () => {
  const t = postArgs({ id: "a", service: "tiktok" }, { ...ok, remind: true }, "v"), y = postArgs({ id: "b", service: "youtube" }, ok, "v"), f = postArgs({ id: "c", service: "facebook" }, { ...ok, remind: true }, "v");
  assert.equal(t.schedulingType, "notification"); assert.equal(t.metadata.tiktok.isBrandOrganic, true);
  assert.equal(y.metadata.youtube.title, "Tiệm nhỏ"); assert.equal(y.metadata.youtube.type, "short"); assert.equal(y.schedulingType, "automatic");
  assert.equal(f.schedulingType, "automatic"); assert.equal(f.metadata.facebook.type, "reel");
  for (const x of [t, y, f]) { assert.equal(x.mode, "customScheduled"); assert.equal(x.dueAt, ok.dueAt); assert.deepEqual(x.assets, [{ video: { id: "v" } }]); }
});
test("Không duyệt được khi thiếu kênh, caption hoặc giờ đã qua", () => {
  const now = Date.parse("2026-12-26T10:00:00+07:00"), ch = [{ id: "a" }];
  assert.equal(blocked({ ...ok, channels: ch }, now), "");
  assert.match(blocked({ ...ok, channels: [] }, now), /kênh/);
  assert.match(blocked({ ...ok, text: " ", channels: ch }, now), /trống/);
  assert.match(blocked({ ...ok, dueAt: "2026-12-26T09:00:00+07:00", channels: ch }, now), /Giờ/);
  assert.match(blocked({ ...ok, dueAt: "", channels: ch }, now), /Giờ/);
});
test("Gợi ý giờ tránh ngày đã có clip", () => {
  const now = new Date(2026, 11, 26, 10).getTime(), a = suggest(now), b = suggest(now, [isoLocal(a)]), c = suggest(new Date(2026, 11, 26, 20).getTime());
  assert.equal(a.getDate(), 26); assert.equal(b.getDate(), 27); assert.equal(c.getDate(), 27); assert.equal(a.getHours(), 20);
});
test("Đọc kênh, số liệu, mã bài ở nhiều dạng trả về", () => {
  assert.deepEqual(readChannels([{ id: "1", service: "TikTok", name: "miengems" }]), [{ id: "1", service: "tiktok", name: "miengems", off: false }]);
  assert.equal(readChannels(null).length, 0);
  assert.deepEqual(readMetrics([{ type: "views", value: 12 }, { type: "x", value: null }]).map(m => [m.name, m.value]), [["Lượt xem", 12]]);
  assert.equal(idIn({ post: { id: "p" } }), "p"); assert.equal(idIn("lỗi"), "");
});
test("Clip trong kế hoạch thành việc quay", () => {
  const j = jobFrom({ id: "w1" }, 0, { title: "Đêm ở Miên", script: { hook: "H", lines: ["a"] } }, { files: { vong: [] }, theme: "me" });
  assert.equal(j.id, "plan-w1-0"); assert.equal(j.script.lines.length, 3); assert.equal(j.theme, "");
  const l = jobFrom({ id: "w" }, 0, { title: "x", seconds: 30, guide: { chon: { how: "Quay tay" } }, script: { lines: ["1", "2", "3", "4", "5"] } }, {});
  assert.equal(l.seconds, 30); assert.deepEqual(l.script.lines, ["1", "2", "3", "4"]); assert.equal(l.guide.chon.how, "Quay tay");
});
