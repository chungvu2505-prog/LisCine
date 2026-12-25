/* LisCine · trạng thái dự án, dòng thời gian, phát và điều hướng 3 bước. */
import { LEVELS, covers, stabilizeClip } from "./editor/stabilize.js";
import { GRADES } from "./editor/segments.js";
import { $, el, esc, uid, ICONS, applyBar, tile, flip as flipTile, optionList, slider, toast, trackPointer, dropZone, pickFiles } from "./editor/ui.js";
import { createPreview, nearestAspect } from "./editor/preview.js";
import { RAMPS, POINTS, makeRamp, meanRate, sourceOffset, timelineOffset, splitRamp, slowest } from "./editor/ramp.js";
import { SFX, SFX_LENGTH, renderSfx } from "./editor/sfx.js";
import { FONTS, ANIMS } from "./editor/text.js";
import { TRANSITIONS, EFFECTS, rankMoments, overlap } from "./editor/plan.js";
import { analyzeFootage, imageThumb } from "./editor/media.js";
import { touched, fitShift, insertGroup, removeAndClose, magnetise } from "./editor/group.js";
import { fold } from "./editor/script.js";
import { getKey, setKey, testKey, aiOn, setAiOn } from "./editor/gemini.js";
import { initAuto } from "./editor/auto.js";
import { initPrep } from "./editor/prep.js";
import { initGrade } from "./editor/grade.js";
import { initExport } from "./editor/export.js";
import { initSongs } from "./editor/songs.js";
import { initMusicPanel } from "./editor/musicpanel.js";
import { initVfxPanel } from "./editor/vfxpanel.js";
import { nameOf } from "./editor/intent.js";
import { SPEEDS } from "./editor/pace.js";
import { levelAt } from "./editor/level.js";
import { duckAt } from "./editor/loudness.js";
import { modeOf } from "./editor/modes.js";
import { initModes, lastFormat } from "./editor/modebar.js";
import { initLibrary } from "./editor/library.js";
import { initVoice } from "./editor/voice.js";
import { initReady } from "./editor/ready.js";
import { LAYERS, LAYER_FX, PLACES, TONES, isAdjust, layerOf, layerGrade, placeOf, roomFor, stackOrder } from "./editor/layers.js";
import { MOVES, EASES, makeMove, poseAt, keyNear, withKey, withoutKey, shiftKeys } from "./editor/motion.js";

const VERSION = "v93", LABEL_W = 104, MIN_CLIP = 0.15, STALL_LIMIT = 5, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const TRACK_NAMES = { v1: "Hình ảnh chính", t1: "Chữ", c1: "Màu", e1: "Hiệu ứng", d1: "3D & VFX", s1: "Tiếng động", o1: "Giọng đọc", a1: "Âm thanh & Nhạc nền" };
const newTrack = (id, name, kind) => ({ id, name, kind, locked: false, hidden: false, muted: false });
const freshTracks = () => [newTrack("v1", TRACK_NAMES.v1, "video"), newTrack("t1", TRACK_NAMES.t1, "text"), newTrack("a1", TRACK_NAMES.a1, "audio"), newTrack("c1", TRACK_NAMES.c1, "color"), newTrack("e1", TRACK_NAMES.e1, "fx"), newTrack("d1", TRACK_NAMES.d1, "scene"), newTrack("s1", TRACK_NAMES.s1, "audio"), newTrack("o1", TRACK_NAMES.o1, "audio")];
const state = {
  step: 1, files: [], clips: [], tracks: freshTracks(), selected: null, playhead: 0, zoom: 70, duration: 30, aspect: "16:9", format: "", viral: null, voice: null,
  picked: new Set(), picking: false, tool: "arrow", gone: [], marks: [], auto: null, pre: null, look: null, music: null, playing: false, raf: 0, lastFrame: 0, stalled: 0, history: [], future: [], audioPlayers: new Map(), busy: false
};

/* ---------- Tiện ích ---------- */
const fmt = t => {
  const frames = Math.floor(Math.max(0, Number(t) || 0) * 25 + 1e-4), s = Math.floor(frames / 25);
  return [Math.floor(s / 60), s % 60, frames % 25].map(n => String(n).padStart(2, "0")).join(":");
};
const endOf = c => c.start + c.duration, speedOf = meanRate, spanOf = c => c.duration * speedOf(c);
const getFile = id => state.files.find(f => f.id === id), getClip = id => state.clips.find(c => c.id === id), getTrack = id => state.tracks.find(t => t.id === id);
const isLocked = c => !!getTrack(c.trackId)?.locked;
/* Lớp màu và hiệu ứng chỉ phủ lên phim, không làm phim dài thêm. */
const contentEnd = () => state.clips.reduce((m, c) => isAdjust(c) ? m : Math.max(m, endOf(c)), 0);
const kindOf = type => type.startsWith("audio/") ? "audio" : type.startsWith("image/") ? "image" : type.startsWith("model/") ? "model" : "video";
const trackKind = kind => ["audio", "text", "color", "fx", "scene"].includes(kind) ? kind : "video";
const isVisual = c => c.kind === "video" || c.kind === "image", endless = c => c.kind === "image" || c.kind === "text" || isAdjust(c);
/* Độ dài thật của tệp nguồn; ảnh tĩnh và chữ không có giới hạn. */
const sourceLength = c => endless(c) ? Infinity : getFile(c.fileId)?.duration ?? Infinity;
const getUrl = file => file.url || (file.url = URL.createObjectURL(file.blob));
/* Lớp phủ cả phim tự dài ngắn theo phim cho tới khi người dùng tự kéo nó. */
function recalcDuration() { const end = contentEnd(); if (end) for (const c of state.clips) if (c.whole) Object.assign(c, { start: 0, duration: end, sourceIn: 0, sourceOut: end }); state.duration = Math.max(10, contentEnd() + 2); }
function notify(text) { $("noticeText").textContent = text; $("notice").hidden = !text; }

/* ---------- Lưu trữ trên thiết bị ---------- */
function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("liscine-editor-v1", 1);
    req.onupgradeneeded = () => { for (const s of ["assets", "projects"]) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function storePut(store, key, value) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => { d.close(); resolve(); };
    tx.onerror = tx.onabort = () => { d.close(); reject(tx.error); };
  });
}
async function storeGet(store, key) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, "readonly"), q = tx.objectStore(store).get(key);
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
    tx.oncomplete = () => d.close();
  });
}

async function dropUnusedAssets() {
  const d = await db();
  await new Promise(resolve => {
    const tx = d.transaction("assets", "readwrite"), store = tx.objectStore("assets"), q = store.getAllKeys(), live = new Set(state.files.map(f => f.id));
    q.onsuccess = () => q.result.forEach(k => { if (!live.has(k)) store.delete(k); });
    tx.oncomplete = tx.onerror = () => { d.close(); resolve(); };
  });
}
const saved = new Set();
let saveTimer = 0, restoring = true, saving = Promise.resolve();
function markDirty() {
  if (restoring) return;
  $("saveState").textContent = "Đang lưu…";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveProject, 900);
}
function saveProject() { clearTimeout(saveTimer); return saving = saving.then(writeProject); }
async function writeProject() {
  try {
    /* Tệp đã bỏ khỏi thư viện chỉ còn được lưu khi dòng thời gian vẫn dùng, ví dụ tiếng của video mẫu. */
    const used = new Set(state.clips.map(c => c.fileId)), files = state.files.filter(f => !state.gone.includes(f.id) || used.has(f.id));
    for (const f of files) if (!saved.has(f.id)) { await storePut("assets", f.id, f.blob); saved.add(f.id); }
    await storePut("projects", "latest", {
      name: $("projectName").value || "Dự án chưa đặt tên", savedAt: Date.now(), step: state.step,
      files: files.map(({ blob, url, thumbs, beat, ...meta }) => beat?.v && kindOf(meta.type) === "audio" && !meta.role ? { ...meta, beat } : meta),
      clips: state.clips.map(c => ({ ...c })), tracks: state.tracks.map(t => ({ ...t })), zoom: state.zoom, aspect: state.aspect, auto: state.auto, pre: state.pre, look: state.look, gone: state.gone, marks: state.marks, music: state.music, format: state.format, viral: state.viral, voice: state.voice
    });
    $("saveState").textContent = "Đã lưu tự động";
    return true;
  } catch (e) {
    $("saveState").textContent = "Chưa lưu được";
    notify("Chưa lưu được dự án, có thể thiết bị sắp hết dung lượng. Hãy xuất kết quả trước khi đóng.");
    return false;
  }
}
async function openProject() {
  const p = await storeGet("projects", "latest");
  if (!p) return false;
  const files = [], missing = [];
  for (const meta of p.files) {
    const blob = await storeGet("assets", meta.id);
    if (!blob) { missing.push(meta.name); continue; }
    const entry = { ...meta, blob, url: null };
    if (entry.isSample) entry.role = "sample";
    if (!entry.duration && kindOf(entry.type) !== "image" && entry.role !== "model") entry.duration = await probeDuration(entry);
    files.push(entry);
    saved.add(meta.id);
  }
  const has = new Set(files.map(f => f.id));
  /* Bản v68 có thể đã lưu đoạn hỏng (thời lượng không phải số); khôi phục về độ dài nguồn. */
  const clips = p.clips.filter(c => c.kind === "text" || isAdjust(c) || has.has(c.fileId)).map(c => {
    if (Number.isFinite(c.duration) && c.duration > 0) return { ...c };
    const duration = files.find(f => f.id === c.fileId)?.duration || 5;
    return { ...c, start: Number.isFinite(c.start) ? c.start : 0, duration, sourceIn: 0, sourceOut: duration };
  });
  Object.assign(state, { gone: p.gone || [], marks: p.marks || [], music: p.music || null, format: modeOf(p.format) ? p.format : "", viral: p.viral || null, voice: p.voice || null, files, clips, tracks: p.tracks.map(t => ({ ...t, name: TRACK_NAMES[t.id] || t.name })), auto: p.auto || null, pre: p.pre || null, look: p.look || null, zoom: p.zoom || 70, selected: clips.find(isVisual)?.id || null });
  for (const t of freshTracks()) if (!state.tracks.some(x => x.id === t.id || x.kind === t.kind && !["s1", "o1"].includes(t.id))) state.tracks.push(t);
  $("projectName").value = p.name;
  state.step = p.step || (clips.length ? 2 : 1);
  setAspect(p.aspect || "16:9");
  if (missing.length) notify("Thiếu tệp trên thiết bị: " + missing.join(", "));
  makeThumbs(files);
  return true;
}
async function newProject() {
  if (!confirm("Tạo dự án mới? Dự án hiện tại và các tệp đã lưu trong LisCine sẽ bị xóa khỏi thiết bị này. Tệp gốc trong máy bạn không bị ảnh hưởng.")) return;
  stopPlayback();
  clearAudioPlayers();
  for (const f of state.files) if (f.url) URL.revokeObjectURL(f.url);
  Object.assign(state, { files: [], clips: [], tracks: freshTracks(), selected: null, playhead: 0, history: [], future: [], gone: [], marks: [], auto: null, pre: null, look: null, music: null, viral: null, voice: null });
  preview.reset();
  saved.clear();
  $("projectName").value = "Dự án chưa đặt tên";
  setAspect(modeOf(state.format)?.aspect || "16:9");
  recalcDuration();
  renderEverything();
  goStep(1);
  exporter.forget();
  storePut("projects", "exports", []).catch(() => {});
  await saveProject();
  await dropUnusedAssets();
}

/* ---------- Hoàn tác / làm lại: chung cho cả 3 bước ---------- */
const snap = () => ({ clips: state.clips.map(c => ({ ...c })), tracks: state.tracks.map(t => ({ ...t })), selected: state.selected, playhead: state.playhead, aspect: state.aspect, auto: state.auto, look: state.look, format: state.format, viral: state.viral, voice: state.voice, gone: [...state.gone], marks: [...state.marks], pre: structuredClone(state.pre) });
function checkpoint(before = snap()) {
  state.history.push(before);
  if (state.history.length > 80) state.history.shift();
  state.future = [];
  updateHistoryButtons();
  markDirty();
}
function restore(s) {
  stopPlayback();
  Object.assign(state, { clips: s.clips, tracks: s.tracks, selected: s.selected, auto: s.auto, look: s.look, format: s.format, viral: s.viral, voice: s.voice, gone: s.gone, marks: s.marks, pre: s.pre });
  setAspect(s.aspect);
  recalcDuration();
  renderEverything();
  setPlayhead(s.playhead);
  updateHistoryButtons();
  markDirty();
}
function undo() { if (!state.history.length) return; state.future.push(snap()); restore(state.history.pop()); }
function redo() { if (!state.future.length) return; state.history.push(snap()); restore(state.future.pop()); }
function updateHistoryButtons() { $("editorUndo").disabled = $("tlUndo").disabled = !state.history.length; $("editorRedo").disabled = $("tlRedo").disabled = !state.future.length; }

/* ---------- Tệp ---------- */
function probeDuration(entry) {
  return new Promise(resolve => {
    const el = document.createElement(kindOf(entry.type));
    const done = value => { el.onloadedmetadata = el.onerror = null; el.removeAttribute("src"); el.load(); resolve(value); };
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      if (el.videoWidth) { entry.width = el.videoWidth; entry.height = el.videoHeight; }
      done(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    };
    el.onerror = () => done(null);
    el.src = getUrl(entry);
  });
}

const usableTrack = kind => state.tracks.find(t => t.kind === trackKind(kind) && !t.locked);
function appendClip(file) {
  const kind = kindOf(file.type), track = usableTrack(kind);
  if (!track) { toast("Mọi lớp phù hợp đang bị khóa"); return null; }
  const start = state.clips.filter(c => c.trackId === track.id).reduce((m, c) => Math.max(m, endOf(c)), 0), duration = kind === "image" ? 4 : file.duration;
  const clip = { id: uid(), fileId: file.id, name: file.name, trackId: track.id, start, duration, sourceIn: 0, sourceOut: duration, kind };
  state.clips.push(clip);
  return clip;
}
/* Đọc tệp vào thư viện nhưng chưa đặt lên dòng thời gian. role: site, ref, prop, sample, look, sketch. */
async function readFiles(list, role = "") {
  const entries = [], rejected = [];
  for (const file of [...list]) {
    if (!/^(video|audio|image)\//.test(file.type)) { rejected.push(file.name); continue; }
    const entry = { id: uid(), name: file.name, type: file.type, size: file.size, blob: file, url: null, duration: null, role };
    if (kindOf(file.type) !== "image") {
      entry.duration = await probeDuration(entry);
      if (!entry.duration) { rejected.push(file.name); URL.revokeObjectURL(entry.url); continue; }
    }
    entries.push(entry);
  }
  if (rejected.length) toast("Không đọc được: " + rejected.join(", "));
  state.files.push(...entries);
  if (entries.length) markDirty();
  renderMedia();
  makeThumbs(entries);
  return entries;
}
async function importFiles(list) {
  const first = !state.clips.length, entries = await readFiles(list);
  if (!entries.length) return;
  stopPlayback();
  checkpoint();
  const shape = entries.find(e => e.width);
  if (first && shape && !modeOf(state.format)) setAspect(nearestAspect(shape.width, shape.height));
  const added = entries.map(appendClip).filter(Boolean);
  if (added.length) state.selected = added[0].id;
  recalcDuration();
  renderAll();
  if (added.length) setPlayhead(added[0].start);
}
let thumbQueue = Promise.resolve();
function makeThumbs(files) {
  for (const f of files) thumbQueue = thumbQueue.then(async () => {
    const kind = kindOf(f.type);
    if (f.thumbs || kind === "audio" || !state.files.includes(f)) return;
    try { f.thumbs = kind === "image" ? [{ t: 0, url: await imageThumb(getUrl(f)) }] : (await analyzeFootage(getUrl(f), { quick: true })).thumbs; } catch { f.thumbs = []; }
    /* Chỉ thay ảnh của đúng mục, không vẽ lại danh sách kẻo làm hụt thao tác chạm. */
    const item = $("editorMediaList").querySelector(`[data-file="${f.id}"] .thumb`), url = thumbAt(f, (f.duration || 0) / 2);
    if (item && url) { item.style.backgroundImage = `url(${url})`; item.textContent = ""; }
    for (const node of $("editorTracks").querySelectorAll(".clip")) { const c = getClip(node.dataset.clip); if (c?.fileId === f.id) node.querySelector(".film").innerHTML = filmOf(c, state.zoom); }
    grade.onThumb(f.id);
  });
}
const thumbAt = (file, t) => file?.thumbs?.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, file.thumbs[0])?.url;
/* Nhãn đo được ngay trên máy; nhãn nội dung do AI thêm vào sau. */
function labelsOf(f) {
  const kind = kindOf(f.type), out = [...(f.labels || [])];
  if (kind === "audio") out.push("âm thanh");
  if (kind === "image") out.push("ảnh");
  if (f.width) out.push(f.width < f.height ? "dọc" : "ngang");
  if (f.moments?.length) { const m = f.moments.reduce((s, x) => s + x.motion, 0) / f.moments.length; out.push(m > 0.6 ? "nhiều chuyển động" : m < 0.25 ? "tĩnh" : "chuyển động vừa"); }
  return out;
}
const isRaw = f => !f.role && !state.gone.includes(f.id);
const sampleFile = () => state.files.find(f => f.role === "sample" && !state.gone.includes(f.id));
function renderMedia() {
  const list = $("editorMediaList"), words = fold($("mediaSearch").value).split(/\s+/).filter(Boolean), raw = state.files.filter(isRaw);
  list.replaceChildren();
  $("mediaCount").textContent = raw.length || "";
  $("mediaSearch").hidden = raw.length < 2;
  if (!raw.length) { list.innerHTML = '<p class="hint">Chưa có file nào. File được đọc ngay trên máy, không tải lên máy chủ.</p>'; return; }
  const found = raw.filter(f => { const text = fold(f.name + " " + labelsOf(f).join(" ")); return words.every(w => text.includes(w)); });
  if (!found.length) list.innerHTML = '<p class="hint">Không có file khớp từ khóa.</p>';
  for (const file of found) {
    const kind = kindOf(file.type), thumb = thumbAt(file, (file.duration || 0) / 2);
    const row = el(`<div class="media-row"><button type="button" class="media-item" data-file="${file.id}" title="Thêm vào cuối dòng thời gian"><span class="thumb"${thumb ? ` style="background-image:url(${thumb})"` : ""}>${thumb ? "" : { audio: "♫", image: "▧", video: "▶" }[kind]}</span><span class="media-text"><strong>${esc(file.name)}</strong><small>${file.grade ? `<b class="g-${file.grade.kind}" title="${esc(file.grade.why)}">${GRADES[file.grade.kind]}</b> ` : ""}${file.duration ? file.duration.toFixed(1).replace(".", ",") + "s" : "Ảnh"} ${labelsOf(file).slice(0, 3).map(esc).join(" · ")}</small></span></button><button type="button" class="icon" data-swap title="Đổi sang file khác" aria-label="Đổi ${esc(file.name)} sang file khác">${ICONS.swap}</button><button type="button" class="icon" data-drop title="Bỏ file này" aria-label="Bỏ ${esc(file.name)}">${ICONS.trash}</button></div>`);
    /* Vạch đoạn đẹp: xanh là phần máy giữ, sao là đoạn hút nhất. */
    if (file.best && file.duration) row.querySelector(".media-text").append(el(`<span class="best" title="${file.best.dropped ? "Bỏ cả clip: " + esc(file.best.dropped) : "Phần xanh là đoạn đẹp được giữ"}">${file.best.parts.map(p => `<i style="left:${p.from / file.duration * 100}%;width:${(p.to - p.from) / file.duration * 100}%"></i>`).join("")}${file.best.hook !== undefined ? `<b style="left:${file.best.hook / file.duration * 100}%">★</b>` : ""}</span>`));
    row.querySelector("[data-swap]").addEventListener("click", () => swapFile(file));
    row.querySelector("[data-drop]").addEventListener("click", () => dropFile(file));
    row.firstChild.addEventListener("click", () => {
      const before = snap(), clip = appendClip(file);
      if (!clip) return;
      checkpoint(before);
      state.selected = clip.id;
      recalcDuration();
      renderAll();
      setPlayhead(clip.start);
    });
    list.append(row);
  }
}
/* Bỏ hoặc đổi file quay. Tệp vẫn được giữ trong phiên làm việc để hoàn tác lấy lại được. */
const usesOf = file => state.clips.filter(c => c.fileId === file.id);
function closeGap(trackId, from, size) { for (const c of state.clips) if (c.trackId === trackId && c.start >= from - 1e-3) c.start = Math.max(0, c.start - size); }
function dropFile(file) {
  if (state.busy) { toast("Đang xử lý, bấm Dừng trước."); return; }
  stopPlayback();
  checkpoint();
  const used = usesOf(file).sort((a, b) => b.start - a.start);
  state.gone = [...state.gone, file.id];
  state.clips = state.clips.filter(c => c.fileId !== file.id);
  /* Các cảnh phía sau dồn lên để không để lại khoảng đen. */
  for (const c of used) if (isVisual(c)) closeGap(c.trackId, endOf(c), c.duration);
  if (!getClip(state.selected)) state.selected = null;
  recalcDuration();
  renderAll();
  toast(`Đã bỏ ${file.name}${used.length ? ` và ${used.length} cảnh dùng file này` : ""}. Bấm ↶ để lấy lại.`);
}
function swapFile(old) {
  if (state.busy) { toast("Đang xử lý, bấm Dừng trước."); return; }
  const sound = kindOf(old.type) === "audio";
  pickFiles(sound ? "audio/*" : "video/*,image/*", false, async list => {
    const [file] = await readFiles(list);
    if (!file || !state.files.includes(old)) return;
    if ((kindOf(file.type) === "audio") !== sound) { state.gone = [...state.gone, file.id]; renderMedia(); toast(sound ? "Hãy chọn một file nhạc." : "Hãy chọn video hoặc ảnh."); return; }
    stopPlayback();
    /* Đặt file mới đúng vị trí file cũ trong thư viện. */
    state.files = state.files.filter(f => f !== file);
    checkpoint();
    state.files.splice(state.files.indexOf(old), 0, file);
    state.gone = [...state.gone, old.id];
    const used = usesOf(old).sort((a, b) => b.start - a.start);
    for (const c of used) {
      const before = c.duration, end = endOf(c);
      fillClip(c, file, c.sourceIn);
      if (c.aiBase) Object.assign(c.aiBase, { fileId: c.fileId, name: c.name, kind: c.kind, sourceIn: c.sourceIn, sourceOut: c.sourceOut });
      if (isVisual(c) && before - c.duration > 1e-3) closeGap(c.trackId, end, before - c.duration);
    }
    recalcDuration();
    renderAll();
    toast(`Đã đổi sang ${file.name}${used.length ? `, thay ở ${used.length} cảnh` : ""}.`);
  });
}

/* ---------- Vị trí đoạn trên dòng thời gian ---------- */
const siblings = (trackId, exclude) => state.clips.filter(c => c.trackId === trackId && c.id !== exclude).sort((a, b) => a.start - b.start);
/* Ba công tắc như CapCut: nam châm lớp chính, tự hít, liên kết. Nhớ trên thiết bị, mặc định bật. */
const readSwitch = k => { try { return localStorage.getItem("liscine-" + k) !== "0"; } catch { return true; } };
const switches = { magnet: readSwitch("magnet"), snap: readSwitch("snap"), link: readSwitch("link") };
const mainTrack = () => state.tracks.find(t => t.kind === "video");
const magnetic = trackId => switches.magnet && mainTrack()?.id === trackId && !mainTrack().locked;
/* Gọi sau khi đã đổi các đoạn và đã checkpoint(before): nối liền lớp chính, kéo chữ và tiếng động đi theo. */
function settle(before, keepOrder = false) {
  if (!switches.magnet || !mainTrack() || mainTrack().locked) return;
  /* Chỉ dồn khi thao tác đụng tới lớp chính; dời chữ hay nhạc không làm xê dịch cảnh. */
  const id = mainTrack().id, print = list => list.filter(c => c.trackId === id).map(c => [c.id, c.start, c.duration].join()).sort().join("|");
  if (print(before.clips) === print(state.clips) && keepOrder !== "all") return;
  const next = magnetise(before.clips, state.clips, mainTrack().id, { link: switches.link, keepOrder, fixed: new Set(state.tracks.filter(t => t.locked).map(t => t.id)) });
  for (const c of state.clips) if (next[c.id] !== undefined) c.start = next[c.id];
  /* Kéo ra rồi bị hút về chỗ cũ thì không tính là một bước hoàn tác. */
  const same = before.clips.length === state.clips.length && state.clips.every(c => { const o = before.clips.find(x => x.id === c.id); return o && o.trackId === c.trackId && Math.abs(o.start - c.start) < 1e-4 && Math.abs(o.duration - c.duration) < 1e-4 && Math.abs((o.sourceIn || 0) - (c.sourceIn || 0)) < 1e-4; });
  if (same && state.history.at(-1) === before) { state.history.pop(); updateHistoryButtons(); }
}
const SWITCHES = { magnet: ["Nam châm lớp chính", "cảnh luôn nối liền, không để khoảng đen", "cảnh nằm đâu giữ đó"], snap: ["Tự hít", "mép cảnh hít vào đầu phát, cảnh khác và dấu", "kéo tự do"], link: ["Liên kết", "chữ và tiếng động đi theo cảnh", "chữ và tiếng động đứng yên"] };
function paintSwitches() { for (const k in SWITCHES) $(k + "On").setAttribute("aria-pressed", String(switches[k])); paintPicks(); }
function flip(k) {
  switches[k] = !switches[k];
  try { localStorage.setItem("liscine-" + k, switches[k] ? "1" : "0"); } catch {}
  if (k === "magnet" && switches.magnet && state.clips.length) { const before = snap(); stopPlayback(); checkpoint(before); settle(before, "all"); recalcDuration(); refresh(); }
  paintSwitches();
  toast(`${SWITCHES[k][0]}: ${switches[k] ? "bật, " + SWITCHES[k][1] : "tắt, " + SWITCHES[k][2]}.`);
}
function toggleMark() {
  const t = state.playhead, near = state.marks.find(m => Math.abs(m - t) < Math.max(0.05, 6 / state.zoom));
  checkpoint();
  state.marks = near === undefined ? [...state.marks, t].sort((a, b) => a - b) : state.marks.filter(m => m !== near);
  renderTimeline();
}
function snapTime(t, exclude) {
  if (!switches.snap) return Math.max(0, t);
  let best = t, dist = 10 / state.zoom;
  const points = [0, state.playhead, ...state.marks];
  for (const c of state.clips) if (c.id !== exclude) points.push(c.start, endOf(c));
  for (const p of points) if (Math.abs(p - t) < dist) { best = p; dist = Math.abs(p - t); }
  return Math.max(0, best);
}
function snapMove(start, duration, exclude) {
  const a = snapTime(start, exclude), b = snapTime(start + duration, exclude) - duration;
  const da = Math.abs(a - start), dbb = Math.abs(b - start);
  if (da && dbb) return Math.max(0, da <= dbb ? a : b);
  return Math.max(0, da ? a : b);
}
/* Tìm chỗ trống gần nhất để hai đoạn cùng lớp không đè lên nhau. */
function freeStart(trackId, start, duration, exclude) {
  const others = siblings(trackId, exclude), eps = 1e-4;
  const fits = s => s >= 0 && others.every(o => s + duration <= o.start + eps || s >= endOf(o) - eps);
  if (fits(start)) return start;
  const options = others.flatMap(o => [endOf(o), o.start - duration]).concat(0).filter(fits);
  return options.reduce((best, s) => Math.abs(s - start) < Math.abs(best - start) ? s : best, options[0]);
}

function lockedNotice(c) { if (!isLocked(c)) return false; toast("Lớp đang khóa. Mở khóa để chỉnh sửa."); return true; }

/* ---------- Chọn nhiều cảnh ---------- */
/* Nhóm chỉ có hiệu lực khi có từ hai cảnh và cảnh đang chọn nằm trong nhóm; chọn cảnh khác ở nơi nào cũng tự bỏ nhóm cũ. */
function group() {
  const list = state.clips.filter(c => state.picked.has(c.id));
  return list.length > 1 && state.picked.has(state.selected) ? list : [];
}
const chosenClips = () => { const g = group(), c = getClip(state.selected); return g.length ? g : c ? [c] : []; };
const inGroup = c => state.picked.has(c.id) && group().length > 1;
function pick(ids, main = null) {
  state.picked = new Set(ids);
  state.selected = main && state.picked.has(main) ? main : [...state.picked].at(-1) || null;
  paintPicks();
  renderInspector();
  grade.render();
}
function togglePick(c) {
  const ids = new Set(chosenClips().map(x => x.id));
  if (!ids.delete(c.id)) ids.add(c.id);
  pick(ids, c.id);
}
/* Chỉ đổi lớp hiển thị, không vẽ lại dòng thời gian, để đang quét vẫn mượt. */
function paintPicks() {
  const g = group();
  for (const node of $("editorTracks").querySelectorAll(".clip")) { const c = getClip(node.dataset.clip); if (!c) continue; node.classList.toggle("selected", c.id === state.selected || inGroup(c)); node.classList.toggle("grouped", inGroup(c)); }
  $("tlHint").textContent = g.length ? `Đã chọn ${g.length} · ${g.reduce((s, c) => s + c.duration, 0).toFixed(1)} giây` : state.picking ? "Kéo để quét, chạm để thêm bớt" : "";
  const none = !chosenClips().length;
  $("editorDelete").disabled = $("editorCopy").disabled = $("editorRipple").disabled = none;
  $("editorRipple").hidden = switches.magnet;
}
function setPicking(on) {
  state.picking = on;
  document.body.classList.toggle("picking", on);
  $("editorPick").setAttribute("aria-pressed", String(on));
  if (!on && group().length) pick(state.selected ? [state.selected] : []); else if (on && !group().length) pick([]); else paintPicks();
}
/* Cảm ứng: giữ yên một nhịp rồi mới kéo, để vuốt thường vẫn cuộn dòng thời gian. */
const HOLD = 320;
let pressing = false;
function hold(e, run, tap = () => {}) {
  const all = ["pointermove", "pointerup", "pointercancel", "pointerdown"];
  const stop = () => { clearTimeout(timer); for (const t of all) window.removeEventListener(t, watch, true); };
  const watch = ev => {
    if (ev.type === "pointerdown") { if (ev.pointerId !== e.pointerId) stop(); return; }
    if (ev.pointerId !== e.pointerId || ev.type === "pointermove" && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 9) return;
    stop();
    if (ev.type === "pointerup") tap();
  };
  const timer = setTimeout(() => { stop(); if (state.busy) return; grip(e); run(); }, HOLD);
  for (const t of all) window.addEventListener(t, watch, true);
}
/* Khi đã giữ, chặn trình duyệt cuộn trang cho tới lúc nhấc tay. */
function grip(e) {
  pressing = true;
  const free = ev => { if (ev.pointerId !== e.pointerId) return; pressing = false; for (const t of ["pointerup", "pointercancel"]) window.removeEventListener(t, free); };
  for (const t of ["pointerup", "pointercancel"]) window.addEventListener(t, free);
}
/* Đang kéo mà rê sát mép thì dòng thời gian tự cuộn theo. */
function edgeScroll(again) {
  const scroll = $("editorTimelineScroll");
  let last = null;
  const timer = setInterval(() => {
    if (!last) return;
    const b = scroll.getBoundingClientRect(), dx = last.clientX > b.right - 36 ? 14 : last.clientX < b.left + LABEL_W + 20 ? -14 : 0, was = scroll.scrollLeft;
    if (!dx) return;
    scroll.scrollLeft += dx;
    if (scroll.scrollLeft !== was) again(last);
  }, 30);
  return { at: ev => { last = ev; }, stop: () => clearInterval(timer) };
}
/* Kéo một khung chữ nhật: chuột kéo từ chỗ trống, ngón tay giữ chỗ trống rồi kéo, hoặc từ bất cứ đâu khi bật “Chọn nhiều”. */
function startSweep(e, held = false) {
  const scroll = $("editorTimelineScroll"), clip = e.target.closest(".clip");
  if (e.button !== 0 || state.busy || e.target.closest(".track-head, .ruler-row, .trim")) return;
  if (state.tool === "blade" || clip && !e.altKey && (!state.picking || inGroup(getClip(clip.dataset.clip) || {}))) return;
  if (e.pointerType === "touch" && !state.picking && held !== true) { if (!clip) hold(e, () => startSweep(e, true), () => { if (group().length) pick([]); }); return; }
  const bounds = scroll.getBoundingClientRect();
  if (e.clientX > bounds.left + scroll.clientWidth || e.clientY > bounds.top + scroll.clientHeight) return;
  const place = ev => { const b = scroll.getBoundingClientRect(); return { x: Math.max(LABEL_W, ev.clientX - b.left + scroll.scrollLeft), y: ev.clientY - b.top + scroll.scrollTop }; };
  const from = place(e), keep = e.shiftKey || e.metaKey || e.ctrlKey || state.picking ? new Set(chosenClips().map(c => c.id)) : new Set(), box = el('<div class="sweep"></div>');
  let live = false, last = e, timer = 0;
  const update = () => {
    const to = place(last), x1 = Math.min(from.x, to.x), x2 = Math.max(from.x, to.x), y1 = Math.min(from.y, to.y), y2 = Math.max(from.y, to.y), top = scroll.getBoundingClientRect().top - scroll.scrollTop;
    Object.assign(box.style, { left: x1 + "px", top: y1 + "px", width: x2 - x1 + "px", height: y2 - y1 + "px" });
    const rows = [...$("editorTracks").children].map(r => { const b = r.getBoundingClientRect(); return { id: r.dataset.track, top: b.top - top, bottom: b.bottom - top }; });
    const ids = touched(state.clips, rows, { x1: (x1 - LABEL_W) / state.zoom, x2: (x2 - LABEL_W) / state.zoom, y1, y2 });
    state.picked = new Set([...keep, ...ids]);
    state.selected = [...state.picked].at(-1) || null;
    paintPicks();
  };
  /* Rê sát mép thì dòng thời gian tự cuộn theo. */
  const edge = () => { const b = scroll.getBoundingClientRect(), dx = last.clientX > b.right - 36 ? 14 : last.clientX < b.left + LABEL_W + 20 ? -14 : 0, dy = last.clientY > b.bottom - 18 ? 8 : last.clientY < b.top + 30 ? -8 : 0; if (dx || dy) { scroll.scrollLeft += dx; scroll.scrollTop += dy; update(); } };
  if (e.pointerType === "mouse") e.preventDefault();
  /* Vòng tròn dưới ngón tay báo đã giữ đủ, kéo được rồi. */
  const ring = held === true && el('<i class="ring"></i>');
  if (ring) { Object.assign(ring.style, { left: from.x + "px", top: from.y + "px" }); scroll.append(ring); }
  /* Nghe trên window thay vì giữ con trỏ, để một cú bấm thường vẫn tới đúng chỗ đã bấm. */
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (!live && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
    if (!live) { live = true; if (ring) ring.remove(); stopPlayback(); scroll.append(box); timer = setInterval(edge, 30); }
    last = ev;
    update();
  }, end = ev => {
    if (ev.pointerId !== e.pointerId) return;
    const cancelled = ev.type === "pointercancel";
    for (const [t, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) window.removeEventListener(t, f);
    clearInterval(timer);
    box.remove();
    if (ring) ring.remove();
    if (held === true && !live && !cancelled) { openMenu(ev, e.target); return; }
    if (live) {
      /* Cú nhả chuột sau khi quét không được tính là bấm vào chỗ trống. */
      const quiet = x => { x.stopPropagation(); x.preventDefault(); };
      scroll.addEventListener("click", quiet, { capture: true, once: true });
      setTimeout(() => scroll.removeEventListener("click", quiet, { capture: true }), 60);
      if (cancelled) pick(keep); else pick(state.picked);
    } else if (!cancelled && !clip && !state.picking && group().length) pick([]);
  };
  for (const [t, f] of [["pointermove", move], ["pointerup", end], ["pointercancel", end]]) window.addEventListener(t, f);
}
/* Kéo một cảnh trong nhóm thì cả nhóm đi theo, giữ nguyên khoảng cách. */
function startGroupMove(e, node, c, px) {
  const list = group();
  if (list.some(isLocked)) { toast("Trong nhóm có lớp đang khóa."); return; }
  const scroll = $("editorTimelineScroll"), from = scroll.scrollLeft, ids = new Set(list.map(x => x.id)), sx = e.clientX, before = snap(), first = Math.min(...list.map(x => x.start)), last = Math.max(...list.map(endOf)), nodes = [...$("editorTracks").querySelectorAll(".clip")].filter(n => ids.has(n.dataset.clip));
  const points = switches.snap ? [0, state.playhead, ...state.marks, ...state.clips.filter(x => !ids.has(x.id)).flatMap(x => [x.start, endOf(x)])] : [];
  const shift = ev => { let dt = Math.max(-first, (ev.clientX - sx + scroll.scrollLeft - from) / px), best = 10 / px, out = dt; for (const p of points) for (const edge of [first, last]) { const d = p - edge - dt; if (Math.abs(d) < best && dt + d >= -first) { best = Math.abs(d); out = dt + d; } } return out; };
  let moved = false;
  const show = ev => { const dt = shift(ev); for (const n of nodes) { n.classList.add("dragging"); n.style.left = (getClip(n.dataset.clip).start + dt) * px + "px"; } }, edge = edgeScroll(show), lift = touchLift(e, nodes);
  trackPointer(node, e, ev => {
    if (!moved && Math.abs(ev.clientX - sx) < 5) return;
    moved = true;
    edge.at(ev);
    show(ev);
  }, (ev, cancelled) => {
    edge.stop();
    if (lift(ev, moved, cancelled) || !moved) return;
    node.dataset.dragged = "1";
    if (!cancelled) {
      const want = shift(ev), dt = fitShift(state.clips, ids, want), hit = Math.abs(dt - want) > 0.05 && list.every(isVisual) && new Set(list.map(x => x.trackId)).size === 1;
      if (hit) { const next = insertGroup(state.clips, ids, list[0].trackId, first + want); if (state.clips.some(x => next[x.id] !== undefined && Math.abs(next[x.id] - x.start) > 1e-4)) { checkpoint(before); for (const x of state.clips) if (next[x.id] !== undefined) x.start = next[x.id]; settle(before); } }
      else if (Math.abs(dt) > 1e-4) { checkpoint(before); for (const x of list) x.start += dt; settle(before); }
      recalcDuration();
    }
    refresh();
  });
}
let clipboard = [];
function copyChosen(quiet = false) { const list = chosenClips(); if (!list.length) return; clipboard = structuredClone(list); if (!quiet) toast(`Đã chép ${list.length} cảnh. Đưa đầu phát tới chỗ cần rồi dán.`); }
function pasteClips(at = state.playhead) {
  const list = clipboard.filter(c => (!c.fileId || getFile(c.fileId)) && getTrack(c.trackId) && !getTrack(c.trackId).locked);
  if (!list.length) { toast("Chưa có cảnh nào để dán."); return; }
  stopPlayback();
  const before = snap();
  checkpoint(before);
  const first = Math.min(...list.map(c => c.start)), fresh = list.map(({ slot, pinned, aiBase, why, ...c }) => ({ ...structuredClone(c), id: uid(), start: c.start - first + at })), ids = new Set(fresh.map(c => c.id));
  state.clips.push(...fresh);
  const dt = fitShift(state.clips, ids, 0), clear = fresh.every(c => state.clips.every(o => ids.has(o.id) || o.trackId !== c.trackId || c.start + dt >= endOf(o) - 1e-3 || endOf(c) + dt <= o.start + 1e-3)), tail = clear ? dt : contentEnd() - at;
  for (const c of fresh) c.start += tail;
  settle(before);
  state.picked = ids;
  state.selected = fresh[0].id;
  recalcDuration();
  refresh();
  toast(`Đã dán ${fresh.length} cảnh.`);
}
function duplicateChosen() { copyChosen(true); if (clipboard.length) pasteClips(Math.max(...chosenClips().map(endOf))); }

/* ---------- Kéo và cắt đoạn ---------- */
const rowAt = y => [...$("editorTracks").children].find(r => { const b = r.getBoundingClientRect(); return y >= b.top && y < b.bottom; });
/* Phản hồi khi giữ ngón tay trên cảnh: cảnh nổi lên; nhấc tay mà chưa kéo thì mở bảng lệnh tại chỗ. */
function touchLift(e, nodes, held = false) {
  if (e.pointerType !== "touch") return () => false;
  let up = false;
  const rise = () => { up = true; for (const n of nodes) n.classList.add("lifted"); }, timer = setTimeout(rise, held ? 0 : HOLD);
  return (ev, moved, cancelled) => {
    clearTimeout(timer);
    for (const n of nodes) n.classList.remove("lifted");
    if (!up || moved || cancelled) return false;
    const node = ev.target.closest(".clip") || nodes[0];
    node.dataset.dragged = "1";
    setTimeout(() => delete node.dataset.dragged, 80);
    openMenu(ev, node);
    return true;
  };
}
function startMove(e, node, c, px, held = false) {
  if (e.button !== 0 || e.altKey || state.tool === "blade") return;
  /* Cảm ứng: giữ cảnh một nhịp là nhấc lên kéo được ngay; vuốt nhanh thì vẫn là cuộn. */
  if (e.pointerType === "touch" && !state.picking && state.selected !== c.id && !inGroup(c)) { hold(e, () => { stopPlayback(); pick([c.id]); startMove(e, node, c, px, true); }); return; }
  if (e.shiftKey || e.metaKey || e.ctrlKey) return;
  if (inGroup(c)) { startGroupMove(e, node, c, px); return; }
  if (state.picking || isLocked(c)) return;
  const scroll = $("editorTimelineScroll"), from = scroll.scrollLeft, sx = e.clientX, sy = e.clientY, base = c.start, before = snap(), lift = touchLift(e, [node], held);
  let moved = false;
  const at = ev => Math.max(0, base + (ev.clientX - sx + scroll.scrollLeft - from) / px), line = el('<i class="insert"></i>');
  /* Thả lên cảnh khác cùng lớp thì chèn vào giữa và đẩy các cảnh sau, như CapCut. */
  const insertion = ev => {
    const over = rowAt(ev.clientY)?.dataset.track;
    if (!isVisual(c) || over && over !== c.trackId && getTrack(over)?.kind === "video") return null;
    const want = snapMove(at(ev), c.duration, c.id);
    if (Math.abs(freeStart(c.trackId, want, c.duration, c.id) - want) < 0.05) return null;
    return insertGroup(state.clips, new Set([c.id]), c.trackId, want);
  };
  const show = ev => {
    node.classList.add("dragging");
    node.style.left = snapMove(at(ev), c.duration, c.id) * px + "px";
    node.style.transform = "translateY(" + (ev.clientY - sy) + "px)";
    const next = insertion(ev);
    if (next) { line.style.left = (next[c.id] + (next[c.id] > c.start + 1e-3 ? c.duration : 0)) * px + "px"; node.parentNode.append(line); } else line.remove();
  }, edge = edgeScroll(show);
  trackPointer(node, e, ev => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < (e.pointerType === "touch" ? 8 : 5)) return;
    moved = true;
    edge.at(ev);
    show(ev);
  }, (ev, cancelled) => {
    edge.stop();
    line.remove();
    if (lift(ev, moved, cancelled) || !moved) return;
    node.dataset.dragged = "1";
    const next = cancelled ? null : insertion(ev);
    if (next) {
      if (state.clips.some(x => next[x.id] !== undefined && Math.abs(next[x.id] - x.start) > 1e-4)) { checkpoint(before); for (const x of state.clips) if (next[x.id] !== undefined) x.start = next[x.id]; state.selected = c.id; settle(before); recalcDuration(); }
    } else if (!cancelled) {
      const target = getTrack(rowAt(ev.clientY)?.dataset.track), track = target && !target.locked && target.kind === trackKind(c.kind) ? target : getTrack(c.trackId);
      const start = freeStart(track.id, snapMove(at(ev), c.duration, c.id), c.duration, c.id);
      if (track.id !== c.trackId || Math.abs(start - c.start) > 1e-4) { checkpoint(before); delete c.whole; Object.assign(c, { trackId: track.id, start }); state.selected = c.id; settle(before); recalcDuration(); }
    }
    refresh();
  });
}
function startTrim(e, handle, node, c, px) {
  e.preventDefault();
  e.stopPropagation();
  if (lockedNotice(c)) return;
  const left = handle.classList.contains("left"), sx = e.clientX, before = snap(), speed = speedOf(c);
  const old = { start: c.start, end: endOf(c), sourceIn: c.sourceIn, keys: c.keys }, others = siblings(c.trackId, c.id);
  const prevEnd = Math.max(0, ...others.filter(o => endOf(o) <= old.start + 1e-3).map(endOf)), nextStart = Math.min(Infinity, ...others.filter(o => o.start >= old.end - 1e-3).map(o => o.start));
  const earliest = endless(c) ? prevEnd : Math.max(prevEnd, old.start - old.sourceIn / speed), latest = Math.min(nextStart, old.start + (sourceLength(c) - old.sourceIn) / speed);
  /* Có nam châm thì kéo dài thoải mái, cảnh bên cạnh tự nhường chỗ khi thả tay. */
  const pull = magnetic(c.trackId), first = pull ? old.start - (endless(c) ? 60 : old.sourceIn / speed) : earliest, final = pull ? old.start + (sourceLength(c) - old.sourceIn) / speed : latest, edgeAt = t => t < 0 ? t : snapTime(t, c.id);
  trackPointer(handle, e, ev => {
    const delta = (ev.clientX - sx) / px;
    if (left) {
      c.start = clamp(edgeAt(old.start + delta), first, old.end - MIN_CLIP);
      c.duration = old.end - c.start;
      if (old.keys) c.keys = shiftKeys(old.keys, old.start - c.start);
      c.sourceIn = endless(c) ? 0 : Math.max(0, old.sourceIn + (c.start - old.start) * speed);
    } else c.duration = clamp(snapTime(old.end + delta, c.id), old.start + MIN_CLIP, Math.max(final, old.start + MIN_CLIP)) - c.start;
    c.sourceOut = c.sourceIn + spanOf(c);
    placeClip(node, c, px);
  }, (ev, cancelled) => {
    if (cancelled) { Object.assign(c, before.clips.find(x => x.id === c.id)); refresh(); return; }
    if (Math.abs(c.start - old.start) < 1e-4 && Math.abs(endOf(c) - old.end) < 1e-4) return;
    checkpoint(before);
    delete c.whole;
    state.selected = c.id;
    settle(before, true);
    recalcDuration();
    refresh();
  });
}
const labelOf = c => c.kind === "text" ? c.text : c.kind === "fx" ? LAYER_FX[c.fx?.type] || "Hiệu ứng" : c.kind === "scene" ? nameOf(c.scene) : c.name;
function placeClip(node, c, px) {
  const width = Math.max(10, c.duration * px);
  node.style.left = c.start * px + "px";
  node.style.width = width + "px";
  /* Vùng chạm tới 44px, thu lại khi đoạn quá ngắn để vẫn còn chỗ nắm kéo. */
  node.style.setProperty("--handle", Math.min(state.selected === c.id ? 44 : 22, width / 3) + "px");
  node.querySelector(".clip-head").textContent = (c.pinned ? "🔒 " : "") + labelOf(c) + " · " + fmt(c.duration) + ((c.speed || 1) !== 1 ? " · " + Number(c.speed.toFixed(2)) + "×" : "");
}
function filmOf(c, px) {
  const file = getFile(c.fileId);
  if (!isVisual(c) || !file?.thumbs?.length) return { audio: "♫ Âm thanh", image: "▧ Ảnh", video: "▶ Video", text: "T Chữ", color: "", fx: "", scene: "" }[c.kind];
  const count = Math.max(1, Math.min(40, Math.ceil(c.duration * px / 56)));
  return Array.from({ length: count }, (_, i) => '<i style="background-image:url(' + thumbAt(file, c.sourceIn + spanOf(c) * (i + 0.5) / count) + ')"></i>').join("");
}
function clipNode(c, px) {
  const fx = c.fx && c.fx.type !== "none", soft = c.transition && c.transition !== "none", badges = (c.ramp?.points ? `<b class="rp" title="Uốn tốc độ: ${RAMPS[c.ramp.type][0]}">∿</b>` : "") + (soft ? `<b title="${TRANSITIONS[c.transition]}">⧓</b>` : "") + (fx ? `<b class="fx" title="${EFFECTS[c.fx.type]}">✧</b>` : "") + (c.grade ? `<b class="gr${grade.manual(c) ? " hand" : ""}" title="${grade.manual(c) ? "Màu đã chỉnh tay" : "Đã chỉnh màu"}">◐</b>` : "");
  const node = el(`<div class="clip ${c.kind}${state.selected === c.id || inGroup(c) ? " selected" : ""}${inGroup(c) ? " grouped" : ""}" data-clip="${c.id}"${c.sfx ? " data-sfx" : ""}${c.vo ? " data-vo" : ""}><button class="trim left" type="button" aria-label="Cắt đầu đoạn"></button><div class="clip-head"></div><div class="film">${filmOf(c, px)}</div>${c.kind === "audio" && !c.sfx && !c.split ? musicPanel.marks(c, px) : ""}<span class="badges">${badges}</span><button class="trim right" type="button" aria-label="Cắt cuối đoạn"></button></div>`);
  placeClip(node, c, px);
  for (const k of c.keys || []) if (k.t > -0.02 && k.t < c.duration + 0.02) {
    const m = el(`<button type="button" class="kf" style="left:${Math.min(Math.max(k.t * px, 9), Math.max(9, c.duration * px - 9))}px" aria-label="Keyframe tại ${fmt(c.start + k.t)}"></button>`);
    m.addEventListener("pointerdown", e => e.stopPropagation());
    m.addEventListener("click", e => { e.stopPropagation(); stopPlayback(); selectClip(c); setPlayhead(keyTime(c, k.t)); });
    node.append(m);
  }
  node.addEventListener("pointerdown", e => { if (!e.target.closest(".trim")) startMove(e, node, c, px); });
  node.addEventListener("click", e => { if (node.dataset.dragged) return; if (state.tool === "blade") { splitAt(c, bladeTime(e)); return; } if (e.shiftKey || e.metaKey || e.ctrlKey || state.picking) togglePick(c); else { selectClip(c); openFor(c); } });
  for (const h of node.querySelectorAll(".trim")) h.addEventListener("pointerdown", e => startTrim(e, h, node, c, px));
  return node;
}
function selectClip(c) {
  state.selected = c.id;
  state.picked = new Set([c.id]);
  if (!state.playing && (state.playhead < c.start || state.playhead >= endOf(c))) setPlayhead(c.start);
  renderTimeline();
  renderInspector();
  vfxPanel.render();
  modes.render();
  grade.render();
}

/* ---------- Vẽ dòng thời gian ---------- */
const TRACK_ACTIONS = [["lock", "locked", "Khóa lớp"], ["hide", "hidden", "Ẩn lớp"], ["mute", "muted", "Tắt tiếng"]];
function renderRuler(px, width) {
  const ruler = $("editorRuler"), beat = state.auto?.beat;
  ruler.style.width = width + "px";
  ruler.replaceChildren();
  for (let t = 0, step = Math.max(1, Math.round(60 / px)); t <= state.duration; t += step) ruler.append(el(`<span class="mark mono" style="left:${t * px}px">${fmt(t).slice(0, 5)}</span>`));
  if (beat?.bpm) for (let t = beat.offset || 0, i = 0; t < contentEnd() && i < 600; t += 60 / beat.bpm, i++) ruler.append(el(`<i class="beat${i % 4 ? "" : " bar"}" style="left:${t * px}px"></i>`));
  for (const t of state.marks) {
    const m = el(`<button type="button" class="flag" style="left:${t * px}px" title="Dấu ${fmt(t)}" aria-label="Dấu tại ${fmt(t)}">${ICONS.flag}</button>`);
    m.addEventListener("pointerdown", e => e.stopPropagation());
    m.addEventListener("click", () => { stopPlayback(); setPlayhead(t); });
    ruler.append(m);
  }
  for (const c of state.clips) if (c.why) {
    const m = el(`<button type="button" class="ai-mark" style="left:${c.start * px}px" title="${esc(c.why)}" aria-label="Ghi chú AI: ${esc(c.why)}">◆</button>`);
    m.addEventListener("pointerdown", e => e.stopPropagation());
    m.addEventListener("click", () => { state.selected = c.id; setPlayhead(c.start); renderTimeline(); renderInspector(); grade.render(); toast(c.why); });
    ruler.append(m);
  }
}
/* Chạm vào thanh nào thì sang đúng mục của thanh đó: màu sang mục Màu; hình, chữ, hiệu ứng, nhạc sang mục Dựng. */
function openFor(c) {
  if (state.busy) return;
  const want = c.kind === "color" ? 3 : 2;
  if (state.step !== want) goStep(want);
  if (want === 2) showPane(c.kind === "scene" ? "vfx" : "clip");
  document.body.classList.remove("open-left");
  document.body.classList.add("open-right");
}
function openMusic(jump = true) {
  const c = musicPanel.music()[0], track = getTrack(c?.trackId) || state.tracks.find(t => t.kind === "audio" && !["s1", "o1"].includes(t.id));
  if (jump || !c) { focused = track.id; state.selected = c?.id || null; }
  state.picked = new Set();
  if (state.step !== 2) goStep(2);
  showPane("clip");
  if (jump) document.body.classList.add("open-right");
  refresh();
}
/* Chạm tên lớp: mở bảng riêng của lớp đó để thêm, làm lại hoặc xóa. */
let focused = null;
function focusLayer(id) {
  if (getTrack(id)?.kind === "color") { const own = state.clips.filter(c => c.trackId === id), at = own.find(c => state.playhead >= c.start && state.playhead < endOf(c)) || own[0]; focused = null; if (at) state.selected = at.id; else if (getClip(state.selected)?.kind === "color") state.selected = null; goStep(3); document.body.classList.add("open-right"); refresh(); return; }
  focused = id; state.selected = null; state.picked = new Set(); if (state.step === 3) goStep(2); showPane(getTrack(id)?.kind === "scene" ? "vfx" : "clip"); document.body.classList.add("open-right"); refresh(); }
function renderTimeline() {
  const tracks = $("editorTracks"), px = state.zoom, width = Math.max(600, state.duration * px + $("editorTimelineScroll").clientWidth * 0.3);
  renderRuler(px, width);
  tracks.replaceChildren();
  tracks.style.width = LABEL_W + width + "px";
  for (const track of stackOrder(state.tracks)) {
    const layer = layerOf(track, state.tracks), acts = TRACK_ACTIONS.filter(([a]) => a !== "mute" || !["text", "color", "fx", "scene"].includes(track.kind));
    const row = el(`<div class="track k-${layer}${focused === track.id && !state.selected ? " focus" : ""}${track.muted ? " muted" : ""}${track.hidden ? " hid" : ""}${track.locked ? " locked" : ""}" data-track="${track.id}"><div class="track-head"><button type="button" class="layer-name" data-layer="${layer}" title="${esc(track.name)}: chạm để thêm, làm lại hoặc xóa" aria-label="Lớp ${esc(track.name)}"><i>${ICONS[LAYERS[layer][1]]}</i>${esc(LAYERS[layer][0])}</button>${acts.map(([act, key, label]) => `<button type="button" data-act="${act}" aria-label="${label}" aria-pressed="${track[key]}">${ICONS[act + (track[key] ? "On" : "Off")]}</button>`).join("")}</div><div class="lane" style="width:${width}px;--second:${px}px"></div></div>`), lane = row.lastChild;
    row.querySelector(".layer-name").addEventListener("click", () => focusLayer(track.id));
    for (const [act, key] of acts) row.querySelector(`[data-act="${act}"]`).addEventListener("click", () => { checkpoint(); track[key] = !track[key]; refresh(); });
    lane.addEventListener("click", e => { if (e.target === lane && track.kind === "audio" && !["s1", "o1"].includes(track.id) && !state.picking) { focusLayer(track.id); setPlayhead((e.clientX - lane.getBoundingClientRect().left) / px); return; } if (e.target === lane && !clips.length && ["color", "fx", "scene", "text", "audio"].includes(track.kind) && !state.picking) { focusLayer(track.id); return; } if (e.target === lane) setPlayhead((e.clientX - lane.getBoundingClientRect().left) / px); });
    const clips = state.clips.filter(c => c.trackId === track.id);
    if (clips.length) lane.append(...clips.map(c => clipNode(c, px)));
    else lane.innerHTML = '<span class="lane-empty">' + { video: "Kéo hoặc thêm file quay vào đây", over: "Kéo cảnh lên đây để chồng hình", text: "Chữ", color: "Lớp màu phủ lên phim", fx: "Hiệu ứng phủ lên phim", scene: "Chạm để nhờ AI làm 3D, khói, lửa, hạt sáng", music: "Nhạc và âm thanh nằm ở đây", voice: "Chạm để thu hoặc thêm giọng đọc", sfx: "Tiếng động" }[layer] + "</span>";
    tracks.append(row);
  }
  paintPicks();
  updateTimeLabels();
}

/* ---------- Chỉnh tay cảnh đang chọn ---------- */
const field = (label, control) => `<label class="field"><span>${label}</span>${control}</label>`;
const numberField = (id, label, value) => field(label, `<input id="${id}" type="number" inputmode="decimal" min="0" step="any" value="${value.toFixed(2)}">`);
const selectField = (id, label, options, value) => field(label, `<select id="${id}">${optionList(options, value)}</select>`);
const TEXT_POSITIONS = { top: "Trên", center: "Giữa", bottom: "Dưới", lower: "Góc dưới trái" }, TEXT_LOOKS = { outline: "Đậm viền đen", box: "Nền đen", plain: "Đậm đổ bóng", elegant: "Thanh lịch" };
/* Cảnh do AI dựng nhớ lại giá trị ban đầu để biết chỗ nào đã chỉnh tay và khôi phục được. */
const AI_KEYS = ["fileId", "name", "kind", "sourceIn", "sourceOut", "transition", "fx", "speed", "ramp"];
const handEdited = c => !!c.aiBase && AI_KEYS.some(k => JSON.stringify(c[k] ?? null) !== JSON.stringify(c.aiBase[k] ?? null));
/* Nhiều cảnh cùng lúc: đổi chuyển cảnh, hiệu ứng, tắt tiếng cho cả nhóm. */
let lastGroup = 0;
function renderGroupInspector(list, body) {
  const pictures = list.filter(isVisual), same = get => { const v = new Set(pictures.map(get)); return v.size === 1 ? [...v][0] : ""; }, mixed = map => ({ "": "Đang khác nhau", ...map });
  body.innerHTML = `<h4>Đã chọn ${list.length} cảnh</h4><p class="hint mono">${fmt(list.reduce((s, c) => s + c.duration, 0))}</p>` + (pictures.length ? selectField("groupTransition", "Chuyển cảnh cho cả nhóm", mixed(TRANSITIONS), same(c => c.transition || "none")) + selectField("groupFx", "Hiệu ứng cho cả nhóm", mixed(EFFECTS), same(c => c.fx?.type || "none")) + selectField("groupFit", "Khung hình", mixed({ contain: "Hiện đủ hình", cover: "Lấp đầy khung" }), same(c => c.fit || "contain")) + selectField("groupStab", "Ổn định hình cho cả nhóm", mixed(Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, v[0]]))), same(c => c.stab?.level || "off")) + '<div class="row"><button type="button" class="btn" id="groupMute">Tắt tiếng nhóm</button><button type="button" class="btn" id="groupSound">Bật tiếng nhóm</button></div>' : "") + '<p class="hint">Kéo một cảnh trong nhóm để dời cả nhóm.</p>';
  const change = (id, type, apply) => $(id)?.addEventListener(type, () => { if (pictures.some(isLocked)) { toast("Trong nhóm có lớp đang khóa."); return; } checkpoint(); for (const c of pictures) apply(c); refresh(); });
  if (pictures.length) body.append(applyBar({ id: "groupApply", label: `Áp dụng cho ${pictures.length} cảnh`, onApply: async () => {
    if (pictures.some(isLocked)) { toast("Trong nhóm có lớp đang khóa."); return; }
    const v = Object.fromEntries(["groupTransition", "groupFx", "groupFit", "groupStab"].map(k => [k, $(k).value]));
    checkpoint();
    for (const c of pictures) { if (v.groupTransition) c.transition = v.groupTransition; if (v.groupFx) c.fx = { type: v.groupFx, amount: c.fx?.amount || 50 }; if (v.groupFit) c.fit = v.groupFit; }
    const list = pictures.filter(c => c.kind === "video" && v.groupStab && (c.stab?.level || "off") !== v.groupStab);
    refresh();
    if (list.length) { const kept = [...state.history]; await steadyClips(list, v.groupStab); state.history = kept; updateHistoryButtons(); }
    toast(`Đã áp dụng cho ${pictures.length} cảnh.`);
  } }));
  change("groupMute", "click", c => { c.muted = true; });
  change("groupSound", "click", c => { c.muted = false; });
}
/* Ổn định một hoặc nhiều cảnh. Phép sửa nằm trong cảnh, tệp gốc không bị đụng tới. */
async function steadyClips(list, level) {
  if (state.busy) { toast("Đang xử lý việc khác, chờ một chút."); refresh(); return; }
  const before = snap();
  if (level === "off") { checkpoint(before); for (const c of list) delete c.stab; refresh(); return; }
  const done = [];
  let failed = 0;
  await job(async (say, bar, signal) => {
    for (const [i, c] of list.entries()) {
      say(list.length > 1 ? `Đang ổn định cảnh ${i + 1}/${list.length}…` : "Đang ổn định hình…");
      const made = await stabilizeClip(c, getFile(c.fileId), spanOf(c), level, { signal, tick: p => bar((i + p) / list.length) });
      if (made) done.push([c, made]); else failed++;
    }
  });
  if (done.length) { checkpoint(before); for (const [c, s] of done) { const now = getClip(c.id); if (now) now.stab = s; } }
  refresh();
  if (failed) toast(done.length ? `Đã ổn định ${done.length} cảnh, ${failed} cảnh rung quá mức cho phép.` : level === "high" ? "Cảnh này rung quá mạnh, không cứu được mà không mất nhiều hình." : "Cảnh này rung mạnh hơn mức đã chọn. Thử “Mượt nhất”.");
  else if (done.length) toast(done.length > 1 ? `Đã ổn định ${done.length} cảnh.` : "Đã ổn định hình.");
}
/* Lựa chọn của cả lớp: chỉnh trước, bấm Áp dụng thì AI mới làm. */
const wishes = { speed: "auto", steady: true, recut: false, fxKind: "", fxLevel: 50 };
function layerWish(kind, body) {
  const box = el('<div class="wish"></div>');
  body.append(box);
  if (kind === "video") {
    box.innerHTML = selectField("wishSpeed", "Tốc độ các cảnh", { keep: "Giữ nguyên", ...SPEEDS }, wishes.speed) + `<label class="check"><input type="checkbox" id="wishSteady"${wishes.steady ? " checked" : ""}><span>Ổn định các cảnh bị rung</span></label><label class="check"><input type="checkbox" id="wishCut"${wishes.recut ? " checked" : ""}><span>Chọn cảnh và cắt dựng lại từ đầu</span></label>`;
    $("wishSpeed").addEventListener("change", e => { wishes.speed = e.target.value; });
    $("wishSteady").addEventListener("change", e => { wishes.steady = e.target.checked; });
    $("wishCut").addEventListener("change", e => { wishes.recut = e.target.checked; });
    return { label: "Áp dụng cho lớp hình", run: () => { const parts = [wishes.speed !== "keep" && "speed", wishes.steady && "steady"].filter(Boolean); if (wishes.recut) auto.recut({ speed: wishes.speed, steady: wishes.steady }); else if (parts.length) auto.redo(parts, { mode: wishes.speed }); else toast("Chọn ít nhất một việc cần làm."); } };
  }
  if (kind === "fx") {
    box.innerHTML = selectField("wishFx", "Hiệu ứng", { "": "AI tự chọn theo từng cảnh", ...Object.fromEntries(Object.entries(LAYER_FX).map(([k, v]) => [k, v + ", cả phim"])) }, wishes.fxKind) + '<div id="wishFxLevel"></div>';
    $("wishFx").addEventListener("change", e => { wishes.fxKind = e.target.value; });
    $("wishFxLevel").replaceWith(slider({ id: "wishFxLevel", label: "Mức độ", min: 5, max: 100, unit: "%", base: 50, value: wishes.fxLevel, onInput: v => { wishes.fxLevel = v; } }).el);
    return { label: "Áp dụng hiệu ứng", run: () => auto.redo(["fx"], { fx: { type: wishes.fxKind, amount: wishes.fxLevel } }) };
  }
  if (kind === "text") {
    box.innerHTML = field("Chữ của tôi, mỗi dòng một câu", `<textarea id="wishText" rows="4" maxlength="600">${esc($("autoLines").value)}</textarea>`) + '<p class="hint">AI rải các câu theo nhát cắt và chọn kiểu chữ hợp phim.</p>';
    $("wishText").addEventListener("input", e => { $("autoLines").value = e.target.value; $("autoLines").dispatchEvent(new Event("input")); });
    return { label: "Áp dụng chữ", run: () => { if ($("autoText").value === "none") $("autoText").value = "mine"; auto.redo(["text"]); } };
  }
  box.remove();
  return null;
}
/* Bảng của một lớp: phần nào chưa ưng thì làm lại riêng phần đó. */
function renderLayer(track, body) {
  if (layerOf(track, state.tracks) === "voice") { voice.render(body); return; }
  if (layerOf(track, state.tracks) === "music") { musicPanel.render(body, track); return; }
  const kind = layerOf(track, state.tracks), own = state.clips.filter(c => c.trackId === track.id), same = state.tracks.filter(t => layerOf(t, state.tracks) === kind);
  body.innerHTML = `<h4>Lớp ${esc(LAYERS[kind][0])}${same.length > 1 ? " " + (same.indexOf(track) + 1) : ""}</h4><p class="hint">${own.length ? own.length + " đoạn" : "Đang trống"}</p><div class="tiles">${kind === "video" ? "" : tile("layerAdd", "plus", "Thêm", kind === "over" ? "Thêm file vào lớp này" : "Thêm vào lớp này tại đầu phát")}${tile("layerNew", "layer", "Lớp mới", "Thêm một lớp nữa để chồng lên")}${tile("layerClear", "trash", "Xóa hết", "Xóa mọi đoạn trong lớp này", own.length ? "" : " disabled")}</div>`;
  const wish = layerWish(kind, body);
  if (wish) body.append(applyBar({ id: "layerApply", label: wish.label, onApply: () => { if (track.locked) { toast("Lớp đang khóa. Mở khóa để chỉnh sửa."); return; } wish.run(); } }));
  const click = (id, fn, free = false) => $(id)?.addEventListener("click", () => { if (track.locked && !free) { toast("Lớp đang khóa. Mở khóa để chỉnh sửa."); return; } fn(); });
  click("layerAdd", () => ({ text: () => addText(track.id), color: () => addAdjust("color", track.id), fx: () => addAdjust("fx", track.id), sfx: addSfx, music: () => pickFiles("audio/*", false, l => addTo(track, l)), over: () => pickFiles("video/*,image/*", false, l => addTo(track, l)) })[kind]());
  click("layerNew", addTrack, true);
  click("layerClear", () => { const before = snap(); stopPlayback(); checkpoint(before); state.clips = state.clips.filter(c => c.trackId !== track.id); const spare = same.length > 1 && !["v1", "t1", "a1", "c1", "e1", "d1", "s1", "o1"].includes(track.id); if (spare) { state.tracks = state.tracks.filter(t => t !== track); focused = null; } recalcDuration(); refresh(); toast("Đã xóa lớp. Bấm ↶ để lấy lại."); });
}
/* Đặt file mới vào đúng lớp đang mở, bắt đầu ở đầu phát. */
async function addTo(track, list) {
  const [file] = await readFiles(list);
  if (!file) return;
  if ((kindOf(file.type) === "audio") !== (track.kind === "audio")) { toast("Loại file này không hợp với lớp đang chọn."); return; }
  stopPlayback();
  checkpoint();
  const kind = kindOf(file.type), duration = kind === "image" ? 4 : file.duration, upper = track.kind === "video" && track !== mainTrack(), c = { id: uid(), fileId: file.id, name: file.name, trackId: track.id, duration, sourceIn: 0, sourceOut: duration, kind, ...(upper && { pose: { ...PLACES.tr[1] } }) };
  c.start = freeStart(track.id, state.playhead, duration, c.id);
  state.clips.push(c);
  state.selected = c.id;
  recalcDuration();
  renderAll();
}
/* Tìm lớp còn trống cùng loại ở khoảng thời gian đó; hết chỗ thì mở thêm lớp để chồng lên. */
function laneFor(kind, start, duration, prefer = "") {
  const own = getTrack(prefer), free = own && !own.locked && roomFor([own], state.clips, kind, start, duration) || roomFor(kind === "video" ? state.tracks.filter(t => t !== mainTrack()) : state.tracks, state.clips, kind, start, duration);
  return (free || makeTrack(kind)).id;
}
function addAdjust(kind, prefer = "") {
  const end = contentEnd();
  if (!end) { toast("Thêm cảnh trước rồi mới phủ lớp này."); return; }
  stopPlayback();
  checkpoint();
  const c = placeAdjust(kind, kind === "color" ? { tone: "warm", whole: true, start: 0, duration: end } : { start: Math.min(state.playhead, Math.max(0, end - 0.5)), duration: Math.min(3, Math.max(0.5, end - state.playhead)) }, prefer);
  state.selected = c.id;
  recalcDuration();
  refresh();
  openFor(c);
}
/* Dùng chung cho nút thêm và cho tự động dựng; không tự lưu bước hoàn tác. */
function placeAdjust(kind, { start, duration, tone = "", grade: g = null, name = "", type = "glow", amount = 50, ...more }, prefer = "") {
  const c = { id: uid(), fileId: null, kind, trackId: laneFor(kind, start, duration, prefer), start, duration, sourceIn: 0, sourceOut: duration, ...(kind === "color" ? { tone, name: name || TONES[tone]?.[0] || "Màu", grade: g || layerGrade({ tone }) } : kind === "scene" ? { name: "3D & VFX" } : { name: "Hiệu ứng", fx: { type, amount } }), ...more };
  state.clips.push(c);
  return c;
}
/* Đưa cảnh ở lớp chính lên lớp trên, thu nhỏ vào góc để thấy cả hình dưới. */
function raiseClip(c) {
  if (state.clips.filter(x => x.trackId === c.trackId).length < 2) { toast("Cần ít nhất hai cảnh ở lớp hình để chồng lên nhau."); return; }
  const before = snap();
  stopPlayback();
  checkpoint(before);
  const at = c.start, id = laneFor("video", at, c.duration);
  c.trackId = id;
  if (!c.keys?.length) c.pose = { ...PLACES.tr[1] };
  c.transition = "none";
  settle(before);
  /* Lớp chính vừa dồn lại: đặt cảnh lên đúng chỗ cũ nếu bên dưới còn hình. */
  const below = state.clips.filter(x => x.trackId === mainTrack().id).reduce((m, x) => Math.max(m, endOf(x)), 0);
  c.start = freeStart(id, Math.max(0, Math.min(at, below - c.duration)), c.duration, c.id);
  recalcDuration();
  refresh();
}
/* Mỗi lần mở một đoạn thì nhớ trạng thái ban đầu, để Hủy trả lại được và để biết đã đổi những gì. */
let edit = null, editScope = "one";
const SHARED = { video: ["fx", "transition", "fit", "muted", "volume", "pose", "keys", "ease", "ramp", "speed", "stab"], image: ["fx", "transition", "fit", "pose", "keys", "ease"], text: ["position", "font", "look", "anim", "size", "color"], fx: ["fx"] };
const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), closeDrawer = () => document.body.classList.remove("open-right");
function clipBar(c) {
  if (edit?.id !== c.id) edit = { id: c.id, base: structuredClone(c) };
  const word = c.kind === "text" ? "chữ" : c.kind === "fx" ? "hiệu ứng" : "cảnh";
  return applyBar({ id: "clipApply", scopes: { one: c.kind === "fx" ? "Đoạn này" : word === "chữ" ? "Chữ này" : "Cảnh này", all: "Mọi " + word }, scope: editScope, onScope: v => { editScope = v; }, onCancel: () => {
    const base = edit.base, moved = Math.abs(base.duration - c.duration) > 1e-4;
    if (sameValue({ ...base, start: 0, trackId: "" }, { ...c, start: 0, trackId: "" })) { toast("Chưa đổi gì ở đoạn này."); return; }
    checkpoint();
    const keep = { start: c.start, trackId: c.trackId, ...(moved && { duration: c.duration, sourceIn: c.sourceIn, sourceOut: c.sourceOut }) };
    for (const k of Object.keys(c)) delete c[k];
    Object.assign(c, structuredClone(base), keep);
    refresh();
    toast("Đã trả lại như lúc mở.");
  }, onApply: async scope => {
    if (lockedNotice(c)) return;
    const keys = SHARED[c.kind].filter(k => !sameValue(edit.base[k], c[k]));
    if (scope === "all") {
      const list = state.clips.filter(x => x !== c && !isLocked(x) && !x.pinned && (isVisual(c) ? isVisual(x) && (x.trackId === mainTrack().id) === (c.trackId === mainTrack().id) : x.kind === c.kind));
      if (!keys.length) { toast(`Bạn chưa đổi gì ở ${word} này nên chưa có gì để áp dụng cho mọi ${word}.`); return; }
      if (!list.length) toast(`Chỉ có một ${word}.`);
      stopPlayback();
      checkpoint();
      for (const x of list) {
        for (const k of keys) if (!["ramp", "speed", "stab"].includes(k) && SHARED[x.kind].includes(k)) { if (c[k] === undefined) delete x[k]; else x[k] = structuredClone(c[k]); }
        if (x.kind === "video" && c.kind === "video" && keys.some(k => k === "ramp" || k === "speed")) { setRamp(x, null); setSpeed(x, c.speed || 1); if (c.ramp) setRamp(x, structuredClone(c.ramp)); }
      }
      edit = null;
      refresh();
      if (keys.includes("stab")) { const kept = [...state.history]; await steadyClips(list.filter(x => x.kind === "video"), c.stab?.level || "off"); state.history = kept; updateHistoryButtons(); }
      toast(`Đã áp dụng cho ${list.length + 1} ${word}.`);
    } else { edit = null; refresh(); toast(keys.length ? `Đã áp dụng vào ${word} này.` : `Đã giữ ${word} này như hiện tại.`); }
    closeDrawer();
  } });
}
function renderInspector() {
  const c = getClip(state.selected), body = $("editorInspectorContent"), many = group();
  if (many.length !== lastGroup) { if (many.length > 1) showPane("clip"); lastGroup = many.length; }
  if (many.length) { renderGroupInspector(many, body); return; }
  if (!c) { const t = getTrack(focused); if (t) renderLayer(t, body); else body.innerHTML = '<p class="hint">Chạm một cảnh trên dòng thời gian để chỉnh, hoặc chạm tên lớp để làm lại cả lớp.</p>'; return; }
  focused = null;
  if (c.vo) { voice.render(body); return; }
  if (c.kind === "audio" && !c.sfx && getFile(c.fileId)) { musicPanel.render(body, getTrack(c.trackId), c); return; }
  const reach = sourceLength(c) - spanOf(c), file = getFile(c.fileId);
  let html = `<h4>${c.kind === "text" ? "Chữ" : esc(labelOf(c))}</h4><p class="hint mono">${fmt(c.duration)}</p>`;
  if (handEdited(c)) html += '<div class="hand"><span class="badge">Đã chỉnh tay</span><button type="button" class="btn" id="clipRestore" title="Khôi phục bản AI">↺ Bản AI</button></div>';
  if (c.why) html += `<p class="why">◆ ${esc(c.why)}</p>`;
  if (isVisual(c)) {
    const upper = c.trackId !== mainTrack()?.id;
    html += '<div class="tiles">' + (c.slot !== undefined ? tile("clipPin", c.pinned ? "lockOn" : "lockOff", c.pinned ? "Đã khóa" : "Khóa", c.pinned ? "Đã khóa cảnh, chạm để mở" : "Khóa cảnh này khi dựng lại", ` aria-pressed="${!!c.pinned}"`) : "") + tile("clipReplace", "swap", "Thay", "Thay bằng clip khác") + (c.kind === "video" ? tile("clipOther", "dice", "Đoạn khác", "Đổi sang đoạn khác trong tư liệu") : "") + tile("clipSplit", "split", "Tách", "Tách cảnh tại đầu phát") + (upper ? "" : tile("clipRaise", "layer", "Lên lớp", "Đưa cảnh lên lớp trên để chồng lên hình khác")) + tile("clipColor", "palette", "Màu", "Chỉnh màu riêng cảnh này") + tile("clipFxOff", "fxOff", "Gỡ FX", "Gỡ bỏ hiệu ứng", c.fx && c.fx.type !== "none" ? "" : " disabled") + (c.kind === "video" ? flipTile("clipMuted", c.muted ? "muteOn" : "muteOff", "Tắt tiếng", "Tắt tiếng cảnh này", c.muted) : "") + '</div><div id="clipChoices" class="choices" hidden></div>';
    if (c.kind === "video" && reach > 0.05) html += field("Đoạn lấy trong file gốc", `<input id="clipMoment" type="range" min="0" max="${reach.toFixed(2)}" step="0.04" value="${c.sourceIn.toFixed(2)}">`);
    if (upper) html += selectField("clipPlace", "Vị trí trong khung", { ...(placeOf(c) ? {} : { "": "Tự đặt" }), ...Object.fromEntries(Object.entries(PLACES).map(([k, v]) => [k, v[0]])) }, placeOf(c));
    html += '<div class="two">' + selectField("clipFx", "Hiệu ứng", EFFECTS, c.fx?.type || "none") + selectField("clipTransition", "Chuyển cảnh vào", TRANSITIONS, c.transition || "none") + (c.kind === "video" ? selectField("clipRamp", "Uốn tốc độ", rampNames(c), c.ramp?.type || "none") : "") + selectField("clipFit", "Khung hình", { contain: "Hiện đủ hình", cover: "Lấp đầy khung" }, c.fit || "contain") + (c.kind === "video" ? selectField("clipStab", c.stab && !covers(c, spanOf(c)) ? "Ổn định hình (cần làm lại)" : "Ổn định hình", Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, v[0]])), c.stab?.fileId === c.fileId ? c.stab.level : "off") : "") + '</div>' + (c.stab?.fileId === c.fileId ? `<p class="hint">Ước tính giảm rung ${Math.max(0, Math.round((1 - c.stab.after / Math.max(0.001, c.stab.before)) * 100))}%, cắt mép ${Math.round((1 - 1 / c.stab.zoom) * 100)}% khung hình.</p>` : "") + '<div id="fxAmount"></div>';
    if (c.kind === "video") html += '<div class="speed"><p class="label">Tốc độ</p><div class="seg speeds" id="speedQuick" role="group" aria-label="Chọn nhanh tốc độ"><button type="button" data-speed="auto" title="AI tự chọn nhanh, chậm hay uốn cong theo nội dung cảnh">Tự động</button>' + [0.5, 1, 1.5, 2].map(v => `<button type="button" data-speed="${v}" aria-pressed="${!c.ramp && Math.abs((c.speed || 1) - v) < 0.01}">${String(v).replace(".", ",")}×</button>`).join("") + '<button type="button" data-speed="bend" title="Uốn cong: kéo đường tốc độ lên nhanh, xuống chậm" aria-pressed="' + !!c.ramp + '">Uốn cong</button></div><div id="rampBox"></div><div id="clipSpeed"></div></div>';
    html += '<div id="poseBox"></div>';
  } else if (c.kind === "text") {
    html += field("Nội dung", `<textarea id="textBody" rows="3" maxlength="200">${esc(c.text)}</textarea>`) + '<div class="two">' + selectField("textPosition", "Vị trí", TEXT_POSITIONS, c.position) + selectField("textFont", "Phông chữ", Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [k, v[0]])), c.font || (c.look === "elegant" ? "classic" : "ui")) + selectField("textLook", "Kiểu chữ", TEXT_LOOKS, c.look) + selectField("textAnim", "Cách xuất hiện", ANIMS, c.anim || "pop") + '</div><div id="textSize"></div>' + field("Màu chữ", `<input id="textColor" type="color" value="${esc(c.color)}">`);
  } else if (c.kind === "fx") html += selectField("layerFx", "Hiệu ứng", LAYER_FX, c.fx.type) + '<div id="fxAmount"></div><p class="hint">Phủ lên mọi hình bên dưới trong đoạn này. Chồng thêm lớp để kết hợp nhiều hiệu ứng.</p>';
  else if (c.kind === "color") html += '<button type="button" class="btn wide" id="layerColor">Chỉnh ở mục Màu</button>';
  else if (c.kind === "scene") html += '<button type="button" class="btn wide" id="sceneOpen">Chỉnh ở mục 3D & VFX</button>';
  else if (c.sfx) html += selectField("clipSfx", "Đổi tiếng động", SFX, c.sfx) + '<button class="btn wide" id="sfxPlay" type="button">Nghe thử</button>';
  html += "<details class='sub'><summary>Thời gian chính xác</summary><div class='three'>" + numberField("clipStart", "Vị trí (s)", c.start) + numberField("clipIn", "Đầu nguồn", c.sourceIn) + numberField("clipOut", "Cuối nguồn", c.sourceOut) + '</div><button class="btn wide" id="applyClipTiming" type="button">Đặt thời gian này</button></details>';
  body.innerHTML = html;
  const listen = (id, type, fn) => $(id)?.addEventListener(type, e => { if (!lockedNotice(c)) fn(e.target); });
  /* Kéo thanh trượt hay gõ chữ liên tục chỉ tạo một bước hoàn tác. */
  const live = (id, apply) => { let kept = false; listen(id, "input", x => { if (!kept) { checkpoint(); kept = true; } apply(x); paint(); markDirty(); }); $(id)?.addEventListener("change", () => { kept = false; renderTimeline(); }); };
  const choose = (id, apply) => listen(id, "change", x => { checkpoint(); apply(x); refresh(); });
  listen("clipRestore", "click", () => { checkpoint(); Object.assign(c, structuredClone(c.aiBase)); refresh(); });
  listen("clipPin", "click", () => { checkpoint(); c.pinned = !c.pinned; refresh(); });
  listen("clipReplace", "click", () => showChoices(c));
  listen("clipOther", "click", () => otherMoment(c));
  listen("clipSplit", "click", splitSelected);
  listen("clipFxOff", "click", () => { checkpoint(); c.fx = { type: "none", amount: 50 }; refresh(); });
  live("clipMoment", x => { stopPlayback(); c.sourceIn = Number(x.value); c.sourceOut = c.sourceIn + spanOf(c); if (state.playhead < c.start || state.playhead >= endOf(c)) { state.playhead = shownAt = c.start; updateTimeLabels(); } });
  choose("clipFx", x => { c.fx = { type: x.value, amount: c.fx?.amount || 50 }; });
  choose("clipTransition", x => { c.transition = x.value; });
  listen("clipStab", "change", x => steadyClips([c], x.value));
  choose("clipFit", x => { c.fit = x.value; });
  choose("clipMuted", x => { c.muted = x.checked; });
  live("textBody", x => { c.text = x.value; });
  live("textColor", x => { c.color = x.value; });
  choose("textPosition", x => { c.position = x.value; });
  choose("textFont", x => { c.font = x.value; if (c.look === "elegant") c.look = "plain"; });
  choose("textAnim", x => { c.anim = x.value; });
  listen("clipColor", "click", () => { goStep(3); document.body.classList.add("open-right"); });
  listen("sceneOpen", "click", () => openFor(c));
  listen("clipRaise", "click", () => raiseClip(c));
  choose("clipPlace", x => { if (PLACES[x.value]) { delete c.keys; c.pose = { ...PLACES[x.value][1] }; } });
  choose("layerFx", x => { c.fx = { ...c.fx, type: x.value }; });
  listen("layerColor", "click", () => goStep(3));
  for (const b of document.querySelectorAll("#speedQuick button")) b.addEventListener("click", async () => {
    if (lockedNotice(c)) return;
    const v = b.dataset.speed;
    if (v === "auto") { await auto.redo(["speed"], { clips: [c], mode: "auto" }); return; }
    checkpoint();
    if (v === "bend") setRamp(c, c.ramp || makeRamp("hero")); else { setRamp(c, null); setSpeed(c, Number(v)); }
    refresh();
  });
  choose("clipRamp", x => setRamp(c, x.value === "none" ? null : x.value === "custom" ? { type: "custom", points: c.ramp?.points || Array(POINTS).fill(1) } : makeRamp(x.value)));
  listen("clipSfx", "change", async x => { const file = await sfxFile(x.value); checkpoint(); Object.assign(c, { sfx: x.value, fileId: file.id, name: SFX[x.value], duration: Math.min(file.duration, SFX_LENGTH[x.value]), sourceIn: 0 }); c.sourceOut = c.duration; recalcDuration(); refresh(); });
  listen("sfxPlay", "click", () => playSfxOnce(c));
  if ($("rampBox") && c.ramp?.points) drawRampEditor($("rampBox"), c);
  choose("textLook", x => { c.look = x.value; });
  const put = (host, options, apply) => { if ($(host)) $(host).replaceWith(slider({ ...options, id: host, onStart: () => checkpoint(), onInput: v => { apply(v); paint(); }, onEnd: () => refresh() }).el); };
  if (c.fx && c.fx.type !== "none") put("fxAmount", { label: "Cường độ hiệu ứng", min: 0, max: 100, unit: "%", base: c.aiBase?.fx?.amount ?? 50, value: c.fx.amount }, v => { c.fx = { ...c.fx, amount: v }; });
  put("clipSpeed", { label: "Chỉnh tốc độ", min: 0.25, max: 4, step: 0.05, unit: "×", base: c.aiBase?.speed || 1, value: c.speed || 1 }, v => setSpeed(c, v));
  if ($("poseBox")) drawPose($("poseBox"), c);
  put("textSize", { label: "Cỡ chữ", min: 3, max: 18, step: 0.5, base: 7, value: c.size }, v => { c.size = v; });
  if (isVisual(c) || c.kind === "text" || c.kind === "fx") body.append(clipBar(c));
  listen("applyClipTiming", "click", () => {
    const num = (id, fallback) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? Math.max(0, v) : fallback; };
    const max = sourceLength(c), inn = clamp(num("clipIn", c.sourceIn), 0, max - MIN_CLIP), out = clamp(num("clipOut", c.sourceOut), inn + MIN_CLIP, max);
    checkpoint();
    c.sourceIn = inn;
    c.sourceOut = out;
    c.duration = (out - inn) / speedOf(c);
    c.start = freeStart(c.trackId, num("clipStart", c.start), c.duration, c.id);
    recalcDuration();
    refresh();
  });
}
/* ---------- Keyframe ---------- */
const POSES = { zoom: ["Phóng", 20, 400, 1, "%", 100], x: ["Ngang", -100, 100, 0.5, "%", 100], y: ["Dọc", -100, 100, 0.5, "%", 100], rot: ["Xoay", -180, 180, 0.5, "°", 1], alpha: ["Độ rõ", 0, 100, 1, "%", 100] };
let poseUi = null;
const keyTime = (c, t) => clamp(c.start + t, c.start, endOf(c) - 0.02), inside = c => clamp(state.playhead - c.start, 0, c.duration);
function drawPose(host, c) {
  const keys = c.keys?.length || 0, bars = {};
  host.className = "pose";
  host.innerHTML = `<p class="label">Keyframe</p><div class="nav"><button type="button" class="btn" id="keyPrev" aria-label="Keyframe trước">‹</button><button type="button" class="btn" id="keyHere"></button><button type="button" class="btn" id="keyNext" aria-label="Keyframe sau">›</button></div>${selectField("keyMove", "Chuyển động dựng sẵn", { "": keys ? "Giữ keyframe hiện tại" : "Không", ...(keys && { off: "Bỏ hết keyframe" }), ...Object.fromEntries(Object.entries(MOVES).map(([k, v]) => [k, v[0]])) }, "")}${keys > 1 ? selectField("keyEase", "Độ mượt", EASES, c.ease || "flow") : ""}<div id="poseBars"></div><p class="hint">Đặt keyframe, đưa đầu phát tới chỗ khác rồi kéo thanh trượt: LisCine tự thêm keyframe mới và nối mượt.</p>`;
  for (const [p, [label, min, max, step, unit, by]] of Object.entries(POSES)) {
    bars[p] = slider({ id: "pose-" + p, label, min, max, step, unit, base: p === "zoom" || p === "alpha" ? 100 : 0, value: poseAt(c, inside(c))[p] * by, onStart: () => { stopPlayback(); checkpoint(); }, onInput: v => { if (c.keys?.length) c.keys = withKey(c, inside(c), { [p]: v / by }); else c.pose = { ...c.pose, [p]: v / by }; paint(); paintKeyButton(c); }, onEnd: () => refresh() });
    $("poseBars").append(bars[p].el);
  }
  poseUi = { id: c.id, bars, by: Object.fromEntries(Object.entries(POSES).map(([k, v]) => [k, v[5]])) };
  $("keyHere").addEventListener("click", () => toggleKey(c));
  const jump = way => { const list = (c.keys || []).map(k => k.t).filter(t => t > -0.02 && t < c.duration + 0.02 && (way > 0 ? t > inside(c) + 0.06 : t < inside(c) - 0.06)), t = way > 0 ? Math.min(...list) : Math.max(...list); if (list.length) { stopPlayback(); setPlayhead(keyTime(c, t)); } };
  $("keyPrev").addEventListener("click", () => jump(-1));
  $("keyNext").addEventListener("click", () => jump(1));
  $("keyMove").addEventListener("change", e => { if (lockedNotice(c)) return; checkpoint(); delete c.pose; if (e.target.value === "off") delete c.keys; else if (e.target.value) c.keys = makeMove(e.target.value, c.duration); refresh(); });
  $("keyEase")?.addEventListener("change", e => { checkpoint(); c.ease = e.target.value; refresh(); });
  paintKeyButton(c);
}
function paintKeyButton(c) { const b = $("keyHere"), here = keyNear(c, inside(c)); if (!b) return; b.textContent = here ? "◆ Bỏ keyframe này" : "◇ Đặt keyframe"; b.setAttribute("aria-pressed", String(!!here)); }
/* Đầu phát đi tới đâu, thanh trượt hiện đúng giá trị ở đó. */
function syncPose() {
  const c = poseUi && getClip(poseUi.id);
  if (!c || state.playing || !$("poseBars")) return;
  const now = poseAt(c, inside(c));
  for (const p in poseUi.bars) poseUi.bars[p].set(now[p] * poseUi.by[p]);
  paintKeyButton(c);
}
function toggleKey(c = null) {
  const chosen = getClip(state.selected);
  c ||= chosen && isVisual(chosen) && state.playhead >= chosen.start - 1e-3 && state.playhead <= endOf(chosen) + 1e-3 ? chosen : activeVisual(state.playhead);
  if (!c) { toast("Đưa đầu phát vào cảnh cần đặt keyframe."); return; }
  if (lockedNotice(c)) return;
  stopPlayback();
  checkpoint();
  const u = inside(c);
  if (keyNear(c, u)) { const last = poseAt(c, u), left = withoutKey(c, u); if (left.length) c.keys = left; else { delete c.keys; const { t, ...pose } = last; c.pose = pose; } }
  else c.keys = withKey(c, u);
  state.selected = c.id;
  refresh();
}
function setSpeed(c, speed) {
  const length = getFile(c.fileId).duration;
  c.speed = 1;
  c.speed = Math.max(0.1, Math.min(speed, length / (c.duration * meanRate(c))));
  c.sourceIn = clamp(c.sourceIn, 0, Math.max(0, length - spanOf(c)));
  c.sourceOut = c.sourceIn + spanOf(c);
}
/* Uốn tốc độ quanh đúng khoảnh khắc đang ở điểm chậm nhất, để đỉnh hành động không bị trôi. */
/* Đổi tốc độ làm đoạn nguồn dài ra ngoài phần đã ổn định. */
const speedOut = c => !!c.stab && !covers(c, spanOf(c));
function setRamp(c, ramp, focus = null) {
  const at = slowest(ramp) * c.duration, key = focus ?? c.sourceIn + sourceOffset(c, c.ramp ? slowest(c.ramp) * c.duration : c.duration * 0.5);
  if (ramp) c.ramp = ramp; else delete c.ramp;
  const length = getFile(c.fileId).duration;
  c.speed ||= 1;
  if (spanOf(c) > length) c.speed *= length / spanOf(c);
  c.sourceIn = clamp(key - sourceOffset(c, ramp ? at : c.duration * 0.5), 0, Math.max(0, length - spanOf(c)));
  c.sourceOut = c.sourceIn + spanOf(c);
}
const rampNames = c => Object.fromEntries(Object.entries(RAMPS).map(([k, v]) => [k, v[0]]));
/* Đồ thị tốc độ: kéo 7 điểm lên là nhanh, xuống là chậm. */
function drawRampEditor(host, c) {
  const W = 280, H = 130, low = Math.log2(0.2), high = Math.log2(6), X = i => 14 + i / (POINTS - 1) * (W - 28), Y = v => H - 12 - (Math.log2(v) - low) / (high - low) * (H - 24);
  host.innerHTML = `<svg class="ramp" viewBox="0 0 ${W} ${H}" role="group" aria-label="Đồ thị tốc độ"><line x1="0" x2="${W}" y1="${Y(1)}" y2="${Y(1)}"/><text x="4" y="${Y(1) - 4}">1×</text><text x="4" y="14">Nhanh</text><text x="4" y="${H - 4}">Chậm</text><path/>${c.ramp.points.map((v, i) => `<circle r="7" data-i="${i}" tabindex="0" role="slider" aria-label="Điểm tốc độ ${i + 1}" aria-valuenow="${v}" aria-valuemin="0.2" aria-valuemax="6"/>`).join("")}</svg><p class="hint" id="rampHint"></p>`;
  const svg = host.firstChild, paintCurve = () => {
    const p = c.ramp.points;
    let d = "";
    for (let i = 0; i <= 60; i++) { const x = i / 60, at = x * (POINTS - 1), k = Math.min(POINTS - 2, Math.floor(at)), f = at - k, s = f * f * (3 - 2 * f); d += (i ? "L" : "M") + (14 + x * (W - 28)).toFixed(1) + " " + Y(Math.exp(Math.log(p[k]) * (1 - s) + Math.log(p[k + 1]) * s)).toFixed(1); }
    svg.querySelector("path").setAttribute("d", d);
    svg.querySelectorAll("circle").forEach((o, i) => { o.setAttribute("cx", X(i)); o.setAttribute("cy", Y(p[i])); o.setAttribute("aria-valuenow", p[i]); });
    $("rampHint").textContent = `Chậm nhất ${Math.min(...p)}×, nhanh nhất ${Math.max(...p)}×. Quay 60 khung/giây trở lên thì đoạn chậm mượt hơn.`;
  };
  const put = (i, v) => { const points = [...c.ramp.points]; points[i] = Math.round(clamp(v, 0.2, 6) * 100) / 100; setRamp(c, { type: "custom", points }); paintCurve(); paint(); };
  svg.addEventListener("pointerdown", e => {
    if (lockedNotice(c)) return;
    e.preventDefault();
    const box = svg.getBoundingClientRect(), i = clamp(Math.round(((e.clientX - box.left) / box.width * W - 14) / (W - 28) * (POINTS - 1)), 0, POINTS - 1), move = ev => put(i, 2 ** (low + (H - 12 - (ev.clientY - box.top) / box.height * H) / (H - 24) * (high - low)));
    stopPlayback();
    checkpoint();
    move(e);
    trackPointer(svg, e, move, () => refresh());
  });
  svg.addEventListener("keydown", e => { const d = { ArrowUp: 1.12, ArrowDown: 1 / 1.12 }[e.key], i = Number(e.target.dataset?.i); if (!d || !(i >= 0) || lockedNotice(c)) return; e.preventDefault(); checkpoint(); put(i, c.ramp.points[i] * d); renderTimeline(); });
  paintCurve();
}
/* Vẽ lại sau khi thay đổi dòng thời gian và cập nhật đúng khung hình đang xem. */
function refresh() {
  renderTimeline();
  renderInspector();
  vfxPanel.render();
  modes.render();
  grade.render();
  if (!state.playing) setPlayhead(state.playhead);
}
function renderAll() {
  dropPlayers(); renderMedia(); refresh(); updateHistoryButtons(); auto.render(); }
function renderEverything() { renderAll(); prep.render(); syncReference(); }
function updateTimeLabels() {
  const end = contentEnd();
  $("editorPlayhead").style.left = LABEL_W + state.playhead * state.zoom + "px";
  $("editorCurrentTime").textContent = fmt(state.playhead);
  $("editorDuration").textContent = fmt(end);
  $("editorSeek").value = String(end ? Math.round(clamp(state.playhead / end, 0, 1) * 1000) : 0);
}

/* ---------- Xem trước ---------- */
function activeVisual(t) {
  const visible = state.tracks.filter(x => x.kind === "video" && !x.hidden);
  for (const track of visible.reverse()) { const clip = state.clips.find(c => c.trackId === track.id && t >= c.start - 1e-6 && t < endOf(c) - 1e-6); if (clip) return clip; }
  return null;
}
/* Hình thấy được tại t, từ dưới lên. Cảnh che kín khung thì không cần vẽ những cảnh bên dưới. */
function fills(c) {
  const f = getFile(c.fileId), pose = c.pose || {}, [w, h] = state.aspect.split(":").map(Number);
  if (c.kind !== "video" || c.keys?.length || (pose.zoom ?? 1) < 0.999 || pose.x || pose.y || pose.rot || (pose.alpha ?? 1) < 1 || c.transition && c.transition !== "none") return false;
  return c.fit === "cover" || !f?.width || Math.abs(f.width / f.height / (w / h) - 1) < 0.02;
}
function stackAt(t) {
  const list = state.tracks.filter(x => x.kind === "video" && !x.hidden).map(track => state.clips.find(c => c.trackId === track.id && t >= c.start - 1e-6 && t < endOf(c) - 1e-6)).filter(Boolean);
  let base = list.length - 1;
  while (base > 0 && !fills(list[base])) base--;
  return list.slice(Math.max(0, base));
}
const baseAt = t => stackAt(t)[0] || null;
const beatAt = t => { const b = state.auto?.beat, bpm = b?.bpm || 120, x = (t - (b?.offset || 0)) * bpm / 60; return x - Math.floor(x); };
const preview = createPreview({ canvas: $("editorCanvas"), holder: $("editorSources"), state, getFile, getUrl, getTrack, beatAt, overlaysAt: t => stackAt(t).slice(1), safeOf: () => state.format === "short" && state.aspect === "9:16", lutOf: c => grade.lutOf(c), onReady: () => { if (!state.playing && !state.busy) paint(); } });
let shownAt = 0;
function setAspect(name) { state.aspect = name; $("editorAspect").value = name; preview.setAspect(name); }
/* Khi đang dừng: nạp đúng nguồn tại vị trí cần xem rồi vẽ; nguồn chưa sẵn sàng thì vẽ khi tải xong. */
function paint() {
  const c = baseAt(shownAt);
  $("editorPreviewPlaceholder").hidden = state.clips.length > 0;
  $("emptyText").textContent = state.step === 3 ? "Dựng xong ở bước 2 rồi quay lại đây để chỉnh màu." : "Thêm file quay ở cột trái, hoặc chuyển phân cảnh từ bước 1 sang.";
  if (preview.show(c, shownAt, false)) { preview.draw(c, shownAt, false); grade.onFrame(); }
}
function audioPlayer(c) {
  let a = state.audioPlayers.get(c.id);
  if (!a) {
    a = new Audio(getUrl(getFile(c.fileId)));
    a.preload = "auto";
    a.dataset.editorAudio = c.id;
    a.hidden = true;
    document.body.append(a);
    state.audioPlayers.set(c.id, a);
  }
  return a;
}
/* iPad không cho đổi âm lượng của thẻ audio, nên khi cần thì cho tiếng đi qua Web Audio. */
const volumeWorks = (() => { const a = new Audio(); a.volume = 0.5; return Math.abs(a.volume - 0.5) < 0.01; })(), routes = new WeakMap();
function setLevel(a, v) {
  if (volumeWorks) { a.volume = v; return; }
  let g = routes.get(a);
  if (!g) {
    if (v > 0.999) return;
    const ctx = soundOn();
    if (!ctx) return;
    try { g = ctx.createGain(); ctx.createMediaElementSource(a).connect(g); g.connect(ctx.destination); routes.set(a, g); } catch { return; }
  }
  g.gain.value = v;
}
const audioActive = (c, t) => t >= c.start && t < endOf(c) && !getTrack(c.trackId)?.muted && !getTrack(c.trackId)?.hidden;
/* Bài đã bỏ khỏi dòng thời gian thì trả lại bộ nhớ, để Safari không giữ nhiều bài cùng lúc. */
function dropPlayers() {
  const live = new Set(state.clips.map(c => c.id));
  for (const [id, a] of state.audioPlayers) if (!live.has(id)) { a.pause(); a.removeAttribute("src"); a.load(); a.remove(); state.audioPlayers.delete(id); }
}
function syncAudio(t) {
  const spoken = voice.spans(), depth = voice.depth();
  for (const c of state.clips) {
    if (c.kind !== "audio" || c.sfx) continue;
    const a = audioPlayer(c), target = c.sourceIn + (t - c.start);
    if (!audioActive(c, t)) { if (!a.paused && !a.muted) a.pause(); continue; }
    a.muted = false;
    setLevel(a, levelAt(c, t) * (c.vo || c.split ? 1 : duckAt(spoken, t, depth)));
    if (Math.abs(a.currentTime - target) > 0.3) a.currentTime = target;
    if (a.paused) a.play().catch(() => {});
  }
}
/* Safari chỉ cho phát âm thanh đã được "mở khóa" trong lúc người dùng chạm nút Phát. */
function primeAudio() {
  for (const c of state.clips) {
    if (c.kind !== "audio" || c.sfx || audioActive(c, state.playhead)) continue;
    const a = audioPlayer(c);
    if (a.dataset.primed) continue;
    a.dataset.primed = "1";
    a.muted = true;
    a.play().then(() => { if (a.muted) { a.pause(); a.muted = false; } }).catch(() => { a.muted = false; });
  }
}
const pauseAudio = () => { for (const a of state.audioPlayers.values()) if (!a.muted) a.pause(); };
function clearAudioPlayers() { for (const a of state.audioPlayers.values()) { a.pause(); a.remove(); } state.audioPlayers.clear(); }

/* ---------- So sánh với video mẫu ---------- */
const views = { 2: "mine", 3: "mine" };
let wipeAt = 0.5;
const refFile = () => state.step === 3 && state.look?.fileId ? getFile(state.look.fileId) : sampleFile();
const refVideos = () => views[state.step] === "wipe" ? [$("refOverlay")] : views[state.step] === "side" ? [$("refSide")] : [];
function setView(mode) { views[state.step] = mode; syncReference(); paint(); }
function syncReference() {
  if (state.step === 1) return;
  const mode = views[state.step], file = refFile(), still = file && kindOf(file.type) === "image", viewer = $("viewer");
  viewer.dataset.view = mode;
  for (const id of ["editView", "colorView"]) for (const b of $(id).children) b.setAttribute("aria-pressed", String(b.dataset.view === mode));
  preview.view.before = mode === "before" ? wipeAt : null;
  $("wipe").hidden = !(mode === "before" || mode === "wipe");
  $("refOverlay").hidden = mode !== "wipe" || !file || still;
  $("refEmpty").hidden = !!file;
  $("refStill").hidden = !still;
  $("refSide").hidden = !file || still;
  if (still) $("refStill").src = getUrl(file);
  for (const v of [$("refOverlay"), $("refSide")]) {
    const url = file && !still && refVideos().includes(v) ? getUrl(file) : "";
    if ((v.getAttribute("src") || "") !== url) { v.pause(); if (url) v.src = url; else { v.removeAttribute("src"); v.load(); } }
  }
  $("tagL").textContent = mode === "before" ? "Trước" : mode === "side" ? "Bản của tôi" : mode === "wipe" ? "Bản của tôi" : "";
  $("tagR").textContent = mode === "before" ? "Sau" : mode === "wipe" ? "Video mẫu" : "";
  if (mode === "wipe" && !file) toast("Chưa có video mẫu. Chọn ở cột bên trái.");
  placeWipe();
  followReference(true);
}
function placeWipe() {
  const p = wipeAt * 100;
  $("wipe").style.left = p + "%";
  $("wipe").setAttribute("aria-valuenow", String(Math.round(p)));
  $("refOverlay").style.clipPath = `inset(0 0 0 ${p}%)`;
  if (preview.view.before !== null) preview.view.before = wipeAt;
}
function followReference(force) {
  for (const v of refVideos()) {
    if (!v.duration) { v.onloadedmetadata = () => followReference(true); continue; }
    const target = Math.min(state.playhead % v.duration, v.duration - 0.05);
    if (Math.abs(v.currentTime - target) > (state.playing ? 0.35 : 0.04) || force) v.currentTime = Math.max(0.001, target);
    if (state.playing && v.paused) v.play().catch(() => {}); else if (!state.playing && !v.paused) v.pause();
  }
}

/* ---------- Phát ---------- */
function upcoming(t) { return state.clips.filter(c => c.kind === "video" && c.start > t && c.start < t + 4 && !getTrack(c.trackId)?.hidden).sort((a, b) => a.start - b.start).slice(0, 2); }
const preload = () => preview.preload(upcoming(state.playhead), state.playing ? state.playhead : null);
function playbackTick(now) {
  if (!state.playing) return;
  const dt = clamp((now - state.lastFrame) / 1000, 0, 0.12), c = baseAt(state.playhead);
  state.lastFrame = now;
  const ok = preview.show(c, state.playhead, true);
  /* Hình mới chưa kịp sẵn sàng thì nhạc vẫn chạy tiếp một nhịp ngắn, không khựng cả hình lẫn tiếng. */
  if (!ok && state.stalled + dt < 0.35) { state.stalled += dt; syncAudio(state.playhead); state.playhead += dt; }
  else if (ok) {
    state.stalled = 0;
    const node = c?.kind === "video" ? preview.active().el : null;
    if (node?.paused && !node.ended) playVideo(node);
    preview.draw(c, state.playhead, true);
    grade.onFrame();
    syncAudio(state.playhead);
    syncSfx(state.playhead);
    state.playhead += dt + drift(c, node);
  } else {
    pauseAudio();
    state.stalled += dt;
    if (state.stalled > STALL_LIMIT) { stopPlayback(); toast("Không phát được " + c.name); return; }
  }
  preload();
  followReference();
  if (state.playhead >= contentEnd() - 1e-3) { stopPlayback(); setPlayhead(contentEnd()); return; }
  updateTimeLabels();
  followPlayhead();
  state.raf = requestAnimationFrame(playbackTick);
}
/* Kéo đồng hồ về phía nhạc (nếu có) hoặc hình, từng chút một để không giật. */
function drift(c, el) {
  const music = state.clips.find(x => x.kind === "audio" && !x.sfx && !x.vo && audioActive(x, state.playhead) && !state.audioPlayers.get(x.id)?.paused);
  const lead = music ? music.start + state.audioPlayers.get(music.id).currentTime - music.sourceIn - state.playhead
    : el && !el.ended && !el.paused ? c.start + timelineOffset(c, el.currentTime - c.sourceIn) - state.playhead : 0;
  return Math.abs(lead) < 0.5 ? clamp(lead * 0.12, -0.012, 0.03) : 0;
}
function playVideo(el) {
  el.play().catch(err => { if (err.name === "NotAllowedError") { stopPlayback(); toast("Chạm ▶ lần nữa để phát."); } });
}
function followPlayhead() {
  const scroll = $("editorTimelineScroll"), x = LABEL_W + state.playhead * state.zoom;
  if (x > scroll.scrollLeft + scroll.clientWidth - 30 || x < scroll.scrollLeft + LABEL_W) scroll.scrollLeft = Math.max(0, x - LABEL_W - 40);
}

function startPlayback() {
  if (state.playing || state.busy || !state.clips.length) return;
  if (state.playhead >= contentEnd() - 0.02) state.playhead = 0;
  state.playing = true;
  state.stalled = 0;
  state.lastFrame = performance.now();
  $("editorPlayButton").textContent = "Ⅱ";
  const c = baseAt(state.playhead), ok = preview.show(c, state.playhead, true);
  if (c?.kind === "video") playVideo(preview.active().el);
  preload();
  preview.prime();
  primeAudio();
  stopSfx();
  loadSounds();
  followReference(true);
  if (ok) syncAudio(state.playhead);
  state.raf = requestAnimationFrame(playbackTick);
}
function stopPlayback() {
  state.playing = false;
  cancelAnimationFrame(state.raf);
  preview.pause();
  for (const v of refVideos()) v.pause();
  stopSfx();
  for (const a of state.audioPlayers.values()) a.pause();
  $("editorPlayButton").textContent = "▶";
}
const togglePlay = () => state.playing ? stopPlayback() : startPlayback();
function setPlayhead(t) {
  state.playhead = clamp(Number(t) || 0, 0, state.duration);
  /* Ở đúng điểm kết thúc vẫn giữ khung hình cuối thay vì màn hình đen. */
  const end = contentEnd();
  shownAt = end && Math.abs(state.playhead - end) < 1e-3 ? end - 0.04 : state.playhead;
  if (state.playing) syncAudio(state.playhead); else if (!state.busy) { paint(); followReference(); }
  updateTimeLabels();
  syncPose();
}

/* ---------- Lệnh dựng ---------- */
function splitSelected() {
  const t = state.playhead, inside = c => c && t > c.start + 0.08 && t < endOf(c) - 0.08, chosen = getClip(state.selected), c = inside(chosen) ? chosen : activeVisual(t);
  if (!inside(c)) { toast("Đưa đầu phát vào giữa cảnh cần tách."); return; }
  splitAt(c, t);
}
function splitAt(c, t) {
  if (t < c.start + 0.08 || t > endOf(c) - 0.08) { toast("Quá sát mép cảnh nên không tách được."); return; }
  if (lockedNotice(c)) return;
  stopPlayback();
  checkpoint();
  delete c.whole;
  const offset = t - c.start, into = sourceOffset(c, offset), [first, second] = splitRamp(c.ramp, offset / c.duration), { aiBase, why, slot, pinned, ...rest } = c, right = { ...rest, id: uid(), transition: "none", start: t, sourceIn: c.sourceIn + into, duration: c.duration - offset, ...(c.keys && { keys: shiftKeys(c.keys, -offset) }), ...(second && { ramp: second }), ...(c.kind === "scene" && { scene: { ...c.scene, t0: (c.scene.t0 || 0) + offset } }) };
  if (first) c.ramp = first;
  c.duration = offset;
  c.sourceOut = c.sourceIn + spanOf(c);
  state.clips.push(right);
  state.selected = right.id;
  refresh();
}
function deleteSelected(close = false) {
  const list = chosenClips();
  if (!list.length || list.some(lockedNotice)) return;
  stopPlayback();
  const before = snap();
  checkpoint(before);
  const ids = new Set(list.map(c => c.id)), next = close ? removeAndClose(state.clips, new Set(list.filter(isVisual).map(c => c.id))) : {};
  state.clips = state.clips.filter(c => !ids.has(c.id));
  if (close) for (const c of state.clips) if (isVisual(c)) c.start = Math.max(0, next[c.id]);
  settle(before);
  state.selected = null;
  state.picked = new Set();
  if (list.length > 1) toast(`Đã xóa ${list.length} cảnh. Bấm ↶ để lấy lại.`);
  recalcDuration();
  refresh();
}
/* Bỏ phần trước hoặc sau đầu phát của một cảnh rồi dồn lại (phím Q và W như CapCut). */
function trimToPlayhead(left) {
  const t = state.playhead, inside = c => c && c.kind !== "audio" && t > c.start + 0.08 && t < endOf(c) - 0.08, chosen = getClip(state.selected), c = inside(chosen) ? chosen : activeVisual(t);
  if (!inside(c)) { toast("Đưa đầu phát vào giữa cảnh cần cắt."); return; }
  if (lockedNotice(c)) return;
  stopPlayback();
  const before = snap();
  checkpoint(before);
  const end = endOf(c), cut = left ? t - c.start : end - t, [first, second] = splitRamp(c.ramp, (t - c.start) / c.duration);
  if (left) { c.sourceIn += sourceOffset(c, cut); if (c.keys) c.keys = shiftKeys(c.keys, -cut); }
  if (c.ramp && first) c.ramp = left ? second : first;
  c.duration -= cut;
  c.sourceOut = c.sourceIn + spanOf(c);
  if (isVisual(c)) closeGap(c.trackId, end, cut);
  settle(before, true);
  recalcDuration();
  refresh();
  setPlayhead(left ? c.start : Math.max(c.start, endOf(c) - 0.04));
}

/* ---------- Chuột: con trỏ, dao cắt, lăn để phóng, menu chuột phải ---------- */
const timeAt = e => (e.clientX - $("editorTimelineScroll").getBoundingClientRect().left + $("editorTimelineScroll").scrollLeft - LABEL_W) / state.zoom;
const bladeTime = e => { const t = timeAt(e); return Math.abs(t - state.playhead) * state.zoom < 7 ? state.playhead : t; };
function setTool(tool) {
  state.tool = tool;
  document.body.classList.toggle("blade", tool === "blade");
  $("toolArrow").setAttribute("aria-pressed", String(tool === "arrow"));
  $("toolBlade").setAttribute("aria-pressed", String(tool === "blade"));
  $("bladeLine").hidden = true;
  if (tool === "blade" && state.picking) setPicking(false);
}
function hoverBlade(e) {
  const line = $("bladeLine"), clip = state.tool === "blade" && e.pointerType !== "touch" && e.target.closest(".clip");
  line.hidden = !clip;
  if (clip) line.style.left = LABEL_W + bladeTime(e) * state.zoom + "px";
}
/* Phóng quanh đúng chỗ con trỏ đang chỉ. */
let zoomFrame = 0, zoomWant = null;
function zoomAt(e, factor) {
  zoomWant = { x: e.clientX, by: (zoomWant?.by || 1) * factor };
  if (zoomFrame) return;
  zoomFrame = requestAnimationFrame(() => {
    const scroll = $("editorTimelineScroll"), { x, by } = zoomWant, t = Math.max(0, timeAt({ clientX: x }));
    zoomFrame = 0;
    zoomWant = null;
    setZoom(state.zoom * by);
    scroll.scrollLeft = LABEL_W + t * state.zoom - (x - scroll.getBoundingClientRect().left);
  });
}
function closeAllGaps() {
  const list = state.tracks.filter(t => t.kind === "video" && !t.locked).map(t => siblings(t.id, null)), next = new Map();
  for (const row of list) { let at = 0; for (const c of row) { if (Math.abs(c.start - at) > 1e-3) next.set(c, at); at += c.duration; } }
  if (!next.size) { toast("Không có khoảng trống nào."); return; }
  stopPlayback();
  checkpoint();
  for (const [c, at] of next) c.start = at;
  recalcDuration();
  refresh();
}
const closeMenu = () => $("clipMenu")?.remove();
function openMenu(e, held = null) {
  if (e.target.closest?.(".track-head, .ruler-row")) return;
  e.preventDefault();
  /* Trên cảm ứng bảng lệnh do thao tác giữ mở, bỏ qua sự kiện chuột phải trình duyệt tự sinh. */
  if (!held && (pressing || e.pointerType === "touch")) return;
  closeMenu();
  if (state.busy) return;
  const node = (held || e.target).closest(".clip"), c = node && getClip(node.dataset.clip), t = Math.max(0, timeAt(e));
  if (c && !inGroup(c)) selectClip(c);
  const list = c ? chosenClips() : [], many = list.length > 1, pictures = list.filter(isVisual), quiet = pictures.length && pictures.every(x => x.muted), after = c && state.clips.filter(x => x.trackId === c.trackId && x.start >= c.start - 1e-3), before = c && state.clips.filter(x => x.trackId === c.trackId && x.start <= c.start + 1e-3), n = many ? ` ${list.length} cảnh` : "";
  const more = held && !state.picking && state.clips.length > 1 && ["Chọn nhiều cảnh", "", () => { const ids = list.map(x => x.id); setPicking(true); pick(ids); }], here = held ? "chỗ chạm" : "con trỏ";
  const items = c ? [
    more, !many && ["Tách tại " + here, "", () => splitAt(c, t)], !many && ["Tách tại đầu phát", "⌘B", splitSelected], 0,
    ["Sao chép" + n, "⌘C", () => copyChosen()], ["Nhân bản" + n, "⌘D", duplicateChosen], clipboard.length && ["Dán tại " + here, "", () => pasteClips(t)], 0,
    pictures.length && [quiet ? "Bật tiếng" : "Tắt tiếng", "", () => { if (pictures.some(lockedNotice)) return; checkpoint(); for (const x of pictures) x.muted = !quiet; refresh(); }],
    after.length > 1 && ["Chọn từ đây về sau", "", () => pick(after.map(x => x.id), c.id)], before.length > 1 && ["Chọn từ đầu tới đây", "", () => pick(before.map(x => x.id), c.id)], 0,
    ["Xóa" + n, "⌫", () => deleteSelected()], pictures.length && ["Xóa và dồn lại", "⇧⌫", () => deleteSelected(true)]
  ] : [more, clipboard.length && ["Dán vào đây", "", () => pasteClips(t)], state.clips.length && ["Chọn tất cả", "⌘A", () => pick(state.clips.filter(x => !isLocked(x)).map(x => x.id))], state.clips.length && ["Dồn hết khoảng trống", "", closeAllGaps], state.marks.length && [`Xóa hết ${state.marks.length} dấu`, "", () => { checkpoint(); state.marks = []; renderTimeline(); }], state.clips.length && ["Vừa khung", "", fitZoom]];
  const menu = el(`<div class="menu${held ? " touch" : ""}" id="clipMenu" role="menu"></div>`);
  for (const x of items) {
    if (x === 0) { if (menu.lastChild?.tagName === "BUTTON") menu.append(document.createElement("hr")); continue; }
    if (!x) continue;
    const b = el(`<button type="button" role="menuitem"><span>${x[0]}</span><kbd>${/Mac|iP/.test(navigator.platform) ? x[1] : x[1].replace("⌘", "Ctrl+").replace("⇧⌫", "Shift+Del").replace("⌫", "Del")}</kbd></button>`);
    b.addEventListener("click", () => { closeMenu(); x[2](); });
    menu.append(b);
  }
  if (!menu.children.length) return;
  document.body.append(menu);
  menu.style.left = clamp(e.clientX, 4, innerWidth - menu.offsetWidth - 4) + "px";
  menu.style.top = clamp(held ? e.clientY - menu.offsetHeight - 24 : e.clientY, 4, Math.max(4, innerHeight - menu.offsetHeight - 4)) + "px";
}
function makeTrack(kind) {
  const letter = { text: "t", color: "c", fx: "e", scene: "d", audio: "a", video: "v" }[kind], same = state.tracks.filter(t => t.kind === kind && !["s1", "o1"].includes(t.id));
  let n = same.length + 1;
  while (getTrack(letter + n)) n++;
  const track = newTrack(letter + n, `${{ text: "Chữ", color: "Màu", fx: "Hiệu ứng", scene: "3D & VFX", audio: "Âm thanh", video: "Hình phủ" }[kind]} ${kind === "video" ? n - 1 : n}`, kind);
  state.tracks.splice(same.length ? state.tracks.indexOf(same.at(-1)) + 1 : state.tracks.length, 0, track);
  return track;
}
function addTrack() {
  const kind = getTrack(getClip(state.selected)?.trackId || focused)?.kind || "video";
  checkpoint();
  const t = makeTrack(kind);
  refresh();
  toast(`Đã thêm lớp ${t.name}.`);
}
function fillClip(c, file, sourceIn) {
  const kind = c.kind === "audio" ? "audio" : kindOf(file.type);
  if (c.fileId !== file.id) delete c.grade;
  Object.assign(c, { fileId: file.id, name: file.name, kind });
  if (kind === "image") { Object.assign(c, { sourceIn: 0, speed: 1 }); delete c.ramp; }
  else { c.duration = Math.min(c.duration, file.duration / speedOf(c)); c.sourceIn = clamp(sourceIn, 0, file.duration - spanOf(c)); }
  c.sourceOut = c.sourceIn + spanOf(c);
}
function putSource(c, file, sourceIn) {
  checkpoint();
  fillClip(c, file, sourceIn);
  recalcDuration();
  refresh();
  setPlayhead(c.start);
}
const usedBy = skip => state.clips.filter(x => x.kind === "video" && x.id !== skip.id).map(x => ({ fileId: x.fileId, start: x.sourceIn, end: x.sourceIn + spanOf(x) }));
function showChoices(c) {
  const box = $("clipChoices");
  box.hidden = !box.hidden;
  if (box.hidden) return;
  box.replaceChildren();
  const add = (label, thumb, action) => { const b = el(`<button type="button" class="choice"><span class="thumb"${thumb ? ` style="background-image:url(${thumb})"` : ""}>${thumb ? "" : "＋"}</span><small>${esc(label)}</small></button>`); b.addEventListener("click", action); box.append(b); };
  const use = file => { stopPlayback(); putSource(c, file, file.moments?.length ? rankMoments([file], { dur: spanOf(c), used: usedBy(c) })[0]?.sourceIn || 0 : 0); };
  add("Tệp mới", "", () => pickFiles("video/*,image/*", false, async list => { const [file] = await readFiles(list); if (file && getClip(c.id)) use(file); }));
  for (const f of state.files) if (isRaw(f) && kindOf(f.type) !== "audio") add(f.name, thumbAt(f, (f.duration || 0) / 2), () => use(f));
}
const tried = new Map();
async function otherMoment(c) {
  stopPlayback();
  const files = state.files.filter(f => isRaw(f) && kindOf(f.type) === "video");
  for (const f of files) if (!f.moments) { toast("Đang xem " + f.name + "…"); try { Object.assign(f, await analyzeFootage(getUrl(f))); } catch { f.moments = []; } }
  if (!getClip(c.id)) return;
  const seen = tried.get(c.id) || [], span = spanOf(c);
  seen.push({ fileId: c.fileId, start: c.sourceIn, end: c.sourceIn + span });
  const list = rankMoments(files.filter(f => f.duration >= span), { dur: span, used: usedBy(c) }), fresh = m => overlap(seen, m.fileId, m.sourceIn, m.sourceIn + m.length) < 0.5;
  let next = list.find(fresh);
  if (!next) { seen.splice(0, seen.length - 1); next = list.find(fresh); }
  tried.set(c.id, seen);
  if (!next) { toast("Không còn đoạn nào khác đủ dài."); return; }
  putSource(c, getFile(next.fileId), next.sourceIn);
}
function addText(prefer = "") {
  const track = getTrack(typeof prefer === "string" ? prefer : "") || state.tracks.find(t => t.kind === "text" && !t.locked);
  if (!track) { toast("Lớp chữ đang bị khóa."); return; }
  stopPlayback();
  checkpoint();
  const c = { id: uid(), fileId: null, name: "Chữ", kind: "text", trackId: track.id, duration: 2.5, sourceIn: 0, sourceOut: 2.5, text: "Nhập chữ", position: "bottom", look: "outline", font: "ui", anim: "pop", size: 7, color: "#ffffff" };
  c.start = freeStart(track.id, state.playhead, c.duration, c.id);
  state.clips.push(c);
  state.selected = c.id;
  recalcDuration();
  refresh();
  setPlayhead(c.start + 0.3);
}
/* ---------- Tiếng động ---------- */
/* Mỗi loại tiếng động chỉ tạo một tệp cho cả dự án. */
async function sfxFile(kind, level = 0.7) {
  const key = kind + "@" + level, old = state.files.find(f => f.sfxKey === key);
  if (old) return old;
  const blob = await renderSfx(kind, level), file = { id: uid(), name: SFX[kind] + ".wav", type: "audio/wav", size: blob.size, blob, url: null, duration: SFX_LENGTH[kind], role: "sfx", sfxKey: key };
  state.files.push(file);
  return file;
}
function sfxTrack() {
  let t = state.tracks.find(x => x.id === "s1");
  if (!t) state.tracks.push(t = newTrack("s1", TRACK_NAMES.s1, "audio"));
  return t;
}
const sfxClip = (kind, file, at) => ({ id: uid(), fileId: file.id, name: SFX[kind], kind: "audio", sfx: kind, trackId: "s1", start: at, duration: file.duration, sourceIn: 0, sourceOut: file.duration });
async function addSfx() {
  const file = await sfxFile("whoosh");
  stopPlayback();
  checkpoint();
  sfxTrack();
  const c = sfxClip("whoosh", file, 0);
  c.start = freeStart("s1", state.playhead, c.duration, c.id);
  state.clips.push(c);
  state.selected = c.id;
  recalcDuration();
  refresh();
  playSfxOnce(c);
}
/* Tiếng động phát bằng Web Audio để vào đúng khung hình; thẻ audio trên iPad vào trễ. */
const sound = { ctx: null, buffers: new Map(), live: [], done: new Set() };
function soundOn() {
  if (!sound.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; if (navigator.audioSession) navigator.audioSession.type = "playback"; sound.ctx = new C(); }
  if (sound.ctx.state !== "running") sound.ctx.resume().catch(() => {});
  return sound.ctx;
}
async function loadSounds() { const ctx = soundOn(); if (!ctx) return; for (const c of state.clips) if (c.sfx && !sound.buffers.has(c.fileId) && getFile(c.fileId)) sound.buffers.set(c.fileId, await getFile(c.fileId).blob.arrayBuffer().then(b => ctx.decodeAudioData(b)).catch(() => null)); }
function fireSfx(c, wait, from) {
  const buffer = sound.buffers.get(c.fileId);
  if (!buffer) return false;
  const node = sound.ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(sound.ctx.destination);
  node.start(sound.ctx.currentTime + Math.max(0, wait), c.sourceIn + from, Math.max(0.01, c.duration - from));
  sound.live.push(node);
  return true;
}
function syncSfx(t) {
  if (!sound.ctx) return;
  for (const c of state.clips) {
    if (!c.sfx || sound.done.has(c.id) || getTrack(c.trackId)?.muted || getTrack(c.trackId)?.hidden) continue;
    const wait = c.start - t;
    if (wait < 0.12 && t < endOf(c) - 0.02 && fireSfx(c, wait, Math.max(0, -wait))) sound.done.add(c.id);
  }
}
function stopSfx() { for (const n of sound.live) try { n.stop(); } catch {} sound.live = []; sound.done.clear(); }
async function playSfxOnce(c) { stopSfx(); await loadSounds(); if (sound.ctx) fireSfx(c, 0, 0); }
function setZoom(v) { state.zoom = clamp(Number(v) || 70, 18, 240); $("editorZoom").value = state.zoom; renderTimeline(); }
const fitZoom = () => setZoom(($("editorTimelineScroll").clientWidth - LABEL_W - 14) / Math.max(1, contentEnd()));

/* ---------- Tiến trình xử lý ---------- */
let stopJob = null;
/* work nhận (say, bar, signal); trả về false nếu bị dừng hoặc lỗi. */
async function job(work) {
  if (state.busy) { toast("Đang xử lý việc khác, chờ một chút."); return false; }
  const abort = new AbortController();
  state.busy = true;
  stopPlayback();
  document.body.classList.add("busy");
  $("job").hidden = false;
  $("jobText").textContent = "Đang chuẩn bị…";
  $("jobBar").value = 0;
  stopJob = () => { abort.abort(); $("jobText").textContent = "Đang dừng…"; };
  try { await work(t => { $("jobText").textContent = t; }, v => { $("jobBar").value = v; }, abort.signal); return true; }
  catch (e) { if (abort.signal.aborted) toast("Đã dừng."); else notify(e.message); return false; }
  finally { state.busy = false; stopJob = null; $("job").hidden = true; document.body.classList.remove("busy"); paint(); }
}

/* ---------- Điều hướng ---------- */
function goStep(n) {
  if (state.busy) { toast("Đang xử lý, bấm Dừng trước khi chuyển bước."); return; }
  stopPlayback();
  state.step = n;
  document.body.dataset.step = n;
  document.body.classList.remove("open-left", "open-right");
  $("stepPrep").hidden = n !== 1;
  $("studio").hidden = n === 1;
  for (const b of document.querySelectorAll("[data-go]")) b.setAttribute("aria-current", Number(b.dataset.go) === n ? "step" : "false");
  try { history.replaceState(null, "", location.pathname + "?workspace=" + ["", "prep", "edit", "color"][n]); } catch {}
  if (n === 3 && !isVisual(getClip(state.selected) || {}) && getClip(state.selected)?.kind !== "color") state.selected = activeVisual(state.playhead)?.id || state.clips.find(isVisual)?.id || null;
  if (n === 1) prep.render(); else { renderAll(); syncReference(); }
  markDirty();
}

/* ---------- Các phân hệ ---------- */
const api = { state, uid, kindOf, getUrl, getFile, getClip, getTrack, contentEnd, checkpoint, readFiles, stopPlayback, setAspect, recalcDuration, renderAll, renderMedia, refresh, setPlayhead, newTrack, fitZoom, isVisual, spanOf, endOf, thumbAt, markDirty, notify, job, goStep, paint, syncReference, preview, activeVisual, fmt, saveProject, newProject, isRaw, sampleFile, sfxFile, sfxTrack, sfxClip, sceneClips: () => auto.sceneClips(), auto: () => auto, openMusic, baseAt, closeDrawer, volumeWorks, addTrack, snap, restore, placeAdjust, steadyClips, setRamp, setSpeed, speedOut, mainTrack, addAdjust, showPane: name => showPane(name), saveLut: id => exporter.saveLut(id), openAi: () => openAi(), aiReady: () => aiOn() };
const grade = initGrade(api), songs = initSongs(api), library = initLibrary(api), auto = initAuto(Object.assign(api, { grade, songs, library })), musicPanel = initMusicPanel(api), vfxPanel = initVfxPanel(api), prep = initPrep(api), voice = initVoice(Object.assign(api, { snap, laneFor, makeTrack, focusLayer, baseAt, addAccents: () => auto.addAccents() })), ready = initReady(Object.assign(api, { mix: (...a) => exporter.mix(...a), musicOff: () => exporter.musicOff(), voice })), modes = initModes(Object.assign(api, { ready, presetExport: p => exporter.preset(p) }));
const exporter = initExport({ ...api, checkReady: host => ready.check(host), grade, prep, activeVisual: baseAt, topVisual: activeVisual, stackAt, endOf, keepExport: files => storePut("projects", "exports", files).catch(() => {}) });
/* Bản vừa xuất được giữ lại trên máy, lỡ tải lại trang vẫn lưu được. */
storeGet("projects", "exports").then(files => exporter.restore(files)).catch(() => {});

function openAi() { $("aiOn").checked = aiOn(); $("aiKey").value = getKey(); $("aiState").textContent = ""; $("aiDialog").showModal(); }
const paintAi = () => { $("aiOpen").classList.toggle("on", aiOn()); prep.render(); auto.render(); };
$("aiDialog").addEventListener("close", paintAi);
const on = (id, handler, type = "click") => $(id).addEventListener(type, handler);
on("aiOpen", openAi);
on("editorSong", () => openMusic());
on("aiOn", e => setAiOn(e.target.checked), "change");
on("aiKey", e => { setKey(e.target.value.trim()); if (e.target.value.trim()) { setAiOn(true); $("aiOn").checked = true; } }, "input");
on("aiTest", async () => { if (!getKey()) { $("aiState").textContent = "Bạn chưa dán mã."; return; } $("aiState").textContent = "Đang thử…"; try { $("aiState").textContent = "✓ Kết nối được, dùng " + await testKey(getKey()); } catch (e) { $("aiState").textContent = "✗ " + e.message; } });
for (const b of document.querySelectorAll("[data-go]")) b.addEventListener("click", () => goStep(Number(b.dataset.go)));
on("editorImport", () => $("editorFiles").click());
on("editorFiles", async e => { const files = [...e.target.files]; e.target.value = ""; await importFiles(files); }, "change");
dropZone($("editorImport"), importFiles);
on("mediaSearch", renderMedia, "input");
on("editorAddTrack", addTrack);
on("editorAddText", addText);
on("editorAddSfx", addSfx);
on("editorSplit", splitSelected);
on("editorDelete", () => deleteSelected());
on("editorRipple", () => deleteSelected(true));
on("editorCopy", duplicateChosen);
on("editorPick", () => setPicking(!state.picking));
on("editorTimelineScroll", e => startSweep(e), "pointerdown");
$("editorTimelineScroll").addEventListener("touchmove", e => { if (pressing && e.cancelable) e.preventDefault(); }, { passive: false });
for (const b of document.querySelectorAll("[data-icon]")) b.innerHTML = ICONS[b.dataset.icon];
/* Cột phải chia thẻ: tự dựng, kịch bản, đánh giá, chỉnh cảnh. Chạm một cảnh thì mở thẻ chỉnh cảnh. */
function showPane(name) { for (const b of document.querySelectorAll("[data-pane]")) b.setAttribute("aria-selected", String(b.dataset.pane === name)); for (const p of document.querySelectorAll("[data-body]")) p.hidden = p.dataset.body !== name; }
for (const b of document.querySelectorAll("[data-pane]")) b.addEventListener("click", () => showPane(b.dataset.pane));
/* Màn hình dọc: chạm vào hình xem trước để gập bảng lại. */
$("viewer").addEventListener("click", () => document.body.classList.remove("open-left", "open-right"));
showPane("auto");
for (const id of ["editorAddText", "editorAddSfx"]) $(id).addEventListener("click", () => showPane("clip"));
$("scorePill").addEventListener("click", () => { showPane("why"); document.body.classList.add("open-right"); });
on("tlUndo", undo);
on("tlRedo", redo);
on("cutLeft", () => trimToPlayhead(true));
on("cutRight", () => trimToPlayhead(false));
on("editorMark", toggleMark);
on("editorKey", () => toggleKey());
for (const k in SWITCHES) on(k + "On", () => flip(k));
paintSwitches();
on("toolArrow", () => setTool("arrow"));
on("toolBlade", () => setTool("blade"));
on("editorTimelineScroll", hoverBlade, "pointermove");
on("editorTimelineScroll", () => { $("bladeLine").hidden = true; }, "pointerleave");
on("editorTimelineScroll", openMenu, "contextmenu");
$("editorTimelineScroll").addEventListener("wheel", e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(e, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -120, 120) * 0.004)); }, { passive: false });
/* Safari báo chụm hai ngón bằng sự kiện riêng. */
let pinch = 1;
$("editorTimelineScroll").addEventListener("gesturestart", e => { e.preventDefault(); pinch = 1; });
$("editorTimelineScroll").addEventListener("gesturechange", e => { e.preventDefault(); if (pressing) return; zoomAt(e, e.scale / pinch); pinch = e.scale; });
document.addEventListener("pointerdown", e => { if (!e.target.closest?.("#clipMenu")) closeMenu(); }, true);
window.addEventListener("blur", closeMenu);
$("editorTimelineScroll").addEventListener("scroll", closeMenu);
on("editorPlayButton", togglePlay);
on("editorUndo", undo);
on("editorRedo", redo);
on("editorAspect", e => { checkpoint(); setAspect(e.target.value); paint(); }, "change");
on("editorSeek", e => { stopPlayback(); setPlayhead(Number(e.target.value) / 1000 * contentEnd()); }, "input");
on("editorZoom", e => setZoom(e.target.value), "input");
on("editorZoomOut", () => setZoom(state.zoom - 12));
on("editorZoomIn", () => setZoom(state.zoom + 12));
on("editorFit", fitZoom);
on("projectName", markDirty, "input");
on("jobStop", () => stopJob?.());
on("noticeClose", () => notify(""));
for (const id of ["editView", "colorView"]) for (const b of $(id).children) b.addEventListener("click", () => setView(b.dataset.view));
for (const [id, cls, other] of [["drawerLeft", "open-left", "open-right"], ["drawerRight", "open-right", "open-left"]]) on(id, () => { document.body.classList.remove(other); document.body.classList.toggle(cls); });
on("editorFullscreen", () => {
  const box = $("editorPreviewFrame");
  if (state.step === 1) { toast("Xem trước có ở bước 2 và 3."); return; }
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (box.requestFullscreen || box.webkitRequestFullscreen)?.call(box);
});
on("wipe", e => { const box = $("editorPreviewFrame").getBoundingClientRect(), move = ev => { wipeAt = clamp((ev.clientX - box.left) / box.width, 0, 1); placeWipe(); if (!state.playing) paint(); }; e.preventDefault(); move(e); trackPointer($("wipe"), e, move); }, "pointerdown");
on("wipe", e => { const d = { ArrowLeft: -0.05, ArrowRight: 0.05 }[e.key]; if (!d) return; e.preventDefault(); wipeAt = clamp(wipeAt + d, 0, 1); placeWipe(); paint(); }, "keydown");
const ruler = $("editorRuler");
ruler.addEventListener("pointerdown", e => { const scrub = ev => setPlayhead((ev.clientX - ruler.getBoundingClientRect().left) / state.zoom); stopPlayback(); scrub(e); trackPointer(ruler, e, scrub); });
const studio = $("studio");
function bindSplitter(id, apply) { $(id).addEventListener("pointerdown", e => { e.preventDefault(); trackPointer($(id), e, ev => apply(ev, studio.getBoundingClientRect())); }); }
bindSplitter("mediaSplitter", (ev, box) => studio.style.setProperty("--left", clamp(ev.clientX - box.left, 170, Math.min(420, box.width * 0.4)) + "px"));
bindSplitter("inspectSplitter", (ev, box) => studio.style.setProperty("--right", clamp(box.right - ev.clientX, 220, Math.min(440, box.width * 0.4)) + "px"));
bindSplitter("timelineSplitter", (ev, box) => studio.style.setProperty("--bottom", clamp(box.bottom - ev.clientY, 130, Math.max(150, box.height - 260)) + "px"));
document.addEventListener("keydown", e => {
  if ((/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range") || document.querySelector("dialog[open]")) return;
  const cmd = e.metaKey || e.ctrlKey, key = e.key.toLowerCase(), edit = state.step !== 1;
  const action = cmd && key === "z" ? (e.shiftKey ? redo : undo) : cmd && key === "y" ? redo : !edit ? null : cmd && key === "b" ? splitSelected : e.code === "Space" && e.target.tagName !== "BUTTON" ? togglePlay : key === "delete" || key === "backspace" ? () => deleteSelected(e.shiftKey) : cmd && key === "a" ? () => pick(state.clips.filter(c => !isLocked(c)).map(c => c.id), state.selected) : cmd && key === "c" && chosenClips().length ? () => copyChosen() : cmd && key === "v" && clipboard.length ? () => pasteClips() : cmd && key === "d" ? duplicateChosen : key === "escape" ? () => { closeMenu(); setTool("arrow"); if (group().length || state.picking) { setPicking(false); pick([]); } }
    : cmd || e.altKey ? null : key === "a" || key === "v" ? () => setTool("arrow") : key === "b" ? () => setTool("blade") : key === "q" ? () => trimToPlayhead(true) : key === "w" ? () => trimToPlayhead(false) : key === "m" ? toggleMark : key === "k" ? () => toggleKey() : key === "n" ? () => flip("snap") : key === "p" ? () => flip("magnet") : key === "z" && e.shiftKey ? fitZoom
    : e.target.type === "range" || e.target.id === "wipe" || e.target.closest?.("svg.ramp, .wheel, [role=slider], [role=separator]") ? null : key === "arrowleft" || key === "arrowright" ? () => { stopPlayback(); setPlayhead(state.playhead + (key === "arrowleft" ? -1 : 1) * (e.shiftKey ? 1 : 0.04)); } : key === "home" ? () => { stopPlayback(); setPlayhead(0); } : key === "end" ? () => { stopPlayback(); setPlayhead(contentEnd()); } : null;
  if (action) { e.preventDefault(); action(); }
});
document.addEventListener("dragover", e => e.preventDefault());
document.addEventListener("drop", e => { e.preventDefault(); if (state.step === 2 && e.dataTransfer?.files.length) importFiles(e.dataTransfer.files); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { stopPlayback(); if (!restoring) saveProject(); } });

/* ---------- Khởi động: mở lại dự án gần nhất ---------- */
(async () => {
  const wanted = { edit: 2, color: 3, prep: 1 }[new URLSearchParams(location.search).get("workspace")];
  setAspect(state.aspect);
  let opened = false;
  try { opened = await openProject(); if (opened) $("saveState").textContent = "Đã lưu tự động"; } catch (e) { notify("Không mở lại được dự án cũ: " + e.message); }
  if (!opened && (state.format = lastFormat())) setAspect(modeOf(state.format).aspect);
  recalcDuration();
  $("editorZoom").value = state.zoom;
  updateHistoryButtons();
  paintAi();
  renderEverything();
  goStep(wanted || state.step);
  restoring = false;
  document.body.dataset.ready = "1";
  $("boot").hidden = true;
  dropUnusedAssets().catch(() => {});
})();

/* Trang đang mở có thể là bản cũ: khi quay lại thì hỏi máy chủ, có bản mới thì mời tải lại. */
document.querySelector(".brand").title = "LisCine " + VERSION;
$("version").textContent = VERSION;
let told = false;
async function checkVersion() {
  if (told || document.hidden || !navigator.onLine) return;
  try { const text = await (await fetch("sw.js?t=" + Date.now(), { cache: "no-store" })).text(), now = text.match(/liscine-shell-(v\d+)/)?.[1]; if (now && now !== VERSION) { told = true; $("newVersion").hidden = false; } } catch {}
}
document.addEventListener("visibilitychange", checkVersion);
setInterval(checkVersion, 600000);
$("newVersion").addEventListener("click", async () => { if (state.busy) { toast("Đang xử lý, xong rồi hãy tải lại."); return; } await saveProject(); location.reload(); });
