import fs from "node:fs";
import { test, expect, open, importFiles, saved, toast, fixture, pick, picture, GEMINI, CORS, mockAi } from "./helpers.js";
/* Giọng giả: tiếng 3 kHz, có lời ở 0,5–1,5 giây và 2,5–3,5 giây. */
const spoken = () => { const rate = 24000, n = rate * 4, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) { const t = i / rate, on = t > 0.5 && t < 1.5 || t > 2.5 && t < 3.5; b.writeInt16LE(on ? Math.round(9000 * Math.sin(2 * Math.PI * 3000 * t)) : 0, 44 + i * 2); } return { name: "giong.wav", mimeType: "audio/wav", buffer: b }; };
const run = async page => { await page.locator("#partsRun").click(); await expect(page.locator("#job")).toBeHidden({ timeout: 150000 }); };

test("chế độ: chưa chọn thì giữ như cũ; chọn thì đổi khung, số khung hình; hoàn tác và mở lại đúng", async ({ page }) => {
  await open(page);
  await expect(page.locator("#formatPill")).toHaveText("Chọn chế độ");
  await expect(page.locator("#editorAspect")).toHaveValue("16:9");
  await page.locator('[data-format="short"]').click();
  await expect(page.locator("#editorAspect")).toHaveValue("9:16");
  await expect(page.locator("#autoLength")).toHaveValue("15");
  await importFiles(page, ["clip-a.webm"]);
  await expect(page.locator("#editorAspect")).toHaveValue("9:16");
  await page.locator("#formatPro").click();
  await expect(page.locator('[data-format="cinema"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#cinemaAspect").selectOption("2.39:1");
  await page.locator("#exportOpen").click();
  await expect(page.locator('[data-key="fps"]')).toHaveValue("24");
  await expect(page.locator("#exportSum")).toContainText("1920×804");
  await expect(page.locator("#exportReady")).toHaveCount(0);
  await page.locator("#exportDialog").getByRole("button", { name: "Đóng", exact: true }).click();
  await page.locator('[data-format="long"]').click();
  await expect(page.locator("#editorAspect")).toHaveValue("16:9");
  await expect(page.locator("#lowerName")).toBeVisible();
  await page.locator("#editorUndo").click();
  await expect(page.locator("#editorAspect")).toHaveValue("2.39:1");
  await expect.poll(async () => (await saved(page))?.format).toBe("cinema");
  await page.reload();
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await expect(page.locator("#formatPill")).toHaveText("Điện ảnh");
});

test("clip ngắn: có câu mở, lời kết, tiếng điểm nhấn; kiểm tra đạt; xuất đúng BT.709 và -14 LUFS", async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-a.webm", "clip-b.webm", "clip-c.webm", "clip-d.webm"]);
  await page.locator("#projectName").fill("Vòng đá xanh");
  await page.locator("#projectName").press("Tab");
  await expect(page.locator("#viralIdeas .chip").first()).toBeVisible();
  await page.locator("#viralBrand").fill("Tiệm Đá");
  await page.locator("#viralBrand").press("Tab");
  await page.locator("#autoMusic").selectOption("make");
  await run(page);
  await expect.poll(async () => (await saved(page))?.clips.filter(c => c.kind === "text").length).toBe(2);
  const p = await saved(page), texts = p.clips.filter(c => c.kind === "text").sort((a, b) => a.start - b.start), film = p.clips.filter(c => c.kind === "video" && c.trackId === "v1").sort((a, b) => a.start - b.start), end = Math.max(...film.map(c => c.start + c.duration));
  expect(texts[0]).toMatchObject({ role: "hook", start: 0, position: "top" });
  expect(texts[1].text.toLocaleLowerCase("vi")).toContain("tiệm đá");
  expect(Math.abs(texts[1].start + texts[1].duration - end)).toBeLessThan(0.05);
  expect(film.filter(c => c.transition && c.transition !== "none").length).toBeLessThanOrEqual(2);
  expect(p.clips.filter(c => c.sfx).length).toBeGreaterThan(0);
  expect(p.clips.filter(c => c.kind === "scene" && c.whole)).toEqual([]);
  await page.locator("#exportOpen").click();
  await expect(page.locator("#exportReady")).not.toContainText("Đang kiểm tra", { timeout: 120000 });
  await expect(page.locator("#exportReady")).toContainText("LUFS");
  expect(Number(await page.locator(".ready").getAttribute("data-score"))).toBeGreaterThanOrEqual(80);
  await page.locator('[data-key="size"]').selectOption("480");
  await page.locator('[data-key="box"]').selectOption("webm");
  await page.locator("#exportGo").click();
  await expect(page.locator(".ex-file")).toHaveCount(1, { timeout: 200000 });
  const [d] = await Promise.all([page.waitForEvent("download"), page.locator(".ex-file .go").click()]), data = fs.readFileSync(await d.path()).toString("base64");
  const seen = await page.evaluate(async b64 => {
    const mb = await import("/vendor/mediabunny.min.js"), l = await import("/editor/loudness.js");
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), sound = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes.slice().buffer);
    let space = null;
    { const input = new mb.Input({ source: new mb.BlobSource(new Blob([bytes])), formats: mb.ALL_FORMATS }); space = await (await input.getPrimaryVideoTrack()).getColorSpace(); }
    return { space, lufs: l.lufs([sound.getChannelData(0), sound.getChannelData(1)], sound.sampleRate) };
  }, data);
  expect(Math.abs(seen.lufs + 14)).toBeLessThan(1);
  expect(seen.space).toMatchObject({ matrix: "bt709", fullRange: false });
});

test("kiểm tra trước khi đăng: chỉ ra lỗi thật và sửa được bằng một chạm, hoàn tác được", async ({ page }) => {
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-a.webm"]);
  await page.locator("#projectName").fill("Vòng đá xanh");
  await page.locator("#projectName").press("Tab");
  await page.locator("#exportOpen").click();
  await expect(page.locator('[data-fix="hook"]')).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-fix="cta"]')).toBeVisible();
  const before = Number(await page.locator(".ready").getAttribute("data-score"));
  await page.locator('[data-fix="hook"]').click();
  await expect(page.locator('[data-fix="hook"]')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator(".ready[data-score]")).toBeVisible();
  expect(Number(await page.locator(".ready").getAttribute("data-score"))).toBeGreaterThan(before);
  await page.locator('[data-fix="cta"]').click();
  await expect(page.locator('[data-fix="cta"]')).toHaveCount(0, { timeout: 60000 });
  await expect(page.locator(".ready[data-score]")).toBeVisible();
  await page.locator("#exportDialog").getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(page.locator('[data-track="t1"] .clip')).toHaveCount(2);
  expect(Math.max(...await picture(page))).toBeGreaterThan(5);
  await page.locator("#editorUndo").click();
  await expect(page.locator('[data-track="t1"] .clip')).toHaveCount(1);
});

test("giọng đọc: thêm file, phụ đề bám theo tiếng, nhạc hạ khi có lời, dựng lại không mất giọng", async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-a.webm", "clip-c.webm"]);
  await page.locator("#voiceOpen").click();
  await page.locator("#voText").fill("Mỗi viên đá là một câu chuyện. Hãy chọn viên đá hợp với bạn.");
  await pick(page, "#voFile", spoken());
  await expect(page.locator('[data-track="o1"] .clip')).toHaveCount(1);
  await page.locator("#voDepth").evaluate(e => { e.value = -14; e.dispatchEvent(new Event("input", { bubbles: true })); });
  await page.locator("#voApply [data-apply]").click();
  await expect(toast(page)).toContainText("dòng phụ đề");
  await expect.poll(async () => (await saved(page))?.voice?.depth).toBe(-14);
  const p = await saved(page), caps = p.clips.filter(c => c.cap);
  expect(caps.length).toBeGreaterThan(2);
  for (const c of caps) expect(c.text.split(" ").length).toBeLessThanOrEqual(5);
  expect(p.clips.find(c => c.vo).speech.length).toBe(2);
  await page.locator('[data-pane="auto"]').click();
  await run(page);
  await expect(page.locator('[data-track="o1"] .clip')).toHaveCount(1);
  await expect.poll(async () => (await saved(page)).clips.filter(c => c.cap).length).toBe(caps.length);
});

test("Gemini: đọc lời thành giọng, đúng địa chỉ và khóa chỉ nằm ở phần đầu", async ({ page }) => {
  const sent = [], sound = fs.readFileSync(fixture("audio.wav")).toString("base64");
  await page.route(GEMINI, async r => {
    const q = r.request();
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    if (q.method() === "GET") return r.fulfill({ status: 200, headers: CORS, json: { name: "ok" } });
    sent.push({ url: q.url(), headers: q.headers(), body: q.postDataJSON() });
    return r.fulfill({ status: 200, headers: CORS, json: { steps: [{ type: "model_output", content: [{ type: "audio", data: sound, mime_type: "audio/wav" }] }] } });
  });
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-c.webm"]);
  await page.locator("#aiOpen").click();
  await page.locator("#aiKey").fill("ma-thu-nghiem");
  await page.locator("#aiTest").click();
  await expect(page.locator("#aiState")).toContainText("Kết nối được");
  await page.locator("#aiDialog .go").click();
  await page.locator("#voiceOpen").click();
  await page.locator("#voText").fill("Chào bạn, đây là tiệm đá.");
  await page.locator("#voVoice").selectOption("Sulafat");
  await page.locator("#voAi").click();
  await expect(page.locator('[data-track="o1"] .clip')).toHaveCount(1, { timeout: 30000 });
  expect(sent[0].url).toMatch(/\/v1beta\/interactions$/);
  expect(sent[0].headers["x-goog-api-key"]).toBe("ma-thu-nghiem");
  expect(sent[0].body.generation_config.speech_config[0].voice).toBe("Sulafat");
  expect(JSON.stringify(sent[0].body)).not.toContain("ma-thu-nghiem");
});

test("Gemini gắn thẻ cảnh: dùng câu mở được gợi ý và báo khi cảnh không khớp tên dự án", async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-a.webm", "clip-c.webm"]);
  await page.locator("#projectName").fill("Trà đạo");
  await page.locator("#projectName").press("Tab");
  const sent = await mockAi(page, text => text.includes("chuẩn bị tư liệu cho một clip dọc") ? { clips: [{ clip: 1, role: "WIDE", see: ["ô màu"], blur: false, edge: false, hook: 3 }, { clip: 2, role: "HERO", see: ["vòng tay"], blur: false, edge: false, hook: 9 }], hooks: ["Vòng nào hợp với bạn?", "Nhìn thật gần"], missing: ["trà"] } : 429);
  await page.locator('[data-pane="auto"]').click();
  await run(page);
  expect(sent.some(s => s.body.contents[0].parts[0].text.includes("Trà đạo"))).toBe(true);
  await expect(page.locator("#viralIdeas .chip").first()).toHaveText("Vòng nào hợp với bạn?");
  await expect(page.locator("#viralTheme")).toContainText("trà");
  await expect.poll(async () => (await saved(page)).clips.find(c => c.kind === "text" && c.role === "hook")?.text.toLocaleLowerCase("vi").replace(/\s+/g, " ")).toBe("vòng nào hợp với bạn?");
});

test("file xuất: nhạc thật sự hạ khoảng 12 dB đúng lúc có lời", async ({ page }) => {
  test.setTimeout(120000);
  await open(page);
  await importFiles(page, ["clip-c.webm", "audio.wav"]);
  const near = async () => {
    await page.locator("#exportOpen").click();
    await page.locator('[data-on="video"]').setChecked(false);
    await page.locator('[data-on="audio"]').setChecked(true);
    await page.locator('[data-key="sound"]').selectOption("wav");
    await page.locator("#exportGo").click();
    await expect(page.locator(".ex-file")).toHaveCount(1, { timeout: 60000 });
    const [d] = await Promise.all([page.waitForEvent("download"), page.locator(".ex-file .go").click()]), b64 = fs.readFileSync(await d.path()).toString("base64");
    return page.evaluate(async b64 => {
      const a = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer), x = a.getChannelData(0), r = a.sampleRate;
      /* Bỏ tiếng 3 kHz của giọng bằng trung bình trượt đúng một chu kỳ, còn lại là nhạc. */
      const w = Math.round(r / 3000), rms = (f, t) => { let s = 0, n = 0; for (let i = Math.floor(f * r); i < t * r; i++) { let v = 0; for (let k = 0; k < w; k++) v += x[i + k] / w; s += v * v; n++; } return Math.sqrt(s / n); };
      return 20 * Math.log10(rms(0.9, 1.4) / rms(2, 2.2));
    }, b64);
  };
  await page.locator('.layer-name[data-layer="voice"]').click();
  await pick(page, "#voFile", spoken());
  await expect(page.locator('[data-track="o1"] .clip')).toHaveCount(1);
  const drop = await near();
  expect(drop).toBeLessThan(-9);
  expect(drop).toBeGreaterThan(-14.5);
});

test("YouTube dài: có thẻ tên góc dưới trái, giữ khung ngang", async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.locator("#formatPro").click();
  await page.locator('[data-format="long"]').click();
  await importFiles(page, ["clip-a.webm", "clip-c.webm", "clip-d.webm"]);
  await page.locator("#lowerName").fill("Chung Vũ");
  await page.locator("#lowerName").press("Tab");
  await page.locator("#lowerInfo").fill("Nhà sáng lập");
  await page.locator("#lowerInfo").press("Tab");
  await page.locator("#autoLength").selectOption("15");
  await run(page);
  await expect.poll(async () => (await saved(page)).clips.find(c => c.position === "lower")?.text).toBe("Chung Vũ\nNhà sáng lập");
  expect((await saved(page)).aspect).toBe("16:9");
});

test("clip ngắn quay chậm: cảnh chậm nhưng không mở từ màn đen, điểm kiểm tra không báo lỗi khung đầu", async ({ page }) => {
  test.setTimeout(300000);
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-a.webm", "clip-c.webm", "clip-d.webm"]);
  await page.locator("#autoType").selectOption("zen");
  await page.locator("#autoSpeed").selectOption("slow");
  await page.locator("#partsRun").click();
  await expect(page.locator("#job")).toBeHidden({ timeout: 240000 });
  await expect.poll(async () => (await saved(page)).clips.filter(c => c.kind === "video").every(c => c.speed < 1), { timeout: 8000 }).toBe(true);
  const film = (await saved(page)).clips.filter(c => c.kind === "video").sort((a, b) => a.start - b.start);
  expect(film[0].keys || []).toEqual([]);
  await page.locator("#exportOpen").click();
  await expect(page.locator(".ready[data-score]")).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-fix="fade"]')).toHaveCount(0);
});
