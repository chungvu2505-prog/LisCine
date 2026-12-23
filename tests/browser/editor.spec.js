import { test as base, expect } from "@playwright/test";
import path from "node:path";

/* Mọi lỗi JavaScript trên trang đều làm bài thử thất bại. */
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await use(page);
    expect(errors, "lỗi JavaScript trên trang").toEqual([]);
  }
});
const fixture = name => path.resolve("tests/fixtures", name); // clip-a 4 giây, clip-b 2 giây, audio 3 giây
const PX = 70;
const clips = page => page.locator(".editor-clip");
const box = locator => locator.boundingBox();
const seconds = async (locator, prop) => (await locator.evaluate((el, p) => parseFloat(el.style[p]), prop)) / PX;
const near = (value, target, slack = 0.08) => expect(Math.abs(value - target), `${value} ≈ ${target}`).toBeLessThan(slack);
const preview = page => page.evaluate(() => { const v = document.querySelector("video.editor-source[data-active]"); return v ? { src: v.src, time: v.currentTime, paused: v.paused } : { src: "", time: -1 }; });
/* Màu trung bình của khung xem trước, để chắc chắn có hình thật chứ không phải màn hình đen. */
const picture = page => page.locator("#editorCanvas").evaluate(c => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 400) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 400) / 3; });

async function openEditor(page, files = [], width = 1180, height = 820) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await page.locator('.home-card[data-panel="edit"]').click();
  if (files.length) {
    await page.locator("#editorFiles").setInputFiles(files.map(fixture));
    await expect(clips(page)).toHaveCount(files.length);
  }
}
async function drag(page, from, dx, dy = 0) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 });
  await page.mouse.up();
}
const centre = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const seekTo = async (page, t) => {
  const r = await box(page.locator("#editorRuler"));
  await page.mouse.click(r.x + t * PX, r.y + 8);
};

test("phát nối tiếp hai video kèm lớp âm thanh rồi dừng ở cuối", async ({ page }) => {
  await openEditor(page, ["clip-a.webm", "clip-b.webm", "audio.wav"]);
  const first = (await preview(page)).src;
  await seekTo(page, 2);
  await page.locator("#editorPlayButton").click();
  await expect.poll(() => page.locator("audio[data-editor-audio]").evaluate(a => !a.paused && a.currentTime > 2)).toBe(true);
  await expect.poll(async () => (await preview(page)).src !== first, { timeout: 8000 }).toBe(true);
  await expect.poll(async () => (await preview(page)).time, { timeout: 8000 }).toBeGreaterThan(0.5);
  await expect(page.locator("#editorPlayButton")).toHaveText("▶", { timeout: 8000 });
  await expect(page.locator("#editorCurrentTime")).toHaveText(await page.locator("#editorDuration").textContent());
});

test("cắt đầu và cuối, mỗi lần chỉ một bước hoàn tác", async ({ page }) => {
  await openEditor(page, ["clip-a.webm"]);
  const clip = clips(page).first();
  await drag(page, centre(await box(clip.locator(".right"))), -70);
  near(await seconds(clip, "width"), 3);
  await drag(page, centre(await box(clip.locator(".left"))), 70);
  near(await seconds(clip, "width"), 2);
  near(await seconds(clip, "left"), 1);
  await page.locator("#editorUndo").click();
  near(await seconds(clip, "width"), 3);
  await page.locator("#editorUndo").click();
  near(await seconds(clip, "width"), 4);
  await page.locator("#editorRedo").click();
  near(await seconds(clip, "width"), 3);
});

test("không kéo dài quá nguồn và kéo lại được phần đã cắt", async ({ page }) => {
  await openEditor(page, ["clip-a.webm"]);
  const clip = clips(page).first();
  await drag(page, centre(await box(clip.locator(".right"))), 200);
  near(await seconds(clip, "width"), 4);
  await drag(page, centre(await box(clip.locator(".left"))), 105);
  near(await seconds(clip, "width"), 2.5);
  await drag(page, centre(await box(clip.locator(".left"))), -160);
  near(await seconds(clip, "width"), 4);
  near(await seconds(clip, "left"), 0);
});

test("tua bằng thước và thanh trượt hiện đúng đoạn, đúng khung hình", async ({ page }) => {
  await openEditor(page, ["clip-a.webm", "clip-b.webm"]);
  const first = (await preview(page)).src;
  await seekTo(page, 2);
  await expect.poll(async () => Math.abs((await preview(page)).time - 2)).toBeLessThan(0.1);
  expect(await picture(page)).toBeGreaterThan(20);
  await seekTo(page, 5);
  await expect.poll(async () => { const v = await preview(page); return v.src !== first && Math.abs(v.time - 1) < 0.1; }).toBe(true);
  await page.locator("#editorSeek").evaluate(el => { el.value = 250; el.dispatchEvent(new Event("input")); });
  await expect.poll(async () => { const v = await preview(page); return v.src === first && Math.abs(v.time - 1.5) < 0.1; }).toBe(true);
});

test("tách đoạn tại đầu phát, hoàn tác và làm lại", async ({ page }) => {
  await openEditor(page, ["clip-a.webm"]);
  await seekTo(page, 1.5);
  await page.locator("#editorSplit").click();
  await expect(clips(page)).toHaveCount(2);
  near(await seconds(clips(page).nth(0), "width"), 1.5);
  near(await seconds(clips(page).nth(1), "width"), 2.5);
  await page.locator("#editorUndo").click();
  await expect(clips(page)).toHaveCount(1);
  await page.locator("#editorRedo").click();
  await expect(clips(page)).toHaveCount(2);
});

test("kéo thẳng xuống để đổi lớp, không nhầm loại lớp, không đè lên nhau", async ({ page }) => {
  await openEditor(page, ["clip-a.webm", "clip-b.webm"]);
  const a = page.locator('[data-track="v1"] .editor-clip'), b = page.locator('[data-track="v2"] .editor-clip');
  await drag(page, centre(await box(clips(page).nth(1))), 0, 67);
  await expect(b).toHaveCount(1);
  near(await seconds(b, "left"), 4);
  await drag(page, centre(await box(b)), 0, 67);
  await expect(b).toHaveCount(1);
  await drag(page, centre(await box(b)), -140, -67);
  await expect(a).toHaveCount(2);
  const spans = await a.evaluateAll(els => els.map(e => [parseFloat(e.style.left), parseFloat(e.style.left) + parseFloat(e.style.width)]).sort((x, y) => x[0] - y[0]));
  expect(spans[1][0]).toBeGreaterThanOrEqual(spans[0][1] - 0.5);
});

test("lớp bị khóa không kéo, cắt, tách hay xóa được", async ({ page }) => {
  await openEditor(page, ["clip-a.webm"]);
  await page.locator('[data-track="v1"] [data-act="lock"]').click();
  const clip = clips(page).first();
  await drag(page, centre(await box(clip)), 100);
  near(await seconds(clip, "left"), 0);
  await expect(clip.locator(".right")).toBeHidden();
  await seekTo(page, 2);
  await page.locator("#editorSplit").click();
  await page.locator("#editorDelete").click();
  await expect(clips(page)).toHaveCount(1);
  await expect(page.locator(".editor-save-state")).toContainText("khóa");
});

test("thêm lại tư liệu dùng độ dài thật", async ({ page }) => {
  await openEditor(page, ["clip-b.webm"]);
  await page.locator(".editor-media-item").click();
  await expect(clips(page)).toHaveCount(2);
  near(await seconds(clips(page).nth(1), "width"), 2);
  near(await seconds(clips(page).nth(1), "left"), 2);
});

test("lưu rồi mở lại dự án sau khi tải lại trang", async ({ page }) => {
  await openEditor(page, ["clip-a.webm", "audio.wav"]);
  await drag(page, centre(await box(clips(page).first().locator(".right"))), -70);
  await page.locator("#editorSaveProject").click();
  await expect(page.locator(".editor-save-state")).toContainText("Đã lưu");
  await page.reload();
  await expect(page.locator("#editorOpenProject")).toBeVisible();
  await page.locator("#editorOpenProject").click();
  await expect(clips(page)).toHaveCount(2);
  near(await seconds(clips(page).first(), "width"), 3);
  await expect.poll(() => picture(page)).toBeGreaterThan(20);
});

test("thu gọn, mở lại và đổi kích thước các khung", async ({ page }) => {
  await openEditor(page);
  for (const [panel, collapse, restore] of [["#editorMedia", "#editorCollapseMedia", "#restoreMedia"], ["#editorInspector", "#editorCollapseInspector", "#restoreInspector"]]) {
    await page.locator(collapse).click();
    await expect(page.locator(panel)).toBeHidden();
    await page.locator(restore).click();
    await expect(page.locator(panel)).toBeVisible();
    await expect(page.locator(restore)).toBeHidden();
  }
  const size = async (id, side) => (await box(page.locator(id)))[side];
  const media = await size("#editorMedia", "width"), inspector = await size("#editorInspector", "width"), timeline = await size(".editor-timeline", "height");
  await drag(page, centre(await box(page.locator("#mediaSplitter"))), 60);
  await drag(page, centre(await box(page.locator("#inspectSplitter"))), -40);
  await drag(page, centre(await box(page.locator("#timelineSplitter"))), 0, 50);
  near(await size("#editorMedia", "width"), media + 60, 6);
  near(await size("#editorInspector", "width"), inspector + 40, 6);
  near(await size(".editor-timeline", "height"), timeline - 50, 6);
});

for (const [name, width, height] of [["ngang", 1180, 820], ["dọc", 820, 1180]]) {
  test(`iPad ${name}: mọi nút đủ 44px và không tràn khung`, async ({ page }) => {
    await openEditor(page, ["clip-a.webm", "clip-b.webm", "audio.wav"], width, height);
    const small = await page.locator("#panel-edit button:visible").evaluateAll(els => els.filter(e => !e.matches(".editor-trim-handle, .auto-sheet *")).map(e => [e.id || e.dataset.act || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width < 43.5 || r.height < 43.5).map(([n, r]) => `${n} ${r.width}x${r.height}`));
    expect(small).toEqual([]);
    for (const h of await page.locator(".editor-clip.selected .editor-trim-handle").all()) expect((await box(h)).width).toBeGreaterThanOrEqual(43.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (name === "dọc") {
      for (const [button, panel] of [["#editorDrawerMedia", "#editorMedia"], ["#editorDrawerInspector", "#editorInspector"]]) {
        await page.locator(button).click();
        await expect(page.locator(panel)).toBeVisible();
        await page.locator(button).click();
        await expect(page.locator(panel)).toBeHidden();
      }
    }
    await page.screenshot({ path: `test-results/liscine-${width}x${height}.png` });
  });
}

test.describe("cảm ứng", () => {
  test.use({ hasTouch: true });
  test("chạm để chọn rồi kéo bằng ngón tay sang lớp khác", async ({ page }) => {
    await openEditor(page, ["clip-a.webm", "clip-b.webm"]);
    const second = clips(page).nth(1), p = centre(await box(second));
    await page.touchscreen.tap(p.x, p.y);
    await expect(second).toHaveClass(/selected/);
    const cdp = await page.context().newCDPSession(page);
    const send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await send("touchStart", p.x, p.y);
    for (let i = 1; i <= 6; i++) await send("touchMove", p.x, p.y + i * 11);
    await send("touchEnd");
    await expect(page.locator('[data-track="v2"] .editor-clip')).toHaveCount(1);
  });
});
