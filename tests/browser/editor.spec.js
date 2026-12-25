import { test, expect, open, importFiles, clips, box, centre, near, light, toast, saved, track } from "./helpers.js";
const PX = 70, seconds = async (l, p) => (await l.evaluate((el, k) => parseFloat(el.style[k]), p)) / PX;
const preview = page => page.evaluate(() => { const v = document.querySelector("video.editor-source[data-active]"); return v ? { src: v.src, time: v.currentTime } : { src: "", time: -1 }; });
async function start(page, files) { await open(page); await importFiles(page, files); }
async function drag(page, from, dx, dy = 0) { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 }); await page.mouse.up(); }
const seekTo = async (page, t) => { const r = await box(page.locator("#editorRuler")); await page.mouse.click(r.x + t * PX, r.y + 5); };

test("phát nối tiếp hai video kèm lớp âm thanh rồi dừng ở cuối", async ({ page }) => {
  await start(page, ["clip-a.webm", "clip-b.webm", "audio.wav"]);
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
  await start(page, ["clip-a.webm"]);
  await page.locator("#magnetOn").click();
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
  await start(page, ["clip-a.webm"]);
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
  await start(page, ["clip-a.webm", "clip-b.webm"]);
  const first = (await preview(page)).src;
  await seekTo(page, 2);
  await expect.poll(async () => Math.abs((await preview(page)).time - 2)).toBeLessThan(0.1);
  expect(await light(page)).toBeGreaterThan(20);
  await seekTo(page, 5);
  await expect.poll(async () => { const v = await preview(page); return v.src !== first && Math.abs(v.time - 1) < 0.1; }).toBe(true);
  await page.locator("#editorSeek").evaluate(el => { el.value = 250; el.dispatchEvent(new Event("input")); });
  await expect.poll(async () => { const v = await preview(page); return v.src === first && Math.abs(v.time - 1.5) < 0.1; }).toBe(true);
});

test("tách đoạn tại đầu phát, hoàn tác và làm lại", async ({ page }) => {
  await start(page, ["clip-a.webm"]);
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
  await start(page, ["clip-a.webm", "clip-b.webm"]);
  await page.locator("#editorAddTrack").click();
  const a = page.locator('[data-track="v1"] .clip'), b = page.locator('[data-track="v2"] .clip');
  await drag(page, centre(await box(clips(page).nth(1))), 0, -50); // lớp hình phủ nằm trên lớp chính
  await expect(b).toHaveCount(1);
  near(await seconds(b, "left"), 4);
  await drag(page, centre(await box(b)), 0, 100); // thả xuống lớp nhạc thì quay về chỗ cũ
  await expect(b).toHaveCount(1);
  await drag(page, centre(await box(b)), -140, 50);
  await expect(a).toHaveCount(2);
  const spans = await a.evaluateAll(els => els.map(e => [parseFloat(e.style.left), parseFloat(e.style.left) + parseFloat(e.style.width)]).sort((x, y) => x[0] - y[0]));
  expect(spans[1][0]).toBeGreaterThanOrEqual(spans[0][1] - 0.5);
});

test("lớp bị khóa không kéo, cắt, tách hay xóa được", async ({ page }) => {
  await start(page, ["clip-a.webm"]);
  await page.locator('[data-track="v1"] [data-act="lock"]').click();
  const clip = clips(page).first();
  await drag(page, centre(await box(clip)), 100);
  near(await seconds(clip, "left"), 0);
  await expect(clip.locator(".right")).toBeHidden();
  await seekTo(page, 2);
  await page.locator("#editorSplit").click();
  await page.locator("#editorDelete").click();
  await expect(clips(page)).toHaveCount(1);
  await expect(toast(page)).toContainText("khóa");
});

test("thêm lại tư liệu dùng độ dài thật", async ({ page }) => {
  await start(page, ["clip-b.webm"]);
  await page.locator(".media-item").click();
  await expect(clips(page)).toHaveCount(2);
  near(await seconds(clips(page).nth(1), "width"), 2);
  near(await seconds(clips(page).nth(1), "left"), 2);
});

test("tự lưu và tự mở lại dự án sau khi tải lại trang", async ({ page }) => {
  await start(page, ["clip-a.webm", "audio.wav"]);
  await drag(page, centre(await box(clips(page).first().locator(".right"))), -70);
  await page.locator("#projectName").fill("Quán cũ");
  await expect(page.locator("#saveState")).toHaveText("Đã lưu tự động");
  await page.reload();
  await expect(clips(page)).toHaveCount(2);
  near(await seconds(clips(page).first(), "width"), 3);
  await expect(page.locator("#projectName")).toHaveValue("Quán cũ");
  await expect.poll(() => light(page)).toBeGreaterThan(20);
});

test("đổi kích thước các khung", async ({ page }) => {
  await open(page);
  const size = async (id, side) => (await box(page.locator(id)))[side], left = await size("#panelLeft", "width"), right = await size("#panelRight", "width"), bottom = await size(".timeline", "height");
  await drag(page, centre(await box(page.locator("#mediaSplitter"))), 40);
  await drag(page, centre(await box(page.locator("#inspectSplitter"))), -30);
  await drag(page, centre(await box(page.locator("#timelineSplitter"))), 0, 40);
  near(await size("#panelLeft", "width"), left + 40, 6);
  near(await size("#panelRight", "width"), right + 30, 6);
  near(await size(".timeline", "height"), bottom - 40, 6);
});

test("đổi tốc độ giữ độ dài cảnh; hiệu ứng thay và gỡ được; bấm đúp để gõ số", async ({ page }) => {
  await start(page, ["clip-a.webm"]);
  const clip = clips(page).first();
  await drag(page, centre(await box(clip.locator(".right"))), -140);
  near(await seconds(clip, "width"), 2);
  await page.locator('[data-pane="clip"]').click();
  const value = page.locator(".sl", { hasText: "Chỉnh tốc độ" }).locator(".sl-value");
  await value.dblclick();
  await page.locator(".sl-type").fill("2");
  await page.keyboard.press("Enter");
  near(await seconds(clip, "width"), 2);
  await expect(clip).toContainText("2×");
  await seekTo(page, 1);
  await expect.poll(async () => Math.abs((await preview(page)).time - 2)).toBeLessThan(0.1);
  await page.locator("#clipFx").selectOption("shake");
  await expect(clip.locator(".fx")).toBeVisible();
  await page.locator("#clipFxOff").click();
  await expect(clip.locator(".fx")).toHaveCount(0);
});

test("tìm file quay không cần gõ dấu", async ({ page }) => {
  await start(page, ["clip-a.webm", "clip-c.webm", "audio.wav"]);
  await page.locator("#mediaSearch").fill("am thanh");
  await expect(page.locator(".media-item")).toHaveCount(1);
  await page.locator("#mediaSearch").fill("doc");
  await expect(page.locator(".media-item")).toContainText("clip-c");
});

for (const [name, width, height] of [["ngang", 1180, 820], ["dọc", 820, 1180]]) for (const step of [1, 2, 3])
  test(`iPad ${name}, bước ${step}: nút đủ 28px, thanh công cụ đủ 32px, không tràn khung`, async ({ page }) => {
    await open(page, 2, width, height);
    await importFiles(page, ["clip-a.webm", "clip-b.webm", "audio.wav"]);
    await page.locator(`[data-go="${step}"]`).click();
    const small = await page.locator("button:visible, select:visible").evaluateAll(els => els.filter(e => !e.matches(".trim, .ai-mark, .sl-value, .sl-reset, .back")).map(e => [e.id || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width < 27.5 || r.height < 23.5).map(([n, r]) => `${n} ${r.width}x${r.height}`));
    expect(small).toEqual([]);
    expect(await page.locator(".tl:visible, .tile:visible, .go:visible, .ai-btn:visible, .pane-tabs button:visible").evaluateAll(els => els.map(e => e.getBoundingClientRect()).filter(r => r.height < 31.5 || r.width < 31.5).length)).toBe(0);
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([width, height]);
    /* Thanh đầu trang không được đè chữ lên nhau. */
    const kids = await page.locator("#topBar > *:visible").evaluateAll(els => els.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }));
    for (let i = 1; i < kids.length; i++) expect(kids[i][0]).toBeGreaterThanOrEqual(kids[i - 1][1] - 0.5);
    expect(kids.at(-1)[1]).toBeLessThanOrEqual(width);
    expect(await page.locator(".steps").evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    /* Không nút nào bị khung cha cắt mất theo chiều ngang. */
    expect(await page.locator("#panelLeft button:visible, #panelRight button:visible").evaluateAll(els => els.filter(e => { const p = e.closest(".panel").getBoundingClientRect(), r = e.getBoundingClientRect(); return r.right > p.right + 0.5 || r.left < p.left - 0.5; }).map(e => e.id || e.ariaLabel || e.textContent))).toEqual([]);
    if (step === 2 && width < 940) { await page.locator("#drawerRight").click(); await expect(page.locator("#panelRight")).toBeVisible(); await page.locator("#drawerLeft").click(); await expect(page.locator("#panelRight")).toBeHidden(); await expect(page.locator("#panelLeft")).toBeVisible(); }
  });

test.describe("cảm ứng", () => {
  test.use({ hasTouch: true });
  test("chạm để chọn rồi kéo bằng ngón tay sang lớp khác", async ({ page }) => {
    await start(page, ["clip-a.webm", "clip-b.webm"]);
    await page.locator("#editorAddTrack").click();
    const second = clips(page).nth(1), p = centre(await box(second));
    await page.touchscreen.tap(p.x, p.y);
    await expect(second).toHaveClass(/selected/);
    const cdp = await page.context().newCDPSession(page), send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await send("touchStart", p.x, p.y);
    for (let i = 1; i <= 6; i++) await send("touchMove", p.x, p.y - i * 8);
    await send("touchEnd");
    await expect(page.locator('[data-track="v2"] .clip')).toHaveCount(1);
  });
});
test("quét chuột chọn nhiều cảnh, dời, nhân bản, xóa dồn, hoàn tác một bước", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]); // 4s, 2s, 6s
  await page.locator("#magnetOn").click();
  const lane = await box(page.locator('[data-track="v1"] .lane')), picked = page.locator(".clip.grouped"), starts = async () => (await saved(page)).clips.filter(c => c.kind === "video").map(c => Math.round(c.start * 10) / 10), settled = v => expect.poll(starts, { timeout: 8000 }).toEqual(v);
  const sweep = async (x1, x2) => { await page.mouse.move(lane.x + x1, lane.y + 57); await page.mouse.down(); await page.mouse.move(lane.x + (x1 + x2) / 2, lane.y + 30, { steps: 4 }); await page.mouse.move(lane.x + x2, lane.y + 20, { steps: 4 }); await expect(page.locator(".sweep")).toBeVisible(); await page.mouse.up(); await expect(page.locator(".sweep")).toHaveCount(0); };
  await sweep(300, 40);
  await expect(picked).toHaveCount(2);
  await expect(page.locator("#tlHint")).toContainText("Đã chọn 2 · 6.0 giây");
  await page.locator("#groupTransition").selectOption("dissolve");
  await expect(page.locator(".badges b[title]")).toHaveCount(0);
  await page.locator("#groupApply [data-apply]").click();
  await expect.poll(async () => ((await saved(page))?.clips || []).filter(c => c.transition === "dissolve").length, { timeout: 8000 }).toBe(2);
  /* Kéo nhóm qua sau clip thứ ba: chèn vào và dồn khoảng trống. */
  const a = centre(await box(page.locator(".clip").first()));
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 700, a.y, { steps: 6 }); await page.mouse.up();
  await expect(picked).toHaveCount(2);
  await settled([6, 10, 0]);
  await page.locator("#editorUndo").click();
  await settled([0, 4, 6]);
  await page.locator(".clip").nth(1).click();
  await expect(picked).toHaveCount(0);
  await page.locator(".clip").nth(0).click({ modifiers: ["Shift"] });
  await expect(picked).toHaveCount(2);
  await page.locator("#editorRipple").click();
  await expect(clips(page)).toHaveCount(1);
  await settled([0]);
  await page.locator("#editorUndo").click();
  await expect(clips(page)).toHaveCount(3);
  await page.keyboard.press("ControlOrMeta+a");
  await expect(picked).toHaveCount(3);
  await page.locator("#editorCopy").click();
  await expect(clips(page)).toHaveCount(6);
  await settled([0, 4, 6, 12, 16, 18]);
  await page.keyboard.press("Delete");
  await expect(clips(page)).toHaveCount(3);
  await page.mouse.click(lane.x + 100, lane.y + 56);
  expect(Number(await page.locator("#editorSeek").inputValue())).toBeGreaterThan(50);
});
test.describe("màn hình cảm ứng", () => {
test.use({ hasTouch: true });
test("iPad: nút Chọn nhiều, chạm thêm bớt và quét bằng ngón tay", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]);
  const picked = page.locator(".clip.grouped"), touch = async pts => page.evaluate(list => { const [x0, y0] = list[0], target = document.elementFromPoint(x0, y0), fire = (type, [x, y]) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, clientX: x, clientY: y })); fire("pointerdown", list[0]); for (const p of list.slice(1)) fire("pointermove", p); fire("pointerup", list.at(-1)); }, pts);
  const [a, b, c] = [await box(page.locator(".clip").nth(0)), await box(page.locator(".clip").nth(1)), await box(page.locator(".clip").nth(2))];
  await touch([[b.x + 60, b.y + 25], [b.x + 100, b.y + 25], [c.x + 40, c.y + 30]]);
  await expect(picked).toHaveCount(0);
  await page.locator("#editorPick").click();
  await expect(page.locator("#editorPick")).toHaveAttribute("aria-pressed", "true");
  await touch([[a.x + 60, a.y + 25], [a.x + 200, a.y + 25], [c.x + 40, c.y + 30]]);
  await expect(picked).toHaveCount(3);
  await page.waitForTimeout(100);
  await page.locator(".clip").nth(1).click();
  await expect(picked).toHaveCount(2);
  await page.locator("#editorPick").click();
  await expect(picked).toHaveCount(0);
});
});
test("chuột trên máy tính: dao cắt, menu chuột phải, lăn để phóng, kéo để đổi chỗ, phím tắt", async ({ page }) => {
  await start(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]); // 4s, 2s, 6s
  const starts = async () => ((await saved(page))?.clips || []).map(c => [c.name[5], Math.round(c.start * 10) / 10]).sort((a, b) => a[1] - b[1]), settled = v => expect.poll(starts, { timeout: 8000 }).toEqual(v), menu = page.locator("#clipMenu");
  await expect(page.locator("#editorPick")).toBeHidden();
  /* Kéo cảnh đầu qua cảnh thứ hai: đổi chỗ, không để khoảng đen. */
  const a = centre(await box(clips(page).nth(0)));
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 2.2 * PX, a.y, { steps: 6 });
  await expect(page.locator(".insert")).toBeVisible();
  await page.mouse.up();
  await settled([["b", 0], ["a", 2], ["c", 6]]);
  await page.locator("#editorUndo").click();
  await settled([["a", 0], ["b", 4], ["c", 6]]);
  /* Dao cắt. */
  await page.keyboard.press("b");
  await expect(page.locator("#toolBlade")).toHaveAttribute("aria-pressed", "true");
  const c = await box(clips(page).nth(2));
  await page.mouse.move(c.x + 3 * PX, c.y + 25);
  await expect(page.locator("#bladeLine")).toBeVisible();
  await page.mouse.click(c.x + 3 * PX, c.y + 25);
  await expect(clips(page)).toHaveCount(4);
  await settled([["a", 0], ["b", 4], ["c", 6], ["c", 9]]);
  await page.keyboard.press("a");
  /* Menu chuột phải. */
  await clips(page).nth(1).click({ button: "right" });
  await expect(menu).toBeVisible();
  await menu.getByText("Xóa và dồn lại").click();
  await expect(menu).toHaveCount(0);
  await settled([["a", 0], ["c", 4], ["c", 7]]);
  await clips(page).nth(1).click({ button: "right" });
  await menu.getByText("Chọn từ đây về sau").click();
  await expect(page.locator(".clip.grouped")).toHaveCount(2);
  await page.keyboard.press("Escape");
  /* Phím Q bỏ phần trước đầu phát và dồn lại. */
  await seekTo(page, 1);
  await page.keyboard.press("q");
  await settled([["a", 0], ["c", 3], ["c", 6]]);
  /* Lăn chuột kèm Ctrl: điểm dưới con trỏ đứng yên. */
  const at = async () => { const b = await box(clips(page).nth(1)); return b.x; }, x = await at(), zoom = Number(await page.locator("#editorZoom").inputValue());
  await page.mouse.move(x, a.y);
  await page.keyboard.down("Control"); await page.mouse.wheel(0, -100); await page.keyboard.up("Control");
  await expect.poll(async () => Number(await page.locator("#editorZoom").inputValue())).toBeGreaterThan(zoom);
  expect(Math.abs(await at() - x)).toBeLessThan(3);
});

test("thanh ký hiệu như CapCut: nam châm nối liền, chữ đi theo cảnh, kéo dài đẩy cảnh sau, cắt trái phải, dấu, tự hít", async ({ page }) => {
  await start(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]); // 4s, 2s, 6s
  const row = async id => ((await saved(page))?.clips || []).filter(c => c.trackId === id).map(c => [Math.round(c.start * 10) / 10, Math.round(c.duration * 10) / 10]).sort((a, b) => a[0] - b[0]), settled = (id, v) => expect.poll(() => row(id), { timeout: 8000 }).toEqual(v);
  /* Chỉ có ký hiệu, nhưng nút nào cũng có tên cho trình đọc màn hình. */
  expect(await page.locator(".tl-tools button").evaluateAll(l => l.every(b => !b.textContent.trim() && b.querySelector("svg") && b.getAttribute("aria-label")))).toBe(true);
  await seekTo(page, 7);
  await page.locator("#editorAddText").click();
  await expect.poll(async () => (await row("t1"))[0]?.[0], { timeout: 8000 }).toBe(7);
  /* Xóa cảnh giữa: cảnh sau dồn lên, chữ đi theo. */
  await track(page, "v1").nth(1).click();
  await page.locator("#editorDelete").click();
  await settled("v1", [[0, 4], [4, 6]]);
  expect((await row("t1"))[0][0]).toBe(5);
  /* Rút ngắn rồi kéo dài lại cảnh đầu. */
  await drag(page, centre(await box(track(page, "v1").first().locator(".right"))), -2 * PX);
  await settled("v1", [[0, 2], [2, 6]]);
  await track(page, "v1").first().click();
  await drag(page, centre(await box(track(page, "v1").first().locator(".right"))), 1.5 * PX);
  await settled("v1", [[0, 3.5], [3.5, 6]]);
  /* Cắt bỏ bên trái, bên phải đầu phát bằng nút. */
  await seekTo(page, 1);
  await page.locator("#cutLeft").click();
  await settled("v1", [[0, 2.5], [2.5, 6]]);
  await seekTo(page, 1.5);
  await page.locator("#cutRight").click();
  await settled("v1", [[0, 1.5], [1.5, 6]]);
  await page.locator("#tlUndo").click();
  await settled("v1", [[0, 2.5], [2.5, 6]]);
  await page.locator("#tlRedo").click();
  await settled("v1", [[0, 1.5], [1.5, 6]]);
  /* Dấu: thêm, lưu, bỏ. */
  await seekTo(page, 5);
  await page.locator("#editorMark").click();
  await expect(page.locator(".flag")).toHaveCount(1);
  await expect.poll(async () => (await saved(page)).marks.length, { timeout: 8000 }).toBe(1);
  await page.keyboard.press("m");
  await expect(page.locator(".flag")).toHaveCount(0);
  /* Công tắc được nhớ sau khi mở lại trang. */
  await page.locator("#snapOn").click();
  await expect(toast(page)).toContainText("Tự hít: tắt");
  await page.reload();
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await expect(page.locator("#snapOn")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#magnetOn")).toHaveAttribute("aria-pressed", "true");
});
test.describe("giữ tay", () => {
  test.use({ hasTouch: true });
  test("cảm ứng như CapCut: vuốt là cuộn, giữ chỗ trống rồi kéo là quét, giữ cảnh rồi kéo là đổi chỗ, giữ rồi nhấc là bảng lệnh", async ({ page }) => {
    await start(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]); // 4s, 2s, 6s
    const cdp = await page.context().newCDPSession(page), send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const finger = async (from, to, wait, mid = async () => {}) => { await send("touchStart", from.x, from.y); await page.waitForTimeout(wait); for (let i = 1; i <= 10 && to; i++) { await send("touchMove", from.x + (to.x - from.x) * i / 10, from.y + (to.y - from.y) * i / 10); await page.waitForTimeout(16); } await mid(); await send("touchEnd"); await page.waitForTimeout(120); };
    const starts = async () => ((await saved(page))?.clips || []).map(c => [c.name[5], Math.round(c.start * 10) / 10]).sort((a, b) => a[1] - b[1]), settled = v => expect.poll(starts, { timeout: 8000 }).toEqual(v), scroll = () => page.locator("#editorTimelineScroll").evaluate(e => e.scrollLeft), picked = page.locator(".clip.grouped"), menu = page.locator("#clipMenu");
    const lane = await box(page.locator('[data-track="v1"] .lane')), empty = { x: lane.x + 7 * PX, y: lane.y + 50 + 20 };
    await settled([["a", 0], ["b", 4], ["c", 6]]);
    /* Giữ chỗ trống phía dưới rồi kéo lên: quét được hai cảnh, không cần bật chế độ nào. */
    await finger(empty, { x: lane.x + 5 * PX, y: lane.y + 25 }, 450, () => expect(page.locator(".sweep")).toBeVisible());
    await expect(picked).toHaveCount(2);
    await expect(page.locator("#editorPick")).toHaveAttribute("aria-pressed", "false");
    expect(await scroll()).toBe(0);
    /* Nắm một cảnh trong nhóm, cả nhóm lên đầu phim. */
    await finger({ x: lane.x + 5 * PX, y: lane.y + 30 }, { x: lane.x + 0.6 * PX, y: lane.y + 30 }, 30);
    await settled([["b", 0], ["c", 2], ["a", 8]]);
    await page.locator("#tlUndo").click();
    await settled([["a", 0], ["b", 4], ["c", 6]]);
    /* Chạm chỗ trống để bỏ chọn nhóm. */
    await finger(empty, null, 30);
    await expect(picked).toHaveCount(0);
    /* Giữ cảnh chưa chọn rồi kéo: đổi chỗ ngay trong một lần chạm. */
    await finger({ x: lane.x + 5 * PX, y: lane.y + 30 }, { x: lane.x + 0.7 * PX, y: lane.y + 30 }, 450);
    await settled([["b", 0], ["a", 2], ["c", 6]]);
    /* Giữ rồi nhấc: bảng lệnh; chọn nhiều cảnh. */
    await finger({ x: lane.x + 9 * PX, y: lane.y + 30 }, null, 500);
    await expect(menu).toBeVisible();
    await menu.getByText("Chọn nhiều cảnh").tap();
    await expect(page.locator("#editorPick")).toHaveAttribute("aria-pressed", "true");
    await finger({ x: lane.x + 1 * PX, y: lane.y + 30 }, null, 30);
    await expect(picked).toHaveCount(2);
    await page.locator("#editorPick").tap();
    /* Vuốt nhanh trên cảnh chưa chọn chỉ cuộn, không dời gì. */
    await finger(empty, null, 30);
    const before = await starts();
    await page.locator("#editorZoom").evaluate(e => { e.value = 200; e.dispatchEvent(new Event("input", { bubbles: true })); });
    await finger({ x: lane.x + 700, y: lane.y + 30 }, { x: lane.x + 200, y: lane.y + 30 }, 20);
    expect(await scroll()).toBeGreaterThan(100);
    expect(await starts()).toEqual(before);
  });
});
test("nhạc nền: chọn thể loại, ba bản nghe thử đủ 4 chặng, đặt lên dòng thời gian vừa đúng phim", async ({ page }) => {
  test.setTimeout(120000);
  await start(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]);
  await page.locator("#editorSong").click();
  await expect(page.locator("#songLib")).toBeVisible();
  await page.locator("#srcMake").click();
  await page.locator("#songTaste").click();
  await expect(page.locator("#musicGenre option")).toHaveCount(17);
  await page.locator("#musicGenre").selectOption("food");
  await page.locator('#musicArc [data-arc="climax"]').click();
  await page.locator("#musicSpace").evaluate(e => { e.value = 20; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.locator("#musicMake").click();
  await expect(page.locator(".take")).toHaveCount(3, { timeout: 90000 });
  await expect(page.locator(".take").first().locator(".arc i")).toHaveCount(5);
  await expect(page.locator(".take b")).toHaveText(["bossa nova", "lo-fi jazz", "acoustic jazz trio"]);
  await page.locator(".take .go").nth(1).click();
  await expect(page.locator("#musicDialog")).toBeHidden();
  await expect(page.locator('[data-track="a1"] .clip')).toHaveCount(1);
  await expect.poll(async () => { const p = await saved(page), c = p?.clips.find(x => x.kind === "audio"), f = p?.files.find(x => x.id === c?.fileId); return c && [Math.round(c.duration * 10) / 10, f.duration - c.duration > 2.9, f.role, p.music.genre, p.music.space, p.music.arc]; }, { timeout: 8000 }).toEqual([12, true, "made", "food", 20, "climax"]);
  /* Nghe được thật: có tiếng, không vỡ, đuôi về im lặng. */
  const sound = await page.evaluate(async () => { const { makeSong } = await import("/editor/synth.js"), { buffer, song } = await makeSong({ genre: "zen", duration: 14, cuts: [4, 9] }), x = buffer.getChannelData(0), rms = (a, b) => { let s = 0; const i = Math.floor(a * 44100), j = Math.floor(b * 44100); for (let k = i; k < j; k++) s += x[k] ** 2; return Math.sqrt(s / (j - i)); }; let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v)); return { peak, missing: buffer.missing, mid: rms(4, 12), end: rms(song.total - 0.05, song.total - 0.01), total: song.total }; });
  expect(sound.missing).toEqual([]);
  expect(sound.peak).toBeLessThan(0.95);
  expect(sound.mid).toBeGreaterThan(0.03);
  expect(sound.end).toBeLessThan(sound.mid / 50);
});
test("keyframe: đặt, tự thêm khi kéo, nối mượt, đi theo khi tách, hoàn tác", async ({ page }) => {
  await start(page, ["clip-a.webm"]);
  await clips(page).first().click();
  await seekTo(page, 0.5);
  await page.locator("#editorKey").click();
  await expect(page.locator(".kf")).toHaveCount(1);
  await seekTo(page, 3);
  await page.locator("#pose-zoom").evaluate(e => { for (const [v, t] of [[200, "input"], [200, "change"]]) { e.value = v; e.dispatchEvent(new Event(t, { bubbles: true })); } });
  await expect(page.locator(".kf")).toHaveCount(2);
  await seekTo(page, 1.75);
  await expect.poll(() => page.locator("#pose-zoom").inputValue()).toBe("141");
  await page.locator("#editorSplit").click();
  await expect(clips(page)).toHaveCount(2);
  await expect(page.locator(".kf")).toHaveCount(2);
  await page.locator("#editorUndo").click(); await page.locator("#editorUndo").click();
  await expect(page.locator(".kf")).toHaveCount(1);
});
test("chuyển cảnh: cảnh cũ vẫn chạy tiếp phía dưới, không đứng hình", async ({ page }) => {
  await start(page, ["clip-c.webm", "clip-a.webm"]);
  await drag(page, centre(await box(clips(page).first().locator(".right"))), -3 * PX);
  await expect.poll(async () => seconds(clips(page).nth(1), "left")).toBeLessThan(3.1);
  await clips(page).nth(1).click();
  await page.locator("#clipTransition").selectOption("dissolve");
  await seekTo(page, 2.2);
  await page.locator("#editorPlayButton").click();
  const both = () => page.evaluate(() => [...document.querySelectorAll("video.editor-source")].filter(v => !v.paused).length);
  await expect.poll(both, { timeout: 5000, intervals: [30] }).toBe(2);
  await expect.poll(both, { timeout: 5000 }).toBe(1);
});
