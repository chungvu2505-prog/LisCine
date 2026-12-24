import fs from "node:fs";
import { test, expect, open, fixture, track, toast, clips, saved, mockAi, pane } from "./helpers.js";
import { checkSegments, checkEDL, checkCinema } from "../../editor/schema.js";
test.setTimeout(150000);
const run = async page => { await page.locator("#autoRun").click(); await expect(toast(page)).toContainText("Đã dựng", { timeout: 60000 }); await expect(page.locator("#job")).toBeHidden({ timeout: 60000 }); };
async function build(page, genre = "vlog") {
  await open(page);
  await page.locator("#editorFiles").setInputFiles(["clip-a.webm", "clip-c.webm", "clip-d.webm"].map(fixture));
  await expect(clips(page)).toHaveCount(3);
  await pane(page, "auto");
  await page.locator('#autoMode [data-mode="story"]').click();
  await page.locator("#autoFine").uncheck();
  await page.locator("#autoType").selectOption(genre);
  await run(page);
}
const events = page => page.evaluate(() => JSON.parse(localStorage.getItem("liscine-learn") || "{}").events || []);
const grab = async (page, id) => { const [d] = await Promise.all([page.waitForEvent("download"), page.locator(id).click()]); return fs.readFileSync(await d.path(), "utf8"); };

test("AI giải thích: điểm, nhãn đoạn, lời dẫn; sửa thì học; dựng lại theo nhãn; xuất dữ liệu đúng khuôn", async ({ page }) => {
  await build(page);
  await expect(page.locator("#judgeCard")).toContainText("Hay nhất trong 18 bản");
  await expect(page.locator("#judgeCard .crit > div")).toHaveCount(6);
  /* Đổi nhãn một đoạn sang Bỏ: lần dựng sau không được dùng đoạn đó. */
  await pane(page, "why");
  await page.locator("#segCard summary").click();
  const seg = page.locator(".seg-strip .s-KEEP, .seg-strip .s-HIGHLIGHT").first();
  await seg.click();
  await expect(page.locator(".seg-info")).toContainText(/chắc \d+%/);
  await expect(page.locator(".seg-info")).toContainText("Vì:");
  await page.locator('.seg-info [data-label="CUT"]').click();
  await expect(page.locator(".seg-info")).toContainText("bạn chọn");
  expect((await events(page)).filter(e => e.kind === "label")).toHaveLength(1);
  /* Bỏ một cảnh và rút ngắn: lần dựng sau ghi thành bài học. */
  await track(page, "v1").first().click();
  await page.keyboard.press("Delete");
  await run(page);
  expect((await events(page)).filter(e => e.kind === "pair" && e.why === "drop").length).toBeGreaterThan(0);
  await expect(page.locator("#learnCard summary")).toContainText(/[1-9]\d* lần/);
  await expect(page.locator("#saveState")).toHaveText("Đã lưu tự động");
  const p = await saved(page), f = p.files.find(f => f.marks?.length), m = f.marks[0];
  for (const c of p.clips.filter(c => c.fileId === f.id && c.kind === "video")) expect(Math.min(c.sourceOut, m.to) - Math.max(c.sourceIn, m.from)).toBeLessThan(0.35);
  /* Lời dẫn gõ tay: báo quá dài, tải ra được phụ đề. */
  await pane(page, "story");
  const cue = page.locator(".cue").first();
  await cue.locator("textarea").fill("Sáng nay mình *dậy sớm*");
  await cue.locator("textarea").press("Tab");
  await expect(cue.locator(".cue-state")).toContainText(/đọc khoảng|dài hơn/);
  expect(await grab(page, "#voiceSrt")).toContain("Sáng nay mình dậy sớm");
  expect(await grab(page, "#voiceTxt")).toContain("[EMPHASIS] dậy sớm");
  await pane(page, "why");
  const d = JSON.parse(await grab(page, "#brainExport")), length = Object.fromEntries(d.segment_analysis.files.map(f => [f.file_id, f.duration]));
  expect(checkSegments(d.segment_analysis)).toEqual([]); expect(checkEDL(d.edit_decision_list, length)).toEqual([]); expect(checkCinema(d.cinema_script, d.edit_decision_list)).toEqual([]);
  expect(d.edit_decision_list.events.length).toBe(await track(page, "v1").count());
});
test("chê thì dựng bản khác, khen thì ghi nhớ, quên được", async ({ page }) => {
  await build(page, "advert");
  const cut = async () => { await expect(page.locator("#saveState")).toHaveText("Đã lưu tự động"); return JSON.stringify((await saved(page)).clips.filter(c => c.kind === "video").sort((a, b) => a.start - b.start).map(c => [c.fileId, c.sourceIn.toFixed(1), c.duration.toFixed(1)])); }, was = await cut();
  await pane(page, "why");
  await page.locator("#voteDown").click();
  await expect(toast(page)).toContainText("Đã dựng", { timeout: 60000 });
  await expect(page.locator("#job")).toBeHidden();
  expect(await cut()).not.toBe(was);
  await page.locator("#voteUp").click();
  await expect(page.locator("#voteUp")).toHaveAttribute("aria-pressed", "true");
  expect((await events(page)).filter(e => e.kind === "rate").map(e => e.up)).toEqual([false, true]);
  await page.locator("#learnCard summary").click();
  page.once("dialog", d => d.accept());
  await page.locator("#learnReset").click();
  expect(await events(page)).toEqual([]);
});
test("AI viết lời dẫn: gửi đúng luật, bỏ mốc giờ bịa và mã câu lạ", async ({ page }) => {
  await build(page, "film");
  const sent = await mockAi(page, text => ({ title: "Một ngày", lines: [...[...text.matchAll(/^(L\d+) \|/gm)].map(m => ({ cue: m[1], sees: "căn phòng", text: "Sáng *rất chậm*, lúc 0:05.", tone: "chậm", angle: "ngang mắt" })), { cue: "L77", sees: "", text: "bịa", tone: "", angle: "không rõ" }] }));
  await pane(page, "story");
  await page.locator("#voiceWrite").click();
  await expect(toast(page)).toContainText("Đã viết xong lời dẫn", { timeout: 30000 });
  const text = sent[0].body.contents[0].parts[0].text;
  expect(text).toContain("Không viết mốc giờ"); expect(sent[0].body.contents[0].parts.length).toBeGreaterThan(1);
  const said = await page.locator(".cue textarea").evaluateAll(l => l.map(e => e.value).filter(Boolean));
  expect(said.length).toBeGreaterThan(0); for (const t of said) { expect(t).toContain("chậm"); expect(t).not.toContain("0:05"); }
  await expect(page.locator("#voiceCard")).toContainText("ngang mắt"); await expect(page.locator("#voiceCard")).not.toContainText("bịa");
});
test("dạy máy bằng bộ luật JSON: nạp, đổi, báo mục chưa hiểu; không nhạc thì tiếng cắt J/L", async ({ page }) => {
  await build(page, "advert");
  await pane(page, "why");
  await expect(page.locator("#judgeCard .crit")).toContainText("Cảm xúc 51%");
  await expect(page.locator(".g-good, .g-fair, .g-poor").first()).toBeVisible();
  await page.locator("#ruleCard summary").click();
  await expect(page.locator("#ruleCard")).toContainText("Trục 180 độ: cảnh báo");
  await page.locator("#ruleText").fill("không phải json"); await page.locator("#ruleAdd").click();
  await expect(toast(page)).toContainText("chưa phải bộ luật");
  await page.locator("#ruleText").fill(JSON.stringify({ ruleset_id: "nhip", name: "Nhịp trước hết", weights: { emotion: 1, rhythm: 3 }, constraints: { prefer_j_l_cuts: true, luat_la: 1 } }));
  await page.locator("#ruleAdd").click();
  await expect(page.locator("#ruleCard")).toContainText("luat_la");
  await pane(page, "auto");
  await page.locator("#autoMusic").selectOption("none");
  await run(page);
  await pane(page, "why");
  await expect(page.locator("#judgeCard .crit")).toContainText("Nhịp 75%");
  await expect(page.locator("#saveState")).toHaveText("Đã lưu tự động");
  const p = await saved(page), sound = p.clips.filter(c => c.split).sort((a, b) => a.start - b.start), end = Math.max(...p.clips.map(c => c.start + c.duration));
  for (let i = 1; i < sound.length; i++) expect(sound[i].start).toBeGreaterThanOrEqual(sound[i - 1].start + sound[i - 1].duration - 0.01);
  for (const s of sound) expect(s.start + s.duration).toBeLessThanOrEqual(end + 0.01);
  await page.locator("#rulePick").selectOption("cinema_v1_anti_slop");
  await expect(page.locator("#ruleCard")).toContainText("Mở đầu phải có hồi đáp");
  /* Lớp Nhạc đang chứa tiếng gốc tách ra: chạm vào vẫn mở tùy chỉnh nhạc. */
  expect(sound.length).toBeGreaterThan(0);
  await page.locator('[data-track="a1"] .clip').first().click();
  await expect(page.locator("#srcMake")).toBeVisible();
  await expect(page.locator("#songApply [data-apply]")).toBeVisible();
});
