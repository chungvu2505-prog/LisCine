/* Bảng "vì sao AI dựng như vậy": điểm giám khảo, nhãn từng đoạn, lời dẫn, và những gì AI học được từ các lần sửa. */
import { $, esc, toast, download, fileName, pickFiles } from "./ui.js";
import { CRITERIA, holdCurve } from "./critic.js";
import { LABELS, classify, applyMarks, honour } from "./segments.js";
import { FEATURES, diffEdit, labelEvent, rateEvent, learned, labelReport, examples, merge, cleanEvents, readEvents, writeEvents } from "./learn.js";
import { look, describeShot, isEnergetic } from "./director.js";
import { describe } from "./scenes.js";
import { bestParts } from "./best.js";
import { makeCues, checkCue, narrate, emphasis, speakTime, syllables, cuesText, cuesSrt } from "./cinema.js";
import { checkSegments, checkEDL, checkCinema } from "./schema.js";
import { contactSheets } from "./media.js";
import { AiError } from "./gemini.js";
import { genreName } from "./styles.js";
const vn = (v, d = 1) => v.toFixed(d).replace(".", ","), r2 = v => Math.round(v * 100) / 100;

export function initBrain(api, { rebuild, factsOf }) {
  const { state } = api, box = $("brainBox");
  let picked = null;
  const raw = () => state.files.filter(f => api.isRaw(f) && f.moments?.length), kept = { key: null, files: [] };
  /* Chỉ tính lại khi tư liệu hoặc nhãn của người dùng thật sự đổi. */
  const seenFiles = () => { const list = raw(), key = list.flatMap(f => [f.moments, JSON.stringify(f.marks || 0), (f.keys || []).filter(k => k.star).length]); if (!kept.key || key.length !== kept.key.length || key.some((x, i) => x !== kept.key[i])) { kept.key = key; kept.files = describe(list.map(f => ({ id: f.id, duration: f.duration || 4, marks: f.marks, moments: applyMarks(f.moments, f.marks) }))); } return kept.files; };
  const genreNow = () => state.auto?.base?.genre || state.auto?.genre || state.auto?.guess || "", know = genre => learned(readEvents(), genre);
  const seer = files => (id, from, len) => { const f = files.find(x => x.id === id); return f ? look(f, from, len) : null; };
  const shots = () => state.clips.filter(c => api.isVisual(c) && c.trackId === (state.tracks.find(t => t.kind === "video")?.id)).sort((a, b) => a.start - b.start);

  /* ---------- Học ---------- */
  /* So dòng thời gian hiện tại với bản AI vừa dựng. Gọi bao nhiêu lần cũng được, mỗi bản chỉ được tính một lần. */
  function harvest() {
    const base = state.auto?.base;
    if (!base) return 0;
    const fresh = diffEdit(base, state.clips.filter(api.isVisual), seer(seenFiles()), v => v ? describeShot(v).toLowerCase() : "ảnh tĩnh"), old = readEvents(), now = merge(old, base.id, fresh, ["pair", "tempo"]);
    if (fresh.length || now.length !== old.length) writeEvents(now);
    return fresh.length;
  }
  function vote(up) {
    const base = state.auto?.base, judge = state.auto?.judge;
    if (!base || !judge) return;
    harvest();
    writeEvents(merge(readEvents(), base.id, [rateEvent({ build: base.id, genre: base.genre, up, score: judge.parts })], ["rate"]));
    state.auto = { ...state.auto, judge: { ...judge, vote: up ? "up" : "down" }, ...(!up && { refused: [...(state.auto.refused || []), base.shots.map(s => ({ fileId: s.fileId, at: s.start, from: s.sourceIn, to: s.sourceOut }))].slice(-3) }) };
    api.markDirty();
    if (up) { toast("Đã ghi nhớ. Lần sau AI sẽ nghiêng về cách dựng này."); render(); } else rebuild();
  }

  /* ---------- Nhãn đoạn ---------- */
  function labelAll() {
    const files = seenFiles();
    if (!files.length) return [];
    const found = honour(bestParts(files), files), out = classify(files, found, { taste: know(genreNow()).taste });
    for (const r of out) { const f = state.files.find(x => x.id === r.id); f.segs = r.segments; }
    return out;
  }
  function mark(fileId, seg, label) {
    const f = state.files.find(x => x.id === fileId), files = seenFiles(), see = seer(files), opposite = label === "CUT" ? ["KEEP", "HIGHLIGHT"] : ["CUT"], peers = state.files.flatMap(x => (x.segs || []).filter(s => opposite.includes(s.label) && !(x === f && s.id === seg.id)).map(s => see(x.id, s.from, s.to - s.from))).filter(Boolean).slice(0, 40);
    const key = `${fileId}@${seg.from}-${seg.to}`, guess = seg.guess || seg.label, event = labelEvent({ build: state.auto?.base?.id || "", genre: genreNow(), key, seen: see(fileId, seg.from, seg.to - seg.from), from: guess, to: label, confidence: seg.sure ?? seg.confidence, peers: guess === label ? [] : peers, note: guess === label ? "" : `đổi nhãn “${seg.shot || "đoạn"}” từ ${LABELS[guess].toLowerCase()} thành ${LABELS[label].toLowerCase()}` });
    writeEvents([...readEvents().filter(e => !(e.kind === "label" && e.key === key)), { at: Date.now(), ...event }].slice(-400));
    f.marks = [...(f.marks || []).filter(m => m.to <= seg.from + 0.01 || m.from >= seg.to - 0.01), { from: seg.from, to: seg.to, label }];
    Object.assign(seg, { label, confidence: 1, by: "user" });
    api.markDirty();
    render();
  }

  /* ---------- Lời dẫn ---------- */
  function planNow() { const see = seer(seenFiles()); return shots().map(c => ({ start: c.start, duration: c.duration, role: c.role || "Phần thêm tay", fileId: c.fileId, sourceIn: c.sourceIn, see: c.kind === "video" ? see(c.fileId, c.sourceIn, Math.max(0.2, c.sourceOut - c.sourceIn)) : null })); }
  const cuesNow = () => { const s = state.auto?.script, plan = planNow(); return s && plan.length ? makeCues(plan, s, { energetic: isEnergetic(s.genre), old: state.auto.voice?.cues || [], labelsOf: id => state.files.find(f => f.id === id)?.labels || [] }) : []; };
  const keepCues = (cues, title = state.auto.voice?.title || "") => { state.auto = { ...state.auto, voice: { title, cues } }; api.markDirty(); };
  async function writeVoice() {
    if (!api.aiReady()) { toast("Bật ✦ AI ở đầu trang để viết lời dẫn, hoặc tự gõ lời vào từng câu."); return; }
    await api.job(async (say, bar, signal) => {
      say("AI đang xem hình và viết lời dẫn…");
      const cues = cuesNow(), plan = planNow(), items = [];
      for (const c of cues) for (const [n, id] of c.shots.slice(0, 3).entries()) { const s = plan[Number(id.slice(1)) - 1], th = state.files.find(f => f.id === s.fileId)?.thumbs; if (th?.length) items.push({ label: c.id + "abc"[n], url: th.reduce((a, b) => Math.abs(b.t - s.sourceIn - s.duration / 2) < Math.abs(a.t - s.sourceIn - s.duration / 2) ? b : a).url }); }
      let made;
      try { made = await narrate(cues, { sheets: await contactSheets(items), signal, facts: factsOf(), genre: genreName(state.auto.script.genre), examples: examples(readEvents(), state.auto.script.genre) }); }
      catch (e) { if (!(e instanceof AiError)) throw e; api.notify(e.message + ". Lời dẫn chưa được viết."); return; }
      api.checkpoint();
      keepCues(made.cues, made.title);
      toast("Đã viết xong lời dẫn. Đọc thử rồi sửa cho đúng giọng của bạn.");
    });
    render();
  }

  /* ---------- Xuất dữ liệu ---------- */
  function bundle() {
    const nameOf = id => state.files.find(f => f.id === id)?.name || "", segments = { version: 1, files: labelAll().map(f => ({ file_id: f.id, name: nameOf(f.id), duration: r2(state.files.find(x => x.id === f.id).duration || 4), segments: f.segments.map(({ id, from, to, label, confidence, reasons, score, shot = "", by }) => ({ id, from, to, label, confidence, reasons, score, shot, by })) })) };
    const base = new Map((state.auto?.base?.shots || []).map(s => [s.id, s])), list = shots(), j = state.auto?.judge, durations = Object.fromEntries(state.files.map(f => [f.id, api.kindOf(f.type) === "video" ? f.duration : Infinity]));
    const edl = { version: 1, genre: genreNow(), duration: r2(list.length ? list.at(-1).start + list.at(-1).duration : 0), bpm: r2(state.auto?.beat?.bpm || 0), ...(j && { judge: { total: j.total, criteria: j.parts, retention_estimate: j.curve, versions_tried: j.tried } }), events: list.map((c, i) => { const s = base.get(c.id), same = s && s.fileId === c.fileId && Math.abs(s.sourceIn - c.sourceIn) < 0.05 && Math.abs(s.duration - c.duration) < 0.05, out = c.kind === "video" ? c.sourceOut : c.sourceIn + c.duration; return { id: "S" + (i + 1), file_id: c.fileId, file_name: nameOf(c.fileId), source_in: r2(c.sourceIn), source_out: r2(out), record_in: r2(c.start), record_out: r2(c.start + c.duration), speed: Math.max(0.01, Math.round((out - c.sourceIn) / c.duration * 1000) / 1000), role: c.role || "", reason: c.why || "", locked: !!c.pinned, by: same ? "ai" : "user" }; }) };
    const cues = cuesNow(), script = { version: 1, title: state.auto?.voice?.title || "", genre: genreNow(), logline: state.auto?.script?.logline || "", cues: cues.map(c => ({ id: c.id, role: c.role, shots: c.shots, start: c.start, end: c.end, text: c.text.replace(/\*/g, ""), emphasis: emphasis(c.text), pause_before: c.pause_before, pause_after: c.pause_after, spoken_seconds: r2(speakTime(c.text, c.pace)), syllables: syllables(c.text), max_syllables: c.budget, tone: c.tone, size: c.size, angle: c.angle || "không rõ", camera: c.camera, by: c.text ? c.by || "user" : "" })) };
    return { data: { segment_analysis: segments, edit_decision_list: edl, cinema_script: script }, errors: [...checkSegments(segments), ...checkEDL(edl, durations), ...(cues.length ? checkCinema(script, edl) : [])] };
  }
  function exportData() {
    const { data, errors } = bundle();
    if (errors.length) { api.notify(`Chưa xuất được dữ liệu vì có ${errors.length} chỗ sai: ${errors.slice(0, 3).join("; ")}.`); return; }
    download(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), fileName($("projectName").value || "LisCine") + " - phan tich dung.json");
  }

  /* ---------- Hiện ra màn hình ---------- */
  const judgeCard = j => {
    const pts = j.curve.map((v, i) => `${(i / Math.max(1, j.curve.length - 1) * 200).toFixed(1)},${((1 - v) * 46 + 2).toFixed(1)}`).join(" ");
    return `<section class="brain-card" id="judgeCard"><div class="judge-head"><b class="mono">${Math.round(j.total * 100)}</b><span>điểm giám khảo${j.tried > 1 ? `<small>Bản hay nhất trong ${j.tried} bản đã dựng thử${j.gain > 0.004 ? `, hơn bản đầu ${Math.round(j.gain * 100) || "chưa tới 1"} điểm` : ""}</small>` : ""}</span></div>
      <div class="crit">${Object.entries(CRITERIA).map(([k, c]) => `<div title="${esc(c[0])}: ${esc(c[2])}"><span>${c[0]}</span><i><u style="width:${Math.round(j.parts[k] * 100)}%"></u></i><b class="mono">${Math.round(j.parts[k] * 100)}</b></div>`).join("")}</div>
      <svg class="hold" viewBox="0 0 200 50" preserveAspectRatio="none" role="img" aria-label="Đường ước lượng giữ người xem"><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>
      <p class="hint">Đường giữ người xem là ước lượng bằng công thức để so các bản với nhau, không phải số liệu người xem thật.${j.weak ? ` <button type="button" class="link" id="judgeWeak">Chỗ dễ chán nhất: giây ${vn(j.weak.at)}</button>` : ""}</p>
      <div class="row"><button type="button" class="btn" id="voteUp" aria-pressed="${j.vote === "up"}">👍 Ưng bản này</button><button type="button" class="btn" id="voteDown">👎 Dựng bản khác</button></div></section>`;
  };
  const segCard = () => {
    const files = state.files.filter(f => api.isRaw(f) && f.segs?.length && f.duration), sum = { KEEP: 0, HIGHLIGHT: 0, CUT: 0 };
    if (!files.length) return "";
    for (const f of files) for (const s of f.segs) sum[s.label] += s.to - s.from;
    return `<details class="brain-card" id="segCard" ${open.seg ? "open" : ""}><summary>Từng đoạn: đắt ${Math.round(sum.HIGHLIGHT)}s, giữ ${Math.round(sum.KEEP)}s, bỏ ${Math.round(sum.CUT)}s</summary><p class="hint">Chạm một đoạn để xem vì sao, và đổi nhãn nếu máy chọn sai. Lần dựng sau sẽ theo nhãn của bạn.</p>${files.map(f => {
      const hit = picked?.file === f.id && f.segs.find(s => s.id === picked.seg);
      return `<div class="seg-file"><small>${esc(f.name)}</small><div class="seg-strip">${f.segs.map(s => `<button type="button" class="s-${s.label}${s === hit ? " on" : ""}" style="flex:${Math.max(0.3, s.to - s.from).toFixed(2)}" data-f="${f.id}" data-s="${s.id}" aria-label="${LABELS[s.label]}, giây ${vn(s.from)} đến ${vn(s.to)}, chắc ${Math.round(s.confidence * 100)}%">${s.by === "user" ? "✓" : ""}</button>`).join("")}</div>${hit ? `<div class="seg-info"><img alt="" src="${f.thumbs?.length ? f.thumbs.reduce((a, b) => Math.abs(b.t - (hit.from + hit.to) / 2) < Math.abs(a.t - (hit.from + hit.to) / 2) ? b : a).url : ""}"><div><b>${LABELS[hit.label]}${hit.by === "user" ? " (bạn chọn)" : `, chắc ${Math.round(hit.confidence * 100)}%`}</b><p>${vn(hit.from)}–${vn(hit.to)} giây. ${esc(hit.shot || "")}. Vì: ${esc(hit.reasons.join(", "))}.</p><div class="row">${Object.entries(LABELS).map(([k, n]) => `<button type="button" class="btn" data-label="${k}" aria-pressed="${hit.label === k}">${n}</button>`).join("")}</div></div></div>` : ""}</div>`;
    }).join("")}</details>`;
  };
  const voiceCard = cues => cues.length ? `<details class="brain-card" id="voiceCard" ${open.voice ? "open" : ""}><summary>Lời dẫn cho người đọc</summary><p class="hint">Mỗi câu đã tính sẵn số giây, chỗ nghỉ và số tiếng tối đa. Đặt dấu * quanh chữ cần nhấn, ví dụ: chậm lại *một nhịp*.</p><button type="button" class="btn wide" id="voiceWrite">✍ AI viết lời dẫn từ hình thật</button>${cues.map((c, i) => { const k = checkCue(c, factsOf()); return `<div class="cue" data-i="${i}"><div class="part-head"><b>${esc(c.role)}</b><small class="mono">${vn(c.start)}–${vn(c.end)}s</small></div><small>${esc([c.size, c.angle, c.camera].filter(Boolean).join(", "))}. Giọng: ${esc(c.tone)}. Nghỉ ${vn(c.pause_before)}s trước, ${vn(c.pause_after)}s sau.</small><textarea rows="2" maxlength="400" aria-label="Lời dẫn phần ${esc(c.role)}" placeholder="${c.budget < 4 ? "Phần này ngắn, nên để hình và nhạc nói" : `Tối đa khoảng ${c.budget} tiếng`}">${esc(c.text)}</textarea><small class="cue-state${k.warn.length ? " bad" : ""}">${k.warn.length ? esc(k.warn.join(". ")) : k.empty ? "" : `Vừa: đọc khoảng ${vn(k.spoken)} giây trên ${vn(k.room)} giây`}</small></div>`; }).join("")}<div class="row"><button type="button" class="btn" id="voiceTxt">Tải bản đọc</button><button type="button" class="btn" id="voiceSrt">Tải phụ đề SRT</button></div></details>` : "";
  const learnCard = () => {
    const events = readEvents(), k = learned(events, genreNow()), labels = labelReport(events), taste = Object.entries(k.taste).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 5), lines = [];
    if (taste.length) lines.push(`Bạn ${taste.map(([f, v]) => `${v > 0 ? "chuộng" : "ít chọn"} ${FEATURES[f]}`).join(", ")}.`);
    if (Math.abs(k.tempo - 1) > 0.03) lines.push(`Bạn thích cảnh ${k.tempo < 1 ? "ngắn" : "dài"} hơn mức có sẵn ${Math.round(Math.abs(k.tempo - 1) * 100)}%.`);
    if (k.check.after !== null) lines.push(k.safe ? `Kiểm chéo trên ${k.check.n} lần chọn: đoán đúng ý bạn ${Math.round(k.check.after * 100)}%, trước khi học là ${Math.round(k.check.before * 100)}%.` : `Kiểm chéo thấy điều học được chưa đáng tin hơn mức có sẵn, nên tạm chưa áp dụng.`);
    if (labels.n) lines.push(`Nhãn đoạn: máy đúng ${labels.right} trên ${labels.n} đoạn bạn đã chấm.`);
    return `<details class="brain-card" id="learnCard" ${open.learn ? "open" : ""}><summary>AI học từ bạn: ${events.length} lần</summary><p>${lines.join(" ") || "Chưa có gì. Hãy sửa bản dựng như bình thường: bỏ cảnh, đổi cảnh, rút ngắn, đổi nhãn. Lần dựng sau AI sẽ nghiêng theo cách bạn sửa."}</p><p class="hint">Chỉ lưu trên thiết bị này.${api.aiReady() ? " Khi AI Gemini đang bật, vài lần sửa gần nhất được gửi kèm để AI hiểu gu của bạn." : ""}</p><div class="row"><button type="button" class="btn" id="learnOut" ${events.length ? "" : "disabled"}>Xuất</button><button type="button" class="btn" id="learnIn">Nhập</button><button type="button" class="btn" id="learnReset" ${events.length ? "" : "disabled"}>Quên hết</button></div></details>`;
  };
  const open = { seg: false, voice: false, learn: false };
  function render() {
    const cues = cuesNow(), judge = state.auto?.judge;
    box.innerHTML = (judge ? judgeCard(judge) : "") + segCard() + voiceCard(cues) + learnCard() + (shots().length && state.auto?.base ? `<button type="button" class="btn wide" id="brainExport">Xuất dữ liệu dựng (JSON)</button>` : "");
    for (const [k, id] of [["seg", "segCard"], ["voice", "voiceCard"], ["learn", "learnCard"]]) $(id)?.addEventListener("toggle", e => { open[k] = e.target.open; });
    const on = (id, fn) => $(id)?.addEventListener("click", fn);
    on("voteUp", () => vote(true)); on("voteDown", () => vote(false)); on("brainExport", exportData); on("voiceWrite", writeVoice);
    on("judgeWeak", () => { api.stopPlayback(); api.setPlayhead(judge.weak.at + 0.02); });
    for (const b of box.querySelectorAll("[data-s]")) b.addEventListener("click", () => { picked = picked?.seg === b.dataset.s ? null : { file: b.dataset.f, seg: b.dataset.s }; render(); });
    for (const b of box.querySelectorAll("[data-label]")) b.addEventListener("click", () => { const f = state.files.find(x => x.id === picked.file); mark(f.id, f.segs.find(s => s.id === picked.seg), b.dataset.label); });
    for (const c of box.querySelectorAll(".cue")) c.querySelector("textarea").addEventListener("change", e => { const i = Number(c.dataset.i); api.checkpoint(); keepCues(cues.map((x, k) => k === i ? { ...x, text: e.target.value.trim(), by: "user" } : x)); const k = checkCue({ ...cues[i], text: e.target.value, by: "user" }, factsOf()), s = c.querySelector(".cue-state"); s.textContent = k.warn.length ? k.warn.join(". ") : k.empty ? "" : `Vừa: đọc khoảng ${vn(k.spoken)} giây trên ${vn(k.room)} giây`; s.classList.toggle("bad", !!k.warn.length); cues[i] = { ...cues[i], text: e.target.value.trim(), by: "user" }; });
    const name = () => fileName($("projectName").value || "LisCine"), save = (text, end) => { if (!cuesNow().some(c => c.text)) { toast("Chưa có lời dẫn nào."); return; } download(new Blob([text()], { type: "text/plain;charset=utf-8" }), name() + end); };
    on("voiceTxt", () => save(() => cuesText(cuesNow(), state.auto.voice?.title || ""), " - loi dan.txt")); on("voiceSrt", () => save(() => cuesSrt(cuesNow()), " - loi dan.srt"));
    on("learnOut", () => download(new Blob([JSON.stringify({ version: 1, events: readEvents() }, null, 1)], { type: "application/json" }), "LisCine - gu dung cua toi.json"));
    on("learnIn", () => pickFiles(".json,application/json", false, async ([file]) => { if (!file) return; let list = []; try { list = file.size < 3e6 ? cleanEvents(JSON.parse(await file.text())?.events) : []; } catch {} if (!list.length) { toast("Tệp này không phải dữ liệu học của LisCine."); return; } const seen = new Set(readEvents().map(e => JSON.stringify(e))); writeEvents([...readEvents(), ...list.filter(e => !seen.has(JSON.stringify(e)))].slice(-400)); render(); toast("Đã nhập dữ liệu học."); }));
    on("learnReset", () => { if (!confirm("Xóa mọi điều AI đã học từ bạn trên thiết bị này?")) return; writeEvents([]); if (state.auto?.base) state.auto = { ...state.auto, base: { ...state.auto.base, shots: [] } }; api.markDirty(); render(); });
  }
  $("exportOpen").addEventListener("click", () => { if (!state.busy) harvest(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && !state.busy) harvest(); });
  return { render, harvest, know, labelAll, examples: genre => examples(readEvents(), genre) };
}
