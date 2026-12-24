/* Bước 1 · Tiền kỳ & Kịch bản: bóc tách, treatment, storyboard, lịch quay. */
import { $, el, esc, uid, ICONS, optionList, toast, dropZone, pickFiles, trackPointer, fileName } from "./ui.js";
import { readScript, parseScript } from "./script.js";
import { drawSketch, SIZES, ANGLES, MOVES } from "./sketch.js";
import { loadImage, contactSheets, imageThumb, samplePixels } from "./media.js";
import { suggest, labStats } from "./color.js";
import { planProject, rewriteTreatment, boardProject, TYPES, SECTIONS } from "./prep-ai.js";
import { AiError } from "./gemini.js";

const TABS = { script: "Bóc tách", treatment: "Ý tưởng", board: "Phân cảnh", sheet: "Lịch quay" };
const ROLES = { site: "Ảnh hiện trường", ref: "Ảnh tham khảo", prop: "Đạo cụ / sản phẩm" };
const same = options => Object.fromEntries(options.map(x => [x, x]));
const blank = () => ({ type: "marketing", brief: "", scriptName: "", script: "", photos: [], scenes: [], notes: [], styles: [], treatment: { style: "", sections: [] }, shots: [], sheet: { date: "", call: "07:00", location: "", contact: "", minutes: 20, note: "", crew: [], gear: [] }, model: "" });
/* Nhớ bản AI viết để biết ô nào đã chỉnh tay và khôi phục được. */
const withAi = (o, keys) => ({ id: uid(), ...o, _ai: structuredClone(Object.fromEntries(keys.map(k => [k, o[k]]))) });
const SCENE_KEYS = ["title", "place", "time", "summary", "characters", "props", "note"], SHOT_KEYS = ["desc", "size", "angle", "move", "people", "dialogue", "seconds", "photo", "image"];
const edited = (o, k) => !!o._ai && k in o._ai && JSON.stringify(o[k] ?? null) !== JSON.stringify(o._ai[k] ?? null);
const anyEdited = o => !!o._ai && Object.keys(o._ai).some(k => edited(o, k));

export function initPrep(api) {
  const { state } = api, root = $("stepPrep"), pictures = new Map();
  let tab = "script";
  const P = () => state.pre ||= blank();
  root.innerHTML = `<aside class="panel left scroll" id="prepLeft">
      <div class="types" id="prepTypes" role="radiogroup" aria-label="Loại dự án"></div>
      <details open><summary>Kịch bản</summary><button type="button" class="drop" id="scriptPick"><b>＋ Thả kịch bản</b><small>PDF, Word (.docx) hoặc văn bản</small></button><textarea id="scriptText" rows="5" placeholder="Hoặc dán, gõ kịch bản, ý tưởng vào đây" aria-label="Nội dung kịch bản"></textarea></details>
      <details open><summary>Tư liệu thực tế hiện trường</summary><button type="button" class="drop" id="sitePick"><b>＋ Ảnh chụp thật tại chỗ</b><small>Mặt tiền, góc hẹp, ánh sáng, không gian quay</small></button><div class="photos" data-role="site"></div>
        <label class="field"><span>Ghi chú yêu cầu của khách / đạo diễn</span><textarea id="prepBrief" rows="3" maxlength="1500" placeholder="Ví dụ: quán mở cửa lúc 7 giờ, không quay khu bếp"></textarea></label></details>
      <details><summary>Ảnh tham khảo / moodboard</summary><button type="button" class="drop" id="refPick"><b>＋ Ảnh tham khảo</b></button><div class="photos" data-role="ref"></div></details>
      <details><summary>Đạo cụ / sản phẩm mẫu</summary><button type="button" class="drop" id="propPick"><b>＋ Ảnh đạo cụ, sản phẩm</b></button><div class="photos" data-role="prop"></div></details>
      <div class="stick"><button type="button" class="ai-btn wide" id="prepRun">✦ Bắt đầu phân tích AI</button><p class="hint" id="prepMode"></p></div></aside>
    <section class="panel center"><div class="bar"><div class="seg tabs" role="tablist">${Object.entries(TABS).map(([k, v]) => `<button type="button" role="tab" data-tab="${k}">${v}</button>`).join("")}</div></div>
      <div class="job" id="prepJob" hidden><span id="prepJobText" role="status"></span><progress id="prepJobBar" max="1"></progress></div><div class="scroll pad" id="prepBody"></div></section>`;

  /* ---------- Đầu vào ---------- */
  const photosOf = role => P().photos.filter(p => p.role === role && api.getFile(p.fileId));
  async function addPhotos(role, files) {
    const added = (await api.readFiles(files, role)).filter(f => { if (api.kindOf(f.type) === "image") return true; state.files = state.files.filter(x => x !== f); toast("Chỉ nhận ảnh ở mục này."); return false; });
    if (!added.length) return;
    api.checkpoint();
    for (const f of added) P().photos.push({ id: uid(), fileId: f.id, role, note: "", facts: role === "site" ? await factsOf(f) : "" });
    api.markDirty();
    render();
  }
  /* Đo thật từ ảnh, không suy đoán nội dung. */
  async function factsOf(f) {
    try {
      const px = await samplePixels(api.getUrl(f), "image", [0]), { mean, std } = labStats(px), s = suggest(px), out = [];
      out.push(mean[0] < 35 ? "khá tối, cần thêm đèn" : mean[0] > 72 ? "rất sáng, dễ cháy" : "đủ sáng");
      if (s.temp < -14) out.push("ánh sáng ngả vàng"); else if (s.temp > 14) out.push("ánh sáng ngả xanh lạnh");
      if (std[0] > 27) out.push("chênh sáng mạnh");
      return out.join(", ");
    } catch { return ""; }
  }
  $("scriptPick").addEventListener("click", () => pickFiles(".pdf,.docx,.txt,.md,.fountain,application/pdf,text/plain", false, f => loadScript(f[0])));
  dropZone($("scriptPick"), files => { const images = files.filter(f => f.type.startsWith("image/")), doc = files.find(f => !f.type.startsWith("image/")); if (doc) loadScript(doc); if (images.length) addPhotos("ref", images); });
  async function loadScript(file) {
    try { toast("Đang đọc " + file.name + "…"); const text = await readScript(file); api.checkpoint(); Object.assign(P(), { script: text, scriptName: file.name }); render(); toast(`Đã đọc ${file.name}, ${text.split(/\s+/).length} chữ.`); }
    catch (e) { toast(e.message || "Không đọc được kịch bản."); }
  }
  for (const role of Object.keys(ROLES)) { $(role + "Pick").addEventListener("click", () => pickFiles("image/*", true, f => addPhotos(role, f))); dropZone($(role + "Pick"), f => addPhotos(role, f)); }
  /* Gõ liên tục trong một ô chỉ tạo một bước hoàn tác. */
  const typing = (node, apply) => { let kept = false; node.addEventListener("focus", () => { kept = false; }); node.addEventListener("input", () => { if (!kept) { api.checkpoint(); kept = true; } apply(node.value); api.markDirty(); }); };
  typing($("scriptText"), v => { P().script = v; });
  typing($("prepBrief"), v => { P().brief = v; });
  root.querySelector(".tabs").addEventListener("click", e => { const k = e.target.closest("[data-tab]")?.dataset.tab; if (k) { tab = k; renderBody(); } });

  /* ---------- Phân tích ---------- */
  async function aiInfo() {
    const p = P(), photos = p.photos.filter(x => api.getFile(x.fileId)).slice(0, 24), items = [];
    for (const [i, x] of photos.entries()) items.push({ label: "A" + (i + 1), url: await imageThumb(api.getUrl(api.getFile(x.fileId))) });
    return { type: p.type, brief: p.brief, script: p.script, photos, sheets: await contactSheets(items, 4, 3) };
  }
  async function work(steps) {
    $("prepJob").hidden = false;
    const say = (t, v) => { $("prepJobText").textContent = t; $("prepJobBar").value = v; };
    root.classList.add("busy");
    try { await steps(say); return true; }
    catch (e) { api.notify(e.message); toast(e.message); return false; }
    finally { $("prepJob").hidden = true; root.classList.remove("busy"); render(); }
  }
  const newShot = (o, ai = true) => ({ ...(ai ? withAi(o, SHOT_KEYS) : { id: uid(), ...o }), seed: 1 + Math.floor(Math.random() * 9999) });
  const crewRow = role => ({ id: uid(), role, name: "", phone: "", time: "" }), gearRow = name => ({ id: uid(), name, qty: "1", who: "" });
  function applyLocal(p) {
    p.scenes = parseScript(p.script).map(({ seconds, dialogue, ...s }) => ({ ...withAi({ ...s, note: "" }, SCENE_KEYS), dialogue, seconds }));
    p.notes = p.photos.filter(x => x.role === "site" && x.facts).map(x => ({ id: uid(), photo: x.id, text: "Đo từ ảnh: " + x.facts }));
    p.shots = p.scenes.map(s => newShot({ scene: s.id, desc: s.summary, size: "Toàn", angle: "Ngang tầm mắt", move: "Máy tĩnh", people: Math.min(4, s.characters.length), dialogue: s.dialogue, seconds: s.seconds, photo: "" }, false));
    p.treatment = { style: p.treatment.style, sections: SECTIONS.map(title => p.treatment.sections.find(x => x.title === title) || { id: uid(), title, body: "" }) };
    p.model = "";
  }
  async function analyse() {
    const p = P(), useAi = api.aiReady();
    if (!p.script.trim() && !(useAi && (p.brief.trim() || p.photos.length))) { toast(useAi ? "Hãy thêm kịch bản, ghi chú hoặc ảnh hiện trường trước." : "Hãy thêm kịch bản trước, hoặc bật AI để bắt đầu từ ảnh và ghi chú."); return; }
    if ((p.scenes.length || p.shots.length) && !confirm("Phân tích lại sẽ thay nội dung ở cả 4 mục, kể cả phần bạn đã sửa. Có thể hoàn tác. Tiếp tục?")) return;
    await work(async say => {
      say("Đang đọc kịch bản & hiện trường…", 0.1);
      const next = structuredClone(p);
      if (!useAi) { applyLocal(next); say("Đang vẽ storyboard…", 0.7); }
      else {
        const info = await aiInfo();
        say("Đang lên phương án & treatment…", 0.3);
        const plan = await planProject(info);
        if (!plan.scenes.length) throw new AiError("Gemini chưa bóc tách được cảnh nào, thử thêm kịch bản hoặc ghi chú rõ hơn");
        say("Đang vẽ storyboard…", 0.65);
        const board = await boardProject(info, plan);
        next.scenes = plan.scenes.map(s => withAi(s, SCENE_KEYS));
        next.notes = plan.siteNotes.map(n => ({ id: uid(), photo: info.photos[n.photo].id, text: n.text }));
        next.styles = plan.styles;
        next.treatment = { style: plan.treatment.style, sections: plan.treatment.sections.map(s => withAi(s, ["body"])) };
        next.shots = board.shots.map(s => newShot({ ...s, scene: next.scenes[s.scene].id, photo: info.photos[s.photo]?.role === "site" ? info.photos[s.photo].id : "" }));
        if (!next.sheet.crew.length) next.sheet.crew = board.crew.map(crewRow);
        if (!next.sheet.gear.length) next.sheet.gear = board.gear.map(gearRow);
        next.model = plan.model;
        if (plan.title && $("projectName").value === "Dự án chưa đặt tên") $("projectName").value = plan.title;
      }
      say("Đang tổng hợp call sheet…", 0.9);
      api.checkpoint();
      state.pre = next;
      api.markDirty();
      if (!useAi) toast("Đã bóc tách trên máy. Treatment cần bạn viết tay hoặc bật AI.");
    });
  }
  $("prepRun").addEventListener("click", analyse);

  /* ---------- Ô sửa được ---------- */
  function cell(o, key, { rows = 0, label, placeholder = "", type = "text", options = null, listy = false, after = null, number = false } = {}) {
    const box = el(`<label class="field${rows ? " tall" : ""}"><span>${esc(label)}<i class="dot" title="Đã chỉnh tay" hidden></i><button type="button" class="back" title="Khôi phục bản AI" aria-label="Khôi phục bản AI: ${esc(label)}" hidden>↺</button></span></label>`), read = () => listy ? (o[key] || []).join(", ") : String(o[key] ?? "");
    const input = options ? el(`<select>${optionList(options, o[key])}</select>`) : rows ? el(`<textarea rows="${rows}"></textarea>`) : el(`<input type="${type}">`);
    if (!options) { input.value = read(); input.placeholder = placeholder; }
    box.append(input);
    const mark = () => { const on = edited(o, key); box.querySelector(".dot").hidden = box.querySelector(".back").hidden = !on; box.closest("[data-item]")?.classList.toggle("edited", anyEdited(o)); };
    const apply = v => { o[key] = listy ? v.split(",").map(x => x.trim()).filter(Boolean) : number ? Math.max(0.5, parseFloat(v.replace?.(",", ".") ?? v) || 0.5) : v; mark(); };
    if (options) input.addEventListener("change", () => { api.checkpoint(); apply(input.value); after?.(); api.markDirty(); });
    else { typing(input, apply); input.addEventListener("change", () => after?.()); }
    box.querySelector(".back").addEventListener("click", e => { e.preventDefault(); api.checkpoint(); o[key] = structuredClone(o._ai[key]); if (options) input.value = o[key]; else input.value = read(); mark(); after?.(); });
    mark();
    return box;
  }
  const button = (text, fn, cls = "btn") => { const b = el(`<button type="button" class="${cls}">${esc(text)}</button>`); b.addEventListener("click", fn); return b; };
  const row = (...nodes) => { const d = el('<div class="row"></div>'); d.append(...nodes); return d; };
  const head = (title, note, ...actions) => { const h = el(`<div class="body-head"><div><h2>${esc(title)}</h2><p class="hint">${esc(note)}</p></div></div>`); h.append(...actions); return h; };
  const remove = (list, o) => { api.checkpoint(); list.splice(list.indexOf(o), 1); render(); };
  const photoOf = id => { const p = P().photos.find(x => x.id === id); return p && api.getFile(p.fileId) ? p : null; };
  const photoUrl = p => api.getUrl(api.getFile(p.fileId));
  const empty = (title, text) => el(`<div class="blank"><b>${esc(title)}</b><p>${esc(text)}</p></div>`);

  function viewScript(host) {
    const p = P();
    if (!p.scenes.length) { const blankPage = empty("Chưa có gì để bóc tách", "Thả kịch bản và ảnh hiện trường ở cột trái rồi bấm “Bắt đầu phân tích AI”."); blankPage.prepend(el('<img class="logo-card" src="assets/logo/liscine-logo.webp" alt="LisCine Production">')); host.append(blankPage); return; }
    host.append(head("Bóc tách kịch bản", `${p.scenes.length} cảnh · ${new Set(p.scenes.flatMap(s => s.characters)).size} nhân vật · ${new Set(p.scenes.map(s => s.place).filter(Boolean)).size} bối cảnh · ${new Set(p.scenes.flatMap(s => s.props)).size} đạo cụ`, button("＋ Thêm cảnh", () => { api.checkpoint(); p.scenes.push({ id: uid(), title: "Cảnh " + (p.scenes.length + 1), place: "", time: "", summary: "", characters: [], props: [], note: "" }); render(); })));
    const site = photosOf("site");
    if (site.length) {
      const box = el('<section class="card"><h3>Điểm lưu ý từ ảnh thực tế</h3><div class="site-notes"></div></section>');
      for (const x of site) {
        const line = el(`<div class="site-note"><img src="${photoUrl(x)}" alt=""><div></div></div>`), notes = p.notes.filter(n => n.photo === x.id);
        if (x.facts) line.lastChild.append(el(`<small class="hint">Đo từ ảnh: ${esc(x.facts)}</small>`));
        for (const n of notes) if (!n.text.startsWith("Đo từ ảnh: ")) line.lastChild.append(cell(n, "text", { rows: 2, label: "Lưu ý" }));
        if (!notes.some(n => !n.text.startsWith("Đo từ ảnh: "))) line.lastChild.append(button("＋ Thêm lưu ý", () => { api.checkpoint(); p.notes.push({ id: uid(), photo: x.id, text: "" }); render(); }));
        box.lastChild.append(line);
      }
      host.append(box);
    }
    for (const s of p.scenes) {
      const card = el('<article class="card" data-item></article>'), grid = el('<div class="grid3"></div>');
      grid.append(cell(s, "title", { label: "Cảnh" }), cell(s, "place", { label: "Bối cảnh", placeholder: "Chưa rõ" }), cell(s, "time", { label: "Thời gian", placeholder: "Ngày, đêm…" }));
      card.append(grid, cell(s, "summary", { rows: 3, label: "Tóm tắt" }), cell(s, "characters", { label: "Nhân vật", listy: true, placeholder: "Cách nhau bằng dấu phẩy" }), cell(s, "props", { label: "Đạo cụ", listy: true, placeholder: "Cách nhau bằng dấu phẩy" }), cell(s, "note", { rows: 2, label: "Lưu ý khi quay tại chỗ" }), row(el('<span class="badge only-edited">Đã chỉnh tay</span>'), button("Xóa cảnh", () => { api.checkpoint(); p.scenes = p.scenes.filter(x => x !== s); p.shots = p.shots.filter(x => x.scene !== s.id); render(); })));
      card.classList.toggle("edited", anyEdited(s));
      host.append(card);
    }
  }
  async function rewrite(style, section) {
    if (!api.aiReady()) { toast("Bật AI Gemini để viết lại tự động."); api.openAi(); return; }
    const p = P();
    await work(async say => {
      say("Đang lên phương án & treatment…", 0.4);
      const t = await rewriteTreatment(await aiInfo(), { style, section: section?.title, sections: p.treatment.sections });
      if (!t.sections.length) throw new AiError("Gemini chưa viết được mục này, thử lại sau");
      api.checkpoint();
      const now = P();
      if (section) { const target = now.treatment.sections.find(x => x.id === section.id); if (target) Object.assign(target, { body: t.sections[0].body, _ai: { body: t.sections[0].body } }); }
      else now.treatment = { style, sections: t.sections.map(s => withAi(s, ["body"])) };
    });
  }
  function viewTreatment(host) {
    const p = P(), t = p.treatment;
    if (!t.sections.length) { host.append(empty("Chưa có phương án", "Phương án sẽ dựa trên kịch bản và ảnh thật của địa điểm. Bạn cũng có thể tự viết."), button("Tự viết phương án", () => { api.checkpoint(); t.sections = SECTIONS.map(title => ({ id: uid(), title, body: "" })); render(); })); return; }
    host.append(head("Ý tưởng tổng thể", t.style ? "Phong cách: " + t.style : "Chưa chọn phong cách"));
    const styles = [...new Set([t.style, ...p.styles].filter(Boolean))], custom = el('<input type="text" maxlength="80" placeholder="Hoặc gõ phong cách khác" aria-label="Phong cách khác">');
    const box = el('<section class="card"><h3>Đổi phong cách đề xuất</h3><div class="chips"></div></section>');
    for (const s of styles) { const b = button(s, () => { if (s !== t.style) rewrite(s); }, "chip"); b.setAttribute("aria-pressed", String(s === t.style)); box.querySelector(".chips").append(b); }
    box.append(row(custom, button("✦ Viết lại theo phong cách này", () => { const v = custom.value.trim() || t.style; if (v) rewrite(v); else toast("Gõ một phong cách trước."); }, "ai-btn")));
    host.append(box);
    for (const s of t.sections) {
      const card = el('<article class="card" data-item></article>');
      card.append(cell(s, "body", { rows: 5, label: s.title, placeholder: "Viết phương án cho mục này" }), row(el('<span class="badge only-edited">Đã chỉnh tay</span>'), button("✦ Tạo lại đoạn này", () => rewrite(t.style || "tự nhiên", s), "btn violet")));
      card.classList.toggle("edited", anyEdited(s));
      host.append(card);
    }
  }

  /* ---------- Storyboard ---------- */
  async function shotUrl(s) {
    if (s.image && api.getFile(s.image)) return api.getUrl(api.getFile(s.image));
    const photo = photoOf(s.photo), key = [s.size, s.angle, s.move, s.people, s.seed, photo?.fileId].join("|");
    if (!pictures.has(key)) {
      if (pictures.size > 200) pictures.clear();
      pictures.set(key, (async () => drawSketch(s, photo ? await loadImage(photoUrl(photo)).catch(() => null) : null).toDataURL("image/jpeg", 0.85))());
    }
    return pictures.get(key);
  }
  const sceneName = s => P().scenes.find(x => x.id === s.scene)?.title || "Chưa gắn cảnh";
  function viewBoard(host) {
    const p = P(), total = p.shots.reduce((s, x) => s + x.seconds, 0);
    const add = button("＋ Thêm khung", () => { api.checkpoint(); p.shots.push(newShot({ scene: p.scenes.at(-1)?.id || "", desc: "", size: "Trung", angle: "Ngang tầm mắt", move: "Máy tĩnh", people: 1, dialogue: "", seconds: 3, photo: "" }, false)); render(); });
    if (!p.shots.length) { host.append(empty("Chưa có khung nào", "Phân tích kịch bản để tạo tự động, hoặc thêm khung bằng tay."), add); return; }
    host.append(head("Kịch bản phân cảnh", `${p.shots.length} khung · khoảng ${Math.round(total)} giây. Kéo ⠿ để đổi thứ tự. Ảnh là phác thảo LisCine tự vẽ trên ảnh hiện trường.`, add));
    const grid = el('<div class="board" id="board"></div>');
    p.shots.forEach((s, i) => grid.append(shotCard(p, s, i)));
    host.append(grid);
  }
  function shotCard(p, s, i) {
    const card = el(`<article class="card shot" data-item data-shot="${s.id}"><div class="shot-pic"><img alt="Phác thảo khung ${i + 1}: ${esc(s.size)}, ${esc(s.angle)}"><button type="button" class="grip" aria-label="Kéo để đổi thứ tự khung ${i + 1}">⠿</button><span class="tag l">${i + 1} · ${esc(sceneName(s))}</span></div></article>`), pic = card.querySelector("img");
    const redraw = () => shotUrl(s).then(u => { pic.src = u; });
    redraw();
    const site = photosOf("site"), photo = photoOf(s.photo);
    if (photo) card.querySelector(".shot-pic").append(el(`<img class="mini" src="${photoUrl(photo)}" alt="Ảnh hiện trường" title="Ảnh hiện trường">`));
    const grid = el('<div class="grid2"></div>');
    grid.append(cell(s, "size", { label: "Cỡ cảnh", options: same(SIZES), after: redraw }), cell(s, "angle", { label: "Góc máy", options: same(ANGLES), after: redraw }), cell(s, "move", { label: "Chuyển động máy", options: same(MOVES), after: redraw }), cell(s, "seconds", { label: "Thời lượng (giây)", type: "number", number: true }));
    if (p.scenes.length) grid.append(cell(s, "scene", { label: "Thuộc cảnh", options: Object.fromEntries(p.scenes.map(x => [x.id, x.title])), after: render }));
    if (site.length) grid.append(cell(s, "photo", { label: "Ảnh hiện trường", options: Object.fromEntries([["", "Không dùng"], ...site.map((x, n) => [x.id, x.note.slice(0, 30) || "Ảnh " + (n + 1)])]), after: render }));
    const move = d => { const to = i + d; if (to < 0 || to >= p.shots.length) return; api.checkpoint(); p.shots.splice(to, 0, p.shots.splice(i, 1)[0]); render(); };
    card.append(cell(s, "desc", { rows: 3, label: "Mô tả" }), grid, cell(s, "dialogue", { rows: 2, label: "Thoại" }),
      row(button("Tạo lại ảnh", () => { api.checkpoint(); s.seed = 1 + Math.floor(Math.random() * 9999); s.image = undefined; redraw(); }), button("Dùng ảnh khác", () => pickFiles("image/*", false, async f => { const [file] = await api.readFiles(f, "frame"); if (file && api.kindOf(file.type) === "image") { api.checkpoint(); s.image = file.id; redraw(); } })), button("↑", () => move(-1), "icon"), button("↓", () => move(1), "icon"), button("Xóa", () => remove(p.shots, s))), el('<span class="badge only-edited">Đã chỉnh tay</span>'));
    card.classList.toggle("edited", anyEdited(s));
    card.querySelector(".grip").addEventListener("pointerdown", e => {
      e.preventDefault();
      card.classList.add("moving");
      const board = card.parentElement;
      trackPointer(e.currentTarget, e, ev => {
        const over = document.elementsFromPoint(ev.clientX, ev.clientY).map(x => x.closest?.(".shot")).find(x => x && x !== card);
        if (!over) return;
        const list = [...board.children];
        board.insertBefore(card, list.indexOf(over) > list.indexOf(card) ? over.nextSibling : over);
      }, () => {
        card.classList.remove("moving");
        const order = [...board.children].map(x => x.dataset.shot);
        if (order.join() === p.shots.map(x => x.id).join()) return;
        api.checkpoint();
        p.shots.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
        render();
      });
    });
    return card;
  }

  /* ---------- Lịch quay ---------- */
  const clock = minutes => { const m = (minutes % 1440 + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(Math.round(m % 60)).padStart(2, "0"); };
  function schedule(p) {
    const [h, m] = (p.sheet.call || "07:00").split(":").map(Number);
    /* 30 phút đầu để tập trung và dựng đèn. */
    let at = h * 60 + m + 30;
    return p.shots.map(s => { const from = at; at += Number(s.setup ?? p.sheet.minutes) || 20; return { shot: s, from: clock(from), to: clock(at) }; });
  }
  function viewSheet(host) {
    const p = P(), sheet = p.sheet;
    if (!p.shots.length) { host.append(empty("Chưa có lịch quay", "Lịch quay lấy từ kịch bản và storyboard. Tạo storyboard trước.")); return; }
    host.append(head("Lịch quay", "Đồng bộ từ kịch bản và storyboard. Đổi ở đó thì lịch cập nhật theo.", button("Xuất PDF / In lịch quay", printSheet), button("Chuyển sang Dựng phim →", handOff, "go")));
    const info = el('<section class="card"><h3>Thông tin chung</h3><div class="grid3"></div></section>');
    info.lastChild.append(cell(sheet, "date", { label: "Ngày quay", type: "date" }), cell(sheet, "call", { label: "Giờ tập trung", type: "time", after: render }), cell(sheet, "minutes", { label: "Phút cho mỗi khung", type: "number", number: true, after: render }), cell(sheet, "location", { label: "Địa điểm", placeholder: "Địa chỉ quay" }), cell(sheet, "contact", { label: "Liên hệ hiện trường", placeholder: "Tên, số điện thoại" }), cell(sheet, "note", { label: "Lưu ý chung" }));
    host.append(info);
    const table = el('<section class="card"><h3>Trình tự quay</h3><div class="rows"></div></section>');
    for (const [i, { shot: s, from, to }] of schedule(p).entries()) {
      const scene = p.scenes.find(x => x.id === s.scene), photo = photoOf(s.photo), line = el(`<div class="sheet-row"><div class="mono when">${from}<br>${to}</div><figure><img class="frame-pic" alt="Khung ${i + 1}"><figcaption>Khung ${i + 1}</figcaption></figure><figure>${photo ? `<img src="${photoUrl(photo)}" alt="Bối cảnh thật">` : '<div class="no-pic">Chưa có ảnh bối cảnh</div>'}<figcaption>Bối cảnh thật</figcaption></figure><div class="what"><b>${esc(sceneName(s))}${scene?.place ? " · " + esc(scene.place) : ""}</b><p>${esc(s.desc)}</p><small>${esc([s.size, s.angle, s.move].join(" · "))}</small><small>${esc([scene?.characters.join(", "), scene?.props.length ? "Đạo cụ: " + scene.props.join(", ") : ""].filter(Boolean).join(" · "))}</small></div></div>`);
      shotUrl(s).then(u => { line.querySelector(".frame-pic").src = u; });
      s.setup ??= undefined;
      const time = cell({ get setup() { return s.setup ?? sheet.minutes; }, set setup(v) { s.setup = v; } }, "setup", { label: "Phút", type: "number", number: true, after: render });
      line.append(time);
      table.lastChild.append(line);
    }
    host.append(table);
    const props = photosOf("prop");
    const gallery = el(`<section class="card"><h3>Đạo cụ / sản phẩm mẫu</h3>${props.length ? `<div class="gallery">${props.map(x => `<figure><img src="${photoUrl(x)}" alt=""><figcaption>${esc(x.note || "Đạo cụ")}</figcaption></figure>`).join("")}</div>` : '<p class="hint">Thêm ảnh đạo cụ, sản phẩm ở cột trái để hiện trong lịch quay.</p>'}</section>`);
    host.append(gallery);
    for (const [key, title, columns, make] of [["crew", "Nhân sự", [["role", "Vai trò"], ["name", "Họ tên"], ["phone", "Điện thoại"], ["time", "Giờ có mặt"]], () => crewRow("")], ["gear", "Thiết bị", [["name", "Thiết bị"], ["qty", "Số lượng"], ["who", "Người phụ trách"]], () => gearRow("")]]) {
      const box = el(`<section class="card"><h3>${title}</h3><div class="rows"></div></section>`);
      for (const r of sheet[key]) { const line = el('<div class="line"></div>'); for (const [k, label] of columns) line.append(cell(r, k, { label })); line.append(button("×", () => remove(sheet[key], r), "icon")); box.lastChild.append(line); }
      box.append(button("＋ Thêm " + title.toLowerCase(), () => { api.checkpoint(); sheet[key].push(make()); render(); }));
      host.append(box);
    }
  }
  async function printSheet() {
    const p = P(), sheet = p.sheet;
    if (!p.shots.length) { toast("Chưa có lịch quay để in."); return; }
    const rows = [], filled = (list, keys) => list.filter(r => keys.some(k => r[k]));
    for (const [i, { shot: s, from, to }] of schedule(p).entries()) {
      const scene = p.scenes.find(x => x.id === s.scene), photo = photoOf(s.photo);
      rows.push(`<tr><td>${from}<br>${to}</td><td><img src="${await shotUrl(s)}"><br>Khung ${i + 1}</td><td>${photo ? `<img src="${photoUrl(photo)}">${photo.note ? "<br>" + esc(photo.note) : ""}` : "Chưa có ảnh"}</td><td><b>${esc(sceneName(s))}${scene?.place ? " · " + esc(scene.place) : ""}</b><br>${esc(s.desc)}<br><i>${esc([s.size, s.angle, s.move].join(" · "))}</i>${s.dialogue ? "<br>Thoại: " + esc(s.dialogue) : ""}</td><td>${esc(scene?.characters.join(", ") || "")}</td><td>${esc(scene?.props.join(", ") || "")}</td></tr>`);
    }
    const props = photosOf("prop"), crew = filled(sheet.crew, ["role", "name"]), gear = filled(sheet.gear, ["name"]), date = sheet.date ? sheet.date.split("-").reverse().join("/") : "Chưa chốt";
    $("sheetPrint").innerHTML = `<img class="print-logo" src="assets/logo/liscine-logo.webp" alt=""><h1>LỊCH QUAY · ${esc($("projectName").value)}</h1><p>${esc(TYPES[p.type])} · Ngày quay: <b>${date}</b> · Tập trung: <b>${esc(sheet.call)}</b></p><p>Địa điểm: <b>${esc(sheet.location || "Chưa điền")}</b>${sheet.contact ? " · Liên hệ: " + esc(sheet.contact) : ""}</p>${sheet.note ? `<p>Lưu ý: ${esc(sheet.note)}</p>` : ""}
      <table><thead><tr><th>Giờ</th><th>Khung hình</th><th>Bối cảnh thật</th><th>Nội dung</th><th>Diễn viên</th><th>Đạo cụ</th></tr></thead><tbody>${rows.join("")}</tbody></table>
      ${props.length ? `<h2>Đạo cụ / sản phẩm mẫu</h2><div class="gallery">${props.map(x => `<figure><img src="${photoUrl(x)}"><figcaption>${esc(x.note)}</figcaption></figure>`).join("")}</div>` : ""}
      ${crew.length ? `<h2>Nhân sự</h2><table><tr><th>Vai trò</th><th>Họ tên</th><th>Điện thoại</th><th>Giờ có mặt</th></tr>${crew.map(r => `<tr><td>${esc(r.role)}</td><td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td>${esc(r.time)}</td></tr>`).join("")}</table>` : ""}
      ${gear.length ? `<h2>Thiết bị</h2><table><tr><th>Thiết bị</th><th>Số lượng</th><th>Phụ trách</th></tr>${gear.map(r => `<tr><td>${esc(r.name)}</td><td>${esc(r.qty)}</td><td>${esc(r.who)}</td></tr>`).join("")}</table>` : ""}`;
    await Promise.all([...$("sheetPrint").querySelectorAll("img")].map(i => i.decode().catch(() => {})));
    const title = document.title;
    document.title = fileName("Lich quay " + $("projectName").value);
    window.print();
    document.title = title;
  }
  /* Đưa storyboard sang bước 2 thành các cảnh tạm đúng thời lượng, thay dần bằng file quay thật. */
  async function handOff() {
    const p = P();
    if (state.clips.length && !confirm("Dòng thời gian ở bước 2 đang có cảnh. Thay bằng phân cảnh này? Có thể hoàn tác.")) return;
    await work(async say => {
      const files = [];
      for (const [i, s] of p.shots.entries()) {
        say(`Đang chuyển khung ${i + 1}/${p.shots.length}…`, i / p.shots.length);
        const kept = s.image && api.getFile(s.image);
        if (kept) { files.push(kept); continue; }
        const blob = await (await fetch(await shotUrl(s))).blob();
        files.push({ id: uid(), name: `Khung ${i + 1}.jpg`, type: blob.type, size: blob.size, blob, url: null, duration: null, role: "sketch", width: 640, height: 360 });
      }
      api.checkpoint();
      const v = state.tracks.find(t => t.kind === "video"), t = state.tracks.find(x => x.kind === "text");
      let at = 0;
      const clips = [];
      p.shots.forEach((s, i) => {
        const f = files[i], name = `Khung ${i + 1} · ${sceneName(s)}`;
        clips.push({ id: uid(), fileId: f.id, name, trackId: v.id, start: at, duration: s.seconds, sourceIn: 0, sourceOut: s.seconds, kind: "image", slot: i, fit: "contain", transition: "none", why: `${name}: ${[s.size, s.angle, s.move].join(", ")}. ${s.desc}`.slice(0, 300) });
        if (s.dialogue) clips.push({ id: uid(), fileId: null, name: "Thoại", kind: "text", trackId: t.id, start: at, duration: s.seconds, sourceIn: 0, sourceOut: s.seconds, text: s.dialogue.slice(0, 200), position: "bottom", look: "box", size: 5, color: "#ffffff" });
        at += s.seconds;
      });
      for (const f of files) if (!state.files.includes(f)) state.files.push(f);
      Object.assign(state, { clips, selected: clips[0].id, playhead: 0, auto: state.auto ? { ...state.auto, beat: null } : null });
      for (const f of files) f.thumbs ||= [{ t: 0, url: await imageThumb(api.getUrl(f)) }];
      api.recalcDuration();
    });
    api.goStep(2);
    api.fitZoom();
    toast("Đã chuyển phân cảnh. Chọn từng khung rồi bấm “Thay clip” để đưa file quay thật vào.");
  }

  /* ---------- Vẽ ---------- */
  function renderPhotos() {
    for (const host of root.querySelectorAll(".photos")) {
      host.replaceChildren();
      for (const x of photosOf(host.dataset.role)) {
        const item = el(`<div class="photo"><img src="${photoUrl(x)}" alt=""><div><input type="text" maxlength="200" placeholder="Ghi chú ảnh" aria-label="Ghi chú ảnh">${x.facts ? `<small class="hint">${esc(x.facts)}</small>` : ""}</div><button type="button" class="icon" aria-label="Bỏ ảnh">×</button></div>`), input = item.querySelector("input");
        input.value = x.note;
        typing(input, v => { x.note = v; });
        item.querySelector("button").addEventListener("click", () => { api.checkpoint(); const p = P(); p.photos = p.photos.filter(y => y.id !== x.id); render(); });
        host.append(item);
      }
    }
  }
  function renderBody() {
    for (const b of root.querySelectorAll("[data-tab]")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
    const host = $("prepBody"), at = host.scrollTop, before = host.dataset.tab;
    host.replaceChildren();
    ({ script: viewScript, treatment: viewTreatment, board: viewBoard, sheet: viewSheet })[tab](host);
    host.dataset.tab = tab;
    host.scrollTop = before === tab ? at : 0;
  }
  function render() {
    if (state.step !== 1) return;
    const p = state.pre || blank(), types = $("prepTypes");
    types.innerHTML = Object.entries(TYPES).map(([k, v]) => `<button type="button" role="radio" data-type="${k}" aria-checked="${k === p.type}" title="${v}" aria-label="${v}">${ICONS[{ marketing: "star", mv: "note", film: "film" }[k]]}<span>${{ marketing: "Quảng cáo", mv: "MV", film: "Phim" }[k]}</span></button>`).join("");
    for (const b of types.children) b.addEventListener("click", () => { api.checkpoint(); P().type = b.dataset.type; if (state.auto) state.auto = { ...state.auto, type: b.dataset.type }; render(); });
    $("scriptPick").innerHTML = p.scriptName ? `<b>✓ ${esc(p.scriptName)}</b><small>Chạm để đổi kịch bản</small>` : "<b>＋ Thả kịch bản</b><small>PDF, Word (.docx) hoặc văn bản</small>";
    if (document.activeElement !== $("scriptText")) $("scriptText").value = p.script;
    if (document.activeElement !== $("prepBrief")) $("prepBrief").value = p.brief;
    $("prepRun").textContent = api.aiReady() ? "✦ Bắt đầu phân tích AI" : "Bóc tách trên máy (chưa bật AI)";
    $("prepMode").textContent = api.aiReady() ? p.model ? "Lần trước dùng " + p.model : "Dùng Gemini với mã của bạn." : "Bấm ✦ trên thanh đầu trang để bật AI: có thêm treatment, góc máy và đối chiếu ảnh.";
    renderPhotos();
    renderBody();
  }
  return { render, printSheet, hasSheet: () => !!state.pre?.shots.length };
}
