import { test, expect, open, fixture, clips, importFiles, saved, toast, pane, picture } from "./helpers.js";
test.setTimeout(120000);
test("ổn định hình: chọn mức ở thẻ Cảnh, khung đứng yên hơn, tắt và hoàn tác được", async ({ page }) => {
  await open(page);
  await importFiles(page, ["shaky.webm"]);
  await clips(page).first().click();
  /* Vị trí một vùng hình qua nhiều thời điểm, đo bằng chính bộ đo của ứng dụng trên khung đã vẽ. */
  const jitter = () => page.evaluate(async () => {
    const { grey, motionBetween, pathOf, shakeOf } = await import("/editor/stabilize.js"), out = document.querySelector("#editorCanvas"), cv = Object.assign(document.createElement("canvas"), { width: 288, height: 216 }), x = cv.getContext("2d", { willReadFrequently: true }), seek = document.querySelector("#editorSeek"), steps = [];
    let last = null;
    for (let i = 0; i < 16; i++) { seek.value = Math.round((0.6 + i * 0.08) / 3 * 1000); seek.dispatchEvent(new Event("input", { bubbles: true })); await new Promise(r => setTimeout(r, 160)); x.drawImage(out, 0, 0, 288, 216); const g = grey(x.getImageData(0, 0, 288, 216).data, 288, 216); if (last) steps.push(motionBetween(last, g)); last = g; }
    return shakeOf(pathOf(steps, 288), 12.5);
  });
  const before = await jitter();
  await pane(page, "clip");
  await page.locator("#clipStab").selectOption("high");
  await expect(toast(page)).toContainText("Đã ổn định hình", { timeout: 60000 });
  await expect(page.locator('[data-body="clip"]')).toContainText(/giảm rung \d+%/);
  const after = await jitter(); expect(after).toBeLessThan(before * 0.6);
  await expect.poll(async () => (await saved(page)).clips[0].stab?.level, { timeout: 8000 }).toBe("high");
  const s = (await saved(page)).clips[0].stab; expect(s.zoom).toBeGreaterThan(1); expect(s.zoom).toBeLessThanOrEqual(1.255);
  await page.locator("#clipStab").selectOption("off");
  await expect.poll(async () => !!(await saved(page)).clips[0].stab, { timeout: 8000 }).toBe(false);
  await page.locator("#editorUndo").click();
  await expect(page.locator("#clipStab")).toHaveValue("high");
});
test("dựng tự động: chống rung và nhạc phim theo thể loại", async ({ page }) => {
  await open(page);
  await importFiles(page, ["shaky.webm", "clip-c.webm", "clip-a.webm"]);
  await page.locator('#autoMode [data-mode="story"]').click();
  await expect(page.locator("#autoSteady")).toBeChecked();
  await page.locator("#autoFine").uncheck();
  await page.locator("#autoType").selectOption("film");
  await page.locator("#autoMusic").selectOption("make");
  await page.locator("#autoSongPick").selectOption("film|ancient empire");
  await page.locator("#autoRun").click();
  await expect(toast(page)).toContainText("Đã dựng", { timeout: 90000 });
  await expect(page.locator("#job")).toBeHidden({ timeout: 60000 });
  await expect(page.locator('[data-track="a1"] .clip')).toContainText("Đế chế cổ đại");
  await expect(page.locator("#saveState")).toHaveText("Đã lưu tự động");
  const p = await saved(page); expect(p.auto.feel.points.length).toBeGreaterThan(1);
  for (const c of p.clips.filter(c => c.stab)) { expect(c.sourceIn).toBeGreaterThanOrEqual(c.stab.from - 0.06); expect(c.sourceOut).toBeLessThanOrEqual(c.stab.to + 0.1); }
  expect((await picture(page)).some(v => v > 5)).toBe(true);
});
