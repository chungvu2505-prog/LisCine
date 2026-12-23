import { test, expect } from "@playwright/test";
import path from "node:path";\nimport { mkdir } from "node:fs/promises";
const fixture=(name)=>path.resolve("tests/fixtures",name);
async function openEditor(page,width=1180,height=820){
  await page.setViewportSize({width,height});
  await page.goto("/");
  await page.locator("#panel-edit").evaluate(el=>{el.hidden=false;document.body.classList.add("editor-mode")});
  await expect(page.locator("#editorTimelineScroll")).toBeVisible();
}
test("nhập video thật, cắt đầu/cuối, hoàn tác và làm lại",async({page})=>{
  await openEditor(page);
  await page.locator("#editorFiles").setInputFiles([fixture("clip-a.webm")]);
  await expect(page.locator(".editor-clip")).toHaveCount(1);
  const clip=page.locator(".editor-clip").first();
  const before=await clip.evaluate(el=>el.style.width);
  const box=await clip.locator(".editor-trim-handle.right").boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
  await page.mouse.down();await page.mouse.move(box.x-25,box.y+box.height/2,{steps:5});await page.mouse.up();
  await expect.poll(()=>clip.evaluate(el=>el.style.width)).not.toBe(before);
  const trimmed=await clip.evaluate(el=>el.style.width);
  await page.locator("#editorUndo").click();
  await expect.poll(()=>page.locator(".editor-clip").first().evaluate(el=>el.style.width)).toBe(before);
  await page.locator("#editorRedo").click();
  await expect.poll(()=>page.locator(".editor-clip").first().evaluate(el=>el.style.width)).toBe(trimmed);
});
test("phát nối tiếp hai video có âm thanh cùng một lớp âm thanh độc lập",async({page})=>{
  await openEditor(page);
  await page.locator("#editorFiles").setInputFiles([fixture("clip-a.webm"),fixture("clip-b.webm"),fixture("audio.webm")]);
  await expect(page.locator(".editor-clip")).toHaveCount(3);
  await page.locator("#editorPlayButton").click();
  await expect.poll(()=>page.locator("audio[data-editor-audio]").count()).toBe(1);
  await expect.poll(()=>page.locator("audio[data-editor-audio]").evaluate(el=>!el.paused)).toBe(true);
  await expect.poll(()=>page.locator("#editorPlayheadTime").textContent(),{timeout:7000}).not.toBe("00:00:00:00");
  await expect.poll(()=>page.locator("#editorPlayheadTime").textContent(),{timeout:7000}).toMatch(/00:00:0[2-9]/);
  await expect(page.locator("#editorVideo")).toBeVisible();
  await page.locator("#editorPlayButton").click();
});
test("lưu và mở lại dự án từ IndexedDB mà không chọn lại tệp video",async({page})=>{
  await openEditor(page);
  await page.locator("#editorFiles").setInputFiles([fixture("clip-a.webm"),fixture("audio.webm")]);
  await expect(page.locator(".editor-clip")).toHaveCount(2);
  await page.locator("#editorSaveProject").click();
  await expect(page.locator(".editor-save-state")).toContainText("Đã lưu");
  await page.reload();
  await openEditor(page);
  await page.locator("#editorOpenProject").click();
  await expect(page.locator(".editor-clip")).toHaveCount(2);
  await expect(page.locator("#editorMediaList")).toContainText("clip-a.webm");
  await expect(page.locator("#editorMediaList")).toContainText("audio.webm");
});
test("bố cục ngang và iPad dọc, tên lớp không bị cắt, ngăn thư viện mở/đóng",async({page})=>{
  await openEditor(page,1180,820);
  await page.screenshot({path:"test-results/liscine-1180x820.png",fullPage:false});
  await page.setViewportSize({width:820,height:1180});
  await expect(page.locator(".editor-topbar")).toBeVisible();
  await expect(page.locator(".editor-preview")).toBeVisible();
  await expect(page.locator(".editor-timeline")).toBeVisible();
  const name=page.locator(".editor-track-name").first();
  await expect(name).toBeVisible();
  const overflow=await name.evaluate(el=>el.scrollWidth>el.clientWidth);
  expect(overflow).toBe(false);
  await page.locator("#editorDrawerMedia").click();
  await expect(page.locator("#editorMedia")).toHaveClass(/drawer-open/);
  await page.locator("#editorDrawerMedia").click();
  await expect(page.locator("#editorMedia")).not.toHaveClass(/drawer-open/);
  await page.screenshot({path:"test-results/liscine-820x1180.png",fullPage:false});
});
