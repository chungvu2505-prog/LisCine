/* Nút đổi chế độ ở đầu thẻ Tự dựng: Clip ngắn Viral, hoặc Dựng chuyên nghiệp (Điện ảnh, YouTube dài). */
import { $, el, esc, optionList, toast } from "./ui.js";
import { MODES, modeOf } from "./modes.js";
const KEEP = "liscine-format";
export function initModes(api) {
  const { state } = api, host = el('<section class="formats" id="formatBox"></section>'), pill = $("formatPill");
  $("autoControls").prepend(host);
  let guide = false, pro = false;
  const set = patch => { state.viral = { ...state.viral, ...patch }; api.markDirty(); };
  function choose(id) {
    const m = modeOf(id);
    api.checkpoint();
    state.format = id;
    try { localStorage.setItem(KEEP, id); } catch {}
    api.setAspect(m.aspects.includes(state.aspect) ? state.aspect : m.aspect);
    api.presetExport({ size: "1080", fps: m.fps, quality: "normal", codec: "avc", box: "mp4" });
    $("autoLength").value = m.length;
    state.viral = { ...state.viral, len: m.length };
    if ((state.auto?.mode || "sample") !== "story" && !api.sampleFile()) document.querySelector('[data-mode="story"]').click();
    api.markDirty();
    api.paint();
    render();
    toast(`${m.name}: ${state.aspect}, ${m.fps} khung hình, ${m.lufs} LUFS. Bấm nút dựng để áp dụng.`);
    const tall = state.files.filter(f => api.isRaw(f) && f.width).every(f => f.height > f.width);
    if (m.group === "pro" && tall && state.files.some(f => api.isRaw(f) && f.width)) api.notify("Tư liệu quay dọc nên khi vào khung ngang sẽ bị cắt nhiều. Muốn giữ trọn hình, chọn Clip ngắn hoặc đổi tỷ lệ ở dưới khung xem.");
  }
  let shown = false;
  function render() {
    if (!shown && state.viral?.len) { shown = true; $("autoLength").value = state.viral.len; }
    const id = state.format || "", m = modeOf(id), v = state.viral || {}, ideas = id === "short" ? api.ready.ideas() : [], theme = id === "short" ? api.ready.theme() : null, open = m ? m.group === "pro" : pro;
    pill.textContent = m ? m.name : "Chọn chế độ";
    if (host.contains(document.activeElement) && document.activeElement.tagName === "INPUT") return;
    host.innerHTML = `<div class="format-main" role="group" aria-label="Chế độ dựng"><button type="button" data-format="short" aria-pressed="${id === "short"}"><b>Clip ngắn Viral</b><small>TikTok, Reels, Shorts</small></button><button type="button" id="formatPro" aria-pressed="${open}"><b>Dựng chuyên nghiệp</b><small>Phim, TVC, YouTube</small></button></div>
      ${open ? `<div class="seg format-sub" role="group" aria-label="Nhánh chuyên nghiệp">${["cinema", "long"].map(k => `<button type="button" data-format="${k}" aria-pressed="${id === k}">${esc(MODES[k].name)}</button>`).join("")}</div>` : ""}
      ${m ? `<p class="hint">${state.aspect} · ${m.fps} fps · ${m.shot.map(x => String(x).replace(".", ",")).join("–")}s mỗi cảnh · ${m.lufs} LUFS</p>` : ""}
      ${id === "short" ? `<div class="seg" id="viralLength" role="group" aria-label="Thời lượng">${["15", "30", "60"].map(s => `<button type="button" data-len="${s}" aria-pressed="${$("autoLength").value === s}">${s}s</button>`).join("")}</div>
        <div class="two"><label class="field"><span>Thương hiệu</span><input type="text" id="viralBrand" maxlength="40" value="${esc(v.brand || "")}" placeholder="Tên shop, kênh"></label><label class="field"><span>Kêu gọi cuối clip</span><input type="text" id="viralCta" maxlength="50" value="${esc(v.cta || "")}" placeholder="Theo dõi để xem thêm"></label></div>
        <p class="label">Chữ mở đầu, chạm để dùng</p><div class="quick" id="viralIdeas">${(state.auto?.hooks?.length ? state.auto.hooks : ideas).map(t => `<button type="button" class="chip" data-idea="${esc(t)}" aria-pressed="${v.title === t}">${esc(t)}</button>`).join("") || '<span class="hint">Đặt tên dự án hoặc thương hiệu để có gợi ý.</span>'}</div>
        <label class="check"><input type="checkbox" id="viralLoop"${v.loop ? " checked" : ""}><span>Nối vòng: cảnh cuối êm về cảnh đầu</span></label><label class="check"><input type="checkbox" id="viralGuide"${guide ? " checked" : ""}><span>Hiện vùng an toàn trên khung xem</span></label>
        ${theme && !theme.ok ? `<p class="notice-inline" id="viralTheme" role="alert">Tên dự án nói “${esc(theme.missing.join("”, “"))}” nhưng chưa thấy cảnh nào như vậy. Thêm cảnh hoặc đổi tên và chữ mở.</p>` : ""}` : ""}
      ${id === "cinema" ? `<label class="field"><span>Khung hình</span><select id="cinemaAspect">${optionList({ "16:9": "16:9", "2.39:1": "2.39:1, màn ảnh rộng" }, state.aspect)}</select></label>` : ""}
      ${id === "long" ? `<div class="two"><label class="field"><span>Tên hiện ở góc</span><input type="text" id="lowerName" maxlength="40" value="${esc(v.person || "")}" placeholder="Tên người, sản phẩm"></label><label class="field"><span>Dòng thông tin</span><input type="text" id="lowerInfo" maxlength="60" value="${esc(v.info || "")}" placeholder="Vai trò, giá trị chính"></label></div>` : ""}
      ${m ? `<button type="button" class="btn wide" id="voiceOpen">Giọng đọc${state.clips.some(c => c.vo) ? ": đã có" : ", phụ đề"}</button>` : ""}`;
    $("editorPreviewFrame").classList.toggle("safe-guide", guide && id === "short");
    for (const b of host.querySelectorAll("[data-format]")) b.addEventListener("click", () => choose(b.dataset.format));
    $("formatPro").addEventListener("click", () => { if (m?.group === "pro") return; pro = !pro; if (id) choose("cinema"); else render(); });
    for (const b of host.querySelectorAll("[data-len]")) b.addEventListener("click", () => { $("autoLength").value = b.dataset.len; set({ len: b.dataset.len }); render(); });
    for (const [k, key] of [["viralBrand", "brand"], ["viralCta", "cta"], ["lowerName", "person"], ["lowerInfo", "info"]]) $(k)?.addEventListener("change", e => { set({ [key]: e.target.value.trim() }); setTimeout(render); });
    for (const b of host.querySelectorAll("[data-idea]")) b.addEventListener("click", () => { api.ready.setHook(b.dataset.idea); render(); });
    $("viralLoop")?.addEventListener("change", e => set({ loop: e.target.checked }));
    $("viralGuide")?.addEventListener("change", e => { guide = e.target.checked; render(); });
    $("cinemaAspect")?.addEventListener("change", e => { api.checkpoint(); api.setAspect(e.target.value); api.paint(); render(); });
    $("voiceOpen")?.addEventListener("click", () => api.focusLayer("o1"));
  }
  pill.addEventListener("click", () => { document.querySelector('[data-pane="auto"]').click(); document.body.classList.add("open-right"); $("autoControls").scrollTop = 0; });
  $("projectName").addEventListener("change", render);
  $("autoLength").addEventListener("change", render);
  return { render, choose };
}
export const lastFormat = () => { try { const v = localStorage.getItem(KEEP); return modeOf(v) ? v : ""; } catch { return ""; } };
