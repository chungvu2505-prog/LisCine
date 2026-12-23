/* Dựng tự động: học nhịp và phong cách của video mẫu rồi xếp video của người dùng lên dòng thời gian. */
import { analyzeSample, analyzeFootage, beatOf, contactSheets, imageThumb, Cancelled } from "./media.js";
import { buildPlan, slotDurations, TRANSITIONS } from "./plan.js";
import { makeMusic, toWav, MOODS } from "./music.js";
import { understand, testKey, getKey, setKey, AiError } from "./gemini.js";
import { nearestAspect } from "./preview.js";

const AI_ON = "liscine-ai-on";
const options = map => Object.entries(map).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
const HTML = `
<div class="auto-head"><h2>✦ Dựng tự động</h2><button type="button" id="autoClose">Đóng</button></div>
<div class="auto-body">
  <section><h3>1 · Video mẫu</h3><p>LisCine học nhịp cắt, chuyển cảnh, chữ và nhạc từ video này.</p>
    <button type="button" class="auto-pick" id="autoSample"><strong>＋ Chọn video mẫu</strong><small>Dưới 3 phút</small></button><input type="file" id="autoSampleFile" accept="video/*" hidden></section>
  <section><h3>2 · Video của tôi</h3><p>Chạm để bỏ chọn clip không muốn dùng.</p>
    <div class="auto-grid" id="autoFootage"></div><input type="file" id="autoFootageFile" accept="video/*,image/*" multiple hidden></section>
  <section><h3>3 · Nhạc và nhịp</h3>
    <label class="editor-field"><span>Nhạc</span><select id="autoMusic"><option value="make">Tự tạo nhạc theo nhịp mẫu (không bản quyền)</option><option value="mine">Dùng nhạc của tôi</option><option value="sample">Dùng tiếng của video mẫu</option><option value="none">Không nhạc, giữ tiếng gốc</option></select></label>
    <button type="button" class="editor-tool wide" id="autoSong" hidden>Chọn tệp nhạc</button><input type="file" id="autoSongFile" accept="audio/*" hidden>
    <p id="autoSongNote" hidden>Tiếng của video mẫu có thể có bản quyền khi bạn đăng lên mạng.</p>
    <label class="editor-field" id="autoMoodField"><span>Không khí nhạc</span><select id="autoMood"><option value="">Tự chọn theo mẫu</option>${options(MOODS)}</select></label>
    <label class="editor-field"><span>Nhịp dựng <output id="autoPaceValue">Như mẫu</output></span><input type="range" id="autoPace" min="0.6" max="1.8" step="0.1" value="1"></label>
    <label class="editor-field"><span>Chuyển cảnh</span><select id="autoTransition"><option value="sample">Theo mẫu</option>${options(TRANSITIONS)}</select></label></section>
  <section><h3>4 · AI hiểu nội dung</h3>
    <label class="editor-check"><input type="checkbox" id="autoAi"><span>Dùng Gemini để hiểu tình huống, chọn cảnh và viết chữ</span></label>
    <div id="autoAiFields" hidden>
      <p class="auto-warn">Khi bật, LisCine gửi ảnh thu nhỏ của video mẫu và video của bạn tới Google. Với gói miễn phí, Google có thể dùng dữ liệu này để cải thiện sản phẩm và người kiểm duyệt có thể xem. Đừng bật với video riêng tư.</p>
      <label class="editor-field"><span>Mã API Gemini (chỉ lưu trên thiết bị này)</span><input type="password" id="autoKey" autocomplete="off" placeholder="Dán mã vào đây"></label>
      <div class="editor-pair"><a class="editor-tool" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Lấy mã miễn phí ↗</a><button type="button" class="editor-tool" id="autoTest">Thử kết nối</button></div>
      <p id="autoKeyState" role="status"></p>
      <label class="editor-field"><span>Dặn thêm cho AI (không bắt buộc)</span><textarea id="autoNote" rows="2" maxlength="300" placeholder="Ví dụ: video đi Đà Lạt, kết bằng cảnh hoàng hôn"></textarea></label>
    </div></section>
  <section class="auto-result" id="autoResult" hidden></section>
</div>
<div class="auto-foot"><div><p id="autoStatus" role="status">Chọn video mẫu và video của bạn để bắt đầu.</p><progress id="autoProgress" max="1" value="0" hidden></progress></div>
  <button type="button" id="autoView" hidden>Xem trên dòng thời gian</button><button type="button" id="autoRun">Dựng tự động</button></div>`;

export function initAuto(api) {
  const { $, root, state } = api, sheet = document.createElement("div");
  sheet.id = "editorAutoSheet";
  sheet.className = "auto-sheet";
  sheet.hidden = true;
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-label", "Dựng tự động");
  sheet.innerHTML = HTML;
  root.append(sheet);
  const off = new Set();
  let sample = null, song = null, running = null, ai = null;
  const say = text => { $("autoStatus").textContent = text; };
  const bar = v => { $("autoProgress").value = v; };
  const footage = () => state.files.filter(f => api.kindOf(f.type) !== "audio" && !f.isSample && !off.has(f.id));

  function render() {
    const known = sample || state.auto?.sample, pick = $("autoSample");
    pick.innerHTML = known ? "<strong></strong><small>Chạm để đổi video mẫu</small>" : "<strong>＋ Chọn video mẫu</strong><small>Dưới 3 phút</small>";
    if (known) pick.firstChild.textContent = "✓ " + known.name;
    const grid = $("autoFootage");
    grid.replaceChildren();
    const add = document.createElement("button");
    add.type = "button";
    add.className = "auto-clip";
    add.id = "autoAddFootage";
    add.innerHTML = '<span class="editor-media-thumb">＋</span><small>Thêm video</small>';
    add.addEventListener("click", () => $("autoFootageFile").click());
    grid.append(add);
    for (const f of state.files) {
      if (api.kindOf(f.type) === "audio" || f.isSample) continue;
      const b = document.createElement("button"), thumb = document.createElement("span"), name = document.createElement("small");
      b.type = "button";
      b.className = "auto-clip";
      b.setAttribute("aria-pressed", String(!off.has(f.id)));
      thumb.className = "editor-media-thumb";
      if (f.thumbs?.length) thumb.style.backgroundImage = `url(${f.thumbs[f.thumbs.length >> 1].url})`;
      else thumb.textContent = "▶";
      name.textContent = f.name;
      b.append(thumb, name);
      b.addEventListener("click", () => { off.has(f.id) ? off.delete(f.id) : off.add(f.id); render(); });
      grid.append(b);
    }
    const music = $("autoMusic").value;
    $("autoSong").hidden = music !== "mine";
    $("autoSong").textContent = song ? "✓ " + song.name : "Chọn tệp nhạc";
    $("autoSongNote").hidden = music !== "sample";
    $("autoMoodField").hidden = music !== "make";
    $("autoAiFields").hidden = !$("autoAi").checked;
    const pace = Number($("autoPace").value);
    $("autoPaceValue").textContent = pace === 1 ? "Như mẫu" : pace < 1 ? `Nhanh hơn ${Math.round((1 / pace - 1) * 100)}%` : `Chậm hơn ${Math.round((pace - 1) * 100)}%`;
    $("autoRun").textContent = running ? "Dừng" : state.auto ? "Dựng lại" : "Dựng tự động";
  }

  /* ---------- Các bước ---------- */
  async function lookAt(files, signal, from, span) {
    for (const [i, f] of files.entries()) {
      say(`Đang xem ${f.name} (${i + 1}/${files.length})…`);
      if (api.kindOf(f.type) === "image") { f.moments ||= [{ t: 0, score: 0.6, motion: 0 }]; f.thumbs ||= [{ t: 0, url: await imageThumb(api.getUrl(f)) }]; }
      else if (!f.moments || !f.thumbs?.length) Object.assign(f, await analyzeFootage(api.getUrl(f), { signal, progress: p => bar(from + span * (i + p) / files.length) }));
      bar(from + span * (i + 1) / files.length);
    }
  }
  async function askAi(learned, files, slotCount, bpm) {
    const note = $("autoNote").value.trim(), id = [learned.name, learned.duration, slotCount, note, ...files.map(f => f.id)].join("|");
    if (ai?.id === id) return ai.result;
    const total = files.reduce((s, f) => s + (f.duration || 3), 0), frames = [], items = [];
    const scenes = learned.scenes.slice(0, 40);
    scenes.forEach((s, i) => { if (s.thumb) items.push({ label: "S" + (i + 1), url: s.thumb }); });
    scenes.forEach((s, i) => s.edge?.forEach((url, k) => items.push({ label: `C${i + 1}${"ab"[k]}`, url })));
    files.forEach((f, n) => {
      const want = Math.min(f.thumbs.length, Math.max(3, Math.round(60 * (f.duration || 3) / total)));
      for (let k = 0; k < want; k++) { const th = f.thumbs[Math.floor((k + 0.5) * f.thumbs.length / want)]; frames.push({ id: `${n + 1}.${k + 1}`, fileId: f.id, t: th.t, url: th.url }); }
    });
    const sheets = [...await contactSheets(items), ...await contactSheets(frames.slice(0, 100).map(f => ({ label: f.id, url: f.url })))];
    const result = await understand({ key: getKey(), sheets, scenes, bpm, slotCount, frames: frames.slice(0, 100), note });
    ai = { id, result };
    return result;
  }
  const guessMood = (scenes, bpm) => { const avg = scenes.reduce((s, x) => s + x.duration, 0) / scenes.length; return avg > 3 ? "cinematic" : bpm >= 115 && avg < 1.6 ? "energetic" : bpm >= 105 ? "happy" : "chill"; };
  /* Mẫu không có nhạc rõ nhịp: chọn tốc độ sao cho độ dài cảnh trung vị rơi đúng phách. */
  function paceBpm(scenes) {
    const mid = scenes.map(s => s.duration).sort((a, b) => a - b)[scenes.length >> 1];
    for (let beats = 1; beats <= 16; beats++) { const bpm = 60 * beats / mid; if (bpm >= 80 && bpm <= 150) return Math.round(bpm); }
    return 110;
  }
  function splitLongTake(learned) {
    /* Mẫu quay một mạch, không có điểm cắt: chia thành các cảnh 3 giây để vẫn dựng được. */
    if (learned.scenes.length > 1) return learned.scenes;
    const n = Math.max(1, Math.round(learned.duration / 3));
    return Array.from({ length: n }, (_, i) => ({ ...learned.scenes[0], start: i * learned.duration / n, duration: learned.duration / n, transition: "none" }));
  }
  async function build(signal) {
    const files = footage(), useAi = $("autoAi").checked, music = $("autoMusic").value;
    if (!sample && !state.auto) throw new Error("Bạn chưa chọn video mẫu");
    if (!files.length) throw new Error("Bạn chưa có video nào ở mục 2");
    if (useAi && !getKey()) throw new Error("Hãy dán mã Gemini hoặc tắt AI ở mục 4");
    if (music === "mine" && !song) throw new Error("Bạn chưa chọn tệp nhạc");
    if (music === "sample" && !sample) throw new Error("Hãy chọn lại video mẫu để lấy tiếng");
    bar(0);
    if (sample && !sample.learned) { say("Đang học nhịp của video mẫu…"); sample.learned = await analyzeSample(sample.blob, sample.url ||= URL.createObjectURL(sample.blob), p => bar(p * 0.4), signal); }
    const learned = sample?.learned || state.auto.sample, scenes = splitLongTake(learned).map(s => ({ ...s }));
    await lookAt(files, signal, 0.4, 0.35);
    const heard = learned.beat.confidence > 0.12 && learned.beat.bpm;
    let bpm = heard || paceBpm(scenes), offset = 0;
    if (music === "mine") { say("Đang nghe nhạc của bạn…"); song.beat ||= await beatOf(song.blob); bpm = song.beat.bpm; offset = song.beat.phase; }
    if (music === "sample") { bpm = heard || 0; offset = bpm ? learned.beat.phase : 0; }
    if (music === "none") bpm = 0;
    const pace = Number($("autoPace").value), usable = files.map(f => ({ id: f.id, duration: f.duration || 10, moments: f.moments }));
    let limit = Math.min(90, usable.reduce((s, f) => s + f.duration, 0));
    if (music === "mine") limit = Math.min(limit, song.duration - offset);
    if (music === "sample") limit = Math.min(limit, learned.duration - offset);
    const slotCount = slotDurations(scenes, { pace, bpm, limit }).length;
    let seen = null, warning = "";
    if (useAi) {
      say("AI đang hiểu nội dung video của bạn…");
      bar(0.8);
      try { seen = await askAi({ ...learned, scenes }, files, slotCount, heard || 0); }
      catch (e) { if (!(e instanceof AiError)) throw e; warning = e.message + ". Đã dựng bằng phân tích trên máy, chưa có AI."; }
      if (signal.aborted) throw new Cancelled();
      seen?.transitions.forEach((type, i) => { if (scenes[i].transition === "none") scenes[i].transition = type; });
    }
    say("Đang xếp cảnh theo nhịp…");
    const pinned = new Map(state.clips.filter(c => c.pinned && c.slot !== undefined && api.isVisual(c)).map(c => [c.slot, c])), kind = $("autoTransition").value;
    if (kind !== "sample" && kind !== "none") scenes.forEach((s, i) => { if (i) s.transition = kind; });
    const plan = buildPlan({ scenes, files: usable, pace, bpm, limit, order: seen?.order, factors: seen?.factors, pinned, transitions: kind !== "none" });
    if (!plan.length) throw new Error("Video của bạn quá ngắn để dựng");
    const length = plan.at(-1).start + plan.at(-1).duration, mood = $("autoMood").value || seen?.style.mood || guessMood(scenes, bpm);
    let track = null;
    if (music === "make") {
      say("Đang tạo nhạc nền…");
      const blob = toWav(await makeMusic({ bpm, mood, duration: length })), name = `Nhạc ${MOODS[mood].toLowerCase()} ${Math.round(bpm)} BPM.wav`;
      track = { id: api.uid(), name, type: "audio/wav", size: blob.size, blob, url: null, duration: length + 1.2, made: true };
    } else if (music === "mine") track = song;
    else if (music === "sample") track = sample.asSound ||= { id: api.uid(), name: "Tiếng " + sample.name, type: sample.blob.type, size: sample.blob.size, blob: sample.blob, url: null, duration: learned.duration, isSample: true };
    if (signal.aborted) throw new Cancelled();
    commit({ plan, pinned, seen, track, offset, length, learned, scenes, muted: music !== "none" });
    showResult({ plan, learned, scenes, seen, warning, bpm, heard, mood: music === "make" ? mood : "", length });
  }
  function commit({ plan, pinned, seen, track, offset, length, learned, muted }) {
    api.stopPlayback();
    api.checkpoint();
    const ensure = (id, name, kind) => { let t = state.tracks.find(x => x.kind === kind); if (!t) state.tracks.push(t = api.newTrack(id, name, kind)); t.hidden = t.muted = false; return t.id; };
    const v = ensure("v1", "V1 · Hình ảnh", "video"), a = ensure("a1", "A1 · Âm thanh", "audio"), t = ensure("t1", "T1 · Chữ", "text");
    const used = new Set(state.clips.map(c => c.fileId));
    const clips = plan.map(s => {
      const old = pinned.get(s.slot);
      if (old) return { ...old, trackId: v, start: s.start };
      const f = state.files.find(x => x.id === s.fileId);
      return { id: api.uid(), fileId: f.id, name: f.name, trackId: v, start: s.start, duration: s.duration, sourceIn: api.kindOf(f.type) === "image" ? 0 : s.sourceIn, sourceOut: s.sourceIn + s.duration, kind: api.kindOf(f.type), slot: s.slot, transition: s.transition, fit: "cover", muted };
    });
    if (track) {
      if (!state.files.includes(track)) state.files.push(track);
      const dur = Math.min(length, track.duration - offset);
      clips.push({ id: api.uid(), fileId: track.id, name: track.name, trackId: a, start: 0, duration: dur, sourceIn: offset, sourceOut: offset + dur, kind: "audio" });
    }
    let free = 0;
    for (const x of [...(seen?.texts || [])].sort((p, q) => p.from - q.from)) {
      const from = plan.find(s => s.slot >= x.from), to = [...plan].reverse().find(s => s.slot <= x.to);
      if (!from || !to) continue;
      const start = Math.max(free, from.start), end = to.start + to.duration;
      if (end - start < 0.3) continue;
      clips.push({ id: api.uid(), fileId: null, name: "Chữ", kind: "text", trackId: t, start, duration: end - start, sourceIn: 0, sourceOut: end - start, text: x.text, position: x.position, look: "outline", size: 7, color: "#ffffff" });
      free = end;
    }
    /* Nhạc tự tạo của lần dựng trước không còn dùng thì bỏ khỏi thư viện; lịch sử hoàn tác vẫn giữ tệp còn cần. */
    const inHistory = new Set(state.history.flatMap(h => h.clips.map(c => c.fileId)));
    state.files = state.files.filter(f => !f.made || f === track || used.has(f.id) || inHistory.has(f.id));
    state.clips = clips;
    state.selected = clips[0].id;
    state.auto = { sample: { name: learned.name, duration: learned.duration, width: learned.width, height: learned.height, beat: learned.beat, onBeat: learned.onBeat, scenes: learned.scenes.map(({ thumb, edge, ...s }) => s) } };
    api.setAspect(nearestAspect(learned.width, learned.height));
    api.recalcDuration();
    api.renderAll();
    api.setPlayhead(0);
    $("editorFit").click();
  }
  function showResult({ plan, learned, scenes, seen, warning, bpm, heard, mood, length }) {
    const box = $("autoResult"), avg = learned.duration / learned.scenes.length, kinds = {};
    scenes.slice(1).forEach(s => { kinds[s.transition] = (kinds[s.transition] || 0) + 1; });
    const rows = [
      ["Nhịp cắt của mẫu", `${learned.scenes.length} cảnh, trung bình ${avg.toFixed(1)} giây`],
      ["Nhịp nhạc của mẫu", heard ? `${heard} BPM, ${Math.round(learned.onBeat * 100)}% điểm cắt rơi đúng nhịp` : "Không rõ nhịp"],
      ["Chuyển cảnh", Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${TRANSITIONS[k]} ×${n}`).join(", ") || "Không có"],
      ["Bản dựng", `${plan.length} cảnh, ${length.toFixed(1)} giây${bpm ? `, cắt theo ${bpm} BPM` : ""}`]
    ];
    if (mood) rows.push(["Nhạc tự tạo", MOODS[mood]]);
    if (seen) { rows.unshift(["Phong cách", seen.style.name]); rows.push(["Chữ", seen.texts.length ? `${seen.texts.length} dòng, sửa được trên lớp T1` : "Mẫu không có chữ"], ["AI", seen.model]); }
    box.innerHTML = '<h3>Kết quả</h3><p class="auto-warn" hidden></p><p class="auto-summary" hidden></p><dl></dl><p>Muốn đổi thì chỉnh các mục bên dưới rồi bấm Dựng lại. Trên dòng thời gian, chạm vào một cảnh để thay clip, đổi đoạn hoặc khóa cảnh.</p>';
    const [warn, summary] = [box.querySelector(".auto-warn"), box.querySelector(".auto-summary")];
    warn.hidden = !warning; warn.textContent = warning;
    summary.hidden = !seen?.style.summary; summary.textContent = seen?.style.summary || "";
    for (const [k, v] of rows) { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = k; dd.textContent = v; box.querySelector("dl").append(dt, dd); }
    box.hidden = $("autoView").hidden = false;
    say(warning ? "Đã dựng xong nhưng AI chưa chạy, xem lý do ở phần Kết quả." : "Đã dựng xong.");
    box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  async function run() {
    if (running) { running.abort(); say("Đang dừng…"); return; }
    running = new AbortController();
    $("autoProgress").hidden = false;
    api.stopPlayback();
    render();
    try { await build(running.signal); }
    catch (e) { say(e instanceof Cancelled ? "Đã dừng. Dòng thời gian không thay đổi." : e.message); }
    running = null;
    $("autoProgress").hidden = true;
    render();
  }

  /* ---------- Sự kiện ---------- */
  const on = (id, fn, type = "click") => $(id).addEventListener(type, fn);
  const close = () => { running?.abort(); sheet.hidden = true; };
  on("editorAuto", () => { sheet.hidden = false; $("autoKey").value = getKey(); render(); });
  on("autoClose", close);
  on("autoView", close);
  on("autoRun", run);
  on("autoSample", () => $("autoSampleFile").click());
  on("autoSampleFile", e => { const [f] = e.target.files; if (f) { sample = { blob: f, name: f.name, url: null, learned: null }; ai = null; say("Đã chọn mẫu " + f.name); } e.target.value = ""; render(); }, "change");
  on("autoFootageFile", async e => { const files = [...e.target.files]; e.target.value = ""; say("Đang đọc tệp…"); const added = await api.readFiles(files); say(added.length ? `Đã thêm ${added.length} tệp.` : "Không đọc được tệp nào."); render(); }, "change");
  on("autoSong", () => $("autoSongFile").click());
  on("autoSongFile", async e => { const files = [...e.target.files]; e.target.value = ""; const [f] = await api.readFiles(files); if (f) song = f; else say("Không đọc được tệp nhạc."); render(); }, "change");
  for (const id of ["autoMusic", "autoAi"]) on(id, render, "change");
  on("autoPace", render, "input");
  try { $("autoAi").checked = localStorage.getItem(AI_ON) === "1"; } catch {}
  on("autoAi", e => { try { localStorage.setItem(AI_ON, e.target.checked ? "1" : "0"); } catch {} }, "change");
  on("autoKey", e => { setKey(e.target.value.trim()); $("autoKeyState").textContent = ""; }, "input");
  on("autoTest", async () => {
    const out = $("autoKeyState");
    if (!getKey()) { out.textContent = "Bạn chưa dán mã."; return; }
    out.textContent = "Đang thử…";
    try { out.textContent = "✓ Kết nối được, dùng " + await testKey(getKey()); } catch (e) { out.textContent = "✗ " + e.message; }
  });
}
