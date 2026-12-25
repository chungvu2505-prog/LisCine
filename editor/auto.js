/* Bước 2 · Dựng theo mẫu: học nhịp, chuyển cảnh, hiệu ứng, nhạc của video mẫu rồi xếp file quay lên dòng thời gian. */
import { $, esc, optionList, slider, tile, flip, ICONS, toast, dropZone, pickFiles, download, fileName } from "./ui.js";
import { analyzeSample, analyzeFootage, beatOf, contactSheets, imageThumb, closeLook, findHands, skinOf, Cancelled } from "./media.js";
import { shapeScenes, slotDurations, TRANSITIONS, EFFECTS } from "./plan.js";
import { GENRES, GROUPS, genreOfMood } from "./genres.js";
import { DIRECTION, styleOf, genreName } from "./styles.js";
import { look as lookAtShot, writeScript, layOut, cast, timeShots, direct, tellScript, describeShot, weightsOf, isEnergetic } from "./director.js";
import { STYLES, wasteReport, goodSeconds, planSfx, climaxOf } from "./story.js";
import { describe, keyMoments, breathOf, KEYS } from "./scenes.js";
import { bestParts, hookOf, keepBest } from "./best.js";
import { SFX_LENGTH } from "./sfx.js";
import { RAMPS, curveMean } from "./ramp.js";
import { textStyle, spreadLines } from "./text.js";
import { readMine, writeMine, findRecipe, cleanRecipe, recipeFromSample, missingShots, riskyWords } from "./recipes.js";
import { CUTS, CUT_STYLES, cutStyle, pickFine, musicScenes, songStart } from "./cuts.js";
import { understand, tagShots, AiError } from "./gemini.js";
import { nearestAspect } from "./preview.js";
import { judge, polish, verdict, likeness } from "./critic.js";
import { applyMarks, honour } from "./segments.js";
import { stabilizeClip } from "./stabilize.js";
import { SCORES, pickStyle, styleName } from "./score.js";
import { initBrain } from "./brain.js";
import { TONES, planFx } from "./layers.js";
import { SPEEDS, speedFor } from "./pace.js";
import { OBJECT_GENRES, SLOW_GENRES, arcOf, fadeKeys, slowRate, stretch, subject } from "./slowmo.js";
import { handFinder } from "./person.js";
import { beatsFrom, matchScript } from "./follow.js";
import { parseScript } from "./script.js";
import { HAND_BREATH, handLevel, handShare, handWeights, markHand, tuneHand } from "./handheld.js";
import { TURNS, fitCuts, musicPoints, onBeat as beatShare } from "./musicmap.js";
import { magnetise } from "./group.js";
import { SNAP, localMap, offBeat, timeAt } from "./beats.js";
import { meanRate } from "./ramp.js";
import { modeOf, VIRAL, viralSlots, viralTurns } from "./modes.js";
import { hookIdeas, loopFit, rankHooks, shotTags } from "./viral.js";
import { activeRules, audit, keepPauses, soundEdits, rulesText } from "./rules.js";

/* Tạm tắt theo yêu cầu: tự động dựng chỉ cắt thẳng và không chèn tiếng động. Thêm bằng tay vẫn dùng được. Đổi thành true để bật lại. */
/* Nhạc thật cắt giữa bài thì tắt dần ở cuối, không ngắt cụt. */
const FADE = 0.5;
const AUTO = { transition: false, sfx: false };
/* Các phần của Tự dựng: chọn phần nào thì bấm Áp dụng chỉ làm phần đó, phần còn lại giữ nguyên. */
const PARTS = { cut: ["Cắt cảnh", "blade", "Chọn đoạn đẹp, xếp thứ tự và cắt lại hình"], speed: ["Tốc độ", "speed", "Uốn cong hoặc tự chỉnh nhanh chậm từng cảnh"], steady: ["Chống rung", "steady", "Tự ổn định hình cho cảnh bị rung, cắt nhẹ mép khung"], color: ["Màu", "palette", "Cân màu các cảnh rồi phủ lớp màu lên trên"], fx: ["Hiệu ứng", "wand", "Đặt hiệu ứng lên lớp hiệu ứng"], text: ["Chữ", "text", "Đặt chữ lên lớp chữ"], music: ["Nhạc", "note", "Tạo hoặc đặt nhạc nền"] }, KEEP = "liscine-parts";

export function initAuto(api) {
  const { state } = api, cfg = { match: 100, rate: 50, vfx: 50, ramp: 55, sfx: 70 }, bars = {};
  let mode = "sample", brain = null;
  const typeOf = () => state.auto?.type || state.pre?.type || "marketing", genreOf = () => DIRECTION[state.auto?.genre] ? state.auto.genre : "";
  /* Tự cân: mức chuyển cảnh, hiệu ứng, tốc độ, tiếng động lấy theo thể loại và tư liệu, không cần kéo tay. */
  let smart = true;
  let ai = null;
  const sampleFile = () => api.sampleFile(), learnedOf = () => state.auto?.sample || null;
  /* Bài của tôi đang dùng: bài đã chọn, không thì bài thêm sau cùng. */
  const mySong = () => songs().find(f => f.id === state.auto?.songId) || songs().at(-1);
  const footage = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) !== "audio");
  const songs = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) === "audio");

  const parts = { cut: true, speed: true, steady: true, color: false, fx: true, text: true, music: true };
  try { const old = JSON.parse(localStorage.getItem(KEEP)); for (const k in parts) if (typeof old?.[k] === "boolean") parts[k] = old[k]; } catch {}
  $("autoControls").innerHTML = `<p class="label">Chọn phần cần làm</p><div class="tiles parts" id="autoParts">${Object.entries(PARTS).map(([k, [name, icon, full]]) => flip(k === "steady" ? "autoSteady" : "part-" + k, icon, name, full, parts[k])).join("")}</div>
    <div data-part="cut"><div class="seg modes" id="autoMode" role="group" aria-label="Cách dựng"><button type="button" data-mode="sample" title="Dựng theo video mẫu">${ICONS.film}<span>Theo mẫu</span></button><button type="button" data-mode="story" title="Cắt điện ảnh cảm xúc, không cần mẫu">${ICONS.star}<span>Điện ảnh</span></button></div><p class="hint" id="modeNote"></p>
    <label class="field"><span>Loại video</span><select id="autoType"><option value="">AI tự chọn</option>${GROUPS.map(g => `<optgroup label="${esc(g)}">${Object.values(GENRES).filter(x => x.group === g).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</optgroup>`).join("")}</select></label><p class="hint" id="genreNote"></p>
    <div class="two"><label class="field" id="lengthField"><span>Thời lượng</span><select id="autoLength"><option value="">Tự chọn</option><option value="15">15 giây</option><option value="30">30 giây</option><option value="60">1 phút</option><option value="90">1 phút 30</option></select></label>
    <label class="field" id="paceField"><span>Nhịp cắt</span><select id="autoPace"><option value="">Tự chọn</option><option value="1">Dồn dập</option><option value="1.4">Vừa phải</option><option value="1.8">Thong thả</option></select></label></div>
    <div id="recipeBox"><label class="field"><span>Phong cách cắt</span><select id="autoRecipe"></select></label><div id="recipeCard"></div>
    <div class="tiles">${tile("recipeLearn", "plus", "Học mẫu", "Lưu phong cách từ video mẫu")}${tile("recipeIn", "inbox", "Nhập", "Nhập tệp phong cách")}<span id="recipeMine" class="tiles" hidden>${tile("recipeOut", "share", "Xuất", "Xuất tệp phong cách")}${tile("recipeDrop", "trash", "Xóa", "Xóa phong cách này")}</span></div>
    <label class="check" id="recipeColorField"><input type="checkbox" id="recipeColor" checked><span>Lên màu theo video mẫu đã học</span></label></div>
    <div id="followBox"></div>
    <div class="tiles">${flip("autoSmart", "spark", "Tự cân", `AI tự cân ${[AUTO.transition && "chuyển cảnh", "hiệu ứng", "tốc độ", AUTO.sfx && "tiếng động"].filter(Boolean).join(", ")}`, true)}${flip("autoTrim", "blade", "Lọc thừa", "Chỉ giữ đoạn đẹp nhất của mỗi clip, bỏ hết phần thừa", true)}${flip("autoHand", "hand", "Quay tay", "Tư liệu cầm máy trên tay: né chỗ giật và lúc chỉnh khung, cắt theo hơi thở và đà máy, giữ lại chút hơi tay", true)}${flip("autoFine", "scan", "Soi khung", "Soi từng khung quanh nhát cắt, kỹ hơn nhưng lâu hơn", true)}${flip("autoBeat", "beat", "Khớp nhạc", "Tự động khớp nhịp nhạc", true)}</div>
    <div id="autoSliders"></div></div>
    <div data-part="speed"><label class="field"><span>Tốc độ</span><select id="autoSpeed">${optionList(SPEEDS, "auto")}</select></label><div id="speedHost"></div></div>
    <div data-part="color"><label class="field"><span>Màu</span><select id="autoTone"><option value="">Tự chọn: theo mẫu nếu có</option><option value="look">Chép từ video mẫu màu</option><option value="acts">Đổi tông theo mạch phim</option><option value="balance">Chỉ cân đều các cảnh</option><optgroup label="Tông có sẵn">${optionList(Object.fromEntries(Object.entries(TONES).map(([k, v]) => [k, v[0]])))}</optgroup></select></label><button type="button" class="btn wide" id="autoLook"></button></div>
    <div data-part="fx" id="fxHost"></div>
    <button type="button" class="btn wide" id="musicOpen"></button><div data-part="music"><label class="field"><span>Nhạc</span><select id="autoMusic"><option value="mine">Nhạc MP3 của tôi / Kho nhạc</option><option value="sample">Dùng tiếng của video mẫu</option><option value="none">Không nhạc, giữ tiếng gốc</option><option value="make">Tự tạo nhạc bằng code (Thử nghiệm - Synth)</option></select></label>
    <button type="button" class="btn wide" id="autoSong" hidden></button><div id="autoLibrary" class="library" hidden></div><p class="hint" id="autoSongNote" hidden>Tiếng của video mẫu có thể có bản quyền khi bạn đăng lên mạng.</p>
    <div id="autoMoodField" class="with-icon"><label class="field"><span>Phong cách nhạc</span><select id="autoSongPick"><option value="">Tự chọn hợp loại video</option>${GROUPS.map(g => Object.values(GENRES).filter(x => x.group === g).map(x => `<optgroup label="${esc(x.name)}">${x.styles.map(k => `<option value="${x.id}|${esc(k)}">${SCORES[k] ? "♪ " : ""}${esc(styleName(k))}</option>`).join("")}</optgroup>`).join("")).join("")}</select></label><button type="button" class="icon" id="autoSongStyle" title="Nghe thử và chỉnh kỹ hơn" aria-label="Nghe thử và chỉnh nhạc">${ICONS.note}</button></div></div>
    <label class="field"${AUTO.transition ? "" : " hidden"}><span>Kiểu chuyển cảnh</span><select id="autoTransition"><option value="">Theo mẫu</option>${optionList(Object.fromEntries(Object.entries(TRANSITIONS).filter(([k]) => k !== "none")))}</select></label>
    <div data-part="text"><label class="field"><span>Chữ trên video</span><select id="autoText"><option value="auto">AI tự thêm khi hợp</option><option value="mine">Chỉ dùng chữ tôi nhập</option><option value="none">Không chữ</option></select></label>
    <label class="field" id="linesField"><span>Chữ của tôi, mỗi dòng một câu</span><textarea id="autoLines" rows="2" maxlength="600" placeholder="Cà phê rang mộc&#10;Mở cửa từ 7 giờ&#10;Ghé quán hôm nay"></textarea></label><p class="hint" id="textNote"></p><p class="notice-inline" id="riskNote" role="status" hidden></p></div>
    <div data-part="cut"><label class="field"><span>Dặn thêm cho AI</span><textarea id="autoNote" rows="1" maxlength="300" placeholder="Mở bằng mặt tiền quán, kết bằng logo"></textarea></label>
    <div class="tiles">${tile("autoScript", "pen", "Viết kịch bản", "Viết kịch bản trước, chưa dựng")}${tile("autoPick", "sweep", "Chỉ lọc đẹp", "Chỉ lọc đoạn đẹp, xếp theo thứ tự quay, chưa cắt dựng")}</div></div><div class="apply"><button type="button" class="go" id="partsRun"></button></div>`;
  function paintParts() {
    for (const k in PARTS) for (const box of $("autoControls").querySelectorAll(`[data-part="${k}"]`)) box.hidden = !parts[k];
    const n = Object.values(parts).filter(Boolean).length;
    $("partsRun").textContent = n ? `Áp dụng ${n} phần` : "Chọn ít nhất một phần";
    $("partsRun").disabled = !n;
  }
  $("musicOpen").addEventListener("click", () => api.openMusic());
  try { $("autoHand").checked = localStorage.getItem("liscine-hand") !== "0"; } catch {}
  $("autoHand").addEventListener("change", e => { try { localStorage.setItem("liscine-hand", e.target.checked ? "1" : "0"); } catch {} });
  const partBox = k => $(k === "steady" ? "autoSteady" : "part-" + k);
  for (const k in PARTS) partBox(k).addEventListener("change", e => { parts[k] = e.target.checked; try { localStorage.setItem(KEEP, JSON.stringify(parts)); } catch {} paintParts(); });
  $("autoLook").addEventListener("click", () => pickFiles("video/*,image/*", false, async l => { await api.grade.setLook(l); if (state.look) $("autoTone").value = "look"; render(); }));
  for (const [key, label] of [["match", "Khớp nhịp cắt"], ["rate", "Chuyển cảnh"], ["vfx", "Hiệu ứng"], ["ramp", "Uốn tốc độ"], ["sfx", "Tiếng động"]]) {
    bars[key] = slider({ id: "auto-" + key, label, min: 0, max: 100, unit: "%", base: cfg[key], onInput: v => { cfg[key] = v; if (key !== "match" && smart) { smart = false; $("autoSmart").checked = false; } } });
    $({ vfx: "fxHost", ramp: "speedHost" }[key] || "autoSliders").append(bars[key].el);
    if (key === "rate" && !AUTO.transition || key === "sfx" && !AUTO.sfx) bars[key].el.hidden = true;
  }
  /* Mỗi loại video có bộ mức riêng: quảng cáo dồn dập, MV theo nhạc, phim tiết chế. */
  function setBars(from) { for (const k of ["rate", "vfx", "ramp", "sfx"]) { cfg[k] = Math.round(from[k]); bars[k].set(cfg[k], cfg[k]); } }
  const useType = type => setBars(mode === "story" && genreOf() ? styleOf(genreOf()) : STYLES[type]);
  $("autoSmart").addEventListener("change", e => { smart = e.target.checked; if (smart) useType(typeOf()); });
  $("autoSongPick").addEventListener("change", e => { const [genre = "", style = ""] = e.target.value.split("|"); api.songs.choose({ genre, style }); });
  $("autoSongStyle").addEventListener("click", () => api.songs.open());
  $("musicDialog").addEventListener("close", () => render());
  $("autoScript").addEventListener("click", () => { if (mode !== "story") { mode = "story"; state.auto = { beat: null, ...(state.auto || {}), mode }; render(); } api.job((say, bar, signal) => build(say, bar, signal, true)); });
  $("autoType").addEventListener("change", e => {
    api.checkpoint();
    const genre = e.target.value, type = genre ? styleOf(genre).type : typeOf();
    state.auto = { beat: null, ...(state.auto || {}), genre, type, recipe: null, script: null };
    if (state.pre) state.pre.type = type;
    smart = $("autoSmart").checked = true;
    useType(type);
    api.markDirty();
    render();
  });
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
    $("recipeCard").innerHTML = r ? `<div class="report recipe"><b>${esc(r.name)}</b><br>${esc(r.summary)}<dl><dt>Nhịp</dt><dd>${r.seconds ? Math.round(r.seconds) + " giây, " : ""}mỗi cảnh ${r.shot.map(x => x.toFixed(1).replace(".", ",")).join(" đến ")} giây</dd><dt>Nhát cắt</dt><dd>${main.map(esc).join("<br>")}</dd><dt>Trình tự</dt><dd>${r.roles.map(esc).join(" → ")}</dd><dt>Căn cứ</dt><dd>${esc(r.source)}</dd></dl></div>` : ``;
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
    const learned = learnedOf(), file = sampleFile(), pick = $("samplePick"), music = $("autoMusic").value, song = mySong();
    pick.innerHTML = file || learned ? `<b>✓ ${esc((file || learned).name)}</b>` : "<b>＋ Video mẫu</b>";
    if (file?.thumbs?.length) pick.style.setProperty("--thumb", `url(${file.thumbs[file.thumbs.length >> 1].url})`); else pick.style.removeProperty("--thumb");
    $("sampleActions").hidden = !file && !learned;
    const facts = $("sampleFacts");
    facts.hidden = !learned;
    if (learned) {
      const count = (list, names) => Object.entries(list.reduce((o, k) => (k && k !== "none" ? { ...o, [k]: (o[k] || 0) + 1 } : o), {})).map(([k, n]) => `${names[k]} ×${n}`).join(", ") || "Không có";
      const rows = [["Nhịp cắt", `${learned.scenes.length} cảnh, trung bình ${(learned.duration / learned.scenes.length).toFixed(1)} giây`], ["Chuyển cảnh", count(learned.scenes.slice(1).map(s => s.transition), TRANSITIONS)], ["Hiệu ứng", state.auto.style || learned.scenes.some(x => x.fx && x.fx !== "none") ? count(learned.scenes.map(s => s.fx), EFFECTS) : "Không thấy rõ, bật AI để nhận diện kỹ hơn"], ["Nhịp nhạc", learned.beat.confidence > 0.12 && learned.beat.bpm ? `${learned.beat.bpm} BPM, ${Math.round(learned.onBeat * 100)}% điểm cắt đúng nhịp` : "Không rõ nhịp"]];
      const bent = learned.scenes.filter(s => s.ramp && s.ramp !== "none" && s.ramp !== "off").length;
      rows.splice(3, 0, ["Uốn tốc độ", bent ? `Thấy ở ${bent} cảnh` : "Không thấy"]);
      if (state.auto.style) rows.unshift(["Phong cách", [state.auto.style.name, state.auto.style.summary].filter(Boolean).join(". ")]);
      facts.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    }
    const type = typeOf(), story = mode === "story", report = state.auto?.report;
    mode = state.auto?.mode || mode;
    if (type !== shownType) { shownType = type; useType(type); }
    $("autoType").value = genreOf();
    $("genreNote").textContent = genreOf() ? `${GENRES[genreOf()].cut}. ${styleOf(genreOf()).beats.map(b => b.name).join(" → ")}.` : state.auto?.guess ? `Lần dựng gần nhất AI chọn: ${genreName(state.auto.guess)}.` : "";
    renderScript();
    brain?.render();
    for (const b of $("autoMode").children) b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
    $("modeNote").textContent = mode === "story" ? "" : "Học nhịp của video mẫu ở cột trái.";
    { const j = state.auto?.judge; $("scorePill").hidden = !j; if (j) $("scorePill").textContent = Math.max(0, Math.round(j.total * 100)); $("storyEmpty").hidden = !!state.auto?.script; }
    $("lengthField").hidden = $("paceField").hidden = mode !== "story";
    renderRecipe();
    renderFollow();
    paintParts();
    $("autoLook").textContent = state.look ? `Mẫu màu: ${state.look.name}, chạm để đổi` : "Chọn video mẫu màu";
    renderKeys();
    bars.match.el.hidden = mode === "story";
    $("autoRun").innerHTML = ICONS.spark + "<span>Tự dựng</span>"; $("autoRun").title = mode === "story" ? "Làm các phần đã chọn, cắt dựng điện ảnh" : "Áp dụng phong cách mẫu vào toàn bộ"; $("autoRun").setAttribute("aria-label", $("autoRun").title);
    $("autoReport").hidden = !report;
    if (report) $("autoReport").innerHTML = `<b>Đã xem ${report.total.toFixed(0)} giây, ${report.kept ? `giữ ${report.kept.toFixed(0)} giây đẹp, bỏ` : "thấy"} ${report.waste.toFixed(1)} giây thừa</b><br>${report.why.map(([k, v]) => `${esc(k)}: ${v.toFixed(1)} giây`).join(" · ") || "Không có đoạn hỏng"}<br>Bản dựng: ${report.length.toFixed(1)} giây, ${report.ramps} cảnh uốn tốc độ${report.firm ? `, ${report.firm} cảnh được ổn định` : ""}${report.hand ? `. Quay tay: né ${report.hand.skipped} chỗ giật hoặc chỉnh khung, chỉnh điểm cắt ở ${report.hand.moved} cảnh, ${report.hand.joined} nhát nối theo đà máy` : ""}${report.sfx ? `, ${report.sfx} tiếng động` : ""}.${report.dropped?.length ? `<br>Bỏ cả clip: ${report.dropped.map(esc).join(", ")}.` : ""}${report.cuts ? `<br><b>${esc(report.style)}</b>. Nhát cắt: ${Object.entries(report.cuts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${CUTS[k][0].toLowerCase()} ×${n}`).join(", ")}.${report.lift ? ` Cao trào nhạc ở giây ${report.lift.toFixed(1)}.` : ""}` : ""}${report.missing?.length ? `<br>Phong cách này cần thêm: ${report.missing.map(esc).join(", ")}. Quay bù thì video sẽ đúng ý hơn.` : ""}`;
    $("linesField").hidden = $("autoText").value === "none";
    $("textNote").textContent = $("autoText").value === "auto" && !api.aiReady() ? "AI đang tắt nên chỉ dùng chữ bạn nhập. Bật ✦ ở đầu trang để AI tự viết." : "";
    { const now = backing(); const map = now && mapOf(now), cuts = sceneClips().slice(1).map(c => c.start); $("musicOpen").textContent = now ? `Nhạc: ${now.name}${map ? ` · ${Math.round(60 / map.period)} BPM${cuts.length ? ` · ${Math.round(beatShare(cuts, map, now.sourceIn - now.start) * 100)}% điểm cắt đúng nhịp` : ""}` : ""}` : "Chọn nhạc nền"; }
    $("autoSong").hidden = $("autoLibrary").hidden = music !== "mine";
    if (music === "mine") api.library.mount($("autoLibrary"), "auto", mySong, f => { state.auto = { beat: null, ...(state.auto || {}), songId: f.id }; api.markDirty(); render(); });
    $("autoSong").textContent = song ? "✓ " + song.name + ", chạm để đổi" : "Chọn file MP3 từ máy";
    $("autoSongNote").hidden = music !== "sample";
    $("autoMoodField").hidden = music !== "make";
    { const w = api.songs?.conf(); if (w) $("autoSongPick").value = GENRES[w.genre]?.styles.includes(w.style) ? `${w.genre}|${w.style}` : ""; }
  }
  /* Kịch bản AI viết từ file quay. Sửa tên, đổi thứ tự, kéo dài, bỏ phần nào thì lần dựng sau theo đúng như vậy. */
  function renderScript() {
    const s = state.auto?.script, box = $("scriptBox");
    box.hidden = mode !== "story" || !s;
    if (box.hidden) return;
    const sec = x => x.toFixed(1).replace(".", ",");
    box.innerHTML = `<section class="script"><h4>Kịch bản: ${esc(genreName(s.genre))}</h4><p>${esc(s.logline)}</p><p class="hint">${esc(s.facts)}${s.missing.length ? ` Quay thêm được thì hay hơn: ${s.missing.map(esc).join(", ")}.` : ""}</p>${s.beats.map((b, i) => { const shots = s.told?.find(t => t.name === b.name)?.shots || []; return `<div class="part" data-i="${i}"><div class="part-head"><input value="${esc(b.name)}" maxlength="40" aria-label="Tên phần ${i + 1}"><small class="mono">${shots.length ? sec(shots[0].at) + "s" : ""}</small></div><p>${esc(b.idea)}</p>${shots.length ? `<ol>${shots.map(x => `<li><button type="button" data-at="${x.at}">${sec(x.seconds)}s</button> ${esc(x.text)}${x.turn ? `. <i>${esc(TRANSITIONS[x.kind] || "")}: ${esc(x.turn)}</i>` : ""}${x.ramp ? `. <i>${esc(x.ramp)}</i>` : ""}</li>`).join("")}</ol>` : ""}<div class="part-tools"><button type="button" data-do="up" aria-label="Đưa lên"${i ? "" : " disabled"}>↑</button><button type="button" data-do="down" aria-label="Đưa xuống"${i < s.beats.length - 1 ? "" : " disabled"}>↓</button><button type="button" data-do="less" aria-label="Ngắn lại">−</button><button type="button" data-do="more" aria-label="Dài thêm">＋</button><button type="button" data-do="drop" aria-label="Bỏ phần này"${s.beats.length > 2 ? "" : " disabled"}>×</button></div></div>`; }).join("")}<p class="hint">${s.edited ? "Bạn đã sửa kịch bản. Bấm nút dựng để cắt theo bản này." : "Sửa kịch bản rồi bấm nút dựng, LisCine sẽ cắt theo đúng bản đã sửa."}</p>${s.edited ? '<button type="button" class="btn wide" id="scriptReset">Để AI viết lại từ đầu</button>' : ""}</section>`;
    const save = beats => { api.checkpoint(); state.auto = { ...state.auto, script: { ...s, beats, edited: true } }; api.markDirty(); renderScript(); };
    for (const part of box.querySelectorAll(".part")) {
      const i = Number(part.dataset.i);
      part.querySelector("input").addEventListener("change", e => { const name = e.target.value.trim() || s.beats[i].name; if (s.beats.some((b, k) => k !== i && b.name === name)) { toast("Đã có phần trùng tên."); e.target.value = s.beats[i].name; return; } const told = s.told?.map(t => t.name === s.beats[i].name ? { ...t, name } : t); s.told = told; save(s.beats.map((b, k) => k === i ? { ...b, name } : b)); });
      for (const b of part.querySelectorAll("[data-at]")) b.addEventListener("click", () => { api.stopPlayback(); api.setPlayhead(Number(b.dataset.at) + 0.02); });
      for (const b of part.querySelectorAll("[data-do]")) b.addEventListener("click", () => { const l = s.beats.map(x => ({ ...x })), act = b.dataset.do; if (act === "drop") l.splice(i, 1); else if (act === "less" || act === "more") l[i].share = Math.max(0.04, l[i].share * (act === "more" ? 1.25 : 0.8)); else { const k = i + (act === "up" ? -1 : 1); [l[i], l[k]] = [l[k], l[i]]; } save(l); });
    }
    $("scriptReset")?.addEventListener("click", () => { api.checkpoint(); state.auto = { ...state.auto, script: null }; render(); toast("Lần dựng sau AI sẽ viết kịch bản mới."); });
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
  /* ---------- Theo kịch bản của người dùng ---------- */
  let follow = true;
  function scriptScenes() {
    const pre = state.pre;
    if (pre?.scenes?.length) return pre.scenes;
    return pre?.script?.trim() ? parseScript(pre.script).map((s, i) => ({ ...s, id: "s" + i })) : [];
  }
  const following = () => mode === "story" && follow ? scriptScenes() : [];
  const forMatch = () => footage().map(f => ({ id: f.id, name: f.name, labels: f.labels, moments: f.moments, duration: f.duration || 4, sceneId: f.sceneId }));
  function renderFollow() {
    const box = $("followBox"), list = mode === "story" ? scriptScenes() : [];
    box.hidden = !list.length;
    if (!list.length) { box.replaceChildren(); return; }
    const files = footage(), map = follow && files.length ? matchScript(list, forMatch()) : [], open = box.querySelector("details")?.open;
    box.innerHTML = `<label class="check"><input type="checkbox" id="autoFollow"${follow ? " checked" : ""}><span>Xếp video theo kịch bản (${list.length} cảnh)</span></label>${map.length ? `<details class="sub"${open ? " open" : ""}><summary>Xem và sửa thứ tự</summary><ol class="follow">${list.map((s, i) => `<li><b>${esc(s.title)}</b> ${esc([s.place, s.summary].filter(Boolean).join(": ").slice(0, 90))}${map[i].map(x => { const f = files.find(y => y.id === x.id), th = f.thumbs?.[f.thumbs.length >> 1]?.url; return `<div class="follow-file"><i${th ? ` style="background-image:url(${th})"` : ""}></i><span><small>${esc(f.name)}</small><small>${esc(x.why)}</small></span><select data-file="${f.id}" aria-label="Cảnh của ${esc(f.name)}">${optionList(Object.fromEntries(list.map((y, k) => [y.id, y.title || "Cảnh " + (k + 1)])), s.id)}</select></div>`; }).join("") || '<p class="hint">Chưa có video</p>'}</li>`).join("")}</ol>${api.aiReady() ? "" : '<p class="hint">Chưa bật AI nên máy đoán theo tên file, ánh sáng, cỡ cảnh và thứ tự quay. Đặt tên file kiểu “canh 1” sẽ khớp chắc hơn.</p>'}</details>` : ""}`;
    $("autoFollow").addEventListener("change", e => { follow = e.target.checked; renderFollow(); });
    for (const x of box.querySelectorAll("select[data-file]")) x.addEventListener("change", () => { api.getFile(x.dataset.file).sceneId = x.value; api.markDirty(); renderFollow(); });
  }
  async function lookAt(files, say, bar, signal) {
    for (const [i, f] of files.entries()) {
      say(`Đang xem ${f.name} (${i + 1}/${files.length})…`);
      if (api.kindOf(f.type) === "image") { f.moments ||= [{ t: 0, score: 0.6, motion: 0 }]; f.thumbs ||= [{ t: 0, url: await imageThumb(api.getUrl(f)) }]; }
      else if ((f.seen || 0) < ($("autoHand").checked ? 9 : 8) || !f.moments?.length || !f.thumbs?.length) Object.assign(f, await analyzeFootage(api.getUrl(f), { blob: f.blob, duration: f.duration, signal, progress: p => bar(0.4 + 0.35 * (i + p) / files.length) }));
    }
  }
  /* Bàn tay nâng món đồ là hình đáng giá nhất của phim đồ vật. Không tải được bộ tìm tay thì vẫn dựng như thường. */
  async function lookHands(files, say, bar, signal) {
    const list = files.filter(f => api.kindOf(f.type) === "video" && !f.holds);
    if (!list.length) return;
    say("Đang tìm cảnh có bàn tay cầm món đồ…");
    const finder = await handFinder();
    if (!finder) return;
    /* Máy yếu thì tìm tối đa 90 giây, nên xem trước những clip có nhiều màu da; clip chưa kịp xem để lần dựng sau. */
    const skin = new Map(); for (const f of list) skin.set(f, await skinOf(f.thumbs)); list.sort((a, b) => skin.get(b) - skin.get(a));
    const stop = performance.now() + 90000;
    for (const [i, f] of list.entries()) if (performance.now() < stop) try { f.holds = await findHands(api.getUrl(f), finder, signal, p => bar((i + p) / list.length)); } catch (e) { if (e instanceof Cancelled || signal.aborted) throw e; }
  }
  /* Tiếng động điểm nhấn: nhỏ hơn nhạc 6 đến 10 dB, chỉ ở câu mở và hai chỗ sang chặng. */
  const ACCENT = 0.22;
  const accentsOf = (plan, texts, calm) => [...(texts.some(x => x.start < 0.3) ? [{ kind: calm ? "shimmer" : "pop", at: 0.04 }] : []), ...plan.filter((s, i) => i && s.transition && s.transition !== "none").slice(0, 2).map(s => ({ kind: "whoosh", at: Math.max(0, s.start - 0.28) }))];
  /* Thêm tiếng động nhẹ vào bản dựng đang có. */
  async function addAccents() {
    const plan = sceneClips().map(c => ({ start: c.start, transition: c.transition })), length = plan.length ? sceneClips().at(-1).start + sceneClips().at(-1).duration : 0, calm = !isEnergetic(genreOf() || state.auto?.guess || "short");
    let list = accentsOf(plan, state.clips.filter(c => c.kind === "text"), calm);
    if (!list.length && plan[1]) list = [{ kind: "whoosh", at: Math.max(0, plan[1].start - 0.28) }];
    const lane = api.sfxTrack(); lane.hidden = lane.muted = false;
    for (const x of list) { const c = api.sfxClip(x.kind, await api.sfxFile(x.kind, ACCENT), x.at); c.duration = c.sourceOut = Math.min(c.duration, length - x.at); if (c.duration > 0.05) state.clips.push(c); }
  }
  /* Gemini xem hai khung của mỗi clip để gắn thẻ, soi logo bị cắt và gợi ba câu mở. Đã gắn rồi thì dùng lại. */
  async function tagFiles(files, say, signal) {
    const name = $("projectName").value.trim(), key = name + "|" + (state.viral?.brand || "");
    if (files.every(f => f.ai) && state.auto?.hookKey === key) return state.auto.hooks;
    say("Gemini đang xem từng cảnh để chọn câu mở…");
    const items = files.slice(0, 40).flatMap((f, i) => { const l = f.thumbs || [], at = l.length > 2 ? [Math.floor(l.length * 0.3), Math.floor(l.length * 0.7)] : [0]; return at.filter(k => l[k]).map((k, n) => ({ label: `${i + 1}.${n + 1}`, url: l[k].url })); }), pre = state.pre;
    const r = await tagShots({ sheets: await contactSheets(items), count: Math.min(40, files.length), project: name, brand: state.viral?.brand || "", script: pre?.script || pre?.brief || "", signal });
    r.tags.forEach((t, i) => { files[i].ai = t; });
    state.auto = { beat: null, ...(state.auto || {}), hookKey: key };
    return r.hooks;
  }
  async function askAi(learned, scenes, files, slotCount, bpm, signal, options) {
    const pre = state.pre, idea = pre ? [{ marketing: "video quảng cáo", mv: "MV ca nhạc", film: "phim ngắn" }[pre.type], pre.brief].filter(Boolean).join(": ") : "", note = [$("autoNote").value.trim(), idea, options.lines.length ? "Chữ người dùng sẽ hiện: " + options.lines.join(" / ") : ""].filter(Boolean).join(". ").slice(0, 700);
    options.examples = brain.examples(options.genre);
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
  const median = l => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
  /* Clip ngắn hơn ô thì cắt ở nửa phách gần nhất còn đủ hình. */
  const fitGrid = (want, have, bpm) => { if (have >= want - 1e-6) return want; const half = bpm ? 30 / bpm : 0; return half && have >= half ? Math.floor(have / half + 1e-6) * half : have; };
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

  /* Đường cảm xúc của bản dựng: năng lượng kịch bản muốn, cộng sức hút thật của hình. Nhạc dâng và lắng theo đường này. */
  const feelOf = (plan, scenes) => plan.map(s => ({ t: Math.round((s.start + s.duration / 2) * 100) / 100, e: Math.round(Math.min(1, 0.6 * (scenes[s.slot]?.energy ?? 0.5) + 0.4 * Math.min(1, (s.see?.top?.wow ?? 0.4) * 1.5)) * 100) / 100 }));
  const sceneClips = () => state.clips.filter(c => c.trackId === api.mainTrack()?.id && api.isVisual(c)).sort((a, b) => a.start - b.start);
  const backing = () => state.clips.find(c => c.kind === "audio" && !c.sfx && !c.split && !c.vo && api.getFile(c.fileId));
  async function build(say, bar, signal, draft = false, held = null) {
    brain.harvest();
    /* Phần Nhạc đang tắt: giữ bài đang có và cắt hình theo chính bài đó. */
    const heldSong = held ? { fileId: held.id } : !parts.music && backing(); let music = held ? "mine" : parts.music ? $("autoMusic").value : heldSong ? "mine" : "none", song = heldSong ? api.getFile(heldSong.fileId) : mySong(), bare = false;
    const plot = following(), files = footage(), onBeat = $("autoBeat").checked;
    const form = modeOf(state.format), short = state.format === "short", story = mode === "story", trim = $("autoTrim").checked, lines = !parts.text || $("autoText").value === "none" ? [] : $("autoLines").value.split("\n").map(x => x.trim()).filter(Boolean);
    if (!story && !sampleFile() && !learnedOf()) throw new Error("Bạn chưa chọn video dựng mẫu ở cột bên trái, hoặc chuyển sang “Cắt điện ảnh cảm xúc”.");
    if (!files.length) throw new Error("Bạn chưa thêm file quay gốc ở cột bên trái.");
    /* Chưa chọn bài: lấy trong kho theo mood hợp thể loại. Kho trống thì vẫn dựng hình, không tự chèn nhạc tạo bằng code. */
    if (music === "mine" && !song) { song = await api.library.suggest(genreOf() || state.auto?.guess || ""); if (song) state.auto = { beat: null, ...(state.auto || {}), songId: song.id }; else { music = "none"; bare = true; } }
    if (music === "sample" && !sampleFile()) throw new Error("Hãy chọn lại video mẫu để lấy tiếng.");
    const learned = story ? null : await learn(say, bar, signal);
    let scenes = story ? [] : splitLongTake(learned).map(s => ({ ...s }));
    await lookAt(files, say, bar, signal);
    const heard = learned && learned.beat.confidence > 0.12 && learned.beat.bpm;
    const clean = f => { const stars = (f.keys || []).filter(k => k.star); return applyMarks(f.moments.map(({ bad, ...m }) => ({ ...m, ...(bad && { bad }) })), f.marks).map(({ bad, ...m }) => ({ ...m, ...((trim || bad === "bạn chọn bỏ") && bad && { bad }), ...(stars.some(k => Math.abs(k.t - m.t) < 0.3) && { star: true }) })); }, report = wasteReport(files);
    const hand = $("autoHand").checked && handShare(files) > 0.35;
    /* Slow motion: mọi bước chọn cảnh làm trên thời gian phim, xong mới đổi về giây của file. */
    const wantSlow = parts.speed ? $("autoSpeed").value : "", slowed = story && !plot.length && (wantSlow === "slow" || wantSlow === "auto" && SLOW_GENRES.has(genreOf()) && median(files.map(f => f.fps || 0).filter(Boolean)) >= 48), rates = new Map(files.map(f => [f.id, slowed && api.kindOf(f.type) === "video" ? slowRate(f.fps) : 1])), rateOf = id => rates.get(id) || 1, object = story && OBJECT_GENRES.has(genreOf());
    if (object && !draft) await lookHands(files, say, bar, signal);
    const raw = files.map(f => { let x = { id: f.id, duration: f.duration || 10, marks: f.marks, moments: clean(f) }; if (object) x = subject(x, f.holds); x = stretch(x, rateOf(f.id)); return hand && trim ? markHand(x) : x; });
    let usable = describe(raw), found = null;
    const wishLength = Number($("autoLength").value), typeTarget = story ? wishLength || recipeOf()?.seconds || styleOf(genreOf() || "vlog").target : scenes.reduce((s, x) => s + x.duration, 0);
    const sift = () => { if (!trim) return; const seenAll = describe(usable); found = honour(bestParts(seenAll, { need: typeTarget * 1.3 }), seenAll); usable = keepBest(seenAll, found); };
    sift();
    const recipe = story ? recipeOf() : null, pace = Number($("autoPace").value), taught = brain.know(genreOf() || state.auto?.guess || ""), breath = (pace ? pace / 1.4 : Math.min(1.25, Math.max(0.9, breathOf(usable) / 1.25))) * (pace ? 1 : taught.tempo) * (slowed ? 0.72 : hand ? HAND_BREATH : 1);
    /* Viết kịch bản trước: thể loại, 5 phần, mỗi phần cần cảnh gì, rồi mới đi tìm hình. */
    say("AI đang viết kịch bản từ file quay…");
    const kept = plot.length && !state.auto?.script?.beats?.some(b => b.sid) ? null : state.auto?.script, matched = plot.length ? matchScript(plot, forMatch()) : null;
    const script = story ? writeScript(usable, { genre: genreOf(), type: state.auto?.type || state.pre?.type || "", custom: kept?.edited && (!genreOf() || kept.genre === genreOf()) ? kept.beats : plot.length ? beatsFrom(plot) : short ? VIRAL : form?.beats || null }) : null, genre = script?.genre || genreOf() || "", style = styleOf(genre || "short"), look = recipe || (form ? { ...style, shot: form.shot } : style), viral = short && story && !plot.length && !kept?.edited;
    if (kept?.edited && script && !genreOf()) script.genre = kept.genre;
    const type = story ? recipe?.type || style.type : typeOf(), energetic = story ? recipe ? !["cinematic", "chill"].includes(recipe.mood) : isEnergetic(genre) : true, calm = story && !energetic;
    if (story && smart && !recipe) {
      /* Tư liệu đã nhiều cú lia đẹp thì bớt hiệu ứng; quay ít khung mỗi giây thì bớt làm chậm. */
      const s = script.survey, slow = median(files.map(f => f.fps || 0).filter(Boolean)) >= 45;
      setBars({ rate: style.rate * (s.groups.length > 2 ? 1 : 0.6), vfx: style.vfx * (1.1 - 0.7 * Math.min(1, s.move * 1.6)), ramp: style.ramp * (slow ? 1 : 0.7), sfx: style.sfx });
    }
    let bpm = recipe ? recipe.bpm : story ? (GENRES[genre].bpm[0] + GENRES[genre].bpm[1]) / 2 : heard || paceBpm(scenes), offset = 0;
    /* Nhạc tự tạo: thể loại quyết định khoảng nhịp, nhát cắt đặt theo đúng nhịp đó. */
    const wishSong = api.songs.conf(), tune = GENRES[wishSong.genre] ? wishSong.genre : genre || genreOfMood(guessMood(scenes, bpm), type);
    const tuneSeed = 1 + Math.floor(Math.random() * 900), tuneStyle = GENRES[tune].styles.includes(wishSong.style) ? wishSong.style : pickStyle(tune, GENRES[tune].styles, tuneSeed);
    if (music === "make" && (story || !heard)) { const [lo, hi] = SCORES[tuneStyle]?.tempo || GENRES[tune].bpm; bpm = Math.round(Math.max(lo, Math.min(hi, bpm))); }
    if (music === "mine") { say("Đang nghe nhạc của bạn…"); await api.library.hear(song); if (signal.aborted) throw new Cancelled(); bpm = song.beat.bpm; offset = song.beat.phase; }
    if (music === "sample") { const b = learned?.beat || await beatOf(sampleFile().blob); bpm = b.confidence > 0.12 ? b.bpm : 0; offset = bpm ? b.phase : 0; }
    const grid = onBeat && music !== "none" ? bpm : 0;
    /* Mỗi phần chỉ lấy clip đã ghép cho cảnh kịch bản đó. Có AI thì AI nhìn hình rồi tự chọn, trừ clip bạn đã chỉ định. */
    const lay = (...a) => { const slots = viral ? viralSlots(a[1], Math.max(0.8, Math.min(1.25, a[2].breath))) : layOut(a[0], a[1], { ...a[2], gentle: slowed }); if (matched) for (const s of slots) { const i = plot.findIndex(p => p.id === script.beats[s.beat]?.sid), l = (matched[i] || []).filter(x => !api.aiReady() || x.why === "bạn chọn"); if (l.length) s.only = new Set(l.map(x => x.id)); } return slots; };
    let limit = Math.min(plot.length ? 180 : 90, usable.reduce((s, f) => s + goodSeconds(f), 0));
    const map = music === "mine" ? song.beat.map : null;
    if (music === "mine") limit = Math.min(limit, song.duration - offset);
    if (music === "sample") limit = Math.min(limit, sampleFile().duration - offset);
    if (story) {
      const told = plot.length && plot.reduce((n, s) => n + (s.seconds || 3), 0), target = Math.max(3, Math.min(limit, wishLength || told || Math.min(look.seconds || style.target, limit * (recipe ? 0.9 : 0.75)))), shot = look.shot || style.shot;
      if (map && onBeat && !plot.length) {
        /* Có nhạc riêng: chọn đoạn nhạc có cao trào rồi để câu nhạc quyết định chỗ cắt, kịch bản trải theo bài. */
        const from = songStart(map, target), five = Array.from({ length: 5 }, (_, i) => { let sum = 0; return script.beats.find(b => (sum += b.share) > (i + 0.5) / 5) || script.beats.at(-1); });
        const here = localMap(map, from, target);
        offset = Math.max(0, here.phase + from * here.period);
        bpm = 60 / here.period;
        scenes = musicScenes({ map: here, from, seconds: target, shot, arc: five.map(b => b.energy), roles: five.map(b => b.name), want: five.map(b => b.want), breath }).map(({ transition, fx, ...s }) => s);
        /* Điểm cắt nằm trên phách, còn điểm hết phim thì đúng thời lượng đã chọn; nhạc tắt dần ở đó. */
        const rest = target - scenes.reduce((n, x) => n + x.duration, 0);
        if (rest > 0 && rest < here.period * 1.01 && offset + target <= song.duration) scenes.at(-1).duration += rest;
      } else scenes = lay(script, target, { breath, shot });
      limit = target + 0.01;
    }
    const count = story ? scenes.length : slotDurations(shapeScenes(scenes, cfg), { bpm: grid, limit }).length;
    let seen = null, warning = slowed && median(files.map(f => f.fps || 0)) < 48 ? "File quay ít hình mỗi giây nên slow motion chỉ chậm vừa. Quay 60 hình mỗi giây sẽ mượt hơn." : "";
    if (api.aiReady()) {
      say("AI đang hiểu nội dung video của bạn…");
      bar(0.8);
      try { seen = await askAi(learned, scenes, files, count, heard || 0, signal, { type, genre, ...(story && { recipe: `${rulesText(activeRules())} ${GENRES[genre].name}. ${GENRES[genre].cut}. ${recipe ? recipe.name + ". " + recipe.summary : ""} Các phần: ${script.beats.map(b => `${b.name} (${b.idea})`).join(" → ")}.` }), wantText: parts.text && $("autoText").value === "auto" && !lines.length, lines, ramp: cfg.ramp > 0, sfx: AUTO.sfx && cfg.sfx > 0 }); }
      catch (e) { if (!(e instanceof AiError)) throw e; warning = (warning && warning + " ") + e.message + ". Đã dựng bằng phân tích trên máy, chưa có AI."; }
      if (signal.aborted) throw new Cancelled();
      if (slowed && seen) { for (const h of seen.order || []) if (h) h.t /= rateOf(h.fileId); for (const x of seen.feelings || []) x.t /= rateOf(x.fileId); ai = null; }
      if (!story) seen?.transitions.forEach((type, i) => { if (scenes[i] && scenes[i].transition === "none") scenes[i].transition = type; });
      if (story && seen) for (const b of script.beats) { const p = seen.story.parts.find(p => p.name === b.name); if (p) b.idea = p.idea; }
      if (seen) scenes.forEach((s, i) => { if (!story) s.fx = seen.effects.get(i) || s.fx || "none"; if (seen.ramps[i]) s.ramp = seen.ramps[i] === "none" ? "off" : seen.ramps[i]; s.sfx = seen.sounds[i]; });
      /* AI chấm cảm xúc từng khung: khung lân cận nhận điểm theo, khung thừa bị loại. */
      if (seen?.feelings.length) for (const f of usable) {
        const marks = seen.feelings.filter(x => x.fileId === f.id);
        if (marks.length) f.moments = f.moments.map(m => { const x = marks.reduce((a, b) => Math.abs(b.t - m.t) < Math.abs(a.t - m.t) ? b : a); return { ...m, feel: 0.75 * x.feel + 0.25 * m.score, ...(!x.keep && trim && { bad: m.bad || "AI thấy thừa" }) }; });
      }
      seen?.labels.forEach((labels, id) => { const f = state.files.find(x => x.id === id); if (f) f.labels = labels; });
    }
    if (seen?.feelings.length) { const fresh = new Map(raw.map(f => [f.id, f])); usable = usable.map(f => ({ ...f, moments: f.moments.map((m, i) => { const b = fresh.get(f.id).moments[i].bad; const { bad, ...rest } = m; return bad === "AI thấy thừa" ? m : b ? { ...rest, bad: b } : rest; }) })); sift(); }
    usable = describe(usable);
    let tags = null, ranked = [], hooks = state.auto?.hooks || [];
    if (short) {
      if (api.aiReady()) try { hooks = (await tagFiles(files, say, signal)) || hooks; } catch (e) { if (!(e instanceof AiError)) throw e; warning ||= e.message + ". Đã gắn thẻ cảnh bằng cách đo trên máy."; }
      tags = new Map(files.map(f => [f.id, shotTags({ ...f, moments: usable.find(u => u.id === f.id).moments }, { ai: f.ai })]));
      for (const f of files) f.tags = tags.get(f.id);
      ranked = rankHooks(usable.map(u => ({ ...u, still: api.kindOf(files.find(f => f.id === u.id).type) === "image" })), id => tags.get(id));
      if (!ranked.length) warning ||= "Chưa có cảnh nào đủ sáng, nét để mở đầu. Nên quay thêm một cảnh sáng.";
    }
    const hook = ranked[0] ? { ...ranked[0], kind: "" } : trim && found ? hookOf(usable, found) : null;
    remember(files, found?.map(f => ({ ...f, parts: f.parts.map(p => ({ ...p, from: p.from * rateOf(f.id), to: p.to * rateOf(f.id) })) })), hook && { ...hook, t: hook.t * rateOf(hook.fileId) });
    for (const f of files) { const u = usable.find(x => x.id === f.id); f.keys = keyMoments(u).map(({ t: at, kind, wow }) => ({ t: at * rateOf(f.id), kind, wow })).map(({ t, kind, wow }) => ({ t, kind, wow: Math.round(wow * 100) / 100, ...(f.keys?.some(k => k.star && Math.abs(k.t - t) < 0.3) && { star: true }) })); }
    say(story ? "Đang tìm hình cho từng phần kịch bản…" : "Đang tìm cảnh giống video mẫu…");
    const noted = learned && { ...learned, scenes: learned.scenes.length > 1 ? scenes.map((s, i) => ({ ...learned.scenes[i], transition: s.transition, fx: s.fx })) : learned.scenes };
    const pinned = new Map(state.clips.filter(c => c.pinned && c.slot !== undefined && api.isVisual(c)).map(c => [c.slot, c])), cutId = recipe ? recipe.cut || recipe.id : style.cut, cutting = cutStyle(cutId) || cutStyle("gaze"), base = recipe ? cutting.cuts : weightsOf(genre || "short"), weights = hand ? handWeights(base) : base, transition = $("autoTransition").value;
    if (story) scenes.forEach((s, i) => { if (seen?.factors[i] && !map) s.duration *= seen.factors[i]; });
    else {
      scenes = shapeScenes(scenes, { ...cfg, transition });
      const fixed = slotDurations(scenes, { bpm: grid, factors: seen?.factors, limit });
      scenes = scenes.slice(0, fixed.length).map((s, i) => ({ ...s, duration: fixed[i], role: s.role || "p" + Math.floor(i / fixed.length * 5), energy: s.energy ?? s.motion ?? 0.5, like: { cam: s.cam, size: s.size }, ...(cfg.ramp && parts.speed && $("autoSpeed").value === "auto" ? {} : { ramp: "off" }) }));
    }
    /* Cảnh đã khóa ở ô nằm ngoài bản mới thì nối vào cuối. */
    for (const [slot, c] of pinned) if (slot >= scenes.length) { pinned.delete(slot); pinned.set(scenes.length, c); scenes.push({ ...scenes.at(-1), duration: c.duration, transition: story ? undefined : "none" }); }
    if (story && !files.length) throw new Error("File quay quá ngắn để dựng.");
    /* Dựng thử nhiều bản: đổi nhịp, đổi độ bám trình tự quay, đổi cách mở đầu; giám khảo chấm từng bản rồi giữ bản cao điểm nhất. */
    say(story ? "Đang dựng thử nhiều bản và chấm điểm…" : "Đang đặt từng nhát cắt…");
    const rules = activeRules(), lasts = new Map(files.map(f => [f.id, api.kindOf(f.type) === "image" ? 1e9 : (f.duration || 0) / rateOf(f.id)])), live = music === "none", rounds = state.auto?.rounds || 0, fixed = !story || !!seen || map && onBeat && !plot.length || pinned.size > 0, steady = !story || map && onBeat && !plot.length, tries = !story ? 1 : fixed ? 10 : 18, cache = new Map(), total = Math.min(limit, scenes.reduce((n, x) => n + x.duration, 0)), wows = usable.flatMap(f => f.moments.filter(m => !m.bad).map(m => m.wow ?? m.score)).sort((a, b) => a - b), shot = look.shot || style.shot, refused = state.auto?.refused || [], fpsOf = id => files.find(f => f.id === id)?.fps || 0, how = recipe ? { ...style, soft: recipe.soft.length ? recipe.soft : style.soft } : style, bend = parts.speed && !slowed && $("autoSpeed").value === "auto", amounts = { ...cfg, ...(!AUTO.transition && { rate: 0 }), ...(!bend && { ramp: 0 }), ...(!parts.fx && { vfx: 0 }) };
    let win = null, first = null;
    for (let k = 0; k < tries; k++) {
      const slots = fixed || !k ? scenes : lay(script, total, { breath: breath * [1, 0.86, 1.16][k % 3], shot }), picks = cast(usable, slots, { tell: (viral ? 0.05 : story ? style.tell : 0.15) * (k % 2 ? 0.4 : 1), weights, hints: seen?.order || [], pinned, hook: viral ? ranked[Math.floor(k / 6) % Math.min(3, ranked.length || 1)] || null : story && energetic && k % 4 !== 3 ? hook : null, hookPower: viral ? 1.6 : 0.45, openLight: viral ? 45 / 255 : 0, loop: viral && state.viral?.loop ? loopFit : null, energetic, seed: story ? rounds * 20 + k : 0, taste: taught.taste, gentle: slowed, cache });
      if (!picks.length) continue;
      const liftAt = slots.findIndex(s => s.lift), marks = { energyOf: s => slots[s.slot].energy ?? 0.5, wantOf: s => slots[s.slot].want, best: wows[Math.floor(wows.length * 0.95)] || 0.6, patience: Math.sqrt(shot[0] * shot[1]) * 1.15, energetic, cuts: weights, weights: taught.crit, rules, durations: lasts, heard: live }, score = plan => judge(plan, marks), arc = plan => slowed && object ? arcOf(plan) * (viral ? 0.5 : 1) : 0, rough = (p, l) => { let at = 0; return p.map((x, i) => { const s = { slot: x.slot, start: at, duration: l[i], see: x.v || null, role: slots[x.slot].role, fileId: x.pin?.fileId ?? x.f.id }; at += l[i]; return s; }); };
      let lengths = steady ? picks.map(p => p.pin ? p.pin.duration : fitGrid(slots[p.slot].duration, p.f.duration, grid)) : timeShots(picks, slots, { grid, target: total }), order = picks;
      if (story && k) { const done = polish(picks, lengths, (p, l) => { const r = rough(p, l); return score(r).total + arc(r); }, { step: steady ? 0 : grid ? 30 / grid : 0.25, low: viral ? 0.9 : Math.max(0.45, shot[0] * 0.7), swap: !seen && !plot.length && !viral }); order = done.picks; lengths = done.lengths; }
      const plan = direct(order, slots, lengths, { style: how, weights, amounts, energetic, fpsOf, liftSlot: liftAt }); keepPauses(plan, rules, marks.energyOf, lasts); const result = score(plan), value = result.total + arc(plan) - 0.12 * Math.max(0, ...refused.map(o => likeness(plan, o))) - (viral ? 0.035 * plan.filter((s, i) => i && s.see && plan[i - 1].see && s.see.size === plan[i - 1].see.size).length : 0) - (story && wishLength && !map ? 0.12 * Math.max(0, Math.abs(plan.at(-1).start + plan.at(-1).duration - total) - 0.45) : 0);
      first ??= result;
      if (!win || value > win.value) win = { value, plan, slots, result, liftAt };
    }
    if (!win) throw new Error("File quay quá ngắn để dựng.");
    if (win.result.law.blocked) warning = [warning, `Bộ luật “${rules.name}” chưa đạt: ${win.result.law.notes.find(x => x.cost >= 1)?.text}. Hãy thêm cảnh chèn khác rồi dựng lại.`].filter(Boolean).join(" ");
    scenes = win.slots;
    const plan = win.plan, liftSlot = win.liftAt, said = verdict(win.result, plan), marksheet = { total: Math.round(win.result.total * 1000) / 1000, parts: win.result.parts, curve: win.result.hold.curve, inner: win.result.inner, law: { id: rules.ruleset_id, name: rules.name, weights: rules.weights, jl: win.result.law.jl, notes: win.result.law.notes.map(({ rule, at, text, cost }) => ({ rule, at, text, cost })) }, tried: tries, gain: Math.max(0, win.result.total - first.total), good: said.good, poor: said.poor, weak: said.weak && { at: said.weak.at, pull: Math.round(said.weak.pull * 100) / 100 } };
    if (viral) { const calmer = !energetic; viralTurns(plan, calmer).forEach((t, i) => { const s = plan[i]; if (!s.pinned) { s.transition = s.duration > 0.9 ? t : "none"; delete s.turn; } }); }
    else if (!AUTO.transition) for (const s of plan) { if (!s.pinned) { s.transition = "none"; delete s.turn; } }
    else if (transition && story) for (const s of plan) if (s.transition !== "none" && !s.pinned) s.transition = transition;
    for (const s of plan) { const f = files.find(x => x.id === s.fileId), hint = seen?.order[s.slot]; s.reason = [hint?.fileId === s.fileId ? hint.reason : "", describeShot(s.see, f?.labels).toLowerCase(), s.turn && `${TRANSITIONS[s.transition].toLowerCase()} vì ${s.turn}`].filter(Boolean).join(". "); }
    let told = null;
    if (story) {
      const t = tellScript(script, plan, id => files.find(f => f.id === id)?.labels || []);
      told = { genre, logline: seen?.story.logline || t.logline, facts: t.facts, missing: t.missing, beats: script.beats, told: t.beats.map(b => ({ name: b.name, shots: b.shots.map(x => ({ ...x, kind: plan.find(p => p.start === x.at)?.transition })) })), edited: !!kept?.edited };
    }
    if (draft) {
      state.auto = { beat: null, ...(state.auto || {}), mode: "story", type, guess: genre, script: { ...told, edited: false, beats: script.beats } };
      if (kept?.edited) state.auto.script.edited = true;
      api.markDirty();
      render();
      document.querySelector('[data-pane="story"]').click();
      toast("Đã viết xong kịch bản. Xem, sửa rồi bấm nút dựng.");
      if (warning) api.notify(warning);
      return;
    }
    if (slowed) for (const s of plan) if (!s.pinned && rateOf(s.fileId) !== 1) { s.speed = rateOf(s.fileId); s.sourceIn *= s.speed; }
    /* Clip ngắn không bao giờ mở từ màn đen. */
    if (slowed && !short && plan.length > 2) for (const s of [plan[0], plan.at(-1)]) if (!s.pinned) s.fade = fadeKeys(s.duration, s === plan[0], s !== plan[0]);
    if ($("autoFine").checked) await fineCuts(plan, say, bar, signal);
    let tamed = null;
    if (hand) {
      /* Đo trên tư liệu gốc: đoạn bị đánh dấu thừa vẫn có số đo tay máy, nên biết chính xác chỗ cần né. */
      const t = tuneHand(plan.map(s => ({ ...s, sourceIn: s.sourceIn / (s.speed || 1) })), usable);
      t.plan.forEach((s, i) => { if (!plan[i].pinned) plan[i].sourceIn = s.sourceIn * (plan[i].speed || 1); });
      tamed = { skipped: usable.reduce((n, f) => n + f.moments.filter((m, i) => ["giật máy", "đang chỉnh khung"].includes(m.bad) && f.moments[i - 1]?.bad !== m.bad).length, 0), joined: t.joined, moved: t.moved };
    }
    const firm = parts.steady && (slowed || $("autoSpeed").value === "auto" || !parts.speed) ? await firmUp(plan, say, bar, signal) : 0;
    const length = plan.at(-1).start + plan.at(-1).duration;
    /* Tư liệu ít nên phim ngắn hơn dự tính: lấy lại đoạn nhạc cho vừa, để cao trào vẫn nằm trong phim. */
    if (music === "mine" && map && onBeat && story && !plot.length && length < limit * 0.9) { const from = songStart(map, length), here = localMap(map, from, length); offset = Math.max(0, here.phase + from * here.period); bpm = 60 / here.period; }
    let track = null;
    if (music === "make") {
      say("Đang tạo nhạc nền…");
      const high = plan.find(s => s.slot >= climaxOf(scenes)), take = await api.songs.produce({ genre: tune, style: tuneStyle, feel: feelOf(plan, scenes), duration: length, cuts: plan.slice(1).map(s => s.start), climax: high?.start || null, bpm, seed: tuneSeed }, signal);
      if (!take) throw new Cancelled();
      track = api.songs.entry(take);
    } else if (music === "mine") track = song;
    else if (music === "sample") track = sampleFile();
    if (signal.aborted) throw new Cancelled();
    /* Chữ: ưu tiên chữ người dùng nhập, không có thì dùng chữ AI viết. */
    const texts = !parts.text ? [] : lines.length ? spreadLines(lines, plan) : $("autoText").value !== "auto" ? [] : (seen?.texts || []).flatMap(x => { const from = plan.find(s => s.slot >= x.from), to = [...plan].reverse().find(s => s.slot <= x.to); return from && to ? [{ text: x.text, role: x.role, position: x.position, start: from.start, duration: to.start + to.duration - from.start }] : []; });
 if (short && parts.text && $("autoText").value !== "none") {
      /* Không để clip ngắn trắng chữ: thiếu câu mở hoặc lời kết thì lấy từ tên dự án, thương hiệu. */
      const idea = lines.length ? "" : state.viral?.title || hooks[0] || hookIdeas($("projectName").value, state.viral?.brand)[0];
      for (const x of texts) if (x.start < 0.3) Object.assign(x, { start: 0, role: "hook", duration: Math.max(1.8, Math.min(2.5, x.duration)) });
      if (idea && !texts.some(x => x.start < 0.1)) texts.unshift({ text: idea, role: "hook", start: 0, duration: Math.min(2.3, length * 0.3) });
      const d = Math.min(2.2, length * 0.2);
      if (!state.viral?.loop && !texts.some(x => x.role === "cta")) { for (const x of texts) if (x.start + x.duration > length - d) x.duration = length - d - x.start; texts.push({ text: api.ready.ctaText(), role: "cta", start: length - d, duration: d }); }
    }
    if (state.format === "long" && parts.text && state.viral?.person) { const first = texts.find(x => x.start < 1), at = first ? first.start + first.duration + 0.2 : 0.6; texts.push({ text: [state.viral.person, state.viral.info].filter(Boolean).join("\n"), role: "lower", start: at, duration: Math.min(5, length - at) }); }
    if (AUTO.sfx) say("Đang đặt tiếng động…");
    const climax = plan.findIndex(s => s.slot >= climaxOf(scenes)), effects = [];
    if (AUTO.sfx) for (const e of planSfx(plan, texts, { type: calm ? "film" : type, amount: cfg.sfx, climax, lengths: SFX_LENGTH })) if (e.at + 0.05 < length) effects.push([e, await api.sfxFile(e.kind, music === "none" ? 0.45 : 0.6)]);
    if (short && (music !== "none" || bare)) for (const x of accentsOf(plan, texts, !energetic)) if (x.at + 0.05 < length) effects.push([{ kind: x.kind, at: x.at }, await api.sfxFile(x.kind, ACCENT)]);
    const cuts = {}, dropped = (found || []).filter(f => f.dropped).map(f => `${files.find(x => x.id === f.id)?.name} (${f.dropped})`);
    for (const s of plan) if (s.cut) cuts[s.cut] = (cuts[s.cut] || 0) + 1;
    commit({ recipe, genre, script: told, report: { cuts, ...(dropped.length && { dropped }), ...(found && { kept: found.reduce((n, f) => n + rateOf(f.id) * f.parts.reduce((s, p) => s + p.to - p.from, 0), 0) }), ...(slowed && { slow: Math.min(...rates.values()) }), style: recipe ? recipe.name : story ? (genreOf() ? "" : "AI chọn: ") + genreName(genre) : "Theo video mẫu", ...(liftSlot >= 0 && { lift: plan.find(s => s.slot === liftSlot)?.start || 0 }), ...(recipe?.want && { missing: missingShots(recipe, usable) }), total: report.total, waste: usable.reduce((s, f) => s + (f.moments.length ? rateOf(f.id) * f.duration * f.moments.filter(m => m.bad).length / f.moments.length : 0), 0), why: wasteReport(usable).why, length, ramps: plan.filter(s => s.ramp).length, firm, ...(tamed && { hand: tamed }), sfx: effects.length }, judge: marksheet, feel: { points: feelOf(plan, scenes), climax: plan.find(s => s.slot >= climaxOf(scenes))?.start || null }, type, texts, effects, plan, pinned, seen, track, offset, length, learned: noted, scenes, split: live && rules.constraints.prefer_j_l_cuts ? soundEdits(plan, lasts) : [], muted: music !== "none", bpm: music === "none" ? 0 : bpm, hooks });
    if (recipe?.look && $("recipeColor").checked) { await api.grade.applyRecipe(recipe, say, bar, signal); api.markDirty(); api.renderAll(); api.syncReference(); }
    if (parts.speed && !slowed && $("autoSpeed").value !== "auto") { await quietly(async () => { await respeed(sceneClips(), $("autoSpeed").value); if (parts.steady) await resteady(sceneClips(), say, bar, signal); }); api.refresh(); }
    if (short && !parts.color) { await quietly(() => api.grade.autoLayer("balance", say, bar, signal)); api.markDirty(); api.renderAll(); }
    if (parts.color && !(recipe?.look && $("recipeColor").checked)) { await quietly(() => api.grade.autoLayer(toneNow(), say, bar, signal)); api.markDirty(); api.renderAll(); api.syncReference(); }
    if (music === "mine" && map && onBeat) {
      /* Kiểm lại trên timeline thật: nhát nào lệch phách quá 80 phần nghìn giây thì hít vào. */
      const now = backing(), late = now ? offBeat(sceneClips().slice(1).map(c => c.start), map, now.sourceIn - now.start) : [];
      if (late.some(d => d > SNAP)) { await fitCore(now, say, bar, signal); api.recalcDuration(); }
    }
    if (bare) warning = [warning, "Phim chưa có nhạc nền. Thêm file MP3 vào Kho nhạc ở mục Nhạc rồi dựng lại, hoặc xuất rồi gắn nhạc trong TikTok."].filter(Boolean).join(" ");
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
      const span = s => s.duration * (s.speed || 1) * curveMean(s.ramp || null);
      let seen = null;
      try { seen = await closeLook(api.getUrl(f), list.flatMap(([s]) => [s.sourceIn, s.sourceIn + span(s)]), signal, () => bar(++done / total)); } catch (e) { if (e instanceof Cancelled) throw e; continue; }
      list.forEach(([s, i], k) => {
        const d = pickFine(seen[k * 2], seen[k * 2 + 1], s.cut || "plain", plan[i + 1]?.cut || "breath"), from = Math.max(0, Math.min((f.duration || 0) - span(s), s.sourceIn + d));
        /* Sát mép đoạn tối thì lùi vào thêm hai khung, để không lóe một khung đen ở nhát cắt. */
        const edge = f.moments?.some(m => m.bad === "quá tối" && m.t > from - 0.25 && m.t <= from) ? 0.08 : 0;
        if (from >= 0) s.sourceIn = Math.max(0, Math.min((f.duration || 0) - span(s), from + edge));
      });
    }
  }
  /* Chỉ ổn định cảnh có rung thật. Cảnh vốn vững thì giữ nguyên khung, không cắt vô ích. */
  async function firmUp(plan, say, bar, signal) {
    const list = plan.filter(s => !s.pinned && s.see && api.kindOf(state.files.find(f => f.id === s.fileId)?.type || "") === "video" && s.see.cam !== "whip" && (s.see.steady < 0.86 || ["hand", "shake"].includes(s.see.cam)));
    let n = 0;
    for (const [i, s] of list.entries()) {
      say(`Đang ổn định hình cảnh ${i + 1}/${list.length}…`);
      const span = s.duration * (s.speed || 1) * curveMean(s.ramp || null);
      try {
        const made = await stabilizeClip({ fileId: s.fileId, sourceIn: s.sourceIn }, state.files.find(f => f.id === s.fileId), span, $("autoHand").checked && !(s.speed < 1) ? handLevel(s.see) : "mid", { signal, tick: p => bar((i + p) / list.length) });
        if (made && made.before > 0.1 && made.after < made.before * 0.7) { s.stab = made; n++; }
      } catch (e) { if (signal.aborted) throw new Cancelled(); if (/chưa ổn định được/.test(e.message)) return n; }
    }
    return n;
  }
  function textClips(texts, length, trackId, kind) {
    const out = [];
    let free = 0;
    for (const x of [...texts].sort((p, q) => p.start - q.start)) {
      const start = Math.max(free, x.start), dur = Math.min(x.start + x.duration, length) - start;
      if (dur < 0.3) continue;
      out.push({ id: api.uid(), fileId: null, name: "Chữ", kind: "text", trackId, start, duration: dur, sourceIn: 0, sourceOut: dur, auto: true, ...textStyle(kind, x.role, x.text), role: x.role, ...(state.format === "short" && x.role === "hook" && { position: "top" }), ...(x.position && x.role === "info" && { position: x.position }) });
      free = start + dur;
    }
    return out;
  }

  /* ---------- Làm lại từng phần trên bản dựng đang có ---------- */
  const toneNow = () => $("autoTone").value || (state.look || sampleFile() ? "look" : OBJECT_GENRES.has(genreOf()) ? "warm" : { film: "cold", mv: "teal" }[typeOf()] || "warm");
  /* Gộp mọi thay đổi bên trong thành một bước hoàn tác; lỗi giữa chừng thì trả lại như cũ. */
  async function quietly(work) { const kept = [...state.history]; try { return await work(); } finally { state.history = kept; } }
  async function once(work) { const before = api.snap(), kept = [...state.history]; try { await work(); } catch (e) { api.restore(before); state.history = kept; throw e; } state.history = kept; api.checkpoint(before); }
  const seeing = clips => { const files = new Map(describe(footage().filter(f => f.moments?.length).map(f => ({ id: f.id, duration: f.duration || 4, moments: f.moments, marks: f.marks }))).map(f => [f.id, f])); return c => { const f = files.get(c.fileId); return f ? lookAtShot(f, c.sourceIn, c.duration * meanRate(c)) : null; }; };
  function respeed(clips, how) {
    const see = seeing(clips), music = !!backing(), lively = mode !== "story" || isEnergetic(genreOf() || state.auto?.guess || "short"), told = [];
    for (const c of clips) {
      if (c.kind !== "video" || c.pinned) continue;
      const f = api.getFile(c.fileId), v = see(c), had = !!c.stab, pick = speedFor(how, v, { duration: c.duration, fps: f.fps || 0, room: (f.duration || c.duration) / c.duration, heard: how === "auto" && !c.muted && !music, amount: cfg.ramp || 60, energetic: lively });
      api.setRamp(c, null);
      api.setSpeed(c, pick.speed);
      if (pick.ramp) api.setRamp(c, pick.ramp, pick.focus ?? null);
      if (had && api.speedOut(c)) { const { level } = c.stab; delete c.stab; c.restab = level; }
      told.push(pick.why);
    }
    return told;
  }
  /* Chỉ ổn định cảnh rung thật, và cảnh vừa đổi tốc độ nên cần đo lại. */
  async function resteady(clips, say, bar, signal, only = false) {
    const see = seeing(clips), list = clips.filter(c => c.kind === "video" && !c.pinned && (c.restab || !only && !c.stab)), plan = list.map(c => ({ c, fileId: c.fileId, sourceIn: c.sourceIn, duration: c.duration * meanRate(c), see: c.restab ? { ...see(c), steady: 0, cam: "hand" } : see(c) }));
    const n = await firmUp(plan, say, bar, signal);
    for (const s of plan) { delete s.c.restab; if (s.stab) s.c.stab = s.stab; }
    return n;
  }
  async function remusic(clips, say, signal, wish = {}) {
    const pick = wish.pick || $("autoMusic").value, length = api.contentEnd() && clips.at(-1).start + clips.at(-1).duration, old = state.clips.filter(c => c.kind === "audio" && !c.sfx && !c.vo), track = state.tracks.find(t => t.kind === "audio" && !["s1", "o1"].includes(t.id));
    let file = null, from = 0, beat = null;
    if (pick === "make") {
      say("Đang viết bài nhạc khác…");
      const conf = api.songs.conf(), genre = GENRES[conf.genre] ? conf.genre : genreOf() || state.auto?.guess || "film", seed = 1 + Math.floor(Math.random() * 900), style = GENRES[genre].styles.includes(conf.style) ? conf.style : pickStyle(genre, GENRES[genre].styles, seed), [lo, hi] = SCORES[style]?.tempo || GENRES[genre].bpm, now = { slow: lo, mid: (lo + hi) / 2, fast: hi }[wish.pace] || state.auto?.beat?.bpm || (lo + hi) / 2, take = await api.songs.produce({ genre, style, feel: state.auto?.feel?.points || [], duration: length, cuts: clips.slice(1).map(c => c.start), climax: state.auto?.report?.lift || state.auto?.feel?.climax || null, bpm: Math.round(Math.max(lo, Math.min(hi, now))), seed }, signal);
      if (!take) throw new Cancelled();
      file = api.songs.entry(take);
      state.files.push(file);
      beat = { bpm: take.song.bpm, offset: 0 };
    } else if (pick === "mine") { file = mySong(); if (!file) throw new Error("Bạn chưa chọn tệp nhạc."); say("Đang nghe nhạc của bạn…"); await api.library.hear(file); from = file.duration > length + 1 ? file.beat.map ? Math.max(0, Math.min(file.duration - length, timeAt(file.beat.map, songStart(file.beat.map, length)))) : file.beat.phase : 0; beat = { bpm: file.beat.bpm, offset: file.beat.bpm ? (file.beat.phase - from) % (60 / file.beat.bpm) : 0 }; }
    else if (pick === "sample") { file = sampleFile(); if (!file) throw new Error("Hãy chọn lại video mẫu để lấy tiếng."); }
    state.clips = state.clips.filter(c => !old.includes(c));
    for (const c of clips) if (c.kind === "video") { c.muted = !!file; if (!file) delete c.volume; }
    if (file) { const duration = Math.min(length, file.duration - from); track.hidden = track.muted = false; state.clips.push({ id: api.uid(), fileId: file.id, name: file.name, trackId: track.id, start: 0, duration, sourceIn: from, sourceOut: from + duration, kind: "audio", ...(pick === "mine" && { fadeOut: FADE }) }); }
    if (beat) state.auto = { ...(state.auto || {}), beat };
  }
  /* Lớp màu, lớp hiệu ứng mở thêm mà nay trống thì gỡ khỏi dòng thời gian. */
  const tidy = () => { state.tracks = state.tracks.filter(t => !["color", "fx"].includes(t.kind) || ["c1", "e1"].includes(t.id) || t.locked || state.clips.some(c => c.trackId === t.id)); };
  /* ---------- Nhạc: đổi nguồn và khớp hình vào nhạc ---------- */
  const mapOf = c => api.getFile(c.fileId)?.beat?.map;
  /* Dời nhát cắt đang có vào phách của bài c. */
  async function fitCore(c, say, bar, signal) {
    const map = mapOf(c), list = sceneClips();
    if (!map || list.length < 2) return null;
    const start = c.sourceIn - c.start, share = () => beatShare(sceneClips().slice(1).map(x => x.start), map, start), was = share();
    say("Đang khớp nhát cắt vào nhạc…");
    const old = state.clips.map(x => ({ ...x })), main = api.mainTrack().id, need = fitCuts(list.map(x => ({ duration: x.duration, max: x.kind === "video" ? ((api.getFile(x.fileId)?.duration || 1e9) - x.sourceIn) / meanRate(x) : Infinity })), map, start);
    list.forEach((x, i) => {
      const before = { start: x.start, duration: x.duration };
      if (Math.abs(need[i] - x.duration) < 1e-3) return;
      x.duration = need[i];
      x.sourceOut = x.sourceIn + x.duration * meanRate(x);
      /* Hiệu ứng hay màu phủ đúng một cảnh thì dài ngắn theo cảnh đó. */
      for (const y of state.clips) if (["fx", "color"].includes(y.kind) && !y.whole && Math.abs(y.start - before.start) < 0.02 && Math.abs(y.duration - before.duration) < 0.02) { y.duration = x.duration; y.sourceOut = y.duration; }
      if (x.stab && api.speedOut(x)) { x.restab = x.stab.level; delete x.stab; }
    });
    const next = magnetise(old, state.clips, main, { keepOrder: true, fixed: new Set(state.tracks.filter(t => t.locked).map(t => t.id)) });
    for (const x of state.clips) if (next[x.id] !== undefined) x.start = next[x.id];
    const end = list.at(-1).start + list.at(-1).duration, file = api.getFile(c.fileId);
    c.duration = Math.min(end - c.start, file.duration - c.sourceIn);
    c.sourceOut = c.sourceIn + c.duration;
    if (list.some(x => x.restab)) { await lookAt(footage().filter(f => list.some(x => x.restab && x.fileId === f.id)), say, bar, signal); await resteady(list, say, bar, signal, true); }
    return [was, share()];
  }
  /* Đặt chuyển cảnh ở nhát cắt gần chỗ nhạc đổi đoạn nhất. */
  function turnCore(c) {
    const list = sceneClips(), done = [], film = t => t - c.sourceIn + c.start;
    for (const x of musicPoints(mapOf(c), c.sourceIn, c.duration).turns) { const t = film(x.t), s = list.slice(1).filter(y => !done.includes(y)).reduce((a, b) => !a || Math.abs(b.start - t) < Math.abs(a.start - t) ? b : a, null); if (s && Math.abs(s.start - t) < 0.6) { s.transition = TURNS[x.kind][1]; done.push(s); } }
    return done.length;
  }
  /* Bảng Nhạc bấm Áp dụng: làm đúng theo mọi lựa chọn, gộp thành một bước hoàn tác. */
  async function applyMusic(w) {
    if (state.busy) { toast("Đang xử lý việc khác, chờ một chút."); return false; }
    const track = state.tracks.find(t => t.kind === "audio" && !["s1", "o1"].includes(t.id)), scenes = sceneClips(), said = [];
    if (track.locked) { toast("Lớp nhạc đang khóa. Mở khóa rồi thử lại."); return false; }
    if ((w.fit || w.turn || w.rebuild) && scenes.some(x => api.getTrack(x.trackId)?.locked)) { toast("Lớp hình đang khóa. Mở khóa để khớp hình vào nhạc."); return false; }
    if (!scenes.length && w.src !== "mine" && w.src !== "none") { toast("Thêm cảnh trước để nhạc dài đúng bằng phim."); return false; }
    $("autoMusic").value = w.src;
    if (w.src === "make") api.songs.choose({ genre: w.genre, style: w.style, space: w.space, tight: w.tight, arc: w.arc });
    const ok = await api.job((say, bar, signal) => once(async () => {
      if (w.src === "mine") state.auto = { beat: null, ...(state.auto || {}), songId: w.fileId };
      if (w.change) {
        if (scenes.length) await remusic(scenes, say, signal, { pick: w.src, pace: w.pace });
        else { const f = w.src === "mine" && mySong(); state.clips = state.clips.filter(c => c.kind !== "audio" || c.sfx || c.vo); if (f) state.clips.push({ id: api.uid(), fileId: f.id, name: f.name, trackId: track.id, start: 0, duration: f.duration, sourceIn: 0, sourceOut: f.duration, kind: "audio" }); }
        said.push(w.src === "none" ? "đã bỏ nhạc" : "đã đặt nhạc");
      }
      let song = backing();
      if (!song) return;
      const file = api.getFile(song.fileId);
      if (w.from !== null) { song.sourceIn = Math.max(0, Math.min(file.duration - song.duration, w.from)); song.sourceOut = song.sourceIn + song.duration; }
      if ((w.fit || w.turn || w.rebuild)) { say("Đang nghe bài nhạc…"); await api.library.hear(file); }
      if (w.rebuild) { await build(say, bar, signal, false, file); song = backing(); said.push("dựng lại hình theo nhạc"); }
      if (w.fit || w.rebuild) { const r = await fitCore(song, say, bar, signal); said.push(r ? `${Math.round(r[1] * 100)}% nhát cắt đúng phách` : "bài không rõ nhịp nên giữ nguyên nhát cắt"); }
      if (w.turn && mapOf(song)) { const n = turnCore(song); said.push(n ? `${n} chỗ chuyển cảnh theo nhạc` : "không có nhát cắt nào gần chỗ đổi đoạn"); }
      Object.assign(song, { volume: w.volume, fadeIn: w.fadeIn, fadeOut: w.fadeOut });
      for (const c of sceneClips()) if (c.kind === "video") { c.muted = w.original === "off"; if (w.original === "low") c.volume = 0.25; else delete c.volume; }
      state.selected = song.id;
    }));
    api.recalcDuration();
    api.renderAll();
    if (ok) { api.openMusic(false); toast(said.length ? said.join(", ").replace(/^./, x => x.toUpperCase()) + "." : "Đã áp dụng tùy chỉnh nhạc."); }
    return ok;
  }
  /* Lớp Hình bấm Áp dụng có chọn "dựng lại": chỉ thay phần hình, các lớp khác giữ nguyên. */
  async function recut({ speed, steady }) {
    const was = { ...parts }, how = $("autoSpeed").value;
    Object.assign(parts, { cut: true, speed: speed !== "keep", steady, color: false, fx: false, text: false, music: false });
    if (speed !== "keep") $("autoSpeed").value = speed;
    try { await api.job((say, bar, signal) => build(say, bar, signal)); } finally { Object.assign(parts, was); $("autoSpeed").value = how; paintParts(); }
  }
  let turn = 0;
  async function redo(list, { clips = null, mode: how = null, fx: wishFx = null } = {}) {
    if (list.includes("cut")) return api.job((say, bar, signal) => build(say, bar, signal));
    const mine = clips || sceneClips();
    if (!mine.length) { toast("Chưa có cảnh nào. Bật “Cắt cảnh” rồi áp dụng trước."); return; }
    const locked = [...new Set(mine.map(c => c.trackId))].some(id => api.getTrack(id)?.locked) && list.some(k => ["speed", "steady", "color"].includes(k));
    if (locked) { toast("Lớp hình đang khóa. Mở khóa để làm lại phần này."); return; }
    const words = $("autoText").value === "none" ? [] : $("autoLines").value.split("\n").map(x => x.trim()).filter(Boolean), said = [];
    turn++;
    const ok = await api.job((say, bar, signal) => once(async () => {
      const length = mine.at(-1).start + mine.at(-1).duration, now = () => clips || sceneClips();
      if (list.some(k => ["speed", "steady", "fx"].includes(k))) await lookAt(footage().filter(f => mine.some(c => c.fileId === f.id)), say, bar, signal);
      if (list.includes("speed")) { const why = respeed(now(), how || $("autoSpeed").value); said.push(clips ? why[0] || "" : "tốc độ"); }
      if (list.includes("steady") || now().some(c => c.restab)) { const n = await resteady(now(), say, bar, signal, !list.includes("steady")); if (list.includes("steady")) said.push(n ? `ổn định ${n} cảnh` : "không có cảnh nào cần ổn định thêm"); }
      if (list.includes("color")) { await api.grade.autoLayer(toneNow(), say, bar, signal); said.push("màu"); }
      if (list.includes("fx")) {
        const see = seeing(mine), shots = now().map(c => { const v = see(c); return { start: c.start, duration: c.duration, motion: v?.motion, wow: v?.top?.wow }; }), made = wishFx?.type ? { shots: [], whole: { start: 0, duration: length, type: wishFx.type, amount: wishFx.amount } } : planFx(shots, { amount: wishFx?.amount ?? cfg.vfx, energetic: isEnergetic(genreOf() || state.auto?.guess || "film"), turn, length });
        state.clips = state.clips.filter(c => !(c.kind === "fx" && c.auto));
        for (const c of now()) if (c.fx && !c.pinned) c.fx = { type: "none", amount: 50 };
        for (const x of made.shots || []) api.placeAdjust("fx", { ...x, auto: true });
        if (made.whole) api.placeAdjust("fx", { ...made.whole, whole: true, auto: true });
        said.push("hiệu ứng");
      }
      if (list.includes("text")) {
        if (!words.length && $("autoText").value !== "none") { if (list.length === 1) throw new Error("Hãy nhập chữ ở ô “Chữ của tôi”. Muốn AI tự viết chữ thì bật cả phần Cắt cảnh."); }
        else { state.clips = state.clips.filter(c => !(c.kind === "text" && c.auto)); const t = state.tracks.find(x => x.kind === "text"); t.hidden = false; const fresh = textClips(words.length ? spreadLines(words, now()) : [], length, t.id, recipeOf()?.text || typeOf()); const busy = state.clips.filter(c => c.trackId === t.id); state.clips.push(...fresh.filter(x => busy.every(b => b.start >= x.start + x.duration || b.start + b.duration <= x.start))); said.push("chữ"); }
      }
      if (list.includes("music")) { await remusic(now(), say, signal); said.push("nhạc"); }
      tidy();
    }));
    api.recalcDuration();
    api.renderAll();
    api.syncReference();
    if (ok) toast(clips ? `Tốc độ: ${said[0]}.` : `Đã làm lại: ${said.filter(Boolean).join(", ")}.`);
  }
  const run = () => { const list = Object.keys(PARTS).filter(k => parts[k]); if (!list.length) { toast("Chọn ít nhất một phần ở thẻ Tự dựng."); return; } return parts.cut ? api.job((say, bar, signal) => build(say, bar, signal)) : redo(list); };
  $("partsRun").addEventListener("click", run);
  function commit({ recipe, genre = "", script = null, judge = null, feel = null, report, type, texts, effects, plan, pinned, seen, track, offset, length, learned, scenes, muted, bpm, split = [], hooks = null }) {
    api.checkpoint();
    const ensure = (id, name, kind) => { let t = state.tracks.find(x => x.kind === kind); if (!t) state.tracks.push(t = api.newTrack(id, name, kind)); t.hidden = t.muted = false; return t.id; };
    const v = ensure("v1", "Hình ảnh chính", "video"), a = ensure("a1", "Âm thanh & Nhạc nền", "audio"), t = ensure("t1", "Lớp hiệu ứng & Chữ", "text"), before = new Set(state.clips.map(c => c.fileId));
    /* Lớp nào không được chọn làm lại thì giữ, chỉ cắt gọn theo độ dài phim mới. */
    const held = state.clips.filter(c => c.vo || c.cap || c.kind === "scene" || c.kind === "color" ? c.kind === "scene" || !(parts.color && c.auto) : c.kind === "fx" ? !(parts.fx && c.auto) : c.kind === "text" && (!parts.text || c.cap)).filter(c => c.start < length - 0.2).map(c => ({ ...c, duration: Math.min(c.duration, length - c.start) }));
    const clips = plan.map((s, n) => {
      const old = pinned.get(s.slot);
      if (old) return { ...old, trackId: v, start: s.start };
      const f = state.files.find(x => x.id === s.fileId), still = api.kindOf(f.type) === "image", source = scenes[s.slot];
      const c = { id: api.uid(), fileId: f.id, name: f.name, trackId: v, start: s.start, duration: s.duration, sourceIn: still ? 0 : s.sourceIn, sourceOut: s.sourceIn + s.duration * (still ? 1 : (s.speed || 1) * (s.ramp ? curveMean(s.ramp) : 1)), kind: api.kindOf(f.type), slot: s.slot, role: s.role, transition: s.transition, fx: s.fx || { type: "none", amount: 50 }, speed: still ? 1 : s.speed || 1, ...(s.ramp && !still && { ramp: s.ramp }), ...(s.stab && { stab: s.stab }), fit: "cover", muted, ...(s.fade && { keys: s.fade }), ...(still && state.format === "short" && { ease: "ease", keys: [{ t: 0, zoom: 1, x: 0, y: 0, rot: 0, alpha: 1 }, { t: s.duration, zoom: 1.06, x: 0, y: 0, rot: 0, alpha: 1 }] }) };
      c.why = [learned ? `Cảnh ${n + 1}: dài ${s.duration.toFixed(1)} giây theo cảnh ${s.slot + 1} của mẫu` : `Cảnh ${n + 1}, ${s.role}: giữ ${s.duration.toFixed(1)} giây`, s.cut && `Nhát cắt ${CUTS[s.cut][0].toLowerCase()} (${CUTS[s.cut][1]})`, c.stab && "đã ổn định hình", c.speed < 1 && `slow motion ${String(Math.round(c.speed * 100) / 100).replace(".", ",")}×`, c.ramp && "uốn tốc độ " + RAMPS[c.ramp.type][0].toLowerCase(), s.transition !== "none" && TRANSITIONS[s.transition], c.fx.type !== "none" && EFFECTS[c.fx.type], !s.reason && source?.motion !== undefined && (source.motion > 0.65 ? "chọn đoạn nhiều chuyển động" : source.motion < 0.25 ? "chọn đoạn tĩnh" : ""), s.reason && (seen ? "AI: " : "Vì: ") + s.reason].filter(Boolean).join(" · ");
      c.aiBase = structuredClone({ fileId: c.fileId, name: c.name, kind: c.kind, sourceIn: c.sourceIn, sourceOut: c.sourceOut, transition: c.transition, fx: c.fx, speed: c.speed, ...(c.ramp && { ramp: c.ramp }) });
      return c;
    });
    for (const c of [...clips]) if (c.fx?.type && c.fx.type !== "none" && !c.pinned) {
      /* Hiệu ứng nằm ở lớp riêng, để đổi hay bỏ mà không đụng tới hình. */
      clips.push({ id: api.uid(), fileId: null, name: "Hiệu ứng", kind: "fx", trackId: state.tracks.find(x => x.kind === "fx").id, start: c.start, duration: c.duration, sourceIn: 0, sourceOut: c.duration, fx: c.fx, auto: true });
      c.fx = { type: "none", amount: 50 };
      c.aiBase.fx = { type: "none", amount: 50 };
    }
    if (track) {
      if (!state.files.includes(track)) state.files.push(track);
      const dur = Math.min(length, track.duration - offset);
      clips.push({ id: api.uid(), fileId: track.id, name: track.name, trackId: a, start: 0, duration: dur, sourceIn: offset, sourceOut: offset + dur, kind: "audio", ...(!track.role && { fadeOut: FADE }) });
    }
    /* Cắt J và L: tiếng gốc tách ra lớp âm thanh, đổi sớm hoặc muộn hơn hình. Cảnh uốn tốc độ giữ tiếng dính với hình. */
    if (!track && split.some(x => x.kind)) for (const [i, x] of split.entries()) {
      const f = state.files.find(y => y.id === x.fileId), c = clips[i];
      if (x.ramp || x.speed < 1 || !c || c.kind !== "video" || c.fileId !== x.fileId) continue;
      c.muted = true;
      clips.push({ id: api.uid(), fileId: f.id, name: f.name, trackId: a, start: x.start, duration: x.duration, sourceIn: x.sourceIn, sourceOut: x.sourceIn + x.duration, kind: "audio", split: true });
    }
    clips.push(...textClips(texts, length, t, recipe?.text || type), ...held);
    if (effects.length) { const track = api.sfxTrack(); track.hidden = track.muted = false; }
    for (const [e, file] of effects) { const c = api.sfxClip(e.kind, file, e.at); c.duration = c.sourceOut = Math.min(c.duration, length - e.at); clips.push(c); }
    /* Nhạc tự tạo của lần dựng cũ bị bỏ khi cả dòng thời gian lẫn lịch sử hoàn tác đều không dùng nữa. */
    const old = new Set(state.history.flatMap(h => h.clips.map(c => c.fileId)));
    state.files = state.files.filter(f => f.role !== "made" || f === track || before.has(f.id) || old.has(f.id));
    state.clips = clips;
    tidy();
    state.selected = clips[0].id;
    brain.labelAll();
    state.auto = { hooks: hooks?.length ? hooks : state.auto?.hooks || null, songId: state.auto?.songId || null, sample: learned ? slim(learned) : learnedOf(), beat: { bpm, offset: 0 }, style: seen ? { ...seen.style, model: seen.model } : null, type, mode, report, genre: genreOf(), guess: genre || state.auto?.guess || "", script: script || state.auto?.script || null, judge, feel, voice: state.auto?.voice || null, refused: state.auto?.refused || [], base: judge ? { id: api.uid(), genre, shots: clips.filter(c => c.slot !== undefined).map(c => ({ id: c.id, fileId: c.fileId, sourceIn: c.sourceIn, sourceOut: c.sourceOut, duration: c.duration, start: c.start, ...(c.pinned && { pinned: true }), ...(c.ramp && { ramped: true }) })) } : null, rounds: (state.auto?.rounds || 0) + 1, recipe: recipe?.id || (mode === "sample" ? state.auto?.recipe : null) || null };
    const shape = learned || plan.map(s => state.files.find(f => f.id === s.fileId)).find(f => f.width);
    { const m = modeOf(state.format); if (m) { if (!m.aspects.includes(state.aspect)) api.setAspect(m.aspect); } else if (shape) api.setAspect(nearestAspect(shape.width, shape.height)); }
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
  $("autoRun").addEventListener("click", run);
  $("autoPick").addEventListener("click", () => api.job(pickOnly));
  $("autoMusic").addEventListener("change", render);
  $("autoText").addEventListener("change", render);
  $("autoSong").addEventListener("click", () => api.library.bring("auto"));
  brain = initBrain(api, { rebuild: () => api.job(build), factsOf: () => [$("autoNote").value, $("autoLines").value, state.pre?.brief].filter(Boolean).join(". ").trim() });
  return { addAccents, render, redo, recut, applyMusic, sceneClips, learn: () => brain.harvest() };
}
