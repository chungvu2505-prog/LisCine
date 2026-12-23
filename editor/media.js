/* Đọc khung hình và âm thanh từ tệp trên thiết bị để phân tích. */
import { FRAME_W, FRAME_H, frameFeature, pixelChange, frameDistance, sharpness, detectCuts, cutsToScenes, detectBeat, beatAlignment } from "./analysis.js";
const THUMB_W = 240, AUDIO_LIMIT = 400e6;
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
    sharp: () => sharpness(bx.getImageData(0, 0, THUMB_W, h).data, THUMB_W, h),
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
  return audio ? detectBeat(audio.samples, audio.rate) : { bpm: 0, phase: 0, confidence: 0 };
}

export async function analyzeSample(file, url, progress, signal) {
  const v = await openVideo(url);
  try {
    const g = grabber(v.width, v.height), duration = Math.min(v.duration, 180), step = Math.max(0.1, duration / 900), frames = [], times = [];
    for (let t = 0.02; t < duration - 0.02; t += step) {
      check(signal);
      await v.seek(t);
      frames.push(g.feature(v.el));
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
/* quick: chỉ lấy vài ảnh thu nhỏ cho dòng thời gian; ngược lại chấm điểm từng khoảnh khắc. */
export async function analyzeFootage(url, { quick = false, progress = () => {}, signal } = {}) {
  const v = await openVideo(url);
  try {
    const g = grabber(v.width, v.height), margin = Math.min(0.25, v.duration / 4), step = quick ? Math.max(0.5, v.duration / 5) : Math.max(0.5, v.duration / 60), list = [], thumbs = [];
    let prev = null;
    for (let t = margin; t <= v.duration - margin + 1e-3; t += step) {
      check(signal);
      await v.seek(t);
      const f = g.feature(v.el);
      thumbs.push({ t, url: g.thumb() });
      if (!quick) list.push({ t, sharp: g.sharp(), mean: f.mean, colour: f.colour, motion: prev ? Math.min(1, pixelChange(prev, f) / 0.12) : 0.5 });
      prev = f;
      progress(t / v.duration);
    }
    const top = Math.max(1, ...list.map(m => m.sharp));
    const moments = list.map(m => ({ t: m.t, motion: m.motion, score: 0.5 * m.sharp / top + 0.3 * Math.max(0, 1 - Math.abs(m.mean - 0.45) * 1.8) + 0.2 * Math.min(1, m.colour * 2) }));
    return { thumbs, moments };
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
