/* Màn hình xem trước vẽ trên canvas: ghép video, ảnh, chuyển cảnh và chữ. */
import { transitionLength } from "./plan.js";
import { sourceOffset, rateAt } from "./ramp.js";
import { fontOf } from "./text.js";
import { createColorEngine } from "./glcolor.js";
export const ASPECTS = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [960, 960], "4:5": [864, 1080] };
export const nearestAspect = (w, h) => Object.keys(ASPECTS).reduce((a, b) => { const d = k => Math.abs(Math.log(ASPECTS[k][0] / ASPECTS[k][1] / (w / h))); return d(b) < d(a) ? b : a; });
const ease = q => 1 - (1 - q) ** 3;

export function createPreview({ canvas, holder, state, getFile, getUrl, getTrack, onReady, lutOf, beatAt }) {
  const layer = document.createElement("canvas"), snap = document.createElement("canvas"), images = new Map();
  const out = canvas.getContext("2d"), ctx = layer.getContext("2d"), sx = snap.getContext("2d");
  let active = null, clock = 0, shown = null, snapFor = null, scale = 1, aspect = "16:9";
  /* before: vị trí vạch Trước/Sau (0–1); null là tắt. raw: xem bản chưa chỉnh màu. */
  const engine = createColorEngine(), view = { before: null, raw: false };
  const pool = Array.from({ length: 3 }, () => {
    const el = document.createElement("video"), e = { el, fileId: null, clipId: null, pending: null, used: 0, primed: false };
    Object.assign(el, { playsInline: true, preload: "auto", muted: true });
    el.setAttribute("webkit-playsinline", "");
    el.className = "editor-source";
    holder.append(el);
    const settle = () => { if (e.pending !== null) seek(e, e.pending); else if (e === active) onReady(); };
    for (const type of ["loadedmetadata", "loadeddata", "seeked"]) el.addEventListener(type, settle);
    return e;
  });
  function seek(e, t) {
    /* Safari chậm khi tua dồn dập: chỉ giữ yêu cầu mới nhất. */
    if (e.el.readyState < 1 || e.el.seeking) { e.pending = t; return; }
    e.pending = null;
    e.el.currentTime = Math.max(0.001, t);
    if (e.el.requestVideoFrameCallback && e.el.paused) e.el.requestVideoFrameCallback(() => { if (e === active && e.el.paused) onReady(); });
  }
  const ready = e => e.pending === null && !e.el.seeking && e.el.readyState >= 2;
  function assign(e, c, target) {
    e.clipId = c.id;
    e.used = ++clock;
    if (e.fileId === c.fileId) return;
    e.fileId = c.fileId;
    e.pending = target;
    e.el.src = getUrl(getFile(c.fileId));
    e.el.load();
  }
  const near = (e, c, target) => e && e.fileId === c.fileId && e.pending === null && Math.abs(e.el.currentTime - target) < 0.2;
  function free(c, keep) {
    const list = pool.filter(e => !keep.includes(e)).sort((a, b) => a.used - b.used);
    return list.find(e => e.fileId === c.fileId) || list[0];
  }
  /* Đưa đúng nguồn vào vị trí t; trả về true khi có thể vẽ ngay. */
  function show(c, t, playing) {
    if (c?.kind !== "video") { active?.el.pause(); active = null; return c?.kind === "image" ? imageReady(c) : true; }
    const rate = Math.max(0.1, Math.round(rateAt(c, t - c.start) * 20) / 20), target = c.sourceIn + sourceOffset(c, t - c.start);
    let e = pool.find(x => x.clipId === c.id && x.fileId === c.fileId);
    if (!e) {
      e = near(active, c, target) || !playing && active?.fileId === c.fileId ? active : free(c, playing && active ? [active] : []);
      assign(e, c, target);
    }
    e.used = ++clock;
    if (active !== e) { if (active) { active.el.pause(); delete active.el.dataset.active; } active = e; e.el.dataset.active = ""; }
    if (e.el.playbackRate !== rate) { e.el.preservesPitch = false; e.el.playbackRate = rate; }
    e.el.muted = !!(getTrack(c.trackId)?.muted || c.muted);
    if (!ready(e)) { if (!playing) e.pending = target; return false; }
    if (Math.abs(e.el.currentTime - target) > (playing ? 0.35 * Math.max(1, rate) : 0.02) && !(playing && e.el.ended)) { seek(e, target); return false; }
    return true;
  }
  /* Nạp và tua sẵn các cảnh kế tiếp để cắt nhanh không bị khựng. */
  function preload(next) {
    const keep = [active, ...pool.filter(e => next.some(c => c.id === e.clipId))].filter(Boolean);
    for (const c of next) {
      if (c.kind !== "video" || pool.some(e => e.clipId === c.id)) continue;
      const e = free(c, keep);
      if (!e) return;
      e.el.pause();
      assign(e, c, c.sourceIn);
      if (e.pending === null && Math.abs(e.el.currentTime - c.sourceIn) > 0.02) seek(e, c.sourceIn);
      keep.push(e);
    }
  }
  function image(c) {
    let img = images.get(c.fileId);
    if (!img) { img = new Image(); img.onload = onReady; img.src = getUrl(getFile(c.fileId)); images.set(c.fileId, img); }
    return img;
  }
  const imageReady = c => { const i = image(c); return i.complete && i.naturalWidth > 0; };

  function motion(c, t) {
    const type = c.fx?.type || "none", a = (c.fx?.amount ?? 50) / 100, q = (t - c.start) / c.duration, beat = Math.exp(-7 * beatAt(t));
    if (type === "zoom") return { zoom: 1 + 0.24 * a * q };
    if (type === "out") return { zoom: 1 + 0.24 * a * (1 - q) };
    if (type === "pulse") return { zoom: 1 + 0.16 * a * beat };
    if (type === "shake") return { zoom: 1 + 0.06 * a, x: 0.022 * a * Math.sin(t * 31) * Math.cos(t * 13), y: 0.022 * a * Math.sin(t * 27 + 1) };
    if (type === "rgb") return { zoom: 1, shift: 0.03 * a * (0.35 + 0.65 * beat) };
    if (type === "grain") return { zoom: 1, grain: 0.32 * a, seed: Math.floor(t * 24) % 97 };
    return { zoom: 1 };
  }
  function fit(target, source, w, h, c, t, zoom = 1, dx = 0) {
    const W = canvas.width, H = canvas.height, m = motion(c, t), k = (c.fit === "cover" ? Math.max : Math.min)(W / w, H / h) * zoom * m.zoom;
    const at = [(W - w * k) / 2 + dx + (m.x || 0) * W, (H - h * k) / 2 + (m.y || 0) * H, w * k, h * k], lut = view.raw ? null : lutOf(c);
    const split = view.before !== null && lut;
    if (split) target.drawImage(engine.render(source, w, h, null, m), ...at);
    target.save();
    if (split) { target.beginPath(); target.rect(W * view.before, 0, W, H); target.clip(); }
    target.drawImage(engine.render(source, w, h, lut, m), ...at);
    target.restore();
  }
  function draw(c, t, playing) {
    const W = canvas.width, H = canvas.height;
    if (c && (c.id !== shown)) {
      if (playing && shown && c.transition && c.transition !== "none") { sx.drawImage(layer, 0, 0); snapFor = c.id; } else snapFor = null;
    }
    shown = c?.id || null;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    if (c) {
      const source = c.kind === "image" ? image(c) : active.el, w = c.kind === "image" ? source.naturalWidth : source.videoWidth, h = c.kind === "image" ? source.naturalHeight : source.videoHeight;
      const type = c.transition || "none", len = transitionLength(type, c.duration), q = len ? Math.min(1, (t - c.start) / len) : 1, old = snapFor === c.id;
      if (q >= 1) fit(ctx, source, w, h, c, t);
      else if (type === "zoom") {
        fit(ctx, source, w, h, c, t, 1 + 0.35 * (1 - ease(q)));
        if (old && q < 0.4) { ctx.globalAlpha = 1 - q / 0.4; const s = 1 + q * 0.8; ctx.drawImage(snap, (W - W * s) / 2, (H - H * s) / 2, W * s, H * s); ctx.globalAlpha = 1; }
      } else if (type === "slide") {
        const shift = W * (1 - ease(q));
        fit(ctx, source, w, h, c, t, 1, shift);
        ctx.fillRect(shift - W, 0, W, H);
        if (old) ctx.drawImage(snap, shift - W, 0);
      } else {
        fit(ctx, source, w, h, c, t);
        const alpha = 1 - q;
        if (type === "dissolve" && old) { ctx.globalAlpha = alpha; ctx.drawImage(snap, 0, 0); ctx.globalAlpha = 1; }
        if (type === "flash") { ctx.fillStyle = `rgba(255,255,255,${alpha})`; ctx.fillRect(0, 0, W, H); }
        if (type === "black") { ctx.fillStyle = `rgba(0,0,0,${alpha})`; ctx.fillRect(0, 0, W, H); }
      }
      const end = c.start + c.duration, next = state.clips.find(n => n.trackId === c.trackId && n.transition === "black" && Math.abs(n.start - end) < 0.02);
      if (next) { const span = Math.min(0.25, c.duration * 0.25), a = 1 - (end - t) / span; if (a > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`; ctx.fillRect(0, 0, W, H); } }
    }
    out.drawImage(layer, 0, 0);
    for (const text of state.clips) if (text.kind === "text" && t >= text.start && t < text.start + text.duration && !getTrack(text.trackId)?.hidden) drawText(text, t);
  }
  const asked = new Set();
  function drawText(c, t) {
    const W = canvas.width, H = canvas.height, size = (c.size || 7) / 100 * Math.min(W, H), anim = c.anim || "pop", since = t - c.start, left = c.start + c.duration - t, lines = [];
    const q = anim === "none" ? 1 : Math.max(0, Math.min(1, since / (anim === "fade" ? 0.55 : 0.28), left / 0.25)), font = fontOf(c, size), upper = c.text.length > 3 && c.text === c.text.toLocaleUpperCase("vi");
    if (!asked.has(font + c.text) && !document.fonts.check(font, c.text)) { asked.add(font + c.text); document.fonts.load(font, c.text).then(onReady, () => {}); }
    out.save();
    out.font = font;
    if ("letterSpacing" in out) out.letterSpacing = c.font === "film" ? size * (upper ? 0.14 : 0.04) + "px" : "0px";
    /* Gõ từng chữ: ngắt dòng theo cả câu trước, để chữ không nhảy khi đang gõ. */
    let typed = anim === "type" ? Math.ceil(c.text.length * Math.min(1, since / Math.min(c.duration * 0.6, c.text.length * 0.055))) : Infinity;
    for (const row of String(c.text).split("\n")) {
      let line = "";
      for (const word of row.split(" ")) { const next = line ? line + " " + word : word; if (line && out.measureText(next).width > W * 0.86) { lines.push(line); line = word; } else line = next; }
      lines.push(line);
    }
    const lh = size * 1.28, top = { top: H * 0.12, center: (H - lh * lines.length) / 2, bottom: H * 0.88 - lh * lines.length }[c.position || "bottom"];
    out.globalAlpha = Math.min(1, q * 1.4);
    out.textAlign = "center";
    out.textBaseline = "middle";
    out.translate(W / 2, top + lh * lines.length / 2 + (anim === "slide" ? (1 - ease(q)) * size * 1.2 : 0));
    if (anim === "pop") { const s = 0.82 + 0.18 * ease(q) + 0.05 * Math.sin(Math.min(1, q) * Math.PI); out.scale(s, s); }
    lines.forEach((full, i) => {
      const y = (i - (lines.length - 1) / 2) * lh, line = full.slice(0, Math.max(0, typed));
      typed -= full.length + 1;
      if (!line) return;
      if (c.look === "box") { const w = out.measureText(full).width + size * 0.7; out.fillStyle = "#0e0f12c8"; out.fillRect(-w / 2, y - lh / 2, w, lh + 1); }
      else if (c.look === "outline") { out.lineJoin = "round"; out.lineWidth = size * 0.16; out.strokeStyle = "#0e0f12"; out.strokeText(line, 0, y); }
      else { out.shadowColor = "#0e0f12d0"; out.shadowBlur = size * 0.3; }
      out.fillStyle = c.color || "#ffffff";
      out.fillText(line, 0, y);
      out.shadowBlur = 0;
    });
    out.restore();
  }
  function setAspect(name, by = 1) {
    aspect = name; scale = by;
    const [w, h] = (ASPECTS[name] || ASPECTS["16:9"]).map(v => Math.round(v * by / 2) * 2);
    if (layer.width === w && layer.height === h) return;
    for (const c of [canvas, layer, snap]) { c.width = w; c.height = h; }
    canvas.parentElement.style.setProperty("--ratio", w / h);
    shown = snapFor = null;
  }
  return {
    show, draw, preload, setAspect, view, engine, canvas, layer, active: () => active, scaleTo: by => setAspect(aspect, by),
    /* Chờ đúng khung hình tại t sẵn sàng, dùng khi xuất video hoặc lấy mẫu màu. */
    async settle(c, t, limit = 8000) {
      const until = performance.now() + limit;
      while (!show(c, t, false)) { if (performance.now() > until) throw new Error("Không đọc được khung hình của " + (c?.name || "cảnh")); await new Promise(r => setTimeout(r, 4)); }
    },
    jump() { shown = snapFor = null; },
    pause() { for (const e of pool) e.el.pause(); },
    /* Safari chỉ cho phát có tiếng với thẻ video đã được mở trong lúc người dùng chạm. */
    prime() {
      for (const e of pool) {
        if (e.primed || e === active) { e.primed = true; continue; }
        e.primed = true;
        if (!e.el.src) e.el.load();
        else e.el.play().then(() => { if (e !== active) e.el.pause(); }).catch(() => {});
      }
    },
    reset() { for (const e of pool) { e.el.removeAttribute("src"); e.el.load(); Object.assign(e, { fileId: null, clipId: null, pending: null }); } active = null; shown = snapFor = null; images.clear(); }
  };
}
