import { test as base, expect } from "@playwright/test";
import path from "node:path";
const test = base.extend({ page: async ({ page }, use) => { const errors = []; page.on("pageerror", e => errors.push(e.message)); await use(page); expect(errors).toEqual([]); } });
const fixture = name => path.resolve("tests/fixtures", name);
const v1 = page => page.locator('[data-track="v1"] .editor-clip'), t1 = page => page.locator('[data-track="t1"] .editor-clip');
const spans = async (page, track) => { const zoom = Number(await page.locator("#editorZoom").inputValue()), exact = await page.locator(`[data-track="${track}"] .editor-clip`).evaluateAll(els => els.map(e => [parseFloat(e.style.left), e.querySelector(".editor-clip-head").textContent])); return exact.map(([x, n]) => [x / zoom, n]).sort((a, b) => a[0] - b[0]); };
const GEMINI = "https://generativelanguage.googleapis.com/**", CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };

async function openAuto(page, width = 1180, height = 820) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await page.locator('.home-card[data-panel="edit"]').click();
  await page.locator("#editorAuto").click();
  await page.locator("#autoSampleFile").setInputFiles(fixture("sample.webm"));
  await page.locator("#autoFootageFile").setInputFiles(["clip-a.webm", "clip-b.webm", "clip-c.webm"].map(fixture));
  await expect(page.locator(".auto-clip[aria-pressed=true]")).toHaveCount(3);
}
const done = page => expect(page.locator("#autoStatus")).toContainText("Đã dựng xong", { timeout: 60000 });
test.setTimeout(120000);

test("học nhịp mẫu rồi xếp cảnh, nhạc và khung dọc lên dòng thời gian", async ({ page }) => {
  await openAuto(page);
  await page.locator("#autoRun").click();
  await done(page);
  const result = page.locator("#autoResult");
  await expect(result).toContainText("5 cảnh, trung bình 1.0 giây");
  await expect(result).toContainText(/1(19|20|21)(\.\d)? BPM/);
  await expect(result).toContainText("Chớp sáng");
  await page.screenshot({ path: "test-results/auto-ket-qua.png" });
  await page.locator("#autoView").click();
  await expect(v1(page)).toHaveCount(5);
  const starts = (await spans(page, "v1")).map(s => s[0]);
  for (const [i, want] of [0, 1, 1.5, 3, 4].entries()) expect(Math.abs(starts[i] - want)).toBeLessThan(0.08);
  await expect(page.locator('[data-track="a1"] .editor-clip')).toHaveCount(1);
  expect(await page.locator("#editorCanvas").evaluate(c => c.width / c.height)).toBeCloseTo(9 / 16, 2);
  const began = Date.now();
  await page.locator("#editorPlayButton").click();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "test-results/auto-dang-phat.png" });
  await expect(page.locator("#editorPlayButton")).toHaveText("▶", { timeout: 12000 });
  /* Phát 5 giây cảnh cắt nhanh không được khựng quá lâu. */
  expect(Date.now() - began).toBeLessThan(8000);
  await page.locator("#editorUndo").click();
  await expect(v1(page)).toHaveCount(0);
});

test("AI Gemini chọn cảnh, viết chữ; mã chỉ gửi tới Google và không nằm trong dự án", async ({ page }) => {
  let sent = null;
  await page.route(GEMINI, async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (route.request().method() === "GET") return route.fulfill({ status: 200, headers: CORS, json: { name: "ok" } });
    sent = { headers: route.request().headers(), body: route.request().postDataJSON(), url: route.request().url() };
    const answer = { style: { name: "Nhịp nhanh", summary: "Cắt nhanh theo nhạc.", mood: "happy" }, sampleTransitions: [{ cut: 2, type: "zoom" }], slots: [3, 1, 2, 3, 1].map((c, i) => ({ slot: i + 1, frame: `${c}.${i % 3 + 1}`, factor: i === 0 ? 2 : 1 })), texts: [{ from: 1, to: 2, text: "Xin <b>chào</b>", position: "center" }] };
    return route.fulfill({ status: 200, headers: CORS, json: { candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] } });
  });
  await openAuto(page);
  await page.locator("#autoAi").check();
  await page.locator("#autoRun").click();
  await expect(page.locator("#autoStatus")).toContainText("dán mã Gemini");
  await page.locator("#autoKey").fill("ma-thu-nghiem");
  await page.locator("#autoTest").click();
  await expect(page.locator("#autoKeyState")).toContainText("Kết nối được");
  await page.locator("#autoRun").click();
  await done(page);
  expect(sent.headers["x-goog-api-key"]).toBe("ma-thu-nghiem");
  expect(sent.url).not.toContain("ma-thu-nghiem");
  expect(sent.body.contents[0].parts.filter(p => p.inline_data?.data.length > 1000).length).toBeGreaterThan(1);
  await expect(page.locator("#autoResult")).toContainText("Nhịp nhanh");
  await page.locator("#autoView").click();
  const placed = await spans(page, "v1");
  expect(placed[0][1]).toContain("clip-c");
  expect(Math.abs(placed[1][0] - 2)).toBeLessThan(0.08);
  await expect(t1(page)).toHaveCount(1);
  await expect(t1(page)).toContainText("Xin <b>chào</b>");
  await page.locator("#editorSaveProject").click();
  await expect(page.locator(".editor-save-state")).toContainText("Đã lưu");
  const saved = await page.evaluate(() => new Promise(r => { const q = indexedDB.open("liscine-editor-v1"); q.onsuccess = () => { const g = q.result.transaction("projects").objectStore("projects").get("latest"); g.onsuccess = () => r(JSON.stringify(g.result)); }; }));
  expect(saved).not.toContain("ma-thu-nghiem");
});

test("AI lỗi thì vẫn dựng được và báo rõ", async ({ page }) => {
  await page.route(GEMINI, route => route.fulfill({ status: route.request().method() === "OPTIONS" ? 204 : 429, headers: CORS, json: { error: { message: "quota" } } }));
  await openAuto(page);
  await page.locator("#autoAi").check();
  await page.locator("#autoKey").fill("x");
  await page.locator("#autoRun").click();
  await done(page);
  await expect(page.locator("#autoResult .auto-warn")).toContainText("hết lượt Gemini");
  await page.locator("#autoView").click();
  await expect(v1(page)).toHaveCount(5);
});

test("đổi đoạn, thay clip, khóa cảnh rồi dựng lại vẫn giữ cảnh đã khóa", async ({ page }) => {
  await openAuto(page);
  await page.locator("#autoRun").click();
  await done(page);
  await page.locator("#autoView").click();
  await v1(page).nth(2).click();
  const moment = () => page.locator("#clipMoment").inputValue();
  const name = () => page.locator("#editorInspectorContent h4").textContent();
  const before = await name() + await moment();
  await page.locator("#clipOther").click();
  await expect.poll(async () => await name() + await moment()).not.toBe(before);
  await page.locator("#clipReplace").click();
  await page.locator(".editor-choice", { hasText: "clip-a" }).click();
  await expect(page.locator("#editorInspectorContent h4")).toHaveText("clip-a.webm");
  await page.locator("#clipTransition").selectOption("slide");
  await page.locator("#clipPin").click();
  const kept = await moment();
  await page.locator("#editorAuto").click();
  await page.locator("#autoPace").evaluate(el => { el.value = 1.5; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.locator("#autoRun").click();
  await done(page);
  await page.locator("#autoView").click();
  await page.locator('[data-track="v1"] .editor-clip', { hasText: "🔒" }).click();
  expect(await name()).toBe("clip-a.webm");
  expect(await moment()).toBe(kept);
  await expect(page.locator("#clipTransition")).toHaveValue("slide");
});

test("thêm và sửa chữ thủ công, lưu rồi mở lại", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto("/");
  await page.locator('.home-card[data-panel="edit"]').click();
  await page.locator("#editorFiles").setInputFiles(fixture("clip-a.webm"));
  await expect(v1(page)).toHaveCount(1);
  await page.locator("#editorAddMenu").click();
  await page.locator("#editorAddText").click();
  await page.locator("#textBody").fill("Đà Lạt mùa đông");
  await page.locator("#textPosition").selectOption("center");
  await expect(t1(page)).toContainText("Đà Lạt mùa đông");
  await page.screenshot({ path: "test-results/chu.png" });
  await page.locator("#editorSaveProject").click();
  await expect(page.locator(".editor-save-state")).toContainText("Đã lưu");
  await page.reload();
  await page.locator("#editorOpenProject").click();
  await expect(t1(page)).toContainText("Đà Lạt mùa đông");
});

test("màn hình Dựng tự động vừa iPad dọc, nút đủ to", async ({ page }) => {
  await openAuto(page, 820, 1180);
  await page.locator("#autoAi").check();
  const small = await page.locator("#editorAutoSheet button:visible, #editorAutoSheet select:visible").evaluateAll(els => els.map(e => [e.id || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.height < 43.5 || r.width < 43.5).map(([n]) => n));
  expect(small).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(820);
  await page.screenshot({ path: "test-results/auto-doc.png" });
});
