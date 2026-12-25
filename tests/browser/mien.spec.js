import { test, expect, fixture, pick } from "./helpers.js";
const start = async (page, w = 834) => { await page.setViewportSize({ width: w, height: 1100 }); await page.goto("/mien/index.html"); await expect(page.locator("body[data-ready]")).toBeAttached(); };
const idle = page => expect(page.locator("#busy")).toBeHidden({ timeout: 200000 });
test("Miên Studio: việc hôm nay, thả clip, dựng, sửa, lưu, chuyển sang clip sau", async ({ page }) => {
  test.setTimeout(400000);
  await start(page);
  await expect(page.locator(".shelf li")).toHaveCount(5);
  await page.locator("#toDrop").click();
  await expect(page.locator("#build")).toBeDisabled();
  await pick(page, "#bay", ["clip-a.webm", "clip-c.webm", "clip-d.webm"].map(fixture));
  await idle(page);
  await expect(page.locator(".clip")).toHaveCount(3);
  /* Xếp lại bằng tay, mở lại trang vẫn còn. */
  for (const [i, k] of ["vong", "chon", "xau"].entries()) { const id = await page.locator(".clip").evaluateAll((l, n) => l.map(x => x.dataset.file).sort()[n], i); await page.locator(`[data-move="${id}"]`).selectOption(k); }
  await expect(page.locator(".shelf li.lit")).toHaveCount(3);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await expect(page.locator(".ring")).toContainText("3/5");
  await page.locator('[data-tab="drop"]').click();
  await page.locator("#build").click();
  await idle(page);
  await expect(page.locator("#film")).toBeVisible();
  const size = await page.locator("#film").evaluate(v => new Promise(r => { const ok = () => r([v.videoWidth, v.videoHeight, v.duration]); v.readyState ? ok() : v.addEventListener("loadedmetadata", ok); }));
  expect(size.slice(0, 2)).toEqual([1080, 1920]);
  expect(size[2]).toBeGreaterThan(8);
  await expect(page.locator("#caption")).toContainText("#miengems");
  const [d] = await Promise.all([page.waitForEvent("download"), page.locator("#keep").click()]);
  expect(d).toBeTruthy();
  await page.locator("#textBox summary").click();
  await page.locator('[data-text="hook"]').fill("Câu mở mới");
  await page.locator('[data-text="hook"]').press("Tab");
  await expect(page.locator("#again")).toBeVisible();
  await page.locator("#posted").click();
  await expect(page.locator("#today h1")).not.toHaveText("Câu mở mới");
  await page.locator('[data-stat="views"]').fill("1200");
  await page.locator('[data-stat="views"]').press("Tab");
  await expect(page.locator("#planBox")).toContainText("thêm 2 clip nữa");
  await page.locator('[data-tab="drop"]').click();
  await expect(page.locator("[data-reuse]")).toHaveCount(3);
});
test("Miên Studio: chuyện thật, cảnh báo lời hứa, vừa màn hình điện thoại", async ({ page }) => {
  await start(page, 390);
  await page.locator("#storyBox summary").click();
  await page.locator("#story").fill("Đá này chữa bệnh mất ngủ");
  await page.locator("#stone").fill("thạch anh hồng");
  await page.locator("#rewrite").click();
  await expect(page.locator(".tale")).toContainText("thạch anh hồng");
  await expect(page.locator(".warn")).toContainText("chữa bệnh");
  await page.locator('[data-theme="me"]').click();
  await expect(page.locator(".warn")).toHaveCount(0);
  for (const t of ["today", "drop", "review"]) { await page.locator(`[data-tab="${t}"]`).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
});
