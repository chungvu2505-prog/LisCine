/* Xuất dự án: video MP4, LUT, danh sách cắt EDL, lịch quay. */
import { $, el, esc, toast, download, dropFile, shareFiles, saveAs, canPick, onApple, optionList, fileName } from "./ui.js";
import { SIZES, QUALITY, CODECS, CONTAINERS, SOUNDS, CAPTIONS, bitrateOf, megabytes, lengthText, captionText, cleanChoice } from "./formats.js";
import { ASPECTS } from "./preview.js";
import { modeBits, modeOf } from "./modes.js";
import { duckAt, normalize } from "./loudness.js";
import { canTv, tvSource } from "./tv.js";
import { toWav } from "./music.js";
import { meanRate, rateAt } from "./ramp.js";
import { fontOf } from "./text.js";
import { buildLut, buildMerged, cubeText } from "./color.js";

export function edl(clips, title, fps = 25) {
  const tc = t => { const f = Math.round(t * fps), s = Math.floor(f / fps); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, f % fps].map(n => String(n).padStart(2, "0")).join(":"); };
  const rows = ["TITLE: " + title, "FCM: NON-DROP FRAME", ""];
  clips.forEach((c, i) => {
    const speed = meanRate(c);
    rows.push(`${String(i + 1).padStart(3, "0")}  AX       V     C        ${tc(c.sourceIn)} ${tc(c.sourceIn + c.duration * speed)} ${tc(c.start)} ${tc(c.start + c.duration)}`);
    if (Math.abs(speed - 1) > 1e-3) rows.push(`M2   AX       ${(speed * fps).toFixed(1).padStart(5, "0")}                ${tc(c.sourceIn)}`);
    if (c.ramp?.points) rows.push("* SPEED RAMP: " + c.ramp.points.join(" "));
    rows.push("* FROM CLIP NAME: " + c.name, "");
  });
  return rows.join("\r\n");
}
const KEEP = "liscine-export", labels = map => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v.name || v]));
export function initExport(api) {
  const { state, grade, prep, preview } = api, dialog = $("exportDialog"), body = $("exportBody"), shut = $("exportClose"), name = () => fileName(title || $("projectName").value);
  let title = "";
  const visuals = () => state.clips.filter(api.isVisual).sort((a, b) => a.start - b.start), captions = () => state.clips.filter(c => c.kind === "text" && c.text?.trim());
  let pick = cleanChoice((() => { try { return JSON.parse(localStorage.getItem(KEEP)); } catch { return null; } })()), results = [], problem = "", urls = [], checking = 0;
  const button = (text, fn, cls = "btn", off = false) => { const b = el(`<button type="button" class="${cls}">${esc(text)}</button>`); b.disabled = off; b.addEventListener("click", fn); return b; };
  const card = (title, note, ...nodes) => { const c = el(`<section class="card"><h3>${esc(title)}</h3><p class="hint">${esc(note)}</p></section>`), r = el('<div class="row"></div>'); r.append(...nodes); c.append(r); return c; };
  const frameSize = by => (ASPECTS[state.aspect] || ASPECTS["16:9"]).map(v => Math.round(v * by / 2) * 2), scaleOf = short => { const [w, h] = ASPECTS[state.aspect] || ASPECTS["16:9"]; return w / h > 1.8 ? Number(short) * 16 / 9 / w : Number(short) / Math.min(w, h); };
  const wantBits = () => { const [width, height] = frameSize(scaleOf(pick.size)); return { width, height, bitrate: bitsOf(width, height, pick.codec) }; };
  /* Có chế độ thì tốc độ bit giữ trong khoảng của chế độ đó. */
  const bitsOf = (width, height, codec) => { const m = modeOf(state.format), fps = Number(pick.fps); return m ? modeBits(m, { width, height, fps, codecShare: CODECS[codec]?.[1] || 1, quality: QUALITY[pick.quality]?.[1] || 1 }) : bitrateOf({ width, height, fps, codec, quality: pick.quality }); };
  const keep = patch => { pick = { ...pick, ...patch }; try { localStorage.setItem(KEEP, JSON.stringify(pick)); } catch {} };
  const media = () => import("../vendor/mediabunny.min.js");

  /* ---------- LUT ---------- */
  let lutId = "";
  const layersAt = t => state.tracks.filter(x => x.kind === "color" && !x.hidden).flatMap(x => state.clips.filter(c => c.trackId === x.id && c.grade && t >= c.start - 1e-3 && t < c.start + c.duration)), graded = () => visuals().filter(c => c.grade);
  function lutChoices() {
    const out = {}, c = api.getClip(state.selected), now = c && api.isVisual(c) ? c : api.topVisual(state.playhead);
    for (const x of state.clips.filter(x => x.kind === "color" && x.grade).sort((a, b) => a.start - b.start)) out["layer:" + x.id] = "Lớp màu: " + x.name;
    if (now?.grade) out["clip:" + now.id] = "Cảnh đang chọn: " + now.name;
    if (now && layersAt(now.start + now.duration / 2).length && now.grade) out["final:" + now.id] = "Cảnh đang chọn, gộp cả lớp màu";
    if (graded().length > 1) out.each = `Mỗi cảnh một LUT (${graded().length} file)`;
    else if (graded().length && !out["clip:" + graded()[0].id]) out["clip:" + graded()[0].id] = "Cảnh: " + graded()[0].name;
    return out;
  }
  const lutPick = () => { const all = lutChoices(); return all[lutId] ? lutId : Object.keys(all)[0] || ""; };
  /* Tên file và tên bên trong bỏ dấu, để phần mềm nào cũng đọc được. */
  const plain = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
  function lutFiles(id, size = Number(pick.lutSize)) {
    const [kind, key] = id.split(":"), make = (grades, label) => { const f = fileName(plain(label)); return new File([cubeText(buildMerged(grades, size), size, f)], `${f}.cube`, { type: "application/octet-stream" }); }, c = api.getClip(key), whole = x => [x.grade, ...layersAt(x.start + x.duration / 2).map(l => l.grade)];
    if (kind === "each") return graded().map((x, i) => make(whole(x), `${name()} canh ${String(i + 1).padStart(2, "0")}`));
    if (!c?.grade) return [];
    return [make(kind === "final" ? whole(c) : [c.grade], `${name()} ${c.name.replace(/\.[^.]+$/, "")}`)];
  }
  async function saveLut(id) {
    const files = id ? lutFiles(id) : [];
    if (!files.length) { toast("Chưa có màu để lưu. Chọn một cảnh hoặc lớp màu đã chỉnh."); return; }
    await store(files);
    if (!onApple) toast(files.length > 1 ? `Đã lưu ${files.length} LUT.` : `Đã lưu ${files[0].name}.`);
  }

  /* ---------- Hộp xuất ---------- */
  function render() {
    for (const u of urls) URL.revokeObjectURL(u);
    urls = [];
    const any = visuals().length > 0, words = captions().length;
    const row = (label, control) => `<label class="ex-row"><span>${label}</span>${control}</label>`, select = (key, label, map) => row(label, `<select data-key="${key}">${optionList(labels(map), pick[key])}</select>`);
    const block = (key, title, inner, off = "") => `<section class="ex-block"><label class="check"><input type="checkbox" data-on="${key}"${pick[key] && !off ? " checked" : ""}${off ? " disabled" : ""}><b>${title}</b></label>${off ? `<p class="hint">${off}</p>` : `<div class="ex-in"${pick[key] ? "" : " hidden"}>${inner}</div>`}</section>`;
    const none = any ? "" : "Chưa có cảnh trên dòng thời gian.";
    body.innerHTML = `<div id="exportResults"></div>${state.format === "short" && any && !results.length ? '<div id="exportReady"></div>' : ""}<div class="ex"><div class="ex-look"><canvas id="exportLook" width="2" height="2" aria-label="Khung hình đang xem"></canvas></div><div class="ex-list">
      <label class="ex-row ex-title"><span>Tên file</span><input id="exportName" type="text" maxlength="60" autocomplete="off" spellcheck="false" value="${esc(name())}"></label><p class="hint" id="exportFile"></p>
      <label class="check" id="exportQuiet"><input type="checkbox" id="exportMute"${mute ? " checked" : ""}${state.clips.some(isMusic) ? "" : " disabled"}><span>Xuất tắt nhạc nền (chỉ giữ giọng + tiếng động)</span></label><p class="hint">${state.clips.some(isMusic) ? "Bật khi bạn muốn gắn nhạc trend ngay trong TikTok, Reels." : "Phim chưa có nhạc nền."}</p>
      ${block("video", "Video", select("size", "Độ phân giải", SIZES) + select("quality", "Tốc độ bit", QUALITY) + select("codec", "Bộ mã hóa", CODECS) + select("box", "Định dạng", CONTAINERS) + select("fps", "Số khung hình", { 24: "24fps", 25: "25fps", 30: "30fps", 50: "50fps", 60: "60fps" }) + '<p class="hint" id="exportFit"></p>' + row("Không gian màu", "<output>Rec. 709 SDR</output>"), none)}
      ${block("gif", "Ảnh động GIF", select("gifSize", "Cỡ GIF", { 240: "240P", 320: "320P", 480: "480P" }) + select("gifFps", "Khung GIF", { 8: "8fps", 12: "12fps", 15: "15fps" }) + '<p class="hint">GIF không có tiếng và nặng hơn video, hợp với đoạn dưới 10 giây.</p>', none)}
      ${block("audio", "Âm thanh", select("sound", "Loại âm thanh", SOUNDS), none)}
      ${block("captions", "Phụ đề", select("caption", "Loại phụ đề", CAPTIONS) + `<p class="hint">${words} dòng chữ, mã UTF-8 nên không lỗi dấu tiếng Việt.</p>`, words ? "" : "Chưa có chữ trên dòng thời gian.")}
      ${block("still", "Ảnh khung hình đang xem", select("stillType", "Loại ảnh", { png: "PNG, nét nhất", jpg: "JPG, nhẹ" }), none)}
      ${block("lut", "LUT màu (.cube) cho CapCut", row("Lấy màu của", `<select id="exportLut">${optionList(lutChoices(), lutPick())}</select>`) + select("lutSize", "Cỡ LUT", { 33: "33³, chuẩn", 17: "17³, nhẹ" }) + '<div class="row"><button type="button" class="btn" id="lutNow">Lưu riêng LUT</button></div><p class="hint">CapCut trên máy tính: Điều chỉnh → LUT → Nhập, chọn file .cube. Bản điện thoại và iPad thường chưa nhập được LUT.</p>', Object.keys(lutChoices()).length ? "" : "Chưa có màu nào. Chỉnh màu ở bước 3 hoặc thêm lớp màu trước.")}
      <details class="sub" id="exportMore"><summary>LUT dạng khác, danh sách cắt, lịch quay</summary></details></div></div>
      <div class="ex-foot"><p id="exportSum" role="status"></p><button type="button" class="go" id="exportGo">Xuất</button></div>`;
    for (const s of body.querySelectorAll("select[data-key]")) s.addEventListener("change", () => { keep({ [s.dataset.key]: s.value }); if (s.dataset.key === "box" && !CONTAINERS[pick.box].codecs.includes(pick.codec)) keep({ codec: CONTAINERS[pick.box].codecs[0] }); check(); });
    for (const b of body.querySelectorAll("[data-on]")) b.addEventListener("change", () => { keep({ [b.dataset.on]: b.checked }); b.closest(".ex-block").querySelector(".ex-in").hidden = !b.checked; sum(); });
    $("exportMute").addEventListener("change", e => { mute = e.target.checked; sum(); if ($("exportReady")) api.checkReady($("exportReady")); });
    $("exportLut")?.addEventListener("change", e => { lutId = e.target.value; });
    $("lutNow")?.addEventListener("click", () => saveLut(lutPick()));
    $("exportName").addEventListener("input", e => { title = e.target.value.trim(); sum(); });
    $("exportGo").addEventListener("click", run);
    $("exportGo").after(shut);
    const look = $("exportLook"), src = preview.canvas;
    look.width = src.width / 2; look.height = src.height / 2;
    if (any) look.getContext("2d").drawImage(src, 0, 0, look.width, look.height);
    more();
    showResults();
    check();
    if ($("exportReady")) api.checkReady($("exportReady"));
  }
  /* Chỉ đưa ra bộ mã hóa mà máy này làm được ở cỡ đang chọn. */
  async function check() {
    const turn = ++checking, box = CONTAINERS[pick.box], menu = body.querySelector('[data-key="codec"]');
    sum();
    if (!menu) return;
    if (typeof VideoEncoder === "undefined") { $("exportFit").textContent = "Trình duyệt này chưa xuất được video. Hãy cập nhật iPadOS, hoặc dùng Safari, Chrome mới hơn."; return; }
    const mb = await media(), { width, height } = wantBits(), good = [];
    for (const c of box.codecs) if (await mb.canEncodeVideo(c, { width, height, bitrate: bitsOf(width, height, c) }).catch(() => false)) good.push(c);
    if (turn !== checking || !menu.isConnected) return;
    if (good.length && !good.includes(pick.codec)) keep({ codec: good[0] });
    menu.innerHTML = optionList(labels(Object.fromEntries((good.length ? good : box.codecs).map(c => [c, CODECS[c]]))), pick.codec);
    $("exportFit").textContent = good.length ? (onApple && !["mp4", "mov"].includes(pick.box) ? "Ứng dụng Ảnh chỉ nhận MP4 và MOV. File này lưu được vào Tệp." : "") : `Máy này không tạo được ${box.name} ở cỡ ${width}×${height}. Hãy chọn cỡ nhỏ hơn hoặc định dạng MP4.`;
    menu.dataset.ok = good.length ? "1" : "";
    sum();
  }
  const chosen = () => { const any = visuals().length > 0; return ["video", "gif", "audio", "captions", "still", "lut"].filter(k => pick[k] && (k === "captions" ? captions().length : k === "lut" ? Object.keys(lutChoices()).length : any)); };
  function sum() {
    const list = chosen(), length = api.contentEnd(), { width, height, bitrate } = wantBits(), [gw, gh] = frameSize(scaleOf(pick.gifSize));
    const bytes = (list.includes("video") ? (bitrate + 192000) * length / 8 : 0) + (list.includes("gif") ? gw * gh * 0.32 * length * Number(pick.gifFps) : 0) + (list.includes("audio") ? length * { wav: 192000, mp3: 24000, m4a: 24000 }[pick.sound] : 0);
    if (!$("exportSum")) return;
    const ext = { video: pick.box, gif: "gif", audio: pick.sound, captions: pick.caption, still: pick.stillType, lut: "cube" };
    $("exportFile").textContent = list.length ? "Sẽ lưu thành: " + list.map(k => `${fileOf(k)}.${ext[k]}`).join(", ") : "";
    $("exportSum").textContent = list.length ? `Thời lượng: ${lengthText(length)}${list.includes("video") ? ` | ${width}×${height}` : ""}${bytes ? ` | Khoảng ${megabytes(bytes)}` : ""}` : "Hãy chọn ít nhất một mục để xuất.";
    $("exportGo").disabled = !list.length;
  }
  function more() {
    const c = api.getClip(state.selected), g = c?.grade, any = visuals().length > 0;
    $("exportMore").append(
      card("Bộ màu LUT cho DaVinci Resolve, CapCut", g ? `LUT của cảnh “${c.name}” đang chọn.` : "Chọn một cảnh đã chỉnh màu ở bước 3.", button("LUT 33³ (.cube)", () => cube(c, 33), "btn", !g), button("LUT 17³ (.cube)", () => cube(c, 17), "btn", !g), button("HaldCLUT (.png)", () => hald(c), "btn", !g)),
      card("Danh sách cắt (EDL)", "Mở trong DaVinci Resolve để dựng lại đúng điểm cắt với file gốc.", button("Tải .edl", () => { download(new Blob([edl(visuals(), name())], { type: "text/plain" }), name() + ".edl"); }, "btn", !any)),
      card("Lịch quay", prep.hasSheet() ? "Có ảnh khung hình, bối cảnh thật và đạo cụ." : "Tạo storyboard ở bước 1 trước.", button("Xuất PDF / In lịch quay", () => { dialog.close(); prep.printSheet(); }, "btn", !prep.hasSheet())),
      card("Khác", "Công cụ màu cũ vẫn còn chức năng tách người và nền.", el('<a class="btn" href="mau-cu.html">Mở công cụ màu cũ</a>'), button("Tạo dự án mới", () => { dialog.close(); api.newProject(); })));
  }
  const cube = (c, n) => { download(new Blob([cubeText(buildLut(c.grade, n), n, "LisCine " + c.name)], { type: "application/octet-stream" }), `${fileName(c.name.replace(/\.[^.]+$/, ""))} LUT${n}.cube`); toast("Đã xuất LUT."); };
  function hald(c) {
    const n = 64, lut = buildLut(c.grade, n), cv = Object.assign(document.createElement("canvas"), { width: 512, height: 512 }), x = cv.getContext("2d"), im = x.createImageData(512, 512);
    for (let i = 0; i < n ** 3; i++) { for (let k = 0; k < 3; k++) im.data[i * 4 + k] = Math.round(lut[i * 3 + k] * 255); im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    cv.toBlob(b => { download(b, fileName(c.name.replace(/\.[^.]+$/, "")) + " HaldCLUT.png"); toast("Đã xuất HaldCLUT."); }, "image/png");
  }

  /* ---------- Lưu về máy ---------- */
  function showResults() {
    const host = $("exportResults");
    host.replaceChildren();
    if (problem) host.append(el(`<p class="notice-inline" role="alert">${esc(problem)}</p>`));
    if (!results.length) return;
    const box = el(`<section class="ex-done"><h3>✓ Đã xuất xong, bấm để lưu</h3></section>`);
    for (const f of results) {
      const item = el(`<div class="ex-file"><div class="ex-name"><b>${esc(f.name)}</b><small>${megabytes(f.size)}</small></div></div>`), row = el('<div class="row"></div>');
      if (/^(video\/(mp4|quicktime|webm)|image|audio)/.test(f.type)) {
        const url = URL.createObjectURL(f), tag = f.type.split("/")[0];
        urls.push(url);
        const view = document.createElement(tag === "image" ? "img" : tag);
        view.src = url;
        if (tag !== "image") Object.assign(view, { controls: true, playsInline: true, preload: "metadata" }); else view.alt = "Ảnh vừa xuất";
        item.prepend(view);
      }
      row.append(button(onApple ? (/^(video\/(mp4|quicktime)|image)/.test(f.type) ? "Lưu vào Tệp hoặc Ảnh" : "Lưu vào Tệp") : "Lưu về máy", () => store([f]), "go"));
      if (onApple) row.append(button("Tải xuống", () => { dropFile(f, f.name); toast("Đang tải xuống. File nằm trong Tệp, mục Tải về."); }));
      else if (canPick) row.append(button("Chọn nơi lưu…", async () => { try { if (await saveAs(f, f.name)) toast("Đã lưu " + f.name); } catch (e) { toast("Chưa lưu được: " + e.message); } }));
      item.append(row);
      box.append(item);
    }
    if (results.length > 1) box.append(button("Lưu tất cả", () => store(results), "btn wide"));
    if (onApple) box.append(el('<p class="hint">Trong bảng hiện ra, chọn “Lưu vào Tệp” để chọn thư mục, hoặc “Lưu video” để đưa vào ứng dụng Ảnh.</p>'));
    host.append(box);
  }
  async function store(files) {
    if (onApple) {
      const done = await shareFiles(files);
      if (done === "shared") toast("Đã chuyển sang nơi bạn chọn.");
      if (done !== "unable") return;
      toast("Máy không mở được bảng chia sẻ nên LisCine tải thẳng xuống Tệp, mục Tải về.");
    } else toast("Đang lưu vào thư mục Tải về của trình duyệt.");
    for (const f of files) { dropFile(f, f.name); await new Promise(r => setTimeout(r, 400)); }
  }

  /* ---------- Âm thanh ---------- */
  /* Tắt nhạc nền cho riêng lần xuất này. Mở lại trang thì trở về bình thường, để không ai quên mà đăng nhầm bản thiếu nhạc. */
  let mute = false;
  const isMusic = c => c.kind === "audio" && !c.sfx && !c.vo && !c.split, fileOf = k => name() + (mute && ["video", "audio"].includes(k) && state.clips.some(isMusic) ? " - khong nhac" : "");
  async function mixAudio(length, signal, raw = false) {
    const spoken = api.voice.spans(), depth = api.voice.depth();
    const rate = 48000, ctx = new OfflineAudioContext(2, Math.ceil(length * rate), rate), kept = new Map();
    let used = 0;
    for (const c of state.clips) {
      const track = api.getTrack(c.trackId), file = api.getFile(c.fileId);
      if (!["audio", "video"].includes(c.kind) || c.muted || track.muted || track.hidden || !file || mute && isMusic(c)) continue;
      if (signal.aborted) return null;
      if (!kept.has(file.id)) kept.set(file.id, await file.blob.arrayBuffer().then(b => ctx.decodeAudioData(b)).catch(() => null));
      const buffer = kept.get(file.id);
      if (!buffer) continue;
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      if (c.ramp?.points) node.playbackRate.setValueCurveAtTime(Float32Array.from({ length: 128 }, (_, i) => rateAt(c, c.duration * i / 127)), c.start, c.duration);
      else node.playbackRate.value = c.speed || 1;
      /* Vào ra mềm để không có tiếng lụp bụp ở nhát cắt; nhạc còn dài hơn phim thì hạ dần ở cuối. */
      const g = ctx.createGain(), end = c.start + c.duration, soft = c.transition && c.transition !== "none" ? Math.min(0.3, c.duration / 3) : 0.012, loud = Math.max(0, Math.min(1, c.volume ?? 1)), into = Math.max(soft, Math.min(c.fadeIn || 0, c.duration / 2)), out = c.fadeOut ? Math.min(c.fadeOut, c.duration / 2) : c.kind === "audio" && !c.sfx && !c.split && buffer.duration > c.sourceIn + c.duration + 0.2 ? Math.min(0.6, c.duration / 3) : 0.012;
      if (!c.sfx) { g.gain.setValueAtTime(0, c.start); g.gain.linearRampToValueAtTime(loud, c.start + into); g.gain.setValueAtTime(loud, Math.max(c.start + into, end - out)); g.gain.linearRampToValueAtTime(0, end); }
      let last = g;
      /* Có giọng đọc thì nhạc hạ xuống, hết lời thì nhả ra. */
      if (!c.sfx && !c.vo && !c.split && c.kind === "audio" && spoken.length) { const d = ctx.createGain(), n = Math.max(2, Math.ceil(c.duration / 0.02)); d.gain.setValueCurveAtTime(Float32Array.from({ length: n }, (_, i) => duckAt(spoken, c.start + c.duration * i / (n - 1), depth)), c.start, c.duration); g.connect(d); last = d; }
      node.connect(g);
      last.connect(ctx.destination);
      node.start(c.start, Math.min(c.sourceIn, buffer.duration));
      node.stop(c.start + c.duration);
      used++;
    }
    if (!used) return null;
    const mix = await ctx.startRendering(), m = modeOf(state.format);
    /* Chỉ còn tiếng động thì không kéo lên -14 LUFS, kẻo tiếng gió lướt to như nhạc. */
    if (m && !raw && !(mute && !spoken.length)) normalize(Array.from({ length: mix.numberOfChannels }, (_, i) => mix.getChannelData(i)), mix.sampleRate, { target: m.lufs, peak: m.peak });
    return mix;
  }
  /* Máy chưa có bộ mã hóa AAC hoặc MP3 thì dùng bộ đi kèm LisCine. */
  const added = new Set();
  async function soundCodec(mb, list, bitrate) {
    const opts = { numberOfChannels: 2, sampleRate: 48000, bitrate };
    for (const c of list) {
      if (await mb.canEncodeAudio(c, opts).catch(() => false)) return c;
      if (!["aac", "mp3"].includes(c) || added.has(c)) continue;
      try { const m = await import(`../vendor/mediabunny-${c}.min.js`); (m.registerAacEncoder || m.registerMp3Encoder)(); added.add(c); if (await mb.canEncodeAudio(c, opts)) return c; } catch {}
    }
    return null;
  }
  async function soundFile(buffer, kind) {
    if (kind === "wav") return toWav(buffer);
    const mb = await media(), codec = await soundCodec(mb, [kind === "mp3" ? "mp3" : "aac"], 192000);
    if (!codec) throw new Error(`Không tải được bộ mã hóa ${kind.toUpperCase()}. Kiểm tra mạng hoặc chọn WAV.`);
    const output = new mb.Output({ format: kind === "mp3" ? new mb.Mp3OutputFormat() : new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() }), source = new mb.AudioBufferSource({ codec, bitrate: 192000 });
    output.addAudioTrack(source);
    await output.start();
    await source.add(buffer);
    await output.finalize();
    return output.target.buffer;
  }

  /* ---------- Hình ---------- */
  /* Giải mã thẳng từng file theo thứ tự thời gian, nhanh và chắc hơn nhiều so với tua thẻ video từng khung. */
  function reader(mb, times, most) {
    const inputs = new Map(), lanes = new Map(), wants = new Map();
    for (const { t, c, old, over } of times) for (const x of [c, old, ...over]) if (x?.kind === "video") { if (!wants.has(x.id)) wants.set(x.id, []); wants.get(x.id).push(preview.sourceAt(x, t)); }
    async function lane(c) {
      const file = api.getFile(c.fileId);
      if (!inputs.has(file.id)) inputs.set(file.id, (async () => {
        const input = new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(file.blob) }), track = await input.getPrimaryVideoTrack();
        if (!track || !await track.canDecode()) { input.dispose?.(); return null; }
        return { input, track, first: await track.getFirstTimestamp() };
      })().catch(() => null));
      const src = await inputs.get(file.id);
      if (!src) return null;
      const { track, first } = src, wide = track.displayWidth, k = Math.min(1, most / Math.max(wide, track.displayHeight));
      return { first, it: new mb.CanvasSink(track, { width: Math.max(2, Math.round(wide * k)), poolSize: 3 }).canvasesAtTimestamps(wants.get(c.id).map(s => s + first)) };
    }
    return {
      async next(c, old, over) {
        const now = [c, old, ...over].filter(x => x?.kind === "video");
        for (const [id, it] of lanes) if (!now.some(x => x.id === id)) { lanes.delete(id); preview.feed.delete(id); it?.it.return?.().catch?.(() => {}); }
        for (const x of now) {
          if (!lanes.has(x.id)) lanes.set(x.id, await lane(x).catch(() => null));
          const it = lanes.get(x.id);
          if (!it) continue;
          try { const { value, done } = await it.it.next(); if (value) { value.canvas.at = value.timestamp - it.first; preview.feed.set(x.id, value.canvas); } else if (done || !preview.feed.has(x.id)) throw new Error("hết khung"); }
          catch { lanes.set(x.id, null); preview.feed.delete(x.id); }
        }
        return now.every(x => preview.feed.has(x.id));
      },
      close() { for (const it of lanes.values()) it?.it.return?.().catch?.(() => {}); preview.feed.clear(); for (const p of inputs.values()) p.then(s => s?.input.dispose?.()); }
    };
  }
  /* Vẽ lần lượt mọi khung ở cỡ và tốc độ cho trước, giao từng khung cho take(t, i). */
  async function eachFrame(scale, fps, label, { say, bar, signal }, begin, take) {
    preview.scaleTo(scale);
    /* Xem trước giới hạn 1920 cho nhẹ; xuất 2K, 4K thì chỉnh màu ở đúng cỡ. */
    preview.engine.view.limit = Math.max(1920, preview.canvas.width, preview.canvas.height);
    await Promise.all(captions().map(c => document.fonts.load(fontOf(c, 40), c.text).catch(() => {})));
    await preview.ready3();
    await begin();
    const mb = await media(), total = Math.max(1, Math.round(api.contentEnd() * fps)), times = Array.from({ length: total }, (_, i) => { const t = i / fps, c = api.activeVisual(t); return { t, c, old: preview.leaving(c, t), over: api.stackAt(t).slice(1) }; }), read = reader(mb, times, Math.max(preview.canvas.width, preview.canvas.height) * 1.5), from = performance.now();
    preview.jump();
    try {
      for (const [i, { t, c, old, over }] of times.entries()) {
        if (signal.aborted) throw new Error("Đã dừng");
        if (!await read.next(c, old, over)) await preview.settle(c, t);
        await preview.drawFull(c, t);
        await take(t, i);
        if (i % 5 === 0) { const left = (performance.now() - from) / (i + 1) * (total - i) / 1000; bar(i / total); say(`${label} ${Math.round(i / total * 100)}%${i > 20 ? `, còn khoảng ${lengthText(left)}` : ""}`); await new Promise(r => setTimeout(r)); }
      }
    } finally { read.close(); }
  }
  async function videoFile(sound, ui) {
    if (typeof VideoEncoder === "undefined") throw new Error("Trình duyệt này chưa xuất được video. Hãy cập nhật iPadOS hoặc dùng Safari, Chrome mới hơn.");
    const mb = await media(), box = CONTAINERS[pick.box], fps = Number(pick.fps), { width, height, bitrate } = wantBits();
    const codec = await mb.getFirstEncodableVideoCodec([pick.codec, ...box.codecs.filter(c => c !== pick.codec)], { width, height, bitrate });
    if (!codec) throw new Error(`Thiết bị không mã hóa được ${box.name} ở cỡ ${width}×${height}, hãy thử cỡ nhỏ hơn.`);
    const output = new mb.Output({ format: new mb[box.make](["mp4", "mov"].includes(pick.box) ? { fastStart: "in-memory" } : {}), target: new mb.BufferTarget() });
    let picture = null, voice = null, silent = false;
    try {
      await eachFrame(scaleOf(pick.size), fps, "Đang xuất video", ui, async () => {
        const how = { codec, bitrate, keyFrameInterval: 2 };
        picture = await canTv() ? tvSource(mb, preview.canvas, how) : new mb.CanvasSource(preview.canvas, how);
        output.addVideoTrack(picture, { frameRate: fps });
        if (sound) { const c = await soundCodec(mb, box.sound, 192000); if (c) { voice = new mb.AudioBufferSource({ codec: c, bitrate: 192000 }); output.addAudioTrack(voice); } else silent = true; }
        await output.start();
      }, t => picture.addFrame ? picture.addFrame(t, 1 / fps) : picture.add(t, 1 / fps));
      picture.close();
      if (voice) { ui.say("Đang ghép âm thanh…"); await voice.add(sound); voice.close(); }
      ui.say("Đang đóng gói file…");
      await output.finalize();
    } catch (e) { output.cancel?.().catch(() => {}); throw e; }
    if (silent) problem = "Video đã xuất nhưng chưa có tiếng vì không tải được bộ mã hóa âm thanh. Kiểm tra mạng rồi xuất lại.";
    return output.target.buffer;
  }
  async function gifFile(ui) {
    const { GIFEncoder, quantize, applyPalette } = await import("../vendor/gifenc.min.js"), gif = GIFEncoder(), fps = Number(pick.gifFps);
    let x = null, small = null;
    await eachFrame(scaleOf(pick.gifSize), fps, "Đang tạo GIF", ui, async () => { small = Object.assign(document.createElement("canvas"), { width: preview.canvas.width, height: preview.canvas.height }); x = small.getContext("2d", { willReadFrequently: true }); }, (t, i) => {
      x.drawImage(preview.canvas, 0, 0);
      const { data } = x.getImageData(0, 0, small.width, small.height), palette = quantize(data, 256, { format: "rgb565" });
      /* Thời gian GIF tính theo phần trăm giây: dồn phần lẻ để tổng thời lượng không lệch. */
      gif.writeFrame(applyPalette(data, palette, "rgb565"), small.width, small.height, { palette, delay: (Math.round((i + 1) * 100 / fps) - Math.round(i * 100 / fps)) * 10 });
    });
    gif.finish();
    return gif.bytes();
  }
  async function stillFile(at) {
    preview.scaleTo(scaleOf(pick.size));
    preview.jump();
    const c = api.activeVisual(at) || visuals().at(-1);
    await preview.ready3();
    await preview.settle(c, Math.min(at, api.endOf(c) - 0.04));
    await preview.drawFull(c, Math.min(at, api.endOf(c) - 0.04));
    return new Promise((ok, no) => preview.canvas.toBlob(b => b ? ok(b) : no(new Error("Không tạo được ảnh.")), pick.stillType === "png" ? "image/png" : "image/jpeg", 0.93));
  }
  async function run() {
    const jobs = chosen(), playhead = state.playhead, made = [], add = (data, ext, type, key = "") => made.push(new File([data], `${key ? fileOf(key) : name()}.${ext}`, { type }));
    if (!jobs.length || state.busy) return;
    problem = "";
    dialog.close();
    let lock = null, stopped = false;
    await api.job(async (say, bar, signal) => {
      const ui = { say, bar, signal };
      lock = await navigator.wakeLock?.request("screen").catch(() => null);
      try {
        let sound = null;
        if (jobs.includes("video") || jobs.includes("audio")) { say("Đang trộn âm thanh…"); sound = await mixAudio(api.contentEnd(), signal); }
        if (jobs.includes("still")) add(await stillFile(playhead), pick.stillType, pick.stillType === "png" ? "image/png" : "image/jpeg");
        if (jobs.includes("lut")) { say("Đang tạo LUT…"); await new Promise(r => setTimeout(r)); made.push(...lutFiles(lutPick())); }
        if (jobs.includes("captions")) add(captionText(state.clips, pick.caption), pick.caption, CAPTIONS[pick.caption][1]);
        if (jobs.includes("audio")) { if (sound) { say("Đang ghi âm thanh…"); add(await soundFile(sound, pick.sound), pick.sound, SOUNDS[pick.sound][1], "audio"); } else problem = "Phim chưa có tiếng nên không có file âm thanh."; }
        if (jobs.includes("gif")) add(await gifFile(ui), "gif", "image/gif");
        if (jobs.includes("video")) add(await videoFile(sound, ui), pick.box, CONTAINERS[pick.box].type, "video");
      } catch (e) { if (signal.aborted) { stopped = true; throw e; } problem = "Chưa xuất được: " + e.message; }
    });
    lock?.release?.().catch(() => {});
    preview.engine.view.limit = 1920;
    preview.scaleTo(1);
    preview.jump();
    api.setPlayhead(playhead);
    if (stopped) return;
    if (made.length) { results = made.reverse(); api.keepExport(results); toast("Đã xuất xong. Bấm nút để lưu về máy."); }
    render();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  $("exportOpen").addEventListener("click", () => { api.stopPlayback(); problem = ""; render(); dialog.showModal(); });
  shut.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => { for (const m of body.querySelectorAll("video, audio")) m.pause(); });
  return { mix: mixAudio, musicOff: () => mute && state.clips.some(isMusic), preset: keep, saveLut, restore(files) { if (!results.length && files?.length) results = files; }, forget() { results = []; } };
}
