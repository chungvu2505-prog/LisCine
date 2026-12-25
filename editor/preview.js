/* Màn hình xem trước vẽ trên canvas: ghép video, ảnh, chuyển cảnh và chữ. */
import { transitionLength } from "./plan.js";
import { sourceOffset, rateAt } from "./ramp.js";
import { fontOf } from "./text.js";
import { poseAt, smooth } from "./motion.js";
import { stabAt } from "./stabilize.js";
import { createColorEngine } from "./glcolor.js";
import { createStage, isBehind, needsPerson, wraps } from "./scene3d.js";
import { isAdd } from "./vfx.js";
import { SAFE } from "./viral.js";
import { personCutter } from "./person.js";
export const ASPECTS = { "16:9": [1280, 720], "2.39:1": [1280, 536], "9:16": [720, 1280], "1:1": [960, 960], "4:5": [864, 1080] };
export const nearestAspect = (w, h) => Object.keys(ASPECTS).reduce((a, b) => { const d = k => Math.abs(Math.log(ASPECTS[k][0] / ASPECTS[k][1] / (w / h))); return d(b) < d(a) ? b : a; });
const ease = q => 1 - (1 - q) ** 3;

export function createPreview({ canvas, holder, state, getFile, getUrl, getTrack, onReady, lutOf, beatAt, overlaysAt = () => [], safeOf = () => false }) {
  const layer = document.createElement("canvas"), snap = document.createElement("canvas"), below = document.createElement("canvas"), above = document.createElement("canvas"), tiny = document.createElement("canvas"), images = new Map();
  const out = canvas.getContext("2d"), ctx = layer.getContext("2d"), sx = snap.getContext("2d"), bx = below.getContext("2d"), ax = above.getContext("2d"), tx = tiny.getContext("2d");
  let active = null, under = null, clock = 0, shown = null, snapFor = null, scale = 1, aspect = "16:9";
  /* before: vị trí vạch Trước/Sau (0–1); null là tắt. raw: xem bản chưa chỉnh màu. */
  const engine = createColorEngine(), view = { before: null, raw: false, bare: false, quiet: false }, feed = new Map();
  const make = () => {
    const el = document.createElement("video"), e = { el, fileId: null, clipId: null, pending: null, used: 0, primed: false };
    Object.assign(el, { playsInline: true, preload: "auto", muted: true });
    el.setAttribute("webkit-playsinline", "");
    el.className = "editor-source";
    holder.append(el);
    const settle = () => { if (e.pending !== null) seek(e, e.pending); else if (e === active || e === under || over.includes(e)) onReady(); };
    for (const type of ["loadedmetadata", "loadeddata", "seeked"]) el.addEventListener(type, settle);
    /* Giờ đúng của khung đang hiện, để phép ổn định khớp từng khung. */
    if (el.requestVideoFrameCallback) { const mark = (_, m) => { e.at = m.mediaTime; el.requestVideoFrameCallback(mark); }; el.requestVideoFrameCallback(mark); }
    return e;
  };
  /* over: nguồn riêng cho hình phủ, tối đa ba hình phủ cùng lúc khi xem trước. */
  const pool = Array.from({ length: 4 }, make), over = Array.from({ length: 3 }, make);
  function seek(e, t) {
    /* Safari chậm khi tua dồn dập: chỉ giữ yêu cầu mới nhất. */
    if (e.el.readyState < 1 || e.el.seeking) { e.pending = t; return; }
    e.pending = null;
    e.el.currentTime = Math.max(0.001, t);
    if (e.el.requestVideoFrameCallback && e.el.paused) e.el.requestVideoFrameCallback(() => { if ((e === active || e === under || over.includes(e)) && e.el.paused) onReady(); });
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
  /* Cảnh đang ra: vẫn chạy tiếp phía dưới trong lúc chuyển cảnh, thay vì đứng hình. */
  function leaving(c, t) {
    if (!c?.transition || c.transition === "none" || c.transition === "black") return null;
    if (t >= c.start + transitionLength(c.transition, c.duration)) return null;
    return state.clips.find(p => p.trackId === c.trackId && p !== c && (p.kind === "video" || p.kind === "image") && Math.abs(p.start + p.duration - c.start) < 0.03) || null;
  }
  function sourceAt(c, t) {
    const u = t - c.start, over = Math.max(0, u - c.duration), at = c.sourceIn + sourceOffset(c, Math.min(u, c.duration)) + over * rateAt(c, c.duration), long = getFile(c.fileId)?.duration;
    return long ? Math.min(at, long - 0.05) : at;
  }
  /* Giữ cảnh cũ chạy tiếp; trả về true khi đã có hình để vẽ. */
  function hold(p, t, playing) {
    under = null;
    if (!p) return true;
    if (p.kind === "image") return imageReady(p);
    const target = sourceAt(p, t);
    let e = pool.find(x => x !== active && x.clipId === p.id && x.fileId === p.fileId);
    if (!e) { if (playing) return true; e = free(p, [active]); assign(e, p, target); }
    under = e;
    e.used = ++clock;
    e.el.muted = true;
    if (playing) { if (e.el.paused && !e.el.ended && target < (getFile(p.fileId)?.duration || 1e9) - 0.06) e.el.play().catch(() => {}); return true; }
    if (!e.el.paused) e.el.pause();
    if (!ready(e)) { e.pending = target; return false; }
    if (Math.abs(e.el.currentTime - target) > 0.02) { seek(e, target); return false; }
    return true;
  }
  function showOver(t, playing) {
    const list = overlaysAt(t), now = new Set(list.map(o => o.id));
    let ok = true;
    for (const e of over) if (!now.has(e.clipId) && !e.el.paused) e.el.pause();
    for (const o of list) {
      if (o.kind === "image") { ok = imageReady(o) && ok; continue; }
      const target = sourceAt(o, t), rate = Math.max(0.1, Math.round(rateAt(o, t - o.start) * 20) / 20);
      let e = over.find(x => x.clipId === o.id && x.fileId === o.fileId);
      if (!e) { const idle = over.filter(x => !now.has(x.clipId)).sort((a, b) => a.used - b.used); e = idle.find(x => x.fileId === o.fileId) || idle[0]; if (!e) continue; assign(e, o, target); }
      e.used = ++clock;
      e.el.muted = !!(getTrack(o.trackId)?.muted || o.muted);
      e.el.volume = Math.max(0, Math.min(1, o.volume ?? 1));
      if (playing) {
        if (Math.abs(e.el.playbackRate - rate) > 0.004) { e.el.preservesPitch = false; e.el.playbackRate = rate; }
        if (e.el.paused && !e.el.ended) e.el.play().catch(() => {});
        if (ready(e) && Math.abs(e.el.currentTime - target) > 0.3 * Math.max(1, rate)) seek(e, target);
        continue;
      }
      if (!e.el.paused) e.el.pause();
      if (!ready(e)) { e.pending = target; ok = false; } else if (Math.abs(e.el.currentTime - target) > 0.02) { seek(e, target); ok = false; }
    }
    return ok;
  }
  /* Đưa đúng nguồn vào vị trí t; trả về true khi có thể vẽ ngay. */
  function show(c, t, playing) { const top = showOver(t, playing); return showBase(c, t, playing) && top; }
  function showBase(c, t, playing) {
    const old = leaving(c, t);
    if (c?.kind !== "video") { if (active && active.clipId !== old?.id) active.el.pause(); active = null; const ok = hold(old, t, playing); return (c?.kind === "image" ? imageReady(c) : true) && ok; }
    const rate = Math.max(0.1, Math.round(rateAt(c, t - c.start) * 20) / 20), target = c.sourceIn + sourceOffset(c, t - c.start);
    let e = pool.find(x => x.clipId === c.id && x.fileId === c.fileId);
    if (!e) {
      e = !old && (near(active, c, target) || !playing && active?.fileId === c.fileId) ? active : free(c, playing || old ? [active].filter(Boolean) : []);
      assign(e, c, target);
    }
    e.used = ++clock;
    if (active !== e) { if (active) { if (active.clipId !== old?.id) active.el.pause(); delete active.el.dataset.active; } active = e; e.el.dataset.active = ""; }
    for (const x of pool) if (x !== e && !x.el.paused && x.clipId !== old?.id && !x.rolling) x.el.pause();
    e.rolling = false;
    const quiet = !!(getTrack(c.trackId)?.muted || c.muted), gap = playing && ready(e) ? target - e.el.currentTime : 0, room = quiet ? 0.08 : 0.03;
    /* Lệch chút ít thì chỉnh nhẹ tốc độ để bắt kịp, không nhảy khung. */
    const pace = Math.max(0.1, rate * (1 + (Math.abs(gap) > 0.07 ? Math.round(clampTo(gap * 0.6, room) * 50) / 50 : 0)));
    if (Math.abs(e.el.playbackRate - pace) > 0.004) { e.el.preservesPitch = false; e.el.playbackRate = pace; }
    e.el.muted = quiet;
    e.el.volume = Math.max(0, Math.min(1, c.volume ?? 1));
    const settled = hold(old, t, playing);
    if (!ready(e)) { if (!playing) e.pending = target; return false; }
    if (Math.abs(e.el.currentTime - target) > (playing ? 0.45 * Math.max(1, rate) : 0.02) && !(playing && e.el.ended)) { seek(e, target); return false; }
    return settled;
  }
  const clampTo = (v, r) => Math.max(-r, Math.min(r, v));
  /* Nạp và tua sẵn các cảnh kế tiếp, cho chạy lấy đà trước nhát cắt để hình không khựng một nhịp khi đổi cảnh. */
  const LEAD = 0.2;
  function preload(next, t = null) {
    const keep = [active, under, ...pool.filter(e => next.some(c => c.id === e.clipId))].filter(Boolean);
    for (const c of next) {
      if (c.kind !== "video") continue;
      const rate = rateAt(c, 0), lead = Math.min(LEAD * rate, c.sourceIn), from = c.sourceIn - lead, had = pool.find(e => e.clipId === c.id);
      if (had) {
        if (t !== null && lead > 0.02 && !had.rolling && had !== active && ready(had) && c.start - t <= lead / rate && c.start - t > 0.02 && Math.abs(had.el.currentTime - from) < 0.08) { had.rolling = true; had.el.muted = true; had.el.playbackRate = Math.max(0.1, rate); had.el.play().catch(() => { had.rolling = false; }); }
        continue;
      }
      const e = free(c, keep);
      if (!e) return;
      e.el.pause();
      e.rolling = false;
      assign(e, c, from);
      if (e.pending === null && Math.abs(e.el.currentTime - from) > 0.02) seek(e, from);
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
    const type = c.fx?.type || "none", a = (c.fx?.amount ?? 50) / 100, q = Math.min(1, (t - c.start) / c.duration), p = beatAt(t), beat = p < 0.12 ? smooth(p / 0.12) : Math.exp(-4.5 * (p - 0.12));
    if (type === "zoom") return { zoom: 1 + 0.24 * a * q };
    if (type === "out") return { zoom: 1 + 0.24 * a * (1 - q) };
    if (type === "pulse") return { zoom: 1 + 0.16 * a * beat };
    if (type === "shake") return { zoom: 1 + 0.06 * a, x: 0.016 * a * (0.6 * Math.sin(t * 9.7) + 0.4 * Math.sin(t * 16.1 + 1)), y: 0.016 * a * (0.6 * Math.sin(t * 8.3 + 2) + 0.4 * Math.sin(t * 14.7)) };
    if (type === "rgb") return { zoom: 1, shift: 0.03 * a * (0.35 + 0.65 * beat) };
    if (type === "grain") return { zoom: 1, grain: 0.32 * a, seed: Math.floor(t * 24) % 97 };
    return { zoom: 1 };
  }
  const holderOf = c => active?.clipId === c.id ? active : under?.clipId === c.id ? under : over.find(e => e.clipId === c.id) || null;
  function fit(target, c, t, clear = 1) {
    const video = c.kind !== "image", fed = feed.get(c.id), source = fed || (video ? (holderOf(c)?.el || null) : image(c));
    if (!source) return false;
    const w = fed ? fed.width : video ? source.videoWidth : source.naturalWidth, h = fed ? fed.height : video ? source.videoHeight : source.naturalHeight;
    if (!w) return false;
    const W = canvas.width, H = canvas.height, m = motion(c, t), pose = poseAt(c, t - c.start), k = (c.fit === "cover" ? Math.max : Math.min)(W / w, H / h) * m.zoom * pose.zoom;
    /* Ổn định: dời khung ngược với tay rung. Cảnh hiện đủ hình thì cắt gọn theo đúng khung của nó. */
    const entry = holderOf(c), now = fed ? fed.at ?? sourceAt(c, t) : entry?.el && Math.abs((entry.at ?? -9) - entry.el.currentTime) < 0.12 ? entry.at : entry?.el?.currentTime, hold = c.stab && video ? stabAt(c, now) : null, side = Math.max(w, h) * k;
    const at = [-w * k / 2, -h * k / 2, w * k, h * k], lut = view.raw ? null : lutOf(c), split = view.before !== null && lut;
    const place = () => { target.translate(W / 2 + ((m.x || 0) + pose.x) * W, H / 2 + ((m.y || 0) + pose.y) * H); if (pose.rot) target.rotate(pose.rot * Math.PI / 180); target.globalAlpha = pose.alpha * clear; if (hold) { target.beginPath(); target.rect(...at); target.clip(); target.scale(hold.zoom, hold.zoom); target.translate(hold.x * side, hold.y * side); target.rotate(hold.r); target.scale(hold.k, hold.k); } };
    if (split) { target.save(); place(); target.drawImage(engine.render(source, w, h, null, m), ...at); target.restore(); }
    target.save();
    if (split) { target.beginPath(); target.rect(W * view.before, 0, W, H); target.clip(); }
    place();
    target.drawImage(engine.render(source, w, h, lut, m), ...at);
    target.restore();
    return true;
  }
  function plate(x, c, t) { x.globalAlpha = 1; x.fillStyle = "#000"; x.fillRect(0, 0, canvas.width, canvas.height); return fit(x, c, t); }
  /* Vẽ một ảnh nhiều lần lệch nhau chút ít để có vệt nhòe chuyển động như máy quay thật. */
  function smear(img, alpha, n, pose) {
    const W = canvas.width, H = canvas.height;
    for (let i = 0; i < n; i++) { const { zoom = 1, dx = 0 } = pose(n > 1 ? i / (n - 1) - 0.5 : 0); ctx.globalAlpha = alpha / (i + 1); ctx.drawImage(img, (W - W * zoom) / 2 + dx, (H - H * zoom) / 2, W * zoom, H * zoom); }
    ctx.globalAlpha = 1;
  }
  /* Làm nhòe bằng cách thu nhỏ rồi phóng lại, chạy được trên Safari (không có bộ lọc blur cho canvas). */
  function soften(x, amount) {
    if (amount < 0.02) return;
    const W = canvas.width, H = canvas.height, k = 1 + 22 * amount, w = Math.max(8, W / k), h = Math.max(8, H / k), cv = x.canvas;
    tiny.width = Math.ceil(W / 2); tiny.height = Math.ceil(H / 2);
    tx.imageSmoothingQuality = x.imageSmoothingQuality = "high";
    let from = cv, fw = W, fh = H;
    for (let s = 2; s < k; s *= 2) { const nw = W / s, nh = H / s; tx.globalCompositeOperation = "copy"; tx.drawImage(from, 0, 0, fw, fh, 0, 0, nw, nh); from = tiny; fw = nw; fh = nh; }
    tx.globalCompositeOperation = "copy";
    tx.drawImage(from, 0, 0, fw, fh, 0, 0, w, h);
    x.globalAlpha = 1;
    x.drawImage(tiny, 0.5, 0.5, Math.max(1, w - 1), Math.max(1, h - 1), 0, 0, W, H);
  }
  function blend(type, q, c, t, old) {
    const W = canvas.width, H = canvas.height, e = smooth(q), speed = 30 * q * q * (1 - q) * (1 - q) / 1.875;
    plate(ax, c, t);
    if (!old || !plate(bx, old, t)) { bx.globalAlpha = 1; if (snapFor === c.id) bx.drawImage(snap, 0, 0); else { bx.fillStyle = "#000"; bx.fillRect(0, 0, W, H); if (type !== "flash") return ctx.drawImage(above, 0, 0); } }
    if (type === "zoom") {
      const mix = smooth((q - 0.25) / 0.5);
      smear(below, 1, 5, s => ({ zoom: 1 + 0.55 * e + s * 0.12 * speed }));
      if (mix > 0) smear(above, mix, 5, s => ({ zoom: 1.32 - 0.32 * e + s * 0.1 * speed }));
    } else if (type === "slide" || type === "whip") {
      const go = type === "whip" ? smooth(e) : e, trail = (type === "whip" ? 0.16 : 0.045) * W * speed, n = type === "whip" ? 9 : 5;
      smear(below, 1, n, s => ({ dx: -W * go + s * trail }));
      smear(above, 1, n, s => ({ dx: W * (1 - go) + s * trail }));
    } else if (type === "blur") {
      const b = Math.sin(Math.PI * q) ** 1.3;
      soften(bx, b); soften(ax, b);
      ctx.drawImage(below, 0, 0); ctx.globalAlpha = e; ctx.drawImage(above, 0, 0); ctx.globalAlpha = 1;
    } else if (type === "flash") {
      ctx.drawImage(q < 0.4 ? below : above, 0, 0);
      const a = q < 0.4 ? smooth(q / 0.4) : 1 - smooth((q - 0.4) / 0.6);
      ctx.fillStyle = `rgba(255,252,246,${0.92 * a})`; ctx.fillRect(0, 0, W, H);
    } else {
      ctx.drawImage(below, 0, 0); ctx.globalAlpha = e; ctx.drawImage(above, 0, 0); ctx.globalAlpha = 1;
      if (type === "light") {
        const a = Math.sin(Math.PI * q) ** 2, g = ctx.createRadialGradient(W * (1.15 - 1.2 * e), H * 0.3, 0, W * (1.15 - 1.2 * e), H * 0.3, Math.max(W, H) * 0.85);
        g.addColorStop(0, `rgba(255,226,170,${0.95 * a})`); g.addColorStop(0.35, `rgba(255,158,84,${0.5 * a})`); g.addColorStop(1, "rgba(120,40,20,0)");
        ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = "source-over";
      }
    }
  }
  function draw(c, t, playing) {
    const W = canvas.width, H = canvas.height;
    if (c && (c.id !== shown)) {
      if (playing && shown && c.transition && c.transition !== "none") { sx.drawImage(layer, 0, 0); snapFor = c.id; } else snapFor = null;
    }
    shown = c?.id || null;
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    if (c) {
      const type = c.transition || "none", len = transitionLength(type, c.duration), q = len ? Math.min(1, (t - c.start) / len) : 1, half = Math.min(0.4, c.duration * 0.3);
      if (q >= 1 || type === "black") fit(ctx, c, t); else blend(type, q, c, t, leaving(c, t));
      /* Qua màu đen: nửa đầu cảnh cũ tối dần, nửa sau cảnh mới sáng dần. */
      const end = c.start + c.duration, next = state.clips.find(n => n.trackId === c.trackId && n.transition === "black" && Math.abs(n.start - end) < 0.02), dark = Math.max(type === "black" ? 1 - smooth((t - c.start) / Math.max(0.1, len * 0.6)) : 0, next ? 1 - smooth((end - t) / half) : 0);
      if (dark > 0) { ctx.fillStyle = `rgba(0,0,0,${dark})`; ctx.fillRect(0, 0, W, H); }
    }
    if (c) {
      for (const o of overlaysAt(t)) { const len = transitionLength(o.transition || "none", o.duration); fit(ctx, o, t, len ? smooth(Math.min(1, (t - o.start) / len)) : 1); }
      if (!view.bare) paint3(t);
      adjust(t);
    }
    out.drawImage(layer, 0, 0);
    if (!view.quiet) for (const text of state.clips) if (text.kind === "text" && t >= text.start && t < text.start + text.duration && !getTrack(text.trackId)?.hidden) drawText(text, t);
  }
  /* ---------- 3D và VFX ---------- */
  const stage = createStage({ getFile, onReady }), clean = document.createElement("canvas"), cut = document.createElement("canvas"), mask = document.createElement("canvas"), kx = clean.getContext("2d"), ux = cut.getContext("2d");
  let maskOf = "", asking = "", person = null, noPerson = false;
  const scenesAt = t => state.tracks.filter(x => x.kind === "scene" && !x.hidden).flatMap(x => state.clips.filter(c => c.trackId === x.id && t >= c.start - 1e-6 && t < c.start + c.duration - 1e-6)).map(c => state.draft3?.id === c.id ? { ...c, scene: state.draft3.scene } : c), maskKey = t => shown + "@" + t.toFixed(3) + "x" + canvas.width;
  async function cutPerson(t) {
    const k = maskKey(t);
    if (maskOf === k || noPerson) return;
    person ||= await personCutter();
    if (!person) { noPerson = true; return; }
    await person(clean, mask);
    maskOf = k;
  }
  /* Khung đang xem cần tách người: làm ngầm, xong thì vẽ lại. Lúc phát thì dùng mặt nạ của khung ngay trước. */
  function askPerson(t) {
    const k = maskKey(t);
    if (maskOf === k || asking || noPerson) return;
    asking = k;
    cutPerson(t).catch(() => { noPerson = true; }).then(() => { asking = ""; if (!state.playing) onReady(); });
  }
  function shine(from, W, H, a) { tiny.width = Math.ceil(W / 2); tiny.height = Math.ceil(H / 2); tx.imageSmoothingQuality = "high"; tx.globalCompositeOperation = "copy"; tx.drawImage(from, 0, 0, W / 14, H / 14); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a; ctx.drawImage(tiny, 0, 0, W / 14, H / 14, 0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  function paint3(t) {
    const list = scenesAt(t), W = canvas.width, H = canvas.height;
    if (!list.length) return;
    const need = list.some(c => needsPerson(c.scene)), runs = l => { const out = []; for (const c of l) { const k = (isAdd(c.scene) ? "add" : "over") + (c.scene.material === "neon" && c.scene.type !== "vfx" ? "neon" : ""); if (out.at(-1)?.k === k) out.at(-1).l.push(c); else out.push({ k, l: [c] }); } return out; };
    const put = (l, half = 0) => { for (const r of runs(l)) { const im = stage.draw(r.l, t, W, H, half); if (!im) continue; ctx.globalAlpha = 1; ctx.globalCompositeOperation = r.k === "add" ? "lighter" : "source-over"; ctx.drawImage(im, 0, 0, W, H); ctx.globalCompositeOperation = "source-over"; if (r.k === "overneon") shine(im, W, H, 0.9); } };
    if (need) { if (clean.width !== W || clean.height !== H) { clean.width = cut.width = W; clean.height = cut.height = H; } kx.globalCompositeOperation = "copy"; kx.drawImage(layer, 0, 0); askPerson(t); }
    const has = need && maskOf && !noPerson, back = has ? list.filter(c => c.scene.fx === "aura" || isBehind(c.scene, t - c.start, c.duration)) : [], hug = has ? list.filter(c => wraps(c.scene)) : [];
    if (back.length || hug.length) {
      for (const c of hug) put([c], -1);
      put(back.filter(c => c.scene.fx !== "aura"));
      for (const c of back) if (c.scene.fx === "aura") {
        const s = c.scene, u = t - c.start, a = Math.min(1, u / 0.4, (c.duration - u) / 0.4) * (0.55 + 0.9 * s.amount) * (0.86 + 0.14 * Math.sin(u * 4 * s.speed));
        for (const [grow, soft, k] of [[1 + 0.1 * s.size, 0.5, 0.75], [1 + 0.03 * s.size, 0.12, 0.85]]) { ax.globalAlpha = 1; ax.globalCompositeOperation = "copy"; ax.drawImage(mask, W * (1 - grow) / 2, H * (1 - grow) * 0.62, W * grow, H * grow); ax.globalCompositeOperation = "source-in"; ax.fillStyle = s.color || "#ffd27a"; ax.fillRect(0, 0, W, H); ax.globalCompositeOperation = "source-over"; blurClear(ax, soft); ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.max(0, Math.min(1, a * k)); ctx.drawImage(above, 0, 0); }
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      }
      ux.globalCompositeOperation = "copy"; ux.imageSmoothingQuality = "high"; ux.drawImage(mask, 0, 0, W, H); ux.globalCompositeOperation = "source-in"; ux.drawImage(clean, 0, 0);
      ctx.drawImage(cut, 0, 0);
      for (const c of hug) put([c], 1);
    }
    put(list.filter(c => !back.includes(c) && !hug.includes(c) && c.scene.fx !== "aura"));
  }
  /* Nhòe giữ nền trong suốt. */
  function blurClear(x, amount) { const W = canvas.width, H = canvas.height, k = 1 + 26 * amount, w = Math.max(6, W / k), h = Math.max(6, H / k); tiny.width = Math.ceil(W / 2); tiny.height = Math.ceil(H / 2); tx.imageSmoothingQuality = "high"; tx.globalCompositeOperation = "copy"; tx.drawImage(x.canvas, 0, 0, W, H, 0, 0, W / 2, H / 2); let fw = W / 2, fh = H / 2; for (let s = 4; s < k; s *= 2) { tx.drawImage(tiny, 0, 0, fw, fh, 0, 0, W / s, H / s); fw = W / s; fh = H / s; } tx.drawImage(tiny, 0, 0, fw, fh, 0, 0, w, h); x.globalCompositeOperation = "copy"; x.drawImage(tiny, 0, 0, w, h, 0, 0, W, H); x.globalCompositeOperation = "source-over"; }
  /* Lớp màu rồi lớp hiệu ứng, từ dưới lên, phủ lên hình đã ghép. */
  function adjust(t) {
    const W = canvas.width, H = canvas.height;
    for (const track of state.tracks) {
      if (track.hidden || track.kind !== "color" || view.raw) continue;
      for (const c of state.clips) if (c.trackId === track.id && t >= c.start - 1e-6 && t < c.start + c.duration - 1e-6) {
        const lut = lutOf(c);
        if (!lut) continue;
        const x = view.before === null ? 0 : Math.round(W * view.before);
        if (x < W) { const done = engine.render(layer, W, H, lut), k = done.width / W; ctx.globalAlpha = 1; ctx.drawImage(done, x * k, 0, (W - x) * k, done.height, x, 0, W - x, H); }
      }
    }
    for (const track of state.tracks) if (track.kind === "fx" && !track.hidden) for (const c of state.clips) if (c.trackId === track.id && t >= c.start - 1e-6 && t < c.start + c.duration - 1e-6) layerFx(c, t);
    ctx.globalAlpha = 1;
  }
  function layerFx(c, t) {
    const W = canvas.width, H = canvas.height, type = c.fx?.type, a = (c.fx?.amount ?? 50) / 100, u = t - c.start, left = c.duration - u, edge = Math.min(1, u / 0.4, left / 0.4), wide = Math.max(W, H);
    ctx.save();
    ctx.globalAlpha = 1;
    if (["zoom", "out", "pulse", "shake", "rgb", "grain"].includes(type)) {
      const m = motion(c, t), { zoom, x = 0, y = 0 } = m;
      ax.globalAlpha = 1;
      ax.drawImage(m.shift || m.grain ? engine.render(layer, W, H, null, m) : layer, 0, 0, W, H);
      ctx.drawImage(above, (W - W * zoom) / 2 + x * W, (H - H * zoom) / 2 + y * H, W * zoom, H * zoom);
    } else if (type === "vignette" || type === "old") {
      const g = ctx.createRadialGradient(W / 2, H / 2, wide * 0.25, W / 2, H / 2, wide * 0.62);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${0.95 * a})`);
      if (type === "old") { ax.drawImage(engine.render(layer, W, H, null, { grain: 0.4 * a, seed: Math.floor(t * 18) % 97 }), 0, 0, W, H); ctx.drawImage(above, 0, Math.sin(Math.floor(t * 12) * 7.3) * H * 0.004 * a); ctx.fillStyle = `rgba(150,96,40,${0.2 * a})`; ctx.fillRect(0, 0, W, H); ctx.fillStyle = `rgba(0,0,0,${0.12 * a * (0.5 + 0.5 * Math.sin(Math.floor(t * 12) * 12.9))})`; ctx.fillRect(0, 0, W, H); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (type === "glow" || type === "soft") {
      ax.globalAlpha = 1; ax.drawImage(layer, 0, 0);
      soften(ax, type === "glow" ? 0.35 : 0.12 + 0.6 * a);
      ctx.globalAlpha = edge * (type === "glow" ? 0.75 * a : 1);
      if (type === "glow") ctx.globalCompositeOperation = "screen";
      ctx.drawImage(above, 0, 0);
    } else if (type === "bars") {
      const h = Math.max(0, W > H ? (H - W / 2.39) / 2 : H * 0.12) * Math.min(1, a * 2) * smooth(Math.max(0, edge));
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, h); ctx.fillRect(0, H - h, W, h);
    } else if (type === "leak") {
      const x = W * (0.15 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.7))), g = ctx.createRadialGradient(x, H * 0.08, 0, x, H * 0.08, wide * 0.65), k = a * edge * (0.7 + 0.3 * Math.sin(t * 2.3));
      g.addColorStop(0, `rgba(255,206,130,${0.8 * k})`); g.addColorStop(0.45, `rgba(255,120,60,${0.32 * k})`); g.addColorStop(1, "rgba(80,20,10,0)");
      ctx.globalCompositeOperation = "screen"; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (type === "flicker") {
      const v = Math.sin(Math.floor(t * 12) * 12.9898) * 0.5; ctx.fillStyle = v > 0 ? `rgba(255,248,235,${v * 0.3 * a})` : `rgba(0,0,0,${-v * 0.45 * a})`; ctx.fillRect(0, 0, W, H);
    } else if (type === "dip") { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, a * 2) * (1 - smooth(Math.min(1, Math.abs(u / c.duration * 2 - 1) * 1.05)))})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  const asked = new Set();
  /* Sắp chữ: ngắt dòng, cỡ, chỗ đặt. Clip dọc đăng mạng thì chừa vùng nút bấm và chú thích, chữ dài quá thì tự nhỏ lại. */
  function layoutText(c) {
    const W = canvas.width, H = canvas.height, safe = safeOf(), left = safe ? SAFE.left : 0.07, right = safe ? 1 - SAFE.right : 0.93, lower = c.position === "lower", wide = W * (lower ? 0.6 : right - left - (safe && c.look === "box" ? 0.05 : 0)), upper = c.text.length > 3 && c.text === c.text.toLocaleUpperCase("vi"), most = c.cap || c.role === "hook" ? 2 : 4;
    let size = (c.size || 7) / 100 * Math.min(W, H), lines = [], widest = 0, font = "";
    for (let turn = 0; turn < 12; turn++) {
      lines = []; font = fontOf(c, size);
      out.save(); out.font = font;
      if ("letterSpacing" in out) out.letterSpacing = c.font === "film" ? size * (upper ? 0.14 : 0.04) + "px" : "0px";
      /* Ngắt dòng theo cả câu, để chữ không nhảy khi đang gõ. */
      const wrap = (row, limit) => { const list = []; let line = ""; for (const word of row.split(" ")) { const next = line ? line + " " + word : word; if (line && out.measureText(next).width > limit) { list.push(line); line = word; } else line = next; } list.push(line); return list; };
      for (const row of String(c.text).split("\n")) {
        let list = wrap(row, wide);
        /* Chia đều các dòng để không còn một chữ lẻ loi ở dòng cuối. */
        if (safe && list.length > 1) for (let k = 0.95; k > 0.45; k -= 0.05) { const tight = wrap(row, wide * k); if (tight.length > list.length || tight.some(l => out.measureText(l).width > wide * k)) break; list = tight; }
        lines.push(...list);
      }
      widest = Math.max(...lines.map(l => out.measureText(l).width));
      out.restore();
      if (!safe || lines.length <= most && widest <= wide) break;
      size *= 0.92;
    }
    const lh = size * 1.28, tall = lh * lines.length, top = { top: H * (safe ? SAFE.top + 0.03 : 0.12), center: (H - tall) / 2, bottom: H * (safe ? 1 - SAFE.bottom - 0.02 : 0.88) - tall, lower: H * 0.86 - tall }[c.position || "bottom"], cx = lower ? W * 0.07 : W * (left + right) / 2;
    return { W, H, size, font, upper, lines, lh, tall, top, cx, widest, lower };
  }
  /* Khung chữ theo phần của khung hình, để kiểm tra vùng an toàn. */
  function textBox(c) { const b = layoutText(c), pad = c.look === "box" ? b.size * 0.35 : 0, w = b.widest + pad * 2; return { x: (b.lower ? b.cx - pad : b.cx - w / 2) / b.W, y: b.top / b.H, w: w / b.W, h: b.tall / b.H }; }
  function drawText(c, t) {
    const anim = c.anim || "pop", since = t - c.start, left = c.start + c.duration - t, { H, size, font, upper, lines, lh, top, cx, lower } = layoutText(c);
    const q = anim === "none" ? 1 : Math.max(0, Math.min(1, since / (anim === "fade" ? 0.55 : 0.28), left / 0.25));
    if (!asked.has(font + c.text) && !document.fonts.check(font, c.text)) { asked.add(font + c.text); document.fonts.load(font, c.text).then(onReady, () => {}); }
    out.save();
    out.font = font;
    if ("letterSpacing" in out) out.letterSpacing = c.font === "film" ? size * (upper ? 0.14 : 0.04) + "px" : "0px";
    let typed = anim === "type" ? Math.ceil(c.text.length * Math.min(1, since / Math.min(c.duration * 0.6, c.text.length * 0.055))) : Infinity;
    out.globalAlpha = Math.min(1, q * 1.4);
    out.textAlign = lower ? "left" : "center";
    out.textBaseline = "middle";
    out.translate(cx, top + lh * lines.length / 2 + (anim === "slide" ? (1 - ease(q)) * size * 1.2 : 0));
    if (anim === "pop") { const s = 0.82 + 0.18 * ease(q) + 0.05 * Math.sin(Math.min(1, q) * Math.PI); out.scale(s, s); }
    lines.forEach((full, i) => {
      const y = (i - (lines.length - 1) / 2) * lh, line = full.slice(0, Math.max(0, typed));
      typed -= full.length + 1;
      if (!line) return;
      if (c.look === "box") { const w = out.measureText(full).width + size * 0.7; out.fillStyle = "#0e0f12c8"; out.fillRect(lower ? -size * 0.35 : -w / 2, y - lh / 2, w, lh + 1); }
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
    for (const c of [canvas, layer, snap, below, above]) { c.width = w; c.height = h; }
    canvas.parentElement.style.setProperty("--ratio", w / h);
    shown = snapFor = null;
  }
  return {
    /* feed: khung hình giải mã sẵn khi xuất video, thay cho thẻ video. */
    stage,
    /* Xuất video: dựng xong mọi khối 3D trước, rồi mỗi khung cần tách người thì vẽ, tách, vẽ lại. */
    async ready3() { state.draft3 = null; for (const c of state.clips) if (c.kind === "scene" && !state.tracks.find(x => x.id === c.trackId)?.hidden) await stage.build(c.scene, c.id); },
    async drawFull(c, t) { draw(c, t, true); if (scenesAt(t).some(x => needsPerson(x.scene))) { await cutPerson(t).catch(() => { noPerson = true; }); draw(c, t, true); } },
    get personLost() { return noPerson; },
    textBox, feed, leaving, sourceAt, show, draw, preload, setAspect, view, engine, canvas, layer, active: () => active, scaleTo: by => setAspect(aspect, by),
    /* Chờ đúng khung hình tại t sẵn sàng, dùng khi xuất video hoặc lấy mẫu màu. */
    async settle(c, t, limit = 8000) {
      const until = performance.now() + limit;
      while (!show(c, t, false)) { if (performance.now() > until) throw new Error("Không đọc được khung hình của " + (c?.name || "cảnh")); await new Promise(r => setTimeout(r, 4)); }
    },
    jump() { shown = snapFor = null; },
    pause() { for (const e of [...pool, ...over]) { e.rolling = false; e.el.pause(); } },
    /* Safari chỉ cho phát có tiếng với thẻ video đã được mở trong lúc người dùng chạm. */
    prime() {
      for (const e of [...pool, ...over]) {
        if (e.primed || e === active || e.rolling) { e.primed = true; continue; }
        e.primed = true;
        if (!e.el.src) e.el.load();
        else e.el.play().then(() => { if (e !== active && e !== under && !e.rolling && !(state.playing && overlaysAt(state.playhead).some(o => o.id === e.clipId))) e.el.pause(); }).catch(() => {});
      }
    },
    reset() { for (const e of [...pool, ...over]) { e.el.removeAttribute("src"); e.el.load(); Object.assign(e, { fileId: null, clipId: null, pending: null }); } active = under = null; shown = snapFor = null; images.clear(); }
  };
}
