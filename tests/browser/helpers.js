import { test as base, expect } from "@playwright/test";
import path from "node:path";
/* Mọi lỗi JavaScript trên trang đều làm bài thử thất bại. */
export const test = base.extend({ page: async ({ page }, use) => { const errors = []; page.on("pageerror", e => errors.push(e.message)); await use(page); expect(errors, "lỗi JavaScript trên trang").toEqual([]); } });
export { expect };
export const fixture = name => path.resolve("tests/fixtures", name); // clip-a 4s, clip-b 2s, clip-c 6s, audio 3s, sample 5s
export const clips = page => page.locator(".clip"), track = (page, id) => page.locator(`[data-track="${id}"] .clip`), toast = page => page.locator("#toast");
export const box = l => l.boundingBox(), centre = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
export const near = (value, target, slack = 0.08) => expect(Math.abs(value - target), `${value} ≈ ${target}`).toBeLessThan(slack);
export async function open(page, step = 2, width = 1180, height = 820) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  if (step !== 1) await page.locator(`[data-go="${step}"]`).click();
}
export async function importFiles(page, names) {
  await page.locator("#editorFiles").setInputFiles(names.map(fixture));
  await expect(clips(page)).toHaveCount(names.length);
}
export const pane = (page, name) => page.locator(`[data-pane="${name}"]`).click();
export const setRange = (page, id, value) => page.locator(id).evaluate((e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, value);
export const picture = page => page.locator("#editorCanvas").evaluate(c => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 400) { for (let k = 0; k < 3; k++) s[k] += d[i + k]; n++; } return s.map(v => v / n); });
export const light = async page => (await picture(page)).reduce((a, b) => a + b) / 3;
export const saved = page => page.evaluate(() => new Promise(r => { const q = indexedDB.open("liscine-editor-v1"); q.onsuccess = () => { const g = q.result.transaction("projects").objectStore("projects").get("latest"); g.onsuccess = () => r(g.result); }; }));
export async function pick(page, trigger, files) { const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator(trigger).click()]); await chooser.setFiles(files); }
export const photo = async (page, name, hue) => ({ name, mimeType: "image/jpeg", buffer: Buffer.from((await page.evaluate(h => { const c = document.createElement("canvas"); c.width = 640; c.height = 420; const x = c.getContext("2d"); x.fillStyle = `hsl(${h} 50% 45%)`; x.fillRect(0, 0, 640, 420); x.fillStyle = "#fea"; x.fillRect(380, 60, 170, 160); x.fillStyle = "#321"; x.fillRect(40, 210, 240, 180); return c.toDataURL("image/jpeg"); }, hue)).split(",")[1], "base64") });
export const GEMINI = "https://generativelanguage.googleapis.com/**", CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
export async function mockAi(page, answer) {
  const sent = [];
  await page.route(GEMINI, async route => {
    const q = route.request();
    if (q.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (q.method() === "GET") return route.fulfill({ status: 200, headers: CORS, json: { name: "ok" } });
    sent.push({ headers: q.headers(), body: q.postDataJSON(), url: q.url() });
    const data = answer(sent.at(-1).body.contents[0].parts[0].text, sent.length);
    return typeof data === "number" ? route.fulfill({ status: data, headers: CORS, json: { error: { message: "quota" } } }) : route.fulfill({ status: 200, headers: CORS, json: { candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }] } });
  });
  await page.locator("#aiOpen").click();
  await page.locator("#aiKey").fill("ma-thu-nghiem");
  await page.locator("#aiTest").click();
  await expect(page.locator("#aiState")).toContainText("Kết nối được");
  await page.locator("#aiDialog .go").click();
  return sent;
}
