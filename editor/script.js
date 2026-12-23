/* Đọc kịch bản (PDF, Word, văn bản) và bóc tách cơ bản ngay trên máy. */
export const fold = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

async function unzip(buffer, wanted) {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Tệp Word bị hỏng");
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nameLen = v.getUint16(at + 28, true), name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    if (name === wanted) {
      const local = v.getUint32(at + 42, true), from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), data = bytes.subarray(from, from + size);
      if (method === 0) return new TextDecoder().decode(data);
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  throw new Error("Không tìm thấy nội dung trong tệp Word");
}
const entity = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function docxText(xml) {
  return xml.replace(/<w:tab\b[^>]*\/>/g, "\t").replace(/<w:br\b[^>]*\/>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "").replace(/&(amp|lt|gt|quot|apos);/g, (_, k) => entity[k]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}
async function pdfText(buffer) {
  const pdf = await import("../vendor/pdf.min.js");
  pdf.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf.worker.min.js", import.meta.url).href;
  const doc = await pdf.getDocument({ data: buffer, isEvalSupported: false }).promise, pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 200); i++) {
    const { items } = await (await doc.getPage(i)).getTextContent();
    let text = "", y = null;
    for (const it of items) { if (y !== null && Math.abs(it.transform[5] - y) > 3 && !text.endsWith("\n")) text += "\n"; text += it.str + (it.hasEOL ? "\n" : ""); y = it.transform[5]; }
    pages.push(text);
  }
  return pages.join("\n\n");
}
export async function readScript(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  let text;
  if (ext === "pdf" || file.type === "application/pdf") text = await pdfText(await file.arrayBuffer());
  else if (ext === "docx") text = docxText(await unzip(await file.arrayBuffer(), "word/document.xml"));
  else if (["txt", "md", "fountain", "text"].includes(ext) || file.type.startsWith("text/")) text = await file.text();
  else if (ext === "doc") throw new Error("Tệp .doc đời cũ chưa đọc được, hãy lưu lại thành .docx hoặc PDF");
  else throw new Error("Chỉ nhận kịch bản PDF, Word (.docx) hoặc văn bản (.txt)");
  text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 5) throw new Error("Không thấy chữ trong tệp. PDF dạng ảnh quét cần được chuyển thành chữ trước");
  return text;
}

const HEAD = /^(?:#+\s*)?(?:phân\s*cảnh|cảnh|scene|sc\.?)\s*(\d+\s*[a-z]?)\s*[:.\-–—)|]*\s*(.*)$/iu, SLUG = /^(?:(\d+)[.)]\s*)?((?:nội|ngoại|int|ext)[./\s–—-].*)$/iu;
const TIME = /(rạng sáng|bình minh|hoàng hôn|buổi (?:sáng|trưa|chiều|tối)|ngày|đêm|sáng|trưa|chiều|tối|day|night)\s*$/iu;
const PROPS = /^(?:đạo cụ|props?)\s*[:：]\s*(.+)$/iu, SPEAK = /^([\p{Lu}][\p{L}\d .']{0,28}?)\s*(?:\([^)]*\))?\s*[:：]\s*(.+)$/u;
const NOT_NAME = /^(đạo cụ|bối cảnh|âm thanh|nhạc|ghi chú|thời gian|địa điểm|lưu ý|props?|sfx|note|nội|ngoại|cut to)$/iu;
const isName = l => l.length < 30 && /\p{Lu}/u.test(l) && l === l.toUpperCase() && !/[.!?:]$/.test(l) && l.split(/\s+/).length <= 4;
const title = s => s.toLowerCase().replace(/(^|\s)\p{L}/gu, c => c.toUpperCase());
/* Chỉ ghi lại những gì có thật trong kịch bản; phần không thấy thì để trống cho người dùng điền. */
export function parseScript(text) {
  const scenes = [];
  let now = null, speaker = "";
  const open = (head, place) => {
    let time = "", where = place.trim();
    const m = where.match(TIME);
    if (m) { time = m[1]; where = where.slice(0, m.index).replace(/[\s,\-–—|/.]+$/, ""); }
    now = { title: head, place: where, time: time.toLowerCase(), characters: [], props: [], actions: [], dialogue: [] };
    scenes.push(now);
    speaker = "";
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim().replace(/^\*+|\*+$/g, "");
    if (!line) { speaker = ""; continue; }
    const h = line.match(HEAD), s = !h && line.match(SLUG);
    if (h) { open("Cảnh " + h[1].replace(/\s/g, ""), h[2]); continue; }
    if (s) {
      if (now && !now.place && !now.actions.length && !now.dialogue.length) { const t = now.title; scenes.pop(); open(t, s[2]); } else open("Cảnh " + (s[1] || scenes.length + 1), s[2]);
      continue;
    }
    if (!now) { if (!/\S{2}/.test(line)) continue; open("Cảnh 1", ""); now.guess = true; }
    const p = line.match(PROPS), d = line.match(SPEAK);
    if (p) { now.props.push(...p[1].split(/[,;]/).map(x => x.trim()).filter(Boolean)); continue; }
    if (d && !NOT_NAME.test(d[1].trim())) { const who = title(d[1].trim()); if (!now.characters.includes(who)) now.characters.push(who); now.dialogue.push(who + ": " + d[2]); speaker = ""; continue; }
    if (isName(line) && !NOT_NAME.test(line)) { speaker = title(line.replace(/\(.*\)/, "").trim()); if (!now.characters.includes(speaker)) now.characters.push(speaker); continue; }
    if (speaker && !/^\(.*\)$/.test(line)) { now.dialogue.push(speaker + ": " + line); continue; }
    now.actions.push(line);
  }
  /* Không có tiêu đề cảnh: mỗi đoạn văn là một cảnh. */
  if (scenes.length === 1 && scenes[0].guess) {
    const parts = text.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
    if (parts.length > 1) return parts.slice(0, 60).map((x, i) => ({ title: "Cảnh " + (i + 1), place: "", time: "", summary: x.slice(0, 400), characters: [], props: [], dialogue: "", seconds: estimate(x, "") }));
  }
  /* Tên phim, lời dẫn đứng trước cảnh đầu tiên không phải là một cảnh. */
  if (scenes.length > 1 && scenes[0].guess) scenes.shift();
  return scenes.slice(0, 80).map(({ actions, dialogue, guess, ...s }) => ({ ...s, summary: actions.join(" ").slice(0, 600), dialogue: dialogue.join("\n").slice(0, 1200), seconds: estimate(actions.join(" "), dialogue.join(" ")) }));
}
const words = s => s.split(/\s+/).filter(Boolean).length;
export const estimate = (action, speech) => Math.round(Math.max(2, Math.min(20, words(action) / 7 + words(speech) / 2.8)) * 2) / 2;
