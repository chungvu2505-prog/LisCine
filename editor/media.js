/* Đọc khung hình và âm thanh từ tệp trên thiết bị để phân tích. */
import { FRAME_W, FRAME_H, frameFeature, pixelChange, frameDistance, sharpness, sharpSpread, profiles, cameraStep, cameraPath, detectCuts, cutsToScenes, beatAlignment, loudness } from "./analysis.js";
import { globalShift, findMoments, guessRamp } from "./story.js";
import { peopleFinder } from "./people.js";
import { musicMap } from "./cuts.js";
import { readBeats } from "./beats.js";
const THUMB_W = 240, AUDIO_LIMIT = 400e6;
/* Đổi cách dò phách thì tăng số này, kết quả đã lưu của bản cũ sẽ được dò lại. */
export const BEAT_V = 1;
export class Cancelled extends Error {}
const check = signal => { if (signal?.aborted) throw new Cancelled("Đã dừng"); };
const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

function once(el, good, ms) {
  return new Promise((resolve, reject) => {
    const end = fn => v => { clearTimeout(timer); el.removeEventListener(good, ok); el.removeEventListener("error", bad); fn(v); };
    const ok = end(resolve), bad = end(() => reject(new Error("Không giải mã được video"))), timer = setTimeout(end(() => reject(new Error("Đọc video quá lâu"))), ms);
    el.addEventListener(good, ok);
    el.addEventListener("error", bad);
  });
}
async function openVideo(url) {
  const el = document.createElement("video");
  Object.assign(el, { muted: true, playsInline: true, preload: "auto" });
  el.className = "editor-source";
  document.getElementById("editorSources").append(el);
  const close = () => { el.removeAttribute("src"); el.load(); el.remove(); };
  try {
    const meta = once(el, "loadedmetadata", 15000);
    el.src = url;
    el.load();
    await meta;
    /* Safari chỉ giải mã khung hình sau khi video đã được phát thử (tắt tiếng). */
    await Promise.race([el.play().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
    el.pause();
  } catch (e) { close(); throw e; }
  const seek = async t => {
    if (Math.abs(el.currentTime - t) < 0.001 && el.readyState >= 2) return;
    const done = once(el, "seeked", 6000);
    el.currentTime = t;
    await done;
    if (el.readyState < 2) await once(el, "canplay", 4000).catch(() => {});
  };
  return { el, seek, close, duration: el.duration, width: el.videoWidth, height: el.videoHeight };
}
function grabber(width, height) {
  const h = Math.max(2, Math.round(THUMB_W * height / width)), big = canvas(THUMB_W, h), small = canvas(FRAME_W, FRAME_H);
  const bx = big.getContext("2d", { willReadFrequently: true }), sx = small.getContext("2d", { willReadFrequently: true });
  sx.imageSmoothingQuality = "high";
  return {
    feature(source) { bx.drawImage(source, 0, 0, THUMB_W, h); sx.drawImage(big, 0, 0, FRAME_W, FRAME_H); return frameFeature(sx.getImageData(0, 0, FRAME_W, FRAME_H).data); },
    profile: () => profiles(bx.getImageData(0, 0, THUMB_W, h).data, THUMB_W, h),
    sharp: () => sharpness(bx.getImageData(0, 0, THUMB_W, h).data, THUMB_W, h),
    picture: big,
    spread: () => sharpSpread(bx.getImageData(0, 0, THUMB_W, h).data, THUMB_W, h),
    /* Độ nét quanh mặt so với cả khung: mặt mờ mà nền nét thì người đang ngoài vùng lấy nét. */
    faceClear(f) { const half = Math.max(10, f.size * 0.6 * h), x = Math.max(0, Math.round(f.x * THUMB_W - half)), y = Math.max(0, Math.round(f.y * h - half)), w = Math.min(THUMB_W, Math.round(f.x * THUMB_W + half)) - x, t = Math.min(h, Math.round(f.y * h + half)) - y; return w < 8 || t < 8 ? 1 : Math.round(sharpness(bx.getImageData(x, y, w, t).data, w, t) / Math.max(1, this.sharp()) * 100) / 100; },
    thumb: () => big.toDataURL("image/jpeg", 0.7)
  };
}
export async function decodeMono(blob) {
  if (blob.size > AUDIO_LIMIT) return null;
  try {
    const buffer = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await blob.arrayBuffer()), mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) { const d = buffer.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / buffer.numberOfChannels; }
    return { samples: mono, rate: buffer.sampleRate, duration: buffer.duration };
  } catch { return null; }
}
export async function beatOf(blob) {
  const audio = await decodeMono(blob);
  if (!audio) return { v: BEAT_V, bpm: 0, phase: 0, confidence: 0 };
  const beat = readBeats(audio.samples, audio.rate);
  return { v: BEAT_V, bpm: beat.bpm, phase: beat.phase, confidence: beat.confidence, loud: loudness(audio.samples, audio.rate), map: musicMap(audio.samples, audio.rate, beat) };
}

export async function analyzeSample(file, url, progress, signal) {
  const v = await openVideo(url);
  try {
    const g = grabber(v.width, v.height), duration = Math.min(v.duration, 180), step = Math.max(0.1, duration / 900), frames = [], times = [], steps = [], spreads = [];
    let was = null;
    for (let t = 0.02; t < duration - 0.02; t += step) {
      check(signal);
      await v.seek(t);
      frames.push(g.feature(v.el));
      const now = g.profile();
      steps.push(was ? cameraStep(was, now) : { x: 0, y: 0, mx: 0, my: 0, z: 0 });
      spreads.push(g.spread());
      was = now;
      times.push(t);
      progress(0.75 * t / duration);
    }
    const cuts = [], found = detectCuts(frames);
    for (const c of found) {
      check(signal);
      let lo = times[c.left], hi = times[c.right], a = frames[c.left], b = frames[c.right];
      if (c.type === "cut") for (let k = 0; k < 2; k++) {
        const mid = (lo + hi) / 2;
        await v.seek(mid);
        const m = g.feature(v.el);
        if (frameDistance(a, m) > frameDistance(m, b)) { hi = mid; b = m; } else { lo = mid; a = m; }
      }
      cuts.push({ time: (lo + hi) / 2, type: c.type === "cut" ? "none" : c.type });
    }
    const scenes = cutsToScenes(cuts, duration);
    for (const [i, s] of scenes.entries()) {
      const inside = frames.filter((_, k) => times[k] > s.start + 0.05 && times[k] < s.start + s.duration - 0.05);
      let move = 0;
      for (let k = 1; k < inside.length; k++) move += pixelChange(inside[k - 1], inside[k]);
      const third = k => { let v = 0, n = 0; for (let j = Math.max(1, Math.floor(inside.length * k / 3)); j < inside.length * (k + 1) / 3; j++, n++) v += pixelChange(inside[j - 1], inside[j]); return n ? Math.min(1, v / n / 0.04) : 0; };
      s.ramp = inside.length >= 9 ? guessRamp([third(0), third(1), third(2)]) : "none";
      /* Cú máy, cỡ cảnh và đường tốc độ của cảnh mẫu, để tìm cảnh tương tự trong file quay. */
      const ks = times.flatMap((t, k) => t > s.start + 0.05 && t < s.start + s.duration - 0.05 ? [k] : []);
      if (ks.length >= 5) {
        const path = cameraPath(ks.map((k, j) => j ? steps[k] : { x: 0, y: 0, mx: 0, my: 0, z: 0 }), step), tally = {};
        for (const p of path) tally[p.cam] = (tally[p.cam] || 0) + 1;
        const [cam, many] = Object.entries(tally).sort((a, b) => b[1] - a[1])[0], spread = ks.reduce((n, k) => n + spreads[k], 0) / ks.length;
        if (many / path.length > 0.45) s.cam = cam;
        s.size = spread < 0.42 ? 0 : spread > 0.6 ? 3 : 2;
        s.fx = s.cam === "in" ? "zoom" : s.cam === "out" ? "out" : s.cam === "shake" ? "shake" : "none";
        if (s.ramp !== "none") { const speed = ks.map(k => k ? pixelChange(frames[k - 1], frames[k]) : 0), mid = speed.slice(1).reduce((n, x) => n + x, 0) / Math.max(1, speed.length - 1); s.curve = Array.from({ length: 7 }, (_, q) => { const at = q / 6 * (speed.length - 1), l = speed.slice(Math.max(1, Math.floor(at) - 1), Math.ceil(at) + 2); return Math.round(Math.min(3.5, Math.max(0.35, l.reduce((n, x) => n + x, 0) / Math.max(1, l.length) / Math.max(1e-4, mid))) * 100) / 100; }); }
      }
      s.motion = inside.length > 1 ? Math.min(1, move / (inside.length - 1) / 0.04) : 0.5;
      check(signal);
      if (scenes.length <= 40 || i % Math.ceil(scenes.length / 40) === 0) { await v.seek(s.start + s.duration / 2); g.feature(v.el); s.thumb = g.thumb(); }
      if (i && i <= 12) {
        s.edge = [];
        for (const t of [s.start - 0.07, s.start + 0.07]) { await v.seek(Math.max(0, t)); g.feature(v.el); s.edge.push(g.thumb()); }
      }
      progress(0.75 + 0.2 * (i + 1) / scenes.length);
    }
    check(signal);
    const beat = await beatOf(file);
    progress(1);
    return { name: file.name, duration, width: v.width, height: v.height, scenes, beat, onBeat: beatAlignment(cuts.map(c => c.time), beat) };
  } finally { v.close(); }
}
/* Mảng màu rực nhất khung (một phần mười điểm ảnh đậm màu nhất): bắt được vật nhỏ mà nổi như viên đá, con cá. */
function pop(rgb) { const v = []; for (let i = 0; i < rgb.length; i += 3) v.push(Math.max(rgb[i], rgb[i + 1], rgb[i + 2]) - Math.min(rgb[i], rgb[i + 1], rgb[i + 2])); v.sort((a, b) => b - a); const n = Math.ceil(v.length / 10); return v.slice(0, n).reduce((s, x) => s + x, 0) / n; }
/* Dấu vân tay màu của khung: trung bình RGB ở 6 vùng. */
function signature(rgb) { const s = new Array(18).fill(0); for (let y = 0; y < FRAME_H; y++) for (let x = 0; x < FRAME_W; x++) { const z = (Math.floor(y / 9) * 3 + Math.min(2, Math.floor(x / 11))) * 3; for (let k = 0; k < 3; k++) s[z + k] += rgb[(y * FRAME_W + x) * 3 + k] / 99; } return s.map(v => Math.round(v * 1000) / 1000); }
/* Đọc khung theo thứ tự thời gian. Ưu tiên WebCodecs (giải mã liền mạch, nhanh); máy không hỗ trợ thì tua từng mốc. */
async function* framesOf(url, blob, times, signal) {
  let next = 0;
  if (blob && window.VideoDecoder) {
    let input = null;
    try {
      const mb = await import("../vendor/mediabunny.min.js");
      input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(blob) });
      const track = await input.getPrimaryVideoTrack();
      if (track && await track.canDecode()) {
        const first = await track.getFirstTimestamp(), size = { width: track.displayWidth, height: track.displayHeight, fps: await track.computePacketStats(120).then(s => s.averagePacketRate).catch(() => 0) };
        for await (const f of new mb.CanvasSink(track, { width: THUMB_W, poolSize: 2 }).canvasesAtTimestamps(times.map(t => t + first))) {
          check(signal);
          if (!f) break;
          yield { t: times[next++], source: f.canvas, ...size };
        }
      }
    } catch (e) { if (e instanceof Cancelled) throw e; console.warn("Đọc liền mạch không được, chuyển sang tua:", e.message); }
    finally { try { input?.dispose?.(); } catch {} }
  }
  if (next >= times.length) return;
  const v = await openVideo(url);
  try { for (; next < times.length; next++) { check(signal); await v.seek(times[next]); yield { t: times[next], source: v.el, width: v.width, height: v.height }; } } finally { v.close(); }
}
/* quick: chỉ lấy vài ảnh thu nhỏ cho dòng thời gian; ngược lại chấm điểm từng khoảnh khắc. */
export async function analyzeFootage(url, { quick = false, blob = null, duration = 0, progress = () => {}, signal } = {}) {
  if (!quick && blob && duration > 0) return analyzeDense(url, blob, duration, progress, signal);
  const v = await openVideo(url);
  try {
    const g = grabber(v.width, v.height), margin = Math.min(0.25, v.duration / 4), step = quick ? Math.max(0.5, v.duration / 5) : Math.max(0.2, v.duration / 130), list = [], thumbs = [];
    const look = quick ? null : await peopleFinder();
    let prev = null, face = null, seen = -9;
    for (let t = margin; t <= v.duration - margin + 1e-3; t += step) {
      check(signal);
      await v.seek(t);
      const f = g.feature(v.el);
      if (quick || !thumbs.length || t - thumbs.at(-1).t >= Math.max(0.5, v.duration / 60) - 1e-6) thumbs.push({ t, url: g.thumb() });
      if (look && t - seen >= 0.39) { face = await look(g.picture).catch(() => null); seen = t; if (face?.size) face.clear = g.faceClear(face); }
      if (!quick) { const [dx, dy] = prev ? globalShift(prev.rgb, f.rgb, FRAME_W, FRAME_H) : [0, 0]; list.push({ t, sharp: g.sharp(), mean: f.mean, colour: f.colour, dx, dy, sig: signature(f.rgb), pop: pop(f.rgb), face, motion: prev ? Math.min(1, pixelChange(prev, f) / (0.03 + 0.09 * Math.min(1, step / 0.5))) : 0.3 }); }
      prev = f;
      progress(t / v.duration);
    }
    const moments = findMoments(list, v.duration);
    return { thumbs, moments, seen: 5 };
  } finally { v.close(); }
}
/* Xem kỹ cả clip: 10 khung mỗi giây (clip dài thì thưa hơn), đo rung, nét, sáng, người. */
async function analyzeDense(url, blob, duration, progress, signal) {
  const margin = Math.min(0.1, duration / 6), step = Math.max(0.1, duration / 700), times = [], look = await peopleFinder();
  for (let t = margin; t <= duration - margin + 1e-3; t += step) times.push(t);
  const list = [], thumbs = [], shifts = [], history = [];
  let rate = 0, g = null, last = null, face = null, seen = -9;
  for await (const { t, source, width, height, fps } of framesOf(url, blob, times, signal)) {
    if (fps) rate = fps;
    g ||= grabber(width, height);
    const f = g.feature(source), p = g.profile(), i = list.length, before = history[0];
    shifts.push(last ? cameraStep(last, p) : { x: 0, y: 0, mx: 0, my: 0, z: 0 });
    last = p;
    if (!thumbs.length || t - thumbs.at(-1).t >= Math.max(0.5, duration / 60) - 1e-6) thumbs.push({ t, url: g.thumb() });
    if (look && t - seen >= 0.39) { face = await look(g.picture).catch(() => null); seen = t; if (face?.size) face.clear = g.faceClear(face); }
    /* So với khung cách 0,2 giây để thang đo chuyển động giữ nguyên dù đọc dày hơn. */
    const [dx, dy] = before ? globalShift(before.rgb, f.rgb, FRAME_W, FRAME_H) : [0, 0];
    list.push({ t, sharp: g.sharp(), mean: f.mean, colour: f.colour, dx, dy, sig: signature(f.rgb), pop: pop(f.rgb), spread: g.spread(), face, motion: before ? Math.min(1, pixelChange(before, f) / (0.03 + 0.18 * Math.min(0.5, step * 2))) : 0.3 });
    history.push(f);
    if (history.length > 2) history.shift();
    if (i % 4 === 0) { progress(t / duration); await new Promise(r => setTimeout(r)); }
  }
  const path = cameraPath(shifts, step);
  list.forEach((s, i) => { s.steady = path[i].steady; s.cam = path[i].cam; s.go = path[i].speed; s.vx = path[i].ux; s.vy = path[i].uy; s.jit = path[i].tremble; });
  return { thumbs, moments: findMoments(list.filter((_, i) => i % 2 === 0), duration), ...(rate && { fps: Math.round(rate) }), seen: 9 };
}
/* Clip có bàn tay hay không: xem cách 1,3 giây một khung, tối đa 14 khung. */
export async function findHands(url, finder, signal, tick = () => {}) {
  const v = await openVideo(url), out = [];
  finder.tune(0.2);
  try {
    const k = Math.min(1, 512 / Math.max(v.width, v.height)), c = canvas(Math.round(v.width * k), Math.round(v.height * k)), x = c.getContext("2d", { willReadFrequently: true }), n = Math.max(1, Math.min(14, Math.round(v.duration / 1.3)));
    for (let i = 0; i < n; i++) { check(signal); const t = (i + 0.5) * v.duration / n; await v.seek(t); x.drawImage(v.el, 0, 0, c.width, c.height); out.push({ t: Math.round(t * 100) / 100, hand: await finder.any(c) }); tick((i + 1) / n); }
  } finally { finder.tune(0.45); v.close(); }
  return out;
}
/* Phần khung có màu da, 0 đến 1. Chỉ để xếp clip nào nên tìm tay trước, không dùng để kết luận. */
export function skinShare(d) {
  let n = 0;
  for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], y = 0.299 * r + 0.587 * g + 0.114 * b, cb = 128 + 0.564 * (b - y), cr = 128 + 0.713 * (r - y); if (y > 95 && cb > 95 && cb < 127 && cr > 134 && cr < 165) n++; }
  return n / (d.length / 4);
}
export async function skinOf(thumbs = []) {
  const x = canvas(24, 24).getContext("2d", { willReadFrequently: true }), pick = [0.25, 0.5, 0.75].map(k => thumbs[Math.floor(k * thumbs.length)]).filter(Boolean); let sum = 0;
  for (const t of pick) try { const img = new Image(); img.src = t.url; await img.decode(); x.drawImage(img, 0, 0, 24, 24); sum += skinShare(x.getImageData(0, 0, 24, 24).data); } catch {}
  return pick.length ? sum / pick.length : 0;
}
/* Soi từng khung quanh vài mốc của một clip. Trả về cho mỗi mốc danh sách {d, change, sharp}. */
export async function closeLook(url, marks, signal, tick = () => {}) {
  const v = await openVideo(url), step = 0.05, reach = 5;
  try {
    const g = grabber(v.width, v.height), out = [];
    for (const mark of marks) {
      const list = [];
      let prev = null;
      for (let k = -reach - 1; k <= reach; k++) {
        check(signal);
        await v.seek(Math.max(0, Math.min(v.duration - 0.03, mark + k * step)));
        const f = g.feature(v.el);
        if (prev) list.push({ d: k * step, change: pixelChange(prev, f), sharp: g.sharp() });
        prev = f;
      }
      out.push(list);
      tick();
    }
    return out;
  } finally { v.close(); }
}
export async function imageThumb(url) {
  const img = await loadImage(url);
  const g = grabber(img.naturalWidth, img.naturalHeight);
  g.feature(img);
  return g.thumb();
}
export function loadImage(url) {
  return new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("Không đọc được ảnh")); i.src = url; });
}
/* Ghép nhiều khung có nhãn vào vài tấm ảnh để gửi AI ít dữ liệu nhất. */
export async function contactSheets(items, cols = 5, rows = 4) {
  const sheets = [], W = 240, H = 160;
  for (let at = 0; at < items.length; at += cols * rows) {
    const page = items.slice(at, at + cols * rows), c = canvas(W * cols, H * Math.ceil(page.length / cols)), x = c.getContext("2d");
    x.fillStyle = "#000";
    x.fillRect(0, 0, c.width, c.height);
    for (const [i, item] of page.entries()) {
      const img = await loadImage(item.url), left = i % cols * W, top = Math.floor(i / cols) * H, k = Math.min(W / img.width, H / img.height);
      x.drawImage(img, left + (W - img.width * k) / 2, top + (H - img.height * k) / 2, img.width * k, img.height * k);
      x.font = "bold 20px sans-serif";
      x.fillStyle = "#000c";
      x.fillRect(left, top, x.measureText(item.label).width + 12, 27);
      x.fillStyle = "#fff";
      x.fillText(item.label, left + 6, top + 20);
    }
    sheets.push(c.toDataURL("image/jpeg", 0.75).split(",")[1]);
  }
  return sheets;
}

/* Lấy mẫu điểm ảnh RGB của một cảnh để đo màu. trim: bỏ viền đen và khung quá tối (dùng cho mẫu màu). */
export async function samplePixels(url, kind, times, signal, trim = false) {
  const c = canvas(64, 36), x = c.getContext("2d", { willReadFrequently: true }), out = [], per = Math.ceil(2300 / times.length);
  const take = source => {
    x.drawImage(source, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data, step = Math.max(1, Math.floor(d.length / 4 / per)), part = [];
    let sum = 0;
    for (let i = 0; i < d.length; i += 4 * step) {
      const top = Math.max(d[i], d[i + 1], d[i + 2]);
      if (trim && top < 12) continue;
      part.push(d[i], d[i + 1], d[i + 2]);
      sum += top;
    }
    if (!trim || sum / (part.length / 3 || 1) > 22) for (const v of part) out.push(v);
  };
  if (kind === "image") take(await loadImage(url));
  else {
    const v = await openVideo(url);
    try { for (const t of times) { check(signal); await v.seek(Math.min(Math.max(0.02, t), Math.max(0.02, v.duration - 0.05))); take(v.el); } } finally { v.close(); }
  }
  return Uint8Array.from(out);
}
