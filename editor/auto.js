/* Bước 2 · Dựng theo mẫu: học nhịp, chuyển cảnh, hiệu ứng, nhạc của video mẫu rồi xếp file quay lên dòng thời gian. */
import { $, esc, optionList, slider, toast, dropZone, pickFiles, download, fileName } from "./ui.js";
import { analyzeSample, analyzeFootage, beatOf, contactSheets, imageThumb, closeLook, Cancelled } from "./media.js";
import { buildPlan, shapeScenes, slotDurations, TRANSITIONS, EFFECTS } from "./plan.js";
import { GENRES, genreOfMood } from "./genres.js";
import { STYLES, emotionScenes, wasteReport, goodSeconds, planSfx, climaxOf } from "./story.js";
import { describe, keyMoments, arrange, breathOf, KEYS } from "./scenes.js";
import { bestParts, hookOf, keepBest } from "./best.js";
import { SFX_LENGTH } from "./sfx.js";
import { RAMPS, curveMean } from "./ramp.js";
import { textStyle, spreadLines } from "./text.js";
import { readMine, writeMine, findRecipe, cleanRecipe, recipeFromSample, missingShots, riskyWords } from "./recipes.js";
import { CUTS, CUT_STYLES, cutStyle, pickCutStyle, tuneCuts, pickFine, musicScenes, songStart } from "./cuts.js";
import { understand, AiError } from "./gemini.js";
import { nearestAspect } from "./preview.js";

export function initAuto(api) {
  const { state } = api, cfg = { match: 100, rate: 50, vfx: 50, ramp: 55, sfx: 70 }, bars = {};
  let mode = "sample";
  const typeOf = () => state.auto?.type || state.pre?.type || "marketing";
  let ai = null;
  const sampleFile = () => api.sampleFile(), learnedOf = () => state.auto?.sample || null;
  const footage = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) !== "audio");
  const songs = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) === "audio");

  $("autoControls").innerHTML = `<label class="field"><span>Loại video</span><select id="autoType">${optionList(Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, v.label])))}</select></label>
    <div class="seg modes" id="autoMode" role="group" aria-label="Cách dựng"><button type="button" data-mode="sample">Theo video mẫu</button><button type="button" data-mode="story">Cắt điện ảnh cảm xúc</button></div><p class="hint" id="modeNote"></p>
    <div id="recipeBox"><label class="field"><span>Phong cách cắt</span><select id="autoRecipe"></select></label><div id="recipeCard"></div>
    <div class="row slot"><button type="button" class="btn" id="recipeLearn">＋ Lưu từ video mẫu</button><button type="button" class="btn" id="recipeIn">Nhập tệp</button></div><div class="row slot" id="recipeMine" hidden><button type="button" class="btn" id="recipeOut">Xuất tệp</button><button type="button" class="btn" id="recipeDrop">× Xóa phong cách</button></div>
    <label class="check" id="recipeColorField"><input type="checkbox" id="recipeColor" checked><span>Lên màu theo video mẫu đã học</span></label></div>
    <label class="check"><input type="checkbox" id="autoFine" checked><span>Soi từng khung quanh nhát cắt (kỹ hơn, lâu hơn)</span></label>
    <label class="field" id="lengthField"><span>Thời lượng mong muốn</span><select id="autoLength"><option value="">Tự chọn theo tư liệu</option><option value="15">15 giây</option><option value="30">30 giây</option><option value="60">1 phút</option><option value="90">1 phút 30 giây</option></select></label>
    <label class="field" id="paceField"><span>Nhịp cắt</span><select id="autoPace"><option value="">Tự chọn theo tư liệu</option><option value="1">Dồn dập</option><option value="1.4">Vừa phải</option><option value="1.8">Thong thả, sang</option></select></label>
    <div class="report" id="autoReport" hidden></div><div id="autoKeys" hidden></div>
    <label class="check"><input type="checkbox" id="autoTrim" checked><span>Chỉ giữ đoạn đẹp nhất của mỗi clip, bỏ hết phần thừa</span></label><button type="button" class="btn wide" id="autoPick">Chỉ lọc đoạn đẹp, chưa cắt dựng</button><p class="hint">Xếp các đoạn đẹp theo thứ tự quay để bạn xem máy giữ gì, bỏ gì. Vạch xanh dưới mỗi file là đoạn được giữ, ★ là đoạn hút nhất.</p><div id="autoSliders"></div>
    <label class="check"><input type="checkbox" id="autoBeat" checked><span>Tự động khớp nhịp nhạc</span></label>
    <label class="field"><span>Nhạc</span><select id="autoMusic"><option value="make">Tự tạo nhạc theo nhịp mẫu (không bản quyền)</option><option value="mine">Dùng nhạc của tôi</option><option value="sample">Dùng tiếng của video mẫu</option><option value="none">Không nhạc, giữ tiếng gốc</option></select></label>
    <button type="button" class="btn wide" id="autoSong" hidden></button><p class="hint" id="autoSongNote" hidden>Tiếng của video mẫu có thể có bản quyền khi bạn đăng lên mạng.</p>
    <div id="autoMoodField"><button type="button" class="btn wide" id="autoSongStyle"></button><p class="hint">16 thể loại, 54 phong cách. Để trống thì AI tự chọn theo bản dựng.</p></div>
    <label class="field"><span>Kiểu chuyển cảnh</span><select id="autoTransition"><option value="">Theo mẫu</option>${optionList(Object.fromEntries(Object.entries(TRANSITIONS).filter(([k]) => k !== "none")))}</select></label>
    <label class="field"><span>Chữ trên video</span><select id="autoText"><option value="auto">AI tự thêm khi hợp</option><option value="mine">Chỉ dùng chữ tôi nhập</option><option value="none">Không chữ</option></select></label>
    <label class="field" id="linesField"><span>Chữ của tôi, mỗi dòng một câu</span><textarea id="autoLines" rows="3" maxlength="600" placeholder="Cà phê rang mộc&#10;Mở cửa từ 7 giờ&#10;Ghé quán hôm nay"></textarea></label><p class="hint" id="textNote"></p><p class="notice-inline" id="riskNote" role="status" hidden></p>
    <label class="field"><span>Dặn thêm cho AI (không bắt buộc)</span><textarea id="autoNote" rows="2" maxlength="300" placeholder="Ví dụ: mở bằng mặt tiền quán, kết bằng logo"></textarea></label>
    <p class="hint">Chỉnh xong thì bấm “Áp dụng phong cách mẫu vào toàn bộ”. Cảnh đã khóa được giữ nguyên.</p>`;
  for (const [key, label] of [["match", "Mức độ khớp nhịp cắt"], ["rate", "Tần suất dùng chuyển cảnh"], ["vfx", "Cường độ hiệu ứng (VFX)"], ["ramp", "Uốn tốc độ (speed ramp)"], ["sfx", "Tiếng động tự thêm (SFX)"]]) {
    bars[key] = slider({ id: "auto-" + key, label, min: 0, max: 100, unit: "%", base: cfg[key], onInput: v => { cfg[key] = v; } });
    $("autoSliders").append(bars[key].el);
  }
  /* Mỗi loại video có bộ mức riêng: quảng cáo dồn dập, MV theo nhạc, phim tiết chế. */
  function useType(type) { for (const k of ["rate", "vfx", "ramp", "sfx"]) { cfg[k] = STYLES[type][k]; bars[k].set(cfg[k], cfg[k]); } }
  $("autoType").addEventListener("change", e => { api.checkpoint(); state.auto = { beat: null, ...(state.auto || {}), type: e.target.value, recipe: null }; if (state.pre) state.pre.type = e.target.value; useType(e.target.value); render(); });
  for (const b of $("autoMode").children) b.addEventListener("click", () => { mode = b.dataset.mode; state.auto = { beat: null, ...(state.auto || {}), mode }; api.markDirty(); render(); });
  let shownType = "marketing";
  /* ---------- Phong cách cắt ---------- */
  const recipeOf = () => findRecipe(state.auto?.recipe);
  function useRecipe(id, note = true) {
    const r = findRecipe(id);
    api.checkpoint();
    state.auto = { beat: null, ...(state.auto || {}), mode: "story", recipe: r?.id || null, ...(r?.type && { type: r.type }) };
    mode = "story";
    if (r) { shownType = typeOf(); for (const k of ["rate", "vfx", "ramp", "sfx"]) { cfg[k] = r[k]; bars[k].set(r[k], r[k]); } $("autoTransition").value = $("autoLength").value = $("autoPace").value = ""; }
    else useType(typeOf());
    api.markDirty();
    render();
    if (note && r) toast(`Đã chọn “${r.name}”. Bấm nút dựng để áp dụng.`);
  }
  function renderRecipe() {
    const r = recipeOf(), mine = readMine(), group = (label, list) => list.length ? `<optgroup label="${label}">${list.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</optgroup>` : "";
    $("recipeBox").hidden = mode !== "story";
    $("autoRecipe").innerHTML = `<option value="">AI tự chọn theo tư liệu</option>${group("Theo kỹ thuật điện ảnh", CUT_STYLES)}${group("Của tôi", mine)}`;
    $("autoRecipe").value = r?.id || "";
    const base = r && (cutStyle(r.cut) || r), main = base?.cuts ? Object.entries(base.cuts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => CUTS[k][0].toLowerCase() + ": " + CUTS[k][1]) : [];
    $("recipeCard").innerHTML = r ? `<div class="report recipe"><b>${esc(r.name)}</b><br>${esc(r.summary)}<dl><dt>Nhịp</dt><dd>${r.seconds ? Math.round(r.seconds) + " giây, " : ""}mỗi cảnh ${r.shot.map(x => x.toFixed(1).replace(".", ",")).join(" đến ")} giây</dd><dt>Nhát cắt</dt><dd>${main.map(esc).join("<br>")}</dd><dt>Trình tự</dt><dd>${r.roles.map(esc).join(" → ")}</dd><dt>Căn cứ</dt><dd>${esc(r.source)}</dd></dl></div>` : `<p class="hint">AI xem hết file quay, đếm cảnh có người, có hành động, có khoảng lặng rồi chọn cách cắt hợp nhất.</p>`;
    $("recipeMine").hidden = !mine.some(x => x.id === r?.id);
    $("recipeColorField").hidden = !r?.look;
    $("autoLines").placeholder = r?.lines?.length ? r.lines.join("\n") : "Cà phê rang mộc\nMở cửa từ 7 giờ\nGhé quán hôm nay";
    renderRisk();
  }
  function renderRisk() {
    const bad = $("autoText").value === "none" ? [] : riskyWords($("autoLines").value);
    $("riskNote").hidden = !bad.length;
    $("riskNote").textContent = bad.length ? `Chữ có “${bad.join("”, “")}”: TikTok dễ từ chối và có thể bị coi là quảng cáo sai sự thật. Nên nói về chất liệu, nguồn gốc, cảm giác khi đeo.` : "";
  }
  $("autoLines").addEventListener("input", renderRisk);
  $("autoRecipe").addEventListener("change", e => useRecipe(e.target.value));
  $("recipeLearn").addEventListener("click", async () => {
    if (!sampleFile() && !learnedOf()) { toast("Chọn video mẫu ở cột bên trái trước."); return; }
    const file = sampleFile(), name = prompt("Tên phong cách:", (file || learnedOf()).name.replace(/\.[^.]+$/, "").slice(0, 50))?.trim();
    if (!name) return;
    let made = null;
    await api.job(async (say, bar, signal) => {
      const learned = await learn(say, p => bar(p / 0.4), signal);
      say("Đang đọc màu của video mẫu…");
      const stats = file ? await api.grade.readStats(file, signal) : null;
      made = recipeFromSample({ ...learned, scenes: splitLongTake(learned) }, { name, type: typeOf(), look: stats && { name: file.name, stats } });
    });
    if (made) keepRecipe(made);
  });
  function keepRecipe(r) {
    const list = readMine().filter(x => x.id !== r.id);
    if (!writeMine([...list, r])) { toast("Không lưu được, bộ nhớ trình duyệt đã đầy."); return; }
    useRecipe(r.id, false);
    toast(`Đã lưu phong cách “${r.name}”.`);
  }
  $("recipeIn").addEventListener("click", () => pickFiles(".json,application/json", false, async ([file]) => {
    if (!file) return;
    let r = null;
    try { r = file.size < 200000 ? cleanRecipe(JSON.parse(await file.text())) : null; } catch {}
    if (!r) { toast("Tệp này không phải phong cách cắt của LisCine."); return; }
    keepRecipe(cutStyle(r.id) ? { ...r, id: "m" + Date.now().toString(36) } : r);
  }));
  $("recipeOut").addEventListener("click", () => { const r = recipeOf(); if (r) download(new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }), fileName(r.name) + " - phong cach LisCine.json"); });
  $("recipeDrop").addEventListener("click", () => { const r = recipeOf(); if (!r || !confirm(`Xóa phong cách “${r.name}”?`)) return; writeMine(readMine().filter(x => x.id !== r.id)); useRecipe("", false); toast("Đã xóa phong cách."); });

  function render() {
    const learned = learnedOf(), file = sampleFile(), pick = $("samplePick"), music = $("autoMusic").value, song = songs().at(-1);
    pick.innerHTML = file || learned ? `<b>✓ ${esc((file || learned).name)}</b><small>Chạm để đổi video mẫu</small>` : "<b>＋ Chọn video mẫu</b><small>Dưới 3 phút. LisCine học nhịp cắt, chuyển cảnh, hiệu ứng và nhạc.</small>";
    if (file?.thumbs?.length) pick.style.setProperty("--thumb", `url(${file.thumbs[file.thumbs.length >> 1].url})`); else pick.style.removeProperty("--thumb");
    $("sampleActions").hidden = !file && !learned;
    const facts = $("sampleFacts");
    facts.hidden = !learned;
    if (learned) {
      const count = (list, names) => Object.entries(list.reduce((o, k) => (k && k !== "none" ? { ...o, [k]: (o[k] || 0) + 1 } : o), {})).map(([k, n]) => `${names[k]} ×${n}`).join(", ") || "Không có";
      const rows = [["Nhịp cắt", `${learned.scenes.length} cảnh, trung bình ${(learned.duration / learned.scenes.length).toFixed(1)} giây`], ["Chuyển cảnh", count(learned.scenes.slice(1).map(s => s.transition), TRANSITIONS)], ["Hiệu ứng", state.auto.style ? count(learned.scenes.map(s => s.fx), EFFECTS) : "Ước lượng theo chuyển động, bật AI để nhận diện"], ["Nhịp nhạc", learned.beat.confidence > 0.12 && learned.beat.bpm ? `${learned.beat.bpm} BPM, ${Math.round(learned.onBeat * 100)}% điểm cắt đúng nhịp` : "Không rõ nhịp"]];
      const bent = learned.scenes.filter(s => s.ramp && s.ramp !== "none" && s.ramp !== "off").length;
      rows.splice(3, 0, ["Uốn tốc độ", bent ? `Thấy ở ${bent} cảnh` : "Không thấy"]);
      if (state.auto.style) rows.unshift(["Phong cách", [state.auto.style.name, state.auto.style.summary].filter(Boolean).join(". ")]);
      facts.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    }
    const type = typeOf(), story = mode === "story", report = state.auto?.report;
    mode = state.auto?.mode || mode;
    if (type !== shownType) { shownType = type; useType(type); }
    $("autoType").value = type;
    for (const b of $("autoMode").children) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    $("modeNote").textContent = mode === "story" ? "Không cần video mẫu. LisCine xem hết file quay, bỏ đoạn thừa, rồi đặt từng nhát cắt theo hành động, khoảng lặng, ánh mắt và nhạc." : "Học nhịp của video mẫu ở cột trái, đồng thời bỏ đoạn thừa trong file quay.";
    $("lengthField").hidden = $("paceField").hidden = mode !== "story";
    renderRecipe();
    renderKeys();
    bars.match.el.hidden = mode === "story";
    $("autoRun").textContent = mode === "story" ? "✦ Tự cắt dựng điện ảnh toàn bộ" : "✦ Áp dụng phong cách mẫu vào toàn bộ";
    $("autoMusic").querySelector('[value="make"]').textContent = mode === "story" ? "Tự tạo nhạc theo cảm xúc (không bản quyền)" : "Tự tạo nhạc theo nhịp mẫu (không bản quyền)";
    $("autoReport").hidden = !report;
    if (report) $("autoReport").innerHTML = `<b>Đã xem ${report.total.toFixed(0)} giây, ${report.kept ? `giữ ${report.kept.toFixed(0)} giây đẹp, bỏ` : "thấy"} ${report.waste.toFixed(1)} giây thừa</b><br>${report.why.map(([k, v]) => `${esc(k)}: ${v.toFixed(1)} giây`).join(" · ") || "Không có đoạn hỏng"}<br>Bản dựng: ${report.length.toFixed(1)} giây, ${report.ramps} cảnh uốn tốc độ, ${report.sfx} tiếng động.${report.dropped?.length ? `<br>Bỏ cả clip: ${report.dropped.map(esc).join(", ")}.` : ""}${report.cuts ? `<br><b>${esc(report.style)}</b>. Nhát cắt: ${Object.entries(report.cuts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${CUTS[k][0].toLowerCase()} ×${n}`).join(", ")}.${report.lift ? ` Cao trào nhạc ở giây ${report.lift.toFixed(1)}.` : ""}` : ""}${report.missing?.length ? `<br>Phong cách này cần thêm: ${report.missing.map(esc).join(", ")}. Quay bù thì video sẽ đúng ý hơn.` : ""}`;
    $("linesField").hidden = $("autoText").value === "none";
    $("textNote").textContent = $("autoText").value === "auto" && !api.aiReady() ? "AI đang tắt nên chỉ dùng chữ bạn nhập. Bật ✦ ở đầu trang để AI tự viết." : "";
    $("autoSong").hidden = music !== "mine";
    $("autoSong").textContent = song ? "✓ " + song.name + ", chạm để đổi" : "Chọn tệp nhạc";
    $("autoSongNote").hidden = music !== "sample";
    $("autoMoodField").hidden = music !== "make";
    api.songs?.paintButton();
  }
  /* Khoảnh khắc đắt đã nhận ra; chạm để đánh dấu sao, lần dựng sau sẽ ưu tiên đưa vào. */
  function renderKeys() {
    const list = state.files.flatMap(f => (f.keys || []).map(k => ({ f, k }))).sort((a, b) => b.k.wow - a.k.wow).slice(0, 24), box = $("autoKeys");
    box.hidden = !list.length;
    if (!list.length) return;
    box.innerHTML = `<p class="label">Khoảnh khắc đắt</p><div class="keys">${list.map(({ f, k }, i) => `<button type="button" data-i="${i}" aria-pressed="${!!k.star}" title="${esc(f.name)}, giây ${k.t.toFixed(1)}"><img alt="" src="${f.thumbs?.length ? f.thumbs.reduce((a, b) => Math.abs(b.t - k.t) < Math.abs(a.t - k.t) ? b : a).url : ""}"><span>${k.star ? "★ " : ""}${KEYS[k.kind]}</span></button>`).join("")}</div><p class="hint">Chạm vào cảnh bạn thích để gắn sao, rồi dựng lại.</p>`;
    for (const b of box.querySelectorAll("button")) b.addEventListener("click", () => {
      const { k } = list[b.dataset.i];
      k.star = !k.star;
      b.setAttribute("aria-pressed", String(k.star));
      b.lastElementChild.textContent = (k.star ? "★ " : "") + KEYS[k.kind];
      api.markDirty();
    });
  }
  async function lookAt(files, say, bar, signal) {
    for (const [i, f] of files.entries()) {
      say(`Đang xem ${f.name} (${i + 1}/${files.length})…`);
      if (api.kindOf(f.type) === "image") { f.moments ||= [{ t: 0, score: 0.6, motion: 0 }]; f.thumbs ||= [{ t: 0, url: await imageThumb(api.getUrl(f)) }]; }
      else if (f.seen !== 6 || !f.moments?.length || !f.thumbs?.length) Object.assign(f, await analyzeFootage(api.getUrl(f), { blob: f.blob, duration: f.duration, signal, progress: p => bar(0.4 + 0.35 * (i + p) / files.length) }));
    }
  }
  async function askAi(learned, scenes, files, slotCount, bpm, signal, options) {
    const pre = state.pre, idea = pre ? [{ marketing: "video quảng cáo", mv: "MV ca nhạc", film: "phim ngắn" }[pre.type], pre.brief].filter(Boolean).join(": ") : "", note = [$("autoNote").value.trim(), idea, options.lines.length ? "Chữ người dùng sẽ hiện: " + options.lines.join(" / ") : ""].filter(Boolean).join(". ").slice(0, 700);
    const id = [learned?.name, learned?.duration, slotCount, note, JSON.stringify(options), scenes.map(s => s.duration.toFixed(1)).join(), ...files.map(f => f.id)].join("|");
    if (ai?.id === id) return ai.result;
    const total = files.reduce((s, f) => s + (f.duration || 3), 0), frames = [], items = [], seenScenes = scenes.slice(0, 40);
    seenScenes.forEach((s, i) => { if (s.thumb) items.push({ label: "S" + (i + 1), url: s.thumb }); });
    seenScenes.forEach((s, i) => s.edge?.forEach((url, k) => items.push({ label: `C${i + 1}${"ab"[k]}`, url })));
    files.forEach((f, n) => {
      const want = Math.min(f.thumbs.length, Math.max(3, Math.round(60 * (f.duration || 3) / total)));
      for (let k = 0; k < want; k++) { const th = f.thumbs[Math.floor((k + 0.5) * f.thumbs.length / want)]; const m = f.moments.reduce((a, b) => Math.abs(b.t - th.t) < Math.abs(a.t - th.t) ? b : a); frames.push({ id: `${n + 1}.${k + 1}`, fileId: f.id, t: th.t, url: th.url, bad: m.bad }); }
    });
    const used = frames.slice(0, 100), sheets = [...await contactSheets(items), ...await contactSheets(used.map(f => ({ label: f.id, url: f.url })))];
    const result = await understand({ sheets, scenes: learned ? seenScenes : scenes.slice(0, 60), bpm, slotCount, frames: used, note, signal, sample: !!learned, ...options });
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
  /* Mẫu quay một mạch, không có điểm cắt: chia thành các cảnh 3 giây để vẫn dựng được. */
  function splitLongTake(learned) {
    if (learned.scenes.length > 1) return learned.scenes;
    const n = Math.max(1, Math.round(learned.duration / 3));
    return Array.from({ length: n }, (_, i) => ({ ...learned.scenes[0], start: i * learned.duration / n, duration: learned.duration / n, transition: "none" }));
  }
  let learning = null;
  async function learn(say, bar, signal) {
    const file = sampleFile();
    if (!file) return learnedOf();
    if (learning?.id === file.id) return learning.result;
    if (learnedOf()?.fileId === file.id && !api.aiReady()) return learnedOf();
    say("Đang học nhịp của video mẫu…");
    const result = await analyzeSample(file.blob, api.getUrl(file), p => bar(p * 0.4), signal);
    result.name = file.name;
    result.fileId = file.id;
    learning = { id: file.id, result };
    return result;
  }
  const slim = learned => ({ ...learned, scenes: learned.scenes.map(({ thumb, edge, ...s }) => s) });

  async function build(say, bar, signal) {
    const files = footage(), music = $("autoMusic").value, song = songs().at(-1), onBeat = $("autoBeat").checked;
    const type = typeOf(), story = mode === "story", trim = $("autoTrim").checked, lines = $("autoText").value === "none" ? [] : $("autoLines").value.split("\n").map(x => x.trim()).filter(Boolean);
    if (!story && !sampleFile() && !learnedOf()) throw new Error("Bạn chưa chọn video dựng mẫu ở cột bên trái, hoặc chuyển sang “Cắt điện ảnh cảm xúc”.");
    if (!files.length) throw new Error("Bạn chưa thêm file quay gốc ở cột bên trái.");
    if (music === "mine" && !song) throw new Error("Bạn chưa chọn tệp nhạc.");
    if (music === "sample" && !sampleFile()) throw new Error("Hãy chọn lại video mẫu để lấy tiếng.");
    const learned = story ? null : await learn(say, bar, signal);
    let scenes = story ? [] : splitLongTake(learned).map(s => ({ ...s }));
    await lookAt(files, say, bar, signal);
    const heard = learned && learned.beat.confidence > 0.12 && learned.beat.bpm;
    const clean = f => { const stars = (f.keys || []).filter(k => k.star); return f.moments.map(({ bad, ...m }) => ({ ...m, ...(trim && bad && { bad }), ...(stars.some(k => Math.abs(k.t - m.t) < 0.3) && { star: true }) })); }, report = wasteReport(files);
    const raw = files.map(f => ({ id: f.id, duration: f.duration || 10, moments: clean(f) }));
    let usable = describe(raw), found = null;
    const wishLength = Number($("autoLength").value), typeTarget = story ? wishLength || recipeOf()?.seconds || STYLES[type].target : scenes.reduce((s, x) => s + x.duration, 0);
    const sift = () => { if (!trim) return; const seenAll = describe(usable); found = bestParts(seenAll, { need: typeTarget * 1.3 }); usable = keepBest(seenAll, found); };
    sift();
    const recipe = story ? recipeOf() : null, pace = Number($("autoPace").value), breath = recipe ? (pace ? pace / 1.4 : 1) : pace || breathOf(usable);
    const calm = story && (recipe ? ["cinematic", "chill"].includes(recipe.mood) : breath > 1.3);
    let bpm = recipe ? recipe.bpm : story ? { marketing: calm ? 92 : 118, mv: calm ? 88 : 104, film: 76 }[type] : heard || paceBpm(scenes), offset = 0;
    /* Nhạc tự tạo: thể loại quyết định khoảng nhịp, nhát cắt đặt theo đúng nhịp đó. */
    const wishSong = api.songs.conf(), genre = GENRES[wishSong.genre] ? wishSong.genre : genreOfMood(recipe?.mood || (calm ? "cinematic" : story ? STYLES[type].mood : guessMood(scenes, bpm)), type);
    if (music === "make" && (story || !heard)) { const [lo, hi] = GENRES[genre].bpm; bpm = Math.round(Math.max(lo, Math.min(hi, bpm))); }
    if (music === "mine") { say("Đang nghe nhạc của bạn…"); song.beat ||= await beatOf(song.blob); bpm = song.beat.bpm; offset = song.beat.phase; }
    if (music === "sample") { const b = learned?.beat || await beatOf(sampleFile().blob); bpm = b.confidence > 0.12 ? b.bpm : 0; offset = bpm ? b.phase : 0; }
    const grid = onBeat && music !== "none" ? bpm : 0;
    let limit = Math.min(90, usable.reduce((s, f) => s + goodSeconds(f), 0));
    const map = music === "mine" ? song.beat.map : null;
    if (music === "mine") limit = Math.min(limit, song.duration - offset);
    if (music === "sample") limit = Math.min(limit, sampleFile().duration - offset);
    if (story) {
      const wish = Number($("autoLength").value), target = Math.max(3, Math.min(limit, wish || (recipe ? Math.min(recipe.seconds || STYLES[type].target, limit * 0.9) : Math.min(STYLES[type].target, limit * 0.7))));
      const look = recipe || STYLES[type];
      if (map && onBeat) {
        /* Có nhạc riêng: chọn đoạn nhạc có cao trào rồi để câu nhạc quyết định chỗ cắt. */
        const from = songStart(map, target);
        offset = map.phase + from * map.period;
        scenes = musicScenes({ map, from, seconds: target, shot: recipe ? recipe.shot : [look.min, look.max], arc: look.arc, roles: look.roles, soft: look.soft, want: recipe?.want, breath: recipe ? breath : Math.min(breath, 1.4) });
      } else scenes = emotionScenes(type, target, music === "mine" ? song.beat.loud : null, breath, recipe);
      limit = target + 0.01;
    }
    const count = slotDurations(shapeScenes(scenes, story ? { ...cfg, match: 100 } : cfg), { bpm: grid, limit }).length;
    let seen = null, warning = "";
    if (api.aiReady()) {
      say("AI đang hiểu nội dung video của bạn…");
      bar(0.8);
      try { seen = await askAi(learned, scenes, files, count, heard || 0, signal, { type, ...(recipe && { recipe: `${recipe.name}. ${recipe.summary} Trình tự: ${recipe.roles.join(" → ")}.` }), wantText: $("autoText").value === "auto" && !lines.length, lines, ramp: cfg.ramp > 0, sfx: cfg.sfx > 0 }); }
      catch (e) { if (!(e instanceof AiError)) throw e; warning = e.message + ". Đã dựng bằng phân tích trên máy, chưa có AI."; }
      if (signal.aborted) throw new Cancelled();
      seen?.transitions.forEach((type, i) => { if (scenes[i] && scenes[i].transition === "none") scenes[i].transition = type; });
      if (seen) scenes.forEach((s, i) => { s.fx = seen.effects.get(i) || "none"; if (seen.ramps[i]) s.ramp = seen.ramps[i] === "none" ? "off" : seen.ramps[i]; s.sfx = seen.sounds[i]; });
      /* AI chấm cảm xúc từng khung: khung lân cận nhận điểm theo, khung thừa bị loại. */
      if (seen?.feelings.length) for (const f of usable) {
        const marks = seen.feelings.filter(x => x.fileId === f.id);
        if (marks.length) f.moments = f.moments.map(m => { const x = marks.reduce((a, b) => Math.abs(b.t - m.t) < Math.abs(a.t - m.t) ? b : a); return { ...m, feel: 0.75 * x.feel + 0.25 * m.score, ...(!x.keep && trim && { bad: m.bad || "AI thấy thừa" }) }; });
      }
      seen?.labels.forEach((labels, id) => { const f = state.files.find(x => x.id === id); if (f) f.labels = labels; });
    }
    if (seen?.feelings.length) { const fresh = new Map(raw.map(f => [f.id, f])); usable = usable.map(f => ({ ...f, moments: f.moments.map((m, i) => { const b = fresh.get(f.id).moments[i].bad; const { bad, ...rest } = m; return bad === "AI thấy thừa" ? m : b ? { ...rest, bad: b } : rest; }) })); sift(); }
    usable = describe(usable);
    const hook = trim && found ? hookOf(usable, found) : null;
    remember(files, found, hook);
    for (const f of files) { const u = usable.find(x => x.id === f.id); f.keys = keyMoments(u).map(({ t, kind, wow }) => ({ t, kind, wow: Math.round(wow * 100) / 100, ...(f.keys?.some(k => k.star && Math.abs(k.t - t) < 0.3) && { star: true }) })); }
    say("Đang xếp cảnh theo nhịp…");
    const noted = learned && { ...learned, scenes: learned.scenes.length > 1 ? scenes.map((s, i) => ({ ...learned.scenes[i], transition: s.transition, fx: s.fx })) : learned.scenes };
    scenes = shapeScenes(scenes, { ...cfg, ...(story && { match: 100 }), transition: $("autoTransition").value });
    const pinned = new Map(state.clips.filter(c => c.pinned && c.slot !== undefined && api.isVisual(c)).map(c => [c.slot, c]));
    /* Không có kịch bản: máy tự quyết cảnh nào trước, cảnh nào sau. AI đã xếp ô nào thì giữ ô đó. */
    const cutId = recipe ? recipe.cut || recipe.id : pickCutStyle(usable, { type, song: story && !!map }), cutting = cutStyle(cutId) || cutStyle("gaze");
    const own = arrange({ cuts: cutting.cuts, hook: type === "film" && cutId !== "hook" ? null : hook, scenes, files: usable, durations: slotDurations(scenes, { bpm: grid, factors: seen?.factors, limit }), type }), order = own.map((o, i) => seen?.order[i] || o);
    seen?.order.forEach((o, i) => { order[i] ||= o; });
    /* Cảnh có hành động thì uốn tốc độ, cảnh ngắm vật và nét mặt thì quay chậm nhẹ. */
    if (calm) scenes.forEach((s, i) => { if (!s.ramp && own[i] && !seen?.order[i] && !["action", "reveal"].includes(own[i].kind)) s.ramp = "slow"; });
    let plan = buildPlan({ scenes, files: usable, bpm: grid, limit, order, factors: seen?.factors, pinned, rampAmount: cfg.ramp, story: STYLES[type].order });
    if (!plan.length) throw new Error("File quay quá ngắn để dựng.");
    say("Đang đặt từng nhát cắt…");
    const liftSlot = scenes.findIndex(s => s.lift);
    plan = tuneCuts(plan, usable, { weights: cutting.cuts, order, liftSlot });
    if ($("autoFine").checked) await fineCuts(plan, say, bar, signal);
    const length = plan.at(-1).start + plan.at(-1).duration;
    let track = null;
    if (music === "make") {
      say("Đang tạo nhạc nền…");
      const seed = 1 + Math.floor(Math.random() * 900), styles = GENRES[genre].styles, high = plan.find(s => s.slot >= climaxOf(scenes)), take = await api.songs.produce({ genre, style: styles.includes(wishSong.style) ? wishSong.style : styles[seed % styles.length], duration: length, cuts: plan.slice(1).map(s => s.start), climax: high?.start || null, bpm, seed }, signal);
      if (!take) throw new Cancelled();
      track = api.songs.entry(take);
    } else if (music === "mine") track = song;
    else if (music === "sample") track = sampleFile();
    if (signal.aborted) throw new Cancelled();
    /* Chữ: ưu tiên chữ người dùng nhập, không có thì dùng chữ AI viết. */
    const texts = lines.length ? spreadLines(lines, plan) : $("autoText").value !== "auto" ? [] : (seen?.texts || []).flatMap(x => { const from = plan.find(s => s.slot >= x.from), to = [...plan].reverse().find(s => s.slot <= x.to); return from && to ? [{ text: x.text, role: x.role, position: x.position, start: from.start, duration: to.start + to.duration - from.start }] : []; });
    say("Đang đặt tiếng động…");
    const climax = plan.findIndex(s => s.slot >= climaxOf(scenes)), effects = [];
    for (const e of planSfx(plan, texts, { type: calm ? "film" : type, amount: cfg.sfx, climax, lengths: SFX_LENGTH })) if (e.at + 0.05 < length) effects.push([e, await api.sfxFile(e.kind, music === "none" ? 0.45 : 0.6)]);
    const cuts = {}, dropped = (found || []).filter(f => f.dropped).map(f => `${files.find(x => x.id === f.id)?.name} (${f.dropped})`);
    for (const s of plan) if (s.cut) cuts[s.cut] = (cuts[s.cut] || 0) + 1;
    commit({ recipe, report: { cuts, ...(dropped.length && { dropped }), ...(found && { kept: found.reduce((n, f) => n + f.parts.reduce((s, p) => s + p.to - p.from, 0), 0) }), style: recipe ? recipe.name : "AI chọn: " + cutting.name, ...(liftSlot >= 0 && { lift: plan.find(s => s.slot === liftSlot)?.start || 0 }), ...(recipe?.want && { missing: missingShots(recipe, usable) }), total: report.total, waste: usable.reduce((s, f) => s + (f.moments.length ? f.duration * f.moments.filter(m => m.bad).length / f.moments.length : 0), 0), why: wasteReport(usable).why, length, ramps: plan.filter(s => s.ramp).length, sfx: effects.length }, type, texts, effects, plan, pinned, seen, track, offset, length, learned: noted, scenes, muted: music !== "none", bpm: music === "none" ? 0 : bpm });
    if (recipe?.look && $("recipeColor").checked) { await api.grade.applyRecipe(recipe, say, bar, signal); api.markDirty(); api.renderAll(); api.syncReference(); }
    if (warning) api.notify(warning);
    $("autoReport").closest(".scroll").scrollTop = 0;
    toast(`Đã dựng ${plan.length} cảnh, ${length.toFixed(1)} giây${grid ? `, cắt theo ${Math.round(grid)} BPM` : ""}.`);
  }
  /* Ghi lại đoạn đẹp để hiện vạch dưới từng file ở cột trái. */
  function remember(files, found, hook) { for (const f of files) { const r = found?.find(x => x.id === f.id); f.best = r ? { parts: r.parts.map(p => ({ from: p.from, to: p.to })), ...(r.dropped && { dropped: r.dropped }), ...(hook?.fileId === f.id && { hook: hook.t }) } : null; } }
  /* Chỉ lọc: đặt các đoạn đẹp lên dòng thời gian theo thứ tự quay, giữ tiếng gốc, không hiệu ứng. */
  async function pickOnly(say, bar, signal) {
    const files = footage();
    if (!files.length) throw new Error("Bạn chưa thêm file quay gốc ở cột bên trái.");
    await lookAt(files, say, p => bar(p), signal);
    const usable = describe(files.map(f => ({ id: f.id, duration: f.duration || 4, moments: f.moments.map(m => (f.keys || []).some(k => k.star && Math.abs(k.t - m.t) < 0.3) ? { ...m, star: true } : m) }))), found = bestParts(usable), hook = hookOf(usable, found), plan = [];
    remember(files, found, hook);
    let start = 0;
    for (const f of found) for (const p of f.parts) { const duration = p.to - p.from; plan.push({ slot: plan.length, start, duration, fileId: f.id, sourceIn: p.from, transition: "none", role: "Đoạn đẹp", reason: hook?.fileId === f.id && hook.t >= p.from && hook.t <= p.to ? "đoạn hút nhất" : "vững và nét nhất trong clip" }); start += duration; }
    if (!plan.length) throw new Error("Không có đoạn nào đủ đẹp để giữ.");
    const total = files.reduce((s, f) => s + (f.duration || 0), 0), waste = wasteReport(keepBest(usable, found));
    commit({ recipe: recipeOf(), report: { total, waste: Math.max(0, total - start), kept: start, why: waste.why, length: start, ramps: 0, sfx: 0, dropped: found.filter(f => f.dropped).map(f => `${files.find(x => x.id === f.id).name} (${f.dropped})`) }, type: typeOf(), texts: [], effects: [], plan, pinned: new Map(), seen: null, track: null, offset: 0, length: start, learned: null, scenes: plan, muted: false, bpm: 0 });
    toast(`Đã giữ ${plan.length} đoạn đẹp, ${start.toFixed(0)} giây, bỏ ${(total - start).toFixed(0)} giây.`);
  }
  /* Mở lại từng clip, xem các khung cách nhau 0,05 giây quanh điểm vào và điểm ra rồi chọn khung tốt nhất. */
  async function fineCuts(plan, say, bar, signal) {
    const groups = new Map();
    plan.forEach((s, i) => { const f = state.files.find(x => x.id === s.fileId); if (s.pinned || !f || api.kindOf(f.type) !== "video") return; groups.set(f, [...(groups.get(f) || []), [s, i]]); });
    let done = 0;
    const total = [...groups.values()].reduce((n, l) => n + l.length * 2, 0);
    for (const [f, list] of groups) {
      say(`Đang soi từng khung quanh nhát cắt: ${f.name}…`);
      const span = s => s.duration * curveMean(s.ramp || null);
      let seen = null;
      try { seen = await closeLook(api.getUrl(f), list.flatMap(([s]) => [s.sourceIn, s.sourceIn + span(s)]), signal, () => bar(++done / total)); } catch (e) { if (e instanceof Cancelled) throw e; continue; }
      list.forEach(([s, i], k) => {
        const d = pickFine(seen[k * 2], seen[k * 2 + 1], s.cut || "plain", plan[i + 1]?.cut || "breath"), from = Math.max(0, Math.min((f.duration || 0) - span(s), s.sourceIn + d));
        if (from >= 0) s.sourceIn = from;
      });
    }
  }
  function commit({ recipe, report, type, texts, effects, plan, pinned, seen, track, offset, length, learned, scenes, muted, bpm }) {
    api.checkpoint();
    const ensure = (id, name, kind) => { let t = state.tracks.find(x => x.kind === kind); if (!t) state.tracks.push(t = api.newTrack(id, name, kind)); t.hidden = t.muted = false; return t.id; };
    const v = ensure("v1", "Hình ảnh chính", "video"), a = ensure("a1", "Âm thanh & Nhạc nền", "audio"), t = ensure("t1", "Lớp hiệu ứng & Chữ", "text"), before = new Set(state.clips.map(c => c.fileId));
    const clips = plan.map((s, n) => {
      const old = pinned.get(s.slot);
      if (old) return { ...old, trackId: v, start: s.start };
      const f = state.files.find(x => x.id === s.fileId), still = api.kindOf(f.type) === "image", source = scenes[s.slot];
      const c = { id: api.uid(), fileId: f.id, name: f.name, trackId: v, start: s.start, duration: s.duration, sourceIn: still ? 0 : s.sourceIn, sourceOut: s.sourceIn + s.duration * (s.ramp && !still ? curveMean(s.ramp) : 1), kind: api.kindOf(f.type), slot: s.slot, transition: s.transition, fx: s.fx || { type: "none", amount: 50 }, speed: 1, ...(s.ramp && !still && { ramp: s.ramp }), fit: "cover", muted };
      c.why = [learned ? `Cảnh ${n + 1}: dài ${s.duration.toFixed(1)} giây theo cảnh ${s.slot + 1} của mẫu` : `Cảnh ${n + 1}, ${s.role}: giữ ${s.duration.toFixed(1)} giây`, s.cut && `Nhát cắt ${CUTS[s.cut][0].toLowerCase()} (${CUTS[s.cut][1]})`, c.ramp && "uốn tốc độ " + RAMPS[c.ramp.type][0].toLowerCase(), s.transition !== "none" && TRANSITIONS[s.transition], c.fx.type !== "none" && EFFECTS[c.fx.type], !s.reason && source?.motion !== undefined && (source.motion > 0.65 ? "chọn đoạn nhiều chuyển động" : source.motion < 0.25 ? "chọn đoạn tĩnh" : ""), s.reason && (seen ? "AI: " : "Vì: ") + s.reason].filter(Boolean).join(" · ");
      c.aiBase = structuredClone({ fileId: c.fileId, name: c.name, kind: c.kind, sourceIn: c.sourceIn, sourceOut: c.sourceOut, transition: c.transition, fx: c.fx, speed: 1, ...(c.ramp && { ramp: c.ramp }) });
      return c;
    });
    if (track) {
      if (!state.files.includes(track)) state.files.push(track);
      const dur = Math.min(length, track.duration - offset);
      clips.push({ id: api.uid(), fileId: track.id, name: track.name, trackId: a, start: 0, duration: dur, sourceIn: offset, sourceOut: offset + dur, kind: "audio" });
    }
    let free = 0;
    for (const x of [...texts].sort((p, q) => p.start - q.start)) {
      const start = Math.max(free, x.start), dur = Math.min(x.start + x.duration, length) - start;
      if (dur < 0.3) continue;
      const look = textStyle(recipe?.text || type, x.role, x.text);
      clips.push({ id: api.uid(), fileId: null, name: "Chữ", kind: "text", trackId: t, start, duration: dur, sourceIn: 0, sourceOut: dur, ...look, ...(x.position && x.role === "info" && { position: x.position }) });
      free = start + dur;
    }
    if (effects.length) { const track = api.sfxTrack(); track.hidden = track.muted = false; }
    for (const [e, file] of effects) { const c = api.sfxClip(e.kind, file, e.at); c.duration = c.sourceOut = Math.min(c.duration, length - e.at); clips.push(c); }
    /* Nhạc tự tạo của lần dựng cũ bị bỏ khi cả dòng thời gian lẫn lịch sử hoàn tác đều không dùng nữa. */
    const old = new Set(state.history.flatMap(h => h.clips.map(c => c.fileId)));
    state.files = state.files.filter(f => f.role !== "made" || f === track || before.has(f.id) || old.has(f.id));
    state.clips = clips;
    state.selected = clips[0].id;
    state.auto = { sample: learned ? slim(learned) : learnedOf(), beat: { bpm, offset: 0 }, style: seen ? { ...seen.style, model: seen.model } : null, type, mode, report, recipe: recipe?.id || (mode === "sample" ? state.auto?.recipe : null) || null };
    const shape = learned || plan.map(s => state.files.find(f => f.id === s.fileId)).find(f => f.width);
    if (shape) api.setAspect(nearestAspect(shape.width, shape.height));
    api.recalcDuration();
    api.renderAll();
    api.setPlayhead(0);
    api.fitZoom();
    api.syncReference();
  }

  /* Bỏ video mẫu đang dùng. Bản dựng trên dòng thời gian được giữ nguyên. */
  function forgetSample(keep = null) {
    const old = state.files.filter(f => f.role === "sample" && f !== keep).map(f => f.id);
    state.gone = [...new Set([...state.gone, ...old])];
    if (state.look && old.includes(state.look.fileId)) state.look = null;
    if (state.auto) state.auto = { ...state.auto, sample: null, style: null };
    ai = null;
  }
  $("sampleDrop").addEventListener("click", () => {
    if (state.busy) { toast("Đang xử lý, bấm Dừng trước."); return; }
    api.checkpoint();
    forgetSample();
    api.renderAll();
    api.syncReference();
    toast("Đã bỏ video mẫu. Bản dựng hiện tại vẫn giữ nguyên. Bấm ↶ để lấy lại.");
  });
  $("sampleSwap").addEventListener("click", () => $("sampleFile").click());
  async function setSample(list) {
    if (state.busy) { toast("Đang xử lý, bấm Dừng trước."); return; }
    const [file] = await api.readFiles(list.slice(0, 1), "sample");
    if (!file) return;
    if (api.kindOf(file.type) !== "video") { state.files = state.files.filter(f => f !== file); toast("Video dựng mẫu phải là tệp video."); return; }
    state.gone = [...state.gone, file.id];
    api.checkpoint();
    state.gone = state.gone.filter(id => id !== file.id);
    forgetSample(file);
    render();
    api.syncReference();
    /* Học mẫu ngay khi chọn để người dùng thấy phong cách trước khi áp dụng. */
    await api.job(async (say, bar, signal) => { const learned = await learn(say, p => bar(p / 0.4), signal); state.auto = { ...(state.auto || { beat: null }), sample: slim(learned), style: null }; api.markDirty(); });
    render();
    api.renderAll();
  }
  $("samplePick").addEventListener("click", () => $("sampleFile").click());
  $("sampleFile").addEventListener("change", e => { const files = [...e.target.files]; e.target.value = ""; if (files.length) setSample(files); });
  dropZone($("samplePick"), setSample);
  $("autoRun").addEventListener("click", () => api.job(build));
  $("autoPick").addEventListener("click", () => api.job(pickOnly));
  $("autoMusic").addEventListener("change", render);
  $("autoText").addEventListener("change", render);
  $("autoSong").addEventListener("click", () => pickFiles("audio/*", false, async list => { await api.readFiles(list); render(); }));
  return { render };
}
