import { createPreview, nearestAspect } from "./editor/preview.js";
import { TRANSITIONS, rankMoments, overlap } from "./editor/plan.js";
import { analyzeFootage, imageThumb } from "./editor/media.js";
import { initAuto } from "./editor/auto.js";

const root = document.getElementById("panel-edit");
const $ = id => document.getElementById(id);
const LABEL_W = 148, MIN_CLIP = 0.15, STALL_LIMIT = 5;
const newTrack = (id, name, kind) => ({ id, name, kind, locked: false, hidden: false, muted: false, height: 66 });
const state = {
  files: [], clips: [],
  tracks: [newTrack("t1", "T1 · Chữ", "text"), newTrack("v1", "V1 · Hình ảnh", "video"), newTrack("v2", "V2 · Hình ảnh", "video"), newTrack("a1", "A1 · Âm thanh", "audio")],
  selected: null, playhead: 0, zoom: 70, duration: 30, playing: false, raf: 0, lastFrame: 0, stalled: 0,
  history: [], future: [], audioPlayers: new Map(), drawer: "", aspect: "16:9", auto: null
};

/* ---------- Tiện ích ---------- */
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fmt = t => {
  const frames = Math.floor(Math.max(0, Number(t) || 0) * 25 + 1e-4), s = Math.floor(frames / 25);
  return [Math.floor(s / 60), s % 60, frames % 25].map(n => String(n).padStart(2, "0")).join(":");
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const setStatus = s => { root.querySelector(".editor-save-state").textContent = s; };
const markDirty = () => setStatus("Chưa lưu dự án");
const endOf = c => c.start + c.duration;
const getFile = id => state.files.find(f => f.id === id);
const getClip = id => state.clips.find(c => c.id === id);
const getTrack = id => state.tracks.find(t => t.id === id);
const isLocked = c => !!getTrack(c.trackId)?.locked;
const contentEnd = () => state.clips.reduce((m, c) => Math.max(m, endOf(c)), 0);
const kindOf = type => type.startsWith("audio/") ? "audio" : type.startsWith("image/") ? "image" : "video";
const trackKind = clipKind => clipKind === "audio" || clipKind === "text" ? clipKind : "video";
const isVisual = c => c.kind === "video" || c.kind === "image";
const endless = c => c.kind === "image" || c.kind === "text";
/* Độ dài thật của tệp nguồn; ảnh tĩnh và chữ không có giới hạn. */
const sourceLength = c => endless(c) ? Infinity : getFile(c.fileId)?.duration ?? Infinity;
const getUrl = file => file.url || (file.url = URL.createObjectURL(file.blob));
function recalcDuration() { state.duration = Math.max(10, contentEnd() + 2); }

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

/* ---------- Hoàn tác / làm lại ---------- */
function snap() { return { clips: state.clips.map(c => ({ ...c })), tracks: state.tracks.map(t => ({ ...t })), selected: state.selected, playhead: state.playhead, aspect: state.aspect }; }
function checkpoint(before = snap()) {
  state.history.push(before);
  if (state.history.length > 80) state.history.shift();
  state.future = [];
  updateHistoryButtons();
  markDirty();
}
function restore(s) {
  stopPlayback();
  Object.assign(state, { clips: s.clips, tracks: s.tracks, selected: s.selected });
  setAspect(s.aspect);
  recalcDuration();
  renderAll();
  setPlayhead(s.playhead);
  updateHistoryButtons();
  markDirty();
}
function undo() { if (!state.history.length) return; state.future.push(snap()); restore(state.history.pop()); }
function redo() { if (!state.future.length) return; state.history.push(snap()); restore(state.future.pop()); }
function updateHistoryButtons() { $("editorUndo").disabled = !state.history.length; $("editorRedo").disabled = !state.future.length; }

/* ---------- Nhập tệp ---------- */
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
  if (!track) { setStatus("Mọi lớp phù hợp đang bị khóa"); return null; }
  const start = state.clips.filter(c => c.trackId === track.id).reduce((m, c) => Math.max(m, endOf(c)), 0);
  const duration = kind === "image" ? 5 : file.duration;
  const clip = { id: uid(), fileId: file.id, name: file.name, trackId: track.id, start, duration, sourceIn: 0, sourceOut: duration, kind };
  state.clips.push(clip);
  return clip;
}
/* Đọc tệp vào thư viện nhưng chưa đặt lên dòng thời gian. */
async function readFiles(list) {
  const entries = [], rejected = [];
  for (const file of [...list]) {
    if (!/^(video|audio|image)\//.test(file.type)) { rejected.push(file.name); continue; }
    const entry = { id: uid(), name: file.name, type: file.type, size: file.size, blob: file, url: null, duration: null };
    if (kindOf(file.type) !== "image") {
      entry.duration = await probeDuration(entry);
      if (!entry.duration) { rejected.push(file.name); URL.revokeObjectURL(entry.url); continue; }
    }
    entries.push(entry);
  }
  if (rejected.length) setStatus("Không đọc được: " + rejected.join(", "));
  state.files.push(...entries);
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
  if (first && shape) setAspect(nearestAspect(shape.width, shape.height));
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
    renderMedia();
    /* Chỉ thay ảnh trong từng đoạn, không vẽ lại cả dòng thời gian kẻo làm hụt thao tác chạm. */
    for (const el of $("editorTracks").querySelectorAll(".editor-clip")) { const c = getClip(el.dataset.clip); if (c?.fileId === f.id) el.querySelector(".editor-clip-film").innerHTML = filmOf(c, state.zoom); }
  });
}
const thumbAt = (file, t) => file?.thumbs?.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, file.thumbs[0])?.url;
function renderMedia() {
  const list = $("editorMediaList");
  list.replaceChildren();
  if (!state.files.length) {
    list.innerHTML = '<div class="editor-empty" style="grid-column:1/-1">Thư viện đang trống.<br>Nhập video hoặc âm thanh để bắt đầu.</div>';
    return;
  }
  for (const file of state.files) {
    const b = document.createElement("button"), kind = kindOf(file.type);
    b.type = "button";
    b.className = "editor-media-item";
    b.innerHTML = '<span class="editor-media-thumb"' + (file.thumbs?.length ? ' style="background-image:url(' + thumbAt(file, (file.duration || 0) / 2) + ')"' : "") + ">" + (file.thumbs?.length ? "" : { audio: "♫", image: "▧", video: "▶" }[kind]) + '</span><strong title="' + esc(file.name) + '">' + esc(file.name) + '</strong><small>' + (file.duration ? fmt(file.duration) : Math.round(file.size / 1024) + " KB") + "</small>";
    b.addEventListener("click", () => {
      const before = snap(), clip = appendClip(file);
      if (!clip) return;
      checkpoint(before);
      state.selected = clip.id;
      recalcDuration();
      renderAll();
      setPlayhead(clip.start);
    });
    list.append(b);
  }
}

/* ---------- Vị trí đoạn trên dòng thời gian ---------- */
const siblings = (trackId, exclude) => state.clips.filter(c => c.trackId === trackId && c.id !== exclude).sort((a, b) => a.start - b.start);
function snapTime(t, exclude) {
  let best = t, dist = 10 / state.zoom;
  const points = [0, state.playhead];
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
function lockedNotice(c) { if (!isLocked(c)) return false; setStatus("Lớp đang khóa · Mở khóa để chỉnh sửa"); return true; }

/* ---------- Kéo và cắt đoạn ---------- */
function trackPointer(el, e, onMove, onEnd) {
  el.setPointerCapture(e.pointerId);
  const finish = cancelled => ev => {
    el.removeEventListener("pointermove", onMove);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", cancel);
    onEnd(ev, cancelled);
  };
  const up = finish(false), cancel = finish(true);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", cancel);
}
function rowAt(y) {
  return [...$("editorTracks").children].find(r => { const b = r.getBoundingClientRect(); return y >= b.top && y < b.bottom; });
}
function startMove(e, el, c, px) {
  if (e.button !== 0) return;
  /* Cảm ứng: chạm để chọn trước, sau đó mới kéo, để vuốt cuộn dòng thời gian không làm lệch đoạn. */
  if (e.pointerType === "touch" && state.selected !== c.id) return;
  if (isLocked(c)) return;
  const sx = e.clientX, sy = e.clientY, base = c.start, before = snap();
  let moved = false;
  const at = ev => Math.max(0, base + (ev.clientX - sx) / px);
  trackPointer(el, e, ev => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
    moved = true;
    el.classList.add("dragging");
    el.style.left = snapMove(at(ev), c.duration, c.id) * px + "px";
    el.style.transform = "translateY(" + (ev.clientY - sy) + "px)";
  }, (ev, cancelled) => {
    if (!moved) return;
    el.dataset.dragged = "1";
    if (!cancelled) {
      const target = getTrack(rowAt(ev.clientY)?.dataset.track);
      const track = target && !target.locked && target.kind === trackKind(c.kind) ? target : getTrack(c.trackId);
      const start = freeStart(track.id, snapMove(at(ev), c.duration, c.id), c.duration, c.id);
      if (track.id !== c.trackId || Math.abs(start - c.start) > 1e-4) {
        checkpoint(before);
        c.trackId = track.id;
        c.start = start;
        state.selected = c.id;
        recalcDuration();
      }
    }
    refresh();
  });
}
function startTrim(e, handle, el, c, px) {
  e.preventDefault();
  e.stopPropagation();
  if (lockedNotice(c)) return;
  const left = handle.classList.contains("left"), sx = e.clientX, before = snap();
  const old = { start: c.start, end: endOf(c), sourceIn: c.sourceIn }, others = siblings(c.trackId, c.id);
  const prevEnd = Math.max(0, ...others.filter(o => endOf(o) <= old.start + 1e-3).map(endOf));
  const nextStart = Math.min(Infinity, ...others.filter(o => o.start >= old.end - 1e-3).map(o => o.start));
  const earliest = endless(c) ? prevEnd : Math.max(prevEnd, old.start - old.sourceIn);
  const latest = Math.min(nextStart, old.start - old.sourceIn + sourceLength(c));
  trackPointer(handle, e, ev => {
    const delta = (ev.clientX - sx) / px;
    if (left) {
      c.start = clamp(snapTime(old.start + delta, c.id), earliest, old.end - MIN_CLIP);
      c.duration = old.end - c.start;
      c.sourceIn = endless(c) ? 0 : Math.max(0, old.sourceIn + c.start - old.start);
    } else {
      c.duration = clamp(snapTime(old.end + delta, c.id), old.start + MIN_CLIP, Math.max(latest, old.start + MIN_CLIP)) - c.start;
    }
    c.sourceOut = c.sourceIn + c.duration;
    placeClip(el, c, px);
  }, (ev, cancelled) => {
    if (cancelled) { Object.assign(c, before.clips.find(x => x.id === c.id)); refresh(); return; }
    if (Math.abs(c.start - old.start) < 1e-4 && Math.abs(endOf(c) - old.end) < 1e-4) return;
    checkpoint(before);
    state.selected = c.id;
    recalcDuration();
    refresh();
  });
}
function placeClip(el, c, px) {
  const width = Math.max(10, c.duration * px);
  el.style.left = c.start * px + "px";
  el.style.width = width + "px";
  /* Vùng chạm tới 44px, thu lại khi đoạn quá ngắn để vẫn còn chỗ nắm kéo. */
  el.style.setProperty("--handle", Math.min(state.selected === c.id ? 44 : 22, width / 3) + "px");
  el.querySelector(".editor-clip-head").textContent = (c.pinned ? "🔒 " : "") + (c.kind === "text" ? c.text : c.name) + " · " + fmt(c.duration);
}
function filmOf(c, px) {
  const file = getFile(c.fileId);
  if (!isVisual(c) || !file?.thumbs?.length) return { audio: "♫ ÂM THANH", image: "▧ HÌNH ẢNH", video: "▶ VIDEO", text: "T CHỮ" }[c.kind];
  const count = Math.max(1, Math.min(40, Math.ceil(c.duration * px / 56)));
  return Array.from({ length: count }, (_, i) => '<i style="background-image:url(' + thumbAt(file, c.sourceIn + c.duration * (i + 0.5) / count) + ')"></i>').join("");
}
function clipNode(c, px) {
  const el = document.createElement("div");
  el.className = "editor-clip" + (c.kind === "audio" || c.kind === "text" ? " " + c.kind : "") + (state.selected === c.id ? " selected" : "");
  el.dataset.clip = c.id;
  el.innerHTML = '<button class="editor-trim-handle left" type="button" aria-label="Cắt đầu đoạn"></button><div class="editor-clip-head"></div><div class="editor-clip-film">' + filmOf(c, px) + "</div>" + (c.transition && c.transition !== "none" ? '<span class="editor-clip-transition" title="' + TRANSITIONS[c.transition] + '">⧓</span>' : "") + '<button class="editor-trim-handle right" type="button" aria-label="Cắt cuối đoạn"></button>';
  placeClip(el, c, px);
  el.addEventListener("pointerdown", e => { if (!e.target.closest(".editor-trim-handle")) startMove(e, el, c, px); });
  el.addEventListener("click", () => { if (!el.dataset.dragged) selectClip(c); });
  for (const h of el.querySelectorAll(".editor-trim-handle")) h.addEventListener("pointerdown", e => startTrim(e, h, el, c, px));
  return el;
}
function selectClip(c) {
  state.selected = c.id;
  if (!state.playing && (state.playhead < c.start || state.playhead >= endOf(c))) setPlayhead(c.start);
  renderTimeline();
  renderInspector();
}

/* ---------- Vẽ giao diện ---------- */
const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
const ICONS = {
  lockOn: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  lockOff: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'),
  hideOff: svg('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>'),
  hideOn: svg('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12ZM4 20 20 4"/>'),
  muteOff: svg('<path d="M4 9v6h4l5 4V5L8 9H4ZM16 9a4 4 0 0 1 0 6"/>'),
  muteOn: svg('<path d="M4 9v6h4l5 4V5L8 9H4ZM16 9l5 6M21 9l-5 6"/>')
};
const TRACK_ACTIONS = [["lock", "locked", "Khóa lớp"], ["hide", "hidden", "Ẩn lớp"], ["mute", "muted", "Tắt tiếng"]];
function renderTimeline() {
  const ruler = $("editorRuler"), tracks = $("editorTracks"), px = state.zoom, width = Math.max(600, state.duration * px);
  ruler.style.width = width + "px";
  ruler.style.setProperty("--second-width", px + "px");
  ruler.replaceChildren();
  for (let t = 0, step = Math.max(1, Math.round(60 / px)); t <= state.duration; t += step) {
    const m = document.createElement("span");
    m.className = "editor-ruler-mark";
    m.style.left = t * px + "px";
    m.textContent = fmt(t).slice(0, 5);
    ruler.append(m);
  }
  tracks.replaceChildren();
  tracks.style.width = LABEL_W + width + "px";
  for (const track of state.tracks) {
    const row = document.createElement("div"), controls = document.createElement("div"), lane = document.createElement("div");
    row.className = "editor-track-row" + (track.muted ? " is-muted" : "") + (track.hidden ? " is-hidden" : "") + (track.locked ? " is-locked" : "");
    row.style.height = track.height + "px";
    row.dataset.track = track.id;
    controls.className = "editor-track-controls";
    controls.innerHTML = '<span class="editor-track-name">' + esc(track.name) + "</span>" + TRACK_ACTIONS.map(([act, key, label]) =>
      '<button type="button" data-act="' + act + '" aria-label="' + label + '" aria-pressed="' + track[key] + '">' + ICONS[act + (track[key] ? "On" : "Off")] + "</button>").join("");
    for (const [act, key] of TRACK_ACTIONS) controls.querySelector('[data-act="' + act + '"]').addEventListener("click", () => {
      checkpoint();
      track[key] = !track[key];
      refresh();
    });
    lane.className = "editor-track-lane";
    lane.style.setProperty("--second-width", px + "px");
    lane.style.width = width + "px";
    lane.addEventListener("click", e => { if (e.target === lane) setPlayhead((e.clientX - lane.getBoundingClientRect().left) / px); });
    const clips = state.clips.filter(c => c.trackId === track.id);
    if (clips.length) lane.append(...clips.map(c => clipNode(c, px)));
    else lane.innerHTML = '<span class="editor-track-empty">Kéo đoạn vào đây</span>';
    row.append(controls, lane);
    tracks.append(row);
  }
  updateTimeLabels();
}
const field = (label, control) => '<label class="editor-field"><span>' + label + "</span>" + control + "</label>";
const numberField = (id, label, value) => field(label, '<input id="' + id + '" type="number" inputmode="decimal" min="0" step="0.1" value="' + value.toFixed(2) + '">');
const selectField = (id, label, options, value) => field(label, '<select id="' + id + '">' + Object.entries(options).map(([k, v]) => '<option value="' + k + '"' + (k === value ? " selected" : "") + ">" + v + "</option>").join("") + "</select>");
const checkField = (id, label, checked) => '<label class="editor-check"><input id="' + id + '" type="checkbox"' + (checked ? " checked" : "") + "><span>" + label + "</span></label>";
const TEXT_POSITIONS = { top: "Trên", center: "Giữa", bottom: "Dưới" }, TEXT_LOOKS = { outline: "Đậm viền đen", box: "Nền đen", plain: "Đậm đổ bóng", elegant: "Thanh lịch" };
function renderInspector() {
  const c = getClip(state.selected), body = $("editorInspectorContent");
  if (!c) { body.innerHTML = '<div class="editor-inspector-empty">Chọn một đoạn trên dòng thời gian để điều chỉnh.</div>'; return; }
  const reach = sourceLength(c) - c.duration;
  let html = "<h4>" + (c.kind === "text" ? "Chữ" : esc(c.name)) + '</h4><p class="editor-clip-length">Thời lượng: ' + fmt(c.duration) + "</p>";
  if (isVisual(c)) {
    if (c.slot !== undefined) html += '<button class="editor-tool wide" id="clipPin" type="button" aria-pressed="' + !!c.pinned + '">' + (c.pinned ? "🔒 Đã khóa cảnh · Chạm để mở" : "Khóa cảnh này khi dựng lại") + "</button>";
    html += '<div class="editor-pair"><button class="editor-tool" id="clipReplace" type="button">Thay clip</button>' + (c.kind === "video" ? '<button class="editor-tool" id="clipOther" type="button">Đổi đoạn khác</button>' : "") + '</div><div id="clipChoices" class="editor-choices" hidden></div>';
    if (c.kind === "video" && reach > 0.05) html += field("Khoảnh khắc trong video gốc", '<input id="clipMoment" type="range" min="0" max="' + reach.toFixed(2) + '" step="0.04" value="' + c.sourceIn.toFixed(2) + '">');
    html += selectField("clipTransition", "Chuyển cảnh vào đoạn này", TRANSITIONS, c.transition || "none") + selectField("clipFit", "Khung hình", { contain: "Hiện đủ hình", cover: "Lấp đầy khung" }, c.fit || "contain");
    if (c.kind === "video") html += checkField("clipMuted", "Tắt tiếng đoạn này", c.muted);
  } else if (c.kind === "text") {
    html += field("Nội dung", '<textarea id="textBody" rows="3" maxlength="200">' + esc(c.text) + "</textarea>") + selectField("textPosition", "Vị trí", TEXT_POSITIONS, c.position) + selectField("textLook", "Kiểu chữ", TEXT_LOOKS, c.look) +
      field("Cỡ chữ", '<input id="textSize" type="range" min="3" max="18" step="0.5" value="' + c.size + '">') + field("Màu chữ", '<input id="textColor" type="color" value="' + esc(c.color) + '">');
  }
  html += "<details><summary>Thời gian chính xác</summary>" + numberField("clipStart", "Vị trí trên dòng thời gian (giây)", c.start) + numberField("clipIn", "Điểm đầu nguồn (giây)", c.sourceIn) + numberField("clipOut", "Điểm cuối nguồn (giây)", c.sourceOut) + '<button class="editor-tool wide" id="applyClipTiming" type="button">Áp dụng thời gian</button></details>';
  body.innerHTML = html;
  const listen = (id, type, fn) => $(id)?.addEventListener(type, e => { if (!lockedNotice(c)) fn(e.target); });
  /* Kéo thanh trượt hay gõ chữ liên tục chỉ tạo một bước hoàn tác. */
  const live = (id, apply) => { let saved = false; listen(id, "input", el => { if (!saved) { checkpoint(); saved = true; } apply(el); paint(); }); $(id)?.addEventListener("change", () => { saved = false; renderTimeline(); }); };
  const choose = (id, apply) => listen(id, "change", el => { checkpoint(); apply(el); refresh(); });
  listen("clipPin", "click", () => { checkpoint(); c.pinned = !c.pinned; refresh(); });
  listen("clipReplace", "click", () => showChoices(c));
  listen("clipOther", "click", () => otherMoment(c));
  live("clipMoment", el => { stopPlayback(); c.sourceIn = Number(el.value); c.sourceOut = c.sourceIn + c.duration; if (state.playhead < c.start || state.playhead >= endOf(c)) { state.playhead = shownAt = c.start; updateTimeLabels(); } });
  choose("clipTransition", el => { c.transition = el.value; });
  choose("clipFit", el => { c.fit = el.value; });
  choose("clipMuted", el => { c.muted = el.checked; });
  live("textBody", el => { c.text = el.value; });
  live("textSize", el => { c.size = Number(el.value); });
  live("textColor", el => { c.color = el.value; });
  choose("textPosition", el => { c.position = el.value; });
  choose("textLook", el => { c.look = el.value; });
  listen("applyClipTiming", "click", () => {
    const num = (id, fallback) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? Math.max(0, v) : fallback; };
    const max = sourceLength(c), inn = clamp(num("clipIn", c.sourceIn), 0, max - MIN_CLIP), out = clamp(num("clipOut", c.sourceOut), inn + MIN_CLIP, max);
    checkpoint();
    c.sourceIn = inn;
    c.sourceOut = out;
    c.duration = out - inn;
    c.start = freeStart(c.trackId, num("clipStart", c.start), c.duration, c.id);
    recalcDuration();
    refresh();
  });
}
/* Vẽ lại sau khi thay đổi dòng thời gian và cập nhật đúng khung hình đang xem. */
function refresh() {
  renderTimeline();
  renderInspector();
  $("editorClipCount").textContent = state.clips.length + " đoạn";
  if (!state.playing) setPlayhead(state.playhead);
}
function renderAll() { renderMedia(); refresh(); updateHistoryButtons(); }
function updateTimeLabels() {
  const end = contentEnd();
  $("editorPlayhead").style.left = LABEL_W + state.playhead * state.zoom + "px";
  $("editorPlayheadTime").textContent = $("editorCurrentTime").textContent = fmt(state.playhead);
  $("editorDuration").textContent = fmt(end);
  $("editorSeek").value = String(end ? Math.round(clamp(state.playhead / end, 0, 1) * 1000) : 0);
}

/* ---------- Xem trước ---------- */
function activeVisual(t) {
  const visible = state.tracks.filter(x => x.kind === "video" && !x.hidden);
  for (const track of visible.reverse()) {
    const clip = state.clips.find(c => c.trackId === track.id && t >= c.start - 1e-6 && t < endOf(c) - 1e-6);
    if (clip) return clip;
  }
  return null;
}
const preview = createPreview({ canvas: $("editorCanvas"), holder: $("editorSources"), state, getFile, getUrl, getTrack, onReady: () => { if (!state.playing) paint(); } });
let shownAt = 0;
function setAspect(name) { state.aspect = name; $("editorAspect").value = name; preview.setAspect(name); }
/* Khi đang dừng: nạp đúng nguồn tại vị trí cần xem rồi vẽ; nguồn chưa sẵn sàng thì vẽ khi tải xong. */
function paint() {
  const c = activeVisual(shownAt);
  $("editorPreviewPlaceholder").hidden = state.clips.length > 0;
  $("editorCurrentClip").textContent = c ? c.name : state.clips.length ? "Khoảng trống" : "Chưa chọn đoạn";
  if (preview.show(c, shownAt, false)) preview.draw(c, shownAt, false);
}
function audioPlayer(c) {
  let a = state.audioPlayers.get(c.id);
  if (!a) {
    a = new Audio(getUrl(getFile(c.fileId)));
    a.preload = "auto";
    a.dataset.editorAudio = c.id;
    a.hidden = true;
    root.append(a);
    state.audioPlayers.set(c.id, a);
  }
  return a;
}
const audioActive = (c, t) => t >= c.start && t < endOf(c) && !getTrack(c.trackId)?.muted && !getTrack(c.trackId)?.hidden;
function syncAudio(t) {
  for (const c of state.clips) {
    if (c.kind !== "audio") continue;
    const a = audioPlayer(c), target = c.sourceIn + (t - c.start);
    if (!audioActive(c, t)) { if (!a.paused && !a.muted) a.pause(); continue; }
    a.muted = false;
    if (Math.abs(a.currentTime - target) > 0.3) a.currentTime = target;
    if (a.paused) a.play().catch(() => {});
  }
}
/* Safari chỉ cho phát âm thanh đã được "mở khóa" trong lúc người dùng chạm nút Phát. */
function primeAudio() {
  for (const c of state.clips) {
    if (c.kind !== "audio" || audioActive(c, state.playhead)) continue;
    const a = audioPlayer(c);
    if (a.dataset.primed) continue;
    a.dataset.primed = "1";
    a.muted = true;
    a.play().then(() => { if (a.muted) { a.pause(); a.muted = false; } }).catch(() => { a.muted = false; });
  }
}
const pauseAudio = () => { for (const a of state.audioPlayers.values()) if (!a.muted) a.pause(); };
function clearAudioPlayers() { for (const a of state.audioPlayers.values()) { a.pause(); a.remove(); } state.audioPlayers.clear(); }

/* ---------- Phát ---------- */
function upcoming(t) {
  return state.clips.filter(c => c.kind === "video" && c.start > t && c.start < t + 4 && !getTrack(c.trackId)?.hidden).sort((a, b) => a.start - b.start).slice(0, 2);
}
function playbackTick(now) {
  if (!state.playing) return;
  const dt = clamp((now - state.lastFrame) / 1000, 0, 0.12), c = activeVisual(state.playhead);
  state.lastFrame = now;
  if (preview.show(c, state.playhead, true)) {
    state.stalled = 0;
    const el = c?.kind === "video" ? preview.active().el : null;
    if (el?.paused && !el.ended) playVideo(el);
    preview.draw(c, state.playhead, true);
    syncAudio(state.playhead);
    state.playhead += dt + drift(c, el);
    if (c) $("editorCurrentClip").textContent = c.name;
  } else {
    pauseAudio();
    state.stalled += dt;
    if (state.stalled > STALL_LIMIT) { stopPlayback(); setStatus("Không phát được " + c.name); return; }
  }
  preload();
  if (state.playhead >= contentEnd() - 1e-3) { stopPlayback(); setPlayhead(contentEnd()); return; }
  updateTimeLabels();
  followPlayhead();
  state.raf = requestAnimationFrame(playbackTick);
}
const preload = () => preview.preload(upcoming(state.playhead));
/* Kéo đồng hồ về phía nhạc (nếu có) hoặc hình, từng chút một để không giật. */
function drift(c, el) {
  const music = state.clips.find(x => x.kind === "audio" && audioActive(x, state.playhead) && !state.audioPlayers.get(x.id)?.paused);
  const lead = music ? music.start + state.audioPlayers.get(music.id).currentTime - music.sourceIn - state.playhead
    : el && !el.ended && !el.paused ? c.start + el.currentTime - c.sourceIn - state.playhead : 0;
  return Math.abs(lead) < 0.5 ? clamp(lead * 0.12, -0.012, 0.03) : 0;
}
function playVideo(el) {
  el.play().catch(err => { if (err.name === "NotAllowedError") { stopPlayback(); setStatus("Chạm ▶ lần nữa để phát"); } });
}
function followPlayhead() {
  const scroll = $("editorTimelineScroll"), x = LABEL_W + state.playhead * state.zoom;
  if (x > scroll.scrollLeft + scroll.clientWidth - 30 || x < scroll.scrollLeft + LABEL_W) scroll.scrollLeft = Math.max(0, x - LABEL_W - 40);
}
function startPlayback() {
  if (state.playing || !state.clips.length) return;
  if (state.playhead >= contentEnd() - 0.02) state.playhead = 0;
  state.playing = true;
  state.stalled = 0;
  state.lastFrame = performance.now();
  $("editorPlayButton").textContent = "Ⅱ";
  const c = activeVisual(state.playhead), ok = preview.show(c, state.playhead, true);
  if (c?.kind === "video") playVideo(preview.active().el);
  preload();
  preview.prime();
  primeAudio();
  if (ok) syncAudio(state.playhead);
  state.raf = requestAnimationFrame(playbackTick);
}
function stopPlayback() {
  state.playing = false;
  cancelAnimationFrame(state.raf);
  preview.pause();
  for (const a of state.audioPlayers.values()) a.pause();
  $("editorPlayButton").textContent = "▶";
}
function togglePlay() { state.playing ? stopPlayback() : startPlayback(); }
function setPlayhead(t) {
  state.playhead = clamp(Number(t) || 0, 0, state.duration);
  /* Ở đúng điểm kết thúc vẫn giữ khung hình cuối thay vì màn hình đen. */
  const end = contentEnd();
  shownAt = end && Math.abs(state.playhead - end) < 1e-3 ? end - 0.04 : state.playhead;
  if (state.playing) syncAudio(state.playhead); else paint();
  updateTimeLabels();
}

/* ---------- Lệnh dựng ---------- */
function splitSelected() {
  const t = state.playhead, inside = c => c && t > c.start + 0.08 && t < endOf(c) - 0.08;
  const chosen = getClip(state.selected), c = inside(chosen) ? chosen : activeVisual(t);
  if (!inside(c)) { setStatus("Đưa đầu phát vào giữa đoạn cần tách"); return; }
  if (lockedNotice(c)) return;
  stopPlayback();
  checkpoint();
  const offset = t - c.start, right = { ...c, id: uid(), transition: "none", start: t, sourceIn: c.sourceIn + offset, duration: c.duration - offset };
  c.duration = offset;
  c.sourceOut = c.sourceIn + offset;
  state.clips.push(right);
  state.selected = right.id;
  refresh();
}
function deleteSelected() {
  const c = getClip(state.selected);
  if (!c || lockedNotice(c)) return;
  stopPlayback();
  checkpoint();
  state.clips = state.clips.filter(x => x !== c);
  state.selected = null;
  recalcDuration();
  refresh();
}
function addTrack() {
  const chosen = getTrack(getClip(state.selected)?.trackId)?.kind, kind = chosen === "audio" ? "audio" : "video", same = state.tracks.filter(t => t.kind === kind), n = same.length + 1;
  checkpoint();
  const track = newTrack((kind === "audio" ? "a" : "v") + n, (kind === "audio" ? "A" + n + " · Âm thanh" : "V" + n + " · Hình ảnh"), kind);
  state.tracks.splice(state.tracks.indexOf(same.at(-1)) + 1, 0, track);
  refresh();
}
/* ---------- Thay clip, đổi khoảnh khắc, thêm chữ ---------- */
function putSource(c, file, sourceIn) {
  const kind = kindOf(file.type), length = kind === "image" ? c.duration : Math.min(c.duration, file.duration);
  checkpoint();
  Object.assign(c, { fileId: file.id, name: file.name, kind, duration: length, sourceIn: kind === "image" ? 0 : clamp(sourceIn, 0, file.duration - length) });
  c.sourceOut = c.sourceIn + c.duration;
  recalcDuration();
  refresh();
  setPlayhead(c.start);
}
function showChoices(c) {
  const box = $("clipChoices");
  box.hidden = !box.hidden;
  if (box.hidden) return;
  box.replaceChildren();
  const add = (label, thumb, action) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "editor-choice";
    b.innerHTML = '<span class="editor-media-thumb"' + (thumb ? ' style="background-image:url(' + thumb + ')"' : "") + ">" + (thumb ? "" : "＋") + "</span><small>" + esc(label) + "</small>";
    b.addEventListener("click", action);
    box.append(b);
  };
  const use = file => { stopPlayback(); const best = file.moments?.length ? rankMoments([file], { dur: c.duration, used: usedBy(c) })[0]?.sourceIn : 0; putSource(c, file, best || 0); };
  add("Tệp mới", "", () => {
    const input = Object.assign(document.createElement("input"), { type: "file", accept: "video/*,image/*" });
    input.addEventListener("change", async () => { const [file] = await readFiles(input.files); if (file && getClip(c.id)) use(file); });
    input.click();
  });
  for (const f of state.files) if (kindOf(f.type) !== "audio") add(f.name, thumbAt(f, (f.duration || 0) / 2), () => use(f));
}
const usedBy = skip => state.clips.filter(x => x.kind === "video" && x.id !== skip.id).map(x => ({ fileId: x.fileId, start: x.sourceIn, end: x.sourceIn + x.duration }));
const tried = new Map();
async function otherMoment(c) {
  stopPlayback();
  const files = state.files.filter(f => kindOf(f.type) === "video");
  for (const f of files) if (!f.moments) {
    setStatus("Đang xem " + f.name + "…");
    try { Object.assign(f, await analyzeFootage(getUrl(f))); } catch { f.moments = []; }
  }
  if (!getClip(c.id)) return;
  const seen = tried.get(c.id) || [];
  seen.push({ fileId: c.fileId, start: c.sourceIn, end: c.sourceIn + c.duration });
  const list = rankMoments(files.filter(f => f.duration >= c.duration), { dur: c.duration, used: usedBy(c) });
  const fresh = m => overlap(seen, m.fileId, m.sourceIn, m.sourceIn + m.length) < 0.5;
  let next = list.find(fresh);
  if (!next) { seen.splice(0, seen.length - 1); next = list.find(fresh); }
  tried.set(c.id, seen);
  if (!next) { setStatus("Không còn đoạn nào khác đủ dài"); return; }
  putSource(c, getFile(next.fileId), next.sourceIn);
}
function addText() {
  let track = state.tracks.find(t => t.kind === "text" && !t.locked);
  if (!track) { setStatus("Lớp chữ đang bị khóa"); return; }
  stopPlayback();
  checkpoint();
  const c = { id: uid(), fileId: null, name: "Chữ", kind: "text", trackId: track.id, duration: 2.5, sourceIn: 0, sourceOut: 2.5, text: "Nhập chữ", position: "bottom", look: "outline", size: 7, color: "#ffffff" };
  c.start = freeStart(track.id, state.playhead, c.duration, c.id);
  state.clips.push(c);
  state.selected = c.id;
  recalcDuration();
  refresh();
  setPlayhead(c.start + 0.3);
}
function setZoom(v) {
  state.zoom = clamp(Number(v) || 70, 18, 240);
  $("editorZoom").value = state.zoom;
  $("editorZoomValue").textContent = Math.round(state.zoom) + "%";
  renderTimeline();
}

/* ---------- Khung làm việc ---------- */
const main = $("editorMain");
const PANELS = { media: ["editorMedia", "restoreMedia", "mediaSplitter", "--media-w"], inspector: ["editorInspector", "restoreInspector", "inspectSplitter", "--inspect-w"] };
const panelWidth = {};
function setCollapsed(which, collapsed) {
  const [panel, restoreButton, splitter, prop] = PANELS[which];
  if (state.drawer) { setDrawer(state.drawer); return; }
  $(panel).classList.toggle("editor-panel-collapsed", collapsed);
  $(splitter).classList.toggle("editor-panel-collapsed", collapsed);
  $(restoreButton).hidden = !collapsed;
  if (collapsed) { panelWidth[which] = main.style.getPropertyValue(prop); main.style.setProperty(prop, "0px"); }
  else if (panelWidth[which]) main.style.setProperty(prop, panelWidth[which]);
  else main.style.removeProperty(prop);
}
function setDrawer(which) {
  state.drawer = state.drawer === which ? "" : which;
  for (const [key, [panel, restoreButton, splitter, prop]] of Object.entries(PANELS)) {
    const el = $(panel);
    if (el.classList.contains("editor-panel-collapsed")) {
      el.classList.remove("editor-panel-collapsed");
      $(splitter).classList.remove("editor-panel-collapsed");
      $(restoreButton).hidden = true;
      main.style.removeProperty(prop);
    }
    el.classList.toggle("drawer-open", state.drawer === key);
  }
}
function bindSplitter(id, apply) {
  $(id).addEventListener("pointerdown", e => { e.preventDefault(); trackPointer($(id), e, ev => apply(ev, main.getBoundingClientRect()), () => {}); });
}
const sideLimit = (box, other) => box.width - $(other).getBoundingClientRect().width - 280;
bindSplitter("mediaSplitter", (ev, box) => main.style.setProperty("--media-w", clamp(ev.clientX - box.left, 170, Math.max(170, sideLimit(box, "editorInspector"))) + "px"));
bindSplitter("inspectSplitter", (ev, box) => main.style.setProperty("--inspect-w", clamp(box.right - ev.clientX, 200, Math.max(200, sideLimit(box, "editorMedia"))) + "px"));
bindSplitter("timelineSplitter", (ev, box) => main.style.setProperty("--timeline-h", clamp(box.bottom - ev.clientY, 150, Math.max(150, box.height - 190)) + "px"));

/* ---------- Dự án ---------- */
async function saveProject() {
  try {
    for (const f of state.files) await storePut("assets", f.id, f.blob);
    await storePut("projects", "latest", {
      name: $("editorProjectName").value || "Dự án chưa đặt tên", savedAt: Date.now(),
      files: state.files.map(({ id, name, type, size, duration, width, height, moments, made, isSample }) => ({ id, name, type, size, duration, width, height, moments, made, isSample })),
      clips: state.clips.map(c => ({ ...c })), tracks: state.tracks.map(t => ({ ...t })), zoom: state.zoom, aspect: state.aspect, auto: state.auto
    });
    setStatus("Đã lưu trên thiết bị");
    return true;
  } catch (e) {
    setStatus("Không lưu được · Kiểm tra dung lượng");
    return false;
  }
}
async function openProject() {
  try {
    const p = await storeGet("projects", "latest");
    if (!p) { alert("Chưa có dự án được lưu trên thiết bị này."); return; }
    const files = [];
    for (const meta of p.files) {
      const blob = await storeGet("assets", meta.id);
      if (!blob) throw new Error("Thiếu tệp " + meta.name);
      const entry = { ...meta, blob, url: null };
      if (!entry.duration && kindOf(entry.type) !== "image") entry.duration = await probeDuration(entry);
      files.push(entry);
    }
    stopPlayback();
    clearAudioPlayers();
    for (const f of state.files) if (f.url) URL.revokeObjectURL(f.url);
    makeThumbs(files);
    /* Bản v68 có thể đã lưu đoạn hỏng (thời lượng không phải số); khôi phục về độ dài nguồn. */
    const clips = p.clips.map(c => {
      if (Number.isFinite(c.duration) && c.duration > 0) return { ...c };
      const duration = files.find(f => f.id === c.fileId)?.duration || 5;
      return { ...c, start: Number.isFinite(c.start) ? c.start : 0, duration, sourceIn: 0, sourceOut: duration };
    });
    Object.assign(state, { files, clips, tracks: p.tracks.map(t => ({ ...t })), selected: clips[0]?.id || null, playhead: 0, history: [], future: [], auto: p.auto || null });
    if (!state.tracks.some(t => t.kind === "text")) state.tracks.unshift(newTrack("t1", "T1 · Chữ", "text"));
    preview.reset();
    setAspect(p.aspect || "16:9");
    $("editorProjectName").value = p.name;
    recalcDuration();
    setZoom(p.zoom);
    renderAll();
    setStatus("Đã mở dự án · " + new Date(p.savedAt).toLocaleString("vi-VN"));
  } catch (e) { alert("Không thể mở dự án: " + e.message); }
}

/* ---------- Gắn sự kiện ---------- */
const on = (id, handler, type = "click") => $(id).addEventListener(type, handler);
on("editorImport", () => $("editorFiles").click());
on("editorImportSecondary", () => $("editorFiles").click());
on("editorFiles", async e => { const files = [...e.target.files]; e.target.value = ""; await importFiles(files); }, "change");
on("editorAddTrack", addTrack);
on("editorSplit", splitSelected);
on("editorDelete", deleteSelected);
on("editorPlayButton", togglePlay);
on("editorUndo", undo);
on("editorRedo", redo);
on("editorSaveProject", saveProject);
on("editorOpenProject", openProject);
on("editorDrawerMedia", () => setDrawer("media"));
on("editorDrawerInspector", () => setDrawer("inspector"));
on("editorAddMenu", () => root.classList.toggle("show-add-menu"));
on("editorSeek", e => { stopPlayback(); setPlayhead(Number(e.target.value) / 1000 * contentEnd()); }, "input");
on("editorZoom", e => setZoom(e.target.value), "input");
on("editorZoomOut", () => setZoom(state.zoom - 10));
on("editorZoomIn", () => setZoom(state.zoom + 10));
on("editorFit", () => setZoom(($("editorTimelineScroll").clientWidth - LABEL_W - 14) / Math.max(1, contentEnd())));
on("editorCollapseMedia", () => setCollapsed("media", true));
on("editorCollapseInspector", () => setCollapsed("inspector", true));
on("restoreMedia", () => setCollapsed("media", false));
on("restoreInspector", () => setCollapsed("inspector", false));
on("editorProjectName", markDirty, "input");
on("editorAddText", () => { root.classList.remove("show-add-menu"); addText(); });
on("editorAspect", e => { checkpoint(); setAspect(e.target.value); paint(); }, "change");
function toggleFullscreen() {
  const el = $("editorPreviewFrame");
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
}
on("editorFullscreen", toggleFullscreen);
on("editorPreviewFullscreen", toggleFullscreen);
const ruler = $("editorRuler");
ruler.addEventListener("pointerdown", e => {
  const scrub = ev => setPlayhead((ev.clientX - ruler.getBoundingClientRect().left) / state.zoom);
  stopPlayback();
  scrub(e);
  trackPointer(ruler, e, scrub, () => {});
});
document.addEventListener("keydown", e => {
  if (root.hidden || !document.body.classList.contains("editor-mode")) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== "range", cmd = e.metaKey || e.ctrlKey, key = e.key.toLowerCase();
  if (typing) return;
  const action = cmd && key === "z" ? (e.shiftKey ? redo : undo) : cmd && key === "y" ? redo : cmd && key === "b" ? splitSelected
    : e.code === "Space" ? togglePlay : key === "delete" || key === "backspace" ? deleteSelected : null;
  if (action) { e.preventDefault(); action(); }
});
root.addEventListener("dragover", e => e.preventDefault());
root.addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files); });
document.addEventListener("click", e => {
  const panel = e.target.closest("[data-panel]")?.dataset.panel;
  if (!panel) return;
  document.body.classList.toggle("editor-mode", panel === "edit");
  if (panel !== "edit") stopPlayback();
});
$("brandHome")?.addEventListener("click", () => { stopPlayback(); document.body.classList.remove("editor-mode"); });
if (document.body.dataset.workspace === "edit") document.body.classList.add("editor-mode");
setAspect(state.aspect);
setZoom(state.zoom);
renderAll();
initAuto({ $, root, state, uid, kindOf, getUrl, contentEnd, checkpoint, readFiles, stopPlayback, setAspect, recalcDuration, renderAll, setPlayhead, setStatus, newTrack, setZoom, isVisual });
