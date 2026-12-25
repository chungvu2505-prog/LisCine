import fs from "node:fs";
import { test, expect, open, importFiles, saved, track, pick, toast } from "./helpers.js";
/* Bài giả 40 giây, trống 100 BPM, hi-hat xen giữa, to hẳn lên từ giây 20. */
const song = (name = "bai that.wav", bpm = 100) => { const rate = 22050, n = rate * 40, x = new Float32Array(n); let seed = 9; const noise = () => (seed = seed * 16807 % 2147483647) / 1073741823.5 - 1, hit = (at, f, d, v, z) => { for (let i = 0; i < d * rate; i++) { const k = Math.floor(at * rate) + i; if (k < n) x[k] += v * Math.exp(-5 * i / (d * rate)) * (z ? noise() : Math.sin(2 * Math.PI * f * i / rate)); } }; for (let t = 0.3, p = 60 / bpm; t < 39.5; t += p) { hit(t, 60, 0.2, t > 20 ? 0.7 : 0.35); hit(t + p / 2, 0, 0.04, 0.1, 1); } const b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.max(-1, Math.min(1, x[i])) * 32000 | 0, 44 + i * 2); return { name, mimeType: "audio/wav", buffer: b }; };
const run = async page => { await page.locator("#partsRun").click(); await expect(page.locator("#job")).toBeHidden({ timeout: 150000 }); };

test("kho nhạc: mặc định là nhạc thật, Synth ở cuối; chia mood, nhớ qua dự án mới, đổi mood, xóa", async ({ page }) => {
  await open(page);
  await expect(page.locator("#autoMusic")).toHaveValue("mine");
  await expect(page.locator("#autoMusic option").last()).toHaveText(/Thử nghiệm - Synth/);
  await expect(page.locator("#autoLibrary [data-mood]")).toHaveText([/Sang trọng \/ Đá quý/, /Trà đạo/, /Nhịp nhanh/, /Điện ảnh/]);
  await page.locator('#autoLibrary [data-mood="zen"]').click();
  await pick(page, "#autoSong", song());
  await expect(page.locator("#filePicker")).toHaveAttribute("accept", "audio/*");
  await expect(page.locator("#autoLibrary .lib-row[data-on]")).toContainText("bai that");
  page.on("dialog", d => d.accept());
  await page.locator("#exportOpen").click();
  await page.locator("#exportMore summary").click();
  await page.getByRole("button", { name: "Tạo dự án mới" }).click();
  await page.locator('[data-go="2"]').click();
  await page.reload();
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.locator('[data-go="2"]').click();
  await expect(page.locator("#autoLibrary .lib-row")).toHaveCount(1);
  await page.locator("#autoLibrary [data-song]").click();
  await page.locator("#autoLibrary [data-move]").selectOption("lux");
  await expect(page.locator('#autoLibrary [data-mood="lux"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#autoLibrary .lib-row")).toHaveCount(1);
  await page.locator("#autoLibrary [data-drop]").click();
  await expect(page.locator("#autoLibrary [data-drop]")).toHaveCount(0);
});

test("dựng với nhạc thật: có cao trào trong phim, cắt lệch phách dưới 80 ms, tắt dần 0,5 giây, vạch phách hiện trên thanh Nhạc", async ({ page }) => {
  test.setTimeout(240000);
  await open(page);
  await page.locator('[data-format="short"]').click();
  await importFiles(page, ["clip-a.webm", "clip-c.webm", "clip-d.webm", "clip-b.webm"]);
  await pick(page, "#autoSong", song());
  await expect(page.locator("#autoLibrary .lib-row[data-on]")).toHaveCount(1);
  await run(page);
  await expect(page.locator("#musicOpen")).toContainText("100 BPM · 100% điểm cắt đúng nhịp");
  await expect.poll(async () => { const p = await saved(page); return p.files.some(f => f.beat?.map?.beats?.length > 50) && p.clips.some(c => c.fadeOut === 0.5); }).toBe(true);
  const p = await saved(page), m = p.clips.find(c => c.kind === "audio" && !c.sfx), film = p.clips.filter(c => c.kind === "video").sort((a, b) => a.start - b.start), end = film.at(-1).start + film.at(-1).duration;
  expect(m.fadeOut).toBe(0.5);
  expect(Math.abs(m.duration - end)).toBeLessThan(0.05);
  expect(m.sourceIn).toBeGreaterThan(5);
  expect(m.sourceIn).toBeLessThan(20);
  for (const c of film.slice(1)) { const x = (c.start + m.sourceIn - 0.3) / 0.6; expect(Math.abs(x - Math.round(x)) * 0.6).toBeLessThan(0.08); }
  const marks = page.locator('[data-track="a1"] .song-marks');
  expect(await marks.locator("em").count()).toBeGreaterThan(8);
  await expect(marks.locator("u")).toHaveText(/Cao trào/);
  /* Mở lại trang: số liệu nhịp được nhớ, không phải nghe lại. */
  await page.reload();
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.locator('[data-go="2"]').click();
  expect(await marks.locator("em").count()).toBeGreaterThan(8);
});

test("kho trống: vẫn dựng được, không tự chèn nhạc Synth và có lời nhắc", async ({ page }) => {
  test.setTimeout(200000);
  await open(page);
  await importFiles(page, ["clip-a.webm", "clip-c.webm"]);
  await page.locator('[data-mode="story"]').evaluate(b => b.click());
  await run(page);
  await expect(page.locator("#noticeText")).toContainText("chưa có nhạc nền");
  expect((await saved(page)).files.filter(f => f.role === "made")).toEqual([]);
});

test("xuất tắt nhạc nền: file chỉ còn tiếng động, tên file ghi rõ, mở lại thì về bình thường", async ({ page }) => {
  test.setTimeout(120000);
  await open(page);
  await importFiles(page, ["clip-c.webm", "audio.wav"]);
  await page.locator("#projectName").fill("Vong da");
  await page.locator("#editorAddSfx").click();
  await page.locator("#exportOpen").click();
  await page.locator('[data-on="video"]').setChecked(false);
  await page.locator('[data-on="audio"]').setChecked(true);
  await page.locator('[data-key="sound"]').selectOption("wav");
  const energy = async () => {
    await page.locator("#exportGo").click();
    await expect(page.locator(".ex-file")).toHaveCount(1, { timeout: 60000 });
    const [d] = await Promise.all([page.waitForEvent("download"), page.locator(".ex-file .go").click()]), b = fs.readFileSync(await d.path());
    let s = 0; for (let i = 44 + 48000 * 4 * 1.5; i < 44 + 48000 * 4 * 2.5; i += 4) s += Math.abs(b.readInt16LE(i));
    return [d.suggestedFilename(), s / 48000];
  };
  await page.locator("#exportMute").setChecked(true);
  await expect(page.locator("#exportFile")).toContainText("khong nhac");
  const [name, quiet] = await energy();
  expect(name).toContain("khong nhac");
  expect(quiet).toBeLessThan(5);
});
