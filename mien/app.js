/* Miên Studio: hôm nay làm gì, thả clip vào đúng cảnh, duyệt rồi đăng. */
import { $, dropZone, esc, fileName, download, pickFiles, toast, uid } from "../editor/ui.js";
import { initLibrary } from "../editor/library.js";
import { AiError, aiOn, getKey, setAiOn, setKey, testKey } from "../editor/gemini.js";
import { ORDER, SHOTS, isLong, THEMES, advice, captionText, gapDays, newJob, risky, scriptFromStory, scriptOf, status, tooFast } from "./kit.js";
import { cloud, connect, drawHub, drawStats, inClaude, queueFilm, reportHtml, saveFile, saveStats, typing } from "./cloud.js";
import { jobFrom } from "./queue.js";
import { Cancelled, planOf, render, sortWithAi, still, study, writeWithAi } from "./make.js";

/* ---------- Lưu trên máy ---------- */
const open = () => new Promise((ok, no) => { const q = indexedDB.open("mien-studio", 1); q.onupgradeneeded = () => { for (const s of ["state", "clips", "films"]) q.result.createObjectStore(s); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
async function db(store, mode, fn) { const d = await open(); try { return await new Promise((ok, no) => { const tx = d.transaction(store, mode), q = fn(tx.objectStore(store)); tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error); }); } finally { d.close(); } }
const state = { start: Date.now(), jobs: THEMES.map(newJob).sort((a, b) => (b.theme === "baotiem") - (a.theme === "baotiem")), current: "", files: {}, song: "", noSong: false, live: false, past: [] };
let timer = 0, film = null, filmUrl = "", tab = "today", stale = false, abort = null;
const write = () => db("state", "readwrite", s => s.put(structuredClone(state), "now")).catch(() => toast("Máy sắp hết chỗ nên chưa lưu được."));
const save = () => { clearTimeout(timer); timer = setTimeout(write, 300); };
addEventListener("pagehide", () => { clearTimeout(timer); write(); });
const job = () => state.jobs.find(j => j.id === state.current) || state.jobs.find(j => !j.posted) || state.jobs[0];
const blobOf = async id => { const b = await db("clips", "readonly", s => s.get(id)); if (!b) throw new Error("Một clip không còn trên máy. Hãy thêm lại."); return b; };
const themeOf = j => THEMES.find(t => t.id === j.theme);
const nameOf = j => j.title || (j.story ? "Chuyện thật" : themeOf(j)?.title || "Clip");
/* Trang trong Claude chặn hộp hỏi của trình duyệt, nên tự vẽ. */
const ask = text => new Promise(r => { $("askText").textContent = text; $("askDialog").returnValue = ""; $("askDialog").onclose = () => r($("askDialog").returnValue === "yes"); $("askDialog").showModal(); });
const day = i => new Date(state.start + gapDays(i) * 864e5).toLocaleDateString("vi-VN", { weekday: "short", day: "numeric", month: "numeric" });
const touched = () => { stale = !!film; save(); };

/* ---------- Kho nhạc dùng chung với LisCine ---------- */
const songs = [], api = { state: { files: songs }, uid, ask: t => ask(t), kindOf: t => t.split("/")[0], isRaw: () => true, getFile: id => songs.find(s => s.id === id), stopPlayback: () => $("film")?.pause(), markDirty: () => {}, readFiles: async list => { const out = []; for (const f of list) { const a = new Audio(), url = URL.createObjectURL(f), duration = await new Promise(r => { a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(0); setTimeout(() => r(0), 15000); a.src = url; }); URL.revokeObjectURL(url); if (duration) out.push({ id: uid(), name: f.name, type: f.type, blob: f, duration }); } songs.push(...out); return out; } }, library = initLibrary(api);
const song = () => state.noSong ? null : songs.find(s => s.libId && s.libId === state.song) || null;
async function wantSong() { if (state.noSong || song()) return song(); const f = state.song && await library.use(state.song).catch(() => null) || await library.suggest("zen").catch(() => null); if (f) { state.song = f.libId; save(); } return f; }

/* ---------- Việc nặng: hiện tiến độ, giữ màn hình sáng ---------- */
async function work(fn) {
  if (abort) return;
  abort = new AbortController();
  $("busy").hidden = false; $("busyBar").value = 0;
  const lock = await navigator.wakeLock?.request("screen").catch(() => null);
  try { return await fn(t => { $("busyText").textContent = t; }, p => { $("busyBar").value = p; }, abort.signal); }
  catch (e) { toast(e instanceof Cancelled || abort.signal.aborted ? "Đã dừng." : e.message || "Có lỗi, thử lại giúp mình."); if (!(e instanceof Cancelled)) console.warn(e); }
  finally { abort = null; $("busy").hidden = true; lock?.release?.().catch(() => {}); }
}
$("busyStop").addEventListener("click", () => abort?.abort());

/* ---------- Hình minh họa cách đặt máy ---------- */
const SKETCH = {
  vong: '<path d="M6 8h52v36H6zM22 8v36M42 8v36M10 34v-9h7v9M27 34V20h9v14M47 34v-11h6v11"/><ellipse cx="32" cy="62" rx="17" ry="8"/><path d="M4 76h56"/>',
  den: '<path d="M8 6h48v72H8zM8 30h48M8 54h48"/><path d="M14 10h36M14 34h36M14 58h36" stroke-width="3"/><circle cx="20" cy="24" r="3"/><circle cx="32" cy="24" r="3"/><circle cx="44" cy="24" r="3"/>',
  chon: '<path d="M6 36h52v36H6zM6 54h52M23 36v36M41 36v36"/><path d="M50 4c-9 4-15 12-17 24M58 12c-8 4-14 10-17 18"/><circle cx="34" cy="33" r="4"/>',
  xau: '<path d="M4 58c14-22 40-26 56-8"/><circle cx="16" cy="44" r="6"/><circle cx="30" cy="37" r="6"/><circle cx="45" cy="39" r="6"/><path d="M60 12 45 32M52 6 40 28"/>',
  tra: '<path d="M14 44h30v12a14 14 0 0 1-14 14h-2a14 14 0 0 1-14-14zM44 48h6a6 6 0 0 1 0 12h-7M8 76h44"/><path d="M22 34c-4-6 4-9 0-16M34 34c-4-6 4-9 0-16"/>'
};
function ring(j) {
  const full = status(j, state.files).full;
  return `<svg class="ring" viewBox="0 0 160 160" role="img" aria-label="Đã có ${full.length} trên 5 cảnh"><circle cx="80" cy="80" r="56" fill="none" stroke="var(--vien)" stroke-width="2"/>${ORDER.map((k, i) => { const a = Math.PI * 2 * i / 5 - Math.PI / 2; return `<circle class="${full.includes(k) ? "on" : "off"}" cx="${(80 + 56 * Math.cos(a)).toFixed(1)}" cy="${(80 + 56 * Math.sin(a)).toFixed(1)}" r="17"/>`; }).join("")}<text x="80" y="88">${full.length}/5</text></svg>`;
}
/* ---------- Hôm nay ---------- */
function drawToday() {
  const j = job(), s = j.script, st = status(j, state.files), bad = risky(s), a = advice(state.jobs);
  $("today").innerHTML = `${reportHtml()}<div class="hero"><div><p class="note">Clip ${state.jobs.indexOf(j) + 1}: ${esc(nameOf(j))}</p><h1>${esc(s.hook)}</h1></div>${ring(j)}</div>
    <button type="button" class="go big" id="toDrop">${st.files ? "Tiếp tục thả clip" : "Có clip rồi, thả vào đây"}</button>
    <div><h2>Quay 5 cảnh này</h2><p class="note">Clip dài khoảng ${isLong(j) ? 30 : 20} giây. Quay chừng 10 đến 15 phút. Cầm máy dọc, 60 khung hình mỗi giây nếu máy có. Thiếu vài cảnh vẫn dựng được.</p></div>
    <ul class="shelf">${ORDER.map(k => `<li class="${st.full.includes(k) ? "lit" : ""}"><svg viewBox="0 0 64 84" aria-hidden="true">${SKETCH[k]}</svg><div><h3>${SHOTS[k].name}</h3><p class="sec">${st.full.includes(k) ? "Đã có clip" : esc(j.guide?.[k]?.sec || SHOTS[k].sec)}</p><p>${esc(j.guide?.[k]?.how || SHOTS[k].how)}</p></div></li>`).join("")}</ul>
    <div><h2>Chữ sẽ hiện trên clip</h2></div><div class="tale"><p>${esc(s.hook)}</p>${s.lines.filter(Boolean).map(l => `<p>${esc(l)}</p>`).join("")}<p><span>${esc(s.cta)}</span></p></div>
    ${bad.length ? `<p class="warn">Nên bỏ “${esc(bad.join("”, “"))}”: hứa chữa bệnh hay đổi vận dễ bị TikTok hạn chế và làm khách mất tin.</p>` : ""}
    <label class="field"><span>Độ dài clip</span><select id="length"><option value="20">Khoảng 20 giây</option><option value="30"${isLong(j) ? " selected" : ""}>Khoảng 30 giây</option></select></label>
    <details id="storyBox"><summary>Đổi câu chuyện</summary><div><div class="themes" role="group" aria-label="Chủ đề">${THEMES.map(t => `<button type="button" data-theme="${t.id}" aria-pressed="${!j.story && t.id === j.theme}">${esc(t.title)}</button>`).join("")}</div>
      <label class="field"><span>Hoặc một chuyện thật, đã được người kể đồng ý</span><textarea id="story" rows="3" maxlength="500" placeholder="Em vừa nghỉ việc, chưa dám nói với mẹ.">${esc(j.story)}</textarea></label>
      <label class="field"><span>Đá bạn dùng (không bắt buộc)</span><input type="text" id="stone" maxlength="40" value="${esc(j.stone)}" placeholder="thạch anh hồng"></label>
      <button type="button" class="quiet" id="rewrite">${aiOn() ? "Nhờ Gemini viết lại" : "Viết lại kịch bản"}</button></div></details>
    <details id="planBox"><summary>Lịch đăng và số liệu</summary><div><p class="note">${a.ready ? `Clip “${esc(a.top)}” nhiều lượt xem nhất, gấp ${String(a.times).replace(".", ",")} lần mức giữa của kênh. “${esc(a.deep)}” được tương tác nhiều nhất trên mỗi lượt xem. Tuần tới nên làm thêm clip gần với hai câu chuyện này.${a.few ? " Mới có vài clip nên đây là gợi ý, chưa phải kết luận." : ""}` : `Đăng rồi nhập số liệu thêm ${a.need} clip nữa, app sẽ so xem câu chuyện nào hợp với kênh.`}</p>
      <ul class="days">${state.jobs.map((x, i) => `<li data-id="${x.id}"><span class="${x === j ? "now" : "note"}">${x.posted ? "Đã đăng" : day(i)}</span><span class="${x === j ? "now" : ""}">${esc(nameOf(x))}</span>${x === j ? "<span></span>" : `<button type="button" class="quiet" data-open="${x.id}">Mở</button>`}${x.posted ? `<div class="stats">${[["views", "Lượt xem"], ["likes", "Thích"], ["comments", "Bình luận"], ["shares", "Chia sẻ"]].map(([k, n]) => `<label class="field"><span>${n}</span><input type="number" inputmode="numeric" min="0" data-stat="${k}" value="${x.stats?.[k] ?? ""}"></label>`).join("")}</div>` : ""}</li>`).join("")}</ul></div></details>`;
  $("toDrop").addEventListener("click", () => show("drop"));
  for (const b of $("today").querySelectorAll("[data-goto]")) b.addEventListener("click", () => show(b.dataset.goto));
  const keep = id => { const was = $(id); was.addEventListener("toggle", () => { opened[id] = was.open; }); was.open = !!opened[id]; };
  keep("storyBox"); keep("planBox");
  for (const b of $("today").querySelectorAll("[data-theme]")) b.addEventListener("click", () => { j.theme = b.dataset.theme; j.title = ""; j.guide = null; j.story = ""; j.script = scriptOf(themeOf(j), { stone: j.stone }); touched(); drawToday(); });
  $("length").addEventListener("change", e => { j.seconds = Number(e.target.value); j.swap = {}; touched(); drawToday(); });
  $("story").addEventListener("change", e => { j.story = e.target.value.trim(); save(); });
  $("stone").addEventListener("change", e => { j.stone = e.target.value.trim(); save(); });
  $("rewrite").addEventListener("click", rewrite);
  for (const b of $("today").querySelectorAll("[data-open]")) b.addEventListener("click", () => { go(b.dataset.open); scrollTo({ top: 0 }); });
  for (const i of $("today").querySelectorAll("[data-stat]")) i.addEventListener("change", () => { const x = state.jobs.find(q => q.id === i.closest("li").dataset.id); x.stats = { ...x.stats, [i.dataset.stat]: Math.max(0, Math.round(Number(i.value) || 0)) }; save(); saveStats({ id: x.id, title: nameOf(x), hook: x.script.hook, posted: x.posted, stats: x.stats }); drawToday(); });
}
const opened = {};
async function rewrite() {
  const j = job(), idea = themeOf(j) || { title: j.title, hook: j.script.hook }, plain = () => j.story ? scriptFromStory(j.story, { stone: j.stone }) : themeOf(j) ? scriptOf(themeOf(j), { stone: j.stone }) : j.script;
  j.story = $("story").value.trim(); j.stone = $("stone").value.trim();
  if (aiOn()) await work(async (say, bar, signal) => { say("Gemini đang viết…"); try { j.script = await writeWithAi({ idea: idea.title + ": " + idea.hook, story: j.story, stone: j.stone, signal }); } catch (e) { if (signal.aborted) throw e; j.script = plain(); toast((e instanceof AiError ? e.message + ". " : "") + "Đã dùng kịch bản có sẵn."); } });
  else j.script = plain();
  touched(); drawToday();
}
function go(id) { state.current = id; dropFilm(); save(); loadFilm(); draw(); }
/* ---------- Thả clip ---------- */
const chip = (id, slot) => { const f = state.files[id]; return `<div class="clip" data-file="${id}">${f.thumb ? `<img src="${f.thumb}" alt="${esc(f.name)}">` : '<span class="blank"></span>'}<button type="button" class="x" data-out="${id}" data-slot="${slot}" aria-label="Bỏ ${esc(f.name)}">✕</button><select data-move="${id}" data-slot="${slot}" aria-label="Cảnh của ${esc(f.name)}">${ORDER.map(k => `<option value="${k}"${k === slot ? " selected" : ""}>${SHOTS[k].short}</option>`).join("")}</select></div>`; };
function drawDrop() {
  const j = job(), st = status(j, state.files), used = new Set(ORDER.flatMap(k => j.files[k])), rest = Object.keys(state.files).filter(id => !used.has(id));
  $("drop").innerHTML = `<div class="hero"><div><p class="note">Clip ${state.jobs.indexOf(j) + 1}</p><h1>Thả clip vào kệ</h1></div>${ring(j)}</div>
    <button type="button" class="bay" id="bay"><b>Chọn tất cả clip cùng lúc</b><span>Clip cũ hay mới đều được. App tự xếp vào từng cảnh, bạn sửa lại nếu nhầm. Clip trên Google Drive thì chọn qua app Tệp.</span></button>
    <ul class="shelf">${ORDER.map(k => `<li class="${st.full.includes(k) ? "lit" : ""}" data-drop="${k}"><svg viewBox="0 0 64 84" aria-hidden="true">${SKETCH[k]}</svg><div><h3>${SHOTS[k].name}</h3><p class="note">${SHOTS[k].why}, ${SHOTS[k].sec}</p><div class="clips">${j.files[k].filter(id => state.files[id]).map(id => chip(id, k)).join("")}<button type="button" class="add" data-add="${k}">Thêm</button></div></div></li>`).join("")}</ul>
    ${rest.length ? `<details><summary>Dùng lại clip cũ (${rest.length})</summary><div><p class="note">Chạm để đưa vào clip này. App tránh lấy lại đúng đoạn đã dùng.</p><div class="clips">${rest.map(id => { const f = state.files[id]; return `<div class="clip"><button type="button" class="add" data-reuse="${id}" aria-label="Dùng lại ${esc(f.name)}" style="padding:0;border:0"><img src="${f.thumb}" alt=""></button><button type="button" class="x" data-erase="${id}" aria-label="Xóa ${esc(f.name)} khỏi app">✕</button><small>${SHOTS[f.slot].name}</small></div>`; }).join("")}</div></div></details>` : ""}
    <div><button type="button" class="go big" id="build"${st.ready ? "" : " disabled"}>Dựng clip</button><p class="note" style="margin-top:10px">${st.ready ? st.missing.length ? `Còn thiếu: ${st.missing.map(k => SHOTS[k].name.toLowerCase()).join(", ")}. App sẽ mượn cảnh khác thay vào.` : "Đủ cảnh rồi." : "Cần ít nhất hai loại cảnh khác nhau để dựng."}</p></div>`;
  $("bay").addEventListener("click", () => pickFiles("video/*", true, l => take(l)));
  dropZone($("bay"), l => take(l));
  for (const li of $("drop").querySelectorAll("[data-drop]")) dropZone(li, l => take(l, li.dataset.drop));
  for (const b of $("drop").querySelectorAll("[data-add]")) b.addEventListener("click", () => pickFiles("video/*", true, l => take(l, b.dataset.add)));
  const pull = (id, slot) => { j.files[slot] = j.files[slot].filter(x => x !== id); j.swap = {}; };
  for (const b of $("drop").querySelectorAll("[data-out]")) b.addEventListener("click", () => { pull(b.dataset.out, b.dataset.slot); touched(); drawDrop(); });
  for (const s of $("drop").querySelectorAll("[data-move]")) s.addEventListener("change", () => { pull(s.dataset.move, s.dataset.slot); j.files[s.value].push(s.dataset.move); state.files[s.dataset.move].slot = s.value; touched(); drawDrop(); });
  for (const b of $("drop").querySelectorAll("[data-reuse]")) b.addEventListener("click", () => { j.files[state.files[b.dataset.reuse].slot].push(b.dataset.reuse); j.swap = {}; touched(); drawDrop(); });
  for (const b of $("drop").querySelectorAll("[data-erase]")) b.addEventListener("click", async () => { const id = b.dataset.erase; if (!await ask(`Xóa “${state.files[id].name}” khỏi app? File gốc trong máy bạn vẫn còn.`)) return; delete state.files[id]; for (const x of state.jobs) for (const k of ORDER) x.files[k] = x.files[k].filter(q => q !== id); await db("clips", "readwrite", s => s.delete(id)).catch(() => {}); save(); drawDrop(); });
  $("build").addEventListener("click", build);
}
const HEAVY = 350e6;
async function take(list, slot = "") {
  const j = job(), fresh = [], bad = [], heavy = [];
  await work(async (say, bar, signal) => {
    for (const [i, f] of list.entries()) {
      if (signal.aborted) break;
      say(`Đang xem clip ${i + 1}/${list.length}`);
      const had = Object.entries(state.files).find(([, x]) => x.name === f.name && x.size === f.size);
      if (had) { fresh.push(had[0]); continue; }
      if (f.size > HEAVY) { heavy.push(f.name); continue; }
      try { const id = uid(), info = await study(f, f.name, p => bar((i + p) / list.length), signal); await db("clips", "readwrite", s => s.put(f, id)); state.files[id] = { ...info, size: f.size }; fresh.push(id); save(); }
      catch (e) { if (e instanceof Cancelled || signal.aborted) break; bad.push(f.name); console.warn(e); }
    }
    if (!slot && aiOn() && fresh.length && !signal.aborted) try { say("Gemini đang xếp cảnh…"); const l = fresh.map(id => state.files[id]); (await sortWithAi(l, signal)).forEach((k, i) => { l[i].slot = k; }); } catch (e) { console.warn(e); }
  });
  for (const id of fresh) { const k = slot || state.files[id].slot; if (slot) state.files[id].slot = slot; if (!ORDER.some(q => j.files[q].includes(id))) j.files[k].push(id); }
  if (fresh.length) { j.swap = {}; navigator.storage?.persist?.().catch(() => {}); touched(); }
  if (bad.length) toast("Không đọc được: " + bad.join(", "));
  if (heavy.length) toast(`${heavy.join(", ")} nặng quá 350 MB. Cắt lấy vài giây đẹp trong app Ảnh rồi thêm lại.`);
  drawDrop();
}
/* ---------- Dựng và duyệt ---------- */
const pastOf = j => state.past.filter(p => p.job !== j.id);
async function build() {
  const j = job();
  await work(async (say, bar, signal) => {
    let s = null;
    if (!state.noSong) { say("Đang nghe nhạc…"); s = await wantSong(); if (s) await library.hear(s); }
    const r = await render(j, state.files, { song: s, live: state.live, past: pastOf(j), blobs: blobOf, say, bar, signal });
    state.past = [...pastOf(j), ...r.plan.shots.map(x => ({ job: j.id, id: x.fileId, from: x.sourceIn, to: x.sourceIn + x.duration * x.speed }))].slice(-120);
    dropFilm(); film = r; stale = false;
    await db("films", "readwrite", q => { q.clear(); q.put({ job: j.id, file: r.file, ext: r.ext }, "last"); }).catch(() => {});
    save(); show("review");
  });
}
function dropFilm() { if (filmUrl) URL.revokeObjectURL(filmUrl); filmUrl = ""; film = null; stale = false; }
async function loadFilm() { const f = await db("films", "readonly", s => s.get("last")).catch(() => null); if (f?.job === job().id && !film) { film = f; if (tab === "review") drawReview(); } }
let turn = 0;
async function drawReview() {
  const j = job(), s = j.script, now = ++turn, host = $("review");
  if (!film && !status(j, state.files).ready) { host.innerHTML = '<div class="empty"><h2>Chưa có gì để duyệt</h2><p class="note">Thả ít nhất hai loại cảnh rồi bấm Dựng clip.</p><button type="button" class="go" id="goDrop">Thả clip</button></div>'; $("goDrop").addEventListener("click", () => show("drop")); return; }
  const plan = planOf(j, state.files, song(), pastOf(j)), fast = tooFast(plan.texts);
  if (film && !filmUrl) filmUrl = URL.createObjectURL(film.file);
  host.innerHTML = `<h1 style="padding-top:16px">${film ? "Xem lại rồi đăng" : "Sẵn sàng dựng"}</h1><div class="stage"><div>${film ? `<video id="film" class="film" controls playsinline preload="metadata" src="${filmUrl}"></video>` : '<div class="film empty"><button type="button" class="go" id="firstBuild">Dựng clip</button></div>'}</div>
    <div style="display:grid;gap:18px">${film ? `${stale ? '<button type="button" class="go big" id="again">Dựng lại với thay đổi mới</button>' : `${cloud.on ? '<button type="button" class="go big" id="queue">Đưa sang Duyệt</button><button type="button" class="quiet" id="keep">Lưu video</button>' : '<button type="button" class="go big" id="keep">Lưu video</button>'}`}<pre id="caption">${esc(captionText(s))}</pre><div class="row"><button type="button" class="quiet" id="copy">Chép caption</button><button type="button" class="quiet" id="posted">Tôi đã đăng</button></div>` : ""}
    <details id="textBox"><summary>Sửa chữ</summary><div>${[["hook", "Câu mở", s.hook], ...Array.from({ length: isLong(j) ? 4 : 3 }, (_, i) => [String(i), `Dòng ${i + 1}`, s.lines[i] || ""]), ["cta", "Câu hỏi cuối", s.cta]].map(([k, n, v]) => `<label class="field"><span>${n}</span><input type="text" maxlength="90" data-text="${k}" value="${esc(v)}"></label>`).join("")}<label class="field"><span>Caption</span><textarea rows="3" maxlength="400" data-text="caption">${esc(s.caption)}</textarea></label>${fast.length ? `<p class="warn">Dòng này hơi dài, người xem khó đọc kịp: “${esc(fast[0].text)}”</p>` : ""}</div></details>
    <details id="shotBox"><summary>Đổi đoạn hình</summary><div><p class="note">Chạm vào cảnh để lấy đoạn khác.</p><div class="strip">${plan.shots.map((x, i) => `<button type="button" data-swap="${i}"${x.choices < 2 ? " disabled" : ""}><span class="blank"></span>${SHOTS[x.slot].name}</button>`).join("")}</div></div></details>
    <details id="songBox"><summary>Nhạc: ${state.noSong ? "không dùng" : esc(song()?.name.replace(/\.[^.]+$/, "") || "chưa chọn")}</summary><div><label class="check"><input type="checkbox" id="noSong"${state.noSong ? " checked" : ""}><span>Không ghép nhạc, để gắn nhạc trend trong TikTok</span></label><label class="check"><input type="checkbox" id="live"${state.live ? " checked" : ""}><span>Giữ tiếng thật lúc chọn đá và xâu đá</span></label><div id="songs" class="library"${state.noSong ? " hidden" : ""}></div></div></details></div></div>`;
  $("firstBuild")?.addEventListener("click", build);
  $("again")?.addEventListener("click", build);
  $("keep")?.addEventListener("click", async () => { const name = `${fileName("Mien Gems " + nameOf(j))}.${film.ext}`; if (!await saveFile(film.file, name)) download(new File([film.file], "", { type: film.file.type }), name); });
  $("queue")?.addEventListener("click", async e => { e.target.disabled = true; e.target.textContent = "Đang chuyển clip…"; try { await queueFilm({ file: film.file, ext: film.ext, title: s.hook, text: captionText(s), job: j.id }); show("hub"); } catch (x) { toast(x.message || "Chưa chuyển được, thử lại giúp mình."); e.target.disabled = false; e.target.textContent = "Đưa sang Duyệt"; } });
  $("copy")?.addEventListener("click", async () => { try { await navigator.clipboard.writeText(captionText(s)); toast("Đã chép caption."); } catch { const r = document.createRange(); r.selectNodeContents($("caption")); getSelection().removeAllRanges(); getSelection().addRange(r); toast("Giữ vào phần đang bôi để chép."); } });
  $("posted")?.addEventListener("click", () => { j.posted = Date.now(); const next = state.jobs.find(x => !x.posted); opened.planBox = true; toast("Hay quá. Vài ngày nữa nhập số liệu ở Lịch đăng nhé."); if (next) go(next.id); show("today"); });
  for (const id of ["textBox", "shotBox", "songBox"]) { const d = $(id); d.open = !!opened[id]; d.addEventListener("toggle", () => { opened[id] = d.open; if (id === "shotBox" && d.open) shots(plan, now); }); }
  for (const i of host.querySelectorAll("[data-text]")) i.addEventListener("change", () => { const k = i.dataset.text, v = i.value.trim(); if (k === "hook" || k === "cta" || k === "caption") s[k] = v; else s.lines[Number(k)] = v; const was = stale; touched(); if (k === "caption") { stale = was; } drawReview(); });
  for (const b of host.querySelectorAll("[data-swap]")) b.addEventListener("click", () => { const x = plan.shots[Number(b.dataset.swap)]; j.swap[x.i] = (j.swap[x.i] || 0) + 1; touched(); drawReview(); });
  $("noSong").addEventListener("change", e => { state.noSong = e.target.checked; touched(); drawReview(); });
  $("live").addEventListener("change", e => { state.live = e.target.checked; touched(); drawReview(); });
  library.mount($("songs"), "mien", song, f => { state.song = f.libId || ""; touched(); drawReview(); library.hear(f); });
  if (opened.shotBox) shots(plan, now);
}
const pictures = new Map();
async function shots(plan, now) {
  for (const [i, x] of plan.shots.entries()) {
    const key = x.fileId + "|" + x.sourceIn;
    if (!pictures.has(key)) pictures.set(key, await still(x, state.files, await blobOf(x.fileId).catch(() => null)).catch(() => state.files[x.fileId]?.thumb || ""));
    if (now !== turn || !$("review").isConnected) return;
    const at = $("review").querySelector(`[data-swap="${i}"]`)?.firstElementChild;
    if (at && pictures.get(key)) { const img = new Image(); img.alt = ""; img.src = pictures.get(key); at.replaceWith(img); }
  }
}
/* ---------- Chuyển màn hình, cài đặt ---------- */
const draw = () => ({ today: drawToday, drop: drawDrop, review: drawReview, hub: drawHub, stats: () => drawStats(state.jobs.map(j => ({ title: nameOf(j), stats: j.stats }))) })[tab]();
function show(name) {
  tab = name; library.quiet(); $("film")?.pause();
  for (const id of ["today", "drop", "review", "hub", "stats"]) $(id).hidden = id !== name;
  for (const b of document.querySelectorAll("nav button")) b.dataset.tab === name ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current");
  draw(); scrollTo({ top: 0 });
}
for (const b of document.querySelectorAll("nav button")) b.addEventListener("click", () => show(b.dataset.tab));
const paintAi = () => { $("aiOpen").textContent = "AI: " + (aiOn() ? "bật" : "tắt"); };
$("aiOpen").addEventListener("click", () => { $("aiKey").value = getKey(); $("aiState").textContent = ""; $("aiDialog").showModal(); });
$("aiSave").addEventListener("click", async () => { const k = $("aiKey").value.trim(); if (!k) { $("aiState").textContent = "Dán mã vào ô trên trước đã."; return; } $("aiState").textContent = "Đang kiểm tra…"; try { await testKey(k); setKey(k); setAiOn(true); $("aiState").textContent = "Đã bật Gemini."; paintAi(); draw(); } catch (e) { $("aiState").textContent = e.message; } });
$("aiOff").addEventListener("click", () => { setAiOn(false); paintAi(); draw(); $("aiDialog").close(); });
document.addEventListener("dragover", e => e.preventDefault());
document.addEventListener("drop", e => e.preventDefault());
/* ---------- Làm việc chung với Claude ---------- */
function onCloud(what) {
  if (what === "plans") {
    let added = 0;
    for (const p of cloud.plans.filter(x => x.status === "approved")) for (const [i, c] of (p.clips || []).entries()) {
      const id = `plan-${p.id}-${i}`;
      if (state.jobs.some(j => j.id === id)) continue;
      state.jobs.splice(added++, 0, jobFrom(p, i, c, newJob(THEMES[0])));
    }
    if (added) { const now = state.jobs.find(j => !j.posted); if (!film && now) state.current = now.id; save(); }
  }
  const n = cloud.waiting, dot = $("hubCount");
  dot.hidden = !n; dot.textContent = n;
  if (tab === "hub" ? !typing() : tab === "stats" || tab === "today" && !$("today").contains(document.activeElement?.closest("input,textarea"))) draw();
}
async function joinClaude() {
  if (!inClaude()) return;
  $("aiOpen").hidden = true;
  if (!await connect({ onChange: onCloud })) return toast("Chưa nối được với Claude. Phần dựng clip vẫn dùng bình thường.");
  for (const b of document.querySelectorAll("nav [data-cloud]")) b.hidden = false;
  document.querySelector('nav [data-tab="review"]').textContent = "Dựng";
  document.body.dataset.cloud = "1";
  if (tab !== "drop") draw();
}
(async () => {
  const was = await db("state", "readonly", s => s.get("now")).catch(() => null);
  if (was?.jobs?.length) Object.assign(state, was);
  paintAi(); show("today"); loadFilm();
  if (state.song) library.use(state.song).catch(() => {});
  document.body.dataset.ready = "1";
  joinClaude();
  if (!inClaude() && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
