/* Hộp thoại nhạc: chọn thể loại, phong cách, ba thanh chỉnh; tạo ba bản nghe thử rồi đặt lên dòng thời gian. */
import { $, el, esc, toast, download, fileName } from "./ui.js";
import { GENRES, GROUPS, SECTION_NAMES, suggestGenre } from "./genres.js";
import { CONTROLS, compose, describeSong } from "./compose.js";
import { renderSong } from "./synth.js";
import { styleName, SCORES } from "./score.js";
import { toWav } from "./music.js";

export function initSongs(api) {
  const { state } = api, dialog = $("musicDialog"), box = $("musicBody");
  let takes = [], work = null, listening = null, round = 0;
  const player = new Audio();
  const conf = () => state.music || { genre: "", style: "" , ...CONTROLS };
  const set = patch => { state.music = { ...CONTROLS, ...conf(), ...patch }; api.markDirty(); };
  const scenes = () => state.clips.filter(api.isVisual).sort((a, b) => a.start - b.start);
  const filmEnd = () => scenes().reduce((m, c) => Math.max(m, api.endOf(c)), 0);
  const typeOf = () => state.auto?.type || state.pre?.type || "marketing";
  function guess() {
    const l = scenes().map(c => c.duration).sort((a, b) => a - b);
    return suggestGenre({ shot: l[l.length >> 1] || 2, type: typeOf() });
  }
  const genre = () => GENRES[conf().genre] || GENRES[guess()];
  const beatsOf = () => [...new Set(scenes().map(c => c.start))].filter(t => t > 0);
  const button = (text, cls, fn) => { const b = el(`<button type="button" class="${cls}">${esc(text)}</button>`); b.addEventListener("click", fn); return b; };

  function render() {
    const c = conf(), g = genre(), auto = !GENRES[c.genre], film = filmEnd();
    box.innerHTML = `<label class="field"><span>Thể loại video</span><select id="musicGenre"><option value="">Tự chọn theo bản dựng</option>${GROUPS.map(n => `<optgroup label="${esc(n)}">${Object.values(GENRES).filter(x => x.group === n).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <p class="hint">${auto ? `Đang hợp với: <b>${esc(g.name)}</b>. ` : ""}${esc(g.cut)}. ${g.bpm[0]} đến ${g.bpm[1]} BPM.<br><span lang="en">${esc(g.mood.join(", "))}</span></p>
      <p class="label">Phong cách nhạc</p><div class="chips" id="musicStyles"><button type="button" data-style="" aria-pressed="${!g.styles.includes(c.style)}">Gợi ý nhiều kiểu</button>${g.styles.map(s => `<button type="button" data-style="${esc(s)}" aria-pressed="${s === c.style}"${SCORES[s] ? ' class="filmic"' : ' lang="en"'}>${SCORES[s] ? "♪ " : ""}${esc(styleName(s))}</button>`).join("")}</div>
      <div class="duo"><label for="musicSpace">Mức độ nổi bật</label><input id="musicSpace" type="range" min="0" max="100" value="${c.space}"><small><span>Làm nền, nghe rõ lời</span><span>Nhạc dẫn dắt</span></small></div>
      <div class="duo"><label for="musicTight">Độ bám nhát cắt</label><input id="musicTight" type="range" min="0" max="100" value="${c.tight}"><small><span>Êm ái, trôi đều</span><span>Gõ nhịp rõ</span></small></div>
      <p class="label">Diễn biến năng lượng</p><div class="seg wide" id="musicArc" role="group" aria-label="Diễn biến năng lượng">${[["flat", "Đều"], ["build", "Tăng dần"], ["climax", "Bùng nổ cuối"]].map(([k, v]) => `<button type="button" data-arc="${k}" aria-pressed="${k === c.arc}">${v}</button>`).join("")}</div>
      <div class="row"><button type="button" class="go" id="musicMake"${film ? "" : " disabled"}>♪ Tạo 3 bản nghe thử</button></div><p class="hint" id="musicState" role="status">${film ? `Phim dài ${film.toFixed(1).replace(".", ",")} giây, ${scenes().length} cảnh. Nhạc tự khớp độ dài và có đoạn kết ngân trọn.` : "Chưa có cảnh trên dòng thời gian. Lựa chọn này sẽ được dùng khi bạn bấm dựng tự động."}</p><div id="musicTakes"></div>`;
    $("musicGenre").value = c.genre || "";
    $("musicGenre").addEventListener("change", e => { set({ genre: e.target.value, style: "" }); render(); });
    for (const b of $("musicStyles").children) b.addEventListener("click", () => { set({ style: b.dataset.style, ...(b.dataset.style && !GENRES[conf().genre] && { genre: genre().id }) }); render(); });
    for (const b of $("musicArc").children) b.addEventListener("click", () => { set({ arc: b.dataset.arc }); render(); });
    for (const [id, key] of [["musicSpace", "space"], ["musicTight", "tight"]]) { const r = $(id), paint = () => r.style.setProperty("--fill", r.value + "%"); paint(); r.addEventListener("input", () => { paint(); set({ [key]: Number(r.value) }); }); }
    $("musicMake").addEventListener("click", make);
    renderTakes();
  }
  function renderTakes() {
    const host = $("musicTakes");
    if (!host) return;
    host.replaceChildren();
    for (const [i, t] of takes.entries()) {
      const { song } = t, card = el(`<section class="take"><div class="take-head"><button type="button" class="icon play" aria-label="Nghe bản ${i + 1}">${listening === t ? "Ⅱ" : "▶"}</button><div><b>${esc(styleName(song.style))}</b><small>${Math.round(song.bpm)} BPM, ${song.duration.toFixed(1).replace(".", ",")} giây và ${song.tail.toFixed(1).replace(".", ",")} giây đuôi ngân</small></div></div><div class="arc" aria-label="Bốn chặng">${song.sections.map(s => `<i class="${s.id}" style="flex:${(s.end - s.start).toFixed(2)}" title="${SECTION_NAMES[s.id]}, từ giây ${s.start.toFixed(1)}"><span>${{ intro: "Mở", bodyA: "Thân 1", bodyB: "Thân 2", climax: "Cao trào", outro: "Kết" }[s.id]}</span></i>`).join("")}</div></section>`), row = el('<div class="row"></div>');
      card.querySelector(".play").addEventListener("click", () => listen(t));
      row.append(button("Dùng bản này", "go", () => use(t)), button("Cấu trúc (.json)", "btn", () => download(new Blob([JSON.stringify(describeSong(song), null, 2)], { type: "application/json" }), fileName(`${song.style} ${Math.round(song.bpm)} BPM`) + ".json")));
      card.append(row);
      host.append(card);
    }
  }
  function listen(t) {
    if (listening === t) { quiet(); renderTakes(); return; }
    quiet();
    t.url ||= URL.createObjectURL(t.blob);
    player.src = t.url;
    listening = t;
    player.play().catch(() => { quiet(); renderTakes(); toast("Chạm ▶ lần nữa để nghe."); });
    renderTakes();
  }
  function quiet() { player.pause(); listening = null; }
  player.addEventListener("ended", () => { quiet(); renderTakes(); });
  const clear = () => { quiet(); for (const t of takes) if (t.url) URL.revokeObjectURL(t.url); takes = []; };

  /* Lời gọi chung cho cả hộp thoại lẫn dựng tự động. */
  async function produce(options, signal) {
    const c = conf(), song = compose({ ...options, controls: { space: c.space, tight: c.tight, arc: c.arc } }), buffer = await renderSong(song, { signal });
    return buffer && { song, blob: toWav(buffer), missing: buffer.missing };
  }
  async function make() {
    if (state.busy || work) { toast("Đang xử lý việc khác, chờ một chút."); return; }
    const c = conf(), g = genre(), film = filmEnd(), cuts = beatsOf(), abort = new AbortController(), chosen = g.styles.includes(c.style), climax = state.auto?.report?.lift || state.auto?.feel?.climax || null, feel = state.auto?.feel?.points || [];
    work = abort;
    clear();
    api.stopPlayback();
    renderTakes();
    $("musicMake").disabled = true;
    let lost = false;
    try {
      for (let i = 0; i < 3; i++) {
        $("musicState").textContent = `Đang chơi và thu bản ${i + 1}/3…`;
        await new Promise(r => setTimeout(r, 30));
        /* Đã chọn một phong cách thì ba bản là ba cách chơi khác nhau; chưa chọn thì ba phong cách khác nhau. */
        const style = chosen ? c.style : g.styles[(round + i) % g.styles.length], take = await produce({ genre: g.id, style, duration: film, cuts, climax, feel, seed: round * 3 + i + 1 }, abort.signal);
        if (!take || abort.signal.aborted) return;
        lost ||= take.missing.length > 0;
        takes.push(take);
        renderTakes();
      }
      round += chosen || g.styles.length > 3 ? 3 : 1;
      $("musicState").textContent = lost ? "Không tải được vài nhạc cụ vì mất mạng nên LisCine dùng tiếng điện tử thay thế." : "Nghe thử rồi chọn một bản. Bấm tạo lại để có ba bản khác.";
    } catch (e) { if (!abort.signal.aborted) $("musicState").textContent = "Chưa tạo được nhạc: " + e.message; }
    finally { work = null; if ($("musicMake")) $("musicMake").disabled = false; }
  }
  const entry = ({ song, blob }) => ({ id: api.uid(), name: `Nhạc ${styleName(song.style)} ${Math.round(song.bpm)} BPM.wav`, type: "audio/wav", size: blob.size, blob, url: null, duration: song.total, role: "made", song: { genre: song.genre, style: song.style, bpm: song.bpm } });
  function use(take) {
    const film = filmEnd(), track = state.tracks.find(t => t.id === "a1") || state.tracks.find(t => t.kind === "audio"), old = state.clips.filter(c => c.kind === "audio" && !c.sfx && !c.vo), own = old.filter(c => { const f = api.getFile(c.fileId); return f && !f.role; });
    if (track.locked) { toast("Lớp nhạc đang khóa. Mở khóa rồi thử lại."); return; }
    if (own.length && !confirm(`Thay nhạc “${own[0].name}” đang có trên dòng thời gian?`)) return;
    quiet();
    api.checkpoint();
    const file = entry(take), dur = Math.min(film, file.duration);
    state.files.push(file);
    state.clips = state.clips.filter(c => !old.includes(c));
    state.clips.push({ id: api.uid(), fileId: file.id, name: file.name, trackId: track.id, start: 0, duration: dur, sourceIn: 0, sourceOut: dur, kind: "audio" });
    track.hidden = track.muted = false;
    state.auto = { ...(state.auto || {}), beat: { bpm: take.song.bpm, offset: 0 } };
    /* Bản nhạc tự tạo cũ chỉ giữ khi lịch sử hoàn tác còn cần. */
    const kept = new Set([...state.clips, ...state.history.flatMap(h => h.clips)].map(c => c.fileId));
    state.files = state.files.filter(f => f.role !== "made" || kept.has(f.id));
    api.recalcDuration();
    api.renderAll();
    dialog.close();
    toast(`Đã đặt nhạc ${styleName(take.song.style)}. Cảnh có đổi độ dài thì mở lại để tạo bản mới cho khớp.`);
  }
  function open() { api.stopPlayback(); render(); dialog.showModal(); }
  dialog.addEventListener("close", () => { work?.abort(); clear(); });
  $("musicClose").addEventListener("click", () => dialog.close());
  $("editorSong").addEventListener("click", open);
  return { open, conf, choose: set, produce, entry, guess };
}
