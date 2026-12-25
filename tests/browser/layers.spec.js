import { readFile } from "node:fs/promises";
import { test, expect, open, importFiles, track, toast, saved, picture, setRange, fixture, pick } from "./helpers.js";
test.setTimeout(150000);
const layers = page => page.locator(".track").evaluateAll(l => l.map(e => e.dataset.track));
const idle = page => expect(page.locator("#job")).toBeHidden({ timeout: 60000 });
const only = async (page, ...on) => { for (const k of ["cut", "speed", "steady", "color", "fx", "text", "music"]) await page.locator(k === "steady" ? "#autoSteady" : "#part-" + k).setChecked(on.includes(k)); };
const doc = async (page, test) => { await expect.poll(async () => test(await saved(page)), { timeout: 8000 }).toBeTruthy(); return saved(page); };

test("lớp xếp như yêu cầu; chọn phần rồi mới áp dụng, phần không chọn giữ nguyên; một bước hoàn tác", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]);
  expect(await layers(page)).toEqual(["t1", "c1", "e1", "d1", "v1", "o1", "a1", "s1"]);
  await only(page, "color", "fx");
  await expect(page.locator("#partsRun")).toHaveText("Áp dụng 2 phần");
  await expect(track(page, "c1")).toHaveCount(0);
  await page.locator("#partsRun").click();
  await idle(page);
  await expect(toast(page)).toContainText("Đã làm lại: màu, hiệu ứng");
  await expect(track(page, "c1")).toHaveCount(1);
  expect(await page.locator(".k-fx .clip").count()).toBeGreaterThan(0);
  await expect(track(page, "a1")).toHaveCount(0);
  const p = await doc(page, x => x?.clips.some(c => c.kind === "color"));
  expect(p.clips.filter(c => c.kind === "video").map(c => [c.duration, c.sourceIn])).toEqual([[4, 0], [2, 0], [6, 0]].map(([d, s]) => [expect.closeTo(d, 0), s]));
  await page.locator("#tlUndo").click();
  await expect(page.locator(".k-color .clip, .k-fx .clip")).toHaveCount(0);
  /* Chữ của tôi, làm riêng một phần. */
  await only(page, "text");
  await page.locator("#autoLines").fill("Mở đầu\nKết thúc");
  await page.locator("#partsRun").click();
  await expect(track(page, "t1")).toHaveCount(2);
});

test("chồng lớp màu và hiệu ứng: hình đổi theo, bảng của lớp thêm và xóa được", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm"]);
  await expect.poll(async () => { const [r, g, b] = await picture(page); return Math.max(r, g, b) - Math.min(r, g, b); }).toBeGreaterThan(3);
  await page.locator('[data-layer="color"]').click();
  await page.locator("#toneAdd").click();
  await page.locator("#colorWish").selectOption("noir");
  await page.locator("#colorApply [data-apply]").click();
  await expect.poll(async () => { const [r, g, b] = await picture(page); return Math.max(r, g, b) - Math.min(r, g, b); }).toBeLessThan(1.5);
  await setRange(page, "#layer-mix", 0);
  const before = await picture(page);
  expect(Math.max(...before) - Math.min(...before)).toBeGreaterThan(3);
  await page.locator("#toneAdd").click();
  expect(await layers(page)).toEqual(["t1", "c2", "c1", "e1", "d1", "v1", "o1", "a1", "s1"]);
  await page.locator('[data-layer="fx"]').click();
  await page.locator("#layerAdd").click();
  await page.locator("#layerFx").selectOption("vignette");
  await setRange(page, "#fxAmount input, input#fxAmount", 100).catch(() => {});
  await expect.poll(async () => (await picture(page))[1]).toBeLessThan(before[1] - 5);
  await page.locator('[data-layer="fx"]').click();
  await page.locator("#layerClear").click();
  await expect(track(page, "e1")).toHaveCount(0);
});

test("hình phủ: đưa cảnh lên lớp trên, thấy cả hai hình", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-b.webm", "clip-c.webm"]);
  await track(page, "v1").first().click();
  await page.locator("#clipRaise").click();
  await expect(track(page, "v2")).toHaveCount(1);
  await expect(page.locator("#clipPlace")).toHaveValue("tr");
  const at = (x, y) => page.locator("#editorCanvas").evaluate((c, [x, y]) => [...c.getContext("2d").getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3), [x, y]);
  await page.waitForTimeout(400);
  const small = await at(0.79, 0.21), under = await at(0.5, 0.75);
  expect(under.some(v => v > 10)).toBe(true);
  await page.locator('.k-over [data-act="hide"]').click();
  await expect.poll(async () => { const now = await at(0.79, 0.21); return now.reduce((s, v, k) => s + Math.abs(v - small[k]), 0); }).toBeGreaterThan(20);
  expect((await at(0.5, 0.75)).reduce((s, v, k) => s + Math.abs(v - under[k]), 0)).toBeLessThan(25);
});

test("tốc độ của một cảnh: chọn nhanh, uốn cong, tự động", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-c.webm"]);
  const clip = track(page, "v1").first();
  await clip.click();
  await page.locator('[data-speed="0.5"]').click();
  await expect(clip).toContainText("0.5×");
  await page.locator('[data-speed="bend"]').click();
  await expect(page.locator("svg.ramp")).toBeVisible();
  await expect(clip.locator(".rp")).toBeVisible();
  await page.locator("#clipMuted").setChecked(true);
  await page.locator('[data-speed="auto"]').click();
  await idle(page);
  await expect(toast(page)).toContainText("Tốc độ:");
});

test("mục màu: chép màu từ mẫu riêng vào lớp màu, vòng màu tới lui, lưu LUT", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm"]);
  await page.locator('[data-go="3"]').click();
  await pick(page, "#matchPick", fixture("clip-c.webm"));
  await idle(page);
  await expect(page.locator("#matchPick")).toContainText("clip-c.webm");
  await expect(page.locator("#colorWish")).toHaveValue("look");
  await expect(track(page, "c1")).toHaveCount(0);
  await page.locator('#colorApply [data-scope="layer"]').click();
  await page.locator("#colorApply [data-apply]").click();
  await idle(page);
  await expect(track(page, "c1")).toContainText("Màu mẫu clip-c.webm");
  await page.locator("#wheelHost").evaluate(e => { e.closest("details").open = true; });
  const wheel = page.locator('.wheel').first(), knob = () => wheel.locator("i").evaluate(e => [e.style.left, e.style.top].join());
  await expect(page.locator("#wheelBack")).toBeDisabled();
  await wheel.click({ position: { x: 95, y: 62 } });
  const one = await knob();
  await wheel.click({ position: { x: 62, y: 95 } });
  const two = await knob();
  expect(two).not.toBe(one);
  await page.locator("#wheelBack").click();
  expect(await knob()).toBe(one);
  await page.locator("#wheelBack").click();
  expect(await knob()).toBe("50%,50%");
  await expect(page.locator("#wheelBack")).toBeDisabled();
  await page.locator("#wheelNext").click();
  await page.locator("#wheelNext").click();
  expect(await knob()).toBe(two);
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#gradeLut").click()]);
  expect(file.suggestedFilename()).toMatch(/Mau mau clip-c\.cube$/);
  const text = await readFile(await file.path(), "utf8"), rows = text.trim().split("\n");
  expect(rows[0]).toMatch(/^TITLE "[\x20-\x7e]+"$/);
  expect(rows[1]).toBe("LUT_3D_SIZE 33");
  expect(rows.length).toBe(4 + 33 ** 3);
  /* Hộp xuất: LUT nằm dưới cùng, xuất riêng được. */
  await page.locator("#exportOpen").click();
  const lut = page.locator('[data-on="lut"]');
  await lut.check();
  await expect(page.locator("#exportLut")).toContainText("Lớp màu");
  const [again] = await Promise.all([page.waitForEvent("download"), page.locator("#lutNow").click()]);
  expect(again.suggestedFilename()).toMatch(/\.cube$/);
});

test("có kịch bản: tự xếp video theo thứ tự cảnh, sửa lại được", async ({ page }) => {
  await open(page, 1);
  await page.locator("#scriptText").fill("Cảnh 1: Quán cà phê\nKhách bước vào quán.\n\nCảnh 2: Bếp\nĐặc tả hạt cà phê rang.\n\nCảnh 3: Đường phố đêm\nToàn cảnh phố lên đèn.");
  await page.locator('[data-go="2"]').click();
  const file = async (from, name) => ({ name, mimeType: "video/webm", buffer: await readFile(fixture(from)) });
  await page.locator("#editorFiles").setInputFiles([await file("clip-c.webm", "canh 3.webm"), await file("clip-a.webm", "canh 1.webm"), await file("clip-d.webm", "canh 2.webm")]);
  await expect(page.locator(".clip")).toHaveCount(3);
  await page.locator('[data-mode="story"]').click();
  await expect(page.locator("#followBox")).toContainText("Xếp video theo kịch bản (3 cảnh)");
  await only(page, "cut");
  await page.locator("#partsRun").click();
  await idle(page);
  const names = async () => (await track(page, "v1").evaluateAll(l => l.sort((a, b) => parseFloat(a.style.left) - parseFloat(b.style.left)).map(e => e.textContent.match(/canh (\d)/)[1]))).join("");
  await expect.poll(names).toMatch(/^1+2+3+$/);
});

test("xuất video có hình phủ, lớp màu và hiệu ứng", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-b.webm", "clip-c.webm"]);
  await track(page, "v1").first().click();
  await page.locator("#clipRaise").click();
  await page.locator('[data-layer="color"]').click();
  await page.locator("#toneAdd").click();
  await page.locator("#colorWish").selectOption("noir");
  await page.locator("#colorApply [data-apply]").click();
  await page.locator("#exportOpen").click();
  await page.locator('[data-key="box"]').selectOption("webm");
  await page.locator('[data-key="size"]').selectOption("480");
  await page.locator('[data-key="fps"]').selectOption("24");
  await page.locator("#exportGo").click();
  await expect(page.locator(".ex-done video")).toBeVisible({ timeout: 90000 });
  const sum = await page.locator(".ex-done video").evaluate(async v => { await new Promise(r => v.readyState >= 1 ? r() : v.onloadedmetadata = r); v.currentTime = 1; await new Promise(r => v.onseeked = r); const c = document.createElement("canvas"); c.width = 160; c.height = 90; const x = c.getContext("2d"); x.drawImage(v, 0, 0, 160, 90); const d = x.getImageData(0, 0, 160, 90).data; let light = 0, tint = 0; for (let i = 0; i < d.length; i += 4) { light += d[i + 1]; tint += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); } return { light: light / 14400, tint: tint / 14400, length: v.duration }; });
  expect(sum.light).toBeGreaterThan(20);
  expect(sum.tint).toBeLessThan(8);
  expect(Math.abs(sum.length - 6)).toBeLessThan(0.3);
});

test("chạm thanh nào sang đúng mục đó", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm", "audio.wav"]);
  await page.locator('[data-layer="color"]').click();
  await page.locator("#toneAdd").click();
  const step = n => expect(page.locator("body")).toHaveAttribute("data-step", String(n));
  await step(3);
  await track(page, "v1").click();
  await step(2);
  await expect(page.locator("#clipReplace")).toBeVisible();
  await track(page, "c1").click();
  await step(3);
  await expect(page.locator("#layerName")).toContainText("Phim ấm");
  await track(page, "a1").click();
  await step(2);
  await expect(page.locator("#srcMine")).toBeVisible();
  await track(page, "v1").click();
  await page.locator("#clipColor").click();
  await step(3);
  await expect(page.locator("#gradeHint")).not.toContainText("lớp màu");
  /* Lớp còn trống: chạm vào chỗ trống cũng mở đúng mục. */
  await page.locator('[data-track="e1"] .lane').click();
  await step(2);
  await expect(page.locator("#layerAdd")).toBeVisible();
});

test("nhạc: của tôi, AI tạo, bỏ nhạc; thấy điểm cắt, khớp hình vào nhạc", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-c.webm", "clip-a.webm", "clip-d.webm"]);
  await page.locator('[data-layer="music"]').click();
  for (const id of ["#srcMine", "#srcMake", "#srcSample", "#srcNone", "#songLib", "#songVolume", "#songApply"]) await expect(page.locator(id)).toBeVisible();
  /* Bài của tôi: 24 giây, 120 BPM, to lên từ giây 8. */
  const song = await page.evaluate(() => { const rate = 22050, n = rate * 24, b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); s(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, "data"); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) { const t = i / rate, k = t % 0.5, a = t < 8 ? 0.2 : 0.8; b.setInt16(44 + i * 2, 32767 * a * (Math.exp(-k * 30) * Math.sin(2 * Math.PI * (t % 2 < 0.5 ? 70 : 180) * k) + 0.15 * Math.sin(2 * Math.PI * 220 * t)), true); } let out = ""; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i += 8192) out += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(out); });
  await pick(page, "#srcMine", { name: "bai cua toi.wav", mimeType: "audio/wav", buffer: Buffer.from(song, "base64") });
  await idle(page);
  /* Mới chọn thì chưa đổi gì; bấm Áp dụng mới đặt nhạc và khớp hình. */
  const apply = async () => { await page.locator("#songApply [data-apply]").click(); await idle(page); };
  await expect(page.locator("#songLib [data-song]")).toHaveAttribute("aria-pressed", "true");
  await expect(track(page, "a1")).toHaveCount(0);
  await setRange(page, "#songVolume", 40);
  await setRange(page, "#songOut", 2);
  await page.locator("#songOriginal").selectOption("low");
  await page.locator("#songFit").setChecked(true);
  await apply();
  await expect(toast(page)).toContainText("100% nhát cắt đúng phách");
  await expect(track(page, "a1")).toContainText("bai cua toi");
  await expect(page.locator(".music-map")).toBeVisible();
  await expect(page.locator(".turns").first()).toContainText("Cao trào");
  expect(await page.locator(".song-marks i").count()).toBeGreaterThan(3);
  const p = await doc(page, x => x?.clips.some(c => c.kind === "audio" && c.volume === 0.4)), song1 = p.clips.find(c => c.kind === "audio");
  expect([song1.fadeOut, ...p.clips.filter(c => c.kind === "video").map(c => [c.muted, c.volume])]).toEqual([2, [false, 0.25], [false, 0.25], [false, 0.25]]);
  /* Một lần Áp dụng là một bước hoàn tác. */
  await page.locator("#tlUndo").click();
  await expect(track(page, "a1")).toHaveCount(0);
  await page.locator("#tlRedo").click();
  /* Đổi sang nhạc AI rồi Hủy: không có gì đổi. */
  await track(page, "a1").click();
  await page.locator("#srcMake").click();
  await expect(page.locator("#songPace")).toBeVisible();
  await page.locator("#songApply [data-cancel]").click();
  await expect(page.locator("#srcMine")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#srcMake").click();
  await page.locator("#songStyle").selectOption({ index: 1 });
  await page.locator("#songPace").selectOption("slow");
  await apply();
  await expect(track(page, "a1")).toHaveCount(1);
  await expect(track(page, "a1")).toContainText("Nhạc");
  await expect(page.locator("#songFresh")).toBeAttached();
  /* Dựng lại theo nhạc: giữ đúng bài đang có. */
  await page.locator('[data-mode="story"]').evaluate(b => b.click());
  await track(page, "a1").click();
  const name = await track(page, "a1").locator(".clip-head").textContent();
  await page.locator("#songBuild").setChecked(true);
  await apply();
  await expect(toast(page)).toContainText("ựng lại hình theo nhạc");
  expect((await track(page, "a1").locator(".clip-head").textContent()).split(" · ")[0]).toBe(name.split(" · ")[0]);
  await page.locator("#srcNone").click();
  await apply();
  await expect(track(page, "a1")).toHaveCount(0);
  await page.locator('[data-track="a1"] .lane').click();
  await expect(page.locator("#srcMine")).toBeVisible();
});

test("thanh Áp dụng của cảnh: áp cho mọi cảnh, Hủy trả về như cũ; lớp hiệu ứng chỉnh rồi mới áp", async ({ page }) => {
  await open(page);
  await importFiles(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm"]);
  await track(page, "v1").first().click();
  await page.locator('[data-speed="2"]').click();
  await page.locator("#clipApply [data-cancel]").click();
  await expect(track(page, "v1").first()).not.toContainText("2×");
  await page.locator('[data-speed="0.5"]').click();
  await page.locator("#clipFit").selectOption("cover");
  await page.locator('#clipApply [data-scope="all"]').click();
  await page.locator("#clipApply [data-apply]").click();
  await expect(toast(page)).toContainText("Đã áp dụng cho 3 cảnh");
  const p = await doc(page, x => x?.clips.length && x.clips.every(c => c.fit === "cover"));
  expect(p.clips.map(c => c.speed)).toEqual([0.5, 0.5, 0.5]);
  await page.locator('[data-layer="fx"]').click();
  await page.locator("#wishFx").selectOption("vignette");
  await expect(track(page, "e1")).toHaveCount(0);
  await page.locator("#layerApply [data-apply]").click();
  await idle(page);
  await expect(track(page, "e1")).toContainText("Tối bốn góc");
  /* Màu: tông cho mọi cảnh. */
  await page.locator('[data-go="3"]').click();
  await page.locator("#colorWish").selectOption("noir");
  await page.locator('#colorApply [data-scope="all"]').click();
  await page.locator("#colorApply [data-apply]").click();
  await idle(page);
  await expect(toast(page)).toContainText("Đã áp dụng cho 3 cảnh");
  await expect(page.locator(".clip .gr")).toHaveCount(3);
});
