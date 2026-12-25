/* Luật cho clip ngắn: gắn thẻ cảnh, chấm hook, so chủ đề, vùng an toàn, chữ, và kiểm tra trước khi xuất. Hàm thuần. */
import { fold } from "./script.js";
import { alike } from "./story.js";
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), mean = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0, face = m => (m.face?.v || 0) >= 0.45 && !m.face.back;
export const DARK = 45, BRIGHT = 225;
export const TAGS = { HERO: "Sản phẩm", HUMAN: "Có người", WIDE: "Toàn cảnh", DETAIL: "Chi tiết", ACTION: "Hành động" }, FLAGS = { dark: "Tối", burnt: "Cháy sáng", blur: "Mờ", edge: "Chữ, logo bị cắt" };
/* Khung nguồn bị cắt còn bao nhiêu bề ngang khi đưa vào tỷ lệ mới. */
export const cropShare = (w, h, aspect) => w && h ? Math.min(1, aspect / (w / h)) : 1;
/* Thẻ đo ngay trên máy. ai: thẻ Gemini đã gắn, nếu có thì ưu tiên. */
export function shotTags(file, { aspect = 9 / 16, ai = null } = {}) {
  const good = (file.moments || []).filter(m => !m.bad), m = good.length ? good : file.moments || [], light = Math.round(mean(m.map(x => x.light ?? 0.4)) * 255), people = m.length ? m.filter(x => face(x) || x.hold > 0.3).length / m.length : 0, spread = mean(m.map(x => x.spread ?? 0.45)), motion = mean(m.map(x => x.motion || 0)), keep = cropShare(file.width, file.height, aspect);
  const off = keep < 0.98 && m.some(x => face(x) && Math.abs((x.face.x ?? 0.5) - 0.5) + (x.face.size || 0) * 0.3 > keep / 2), kind = ai?.role || (people > 0.35 ? "HUMAN" : motion > 0.75 && !m.some(x => ["left", "right", "up", "down"].includes(x.cam)) ? "ACTION" : spread < 0.36 ? "HERO" : spread > 0.55 ? "WIDE" : "DETAIL");
  return { role: kind, light, motion: Math.round(motion * 100) / 100, crisp: Math.round(mean(m.map(x => x.crisp ?? 1)) * 100) / 100, flags: [light < DARK && "dark", light > BRIGHT && "burnt", (ai?.blur || m.length && good.length / file.moments.length < 0.2) && "blur", (ai?.edge || off) && "edge"].filter(Boolean), by: ai ? "ai" : "local" };
}
/* Điểm hook 0–100: 30 nét và sáng, 25 người hoặc hành động, 25 chủ thể gọn giữa khung, 20 khác biệt và màu. Khung tối, chữ bị cắt, ảnh tĩnh nghèo nàn thì bị cấm. */
export function hookScore(m, { tags = null, typical = null, nit = 0.4, still = false } = {}) {
  const light = (m.light ?? 0.4) * 255, clear = 0.6 * Math.min(m.crisp ?? 1, face(m) ? m.face.clear ?? 1 : 1) + 0.4 * clamp(1 - Math.abs(light - 118) / 100), human = Math.max(face(m) ? 1 : 0, m.hold || 0, tags?.role === "HUMAN" ? 0.9 : tags?.role === "ACTION" ? 0.8 : 0, m.peak ? 0.7 : 0, clamp(m.motion) * 0.5);
  const centre = face(m) ? clamp(1.2 - Math.abs((m.face.x ?? 0.5) - 0.5) * 2.4) : clamp((0.75 - (m.spread ?? 0.5)) / 0.45) * (tags?.role === "HERO" ? 1 : 0.85), rare = typical && m.sig ? clamp(alike(m.sig, typical) / 0.12) : 0.5, colour = clamp((m.pop || 0) / Math.max(0.05, nit));
  const score = Math.round(100 * (0.3 * clear + 0.25 * human + 0.25 * centre + 0.2 * (0.5 * rare + 0.5 * colour)) * (m.steady !== undefined && m.steady < 0.25 ? 0.8 : 1));
  const banned = light < DARK ? "tối" : light > BRIGHT ? "cháy sáng" : tags?.flags.includes("edge") ? "chữ hoặc logo bị cắt" : m.bad ? m.bad : (m.crisp ?? 1) < 0.5 ? "mờ" : still && human < 0.5 && centre < 0.4 ? "ảnh tĩnh ít thông tin" : "";
  return { score, banned };
}
/* Xếp hạng khoảnh khắc mở đầu của cả tư liệu. files: [{id, moments, still}], tagsOf: id → thẻ. */
export function rankHooks(files, tagsOf = () => null) {
  const all = files.flatMap(f => f.moments.filter(m => m.sig && !m.bad)), typical = all[0]?.sig.map((_, i) => mean(all.map(m => m.sig[i]))), nit = Math.max(0.05, ...all.map(m => m.pop || 0)), out = [];
  for (const f of files) { let best = null; for (const m of f.moments) { const s = hookScore(m, { tags: tagsOf(f.id), typical, nit, still: f.still }); if (!s.banned && (!best || s.score > best.score)) best = { fileId: f.id, t: m.t, score: s.score }; } if (best) out.push(best); }
  return out.sort((a, b) => b.score - a.score);
}
/* Cảnh cuối nối êm về cảnh đầu: 1 là gần như cùng ánh sáng và tông màu. */
export const loopFit = (a, b) => a && b ? clamp(1 - alike(a, b) / 0.14) : 0;

/* ---------- Chủ đề ---------- */
const COMMON = new Set("video clip du an chua dat ten phim quang cao gioi thieu ban moi cua va cho voi trong theo cac nhung mot hai ba phong cach dep san pham review tiktok reels shorts viral shop cua hang store official gems tet noel ngay thang nam final test".split(" "));
/* Từ có nghĩa trong tên dự án, giữ cả cụm hai từ liền nhau vì tiếng Việt ghép hai tiếng mới đủ nghĩa ("trà đạo", "đá quý"). */
export function topicWords(name) {
  const words = String(name || "").toLocaleLowerCase("vi").normalize("NFC").match(/\p{L}+/gu) || [], keep = words.map(w => w.length > 1 && !COMMON.has(fold(w))), out = [];
  for (let i = 0; i < words.length; i++) if (keep[i]) { if (keep[i + 1]) { out.push(words[i] + " " + words[i + 1]); i++; } else out.push(words[i]); }
  return [...new Set(out)];
}
/* labels: mọi nhãn nhìn thấy trong tư liệu. Không có nhãn thì chưa đủ căn cứ, trả về null thay vì đoán. */
export function themeCheck(name, labels) {
  const words = topicWords(name);
  if (!words.length || !labels.length) return null;
  const seen = " " + labels.map(l => fold(l)).join(" , ") + " ", has = w => seen.includes(" " + fold(w) + " ") || seen.includes(fold(w)) && fold(w).length > 4, missing = words.filter(w => !has(w) && !w.split(" ").some(p => fold(p).length > 2 && seen.includes(" " + fold(p) + " ")));
  return { words, missing, ok: missing.length < words.length || !missing.length };
}

/* ---------- Vùng an toàn và chữ ---------- */
export const SAFE = { top: 0.1, bottom: 0.18, right: 0.14, left: 0.05 };
/* box: phần khung {x, y, w, h}. */
export const outside = b => b.y < SAFE.top - 0.005 || b.y + b.h > 1 - SAFE.bottom + 0.005 || b.x + b.w > 1 - SAFE.right + 0.005 || b.x < SAFE.left - 0.035;
/* Câu mở gợi ý từ tên dự án; chỉ dùng lại chữ người dùng đã đặt, không thêm lời hứa nào. */
export function hookIdeas(name, brand = "") {
  const plain = String(name || "").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!plain || /^dự án chưa đặt tên$/i.test(plain)) return brand ? [`Ghé ${brand} cùng mình`, `Có gì ở ${brand}?`, brand] : [];
  const short = plain.split(" ").slice(0, 6).join(" "), low = short[0].toLocaleLowerCase("vi") + short.slice(1);
  return [...new Set([short, `Có gì trong ${low}?`, `Nhìn gần ${low}`])].map(x => x.split(" ").slice(0, 8).join(" "));
}
export const fitTitle = text => { const w = String(text).trim().split(/\s+/); return w.slice(0, 16).join(" "); };
/* Phụ đề từng cụm 3 đến 5 từ, bám theo chỗ thật sự có tiếng. spans: [[a, b]] theo giây; trả về [{text, start, duration}]. */
export function captionChunks(text, spans) {
  const words = String(text).replace(/\*|\[[A-Z_]+\]/g, "").trim().split(/\s+/).filter(Boolean);
  if (!words.length || !spans.length) return [];
  const rows = []; let row = [];
  words.forEach((w, i) => { row.push(w); const stop = /[.!?…:;]$/.test(w), pause = /,$/.test(w), left = words.length - i - 1; if (row.length >= 5 || stop || pause && row.length >= 3 || row.length === 4 && left !== 1) { rows.push(row); row = []; } });
  if (row.length) { if (row.length < 2 && rows.length && rows.at(-1).length < 5) rows.at(-1).push(...row); else rows.push(row); }
  /* Từ dài đọc lâu hơn, dấu câu có quãng nghỉ. */
  const cost = r => r.reduce((s, w) => s + 1 + Math.min(4, w.length) * 0.12, 0), whole = rows.reduce((s, r) => s + cost(r), 0), voiced = spans.reduce((s, [a, b]) => s + b - a, 0), at = share => { let left = share * voiced; for (const [a, b] of spans) { if (left <= b - a + 1e-6) return a + left; left -= b - a; } return spans.at(-1)[1]; };
  let done = 0;
  const marks = rows.map(r => { const start = at(done / whole + 1e-9); done += cost(r); return { text: r.join(" "), start, end: at(done / whole) }; });
  return marks.map((m, i) => ({ text: m.text, start: m.start, duration: Math.max(0.3, Math.min(marks[i + 1]?.start ?? Infinity, m.end + 0.12) - m.start) }));
}

/* ---------- Kiểm tra trước khi xuất ---------- */
/* f: {light, fade, hook, boxes, lufs, silent, tv, layers, overlay, cta, loop, theme}. Đỏ trừ 20, vàng trừ 10. */
export function auditViralReadiness(f) {
  const list = [], add = (id, level, text, fix = "") => list.push({ id, level, text, fix });
  if (f.fade) add("fade", "red", "Clip mở từ màn hình đen", "Vào thẳng hình sáng");
  else if (f.light !== null && f.light < DARK) add("dark", "red", `Khung đầu tối (độ sáng ${Math.round(f.light)}/255)`, "Đưa cảnh sáng đẹp lên đầu");
  if (!f.hook) add("hook", "red", "Hai giây đầu chưa có chữ mở", "Thêm câu mở");
  if (f.unsafe) add("safe", "red", `${f.unsafe} dòng chữ nằm ngoài vùng an toàn`, "Đưa chữ vào vùng an toàn");
  if (f.silent) add("silent", "red", "Clip chưa có tiếng");
  else if (Math.abs(f.lufs - f.target) > 1.5) add("lufs", "red", `Âm lượng ${f.lufs.toFixed(1).replace(".", ",")} LUFS, cần ${f.target}`, "Đưa về đúng mức");
  if (!f.tv) add("tv", "red", "Máy này chưa tự đổi được sang dải màu truyền hình BT.709. Thử định dạng MP4, H.264.");
  if (!f.silent && f.layers < 2) add("layers", "yellow", "Chỉ có một lớp âm thanh", "Thêm tiếng động nhẹ");
  if (f.overlay > 0.5) add("overlay", "yellow", `Hạt sáng phủ ${Math.round(f.overlay * 100)}% clip`, "Rút còn 30%");
  if (!f.cta && !f.loop) add("cta", "yellow", "Chưa có lời kêu gọi ở cuối", "Thêm thẻ kết");
  if (f.theme && !f.theme.ok) add("theme", "yellow", `Tên dự án nói “${f.theme.missing.join("”, “")}” nhưng chưa thấy cảnh nào như vậy`, "Đổi tên dự án");
  return { score: Math.max(0, 100 - list.reduce((s, x) => s + (x.level === "red" ? 20 : 10), 0)), list };
}
