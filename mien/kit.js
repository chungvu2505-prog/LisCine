/* Kịch bản, danh sách cảnh và cách xếp cảnh của Miên Studio. Hàm thuần, không đụng tới trang.
   Khác với app đoán xem trong clip có gì: ở đây app giao từng cảnh, nên biết sẵn cảnh nào đặt vào đâu. */
export const SHOTS = {
  vong: { name: "Chiếc vòng hoàn thành", short: "Vòng", sec: "6–8 giây", how: "Đặt vòng cạnh cửa sổ thấy đèn thành phố, hoặc trên bàn gỗ. Máy đứng yên, lại thật gần.", why: "Mở đầu và kết clip" },
  den: { name: "Quán về đêm", short: "Quán", sec: "5–6 giây", how: "Quay lúc tay bật đèn tủ, hoặc lia thật chậm qua kệ đá. Tắt đèn xanh ở bể cá, cất dây điện.", why: "Cho người xem thấy không gian" },
  chon: { name: "Tay chọn đá", short: "Chọn đá", sec: "6–8 giây", how: "Khay đá trên bàn gỗ, quay từ trên xuống. Tay nhặt từng viên, chậm rãi.", why: "Bắt đầu câu chuyện" },
  xau: { name: "Cận cảnh xâu đá", short: "Xâu đá", sec: "10–15 giây", how: "Máy sát tay, thấy rõ viên đá chạy vào dây. Tựa máy vào vật cứng cho khỏi rung.", why: "Phần cuốn mắt nhất" },
  tra: { name: "Một nhịp nghỉ", short: "Nghỉ", sec: "5–6 giây", how: "Rót trà, gõ chuông pha lê, hoặc khói trầm. Một động tác thôi.", why: "Lặng lại trước khi kết" }
};
export const ORDER = ["vong", "den", "chon", "xau", "tra"];
/* Khung 9 cảnh. line: dòng chữ hiện từ cảnh này. */
const FRAME = [["vong", 2.2, "hook"], ["den", 2.2], ["chon", 2.2, 0], ["chon", 1.8], ["xau", 2.2, 1], ["xau", 1.8], ["xau", 1.6], ["tra", 3.1, 2], ["vong", 3.6, "cta"]];
/* Khung 30 giây: 12 cảnh, thêm một dòng chữ. */
const LONG = [["vong", 2.4, "hook"], ["xau", 2.2], ["den", 2.6, 0], ["den", 2.2], ["chon", 2.6, 1], ["chon", 2.2], ["chon", 1.8], ["xau", 2.6, 2], ["xau", 2.4], ["xau", 2], ["tra", 3.4, 3], ["vong", 3.6, "cta"]];
export const isLong = job => job.seconds >= 28;
/* Thiếu cảnh nào thì mượn cảnh gần nghĩa nhất. */
const BORROW = { vong: ["xau", "chon", "den", "tra"], den: ["tra", "vong", "chon", "xau"], chon: ["xau", "vong", "tra", "den"], xau: ["chon", "vong", "tra", "den"], tra: ["den", "vong", "chon", "xau"] };
const TAGS = ["#miengems", "#vongda", "#datunhien", "#handmade", "#tiemdabandem"];
/* Chủ đề nói thẳng với người xem, không giả làm tin nhắn của khách. */
export const THEMES = [
  { id: "nghiviec", title: "Người vừa nghỉ việc", hook: "Gửi bạn, người vừa nghỉ việc mà chưa dám nói với ai", lines: ["Đêm nay mình chọn đá chậm hơn mọi khi", "Mỗi viên một nhịp thở", "Bạn không trễ, chỉ đang đổi đường"], cta: "Bạn đang ở đoạn nào? Kể Miên nghe", caption: "Có những quyết định chỉ mình mình biết. Chiếc vòng này dành cho bạn, người vừa khép lại một đoạn đường.", tag: "#nghiviec" },
  { id: "matngu", title: "Người đang mất ngủ", hook: "Nếu bạn còn thức giờ này, clip này dành cho bạn", lines: ["Tiệm mình cũng còn sáng đèn", "Ngồi đây xâu đá cùng mình một lát", "Chưa ngủ được cũng không sao"], cta: "Đêm nay bạn đang nghĩ gì?", caption: "Thành phố ngủ rồi, còn tiệm nhỏ này vẫn sáng đèn. Bạn cũng còn thức à?", tag: "#mattrangngu" },
  { id: "me", title: "Quà cho mẹ", hook: "Lần cuối bạn tặng mẹ một món quà là khi nào?", lines: ["Chiếc này mình làm cho một người mẹ", "Hạt nhỏ thôi, để mẹ đeo đi chợ cũng tiện", "Mẹ sẽ la tốn tiền, rồi đeo mãi"], cta: "Mẹ bạn thích màu gì? Kể Miên nghe", caption: "Mẹ hay nói không cần gì đâu. Nhưng mẹ vẫn giữ mọi thứ mình tặng.", tag: "#quatangme" },
  { id: "chiatay", title: "Người vừa chia tay", hook: "Gửi bạn, người vừa xóa một đoạn tin nhắn dài", lines: ["Mình tháo sợi dây cũ ra trước", "Rồi xâu lại từ viên đầu tiên", "Đá vẫn vậy, chỉ đổi thứ tự"], cta: "Bạn cần thêm bao lâu? Kể Miên nghe", caption: "Tháo ra không có nghĩa là hỏng. Có khi chỉ cần xâu lại.", tag: "#chiatay" },
  { id: "motminh", title: "Người sống một mình", hook: "Có ai cũng ăn tối một mình hôm nay không?", lines: ["Tiệm mình ở tầng cao, ít người biết", "Tối nào cũng có một ngọn đèn", "Một mình, mà không cô đơn"], cta: "Tối nay bạn ăn gì? Kể Miên nghe", caption: "Một tiệm nhỏ trên tầng cao, mở đèn cho những người về nhà một mình.", tag: "#songmotminh" },
  { id: "banthan", title: "Bạn thân ở xa", hook: "Tag người bạn mà lâu rồi bạn chưa gặp", lines: ["Mình làm hai chiếc, gần giống nhau", "Mỗi chiếc giữ một viên của chiếc kia", "Xa thì xa, vẫn có đôi"], cta: "Tag bạn ấy vào đây", caption: "Hai chiếc vòng, hai thành phố. Lâu rồi mình chưa gặp nhau nhỉ?", tag: "#banthan" },
  { id: "ap", title: "Ngày đầy áp lực", hook: "Hôm nay của bạn nặng mấy phần?", lines: ["Đặt xuống bàn này một lúc đi", "Mình xâu đá, bạn chỉ cần nhìn thôi", "Từng viên một, rồi cũng xong"], cta: "Chấm điểm hôm nay của bạn, từ 1 đến 10", caption: "Không cần giải quyết hết trong đêm nay. Từng viên một thôi.", tag: "#chualanh" },
  { id: "sinhnhat", title: "Sinh nhật không ai nhớ", hook: "Gửi bạn, người từng có một sinh nhật im lặng", lines: ["Chiếc này không cần dịp gì cả", "Làm chỉ vì có bạn ở đây", "Muộn một chút, chúc mừng sinh nhật"], cta: "Sinh nhật bạn ngày nào? Để Miên chúc", caption: "Nếu năm nay không ai nhớ, thì Miên chúc bạn ở đây nhé.", tag: "#sinhnhat" },
  { id: "tuthuong", title: "Tự tặng mình", hook: "Bạn có hay mua quà cho mọi người, trừ chính mình?", lines: ["Chiếc này mình làm cho người như vậy", "Không vì dịp gì", "Vì bạn cũng xứng đáng"], cta: "Gần đây bạn tự thưởng mình gì?", caption: "Bạn nhớ sinh nhật của mọi người. Còn hôm nay, đến lượt bạn.", tag: "#yeubanthan" },
  { id: "baotiem", title: "Vì sao mở tiệm", hook: "Tiệm đá này không có biển hiệu", lines: ["Nó nằm trên một tầng cao trong thành phố", "Nhỏ thôi, mỗi vòng mình làm bằng tay", "Ai tìm tới đây cũng ngồi lại lâu"], cta: "Bạn có muốn ghé không?", caption: "Không biển hiệu, không đông khách. Chỉ có đá, trà và một ô cửa nhìn ra thành phố.", tag: "#hiddengem" }
];
const uid = () => globalThis.crypto?.randomUUID?.() || "m" + Math.random().toString(36).slice(2);
export const newJob = theme => ({ id: uid(), theme: theme.id, story: "", stone: "", script: scriptOf(theme), files: Object.fromEntries(ORDER.map(k => [k, []])), swap: {}, posted: 0, stats: null });
export function scriptOf(theme, { stone = "" } = {}) {
  const lines = [...theme.lines];
  if (stone.trim()) lines[0] = `Đêm nay mình chọn ${stone.trim()}`;
  return { hook: theme.hook, lines, cta: theme.cta, caption: theme.caption, tags: [...TAGS, theme.tag] };
}
/* Người dùng kể một chuyện thật: mở bằng chính câu đó, chỉ lấy ý đầu, không thêm chi tiết. */
export function scriptFromStory(story, { stone = "" } = {}) {
  const first = story.trim().replace(/\s+/g, " ").replace(/["“”]/g, "").split(/(?<=[.!?…])\s/)[0].replace(/[.…]+$/, ""), words = first.split(" "), said = words.length > 14 ? words.slice(0, 14).join(" ") + "…" : first;
  return { hook: `Có bạn kể: “${said}”`, lines: [stone.trim() ? `Mình chọn ${stone.trim()} cho bạn ấy` : "Mình nghe xong, ngồi chọn từng viên đá", "Vừa xâu vừa nghĩ về câu chuyện đó", "Mong bạn thấy nhẹ hơn một chút"], cta: "Chuyện của bạn thì sao? Kể Miên nghe", caption: `“${said}”\nChiếc vòng này làm riêng cho câu chuyện ấy.`, tags: [...TAGS, "#vongkechuyen"] };
}
export const captionText = s => `${s.caption}\n\n${s.tags.join(" ")}`;
/* Lời không được hứa: chữa bệnh, đổi vận. Trả về các cụm cần sửa. */
const RISKY = /chữa (?:khỏi|bệnh|lành bệnh)|trị bệnh|khỏi bệnh|đổi vận|cải vận|chiêu tài|hút tài lộc|phát tài|đảm bảo may mắn|trừ tà|100%/giu;
export const risky = s => [...new Set([s.hook, ...s.lines, s.cta, s.caption].join(" \n ").match(RISKY)?.map(x => x.toLowerCase()) || [])];
/* Chuyển lịch thành ngày: cách hai, ba ngày một clip. */
export const gapDays = i => Math.floor(i * 7 / 3);
/* ---------- Xếp cảnh ---------- */
const at = (f, t) => f.moments.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a, f.moments[0]);
export const speedOf = (f, slot) => f.fps >= 48 && slot !== "den" ? Math.max(0.4, 30 / f.fps) : 1;
/* Mọi đoạn dài len giây (tính trên file) trong clip, kèm điểm hợp với loại cảnh. */
export function windows(f, len, slot) {
  if (f.still) return [{ from: 0, v: 0.5 }];
  const list = [], end = f.duration - len;
  if (end < 0) return [{ from: 0, v: -1 }];
  for (let from = 0; from <= end + 1e-6; from += Math.max(0.2, len / 6)) {
    const m = f.moments.filter(x => x.t >= from - 0.05 && x.t <= from + len + 0.05), n = Math.max(1, m.length), avg = k => m.reduce((s, x) => s + (k(x) || 0), 0) / n;
    if (!m.length) continue;
    const light = avg(x => x.light ?? 0.4), part = Math.max(1, Math.floor(m.length / 3)), glow = l => l.reduce((s, x) => s + (x.light ?? 0.4), 0) / l.length, rise = slot === "den" ? Math.max(0, glow(m.slice(-part)) - glow(m.slice(0, part))) : 0, steady = avg(x => x.steady ?? 0.6);
    let v = avg(x => x.score) + 0.35 * steady + 0.15 * avg(x => x.crisp ?? 0.7) - 0.9 * avg(x => x.bad ? 1 : 0) - (light < 0.15 && !rise ? 0.5 : 0) - 0.12 * Math.max(0, Math.abs(from + len / 2 - f.duration / 2) / f.duration - 0.35);
    if (slot === "vong") v += 0.25 * (1 - avg(x => x.motion)) + 0.2 * (1 - avg(x => x.spread ?? 0.5));
    if (slot === "xau" || slot === "chon") v += 0.15 * Math.min(1, avg(x => x.motion) * 1.5);
    if (slot === "den") v += 0.8 * rise;
    list.push({ from: Math.round(from * 100) / 100, v });
  }
  return list.length ? list : [{ from: 0, v: 0 }];
}
/* past: đoạn đã dùng ở các clip trước, để clip sau không trùng hình. job.files: slot → id file; info: id → {duration, fps, moments, still}. Trả về từng cảnh đã chọn đoạn. */
export function layout(job, info, past = []) {
  const have = k => (job.files[k] || []).filter(id => info[id]?.moments?.length), any = ORDER.filter(k => have(k).length), used = [], out = [];
  if (!any.length) return [];
  const count = {};
  for (const [i, [slot, length, line]] of (isLong(job) ? LONG : FRAME).entries()) {
    const from = have(slot).length ? slot : BORROW[slot].find(k => have(k).length), lent = from !== slot;
    /* Không có cảnh riêng thì chỉ mượn cho những chỗ bắt buộc: mở, kết và chỗ có chữ. */
    if (lent && line === undefined) continue;
    const options = have(from).flatMap(id => { const f = info[id], speed = speedOf(f, slot), len = length * speed; return windows(f, Math.min(len, f.duration || len), slot).map(w => { const span = [w.from, w.from + len], clash = used.reduce((n, u) => u.id === id ? Math.max(n, (Math.min(u.to, span[1]) - Math.max(u.from, span[0])) / len) : n, -1); return { id, speed, from: w.from, v: w.v - (clash > 0 ? 1.2 * clash : 0) - (past.some(u => u.id === id && Math.min(u.to, span[1]) - Math.max(u.from, span[0]) > len * 0.3) ? 0.45 : 0) - 0.12 * (count[id] || 0) }; }); }).sort((a, b) => b.v - a.v);
    /* Các lựa chọn khác nhau rõ, để nút Đổi đoạn luôn ra hình mới. */
    const picks = [];
    for (const o of options) if (picks.length < 6 && picks.every(p => p.id !== o.id || Math.abs(p.from - o.from) > length * o.speed * 0.6)) picks.push(o);
    const p = picks[(job.swap[i] || 0) % picks.length], f = info[p.id], room = f.still ? Infinity : (f.duration - p.from) / p.speed;
    used.push({ id: p.id, from: p.from, to: p.from + length * p.speed });
    count[p.id] = (count[p.id] || 0) + 1;
    out.push({ i, slot, from, lent, line, fileId: p.id, sourceIn: p.from, speed: p.speed, duration: Math.min(length, room), max: room, choices: picks.length });
  }
  let t = 0;
  for (const s of out) { s.start = t; t += s.duration; }
  return out;
}
/* Đổi độ dài theo nhạc mà vẫn không vượt quá hình có thật. */
export function retime(shots, lengths) {
  let t = 0;
  return shots.map((s, i) => { const duration = Math.max(0.5, Math.min(s.max, lengths[i])), x = { ...s, start: t, duration }; t += duration; return x; });
}
const reading = text => 0.9 + text.split(/\s+/).length * 0.3;
/* Chữ hiện từ cảnh của nó tới ngay trước dòng kế tiếp. */
export function titles(shots, script) {
  const end = shots.length ? shots.at(-1).start + shots.at(-1).duration : 0, marks = shots.filter(s => s.line !== undefined);
  return marks.map((s, i) => { const text = s.line === "hook" ? script.hook : s.line === "cta" ? script.cta : script.lines[s.line], next = marks[i + 1]?.start ?? end; return { text: (text || "").trim(), role: s.line === "hook" ? "hook" : s.line === "cta" ? "cta" : "line", start: s.start, duration: Math.min(next - s.start - (marks[i + 1] ? 0.12 : 0), Math.max(reading(text || ""), 1.6) + 0.8) }; }).filter(x => x.text && x.duration > 0.3);
}
/* Dòng nào không đủ giây để đọc. */
export const tooFast = list => list.filter(x => reading(x.text) > x.duration + 0.35);
/* Cảnh nào còn thiếu, và đã dựng được chưa. */
export function status(job, info = null) {
  const full = ORDER.filter(k => (job.files[k] || []).some(id => !info || info[id])), files = new Set(ORDER.flatMap(k => job.files[k] || [])).size;
  return { full, missing: ORDER.filter(k => !full.includes(k)), files, ready: full.length >= 2 };
}
/* Không có Gemini: đoán cảnh bằng số đo. skin: phần màu da, light, motion, steady, spread trung bình. */
export function guessSlot({ skin = 0, light = 0.4, motion = 0.3, spread = 0.5, rise = 0 }) {
  if (rise > 0.18) return "den";
  if (skin > 0.16 && motion > 0.22) return spread < 0.5 ? "xau" : "chon";
  if (spread > 0.58 && skin < 0.12) return "den";
  if (skin > 0.2) return "xau";
  return light < 0.2 ? "den" : "vong";
}
/* ---------- Học từ số liệu ---------- */
export const worth = s => s?.views > 0 ? (3 * (s.shares || 0) + 2 * (s.comments || 0) + (s.likes || 0)) / s.views : 0;
export function advice(jobs) {
  const l = jobs.filter(j => j.stats?.views > 0), name = j => THEMES.find(t => t.id === j.theme)?.title || "Chuyện thật";
  if (l.length < 3) return { ready: false, need: 3 - l.length };
  const views = l.map(j => j.stats.views).sort((a, b) => a - b), mid = views[views.length >> 1], top = l.reduce((a, b) => b.stats.views > a.stats.views ? b : a), deep = l.reduce((a, b) => worth(b.stats) > worth(a.stats) ? b : a);
  return { ready: true, top: name(top), times: Math.round(top.stats.views / Math.max(1, mid) * 10) / 10, deep: name(deep), rate: Math.round(worth(deep.stats) * 1000) / 10, few: l.length < 6, story: l.filter(j => j.story).length };
}
