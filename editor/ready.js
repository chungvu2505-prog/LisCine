/* Kiểm tra clip ngắn trước khi xuất: đo thật trên bản dựng, chấm điểm, sửa từng lỗi hoặc sửa hết. */
import { $, el, esc, toast } from "./ui.js";
import { MODES, modeOf } from "./modes.js";
import { normalize } from "./loudness.js";
import { auditViralReadiness, hookIdeas, outside, themeCheck } from "./viral.js";
import { textStyle } from "./text.js";
import { canTv } from "./tv.js";
const GLITTER = ["dust", "sparkle", "stars", "fireflies", "bokeh"];
export function initReady(api) {
  const { state, preview } = api, wish = () => state.viral || {}, texts = () => state.clips.filter(c => c.kind === "text" && c.text?.trim() && !api.getTrack(c.trackId)?.hidden);
  const filmEnd = () => api.sceneClips().reduce((m, c) => Math.max(m, c.start + c.duration), 0);
  const isHook = c => !c.cap && c.start <= 0.2 && c.duration >= 0.8, isCta = (c, end) => !c.cap && c.start + c.duration >= end - 0.35 && c.start > end * 0.5;
  const brandName = () => (wish().brand || "").trim(), ideas = () => hookIdeas($("projectName").value, brandName());
  const theme = () => themeCheck($("projectName").value, state.files.filter(f => api.isRaw(f)).flatMap(f => [...(f.labels || []), ...(f.ai?.see || [])]));
  function light() { const c = Object.assign(document.createElement("canvas"), { width: 32, height: 32 }), x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(preview.canvas, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return s / 1024; }
  /* Đo độ sáng một khung không có chữ. */
  async function lightAt(t) {
    const c = api.baseAt(t), was = state.playhead;
    if (!c) return null;
    /* Đưa vạch phát về đúng chỗ đang đo, để khung xem không kéo video đi nơi khác giữa chừng. */
    state.playhead = t;
    try {
      try { await preview.settle(c, t, 20000); } catch { return null; }
      preview.view.bare = preview.view.quiet = true;
      preview.draw(c, t, true);
      return light();
    } finally { preview.view.bare = preview.view.quiet = false; state.playhead = was; }
  }
  async function facts(signal) {
    const end = filmEnd(), first = api.sceneClips()[0], mode = modeOf(state.format) || MODES.short, off = !!api.musicOff?.(), mix = await api.mix(end, signal, true);
    let level = -Infinity;
    if (mix) { const l = Array.from({ length: mix.numberOfChannels }, (_, i) => mix.getChannelData(i)); level = normalize(l, mix.sampleRate, { target: mode.lufs, peak: mode.peak }).after; }
    /* Người dùng cố ý bỏ nhạc để gắn nhạc trend: không bắt lỗi thiếu tiếng, thiếu lớp âm thanh. */
    if (off) level = mode.lufs;
    /* Hạt sáng: gộp các quãng để không đếm hai lần. */
    const spans = state.clips.filter(c => c.kind === "scene" && GLITTER.includes(c.scene?.fx) && !api.getTrack(c.trackId)?.hidden).map(c => [Math.max(0, c.start), Math.min(end, c.start + c.duration)]).sort((a, b) => a[0] - b[0]);
    let cover = 0, at = 0; for (const [a, b] of spans) { cover += Math.max(0, b - Math.max(a, at)); at = Math.max(at, b); }
    const kinds = new Set(state.clips.filter(c => c.kind === "audio" && !c.muted && !api.getTrack(c.trackId)?.muted && !api.getTrack(c.trackId)?.hidden).map(c => c.sfx ? "sfx" : c.vo ? "vo" : "music"));
    if (state.clips.some(c => c.kind === "video" && !c.muted && !api.getTrack(c.trackId)?.muted)) kinds.add("live");
    return { light: await lightAt(0.02), fade: !!first && ((first.keys?.length && first.keys[0].t < 0.05 && first.keys[0].alpha < 0.5) || state.clips.some(c => c.kind === "fx" && c.fx?.type === "dip" && c.start < 0.1)), hook: texts().some(isHook), unsafe: state.format === "short" || state.aspect === "9:16" ? texts().filter(c => outside(preview.textBox(c))).length : 0, lufs: level, target: mode.lufs, silent: !Number.isFinite(level), tv: await canTv(), layers: off ? 2 : kinds.size, off, overlay: end ? cover / end : 0, cta: texts().some(c => isCta(c, end)), loop: !!wish().loop, theme: theme() };
  }
  const addText = (role, text, start, duration) => {
    const lane = api.laneFor("text", start, duration), c = { id: api.uid(), fileId: null, name: "Chữ", kind: "text", trackId: lane, start, duration, sourceIn: 0, sourceOut: duration, auto: true, ...textStyle(state.auto?.type || "marketing", role, text), role };
    if (role === "hook") c.position = "top";
    state.clips.push(c);
    return c;
  };
  const ctaText = () => [brandName(), (wish().cta || "Theo dõi để xem thêm").trim()].filter(Boolean).join("\n");
  /* Đặt hoặc đổi câu mở ngay trên phim. */
  function setHook(text) {
    const old = texts().find(isHook), end = filmEnd();
    state.viral = { ...wish(), title: text };
    if (!end) { api.markDirty(); return; }
    api.checkpoint();
    if (old) Object.assign(old, { text: textStyle(state.auto?.type || "marketing", "hook", text).text }); else addText("hook", text, 0, Math.min(2.3, end));
    api.recalcDuration(); api.refresh(); api.setPlayhead(Math.min(0.6, end / 2));
  }
  /* Cảnh sáng, đẹp nhất trong phim được đổi chỗ lên đầu; các cảnh vẫn nối liền nhau. */
  async function brightFirst() {
    const list = api.sceneClips(); let best = null;
    for (const c of list) { const v = await lightAt(c.start + Math.min(0.15, c.duration / 3)); if (v === null) continue; const s = (v < 60 ? 0 : 1) - Math.abs(v - 120) / 255; if (!best || s > best.s) best = { c, s, v }; }
    if (!best || best.v < 45 || best.c === list[0]) return false;
    const order = [best.c, ...list.filter(c => c !== best.c)]; let t = 0;
    for (const c of order) { c.start = t; t += c.duration; }
    best.c.transition = "none";
    return true;
  }
  const FIX = {
    fade: async () => { const c = api.sceneClips()[0]; if (c.keys) { c.keys = c.keys.map(k => ({ ...k, alpha: 1 })); if (c.keys.every(k => (k.zoom ?? 1) === 1 && !k.x && !k.y && !k.rot)) delete c.keys; } state.clips = state.clips.filter(x => !(x.kind === "fx" && x.fx?.type === "dip" && x.start < 0.1)); },
    dark: async () => { if (!await brightFirst()) throw new Error("Không có cảnh nào đủ sáng để mở đầu. Tăng sáng ở mục Màu hoặc quay thêm cảnh sáng."); },
    hook: async () => { const t = wish().title || ideas()[0]; if (!t) { $("projectName").focus(); throw new Error("Đặt tên dự án hoặc tên thương hiệu trước, để có chữ mở đúng nội dung."); } addText("hook", t, 0, Math.min(2.3, filmEnd())); },
    safe: async () => { for (const c of texts()) for (let k = 0; k < 8 && outside(preview.textBox(c)); k++) { c.free = false; c.size = Math.max(3.5, (c.size || 7) * 0.88); if (k > 3 && c.position === "top") c.position = "center"; } },
    lufs: async () => {},
    layers: async () => { await api.addAccents(); },
    overlay: async () => { const end = filmEnd(), list = state.clips.filter(c => c.kind === "scene" && GLITTER.includes(c.scene?.fx)), len = end * 0.28 / Math.max(1, list.length); list.forEach((c, i) => { delete c.whole; c.start = Math.min(end - len, end * 0.6 + i * len); c.duration = c.sourceOut = len; c.sourceIn = 0; }); },
    cta: async () => { const end = filmEnd(), d = Math.min(2.2, end * 0.3), late = texts().filter(c => c.start + c.duration > end - d && !c.cap && c.start < end - d); for (const c of late) c.duration = c.sourceOut = Math.max(0.5, end - d - c.start); addText("cta", ctaText(), end - d, d); },
    theme: async () => { $("exportDialog").close(); $("projectName").focus(); $("projectName").select(); }
  };
  let last = null;
  async function check(host) {
    let data = null;
    host.innerHTML = '<section class="ready"><p class="hint">Đang kiểm tra clip…</p></section>';
    const at = state.playhead, abort = new AbortController();
    try { data = await facts(abort.signal); } catch (e) { host.innerHTML = `<section class="ready"><p class="notice-inline">Chưa kiểm tra được: ${esc(e.message)}</p><button type="button" class="btn" id="readyAgain">Kiểm tra lại</button></section>`; $("readyAgain").addEventListener("click", () => check(host)); return null; }
    api.setPlayhead(at);
    last = auditViralReadiness(data);
    paint(host, last, data);
    return last;
  }
  function paint(host, r, data) {
    const can = r.list.filter(x => x.fix && x.id !== "theme");
    host.innerHTML = `<section class="ready" data-score="${r.score}"><div class="ready-head"><b class="mono">${r.score}</b><span>${r.score >= 90 ? "Sẵn sàng đăng" : r.score >= 70 ? "Gần xong" : "Nên sửa trước khi đăng"}</span>${can.length > 1 ? '<button type="button" class="go" id="readyAll">Sửa hết</button>' : ""}</div>
      ${r.list.length ? `<ul>${r.list.map(x => `<li class="${x.level}"><span>${esc(x.text)}</span>${x.fix ? `<button type="button" class="btn" data-fix="${x.id}">${esc(x.fix)}</button>` : ""}</li>`).join("")}</ul>` : ""}
      <p class="hint">${data.light === null ? "Chưa đọc được khung đầu nên chưa chấm độ sáng. " : ""}${data.off ? "Bản này xuất không có nhạc nền. " : data.silent ? "" : `Âm lượng sẽ xuất ở ${data.lufs.toFixed(1).replace(".", ",")} LUFS. `}${data.theme ? "" : "Chưa so được chủ đề vì chưa bật Gemini."}</p></section>`;
    const go = async ids => {
      const before = api.snap(); let said = "";
      for (const id of ids) try { await FIX[id](); } catch (e) { said = e.message; }
      if (ids[0] !== "theme") { api.checkpoint(before); api.recalcDuration(); api.refresh(); await check(host); }
      if (said) toast(said);
    };
    for (const b of host.querySelectorAll("[data-fix]")) b.addEventListener("click", () => go([b.dataset.fix]));
    $("readyAll")?.addEventListener("click", () => go(can.map(x => x.id)));
  }
  return { check, setHook, ideas, theme, ctaText, facts };
}
