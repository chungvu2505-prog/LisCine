/* Kho nhạc của tôi: file nhạc thật chia theo bốn mood, nằm trong IndexedDB riêng nên dự án nào cũng dùng lại được. Không tải lên đâu cả. */
import { $, esc, toast, pickFiles, dropZone, optionList, ICONS } from "./ui.js";
import { BEAT_V, beatOf } from "./media.js";
export const MOODS = { lux: ["Sang trọng / Đá quý", "Sang trọng"], zen: ["Trà đạo / Thiền / Thư giãn", "Trà đạo, thiền"], fast: ["Nhịp nhanh / Bán hàng / TikTok", "Nhịp nhanh"], cine: ["Điện ảnh / Cảm xúc", "Điện ảnh"] };
const BY_GENRE = { luxury: "lux", zen: "zen", food: "zen", film: "cine", travel: "cine", vlog: "cine", learn: "cine", business: "cine" }, TYPES = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", flac: "audio/flac", ogg: "audio/ogg" }, KEEP = "liscine-mood";
export const moodOf = genre => BY_GENRE[genre] || (genre ? "fast" : "");
const FREE = [["Pixabay", "https://pixabay.com/music/"], ["Mixkit", "https://mixkit.co/free-stock-music/"], ["YouTube Audio Library", "https://studio.youtube.com/"]];
/* ---------- Kho trên máy ---------- */
const open = () => new Promise((ok, no) => { const q = indexedDB.open("liscine-music", 1); q.onupgradeneeded = () => { q.result.createObjectStore("songs"); q.result.createObjectStore("sound"); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/* songs giữ thông tin, sound giữ file: mở danh sách thì không phải đọc hết các file nặng. */
async function work(mode, fn) { const d = await open(); try { return await new Promise((ok, no) => { const tx = d.transaction(["songs", "sound"], mode), q = fn(tx.objectStore("songs"), tx.objectStore("sound")); tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error); }); } finally { d.close(); } }
const lengthOf = url => new Promise(ok => { const a = new Audio(), end = v => { clearTimeout(t); a.removeAttribute("src"); a.load(); ok(v); }, t = setTimeout(() => end(0), 15000); a.preload = "metadata"; a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(0); a.src = url; });
/* Ứng dụng Tệp đôi khi không cho biết loại file: đoán theo đuôi tên. */
export const typed = f => /^audio\//.test(f.type) ? f.type : TYPES[f.name?.split(".").pop().toLowerCase()] || "";
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function initLibrary(api) {
  const { state } = api, player = new Audio(), views = new Set();
  let songs = [], playing = null, url = "", mood = "lux", ready = work("readonly", s => s.getAll()).then(l => { songs = l || []; }).catch(() => {});
  try { const m = localStorage.getItem(KEEP); if (MOODS[m]) mood = m; } catch {}
  const setMood = m => { mood = m; try { localStorage.setItem(KEEP, m); } catch {} };
  const quiet = () => { player.pause(); player.removeAttribute("src"); if (url) URL.revokeObjectURL(url); url = ""; playing = null; };
  player.addEventListener("ended", () => { quiet(); paint(); });
  const paint = () => { for (const v of [...views]) if (v.host.isConnected) draw(v); else views.delete(v); };
  const blobOf = id => work("readonly", (s, b) => b.get(id));
  async function add(files, to = mood) {
    await ready;
    const bad = [], fresh = [];
    for (const f of files) {
      const type = typed(f);
      if (!type) { bad.push(f.name); continue; }
      const had = songs.find(s => s.name === f.name && s.size === f.size);
      if (had) { fresh.push(had); continue; }
      const link = URL.createObjectURL(f), duration = await lengthOf(link);
      URL.revokeObjectURL(link);
      if (!duration) { bad.push(f.name); continue; }
      const song = { id: api.uid(), name: f.name, type, size: f.size, duration, mood: to, added: Date.now(), used: 0, beat: null };
      try { const data = new Blob([await f.arrayBuffer()], { type }); await work("readwrite", (s, b) => { s.put(song, song.id); b.put(data, song.id); }); songs.push(song); fresh.push(song); }
      catch { toast("Máy hết chỗ nên chưa lưu được bài này vào kho."); break; }
    }
    if (fresh.length) navigator.storage?.persist?.().catch(() => {});
    if (bad.length) toast("Không đọc được: " + bad.join(", "));
    paint();
    return fresh;
  }
  const change = async (id, patch) => { const s = songs.find(x => x.id === id); if (!s) return; Object.assign(s, patch); await work("readwrite", o => { o.put(s, id); }).catch(() => {}); };
  /* Đưa bài trong kho vào dự án. Đã có trong dự án thì dùng lại đúng file đó. */
  async function use(id) {
    await ready;
    const s = songs.find(x => x.id === id);
    if (!s) return null;
    let f = state.files.find(x => x.libId === id && api.isRaw(x));
    if (!f) {
      const data = await blobOf(id);
      if (!data) { toast("File nhạc này không còn trên máy. Hãy thêm lại."); return null; }
      [f] = await api.readFiles([new File([data], s.name, { type: s.type })]);
      if (!f) return null;
      f.libId = id;
      if (s.beat) f.beat = s.beat;
    }
    change(id, { used: Date.now() });
    return f;
  }
  /* Chưa chọn bài: lấy bài lâu chưa dùng nhất trong mood hợp thể loại; mood đó trống thì lấy mood đang mở. */
  async function suggest(genre) {
    await ready;
    for (const m of [moodOf(genre) || mood, mood]) { const l = songs.filter(s => s.mood === m).sort((a, b) => a.used - b.used || a.added - b.added); if (l.length) return use(l[0].id); }
    return null;
  }
  const keepBeat = f => { if (f?.libId && f.beat) change(f.libId, { beat: f.beat }).then(paint); };
  /* Mỗi lúc chỉ giải mã một bài, xong là bỏ bản giải mã, chỉ giữ số liệu nhịp. still: bài đó còn cần nghe nữa không. */
  let line = Promise.resolve();
  const hearing = new Map();
  function hear(f, still = () => true) {
    if (f.beat?.v === BEAT_V) return Promise.resolve(f.beat);
    if (hearing.has(f.id)) return hearing.get(f.id);
    const p = line = line.then(async () => {
      try { if (still()) { f.beat = await beatOf(f.blob).catch(() => ({ v: BEAT_V, bpm: 0, phase: 0, confidence: 0 })); keepBeat(f); api.markDirty(); } } finally { hearing.delete(f.id); }
      return f.beat || null;
    });
    hearing.set(f.id, p);
    return p;
  }
  function draw(v) {
    const { host, picked, onPick } = v, now = picked(), list = songs.filter(s => s.mood === mood).sort((a, b) => b.added - a.added), loose = state.files.filter(f => !f.libId && api.isRaw(f) && api.kindOf(f.type) === "audio"), row = (key, name, sub, on, tail) => `<div class="lib-row"${on ? " data-on" : ""}><button type="button" class="icon" data-play="${key}" aria-label="Nghe thử ${esc(name)}">${playing === key ? "Ⅱ" : "▶"}</button><button type="button" class="lib-name" data-song="${key}" aria-pressed="${on}"><b>${esc(name.replace(/\.[^.]+$/, ""))}</b><small>${sub}</small></button>${tail}</div>`;
    const about = (d, b) => `${mmss(d)}${b?.bpm ? ` · ${Math.round(b.bpm)} BPM` : ""}`, chosen = songs.find(s => s.id === now?.libId);
    host.innerHTML = `<div class="lib-moods" role="group" aria-label="Kho nhạc theo mood">${Object.entries(MOODS).map(([k, m]) => { const n = songs.filter(s => s.mood === k).length; return `<button type="button" data-mood="${k}" aria-pressed="${k === mood}" title="${m[0]}">${m[0]}${n ? ` <b class="mono">${n}</b>` : ""}</button>`; }).join("")}</div>
      <div class="lib-list">${list.map(s => row(s.id, s.name, about(s.duration, s.beat), now?.libId === s.id, `<button type="button" class="icon" data-drop="${s.id}" aria-label="Xóa ${esc(s.name)} khỏi kho">${ICONS.trash}</button>`)).join("") || '<p class="hint">Mục này chưa có bài nào.</p>'}</div>
      <button type="button" class="btn wide" id="libAdd-${v.id}">＋ Thả hoặc chọn MP3 vào mục này</button>
      ${loose.length ? `<p class="label">Nhạc đang có trong dự án</p><div class="lib-list">${loose.map(f => row(f.id, f.name, about(f.duration, f.beat), now?.id === f.id, "")).join("")}</div>` : ""}
      ${chosen ? `<label class="field"><span>Chuyển bài đang chọn sang</span><select data-move>${optionList(Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k, m[0]])), chosen.mood)}</select></label>` : ""}
      <p class="hint">Nhạc miễn phí: ${FREE.map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(", ")}. Xem giấy phép của từng bài trước khi đăng.</p>`;
    for (const b of host.querySelectorAll("[data-mood]")) b.addEventListener("click", () => { setMood(b.dataset.mood); paint(); });
    for (const b of host.querySelectorAll("[data-song]")) b.addEventListener("click", async () => { quiet(); const k = b.dataset.song, f = api.getFile(k) || await use(k); if (f) onPick(f); paint(); });
    for (const b of host.querySelectorAll("[data-play]")) b.addEventListener("click", async () => {
      const k = b.dataset.play, same = playing === k;
      quiet();
      if (!same) { api.stopPlayback(); playing = k; const data = api.getFile(k)?.blob || await blobOf(k); if (playing !== k || !data) return; url = URL.createObjectURL(data); player.src = url; player.play().catch(() => { quiet(); paint(); toast("Chạm ▶ lần nữa để nghe."); }); }
      paint();
    });
    for (const b of host.querySelectorAll("[data-drop]")) b.addEventListener("click", async () => {
      const s = songs.find(x => x.id === b.dataset.drop);
      if (!s || !await (api.ask || confirm)(`Xóa “${s.name}” khỏi kho nhạc? Dự án đang dùng bài này vẫn giữ được nhạc.`)) return;
      quiet();
      await work("readwrite", (o, w) => { o.delete(s.id); w.delete(s.id); }).catch(() => {});
      songs = songs.filter(x => x !== s);
      for (const f of state.files) if (f.libId === s.id) delete f.libId;
      api.markDirty();
      paint();
    });
    host.querySelector("[data-move]")?.addEventListener("change", async e => { await change(chosen.id, { mood: e.target.value }); setMood(e.target.value); paint(); });
    $("libAdd-" + v.id).addEventListener("click", () => bring(v));
  }
  const take = async (v, files) => { const l = await add(files); if (l.length) { const f = await use(l[0].id); if (f) v.onPick(f); paint(); } };
  const bring = v => pickFiles("audio/*", true, files => take(v, files));
  /* Gắn kho vào một khung. picked: file đang chọn; onPick: khi người dùng chọn bài. */
  function mount(host, id, picked, onPick) {
    const v = { host, id, picked, onPick };
    for (const x of views) if (x.id === id) views.delete(x);
    views.add(v);
    if (!host.dataset.drop) { host.dataset.drop = "1"; dropZone(host, files => take([...views].find(x => x.host === host), files)); }
    draw(v);
    ready.then(() => { if (host.isConnected && views.has(v)) draw(v); });
  }
  return { mount, hear, use, add, suggest, keepBeat, quiet, bring: id => { const v = [...views].find(x => x.id === id); if (v) bring(v); }, count: () => songs.length };
}
