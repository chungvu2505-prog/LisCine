import { test, expect } from "./helpers.js";
/* Claude giả: cơ sở dữ liệu trong bộ nhớ và Buffer giả, đủ để thử trọn đường duyệt. */
const fake = ({ channels, files, noFile, failPost }) => {
  const docs = {}, subs = [], calls = [];
  const emit = c => { for (const s of subs) if (s.c === c) s.fn({ docs: Object.entries(docs).filter(([k]) => k.startsWith(c + "/")).map(([k, v]) => ({ id: k.split("/")[1], data: () => v })) }); };
  const write = (p, v) => { docs[p] = v; emit(p.split("/")[0]); };
  const db = { collection: c => ({ onSnapshot: fn => { subs.push({ c, fn }); setTimeout(() => emit(c)); } }), doc: p => ({ set: async v => write(p, v), update: async v => write(p, { ...docs[p], ...v }) }) };
  const id = "a".repeat(24), mcp = { listTools: async () => ({ servers: [], fileArgs: files }), callTool: async (s, tool, input) => { calls.push({ tool, input }); if (tool === "list_channels") return { payload: channels }; if (tool === "upload_client_file") { if (noFile) throw { code: "tool_error", message: "x" }; return { payload: { id } }; } if (tool === "list_assets") return { payload: [{ id, status: "ready" }] }; if (tool === "create_post") { if (failPost === input.channelId) throw { code: "tool_error", message: "Kênh từ chối" }; return { payload: { id: "p-" + input.channelId } }; } if (tool === "list_posts") return { payload: { edges: [{ node: { text: "Bài cũ", metrics: [{ type: "views", value: 321 }] } }] } }; return { payload: { metrics: [{ type: "views", value: 4321 }], metricsUpdatedAt: null } }; } };
  docs["reports/r1"] = { title: "Sáng nay", lines: ["Quay cảnh chọn đá <b>nhé</b>"], createdAt: 5 };
  docs["posts/p1"] = { title: "Clip một", text: "Caption gốc", asset: "abc", size: 1000, status: "review", createdAt: 5 };
  docs["plans/w1"] = { title: "Tuần này", status: "review", createdAt: 4, clips: [{ title: "Đêm ở Miên", script: { hook: "Thành phố ngủ rồi", lines: ["a", "b", "c"], cta: "Còn bạn?" } }] };
  window.fakeClaude = { docs, calls };
  window.claude = { use: async n => ({ db, mcp, assets: {}, downloads: { save: async () => {} } })[n] || null };
};
const TWO = [{ id: "t1", service: "tiktok", name: "miengems" }, { id: "y1", service: "youtube", name: "Miên" }];
async function start(page, how) { await page.setViewportSize({ width: 390, height: 844 }); await page.addInitScript(fake, how); await page.route("**/_blob/**", r => r.fulfill({ body: "x", contentType: "video/mp4" })); await page.goto("/mien/index.html"); await expect(page.locator("body[data-cloud]")).toBeAttached(); await expect(page.locator("#hubCount")).toHaveText("2"); }
const post = page => page.evaluate(() => window.fakeClaude.docs["posts/p1"]), made = page => page.evaluate(() => window.fakeClaude.calls.filter(c => c.tool === "create_post").map(c => c.input));
test("Duyệt trên Miên Studio: báo cáo, kế hoạch, hẹn đăng, số liệu", async ({ page }) => {
  await start(page, { channels: TWO, files: true });
  await expect(page.locator(".brief")).toContainText("Quay cảnh chọn đá <b>nhé</b>");
  await page.locator('.brief [data-goto="hub"]').click();
  await page.locator("[data-plan]").click();
  await expect(page.locator("[data-plan]")).toHaveCount(0);
  expect(await made(page)).toHaveLength(0);
  await page.locator("#hubText").fill("Caption đã sửa");
  await page.locator("#hubRemind").check();
  await page.locator("#hubOk").click();
  await expect.poll(async () => (await post(page)).status).toBe("scheduled");
  const l = await made(page);
  expect(l.map(x => [x.channelId, x.text, x.schedulingType])).toEqual([["t1", "Caption đã sửa", "notification"], ["y1", "Caption đã sửa", "automatic"]]);
  await expect(page.locator("#hub")).toContainText("Đã hẹn giờ đăng");
  await page.locator('[data-tab="today"]').click();
  await expect(page.locator("#today h1")).toHaveText("Thành phố ngủ rồi");
  await page.locator('[data-tab="stats"]').click();
  await expect(page.locator("#stats")).toContainText("4.321");
  for (const t of ["today", "drop", "review", "hub", "stats"]) { await page.locator(`[data-tab="${t}"]`).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); }
});
test("Duyệt trên Miên Studio: chưa có kênh, chờ chuyển file, một kênh lỗi, gửi sửa", async ({ page, context }) => {
  await start(page, { channels: [], files: true });
  await page.locator('[data-tab="hub"]').click();
  await expect(page.locator("#hubOk")).toBeDisabled();
  await expect(page.locator("#hub .warn")).toContainText("chưa có kênh");
  await page.locator("#hub article details summary").first().click();
  await page.locator("#hubNote").fill("Đổi câu mở");
  await page.locator("#hubFix").click();
  await expect.poll(async () => (await post(page)).status).toBe("changes");
  const b = await context.newPage();
  await start(b, { channels: TWO, files: true, noFile: true });
  await b.locator('[data-tab="hub"]').click(); await b.locator("#hubOk").click();
  await expect.poll(async () => (await post(b)).status).toBe("waiting");
  expect(await made(b)).toHaveLength(0);
  const c = await context.newPage();
  await start(c, { channels: TWO, files: true, failPost: "y1" });
  await c.locator('[data-tab="hub"]').click(); await c.locator("#hubOk").click();
  await expect.poll(async () => (await post(c)).status).toBe("check");
  expect((await post(c)).sentTo).toEqual({ t1: "p-t1" });
  await expect(c.locator("#hub")).toContainText("Kênh từ chối");
});
