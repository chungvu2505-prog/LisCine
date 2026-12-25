/* Lớp Giọng đọc: thu bằng micro, chọn file, hoặc giọng Gemini; nhạc tự hạ khi có lời; phụ đề từng cụm bám theo tiếng. */
import { $, el, esc, applyBar, optionList, pickFiles, slider, toast } from "./ui.js";
import { decodeMono } from "./media.js";
import { captionChunks } from "./viral.js";
import { joinSpans, speechSpans } from "./loudness.js";
import { speak, transcribe, VOICES } from "./gemini.js";
export function initVoice(api) {
  const { state } = api;
  let recorder = null, wish = null, seen = null;
  const mine = () => state.clips.filter(c => c.vo).sort((a, b) => a.start - b.start), track = () => state.tracks.find(t => t.id === "o1"), conf = () => ({ depth: -12, ...state.voice });
  /* Lời gợi sẵn: lời dẫn ở thẻ Kịch bản nếu có. */
  const written = () => (state.auto?.voice?.cues || []).map(c => c.text?.replace(/\*|\[[A-Z_]+\]/g, "").trim()).filter(Boolean).join(" ");
  /* Những quãng có lời trên phim, để hạ nhạc. */
  function spans() {
    return joinSpans(mine().filter(c => { const t = api.getTrack(c.trackId); return !c.muted && t && !t.muted && !t.hidden; }).flatMap(c => (c.speech?.length ? c.speech : [[c.sourceIn, c.sourceIn + c.duration]]).map(([a, b]) => [Math.max(c.start, a - c.sourceIn + c.start), Math.min(c.start + c.duration, b - c.sourceIn + c.start)])));
  }
  async function listen(c) {
    if (c.speech) return;
    const m = await decodeMono(api.getFile(c.fileId).blob);
    c.speech = m ? speechSpans(m.samples, m.rate) : [];
  }
  /* Đặt một bản thu lên lớp Giọng đọc; bản cũ được thay. */
  async function place(blob, name, text = "") {
    const [f] = await api.readFiles([new File([blob], name, { type: blob.type || "audio/wav" })], "voice");
    if (!f) return null;
    const film = api.sceneClips().at(-1), end = film ? film.start + film.duration : 0, c = { id: api.uid(), fileId: f.id, name, trackId: "o1", start: 0, duration: end ? Math.min(f.duration, end) : f.duration, sourceIn: 0, kind: "audio", vo: true, ...(text && { said: text }) };
    c.sourceOut = c.duration;
    await listen(c);
    api.checkpoint();
    state.clips = [...state.clips.filter(x => !x.vo), c];
    state.selected = c.id;
    state.picked = new Set([c.id]);
    api.recalcDuration();
    if (end && f.duration > end + 0.3) toast(`Giọng dài ${f.duration.toFixed(1).replace(".", ",")} giây, dài hơn phim nên phần cuối bị cắt. Rút gọn lời hoặc dựng phim dài hơn.`);
    return c;
  }
  function captions(text) {
    const list = mine(), c = list[0], t = state.tracks.find(x => x.id === "t2" && x.kind === "text") || null;
    if (!c || !text.trim()) return 0;
    const rows = captionChunks(text, spans());
    const old = state.clips.filter(x => x.cap), busy = state.clips.some(x => x.kind === "text" && !x.cap), lane = old[0]?.trackId || (busy ? (t && !state.clips.some(x => x.trackId === t.id && !x.cap) ? t : api.makeTrack("text")).id : state.tracks.find(x => x.kind === "text").id);
    state.clips = [...state.clips.filter(x => !x.cap), ...rows.map(r => ({ id: api.uid(), fileId: null, name: "Phụ đề", kind: "text", cap: true, auto: true, trackId: lane, start: r.start, duration: r.duration, sourceIn: 0, sourceOut: r.duration, text: r.text, position: "bottom", look: "box", font: "ui", anim: "none", size: 6, color: "#ffffff" }))];
    return rows.length;
  }
  async function record(button) {
    if (recorder) { recorder.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { toast("Trình duyệt này chưa thu âm được. Hãy thu bằng Ghi âm của máy rồi chọn file."); return; }
    let mic = null;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch { toast("Chưa được phép dùng micro. Mở quyền micro cho trang này rồi thử lại."); return; }
    const parts = [], type = ["audio/mp4", "audio/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
    recorder = new MediaRecorder(mic, type ? { mimeType: type } : {});
    recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    recorder.onstop = async () => {
      const kind = (recorder.mimeType || type || "audio/webm").split(";")[0];
      for (const x of mic.getTracks()) x.stop();
      recorder = null;
      api.stopPlayback();
      if (!parts.length) { api.refresh(); return; }
      const raw = new Blob(parts, { type: kind }), m = await decodeMono(raw);
      /* Bản thu của trình duyệt thường thiếu thời lượng, nên lưu lại thành WAV. */
      if (!m) { toast("Không đọc được bản thu."); api.refresh(); return; }
      const { toWav } = await import("./music.js"), buffer = new AudioBuffer({ length: m.samples.length, numberOfChannels: 1, sampleRate: m.rate });
      buffer.copyToChannel(m.samples, 0);
      await place(toWav(buffer), "Giọng thu.wav", wish?.text || "");
      api.refresh();
      toast("Đã đặt giọng lên lớp Giọng đọc.");
    };
    recorder.start();
    button.textContent = "■ Dừng thu";
    api.setPlayhead(0);
    toast("Đang thu. Đọc xong thì bấm Dừng thu.");
  }
  const blobOf = async c => api.getFile(c.fileId).blob;
  function render(body) {
    const c = mine()[0], key = c?.id || "none";
    if (!wish || seen !== key) { seen = key; wish = { text: c?.said || wish?.text || written(), depth: conf().depth, voice: wish?.voice || "Kore", caps: true }; }
    const machine = typeof speechSynthesis !== "undefined" && speechSynthesis.getVoices().some(v => /^vi/i.test(v.lang));
    body.innerHTML = `<h4>Giọng đọc</h4><p class="hint">${c ? `${esc(c.name)}, ${c.duration.toFixed(1).replace(".", ",")} giây` : "Chưa có giọng"}</p>
      <label class="field"><span>Lời đọc</span><textarea id="voText" rows="4" maxlength="2000" placeholder="Gõ lời bạn muốn đọc. Có lời dẫn ở thẻ Kịch bản thì tự điền vào đây.">${esc(wish.text)}</textarea></label>
      <div class="row"><button type="button" class="btn" id="voRec">● Thu giọng tôi</button><button type="button" class="btn" id="voFile">Chọn file giọng</button></div>
      ${api.aiReady() ? `<div class="two"><label class="field"><span>Giọng AI</span><select id="voVoice">${optionList(VOICES, wish.voice)}</select></label><button type="button" class="btn" id="voAi">✦ Đọc bằng Gemini</button></div>` : `<button type="button" class="btn wide" id="voKey">✦ Bật Gemini miễn phí để có giọng AI</button>`}
      <button type="button" class="btn wide" id="voTry"${machine ? "" : " hidden"}>Nghe thử bằng giọng của máy</button><p class="hint"${machine ? "" : " hidden"}>Giọng của máy chỉ nghe thử, trình duyệt không cho ghi vào video.</p>
      <div id="voDepth"></div><label class="check"><input type="checkbox" id="voCaps"${wish.caps ? " checked" : ""}><span>Phụ đề chạy theo giọng, 3 đến 5 từ một lần</span></label>
      ${c && api.aiReady() ? '<button type="button" class="btn wide" id="voHear">✦ Nghe bản thu rồi viết lại lời</button>' : ""}${c ? '<button type="button" class="btn wide" id="voDrop">Xóa giọng đọc</button>' : ""}`;
    $("voText").addEventListener("input", e => { wish.text = e.target.value; });
    $("voCaps").addEventListener("change", e => { wish.caps = e.target.checked; });
    $("voDepth").replaceWith(slider({ id: "voDepth", label: "Hạ nhạc khi có lời", min: -14, max: -10, unit: " dB", base: -12, value: wish.depth, onInput: v => { wish.depth = v; } }).el);
    $("voRec").addEventListener("click", e => record(e.currentTarget));
    $("voFile").addEventListener("click", () => pickFiles("audio/*", false, async ([f]) => { if (f && await place(f, f.name, wish.text)) { api.refresh(); toast("Đã đặt giọng lên lớp Giọng đọc."); } }));
    $("voKey")?.addEventListener("click", api.openAi);
    $("voVoice")?.addEventListener("change", e => { wish.voice = e.target.value; });
    $("voAi")?.addEventListener("click", async () => {
      const text = wish.text.trim();
      if (!text) { toast("Gõ lời đọc trước đã."); return; }
      await api.job(async (say, bar, signal) => { say("Gemini đang đọc lời của bạn…"); const wav = await speak(text, wish.voice, signal); await place(wav, "Giọng AI.wav", text); if (wish.caps) captions(text); });
      api.refresh();
    });
    $("voTry").addEventListener("click", () => { const u = new SpeechSynthesisUtterance(wish.text || "Xin chào"); u.lang = "vi-VN"; u.voice = speechSynthesis.getVoices().find(v => /^vi/i.test(v.lang)) || null; speechSynthesis.cancel(); speechSynthesis.speak(u); });
    $("voHear")?.addEventListener("click", async () => {
      await api.job(async (say, bar, signal) => { say("Gemini đang nghe bản thu…"); wish.text = await transcribe(await blobOf(c), signal); });
      render(body);
    });
    $("voDrop")?.addEventListener("click", () => { api.checkpoint(); state.clips = state.clips.filter(x => !x.vo && !x.cap); state.selected = null; api.recalcDuration(); api.refresh(); toast("Đã xóa giọng đọc. Bấm ↶ để lấy lại."); });
    body.append(applyBar({ id: "voApply", onCancel: () => { wish = null; render(body); }, onApply: async () => {
      const now = mine()[0];
      if (now) await listen(now);
      api.checkpoint();
      state.voice = { ...conf(), depth: wish.depth };
      let n = 0;
      if (now) { now.said = wish.text; if (wish.caps) n = captions(wish.text); else state.clips = state.clips.filter(x => !x.cap); }
      api.recalcDuration();
      api.refresh();
      toast(!now ? "Đã lưu mức hạ nhạc. Thu hoặc chọn giọng để thấy tác dụng." : n ? `Đã áp dụng: ${n} dòng phụ đề, nhạc hạ ${Math.abs(wish.depth)} dB khi có lời.` : `Đã áp dụng: nhạc hạ ${Math.abs(wish.depth)} dB khi có lời.${wish.caps && !wish.text.trim() ? " Gõ lời đọc để có phụ đề." : ""}`);
    } }));
  }
  return { render, spans, place, captions, depth: () => conf().depth, has: () => mine().length > 0 };
}
