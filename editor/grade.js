/* Bước 3 · Chỉnh màu thông minh: cân trắng → cân sáng → áp màu mẫu, chỉnh tay, vòng màu, biểu đồ và LUT. */
import { $, el, esc, applyBar, optionList, slider, tile, toast, pickFiles, dropZone, trackPointer } from "./ui.js";
import { CONTROLS, newGrade, isManual, suggest, suggested, recipeGrade, buildLut, labStats, similarity, transferGrade, zeroWheels, zeroValues, wheelRgb, toLab, gradeFunction } from "./color.js";
import { samplePixels } from "./media.js";
import { TONES, layerGrade, toneActs } from "./layers.js";

const PRESETS = "liscine-color-presets", WHEELS = { shadows: "Vùng tối", mid: "Vùng trung gian", high: "Vùng sáng" };
const STEPS = [["wb", "Cân trắng", ["temp", "tint"]], ["light", "Cân sáng", ["exposure", "contrast", "highlights", "shadows", "whites", "blacks"]], ["style", "Màu mẫu", []]];
const readPresets = () => { try { return JSON.parse(localStorage.getItem(PRESETS)) || []; } catch { return []; } };

export function initGrade(api) {
  const { state } = api, luts = new WeakMap(), sliders = {};
  let live = false, scopes = false, scopeAt = 0, ready = false;
  const clips = () => state.clips.filter(api.isVisual).sort((a, b) => a.start - b.start), current = () => { const c = api.getClip(state.selected); return c && (api.isVisual(c) || c.kind === "color") ? c : null; };
  const layers = () => state.clips.filter(c => c.kind === "color").sort((a, b) => a.start - b.start), isLayer = c => c?.kind === "color";
  /* Đã có lớp màu mang mẫu thì cảnh chỉ cân sáng, không áp mẫu hai lần. */
  const clipLook = () => layers().some(c => c.grade?.look) ? null : state.look?.stats || null;
  /* Mỗi lần đổi là một đối tượng grade mới, nên LUT nhớ theo đối tượng và hoàn tác không phải tính lại. */
  function lutOf(c, size = live ? 17 : 33) {
    if (!c?.grade) return null;
    let kept = luts.get(c.grade);
    if (!kept) luts.set(c.grade, kept = {});
    return kept[size] ||= { data: buildLut(c.grade, size), size };
  }
  const change = (c, patch) => { c.grade = { ...(c.grade || newGrade()), ...patch }; };

  /* ---------- Khung ---------- */
  $("colorPipe").innerHTML = STEPS.map(([k, label]) => `<div class="pipe-step" data-step-key="${k}"><button type="button" class="toggle" role="switch" aria-checked="false" id="grade-${k}"><span class="knob"></span></button><div><b>${label}</b><small id="state-${k}"></small></div></div>`).join("");
  $("colorLeft").innerHTML = `<details open><summary>Các cảnh</summary><button type="button" class="ai-btn wide" id="gradeAll" title="Tự chỉnh màu toàn bộ">✦ Tự chỉnh màu</button><div id="gradeClips" class="grade-clips"></div></details>
    <details open><summary>Màu mẫu</summary><button type="button" class="drop" id="lookPick"></button><p class="hint" id="lookNote"></p></details>
    <details open><summary>Bộ màu riêng</summary><div id="presetList"></div></details>`;
  $("colorRight").innerHTML = `<label class="field wish-color"><span>AI chỉnh màu theo</span><select id="colorWish"></select></label>
    <details open id="layerBox"><summary>Lớp màu</summary><div id="layerHave"><p class="hint" id="layerName"></p><div id="layerMix"></div></div><div class="tiles">${tile("toneAdd", "plus", "Thêm lớp", "Thêm một lớp màu phủ lên cả phim")}${tile("toneDrop", "trash", "Xóa lớp", "Xóa lớp màu đang chọn")}</div></details>
    <details open id="matchBox"><summary>Chép màu từ video mẫu</summary><button type="button" class="drop" id="matchPick"></button><div id="matchList" class="looks"></div>
      <div id="matchFrame"><label class="field"><span>Lấy màu ở</span><select id="matchSpan"><option value="all">Cả video mẫu</option><option value="one">Một khung tôi chọn</option></select></label><div id="matchTime" hidden></div></div>
      <div class="tiles">${tile("gradeLut", "save", "Lưu LUT", "Lưu màu này thành LUT .cube cho CapCut")}</div></details><div class="hand" id="gradeHand" hidden><span class="badge">Đã chỉnh tay</span></div><p class="hint" id="gradeHint"></p>
    <details open><summary>Phong cách mẫu</summary><div id="matchHost"></div></details>
    <details open><summary>Cơ bản</summary><div id="basicHost"></div></details>
    <details><summary>Vòng màu</summary><div class="wheel-nav"><button type="button" class="btn" id="wheelBack" aria-label="Vòng màu: bước trước" title="Quay về bước trước">‹</button><button type="button" class="btn" id="wheelZero" title="Đưa cả ba vòng về giữa">Về giữa</button><button type="button" class="btn" id="wheelNext" aria-label="Vòng màu: bước sau" title="Tới bước sau">›</button></div><div class="wheels" id="wheelHost"></div></details>
    <div class="tiles">${tile("gradeReset", "back", "Về AI", "Quay về gợi ý của AI")}${tile("gradeCopy", "copy", "Chép màu", "Sao chép màu cho các cảnh tương tự")}${tile("gradeSave", "save", "Lưu bộ màu", "Lưu thành bộ màu riêng")}</div>`;

  let begun = false;
  const start = () => { if (!begun) { api.checkpoint(); begun = true; } live = true; };
  const finish = () => { live = false; begun = false; render(); api.refresh(); };
  /* Nhật ký riêng của vòng màu cho từng cảnh, để đi tới đi lui mà không đụng thao tác khác. */
  const trails = new Map(), wheelsOf = c => (c.grade || newGrade()).wheels, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function trail(c) { let t = trails.get(c.id); if (!t || !same(t.list[t.at], wheelsOf(c))) trails.set(c.id, t = { list: [wheelsOf(c)], at: 0 }); return t; }
  let from = null;
  const startWheel = () => { const c = current(); if (c) from = trail(c); start(); };
  const finishWheel = () => { const c = current(); if (c && from && !same(from.list[from.at], wheelsOf(c))) { from.list = [...from.list.slice(0, from.at + 1), wheelsOf(c)].slice(-60); from.at = from.list.length - 1; } from = null; finish(); };
  const stepWheel = d => { const c = current(); if (!c) return; const t = trail(c); if (!t.list[t.at + d]) return; api.checkpoint(); t.at += d; change(c, { wheels: t.list[t.at] }); render(); api.refresh(); };
  sliders.match = slider({ id: "grade-match", label: "Mức độ giống mẫu", min: 0, max: 100, unit: "%", onStart: start, onInput: v => { const c = current(); if (c) { change(c, { match: v }); api.paint(); } }, onEnd: finish });
  $("matchHost").append(sliders.match.el);
  for (const [k, [label, min, max, step]] of Object.entries(CONTROLS)) {
    sliders[k] = slider({ id: "grade-" + k, label, min, max, step, plus: true, onStart: start, onInput: v => { const c = current(); if (c) { change(c, { v: { ...(c.grade || newGrade()).v, [k]: v } }); api.paint(); } }, onEnd: finish });
    $("basicHost").append(sliders[k].el);
  }
  const wheels = {};
  for (const [zone, label] of Object.entries(WHEELS)) {
    const box = el(`<div class="wheel-box"><b>${label}</b><div class="wheel" role="slider" tabindex="0" aria-label="Vòng màu ${label}" aria-valuetext="Trung tính"><canvas width="120" height="120"></canvas><i></i></div></div>`), disc = box.querySelector(".wheel"), knob = box.querySelector("i");
    const level = slider({ id: "wheel-" + zone, label: "Độ sáng", min: -100, max: 100, plus: true, onStart: startWheel, onInput: v => put(w => [w[0], w[1], v / 100]), onEnd: finishWheel });
    box.append(level.el);
    const put = fn => { const c = current(); if (!c) return; const g = c.grade || newGrade(); change(c, { wheels: { ...g.wheels, [zone]: fn(g.wheels[zone]) } }); place(c.grade.wheels[zone]); api.paint(); };
    const place = w => { knob.style.left = 50 + w[0] * 50 + "%"; knob.style.top = 50 - w[1] * 50 + "%"; box.classList.toggle("edited", w.some(Boolean)); };
    disc.addEventListener("pointerdown", e => {
      if (!current()) return;
      e.preventDefault();
      const r = disc.getBoundingClientRect(), move = ev => { let x = (ev.clientX - r.left) / r.width * 2 - 1, y = 1 - (ev.clientY - r.top) / r.height * 2; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } if (n < 0.06) x = y = 0; put(w => [x, y, w[2]]); };
      startWheel();
      move(e);
      trackPointer(disc, e, move, finishWheel);
    });
    disc.addEventListener("dblclick", () => { if (!current()) return; startWheel(); put(w => [0, 0, w[2]]); finishWheel(); });
    disc.addEventListener("keydown", e => { const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!d || !current()) return; e.preventDefault(); startWheel(); put(w => { const x = w[0] + d[0], y = w[1] + d[1], n = Math.max(1, Math.hypot(x, y)); return [x / n, y / n, w[2]]; }); finishWheel(); });
    const g = box.querySelector("canvas").getContext("2d"), im = g.createImageData(120, 120);
    for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) { const dx = (x - 59.5) / 59.5, dy = (59.5 - y) / 59.5, n = Math.hypot(dx, dy), d = wheelRgb(dx, dy), i = (y * 120 + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = 70 + d[k] * 150; im.data[i + 3] = 255 * Math.min(1, Math.max(0, (1 - n) * 40)); }
    g.putImageData(im, 0, 0);
    wheels[zone] = { place, level };
    $("wheelHost").append(box);
  }

    $("wheelBack").addEventListener("click", () => stepWheel(-1));
  $("wheelNext").addEventListener("click", () => stepWheel(1));
  $("wheelZero").addEventListener("click", () => { const c = current(); if (!c || same(wheelsOf(c), zeroWheels())) return; startWheel(); change(c, { wheels: zeroWheels() }); finishWheel(); });

  /* ---------- Lớp màu ---------- */
  const mix = slider({ id: "layer-mix", label: "Độ đậm", min: 0, max: 100, unit: "%", base: 100, value: 100, onStart: start, onInput: v => { const c = current(); if (isLayer(c)) { change(c, { mix: v / 100 }); api.paint(); } }, onEnd: finish });
  $("layerMix").append(mix.el);
  $("toneAdd").addEventListener("click", () => api.addAdjust("color"));
  $("toneDrop").addEventListener("click", () => { const c = current(); if (!isLayer(c)) return; api.checkpoint(); state.clips = state.clips.filter(x => x !== c); state.selected = layers()[0]?.id || null; api.refresh(); toast("Đã xóa lớp màu. Bấm ↶ để lấy lại."); });

  /* ---------- Phân tích ---------- */
  async function measure(c, signal) {
    if (isLayer(c)) return under(c, signal);
    const file = api.getFile(c.fileId), span = api.spanOf(c), times = c.kind === "image" ? [0] : [0.1, 0.35, 0.6, 0.85].map(p => c.sourceIn + span * p);
    return samplePixels(api.getUrl(file), c.kind, times, signal);
  }
  /* Màu thật mà lớp màu nhận được: các cảnh nằm dưới nó, sau khi đã cân sáng riêng. */
  async function under(c, signal) {
    const out = [], list = clips().filter(x => x.start < c.start + c.duration && x.start + x.duration > c.start), step = Math.max(1, Math.ceil(list.length / 12));
    for (const x of list.filter((_, i) => i % step === 0)) {
      const px = x.grade?.px || await measure(x, signal), f = x.grade ? gradeFunction(x.grade) : null, skip = 3 * Math.max(1, Math.floor(px.length / 3 / 300));
      for (let i = 0; i + 2 < px.length; i += skip) { const p = [px[i] / 255, px[i + 1] / 255, px[i + 2] / 255]; for (const v of f ? f(p) : p) out.push(Math.round(v * 255)); }
    }
    return Uint8Array.from(out);
  }
  /* Đo lại gợi ý nhưng giữ phần người dùng đã chỉnh tay. */
  function analysed(old, px) {
    const fresh = newGrade(px, clipLook());
    return old ? { ...transferGrade(old, fresh), look: fresh.look, aiMatch: fresh.aiMatch, match: old.match !== old.aiMatch ? old.match : fresh.match } : fresh;
  }
  async function gradeClips(list, say, bar, signal) {
    const found = [];
    for (const [i, c] of list.entries()) { say(`Đang cân trắng và cân sáng: cảnh ${i + 1}/${list.length}…`); bar(i / list.length); found.push([c, await measure(c, signal)]); }
    api.checkpoint();
    for (const [c, px] of found) c.grade = analysed(c.grade, px);
  }
  async function ensureLook(say, signal) {
    const sample = api.sampleFile();
    if (state.look || !sample) return;
    say("Đang đọc màu của video mẫu…");
    await readLook(sample, signal);
  }
  async function readLook(file, signal, at = null) {
    const kind = api.kindOf(file.type), times = kind === "image" ? [0] : at !== null ? [at] : [0.12, 0.31, 0.5, 0.69, 0.88].map(p => p * file.duration), px = await samplePixels(api.getUrl(file), kind, times, signal, true);
    if (px.length < 300) throw new Error("Mẫu màu quá tối hoặc không đọc được.");
    file.look = labStats(px);
    state.look = { name: file.name, fileId: file.id, stats: file.look };
  }
  const relook = () => { if (isLayer(current())) { const c = current(); c.tone = "look:" + state.look.fileId; c.name = "Màu mẫu " + state.look.name; change(c, { look: state.look.stats, match: 75, aiMatch: 75 }); return; } if (layers().some(c => c.grade?.look)) return; for (const c of clips()) if (c.grade) change(c, { look: state.look?.stats || null, match: c.grade.match !== c.grade.aiMatch ? c.grade.match : state.look ? 70 : 0, aiMatch: state.look ? 70 : 0 }); };
  async function setLook(list) {
    const [file] = await api.readFiles(list.slice(0, 1), "look");
    if (!file) return;
    wish.src = "look";
    if (api.kindOf(file.type) === "audio") { state.files = state.files.filter(f => f !== file); toast("Mẫu màu phải là video hoặc ảnh."); return; }
    await api.job(async (say, bar, signal) => { say("Đang đọc màu của mẫu…"); await readLook(file, signal); });
    api.refresh();
    api.syncReference();
  }
  /* ---------- Chép màu ---------- */
  const looks = () => state.files.filter(f => f.look && !state.gone.includes(f.id));
  let lookAt = 0;
  const seek = slider({ id: "match-at", label: "Giây", min: 0, max: 1, step: 0.1, unit: "s", onInput: v => { lookAt = v; const r = $("refSide"); if (r && r.readyState) r.currentTime = v; }, onEnd: () => retake() });
  $("matchTime").append(seek.el);
  async function retake() {
    const file = api.getFile(state.look?.fileId);
    if (!file || state.busy) return;
    const at = $("matchSpan").value === "one" && api.kindOf(file.type) === "video" ? lookAt : null;
    await api.job(async (say, bar, signal) => { say("Đang đọc màu của mẫu…"); await readLook(file, signal, at); wish.src = "look"; });
    api.refresh();
  }
  $("matchSpan").addEventListener("change", () => { render(); retake(); });
  $("matchPick").addEventListener("click", () => pickFiles("video/*,image/*", false, setLook));
  dropZone($("matchPick"), setLook);
  async function needLook(say, signal) { await ensureLook(say, signal); if (!state.look) throw new Error("Bạn chưa chọn video hoặc ảnh màu mẫu."); }
  const applied = (n, what) => toast(`Đã áp màu “${state.look.name}” vào ${n ? n + " " : ""}${what}.`);
  async function matchTo(list) {
    if (!list.length) { toast("Chọn một cảnh trước."); return; }
    if (await api.job(async (say, bar, signal) => { await needLook(say, signal); await gradeClips(list.filter(c => !c.grade?.px), say, bar, signal); for (const c of list) change(c, { look: state.look.stats, match: 70, aiMatch: 70, steps: { ...c.grade.steps, style: true } }); })) applied(list.length > 1 ? list.length : 0, "cảnh");
    api.refresh();
    api.syncReference();
  }
  async function relayer(c) { if (await api.job(async (say, bar, signal) => { await needLook(say, signal); const px = c.grade?.px?.length ? c.grade.px : await under(c, signal); api.checkpoint(); change(c, { px }); relook(); })) applied(0, "lớp màu"); api.refresh(); }
  async function lookLayer() {
    let made = null;
    if (await api.job(async (say, bar, signal) => { await needLook(say, signal); say("Đang đo màu của phim…"); const end = api.contentEnd(), px = await under({ start: 0, duration: end }, signal); api.checkpoint(); made = api.placeAdjust("color", { tone: "look:" + state.look.fileId, name: "Màu mẫu " + state.look.name, grade: layerGrade({ look: state.look.stats, px }), start: 0, duration: end, whole: true }); })) { state.selected = made.id; applied(0, "một lớp màu phủ cả phim"); }
    api.renderAll();
    api.syncReference();
  }
  /* ---------- Áp dụng ---------- */
  /* src: kiểu màu đang chọn (chưa đổi gì cho tới khi bấm); to: áp vào đâu. */
  const wish = { src: "hand", to: "clip" };
  let base = null;
  const SOURCES = () => ({ hand: "Màu tôi đang chỉnh tay", look: state.look ? `Video mẫu: ${state.look.name}` : "Video mẫu màu", balance: "Tự cân sáng, cân trắng", acts: "Đổi tông theo mạch phim", ...Object.fromEntries(Object.entries(TONES).map(([k, v]) => [k, "Tông " + v[0].toLowerCase()])) });
  $("colorWish").addEventListener("change", e => { wish.src = e.target.value; if (wish.src === "acts") wish.to = "layer"; render(); });
  async function applyColor() {
    const c = current(), all = clips(), src = wish.src, to = isLayer(c) && src !== "acts" && src !== "balance" ? "own" : src === "acts" ? "layer" : wish.to;
    if (!all.length) { toast("Dựng cảnh ở bước 2 trước."); return; }
    if (to === "clip" && !c) { toast("Chọn một cảnh trước."); return; }
    if (src === "look" && !state.look && !api.sampleFile()) { toast("Chọn video hoặc ảnh mẫu màu trước."); return; }
    const list = to === "clip" && !isLayer(c) ? [c] : all;
    if (src === "hand") {
      if (to === "own" || to === "clip") toast(isLayer(c) ? "Đã áp dụng vào lớp màu." : "Đã áp dụng vào cảnh này.");
      else if (!c.grade) { toast("Cảnh này chưa chỉnh màu."); return; }
      else if (to === "layer") { api.checkpoint(); const made = api.placeAdjust("color", { name: "Màu tự chỉnh", grade: { ...structuredClone({ ...c.grade, px: null }), px: null, ai: zeroValues(), base: undefined, v: Object.fromEntries(Object.keys(CONTROLS).map(k => [k, c.grade.v[k] - c.grade.ai[k]])) }, start: 0, duration: api.contentEnd(), whole: true }); c.grade = c.grade.px ? newGrade(c.grade.px, null) : null; if (!c.grade) delete c.grade; state.selected = made.id; toast("Đã đưa màu này thành lớp phủ cả phim."); }
      else {
        const others = all.filter(x => x !== c), found = [];
        if (!await api.job(async (say, bar, signal) => { for (const [i, x] of others.entries()) { say(`Đang chép màu sang cảnh ${i + 1}/${others.length}…`); bar(i / others.length); found.push([x, x.grade?.px || await measure(x, signal)]); } })) return;
        api.checkpoint();
        for (const [x, px] of found) x.grade = transferGrade(c.grade, x.grade?.px ? x.grade : newGrade(px, c.grade.look));
        toast(`Đã áp dụng cho ${all.length} cảnh. Cân sáng vẫn riêng từng cảnh.`);
      }
    } else if (to === "own") {
      if (src === "look") await relayer(c);
      else { api.checkpoint(); c.tone = src; c.name = TONES[src][0]; c.grade = { ...layerGrade({ tone: src, px: c.grade?.px || null }), mix: c.grade?.mix }; toast(`Đã đổi lớp màu sang ${c.name}.`); }
    } else if (src === "look") await (to === "layer" ? lookLayer() : matchTo(list));
    else if (src === "acts") { api.checkpoint(); state.clips = state.clips.filter(x => !(isLayer(x) && x.auto)); for (const a of toneActs(all.slice(1).map(x => x.start), api.contentEnd())) api.placeAdjust("color", { ...a, auto: true }); toast("Đã phủ ba tông theo mạch phim."); }
    else if (src !== "balance" && to === "layer") { api.checkpoint(); state.selected = api.placeAdjust("color", { tone: src, start: 0, duration: api.contentEnd(), whole: true }).id; toast(`Đã phủ lớp ${TONES[src][0]} lên cả phim.`); }
    else {
      const found = [];
      if (!await api.job(async (say, bar, signal) => { for (const [i, x] of list.entries()) { say(`Đang chỉnh màu cảnh ${i + 1}/${list.length}…`); bar(i / list.length); found.push([x, x.grade?.px || await measure(x, signal)]); } })) return;
      api.checkpoint();
      for (const [x, px] of found) x.grade = src === "balance" ? newGrade(px, null) : recipeGrade(px, { color: TONES[src][1], wheels: TONES[src][2] });
      toast(`Đã áp dụng cho ${list.length} cảnh.`);
    }
    wish.src = "hand";
    base = null;
    api.renderAll();
    api.closeDrawer();
  }
  function cancelColor() {
    const c = current();
    if (wish.src !== "hand") { wish.src = "hand"; render(); toast("Đã bỏ lựa chọn chưa áp dụng."); return; }
    if (!c || base?.id !== c.id || same(base.grade, c.grade)) { toast("Chưa đổi gì để hủy."); return; }
    api.checkpoint();
    if (base.grade) c.grade = base.grade; else delete c.grade;
    if (isLayer(c)) { c.tone = base.tone; c.name = base.name; }
    api.refresh();
    toast("Đã trả màu như lúc mở.");
  }
  function drawApply(c) {
    if (c && base?.id !== c.id) base = { id: c.id, grade: c.grade, tone: c.tone, name: c.name };
    $("colorWish").innerHTML = optionList(SOURCES(), wish.src);
    const layer = isLayer(c) && !["acts", "balance"].includes(wish.src), scopes = layer ? { own: "Lớp màu này" } : wish.src === "acts" ? { layer: "Cả phim" } : { ...(!isLayer(c) && { clip: "Cảnh này" }), all: "Mọi cảnh", ...(wish.src !== "balance" && { layer: "Lớp phủ" }) };
    if (!scopes[wish.to] && !layer) wish.to = Object.keys(scopes)[0];
    $("colorApply")?.remove();
    $("colorRight").append(applyBar({ id: "colorApply", scopes, scope: layer ? "own" : wish.to, label: "Áp dụng màu", onScope: v => { if (v !== "own") wish.to = v; }, onCancel: cancelColor, onApply: applyColor }));
  }
  $("gradeLut").addEventListener("click", () => { const c = current(); api.saveLut(isLayer(c) ? "layer:" + c.id : c ? "clip:" + c.id : ""); });
  $("gradeAll").addEventListener("click", async () => {
    const list = clips();
    if (!list.length) { toast("Chưa có cảnh nào. Dựng ở bước 2 trước."); return; }
    if (await api.job(async (say, bar, signal) => { await ensureLook(say, signal); await gradeClips(list, say, bar, signal); })) toast(`Đã chỉnh màu ${list.length} cảnh.` + (state.look ? "" : " Chưa có màu mẫu nên bước 3 đang tắt."));
    api.refresh();
    api.syncReference();
  });
  for (const [k] of STEPS) $("grade-" + k).addEventListener("click", async () => {
    const c = current();
    if (!c) { toast("Chọn một cảnh trước."); return; }
    if (k === "style" && !state.look && !api.sampleFile()) { toast("Chọn màu mẫu ở cột bên trái trước."); return; }
    if (isLayer(c)) { api.checkpoint(); change(c, { steps: { ...c.grade.steps, [k]: !c.grade.steps[k] } }); api.refresh(); return; }
    if (!c.grade?.px) { await api.job(async (say, bar, signal) => { if (k === "style") await ensureLook(say, signal); await gradeClips([c], say, bar, signal); if (!c.grade.look && k === "style") relook(); }); }
    else { api.checkpoint(); if (k === "style" && !c.grade.look && state.look) relook(); else change(c, { steps: { ...c.grade.steps, [k]: !c.grade.steps[k] } }); }
    api.refresh();
  });
  $("lookPick").addEventListener("click", () => pickFiles("video/*,image/*", false, setLook));
  dropZone($("lookPick"), setLook);

  $("gradeReset").addEventListener("click", () => {
    const c = current();
    if (!c?.grade) return;
    api.checkpoint();
    const ai = isLayer(c) ? zeroValues() : c.grade.px ? suggest(c.grade.px) : c.grade.ai;
    change(c, { ai, v: suggested({ ai, base: c.grade.base }), wheels: { ...zeroWheels(), ...structuredClone(c.grade.base?.wheels || {}) }, match: c.grade.aiMatch, steps: { wb: true, light: true, style: true } });
    api.refresh();
    toast("Đã quay về gợi ý của AI.");
  });
  $("gradeCopy").addEventListener("click", async () => {
    const c = current();
    if (isLayer(c)) { toast("Lớp màu đã phủ sẵn lên mọi cảnh bên dưới."); return; }
    if (!c?.grade?.px) { toast("Hãy tự chỉnh màu cảnh này trước."); return; }
    const others = clips().filter(x => x !== c), found = [];
    if (!await api.job(async (say, bar, signal) => { for (const [i, x] of others.entries()) { say(`Đang so cảnh ${i + 1}/${others.length}…`); bar(i / others.length); const px = x.grade?.px || await measure(x, signal); if (x.fileId === c.fileId || similarity(px, c.grade.px) > 0.55) found.push([x, px]); } })) return;
    if (!found.length) { toast("Không có cảnh nào đủ giống cảnh này."); return; }
    api.checkpoint();
    for (const [x, px] of found) x.grade = transferGrade(c.grade, x.grade?.px ? x.grade : newGrade(px, state.look?.stats || null));
    api.refresh();
    toast(`Đã chép màu sang ${found.length} cảnh tương tự. Cân trắng và cân sáng vẫn riêng từng cảnh.`);
  });
  $("gradeSave").addEventListener("click", () => {
    const g = current()?.grade;
    if (!g) { toast("Cảnh này chưa chỉnh màu."); return; }
    const name = prompt("Tên bộ màu:", "Bộ màu " + (readPresets().length + 1))?.trim().slice(0, 40);
    if (!name) return;
    const { px, ...rest } = g;
    try { localStorage.setItem(PRESETS, JSON.stringify([...readPresets().filter(p => p.name !== name), { name, grade: rest }])); toast("Đã lưu bộ màu trên thiết bị này."); } catch { toast("Không lưu được, bộ nhớ trình duyệt đã đầy."); }
    render();
  });
  function renderPresets() {
    const list = $("presetList"), all = readPresets();
    list.innerHTML = all.length ? "" : '<p class="hint">Chỉnh một cảnh ưng ý rồi bấm “Lưu thành bộ màu riêng”.</p>';
    for (const p of all) {
      const row = el(`<div class="preset"><button type="button" class="btn">${esc(p.name)}</button><button type="button" class="icon" aria-label="Xóa bộ màu ${esc(p.name)}">×</button></div>`);
      row.firstChild.addEventListener("click", async () => {
        const c = current();
        if (!c) { toast("Chọn một cảnh trước."); return; }
        if (!isLayer(c) && !c.grade?.px && !await api.job(async (say, bar, signal) => gradeClips([c], say, bar, signal))) return;
        api.checkpoint();
        c.grade = transferGrade(p.grade, c.grade);
        api.refresh();
      });
      row.lastChild.addEventListener("click", () => { if (!confirm(`Xóa bộ màu “${p.name}”?`)) return; localStorage.setItem(PRESETS, JSON.stringify(readPresets().filter(x => x.name !== p.name))); render(); });
      list.append(row);
    }
  }

  /* ---------- Vẽ ---------- */
  function renderClips() {
    const host = $("gradeClips"), list = clips();
    host.innerHTML = list.length ? "" : '<p class="hint">Chưa có cảnh. Dựng ở bước 2 trước.</p>';
    for (const c of layers()) { const b = el(`<button type="button" class="grade-clip layer" data-layer-clip="${c.id}" aria-pressed="${c.id === state.selected}"><span class="media-text"><strong>Lớp màu</strong><small>${esc(c.name)}</small></span></button>`); b.addEventListener("click", () => { state.selected = c.id; api.setPlayhead(c.start + Math.min(0.5, c.duration / 2)); api.refresh(); }); host.append(b); }
    list.forEach((c, i) => {
      const thumb = api.thumbAt(api.getFile(c.fileId), c.sourceIn + api.spanOf(c) / 2), hand = isManual(c.grade);
      const b = el(`<button type="button" class="grade-clip" data-clip="${c.id}" aria-pressed="${c.id === state.selected}"><span class="thumb"${thumb ? ` style="background-image:url(${thumb})"` : ""}></span><span class="media-text"><strong>Cảnh ${i + 1}</strong><small>${esc(c.name)}</small></span><span class="badge ${hand ? "" : c.grade ? "ok" : "none"}">${hand ? "Đã chỉnh tay" : c.grade ? "AI" : "Chưa chỉnh"}</span></button>`);
      b.addEventListener("click", () => { state.selected = c.id; api.setPlayhead(c.start + Math.min(0.5, c.duration / 2)); api.refresh(); });
      host.append(b);
    });
  }
  function render() {
    if (!ready || state.step !== 3) return;
    const c = current(), g = c?.grade, base = g || newGrade(), sample = api.sampleFile(), look = state.look;
    renderClips();
    renderPresets();
    $("lookPick").innerHTML = look ? `<b>✓ ${esc(look.name)}</b><small>Chạm để đổi mẫu màu</small>` : "<b>＋ Video hoặc ảnh màu mẫu</b>";
    const file = look?.fileId && api.getFile(look.fileId), sampleOnly = !look && sample, moving = file && api.kindOf(file.type) === "video", pickBtn = $("matchPick");
    pickBtn.innerHTML = look ? `<b>✓ ${esc(look.name)}</b><small>Chạm để chọn mẫu khác</small>` : `<b>＋ Chọn video hoặc ảnh mẫu</b>${sampleOnly ? `<small>Chưa chọn thì dùng “${esc(sample.name)}”</small>` : ""}`;
    $("matchFrame").hidden = !moving;
    $("matchTime").hidden = $("matchSpan").value !== "one";
    if (moving) { const bar = seek.el.querySelector("input[type=range]"); if (bar) bar.max = Math.max(0.1, file.duration - 0.1).toFixed(1); }
    const more = looks();
    $("matchList").innerHTML = more.length > 1 ? more.map(f => `<button type="button" class="chip" data-look="${f.id}" aria-pressed="${f.id === look?.fileId}">${esc(f.name)}</button>`).join("") : "";
    for (const b of $("matchList").children) b.addEventListener("click", () => { const f = api.getFile(b.dataset.look); api.checkpoint(); state.look = { name: f.name, fileId: f.id, stats: f.look }; wish.src = "look"; api.refresh(); api.syncReference(); });
    drawApply(c);
    { const t = c && trail(c); $("wheelBack").disabled = !t || !t.at; $("wheelNext").disabled = !t || t.at >= t.list.length - 1; $("wheelZero").disabled = !c || same(wheelsOf(c), zeroWheels()); $("gradeLut").disabled = !g; }
    $("lookNote").textContent = look ? "" : sample ? `Chưa chọn riêng, sẽ dùng video dựng mẫu “${sample.name}”.` : "";
    $("gradeHint").textContent = !c ? "Chọn một cảnh để chỉnh màu." : isLayer(c) ? `Đang chỉnh lớp màu “${c.name}”, phủ lên mọi cảnh bên dưới.` : !g ? "Cảnh này chưa chỉnh. Bấm “Tự chỉnh màu”, hoặc kéo thanh trượt để chỉnh tay." : "";
    $("gradeHand").hidden = !isManual(g);
    $("layerHave").hidden = $("toneDrop").disabled = !isLayer(c);
    if (isLayer(c)) { $("layerName").textContent = "Đang chọn: " + c.name; mix.set(Math.round((g?.mix ?? 1) * 100), 100); }
    for (const [k, , keys] of STEPS) {
      const on = !!g && g.steps[k] && (k !== "style" || !!g.look), hand = !!g && (k === "style" ? g.match !== g.aiMatch : keys.some(x => Math.abs(g.v[x] - suggested(g)[x]) > 1e-6));
      $("grade-" + k).setAttribute("aria-checked", String(on));
      $("state-" + k).textContent = !g ? "Chưa chạy" : k === "style" && !g.look ? "Chưa có mẫu" : !g.steps[k] ? "Đang tắt" : k === "style" ? `Giống mẫu ${g.match}%` : hand ? "Đã chỉnh tay" : "Đã xong";
      $("state-" + k).className = !on ? "" : hand ? "hand-text" : "ok-text";
    }
    for (const k of Object.keys(CONTROLS)) { sliders[k].set(base.v[k], base.ai[k]); sliders[k].enable(!!c); }
    sliders.match.set(base.match, base.aiMatch);
    sliders.match.enable(!!g?.look);
    for (const zone in wheels) { wheels[zone].place(base.wheels[zone]); wheels[zone].level.set(base.wheels[zone][2] * 100, 0); wheels[zone].level.enable(!!c); }
    for (const id of ["gradeReset", "gradeCopy", "gradeSave"]) $(id).disabled = !g;
  }

  /* ---------- Biểu đồ ---------- */
  $("scopesToggle").addEventListener("click", () => { scopes = !scopes; $("scopes").hidden = !scopes; $("scopesToggle").setAttribute("aria-pressed", String(scopes)); scopeAt = 0; onFrame(); });
  const small = Object.assign(document.createElement("canvas"), { width: 256, height: 144 }), sx = small.getContext("2d", { willReadFrequently: true });
  function onFrame() {
    if (!scopes || state.step !== 3 || performance.now() - scopeAt < 110) return;
    scopeAt = performance.now();
    sx.drawImage(api.preview.layer, 0, 0, 256, 144);
    const d = sx.getImageData(0, 0, 256, 144).data;
    trace($("scopeWave"), (add, W, H) => { for (let i = 0, n = 0; i < d.length; i += 4, n++) add(n % 256, (1 - (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255) * (H - 1), 150, 210, 190); });
    trace($("scopeParade"), (add, W, H) => { for (let i = 0, n = 0; i < d.length; i += 4, n++) for (let k = 0; k < 3; k++) add(k * 86 + (n % 256) * 0.32, (1 - d[i + k] / 255) * (H - 1), k === 0 ? 255 : 40, k === 1 ? 230 : 50, k === 2 ? 255 : 50); });
    trace($("scopeVector"), (add, W, H) => { for (let i = 0; i < d.length; i += 8) { const [, a, b] = toLab(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); add(W / 2 + a * 0.75, H / 2 - b * 0.75, d[i] * 0.6 + 60, d[i + 1] * 0.6 + 60, d[i + 2] * 0.6 + 60); } }, true);
  }
  function trace(canvas, plot, round) {
    const x = canvas.getContext("2d"), W = canvas.width, H = canvas.height, sum = new Float32Array(W * H * 3), im = x.createImageData(W, H);
    plot((px, py, r, g, b) => { const i = ((py | 0) * W + (px | 0)) * 3; if (i >= 0 && i < sum.length) { sum[i] += r; sum[i + 1] += g; sum[i + 2] += b; } }, W, H);
    for (let i = 0, j = 0; i < sum.length; i += 3, j += 4) { for (let k = 0; k < 3; k++) im.data[j + k] = 14 + 230 * (1 - Math.exp(-sum[i + k] / 900)); im.data[j + 3] = 255; }
    x.putImageData(im, 0, 0);
    x.strokeStyle = "#ffffff26";
    x.beginPath();
    if (round) { x.arc(W / 2, H / 2, 35, 0, 7); x.moveTo(W / 2 + 68, H / 2); x.arc(W / 2, H / 2, 68, 0, 7); x.moveTo(W / 2, 4); x.lineTo(W / 2, H - 4); x.moveTo(4, H / 2); x.lineTo(W - 4, H / 2); }
    else for (const p of [0.25, 0.5, 0.75]) { x.moveTo(0, H * p); x.lineTo(W, H * p); }
    x.stroke();
  }
  ready = true;
  /* Công thức dựng gọi: cân từng cảnh rồi phủ tông của công thức. */
  async function applyRecipe(recipe, say, bar, signal) {
    const list = clips().filter(c => !c.pinned || !c.grade), found = [];
    for (const [i, c] of list.entries()) { say(`Đang lên màu “${recipe.name}”: cảnh ${i + 1}/${list.length}…`); bar(i / list.length); found.push([c, await measure(c, signal)]); }
    if (recipe.look) state.look = { name: recipe.look.name || recipe.name, fileId: null, stats: recipe.look.stats };
    for (const [c, px] of found) c.grade = recipeGrade(px, recipe);
  }
  /* Thống kê màu của một video mẫu, để cất vào công thức. */
  async function readStats(file, signal) { const px = await samplePixels(api.getUrl(file), "video", [0.12, 0.31, 0.5, 0.69, 0.88].map(p => p * file.duration), signal, true); return px.length < 300 ? null : labStats(px); }
  /* Phần Màu của Tự dựng: cân từng cảnh cho đều nhau rồi phủ lớp màu lên trên. Lớp màu người dùng tự thêm được giữ lại. */
  async function autoLayer(tone, say, bar, signal) {
    const list = clips().filter(c => !c.pinned), end = api.contentEnd(), found = [];
    if (tone === "look") await needLook(say, signal);
    for (const [i, c] of list.entries()) { say(`Đang cân sáng cho đều: cảnh ${i + 1}/${list.length}…`); bar(i / list.length); found.push([c, c.grade?.px || await measure(c, signal)]); }
    for (const [c, px] of found) c.grade = c.grade && isManual(c.grade) ? { ...c.grade, px, look: null, match: 0, aiMatch: 0 } : newGrade(px, null);
    state.clips = state.clips.filter(c => !(isLayer(c) && c.auto));
    if (tone === "balance") return;
    if (tone === "acts") for (const a of toneActs(clips().slice(1).map(c => c.start), end)) api.placeAdjust("color", { ...a, auto: true });
    else if (tone === "look") { say("Đang chép màu của mẫu…"); const px = await under({ start: 0, duration: end }, signal); api.placeAdjust("color", { tone: "look:" + state.look.fileId, name: "Màu mẫu " + state.look.name, grade: layerGrade({ look: state.look.stats, px }), start: 0, duration: end, whole: true, auto: true }); }
    else api.placeAdjust("color", { tone: TONES[tone] ? tone : "warm", start: 0, duration: end, whole: true, auto: true });
  }
  return { applyRecipe, readStats, autoLayer, setLook, lutOf, render, onFrame, manual: c => isManual(c.grade), onThumb: id => { for (const b of $("gradeClips").querySelectorAll("[data-clip]")) { const c = api.getClip(b.dataset.clip), url = c?.fileId === id && api.thumbAt(api.getFile(id), c.sourceIn + api.spanOf(c) / 2); if (url) b.querySelector(".thumb").style.backgroundImage = `url(${url})`; } } };
}
