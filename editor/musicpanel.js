/* Bảng Nhạc: chỉnh nguồn, kiểu nhạc, âm lượng, cách khớp hình; chưa có gì đổi cho tới khi bấm Áp dụng. */
import { $, esc, applyBar, tile, toast, slider, optionList } from "./ui.js";
import { CONTROLS } from "./compose.js";
import { BEAT_V } from "./media.js";
import { timeAt } from "./beats.js";
import { GENRES } from "./genres.js";
import { styleName, SCORES } from "./score.js";
import { TURNS, musicPoints, onBeat } from "./musicmap.js";
import { songStart } from "./cuts.js";

export function initMusicPanel(api) {
  const { state } = api, seen = new WeakMap(), busy = new Set();
  const music = () => state.clips.filter(c => c.kind === "audio" && !c.sfx && !c.split && !c.vo).sort((a, b) => a.start - b.start), ownSongs = () => state.files.filter(f => api.isRaw(f) && api.kindOf(f.type) === "audio");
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
    if (!f || f.beat?.v === BEAT_V || busy.has(f.id)) return;
    busy.add(f.id);
    /* Đổi sang bài khác trước khi tới lượt thì khỏi giải mã bài cũ. */
    await api.library.hear(f, () => wish?.fileId === f.id || state.clips.some(x => x.fileId === f.id));
    busy.delete(f.id);
    if (!state.playing && !test) api.refresh();
  }
  function graph(c, map, p) {
    const W = 280, H = 54, n = map.loud.length, first = Math.max(0, Math.floor((c.sourceIn - map.phase) / map.period)), last = Math.min(n, Math.ceil((c.sourceIn + c.duration - map.phase) / map.period)), X = t => (t - c.start) / c.duration * W;
    let bars = "";
    for (let k = first; k < last; k++) { const x = (timeAt(map, k) - c.sourceIn) / c.duration * W, h = 5 + map.loud[k] * (H - 12); bars += `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${Math.max(0.8, map.period / c.duration * W - 0.6).toFixed(1)}" height="${h.toFixed(1)}"/>`; }
    return `<svg class="music-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Độ to của nhạc, điểm nên cắt và điểm nên chuyển">${bars}${p.cuts.map(t => `<line class="c" x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${H - 9}" y2="${H}"/>`).join("")}${p.turns.map(x => `<line class="t" x1="${X(x.t).toFixed(1)}" x2="${X(x.t).toFixed(1)}" y1="0" y2="${H}"/>`).join("")}</svg>`;
  }
  function analysis(c) {
    const f = api.getFile(c.fileId), map = f?.beat?.map, shots = api.sceneClips();
    if (!f?.beat) return '<p class="hint">Đang nghe và phân tích bài nhạc…</p>';
    if (!map) return '<p class="hint">Bài này không có nhịp rõ nên máy chưa gợi ý được điểm cắt. Bạn vẫn cắt tay theo tai được.</p>';
    const p = points(c), start = c.sourceIn - c.start, hit = shots.length > 1 ? Math.round(onBeat(shots.slice(1).map(x => x.start), map, start) * 100) : null;
    return `<p class="label">Nhạc nên cắt, nên chuyển ở đâu</p>${graph(c, map, p)}<p class="hint">${Math.round(60 / map.period)} BPM · ${p.cuts.length} điểm nên cắt · ${p.turns.length} chỗ nên chuyển${hit === null ? "" : ` · ${hit}% nhát cắt đang đúng phách`}</p>
      ${p.turns.length ? `<div class="turns">${p.turns.map(x => `<button type="button" class="chip" data-to="${x.t}"><b class="mono">${api.fmt(x.t)}</b> ${TURNS[x.kind][0]}</button>`).join("")}</div>` : ""}
      <details class="sub"><summary>Từng điểm nên cắt</summary><div class="turns">${p.cuts.map(t => `<button type="button" class="chip" data-to="${t}"><b class="mono">${api.fmt(t)}</b></button>`).join("")}</div></details>`;
  }
  /* Bản nháp lựa chọn. Mở lại đúng bài đó thì lựa chọn đang dở vẫn còn. */
  let wish = null, key = "";
  function begin(c, file, from) {
    const w = { ...CONTROLS, ...api.songs.conf() }, made = from === "make" && file?.song, film = api.sceneClips().find(x => x.kind === "video"), level = c || {};
    /* Phim chưa có nhạc thì mở sẵn các tùy chỉnh, để thấy ngay có thể chỉnh gì. */
    const own = ownSongs().at(-1), src = from !== "none" ? from : "mine";
    return { src, fileId: from === "mine" ? c.fileId : from === "none" ? own?.id || "" : "", genre: made?.genre || w.genre || "", style: made?.style || w.style || "", space: w.space, tight: w.tight, arc: w.arc, pace: "", fresh: false, from: null, volume: level.volume ?? 1, fadeIn: level.fadeIn || 0, fadeOut: level.fadeOut ?? (src === "make" ? 0 : 0.5), original: from === "none" || !film || film.muted ? "off" : film.volume < 0.5 ? "low" : "keep", fit: from === "none", turn: false, rebuild: false };
  }
  const GEN = ["genre", "style", "space", "tight", "arc", "pace"];
  let test = null;
  const hush = () => { test?.pause(); test = null; };
  function render(body, track, chosen = null) {
    const c = chosen && !chosen.split ? chosen : music().find(x => x.trackId === track?.id) || music()[0] || null, from = sourceOf(c), file = c && api.getFile(c.fileId), own = c ? c.id : "none";
    if (key !== own || !wish) { key = own; wish = begin(c, file, from); wish.was = { ...wish }; }
    if (wish.src === "mine" && !api.getFile(wish.fileId)) wish.fileId = "";
    const w = wish, list = ownSongs(), scenes = api.sceneClips(), picked = w.src === "mine" ? api.getFile(w.fileId) : w.src === "sample" ? api.sampleFile() : w.src === from ? file : null, value = GENRES[w.genre]?.styles.includes(w.style) ? `${w.genre}|${w.style}` : "", length = scenes.length ? api.endOf(scenes.at(-1)) : c?.duration || 0, split = state.clips.some(x => x.split);
    const redraw = () => { const at = body.scrollTop; render(body, track, chosen); body.scrollTop = at; }, set = (patch, draw = true) => { Object.assign(w, patch); if (draw) redraw(); };
    const way = (id, k, icon, short, full) => tile(id, icon, short, full, ` aria-pressed="${w.src === k}"`), check = (id, k, text, off = false) => `<label class="check"><input type="checkbox" id="${id}"${w[k] && !off ? " checked" : ""}${off ? " disabled" : ""}><span>${text}</span></label>`;
    body.innerHTML = `<h4>Tùy chỉnh nhạc</h4><p class="hint">${file ? "Đang dùng: " + esc(file.name) : split ? "Phim đang dùng tiếng gốc của video, chưa có nhạc nền." : "Chưa có nhạc nền."}</p>
      <p class="label">Nguồn nhạc</p><div class="tiles">${way("srcMine", "mine", "note", "Nhạc của tôi", "Dùng file nhạc của bạn")}${way("srcSample", "sample", "film", "Tiếng mẫu", "Dùng tiếng của video mẫu")}${way("srcNone", "none", "muteOn", "Không nhạc", "Bỏ nhạc, giữ tiếng gốc")}${way("srcMake", "make", "spark", "Synth thử", "Tự tạo nhạc bằng code: Thử nghiệm - Synth")}</div>
      ${w.src === "mine" ? `<div id="songLib" class="library"></div>${picked ? '<button type="button" class="btn wide" id="songTest">▶ Nghe thử bài này</button>' : ""}` : ""}
      ${w.src === "make" ? `<label class="field"><span>Kiểu nhạc</span><select id="songStyle"><option value="">Tự chọn hợp loại video</option>${Object.values(GENRES).map(g => `<optgroup label="${esc(g.name)}">${g.styles.map(k => `<option value="${g.id}|${esc(k)}"${value === `${g.id}|${k}` ? " selected" : ""}>${SCORES[k] ? "♪ " : ""}${esc(styleName(k))}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <div class="two"><label class="field"><span>Nhịp nhạc</span><select id="songPace">${optionList({ "": "Tự chọn", slow: "Chậm", mid: "Vừa", fast: "Nhanh" }, w.pace)}</select></label><label class="field"><span>Cảm xúc đi lên</span><select id="songArc">${optionList({ flat: "Đều", build: "Dâng dần", climax: "Bùng nổ cuối" }, w.arc)}</select></label></div>
      <div id="songSpace"></div><div id="songTight"></div>${from === "make" ? check("songFresh", "fresh", "Viết bài khác, bài này chưa hay") : ""}<button type="button" class="btn wide" id="songTaste">♪ Nghe thử ba bản trước khi chọn</button>` : ""}
      ${w.src !== "none" ? `<p class="label">Âm lượng</p><div id="songVolume"></div><div id="songIn"></div><div id="songOut"></div><label class="field"><span>Tiếng gốc của video</span><select id="songOriginal">${optionList({ off: "Tắt", low: "Nhỏ, nằm dưới nhạc", keep: "Giữ nguyên" }, w.original)}</select></label>${w.original === "low" && !api.volumeWorks ? '<p class="hint">Khi xem thử trên iPad, tiếng gốc vẫn to bình thường. Bản xuất ra mới đúng mức nhỏ.</p>' : ""}
      <p class="label">AI khớp hình vào nhạc</p>${check("songFit", "fit", "Dời nhát cắt vào đúng phách", scenes.length < 2 || w.rebuild)}${check("songTurn", "turn", "Đặt chuyển cảnh ở chỗ nhạc đổi đoạn", scenes.length < 2)}${check("songBuild", "rebuild", "Chọn cảnh và cắt dựng lại theo nhạc", !scenes.length)}` : ""}
      ${picked && w.src !== "none" && picked.duration > length + 0.5 && w.src !== "make" ? '<div id="songFrom"></div>' : ""}
      <div id="songInfo">${c && w.src === from && (from !== "mine" || w.fileId === c.fileId) ? analysis(c) : w.src === "none" ? "" : '<p class="hint">Bấm Áp dụng để máy đặt nhạc rồi chỉ ra khung nên cắt, nên chuyển.</p>'}</div>`;
    const on = (id, type, fn) => $(id)?.addEventListener(type, fn), bar = (id, o) => { if ($(id)) $(id).replaceWith(slider({ id, ...o }).el); };
    const add = () => { if (!$("songLib")) set({ src: "mine" }); api.library.bring("panel"); };
    if ($("songLib")) api.library.mount($("songLib"), "panel", () => api.getFile(w.fileId), f => { hush(); set({ src: "mine", fileId: f.id, from: null, fadeOut: w.fadeOut || 0.5 }, false); api.refresh(); });
    on("srcMine", "click", () => { hush(); set({ src: "mine", fileId: w.fileId || (from === "mine" ? c.fileId : list.at(-1)?.id || ""), from: null }); if (!list.length && !api.library.count()) api.library.bring("panel"); });
    on("srcMake", "click", () => { hush(); set({ src: "make" }); });
    on("srcSample", "click", () => { if (!api.sampleFile()) { toast("Chưa có video mẫu. Thêm ở cột Tư liệu trước."); return; } hush(); set({ src: "sample", from: null }); });
    on("srcNone", "click", () => { hush(); set({ src: "none", original: "keep" }); });
    on("songTest", "click", e => { if (test) { hush(); e.target.textContent = "▶ Nghe thử bài này"; return; } api.stopPlayback(); test = new Audio(api.getUrl(picked)); test.currentTime = w.from ?? (picked.id === c?.fileId ? c.sourceIn : 0); test.play().catch(() => toast("Chạm lần nữa để nghe.")); e.target.textContent = "Ⅱ Dừng nghe"; });
    on("songStyle", "change", e => { const [genre = "", style = ""] = e.target.value.split("|"); set({ genre, style }, false); });
    on("songPace", "change", e => set({ pace: e.target.value }, false));
    on("songArc", "change", e => set({ arc: e.target.value }, false));
    on("songTaste", "click", () => { api.songs.choose({ genre: w.genre, style: w.style, space: w.space, tight: w.tight, arc: w.arc }); api.songs.open(); });
    on("songOriginal", "change", e => set({ original: e.target.value }));
    for (const [id, k] of [["songFresh", "fresh"], ["songFit", "fit"], ["songTurn", "turn"]]) on(id, "change", e => set({ [k]: e.target.checked }, false));
    on("songBuild", "change", e => set({ rebuild: e.target.checked }));
    bar("songSpace", { label: "Độ nổi bật", min: 0, max: 100, unit: "%", base: CONTROLS.space, value: w.space, onInput: v => { w.space = v; } });
    bar("songTight", { label: "Gõ nhịp rõ", min: 0, max: 100, unit: "%", base: CONTROLS.tight, value: w.tight, onInput: v => { w.tight = v; } });
    bar("songVolume", { label: "Nhạc", min: 0, max: 100, unit: "%", base: 100, value: Math.round(w.volume * 100), onInput: v => { w.volume = v / 100; } });
    bar("songIn", { label: "Vào êm", min: 0, max: 5, step: 0.1, unit: "s", base: 0, value: w.fadeIn, onInput: v => { w.fadeIn = v; } });
    bar("songOut", { label: "Ra êm", min: 0, max: 5, step: 0.1, unit: "s", base: 0, value: w.fadeOut, onInput: v => { w.fadeOut = v; } });
    if ($("songFrom")) {
      const best = picked.beat?.map ? Math.max(0, Math.min(picked.duration - length, timeAt(picked.beat.map, songStart(picked.beat.map, length)))) : null;
      bar("songFrom", { label: "Lấy từ giây", min: 0, max: Math.floor((picked.duration - length) * 10) / 10, step: 0.1, unit: "s", base: best ?? 0, value: w.from ?? (picked.id === c?.fileId ? c.sourceIn : best ?? 0), onInput: v => { w.from = v; if (test) test.currentTime = v; } });
    }
    for (const b of body.querySelectorAll("[data-to]")) b.addEventListener("click", () => { api.stopPlayback(); api.setPlayhead(Number(b.dataset.to)); });
    body.append(applyBar({ id: "songApply", label: "Áp dụng nhạc", onCancel: () => { hush(); wish = null; redraw(); toast("Đã bỏ các lựa chọn chưa áp dụng."); }, onApply: async () => {
      hush();
      if (w.src === "mine" && !w.fileId) { toast("Chọn một bài của bạn trước."); add(); return; }
      const change = w.src !== from || w.src === "mine" && w.fileId !== c?.fileId || w.src === "make" && (w.fresh || GEN.some(k => w[k] !== w.was[k]));
      if (await api.auto().applyMusic({ ...w, change })) { wish = null; api.refresh(); api.closeDrawer(); const now = music()[0]; if (now) read(now); }
    } }));
    if (c) read(c);
    if (picked && picked.beat?.v !== BEAT_V && w.src === "mine") read({ fileId: picked.id });
  }
  /* Vạch trên thanh nhạc ở dòng thời gian: vạch ngắn nên cắt, vạch dài nên chuyển. */
  function marks(c, px) {
    const f = api.getFile(c.fileId), p = points(c);
    /* Nhạc thật vừa đặt lên mà chưa đo nhịp thì đo ở nền, xong tự hiện vạch. */
    if (f && !f.role && f.beat?.v !== BEAT_V) setTimeout(() => read(c), 60);
    if (!p) return "";
    /* Vạch trắng là từng phách, vạch cao là đầu ô nhịp hoặc tiếng gõ mạnh. Thu nhỏ quá thì chỉ còn đầu ô nhịp. */
    const map = f.beat.map, every = map.period * px >= 5 ? 1 : map.period * px >= 1.6 ? 4 : 16, ticks = [];
    for (let k = 0; k < map.loud.length; k++) { const t = timeAt(map, k) - c.sourceIn, bar = ((k - map.bar) % 4 + 4) % 4 === 0; if (t < 0 || t > c.duration || ((k - map.bar) % every + every) % every) continue; ticks.push(`<em${bar || map.accent[k] > 0.7 ? ' class="s"' : ""} style="left:${(t * px).toFixed(1)}px"></em>`); }
    const top = map.peak >= 0 ? timeAt(map, map.peak) - c.sourceIn : -1;
    return `<span class="song-marks" data-beats="${ticks.length}">${ticks.join("")}${top > 0 && top < c.duration ? `<u style="left:${(top * px).toFixed(1)}px" title="Cao trào của bài">▲ Cao trào</u>` : ""}${p.cuts.map(t => `<i style="left:${((t - c.start) * px).toFixed(1)}px"></i>`).join("")}${p.turns.map(x => `<b style="left:${((x.t - c.start) * px).toFixed(1)}px" title="${TURNS[x.kind][0]}"></b>`).join("")}</span>`;
  }
  return { render, marks, read, music };
}
