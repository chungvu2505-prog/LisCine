/* Bảng 3D & VFX: gõ yêu cầu bằng lời, máy nhìn cảnh, bám theo người rồi dựng. Chưa bấm Áp dụng thì chưa có gì đổi trong phim. */
import { $, applyBar, el, esc, optionList, pickFiles, slider, toast, trackPointer } from "./ui.js";
import { ANCHORS, COLORS, EFFECTS3, FONTS3, MATERIALS, MOTIONS, SHAPES, cleanItem, describe3, finish, nameOf, understand } from "./intent.js";
import { PERSON, backSpot, behindSpot, freeSpot, makeTrack, spotsOf, underSign } from "./track.js";
import { lightOf } from "./scene3d.js";
import { peopleFinder } from "./people.js";
import { handFinder } from "./person.js";
import { plan3d } from "./gemini.js";
const IDEAS = ["Khói trầm bay lên từ tay", "Chữ “TÊN SHOP” bằng vàng sau lưng người", "Vương miện vàng trên đầu", "Bụi vàng lấp lánh, sang trọng", "Vòng trầm xoay quanh người", "Hào quang quanh người", "Cánh hoa rơi chậm", "Tia nắng điện ảnh"];
const r2 = v => Math.round(v * 100) / 100, wants = s => PERSON.includes(s.anchor) && !s.at;

export function initVfxPanel(api) {
  const { state, preview } = api, body = $("vfxPane");
  let ask = "", note = "", clear = "", showing = "", picked = null;
  const list = () => state.clips.filter(c => c.kind === "scene").sort((a, b) => a.start - b.start), chosen = () => { const c = api.getClip(state.selected); return c?.kind === "scene" ? c : null; };
  const under = (a, b) => state.clips.filter(c => api.isVisual(c) && !api.getTrack(c.trackId)?.hidden && c.start < b && api.endOf(c) > a), sign = c => underSign(under(c.start, api.endOf(c)), c.start, api.endOf(c));
  /* Lớp 3D thừa đã trống thì cất đi, dòng thời gian đỡ rối. */
  const tidy = () => { state.tracks = state.tracks.filter(t => t.kind !== "scene" || t.id === "d1" || t.locked || state.clips.some(c => c.trackId === t.id)); };
  const lost = c => !!c.scene.track && c.scene.sign !== sign(c);
  /* Mặc định đặt vào cảnh đang xem; câu có nói lúc nào thì theo câu. */
  function range(time) {
    const end = api.contentEnd(), cut = (a, b) => { a = Math.max(0, Math.min(a, end - 0.3)); return { start: a, duration: Math.max(0.3, Math.min(b, end) - a) }; };
    if (time) return { ...cut(time.from, time.to), ...(time.whole && { whole: true }) };
    const now = Math.min(state.playhead, end - 0.01), c = api.getClip(state.selected), on = c && api.isVisual(c) ? c : api.baseAt(now);
    return on ? cut(on.start, api.endOf(on)) : cut(now, now + 3);
  }
  const context = () => ({ scenes: api.sceneClips(), end: api.contentEnd(), now: state.playhead, items: list().map(c => ({ ...c.scene, id: c.id })), selected: chosen()?.id });
  const span = r => `${api.fmt(r.start)} đến ${api.fmt(r.start + r.duration)}`;

  /* ---------- Nhìn cảnh ---------- */
  const seek = async t => { const c = api.baseAt(t); if (!c) return false; await preview.settle(c, t); preview.view.bare = true; preview.draw(c, t, true); return true; };
  const small = (from, side) => { const k = Math.min(1, side / Math.max(from.width, from.height)), c = Object.assign(document.createElement("canvas"), { width: Math.round(from.width * k), height: Math.round(from.height * k) }); c.getContext("2d").drawImage(from, 0, 0, c.width, c.height); return c; };
  /* Xem các khung trong đoạn: tìm người ở từng khung, đo ánh sáng, lấy vài ảnh nhỏ cho AI khi cần. */
  async function look({ start, duration }, dense, shots, signal, bar = () => {}, hand = false) {
    const dt = dense ? Math.max(0.2, duration / 160) : Math.max(0.2, duration / 4), n = Math.max(1, Math.ceil(duration / dt)), finder = await peopleFinder(), out = { dt, spots: [], light: null, pics: [], cuts: under(start, start + duration).map(c => c.start - start).filter(t => t > 0.05), blind: !finder }, palms = hand ? await handFinder() : null;
    let last = null;
    try {
      for (let i = 0; i < n; i++) {
        if (signal?.aborted) throw new Error("Đã dừng.");
        const t = Math.min(start + duration - 0.02, start + i * dt);
        if (!await seek(t)) { out.spots.push(null); continue; }
        const cv = preview.canvas;
        out.spots.push(finder ? spotsOf(await finder(cv, true), cv.width / cv.height) : null);
        /* Có hai tay thì giữ đúng một tay từ đầu tới cuối cảnh; sang cảnh mới lấy tay to nhất. */
        if (palms) { if (out.cuts.some(q => i * dt >= q && (i - 1) * dt < q)) last = null; const all = await palms(cv); if (all.length) { last = all.sort((a, b) => last ? Math.hypot(a[0] - last[0], a[1] - last[1]) - Math.hypot(b[0] - last[0], b[1] - last[1]) : b[2] - a[2])[0]; out.spots[i] = { ...out.spots[i], hand: last }; } }
        if (!out.light || i === Math.floor(n / 2)) out.light = lightOf(cv);
        if (out.pics.length < shots && i >= out.pics.length * n / shots) out.pics.push(small(cv, 640).toDataURL("image/jpeg", 0.72).split(",")[1]);
        bar((i + 1) / n);
      }
    } finally { preview.view.bare = false; }
    return out;
  }
  /* Gắn vật vào cảnh: bám người nếu cần, chữ thì tránh mặt, ánh sáng theo khung hình. Trả về câu báo khi không thấy người. */
  function attach(s, seen, named = true) {
    s.light = seen.light || undefined;
    delete s.track;
    if (s.type === "text" && !named && !s.behind && !s.at && s.anchor === "center") s.anchor = freeSpot(seen.spots);
    if (!named && s.behind && !s.at) { const spot = s.type === "text" ? behindSpot(seen.spots) : ["smoke", "fire"].includes(s.fx) ? backSpot(seen.spots) : null; if (spot) { s.at = spot; s.anchor = "center"; if (s.type === "text") s.size = Math.max(s.size, 0.7); else { s.size = 1; s.amount = Math.max(s.amount, 0.8); } } }
    if (!wants(s)) return "";
    const track = makeTrack(seen.spots, s.anchor, seen.dt, seen.cuts);
    if (track) { s.track = track; return ""; }
    return seen.blind ? `Máy này không chạy được nhận diện người, nên ${nameOf(s)} đang đặt giữa khung.` : `Không thấy ${ANCHORS[s.anchor][0].toLowerCase()} trong đoạn này, nên ${nameOf(s)} đang đặt giữa khung. Bạn kéo thẳng trên hình để đặt lại.`;
  }

  /* ---------- Làm theo yêu cầu ---------- */
  async function think(text, signal, say) {
    const own = understand(text, context()), r = range(own.time), wide = state.aspect;
    if (!api.aiReady()) return { ...own, r };
    try {
      say("AI đang nhìn cảnh…");
      const seen = await look(r, false, 4, signal);
      say("AI đang hiểu yêu cầu…");
      const near = list(), out = await plan3d({ ask: text, shots: seen.pics, catalog: Object.fromEntries(Object.entries({ shapes: SHAPES, effects: EFFECTS3, materials: MATERIALS, motions: MOTIONS, anchors: ANCHORS }).map(([k, m]) => [k, Object.entries(m).filter(([id]) => !["made", "card", "glb"].includes(id)).map(([id, v]) => `${id} (${v[0]})`).join(", ")])), items: near.map(c => { const { track, light, sign: _, parts, ...s } = c.scene; return { id: c.id, ...s, from: r2(c.start - r.start), to: r2(api.endOf(c) - r.start) }; }), length: r.duration, wide, signal });
      const when = x => Number.isFinite(x.from) && Number.isFinite(x.to) && x.to > x.from ? { from: r.start + Math.max(0, x.from), to: r.start + Math.min(r.duration, x.to) } : null;
      const items = (out.items || []).slice(0, 8).map(x => { const s = cleanItem(x); return s && { ...s, when: when(x) }; }).filter(Boolean);
      const edits = (out.edits || []).filter(e => near.some(c => c.id === e.id)).map(e => { if (e.drop) return { id: e.id, drop: true }; const old = api.getClip(e.id).scene, set = cleanItem({ ...old, x: undefined, y: undefined, ...Object.fromEntries(Object.entries(e.set || {}).filter(([, v]) => v !== null && v !== "")) }); return set && { id: e.id, set }; }).filter(Boolean);
      if (items.length || edits.length) return { items, edits, miss: [], mood: "", r, said: [out.understood, out.cannot && "Chưa làm được: " + out.cannot].filter(Boolean).join(" ") };
      return { ...own, r, said: out.cannot || "" };
    } catch (e) { if (signal.aborted) throw e; return { ...own, r, said: "AI trên mạng chưa trả lời được (" + e.message + "), nên máy tự hiểu câu của bạn." }; }
  }
  async function run(text) {
    if (!api.contentEnd()) { toast("Thêm video trước, rồi AI mới có cảnh để làm 3D và VFX."); return; }
    if (!text.trim()) { toast("Gõ điều bạn muốn, ví dụ: khói bay lên từ tay."); return; }
    drop();
    const at = state.playhead;
    let first = null, count = 0;
    await api.job(async (say, bar, signal) => {
      say("Đang đọc yêu cầu…");
      const plan = await think(text, signal, say), warn = [];
      if (!plan.items.length && !plan.edits.length) { note = (plan.said ? plan.said + " " : "") + "Mình chưa hiểu bạn muốn vật gì hay hiệu ứng nào. Hãy nói tên vật, ví dụ khói, lửa, vương miện, chữ “…”." + (api.aiReady() ? "" : " Bật AI Gemini miễn phí thì tả vật gì cũng được."); return; }
      const jobs = [];
      for (const s0 of plan.items) { const { when, ...s } = s0; jobs.push({ s: { ...s, seed: 1 + Math.floor(Math.random() * 900) }, r: when ? range(when) : plan.r }); }
      for (const e of plan.edits) { const c = api.getClip(e.id); if (!e.drop) jobs.push({ id: e.id, s: finish({ ...c.scene, ...("anchor" in e.set && e.set.anchor !== c.scene.anchor && { at: undefined, dx: 0, dy: 0, track: undefined }), ...e.set }), r: plan.time ? range(plan.time) : { start: c.start, duration: c.duration } }); }
      const groups = new Map();
      for (const j of jobs) { const k = j.r.start.toFixed(2) + "|" + j.r.duration.toFixed(2); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(j); }
      let done = 0;
      for (const g of groups.values()) {
        const dense = g.some(j => wants(j.s));
        say(dense ? "Đang tìm và bám theo người trong cảnh…" : "Đang đo ánh sáng của cảnh…");
        const seen = await look(g[0].r, dense, 0, signal, v => bar((done + v * 0.8) / groups.size), g.some(j => j.s.anchor === "hand"));
        for (const j of g) { const w = attach(j.s, seen, scanAnchor(text)); if (w) warn.push(w); }
        done++;
      }
      say("Đang dựng khối 3D…");
      const ids = jobs.map(j => j.id || api.uid());
      for (let i = 0; i < jobs.length; i++) await preview.stage.build(jobs[i].s, ids[i]);
      if (signal.aborted) throw new Error("Đã dừng.");
      /* Mọi thứ đã sẵn sàng mới đụng vào phim: một lần áp dụng là một bước hoàn tác. */
      api.checkpoint();
      const gone = new Set(plan.edits.filter(e => e.drop).map(e => e.id));
      state.clips = state.clips.filter(c => !gone.has(c.id));
      jobs.forEach((j, i) => {
        let c = j.id && api.getClip(j.id);
        if (c) Object.assign(c, { scene: j.s, start: j.r.start, duration: j.r.duration, sourceOut: j.r.duration });
        else { c = api.placeAdjust("scene", { ...j.r, scene: j.s }); c.id = ids[i]; }
        c.scene.sign = sign(c);
        first ||= c;
      });
      tidy();
      count = jobs.length + gone.size;
      note = [plan.said, jobs.length && "Đã làm: " + jobs.map(j => describe3(j.s)).join("; ") + ".", gone.size && `Đã bỏ ${gone.size} mục.`, plan.miss.length && `Chưa hiểu: ${plan.miss.join(", ")}.`, ...new Set(warn)].filter(Boolean).join(" ");
    });
    if (count) { ask = ""; state.selected = first?.id || null; state.picked = new Set(first ? [first.id] : []); api.recalcDuration(); toast("Xong. Bấm ▶ để xem, ↶ để bỏ."); }
    api.refresh();
    api.setPlayhead(first ? at >= first.start + Math.min(1, first.duration * 0.3) && at < api.endOf(first) - 0.4 ? at : first.start + Math.min(1.2, first.duration / 2) : at);
  }
  const scanAnchor = text => Object.values(ANCHORS).some(([, w]) => w.split("|").some(x => text.toLowerCase().includes(x)));
  /* Dùng file .glb hoặc ảnh, logo của người dùng. */
  function bring(shape) {
    if (!api.contentEnd()) { toast("Thêm video trước đã."); return; }
    pickFiles(shape === "glb" ? ".glb,model/gltf-binary" : "image/*", false, async ([file]) => {
      if (shape === "glb" && !/\.glb$/i.test(file.name)) { toast("Chỉ nhận file 3D đuôi .glb."); return; }
      const f = { id: api.uid(), name: file.name, type: shape === "glb" ? "model/gltf-binary" : file.type || "image/png", size: file.size, blob: file, url: null, duration: null, role: "model" }, id = api.uid(), s = { ...finish({ type: "object", shape, anchor: "center" }), fileId: f.id, seed: 1, label: file.name.replace(/\.[^.]+$/, "").slice(0, 30) };
      delete s.material;
      let c = null;
      await api.job(async (say, bar, signal) => {
        say("Đang đọc file…");
        state.files.push(f);
        try { await preview.stage.build(s, id); } catch (e) { state.files = state.files.filter(x => x !== f); throw e; }
        const r = range(null);
        attach(s, await look(r, false, 0, signal, bar));
        api.checkpoint();
        c = api.placeAdjust("scene", { ...r, fileId: f.id, scene: s });
        c.id = id;
      });
      if (c) { state.selected = c.id; api.refresh(); api.setPlayhead(c.start + Math.min(1.2, c.duration / 2)); }
    });
  }

  /* ---------- Chỉnh mục đang chọn: bản nháp xem được ngay, Áp dụng mới vào phim ---------- */
  function drop() { if (state.draft3) { state.draft3 = null; api.paint(); } }
  function draft(c) { if (state.draft3?.id !== c.id) state.draft3 = { id: c.id, scene: { ...c.scene } }; return state.draft3.scene; }
  function set(c, patch, redraw = false) { Object.assign(draft(c), patch); api.stopPlayback(); api.paint(); if (redraw) paint(); }
  async function commit(c) {
    const d = state.draft3?.id === c.id ? state.draft3.scene : { ...c.scene }, moved = d.anchor !== c.scene.anchor, again = wants(d) && (moved || !d.track || lost(c)), at = state.playhead;
    let ok = true, warn = "";
    if (again || !d.light) ok = await api.job(async (say, bar, signal) => { say("Đang tìm và bám theo người trong cảnh…"); warn = attach(d, await look({ start: c.start, duration: c.duration }, again, 0, signal, bar, d.anchor === "hand")); });
    if (!ok) { api.setPlayhead(at); return; }
    if (!wants(d)) delete d.track;
    try { await preview.stage.build(d, c.id); } catch (e) { toast(e.message); return; }
    state.draft3 = null;
    api.checkpoint();
    const now = api.getClip(c.id);
    now.scene = { ...d, sign: sign(now) };
    note = warn;
    api.refresh();
    api.setPlayhead(at);
    toast(warn || "Đã áp dụng vào đoạn 3D & VFX.");
  }
  function editor(c) {
    const s = state.draft3?.id === c.id ? state.draft3.scene : c.scene, solid = s.type !== "vfx", file = ["card", "glb"].includes(s.shape), pick = (id, label, map, v) => `<label class="field"><span>${label}</span><select id="${id}">${optionList(map, v)}</select></label>`, names = m => Object.fromEntries(Object.entries(m).filter(([k]) => !["made", "card", "glb"].includes(k)).map(([k, v]) => [k, v[0]]));
    const colors = { "": "Mặc định", ...Object.fromEntries(Object.entries(COLORS).filter(([k]) => !["vàng gold", "xanh", "xanh lam", "xanh lục"].includes(k)).map(([k, v]) => [v, k[0].toUpperCase() + k.slice(1)])) };
    if (s.color && !(s.color in colors)) colors[s.color] = "Màu riêng";
    const box = el(`<div class="scene-edit"><h4>${esc(nameOf(s))}</h4>${lost(c) ? '<p class="hint warn3">Cảnh bên dưới đã đổi. Bấm Áp dụng để bám lại theo người.</p>' : ""}
      ${s.type === "text" ? `<label class="field"><span>Nội dung chữ</span><input id="s3Text" maxlength="60" value="${esc(s.text)}"></label>` : ""}
      <div class="two">${s.type === "vfx" ? pick("s3Fx", "Hiệu ứng", names(EFFECTS3), s.fx) : file || s.shape === "made" ? "" : s.type === "text" ? pick("s3Font", "Kiểu chữ", FONTS3, s.font) : pick("s3Shape", "Vật", names(SHAPES), s.shape)}${solid && !file ? pick("s3Mat", "Chất liệu", { ...(s.shape === "made" && { "": "Như AI ghép" }), ...names(MATERIALS) }, s.material || "") : ""}${file ? "" : pick("s3Color", "Màu", colors, s.color || "")}${solid ? pick("s3Move", "Chuyển động", names(MOTIONS), s.motion) : ""}${pick("s3Anchor", "Vị trí", { ...(s.at && { "": "Chỗ đang đặt" }), ...names(ANCHORS) }, s.at ? "" : s.anchor)}</div>
      <div id="s3Bars"></div><label class="check"><input type="checkbox" id="s3Behind"${s.behind ? " checked" : ""}><span>Nằm sau người</span></label><p class="hint">Kéo thẳng trên hình để đổi chỗ.</p>
      <div class="row"><button type="button" class="btn" id="s3Again">Bám lại người</button><button type="button" class="btn" id="s3Drop">Xóa mục này</button></div></div>`);
    body.append(box);
    const on = (id, k, more = () => ({}), redraw = false) => $(id)?.addEventListener("change", e => set(c, { [k]: e.target.value || undefined, ...more(e.target.value) }, redraw));
    $("s3Text")?.addEventListener("input", e => { if (e.target.value.trim()) set(c, { text: e.target.value.trim() }); });
    on("s3Fx", "fx", v => ({ anchor: finish({ type: "vfx", fx: v }).anchor, track: undefined, at: undefined }), true); on("s3Shape", "shape"); on("s3Font", "font"); on("s3Mat", "material", () => ({ color: undefined }), true); on("s3Color", "color"); on("s3Move", "motion");
    $("s3Anchor").addEventListener("change", e => { if (e.target.value) set(c, { anchor: e.target.value, at: undefined, dx: 0, dy: 0, track: undefined }, true); });
    $("s3Behind").addEventListener("change", e => set(c, { behind: e.target.checked }));
    const bar = (id, label, k, min, max) => $("s3Bars").append(slider({ id, label, min, max, unit: "%", base: Math.round((finish({ type: s.type, shape: s.shape, fx: s.fx, anchor: s.anchor })[k] ?? 0.5) * 100), value: Math.round((s[k] ?? 0.5) * 100), onInput: v => set(c, { [k]: v / 100 }) }).el);
    bar("s3Size", "Cỡ", "size", 8, 100); if (!solid) bar("s3Amount", "Độ dày", "amount", 8, 100); bar("s3Speed", "Tốc độ", "speed", 20, 300);
    $("s3Again").addEventListener("click", () => { if (!wants(state.draft3?.id === c.id ? state.draft3.scene : c.scene)) { toast("Chọn Vị trí là đầu, mặt, tay, người hoặc chân thì mới bám theo người."); return; } draft(c).track = undefined; commit(c); });
    $("s3Drop").addEventListener("click", () => { state.draft3 = null; api.checkpoint(); state.clips = state.clips.filter(x => x.id !== c.id); tidy(); state.selected = null; api.recalcDuration(); api.refresh(); toast("Đã xóa. Bấm ↶ để lấy lại."); });
    body.append(applyBar({ id: "s3Apply", onCancel: () => { drop(); paint(); toast("Đã trả lại như cũ."); }, onApply: () => commit(c) }));
  }

  /* ---------- Vẽ bảng ---------- */
  function sees() {
    const box = $("vfxSees");
    if (!box) return;
    if (!ask.trim()) { box.innerHTML = note ? `<li>${esc(note)}</li>` : ""; return; }
    const u = understand(ask, context()), r = api.contentEnd() ? range(u.time) : null, rows = [...u.items.map(i => esc(describe3(i))), ...u.edits.map(e => { const i = list().find(c => c.id === e.id)?.scene; return i ? (e.drop ? "Bỏ " : "Sửa ") + esc(nameOf(i)) : ""; })].filter(Boolean);
    if (note) { box.innerHTML = `<li class="unsure">${esc(note)}</li>`; return; }
    box.innerHTML = (rows.length ? `<li><b>Hiểu là:</b></li>` + rows.map(x => `<li>${x}</li>`).join("") : "") + (r && u.items.length ? `<li>Lúc ${span(r)}</li>` : "") + (u.miss.length || !rows.length ? `<li class="unsure">${u.miss.length ? "Chưa hiểu: " + esc(u.miss.join(", ")) + "." : "Chưa rõ vật gì."} ${api.aiReady() ? "AI Gemini sẽ xem ảnh và hiểu giúp." : "Bật AI Gemini miễn phí để tả vật gì cũng được."}</li>` : "");
  }
  function paint() {
    const top = body.scrollTop, c = chosen(), all = list();
    showing = c?.id || "";
    body.innerHTML = `<h4>AI làm 3D & VFX</h4><textarea id="vfxAsk" aria-label="Yêu cầu 3D và VFX" placeholder="Nói điều bạn muốn, ví dụ: khói trầm bay lên từ tay, chữ “An Yên” bằng vàng sau lưng người">${esc(ask)}</textarea>
      <ul class="sees" id="vfxSees" role="status"></ul><div class="apply-row"><button type="button" class="go" id="vfxGo">${api.aiReady() ? "✦ AI nhìn cảnh và làm" : "Áp dụng yêu cầu"}</button></div>
      ${api.aiReady() ? "" : '<button type="button" class="btn wide" id="vfxAi">✦ Bật AI Gemini miễn phí</button>'}
      <div class="quick ideas">${IDEAS.map((x, i) => `<button type="button" class="chip" data-idea="${i}">${esc(x)}</button>`).join("")}</div>
      <div class="row"><button type="button" class="btn" id="vfxCard">Ảnh, logo thành 3D</button><button type="button" class="btn" id="vfxGlb">File .glb</button></div>
      ${all.length ? `<p class="label">Đang có trong phim</p><div class="quick">${all.map(x => `<button type="button" class="chip" data-scene="${x.id}" aria-pressed="${x === c}">${lost(x) ? "⟳ " : ""}${esc(nameOf(x.scene))} <span class="mono">${api.fmt(x.start)}</span></button>`).join("")}</div>` : ""}`;
    $("vfxAsk").addEventListener("input", e => { ask = e.target.value; note = ""; sees(); });
    $("vfxGo").addEventListener("click", () => run(ask));
    $("vfxAi")?.addEventListener("click", api.openAi);
    $("vfxCard").addEventListener("click", () => bring("card"));
    $("vfxGlb").addEventListener("click", () => bring("glb"));
    for (const b of body.querySelectorAll("[data-idea]")) b.addEventListener("click", () => { ask = IDEAS[b.dataset.idea]; note = ""; $("vfxAsk").value = ask; sees(); body.scrollTop = 0; });
    for (const b of body.querySelectorAll("[data-scene]")) b.addEventListener("click", () => { const x = api.getClip(b.dataset.scene); state.selected = x.id; state.picked = new Set([x.id]); api.stopPlayback(); if (state.playhead < x.start || state.playhead >= api.endOf(x)) api.setPlayhead(x.start + Math.min(1.2, x.duration / 2)); api.refresh(); });
    sees();
    if (c) editor(c);
    body.scrollTop = top;
    if (c && picked !== c.id) body.querySelector(".scene-edit").scrollIntoView({ block: "start" });
    picked = c?.id || null;
  }
  function render() {
    const c = chosen();
    if (state.draft3 && state.draft3.id !== c?.id) state.draft3 = null;
    if (document.activeElement && body.contains(document.activeElement) && /TEXTAREA|INPUT/.test(document.activeElement.tagName) && document.activeElement.type !== "range" && showing === (c?.id || "")) return;
    paint();
  }
  /* Kéo vật trên khung xem. */
  $("editorPreviewFrame").addEventListener("pointerdown", e => {
    const c = chosen();
    if (!c || body.hidden || state.step !== 2 || state.playhead < c.start || state.playhead >= api.endOf(c) || e.target.closest("button, #wipe")) return;
    const box = preview.canvas.getBoundingClientRect(), s = draft(c), x0 = e.clientX, y0 = e.clientY, dx = s.dx || 0, dy = s.dy || 0;
    e.preventDefault();
    $("editorPreviewFrame").classList.add("dragging3d");
    trackPointer($("editorPreviewFrame"), e, ev => set(c, { dx: r2(dx + (ev.clientX - x0) / box.width), dy: r2(dy + (ev.clientY - y0) / box.height), ...(s.anchor === "full" && { at: s.at || [0.5, 0.5], anchor: "center" }) }), () => { $("editorPreviewFrame").classList.remove("dragging3d"); });
  });
  return { render, run };
}
