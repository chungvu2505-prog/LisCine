/* Bước 2 · Dựng theo mẫu: học nhịp, chuyển cảnh, hiệu ứng, nhạc của video mẫu rồi xếp file quay lên dòng thời gian. */
import { $, esc, optionList, slider, toast, dropZone, pickFiles } from "./ui.js";
import { analyzeSample, analyzeFootage, beatOf, contactSheets, imageThumb, Cancelled } from "./media.js";
import { buildPlan, shapeScenes, slotDurations, TRANSITIONS, EFFECTS } from "./plan.js";
import { makeMusic, toWav, MOODS } from "./music.js";
import { understand, AiError } from "./gemini.js";
import { nearestAspect } from "./preview.js";

export function initAuto(api) {
  const { state } = api, cfg = { match: 100, rate: 50, vfx: 50 };
  let ai = null;
  const sampleFile = () => api.sampleFile(), learnedOf = () => state.auto?.sample || null;
  const footage = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) !== "audio");
  const songs = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) === "audio");

  $("autoControls").innerHTML = `<div id="autoSliders"></div>
    <label class="check"><input type="checkbox" id="autoBeat" checked><span>Tự động khớp nhịp nhạc</span></label>
    <label class="field"><span>Nhạc</span><select id="autoMusic"><option value="make">Tự tạo nhạc theo nhịp mẫu (không bản quyền)</option><option value="mine">Dùng nhạc của tôi</option><option value="sample">Dùng tiếng của video mẫu</option><option value="none">Không nhạc, giữ tiếng gốc</option></select></label>
    <button type="button" class="btn wide" id="autoSong" hidden></button><p class="hint" id="autoSongNote" hidden>Tiếng của video mẫu có thể có bản quyền khi bạn đăng lên mạng.</p>
    <label class="field" id="autoMoodField"><span>Không khí nhạc</span><select id="autoMood"><option value="">Tự chọn theo mẫu</option>${optionList(MOODS)}</select></label>
    <label class="field"><span>Kiểu chuyển cảnh</span><select id="autoTransition"><option value="">Theo mẫu</option>${optionList(Object.fromEntries(Object.entries(TRANSITIONS).filter(([k]) => k !== "none")))}</select></label>
    <label class="field"><span>Dặn thêm cho AI (không bắt buộc)</span><textarea id="autoNote" rows="2" maxlength="300" placeholder="Ví dụ: mở bằng mặt tiền quán, kết bằng logo"></textarea></label>
    <p class="hint">Chỉnh xong thì bấm “Áp dụng phong cách mẫu vào toàn bộ”. Cảnh đã khóa được giữ nguyên.</p>`;
  for (const [key, label] of [["match", "Mức độ khớp nhịp cắt"], ["rate", "Tần suất dùng chuyển cảnh"], ["vfx", "Cường độ hiệu ứng (VFX)"]])
    $("autoSliders").append(slider({ id: "auto-" + key, label, min: 0, max: 100, unit: "%", base: cfg[key], onInput: v => { cfg[key] = v; } }).el);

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
      if (state.auto.style) rows.unshift(["Phong cách", [state.auto.style.name, state.auto.style.summary].filter(Boolean).join(". ")]);
      facts.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    }
    $("autoSong").hidden = music !== "mine";
    $("autoSong").textContent = song ? "✓ " + song.name + ", chạm để đổi" : "Chọn tệp nhạc";
    $("autoSongNote").hidden = music !== "sample";
    $("autoMoodField").hidden = music !== "make";
  }
  async function lookAt(files, say, bar, signal) {
    for (const [i, f] of files.entries()) {
      say(`Đang xem ${f.name} (${i + 1}/${files.length})…`);
      if (api.kindOf(f.type) === "image") { f.moments ||= [{ t: 0, score: 0.6, motion: 0 }]; f.thumbs ||= [{ t: 0, url: await imageThumb(api.getUrl(f)) }]; }
      else if (!f.moments || !f.thumbs?.length) Object.assign(f, await analyzeFootage(api.getUrl(f), { signal, progress: p => bar(0.4 + 0.35 * (i + p) / files.length) }));
    }
  }
  async function askAi(learned, scenes, files, slotCount, bpm, signal) {
    const pre = state.pre, idea = pre ? [{ marketing: "video quảng cáo", mv: "MV ca nhạc", film: "phim ngắn" }[pre.type], pre.brief].filter(Boolean).join(": ") : "", note = [$("autoNote").value.trim(), idea].filter(Boolean).join(". ").slice(0, 700);
    const id = [learned.name, learned.duration, slotCount, note, ...files.map(f => f.id)].join("|");
    if (ai?.id === id) return ai.result;
    const total = files.reduce((s, f) => s + (f.duration || 3), 0), frames = [], items = [], seenScenes = scenes.slice(0, 40);
    seenScenes.forEach((s, i) => { if (s.thumb) items.push({ label: "S" + (i + 1), url: s.thumb }); });
    seenScenes.forEach((s, i) => s.edge?.forEach((url, k) => items.push({ label: `C${i + 1}${"ab"[k]}`, url })));
    files.forEach((f, n) => {
      const want = Math.min(f.thumbs.length, Math.max(3, Math.round(60 * (f.duration || 3) / total)));
      for (let k = 0; k < want; k++) { const th = f.thumbs[Math.floor((k + 0.5) * f.thumbs.length / want)]; frames.push({ id: `${n + 1}.${k + 1}`, fileId: f.id, t: th.t, url: th.url }); }
    });
    const used = frames.slice(0, 100), sheets = [...await contactSheets(items), ...await contactSheets(used.map(f => ({ label: f.id, url: f.url })))];
    const result = await understand({ sheets, scenes: seenScenes, bpm, slotCount, frames: used, note, signal });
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
    if (!sampleFile() && !learnedOf()) throw new Error("Bạn chưa chọn video dựng mẫu ở cột bên trái.");
    if (!files.length) throw new Error("Bạn chưa thêm file quay gốc ở cột bên trái.");
    if (music === "mine" && !song) throw new Error("Bạn chưa chọn tệp nhạc.");
    if (music === "sample" && !sampleFile()) throw new Error("Hãy chọn lại video mẫu để lấy tiếng.");
    const learned = await learn(say, bar, signal);
    let scenes = splitLongTake(learned).map(s => ({ ...s }));
    await lookAt(files, say, bar, signal);
    const heard = learned.beat.confidence > 0.12 && learned.beat.bpm;
    let bpm = heard || paceBpm(scenes), offset = 0;
    if (music === "mine") { say("Đang nghe nhạc của bạn…"); song.beat ||= await beatOf(song.blob); bpm = song.beat.bpm; offset = song.beat.phase; }
    if (music === "sample") { bpm = heard || 0; offset = bpm ? learned.beat.phase : 0; }
    const grid = onBeat && music !== "none" ? bpm : 0, usable = files.map(f => ({ id: f.id, duration: f.duration || 10, moments: f.moments }));
    let limit = Math.min(90, usable.reduce((s, f) => s + f.duration, 0));
    if (music === "mine") limit = Math.min(limit, song.duration - offset);
    if (music === "sample") limit = Math.min(limit, learned.duration - offset);
    const count = slotDurations(shapeScenes(scenes, cfg), { bpm: grid, limit }).length;
    let seen = null, warning = "";
    if (api.aiReady()) {
      say("AI đang hiểu nội dung video của bạn…");
      bar(0.8);
      try { seen = await askAi(learned, scenes, files, count, heard || 0, signal); }
      catch (e) { if (!(e instanceof AiError)) throw e; warning = e.message + ". Đã dựng bằng phân tích trên máy, chưa có AI."; }
      if (signal.aborted) throw new Cancelled();
      seen?.transitions.forEach((type, i) => { if (scenes[i].transition === "none") scenes[i].transition = type; });
      if (seen) scenes.forEach((s, i) => { s.fx = seen.effects.get(i) || "none"; });
      seen?.labels.forEach((labels, id) => { const f = state.files.find(x => x.id === id); if (f) f.labels = labels; });
    }
    say("Đang xếp cảnh theo nhịp…");
    const noted = { ...learned, scenes: learned.scenes.length > 1 ? scenes.map((s, i) => ({ ...learned.scenes[i], transition: s.transition, fx: s.fx })) : learned.scenes };
    scenes = shapeScenes(scenes, { ...cfg, transition: $("autoTransition").value });
    const pinned = new Map(state.clips.filter(c => c.pinned && c.slot !== undefined && api.isVisual(c)).map(c => [c.slot, c]));
    const plan = buildPlan({ scenes, files: usable, bpm: grid, limit, order: seen?.order, factors: seen?.factors, pinned });
    if (!plan.length) throw new Error("File quay quá ngắn để dựng.");
    const length = plan.at(-1).start + plan.at(-1).duration, mood = $("autoMood").value || seen?.style.mood || guessMood(scenes, bpm);
    let track = null;
    if (music === "make") {
      say("Đang tạo nhạc nền…");
      const blob = toWav(await makeMusic({ bpm, mood, duration: length }));
      track = { id: api.uid(), name: `Nhạc ${MOODS[mood].toLowerCase()} ${Math.round(bpm)} BPM.wav`, type: "audio/wav", size: blob.size, blob, url: null, duration: length + 1.2, role: "made" };
    } else if (music === "mine") track = song;
    else if (music === "sample") track = sampleFile();
    if (signal.aborted) throw new Cancelled();
    commit({ plan, pinned, seen, track, offset, length, learned: noted, scenes, muted: music !== "none", bpm: music === "none" ? 0 : bpm });
    if (warning) api.notify(warning);
    toast(`Đã dựng ${plan.length} cảnh, ${length.toFixed(1)} giây${grid ? `, cắt theo ${Math.round(grid)} BPM` : ""}.`);
  }
  function commit({ plan, pinned, seen, track, offset, length, learned, scenes, muted, bpm }) {
    api.checkpoint();
    const ensure = (id, name, kind) => { let t = state.tracks.find(x => x.kind === kind); if (!t) state.tracks.push(t = api.newTrack(id, name, kind)); t.hidden = t.muted = false; return t.id; };
    const v = ensure("v1", "Hình ảnh chính", "video"), a = ensure("a1", "Âm thanh & Nhạc nền", "audio"), t = ensure("t1", "Lớp hiệu ứng & Chữ", "text"), before = new Set(state.clips.map(c => c.fileId));
    const clips = plan.map((s, n) => {
      const old = pinned.get(s.slot);
      if (old) return { ...old, trackId: v, start: s.start };
      const f = state.files.find(x => x.id === s.fileId), still = api.kindOf(f.type) === "image", source = scenes[s.slot];
      const c = { id: api.uid(), fileId: f.id, name: f.name, trackId: v, start: s.start, duration: s.duration, sourceIn: still ? 0 : s.sourceIn, sourceOut: s.sourceIn + s.duration, kind: api.kindOf(f.type), slot: s.slot, transition: s.transition, fx: s.fx || { type: "none", amount: 50 }, speed: 1, fit: "cover", muted };
      c.why = [`Cảnh ${n + 1}: dài ${s.duration.toFixed(1)} giây theo cảnh ${s.slot + 1} của mẫu`, s.transition !== "none" && TRANSITIONS[s.transition], c.fx.type !== "none" && EFFECTS[c.fx.type], !s.reason && source?.motion !== undefined && (source.motion > 0.65 ? "chọn đoạn nhiều chuyển động" : source.motion < 0.25 ? "chọn đoạn tĩnh" : ""), s.reason && "AI: " + s.reason].filter(Boolean).join(" · ");
      c.aiBase = structuredClone({ fileId: c.fileId, name: c.name, kind: c.kind, sourceIn: c.sourceIn, sourceOut: c.sourceOut, transition: c.transition, fx: c.fx, speed: 1 });
      return c;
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
    /* Nhạc tự tạo của lần dựng cũ bị bỏ khi cả dòng thời gian lẫn lịch sử hoàn tác đều không dùng nữa. */
    const old = new Set(state.history.flatMap(h => h.clips.map(c => c.fileId)));
    state.files = state.files.filter(f => f.role !== "made" || f === track || before.has(f.id) || old.has(f.id));
    state.clips = clips;
    state.selected = clips[0].id;
    state.auto = { sample: slim(learned), beat: { bpm, offset: 0 }, style: seen ? { ...seen.style, model: seen.model } : null };
    api.setAspect(nearestAspect(learned.width, learned.height));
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
  $("autoMusic").addEventListener("change", render);
  $("autoSong").addEventListener("click", () => pickFiles("audio/*", false, async list => { await api.readFiles(list); render(); }));
  return { render };
}
