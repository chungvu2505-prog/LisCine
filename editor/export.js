/* Xuất dự án: video MP4, LUT, danh sách cắt EDL, lịch quay. */
import { $, el, esc, toast, download, fileName } from "./ui.js";
import { meanRate, rateAt } from "./ramp.js";
import { fontOf } from "./text.js";
import { buildLut, cubeText } from "./color.js";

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
export function initExport(api) {
  const { state, grade, prep, preview } = api, dialog = $("exportDialog"), body = $("exportBody"), name = () => fileName($("projectName").value);
  const visuals = () => state.clips.filter(api.isVisual).sort((a, b) => a.start - b.start);
  let result = null;
  const card = (title, note, ...nodes) => { const c = el(`<section class="card"><h3>${esc(title)}</h3><p class="hint">${esc(note)}</p></section>`), r = el('<div class="row"></div>'); r.append(...nodes); c.append(r); return c; };
  const button = (text, fn, cls = "btn", off = false) => { const b = el(`<button type="button" class="${cls}">${esc(text)}</button>`); b.disabled = off; b.addEventListener("click", fn); return b; };

  function render() {
    body.replaceChildren();
    const size = el('<select aria-label="Độ phân giải"><option value="1.5">1080p</option><option value="1">720p, nhanh hơn</option></select>'), rate = el('<select aria-label="Tốc độ khung hình"><option>25</option><option>30</option><option>24</option></select>'), any = visuals().length > 0, c = api.getClip(state.selected), g = c?.grade;
    body.append(card("Video hoàn chỉnh (MP4)", any ? "Gồm hình, hiệu ứng, màu, chữ và nhạc. Giữ LisCine mở trong lúc xuất." : "Chưa có cảnh trên dòng thời gian.", size, rate, button("Xuất video", () => { dialog.close(); makeVideo(Number(size.value), Number(rate.value)); }, "go", !any)));
    if (result) body.append(card("Video vừa xuất", `${result.name}, ${(result.size / 1048576).toFixed(1)} MB`, button("Tải về", () => download(result, result.name), "go"), ...(navigator.canShare?.({ files: [result] }) ? [button("Chia sẻ / Lưu vào Ảnh", () => navigator.share({ files: [result] }).catch(() => {}))] : [])));
    body.append(card("Bộ màu LUT cho DaVinci Resolve, CapCut", g ? `LUT của cảnh “${c.name}” đang chọn.` : "Chọn một cảnh đã chỉnh màu ở bước 3.", button("LUT 33³ (.cube)", () => cube(c, 33), "btn", !g), button("LUT 17³ (.cube)", () => cube(c, 17), "btn", !g), button("HaldCLUT (.png)", () => hald(c), "btn", !g)));
    body.append(card("Danh sách cắt (EDL)", "Mở trong DaVinci Resolve để dựng lại đúng điểm cắt với file gốc.", button("Tải .edl", () => { download(new Blob([edl(visuals(), name())], { type: "text/plain" }), name() + ".edl"); }, "btn", !any)));
    body.append(card("Lịch quay", prep.hasSheet() ? "Có ảnh khung hình, bối cảnh thật và đạo cụ." : "Tạo storyboard ở bước 1 trước.", button("Xuất PDF / In lịch quay", () => { dialog.close(); prep.printSheet(); }, "btn", !prep.hasSheet())));
    const old = el('<a class="btn" href="mau-cu.html">Mở công cụ màu cũ</a>');
    body.append(card("Khác", "Công cụ màu cũ vẫn còn chức năng tách người và nền.", old, button("Tạo dự án mới", () => { dialog.close(); api.newProject(); })));
  }
  const cube = (c, n) => { download(new Blob([cubeText(buildLut(c.grade, n), n, "LisCine " + c.name)], { type: "application/octet-stream" }), `${fileName(c.name.replace(/\.[^.]+$/, ""))} LUT${n}.cube`); toast("Đã xuất LUT."); };
  function hald(c) {
    const n = 64, lut = buildLut(c.grade, n), cv = Object.assign(document.createElement("canvas"), { width: 512, height: 512 }), x = cv.getContext("2d"), im = x.createImageData(512, 512);
    for (let i = 0; i < n ** 3; i++) { for (let k = 0; k < 3; k++) im.data[i * 4 + k] = Math.round(lut[i * 3 + k] * 255); im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    cv.toBlob(b => { download(b, fileName(c.name.replace(/\.[^.]+$/, "")) + " HaldCLUT.png"); toast("Đã xuất HaldCLUT."); }, "image/png");
  }
  async function mixAudio(length, signal) {
    const rate = 48000, ctx = new OfflineAudioContext(2, Math.ceil(length * rate), rate), kept = new Map();
    let used = 0;
    for (const c of state.clips) {
      const track = api.getTrack(c.trackId), file = api.getFile(c.fileId);
      if (!["audio", "video"].includes(c.kind) || c.muted || track.muted || track.hidden || !file) continue;
      if (signal.aborted) return null;
      if (!kept.has(file.id)) kept.set(file.id, await file.blob.arrayBuffer().then(b => ctx.decodeAudioData(b)).catch(() => null));
      const buffer = kept.get(file.id);
      if (!buffer) continue;
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      if (c.ramp?.points) node.playbackRate.setValueCurveAtTime(Float32Array.from({ length: 128 }, (_, i) => rateAt(c, c.duration * i / 127)), c.start, c.duration);
      else node.playbackRate.value = c.speed || 1;
      /* Vào ra mềm để không có tiếng lụp bụp ở nhát cắt; nhạc còn dài hơn phim thì hạ dần ở cuối. */
      const g = ctx.createGain(), end = c.start + c.duration, soft = c.transition && c.transition !== "none" ? Math.min(0.3, c.duration / 3) : 0.012, out = c.kind === "audio" && !c.sfx && buffer.duration > c.sourceIn + c.duration + 0.2 ? Math.min(0.6, c.duration / 3) : 0.012;
      if (!c.sfx) { g.gain.setValueAtTime(0, c.start); g.gain.linearRampToValueAtTime(1, c.start + soft); g.gain.setValueAtTime(1, Math.max(c.start + soft, end - out)); g.gain.linearRampToValueAtTime(0, end); }
      node.connect(g);
      g.connect(ctx.destination);
      node.start(c.start, Math.min(c.sourceIn, buffer.duration));
      node.stop(c.start + c.duration);
      used++;
    }
    return used ? ctx.startRendering() : null;
  }
  async function makeVideo(scale, fps) {
    const length = api.contentEnd(), keep = state.playhead;
    let lock = null, silent = false, output = null;
    const ok = await api.job(async (say, bar, signal) => {
      if (typeof VideoEncoder === "undefined") throw new Error("Trình duyệt này chưa xuất được video. Hãy cập nhật iPadOS hoặc dùng Safari, Chrome mới hơn.");
      lock = await navigator.wakeLock?.request("screen").catch(() => null);
      say("Đang chuẩn bị bộ mã hóa…");
      const mb = await import("../vendor/mediabunny.min.js");
      preview.scaleTo(scale);
      const { canvas } = preview, codec = await mb.getFirstEncodableVideoCodec(["avc", "hevc", "vp9", "av1"], { width: canvas.width, height: canvas.height, bitrate: mb.QUALITY_HIGH });
      if (!codec) throw new Error("Thiết bị không mã hóa được video ở độ phân giải này, thử 720p.");
      await Promise.all(state.clips.filter(c => c.kind === "text").map(c => document.fonts.load(fontOf(c, 40), c.text).catch(() => {})));
      say("Đang trộn âm thanh…");
      const sound = await mixAudio(length, signal);
      output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
      const picture = new mb.CanvasSource(canvas, { codec, bitrate: mb.QUALITY_HIGH, keyFrameInterval: 2 });
      output.addVideoTrack(picture, { frameRate: fps });
      let voice = null;
      if (sound) {
        const audioCodec = await mb.getFirstEncodableAudioCodec(["aac", "opus"], { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 });
        if (audioCodec) { voice = new mb.AudioBufferSource({ codec: audioCodec, bitrate: 192000 }); output.addAudioTrack(voice); } else silent = true;
      }
      await output.start();
      const total = Math.max(1, Math.round(length * fps));
      preview.jump();
      for (let i = 0; i < total; i++) {
        if (signal.aborted) throw new Error("Đã dừng");
        const t = i / fps, c = api.activeVisual(t);
        await preview.settle(c, t);
        preview.draw(c, t, true);
        await picture.add(t, 1 / fps);
        if (i % 5 === 0) { bar(i / total); say(`Đang xuất video ${Math.round(i / total * 100)}%`); await new Promise(r => setTimeout(r)); }
      }
      if (voice) { say("Đang ghép âm thanh…"); await voice.add(sound); }
      await output.finalize();
      result = new File([output.target.buffer], name() + ".mp4", { type: "video/mp4" });
    });
    if (!ok && output && output.state !== "finalized") output.cancel?.().catch(() => {});
    lock?.release?.().catch(() => {});
    preview.scaleTo(1);
    preview.jump();
    api.setPlayhead(keep);
    if (!ok) return;
    if (silent) api.notify("Video đã xuất nhưng chưa có tiếng, vì trình duyệt này chưa mã hóa được âm thanh. Cập nhật iPadOS 26 trở lên để có tiếng.");
    render();
    dialog.showModal();
    toast("Đã xuất xong video.");
  }
  $("exportOpen").addEventListener("click", () => { render(); dialog.showModal(); });
  $("exportClose").addEventListener("click", () => dialog.close());
}
