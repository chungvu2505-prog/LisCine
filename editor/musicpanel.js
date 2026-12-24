/* Bảng Nhạc: chọn nguồn nhạc (của tôi, AI tạo, video mẫu, không nhạc), xem nhạc nên cắt và chuyển ở khung nào, rồi khớp hình vào nhạc. */
import { $, esc, el, tile, toast, pickFiles, slider } from "./ui.js";
import { beatOf } from "./media.js";
import { GENRES } from "./genres.js";
import { styleName, SCORES } from "./score.js";
import { TURNS, musicPoints, onBeat } from "./musicmap.js";
import { songStart } from "./cuts.js";

export function initMusicPanel(api) {
  const { state } = api, seen = new WeakMap(), busy = new Set();
  const music = () => state.clips.filter(c => c.kind === "audio" && !c.sfx && !c.split).sort((a, b) => a.start - b.start), ownSongs = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) === "audio");
  const sourceOf = c => { const f = c && api.getFile(c.fileId); return !f ? "none" : f.role === "made" ? "make" : f.role === "sample" ? "sample" : "mine"; };
  /* Điểm cắt và điểm chuyển theo giây của phim. */
  function points(c) {
    const map = api.getFile(c.fileId)?.beat?.map;
    if (!map) return null;
    const key = [c.sourceIn, c.duration, c.start].join(), had = seen.get(map);
    if (had?.key === key) return had.out;
    const p = musicPoints(map, c.sourceIn, c.duration), film = t => t - c.sourceIn + c.start, out = { cuts: p.cuts.map(film), turns: p.turns.map(x => ({ ...x, t: film(x.t) })) };
    seen.set(map, { key, out });
    return out;
  }
  async function read(c) {
    const f = api.getFile(c?.fileId);
    if (!f || f.beat || busy.has(f.id)) return;
    busy.add(f.id);
    try { f.beat = await beatOf(f.blob); } catch { f.beat = { bpm: 0, phase: 0, confidence: 0 }; }
    busy.delete(f.id);
    if (!state.playing && state.clips.some(x => x.fileId === f.id)) api.refresh();
  }
  function graph(c, map, p) {
    const W = 280, H = 54, n = map.loud.length, first = Math.max(0, Math.floor((c.sourceIn - map.phase) / map.period)), last = Math.min(n, Math.ceil((c.sourceIn + c.duration - map.phase) / map.period)), X = t => (t - c.start) / c.duration * W;
    let bars = "";
    for (let k = first; k < last; k++) { const x = (map.phase + k * map.period - c.sourceIn) / c.duration * W, h = 5 + map.loud[k] * (H - 12); bars += `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${Math.max(0.8, map.period / c.duration * W - 0.6).toFixed(1)}" height="${h.toFixed(1)}"/>`; }
    return `<svg class="music-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Độ to của nhạc, điểm nên cắt và điểm nên chuyển">${bars}${p.cuts.map(t => `<line class="c" x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${H - 9}" y2="${H}"/>`).join("")}${p.turns.map(x => `<line class="t" x1="${X(x.t).toFixed(1)}" x2="${X(x.t).toFixed(1)}" y1="0" y2="${H}"/>`).join("")}</svg>`;
  }
  function analysis(c) {
    const f = api.getFile(c.fileId), map = f?.beat?.map, shots = api.sceneClips();
    if (!f?.beat) return '<p class="hint">Đang nghe và phân tích bài nhạc…</p>';
    if (!map) return '<p class="hint">Bài này không có nhịp rõ nên máy chưa gợi ý được điểm cắt. Bạn vẫn cắt tay theo tai được.</p>';
    const p = points(c), start = c.sourceIn - c.start, hit = shots.length > 1 ? Math.round(onBeat(shots.slice(1).map(x => x.start), map, start) * 100) : null;
    return `<p class="label">Nhạc nên cắt, nên chuyển ở đâu</p>${graph(c, map, p)}<p class="hint">${Math.round(60 / map.period)} BPM · ${p.cuts.length} điểm nên cắt · ${p.turns.length} chỗ nên chuyển${hit === null ? "" : ` · ${hit}% nhát cắt đang đúng phách`}</p>
      ${p.turns.length ? `<div class="turns">${p.turns.map(x => `<button type="button" class="chip" data-to="${x.t}"><b class="mono">${api.fmt(x.t)}</b> ${TURNS[x.kind][0]}</button>`).join("")}</div>` : ""}
      <details class="sub"><summary>Từng điểm nên cắt</summary><div class="turns">${p.cuts.map(t => `<button type="button" class="chip" data-to="${t}"><b class="mono">${api.fmt(t)}</b></button>`).join("")}</div></details>
      <div class="tiles">${tile("songFit", "magnet", "Khớp cắt", "Dời các nhát cắt đang có vào phách gần nhất, giữ nguyên cảnh", shots.length > 1 ? "" : " disabled")}${tile("songTurn", "wand", "Đặt chuyển", "Đặt chuyển cảnh ở những chỗ nhạc đổi đoạn", shots.length > 1 && p.turns.length ? "" : " disabled")}${tile("songBuild", "blade", "Dựng lại", "Chọn cảnh và cắt dựng lại toàn bộ theo bài này")}</div>`;
  }
  function render(body, track, chosen = null) {
    const c = chosen || music().find(x => x.trackId === track?.id) || music()[0] || null, from = sourceOf(c), file = c && api.getFile(c.fileId), list = ownSongs(), w = api.songs.conf(), now = from === "make" && file?.song || w, value = GENRES[now.genre]?.styles.includes(now.style) ? `${now.genre}|${now.style}` : "";
    const way = (id, icon, short, full) => tile(id, icon, short, full, ` aria-pressed="${{ srcMine: "mine", srcMake: "make", srcSample: "sample", srcNone: "none" }[id] === from}"`);
    body.innerHTML = `<h4>Nhạc nền</h4><p class="hint">${file ? esc(file.name) : "Chưa có nhạc. Chọn một nguồn bên dưới."}</p>
      <div class="tiles">${way("srcMine", "note", "Nhạc của tôi", "Chọn file nhạc của bạn")}${way("srcMake", "spark", "AI tạo", "AI tạo nhạc không bản quyền")}${way("srcSample", "film", "Tiếng mẫu", "Dùng tiếng của video mẫu")}${way("srcNone", "muteOn", "Không nhạc", "Bỏ nhạc, giữ tiếng gốc")}</div>
      <div id="songList" class="songs">${list.map(f => `<button type="button" class="chip" data-song="${f.id}" aria-pressed="${f.id === c?.fileId}">${esc(f.name)}</button>`).join("")}<button type="button" class="chip" id="songAdd">＋ Thêm bài của tôi</button></div>
      <div class="with-icon"><label class="field"><span>Phong cách nhạc AI</span><select id="songStyle"><option value="">Tự chọn hợp loại video</option>${Object.values(GENRES).map(g => `<optgroup label="${esc(g.name)}">${g.styles.map(k => `<option value="${g.id}|${esc(k)}"${value === `${g.id}|${k}` ? " selected" : ""}>${SCORES[k] ? "♪ " : ""}${esc(styleName(k))}</option>`).join("")}</optgroup>`).join("")}</select></label><button type="button" class="icon" id="songTaste" title="Nghe thử ba bản rồi chọn" aria-label="Nghe thử ba bản rồi chọn"></button></div>
      ${from === "make" ? '<button type="button" class="btn wide" id="songAgain">Chưa hay, tạo bài khác</button>' : ""}
      <div id="songInfo">${c ? analysis(c) : ""}</div>${c && file.duration > c.duration + 0.5 ? '<div id="songFrom"></div><button type="button" class="btn wide" id="songBest">Tự chọn đoạn hay nhất của bài</button>' : ""}
      ${c ? '<button type="button" class="btn wide" id="songDrop">Bỏ bài này</button>' : ""}`;
    $("songTaste").innerHTML = body.ownerDocument.querySelector("#editorSong").innerHTML;
    const click = (id, fn) => $(id)?.addEventListener("click", fn), set = o => api.auto().setMusic(o);
    const add = () => pickFiles("audio/*,.mp3,.m4a,.wav,.aac,.flac", false, async l => { const [f] = await api.readFiles(l); if (!f) return; if (api.kindOf(f.type) !== "audio") { toast("Hãy chọn một file nhạc."); return; } await set({ pick: "mine", fileId: f.id }); });
    click("songAdd", add);
    click("srcMine", () => { if (from === "mine") return; if (list.length) set({ pick: "mine", fileId: list.at(-1).id }); else add(); });
    click("srcMake", () => { if (from !== "make") set({ pick: "make" }); });
    click("srcSample", () => { if (!api.sampleFile()) { toast("Chưa có video mẫu. Thêm ở cột Tư liệu trước."); return; } set({ pick: "sample" }); });
    click("srcNone", () => { if (c) set({ pick: "none" }); });
    click("songDrop", () => set({ pick: "none" }));
    click("songAgain", () => set({ pick: "make" }));
    click("songTaste", () => api.songs.open());
    for (const b of body.querySelectorAll("[data-song]")) b.addEventListener("click", () => { if (b.dataset.song !== c?.fileId) set({ pick: "mine", fileId: b.dataset.song }); });
    $("songStyle").addEventListener("change", e => { const [g = "", style = ""] = e.target.value.split("|"); api.songs.choose({ genre: g, style }); set({ pick: "make" }); });
    for (const b of body.querySelectorAll("[data-to]")) b.addEventListener("click", () => { api.stopPlayback(); api.setPlayhead(Number(b.dataset.to)); });
    click("songFit", () => api.auto().fitToSong(c));
    click("songTurn", () => api.auto().turnsToSong(c, points(c)));
    click("songBuild", () => api.auto().buildToSong(c));
    if ($("songFrom")) {
      let kept = false;
      $("songFrom").replaceWith(slider({ id: "songFrom", label: "Lấy từ giây", min: 0, max: Math.floor((file.duration - c.duration) * 10) / 10, step: 0.1, unit: "s", value: c.sourceIn, onStart: () => { if (!kept) { api.stopPlayback(); api.checkpoint(); kept = true; } }, onInput: v => { c.sourceIn = v; c.sourceOut = v + c.duration; }, onEnd: () => { kept = false; api.refresh(); } }).el);
      click("songBest", () => { const map = file.beat?.map; if (!map) { toast("Bài này không có nhịp rõ, hãy kéo thanh để chọn đoạn."); return; } api.stopPlayback(); api.checkpoint(); c.sourceIn = Math.max(0, Math.min(file.duration - c.duration, map.phase + songStart(map, c.duration) * map.period)); c.sourceOut = c.sourceIn + c.duration; api.refresh(); toast(map.lift >= 0 ? "Đã lấy đoạn có cao trào." : "Bài này đều, đã lấy từ đầu câu nhạc."); });
    }
    if (c) read(c);
  }
  /* Vạch trên thanh nhạc ở dòng thời gian: vạch ngắn nên cắt, vạch dài nên chuyển. */
  function marks(c, px) {
    const p = points(c);
    if (!p) return "";
    return `<span class="song-marks">${p.cuts.map(t => `<i style="left:${((t - c.start) * px).toFixed(1)}px"></i>`).join("")}${p.turns.map(x => `<b style="left:${((x.t - c.start) * px).toFixed(1)}px" title="${TURNS[x.kind][0]}"></b>`).join("")}</span>`;
  }
  return { render, marks, read, music };
}
