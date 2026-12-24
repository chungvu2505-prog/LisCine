import fs from "node:fs";
import { test, expect, open, importFiles, track, toast, saved, picture, pane, setRange, mockAi, pick, photo } from "./helpers.js";
test.setTimeout(150000);
const idle = page => expect(page.locator("#job")).toBeHidden({ timeout: 90000 });
const ask = async (page, text) => { await page.locator("#vfxAsk").fill(text); await page.locator("#vfxGo").click(); await idle(page); };
const scenes = async page => (await saved(page))?.clips.filter(c => c.kind === "scene").map(c => c.scene) || [];
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

test("nói gì làm nấy: hiểu trước, áp dụng, sửa bằng lời, chỉnh rồi Hủy hoặc Áp dụng, một bước hoàn tác", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm", "clip-b.webm"]);
  await pane(page, "vfx");
  await page.locator("#vfxAsk").fill("tuyết rơi thật nhiều và chữ “Mùa Đông” bằng bạc");
  await expect(page.locator("#vfxSees")).toContainText("Tuyết");
  await expect(page.locator("#vfxSees")).toContainText("Chữ “Mùa Đông”, bạc");
  await expect(page.locator(".k-scene .clip")).toHaveCount(0);
  await page.locator("#vfxGo").click();
  await idle(page);
  await expect(page.locator(".k-scene .clip")).toHaveCount(2);
  await expect(page.locator("#vfxSees")).toContainText("Đã làm");
  await expect.poll(async () => (await scenes(page)).map(s => s.fx || s.text).sort()).toEqual(["Mùa Đông", "snow"]);
  /* Chỉnh xem được ngay nhưng chưa vào phim; Hủy trả lại, Áp dụng mới lưu. */
  await page.locator(".k-scene .clip", { hasText: "Mùa Đông" }).click();
  await expect(page.locator("#s3Text")).toHaveValue("Mùa Đông");
  await setRange(page, "#s3Size", 95);
  await page.locator('#s3Apply [data-cancel]').click();
  expect(await page.locator("#s3Size").inputValue()).not.toBe("95");
  await setRange(page, "#s3Size", 95);
  await page.locator('#s3Apply [data-apply]').click();
  await idle(page);
  await expect.poll(async () => (await scenes(page)).find(s => s.text)?.size).toBe(0.95);
  await ask(page, "bỏ tuyết");
  await expect(page.locator(".k-scene .clip")).toHaveCount(1);
  await page.locator("#tlUndo").click();
  await expect(page.locator(".k-scene .clip")).toHaveCount(2);
  /* Chạm thanh trên dòng thời gian mở đúng bảng. */
  await pane(page, "auto");
  await page.locator(".k-scene .clip").first().click();
  await expect(page.locator("#vfxPane")).toBeVisible();
  await ask(page, "xyzz qwrt");
  await expect(page.locator("#vfxSees")).toContainText("chưa hiểu");
  await expect(page.locator(".k-scene .clip")).toHaveCount(2);
});

test("không thấy người thì nói thật; hình có vật 3D khác hình gốc và video xuất ra có đủ", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-b.webm"]);
  await pane(page, "vfx");
  await ask(page, "vương miện vàng thật to trên đầu");
  await expect(page.locator("#vfxSees")).toContainText("Không thấy");
  await page.locator("#editorCanvas").waitFor();
  const with3d = await picture(page);
  await page.locator(".k-scene .track-head button[aria-label*='Ẩn'], .k-scene .track-head [data-action='hide']").first().click();
  await expect.poll(async () => far(await picture(page), with3d)).toBeGreaterThan(1.5);
  await page.locator("#tlUndo").click();
  await ask(page, "khói sau lưng người");
  await page.locator("#exportOpen").click();
  await page.locator('[data-key="size"]').selectOption("480");
  await page.locator('[data-key="box"]').selectOption("webm");
  await page.locator("#exportGo").click();
  await expect(page.locator(".ex-file")).toHaveCount(1, { timeout: 120000 });
  const [d] = await Promise.all([page.waitForEvent("download"), page.locator(".ex-file .go").click()]);
  expect(fs.statSync(await d.path()).size).toBeGreaterThan(8000);
});

test("AI bật thì gửi ảnh cảnh và danh mục, ghép được vật lạ; ảnh logo thành 3D", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm"]);
  const sent = await mockAi(page, () => ({ understood: "Bạn muốn một con rồng nhỏ bay phía trên.", items: [{ type: "object", shape: "made", label: "Con rồng", x: 0.5, y: 0.3, size: 0.6, motion: "float", from: 1, to: 3, parts: [{ s: "sphere", p: [0, 0, 0], r: [0, 0, 0], k: [0.6, 0.3, 0.3], c: "#2fae73" }, { s: "cone", p: [0.5, 0.1, 0], r: [0, 0, -90], k: [0.2, 0.4, 0.2], c: "#ffcf33" }] }, { type: "object", shape: "khong-co" }] }));
  await pane(page, "vfx");
  await ask(page, "con rồng bay lượn");
  expect(sent[0].body.contents[0].parts.length).toBeGreaterThan(2);
  expect(sent[0].body.contents[0].parts[0].text).toContain("con rồng bay lượn");
  await expect(page.locator(".k-scene .clip")).toHaveCount(1);
  await expect(page.locator("#vfxSees")).toContainText("con rồng nhỏ");
  await expect.poll(async () => (await saved(page)).clips.find(c => c.kind === "scene")?.start).toBeCloseTo(1, 1);
  await pick(page, "#vfxCard", await photo(page, "logo.jpg", 30));
  await idle(page);
  await expect(page.locator(".k-scene .clip")).toHaveCount(2);
  await expect(toast(page)).not.toContainText("lỗi");
  await expect.poll(async () => (await scenes(page)).some(s => s.shape === "card")).toBe(true);
  await page.reload();
  await expect(page.locator(".k-scene .clip")).toHaveCount(2, { timeout: 15000 });
});
