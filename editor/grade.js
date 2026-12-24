/* Bước 3 · Chỉnh màu thông minh: cân trắng → cân sáng → áp màu mẫu, chỉnh tay, vòng màu, biểu đồ và LUT. */
import { $, el, esc, slider, toast, pickFiles, dropZone, trackPointer } from "./ui.js";
import { CONTROLS, newGrade, isManual, suggest, suggested, recipeGrade, buildLut, labStats, similarity, transferGrade, zeroWheels, wheelRgb, toLab } from "./color.js";
import { samplePixels } from "./media.js";

const PRESETS = "liscine-color-presets", WHEELS = { shadows: "Vùng tối", mid: "Vùng trung gian", high: "Vùng sáng" };
const STEPS = [["wb", "Bước 1: Cân bằng trắng tự động", ["temp", "tint"]], ["light", "Bước 2: Tự động cân sáng", ["exposure", "contrast", "highlights", "shadows", "whites", "blacks"]], ["style", "Bước 3: Áp phong cách màu mẫu", []]];
const readPresets = () => { try { return JSON.parse(localStorage.getItem(PRESETS)) || []; } catch { return []; } };

export function initGrade(api) {
  const { state } = api, luts = new WeakMap(), sliders = {};
  let live = false, scopes = false, scopeAt = 0, ready = false;
  const clips = () => state.clips.filter(api.isVisual).sort((a, b) => a.start - b.start), current = () => { const c = api.getClip(state.selected); return c && api.isVisual(c) ? c : null; };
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
  $("colorLeft").innerHTML = `<details open><summary>Các cảnh</summary><button type="button" class="ai-btn wide" id="gradeAll">✦ Tự chỉnh màu toàn bộ</button><div id="gradeClips" class="grade-clips"></div></details>
    <details open><summary>Màu mẫu</summary><button type="button" class="drop" id="lookPick"></button><p class="hint" id="lookNote"></p></details>
    <details open><summary>Bộ màu riêng</summary><div id="presetList"></div></details>`;
  $("colorRight").innerHTML = `<div class="hand" id="gradeHand" hidden><span class="badge">Đã chỉnh tay</span></div><p class="hint" id="gradeHint"></p>
    <details open><summary>Phong cách mẫu</summary><div id="matchHost"></div><p class="hint">Độ sáng chỉ đi theo mẫu một phần, để cảnh không bị tối hay bệt.</p></details>
    <details open><summary>Cơ bản</summary><div id="basicHost"></div></details>
    <details><summary>Vòng màu</summary><div class="wheels" id="wheelHost"></div></details>
    <div class="stack"><button type="button" class="btn wide" id="gradeReset">Quay về gợi ý của AI</button><button type="button" class="btn wide" id="gradeCopy">Sao chép màu cho các cảnh tương tự</button><button type="button" class="btn wide" id="gradeSave">Lưu thành bộ màu riêng</button></div>`;

  let begun = false;
  const start = () => { if (!begun) { api.checkpoint(); begun = true; } live = true; };
  const finish = () => { live = false; begun = false; render(); api.refresh(); };
  sliders.match = slider({ id: "grade-match", label: "Mức độ giống mẫu", min: 0, max: 100, unit: "%", onStart: start, onInput: v => { const c = current(); if (c) { change(c, { match: v }); api.paint(); } }, onEnd: finish });
  $("matchHost").append(sliders.match.el);
  for (const [k, [label, min, max, step]] of Object.entries(CONTROLS)) {
    sliders[k] = slider({ id: "grade-" + k, label, min, max, step, plus: true, onStart: start, onInput: v => { const c = current(); if (c) { change(c, { v: { ...(c.grade || newGrade()).v, [k]: v } }); api.paint(); } }, onEnd: finish });
    $("basicHost").append(sliders[k].el);
  }
  const wheels = {};
  for (const [zone, label] of Object.entries(WHEELS)) {
    const box = el(`<div class="wheel-box"><b>${label}</b><div class="wheel" role="slider" tabindex="0" aria-label="Vòng màu ${label}" aria-valuetext="Trung tính"><canvas width="120" height="120"></canvas><i></i></div></div>`), disc = box.querySelector(".wheel"), knob = box.querySelector("i");
    const level = slider({ id: "wheel-" + zone, label: "Độ sáng", min: -100, max: 100, plus: true, onStart: start, onInput: v => put(w => [w[0], w[1], v / 100]), onEnd: finish });
    box.append(level.el);
    const put = fn => { const c = current(); if (!c) return; const g = c.grade || newGrade(); change(c, { wheels: { ...g.wheels, [zone]: fn(g.wheels[zone]) } }); place(c.grade.wheels[zone]); api.paint(); };
    const place = w => { knob.style.left = 50 + w[0] * 50 + "%"; knob.style.top = 50 - w[1] * 50 + "%"; box.classList.toggle("edited", w.some(Boolean)); };
    disc.addEventListener("pointerdown", e => {
      if (!current()) return;
      e.preventDefault();
      const r = disc.getBoundingClientRect(), move = ev => { let x = (ev.clientX - r.left) / r.width * 2 - 1, y = 1 - (ev.clientY - r.top) / r.height * 2; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } if (n < 0.06) x = y = 0; put(w => [x, y, w[2]]); };
      start();
      move(e);
      trackPointer(disc, e, move, finish);
    });
    disc.addEventListener("dblclick", () => { if (!current()) return; start(); put(w => [0, 0, w[2]]); finish(); });
    disc.addEventListener("keydown", e => { const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key]; if (!d || !current()) return; e.preventDefault(); start(); put(w => { const x = w[0] + d[0], y = w[1] + d[1], n = Math.max(1, Math.hypot(x, y)); return [x / n, y / n, w[2]]; }); finish(); });
    const g = box.querySelector("canvas").getContext("2d"), im = g.createImageData(120, 120);
    for (let y = 0; y < 120; y++) for (let x = 0; x < 120; x++) { const dx = (x - 59.5) / 59.5, dy = (59.5 - y) / 59.5, n = Math.hypot(dx, dy), d = wheelRgb(dx, dy), i = (y * 120 + x) * 4; for (let k = 0; k < 3; k++) im.data[i + k] = 70 + d[k] * 150; im.data[i + 3] = 255 * Math.min(1, Math.max(0, (1 - n) * 40)); }
    g.putImageData(im, 0, 0);
    wheels[zone] = { place, level };
    $("wheelHost").append(box);
  }

  /* ---------- Phân tích ---------- */
  async function measure(c, signal) {
    const file = api.getFile(c.fileId), span = api.spanOf(c), times = c.kind === "image" ? [0] : [0.1, 0.35, 0.6, 0.85].map(p => c.sourceIn + span * p);
    return samplePixels(api.getUrl(file), c.kind, times, signal);
  }
  /* Đo lại gợi ý nhưng giữ phần người dùng đã chỉnh tay. */
  function analysed(old, px) {
    const fresh = newGrade(px, state.look?.stats || null);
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
  async function readLook(file, signal) {
    const kind = api.kindOf(file.type), times = kind === "image" ? [0] : [0.12, 0.31, 0.5, 0.69, 0.88].map(p => p * file.duration), px = await samplePixels(api.getUrl(file), kind, times, signal, true);
    if (px.length < 300) throw new Error("Mẫu màu quá tối hoặc không đọc được.");
    state.look = { name: file.name, fileId: file.id, stats: labStats(px) };
  }
  const relook = () => { for (const c of clips()) if (c.grade) change(c, { look: state.look?.stats || null, match: c.grade.match !== c.grade.aiMatch ? c.grade.match : state.look ? 70 : 0, aiMatch: state.look ? 70 : 0 }); };
  async function setLook(list) {
    const [file] = await api.readFiles(list.slice(0, 1), "look");
    if (!file) return;
    if (api.kindOf(file.type) === "audio") { state.files = state.files.filter(f => f !== file); toast("Mẫu màu phải là video hoặc ảnh."); return; }
    await api.job(async (say, bar, signal) => { say("Đang đọc màu của mẫu…"); api.checkpoint(); await readLook(file, signal); relook(); });
    api.refresh();
    api.syncReference();
  }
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
    const ai = c.grade.px ? suggest(c.grade.px) : c.grade.ai;
    change(c, { ai, v: suggested({ ai, base: c.grade.base }), wheels: { ...zeroWheels(), ...structuredClone(c.grade.base?.wheels || {}) }, match: c.grade.aiMatch, steps: { wb: true, light: true, style: true } });
    api.refresh();
    toast("Đã quay về gợi ý của AI.");
  });
  $("gradeCopy").addEventListener("click", async () => {
    const c = current();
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
        if (!c.grade?.px && !await api.job(async (say, bar, signal) => gradeClips([c], say, bar, signal))) return;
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
    $("lookPick").innerHTML = look ? `<b>✓ ${esc(look.name)}</b><small>Chạm để đổi mẫu màu</small>` : "<b>＋ Chọn video hoặc ảnh màu mẫu</b><small>LisCine lấy tông màu từ đây</small>";
    $("lookNote").textContent = look ? "" : sample ? `Chưa chọn riêng, sẽ dùng video dựng mẫu “${sample.name}”.` : "";
    $("gradeHint").textContent = !c ? "Chọn một cảnh để chỉnh màu." : !g ? "Cảnh này chưa chỉnh. Bấm “Tự chỉnh màu toàn bộ”, hoặc kéo thanh trượt để chỉnh tay." : "";
    $("gradeHand").hidden = !isManual(g);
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
  return { applyRecipe, readStats, lutOf, render, onFrame, manual: c => isManual(c.grade), onThumb: id => { for (const b of $("gradeClips").querySelectorAll("[data-clip]")) { const c = api.getClip(b.dataset.clip), url = c?.fileId === id && api.thumbAt(api.getFile(id), c.sourceIn + api.spanOf(c) / 2); if (url) b.querySelector(".thumb").style.backgroundImage = `url(${url})`; } } };
}
