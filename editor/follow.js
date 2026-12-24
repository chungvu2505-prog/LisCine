/* Dựng theo kịch bản của người dùng: đoán mỗi clip thuộc cảnh nào, rồi xếp phim theo thứ tự cảnh. Hàm thuần.
   Trên máy chỉ có tên file, nhãn, ánh sáng, cỡ cảnh, chuyển động và thứ tự quay; muốn hiểu nội dung hình thì cần AI hoặc người dùng chỉnh lại. */
import { fold } from "./script.js";
import { look } from "./director.js";

const STOP = new Set("canh phan video clip quay file mov img dji the and cua cho voi mot nhung cac trong ngoai tren duoi khi dang duoc roi thi co la va den tu ra vao nay do scene noi ngoai ngay dem sang toi trua chieu".split(" "));
const words = s => new Set(fold(s).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^\d+$/.test(w) && !STOP.has(w)));
const shared = (a, b) => [...a].filter(w => b.has(w)).length;
const has = (s, re) => re.test(s);
export function readScene(s, i) {
  const all = [s.place, s.summary, ...(s.characters || []), ...(s.props || [])].filter(Boolean).join(" ").toLowerCase().normalize("NFC"), time = `${s.time || ""} ${s.place || ""}`.toLowerCase().normalize("NFC");
  return {
    no: Number(String(s.title || "").match(/\d+/)?.[0]) || i + 1, words: words(all),
    size: has(all, /đặc tả|chi tiết|cận cảnh (?:tay|vật|sản phẩm)|macro/) ? 0 : has(all, /cận mặt|gương mặt|khuôn mặt|ánh mắt|nét mặt/) ? 1 : has(all, /toàn cảnh|flycam|khung cảnh|quang cảnh|từ trên cao/) ? 3 : has(all, /trung cảnh/) ? 2 : null,
    people: !!s.characters?.length || has(all, /người|cô gái|chàng trai|em bé|khách|nhân vật|cô ấy|anh ấy|nhóm bạn|gia đình/),
    dark: has(time, /đêm|tối|night/) ? true : has(time, /sáng|trưa|ngày|day/) ? false : null,
    move: has(all, /chạy|nhảy|lái xe|phóng xe|đua|vội|xoay người|quay vòng/) ? 1 : has(all, /ngồi|đứng yên|tĩnh lặng|lặng im|ngủ/) ? 0 : null
  };
}
const numberIn = name => { const m = fold(name).replace(/\.[^.]+$/, "").match(/(?:^|[^a-z])(?:canh|scene|sc|phan canh)[\s_-]*0*(\d{1,3})(?!\d)/); return m ? Number(m[1]) : 0; };
/* files: {id, name, labels, moments, duration, sceneId}; scenes: {id, title, …}. Trả về danh sách clip của từng cảnh và lý do. */
export function matchScript(scenes, files) {
  const read = scenes.map(readScene), order = [...files].sort((a, b) => new Intl.Collator("vi", { numeric: true }).compare(a.name || "", b.name || "")), n = order.length, m = scenes.length, weight = scenes.map(s => Math.max(1, s.seconds || 3)), whole = weight.reduce((a, b) => a + b, 0);
  let sum = 0;
  const place = weight.map(w => { const p = (sum + w / 2) / whole; sum += w; return p; }), rows = [];
  order.forEach((f, k) => {
    const v = f.moments?.length ? look(f, 0, f.duration || 1) : null, name = words((f.name || "").replace(/\.[^.]+$/, "")), tags = words((f.labels || []).join(" ")), no = numberIn(f.name || "");
    read.forEach((r, i) => {
      const why = [];
      let s = 0;
      const add = (x, text) => { if (x > 0) { s += x; why.push([x, text]); } else s += x; };
      if (no) add(no === r.no ? 4 : -1.5, "số cảnh trong tên file");
      add(Math.min(3, 1.6 * shared(name, r.words)), "tên file trùng kịch bản");
      add(Math.min(2.4, 0.9 * shared(tags, r.words)), "nội dung hình trùng kịch bản");
      if (v) {
        if (r.dark !== null) add(0.7 * (r.dark ? 0.32 - v.light : v.light - 0.32) * 2, r.dark ? "hình tối, hợp cảnh đêm" : "hình sáng, hợp cảnh ngày");
        if (r.size !== null) add(0.4 * (1 - Math.abs(r.size - v.size) / 1.5), "đúng cỡ cảnh");
        add((v.face > 0.4) === r.people ? 0.3 : -0.2, r.people ? "có người" : "không có người");
        if (r.move !== null) add(0.5 * (r.move ? v.motion - 0.4 : 0.4 - v.motion), "đúng mức chuyển động");
      }
      s -= 1.3 * Math.abs((n > 1 ? k / (n - 1) : 0.5) - place[i]);
      rows.push({ f, i, s, why: why.filter(w => w[0] >= 0.25).sort((a, b) => b[0] - a[0]).slice(0, 2).map(w => w[1]).join(", ") || "thứ tự quay" });
    });
  });
  const out = scenes.map(() => []), done = new Set(), put = (r, hand = false) => { out[r.i].push({ id: r.f.id, why: hand ? "bạn chọn" : r.why, s: r.s }); done.add(r.f.id); };
  for (const f of order) if (f.sceneId) { const i = scenes.findIndex(s => s.id === f.sceneId); if (i >= 0) put(rows.find(r => r.f === f && r.i === i), true); }
  rows.sort((a, b) => b.s - a.s);
  /* Vòng một: mỗi cảnh có ít nhất một clip. Vòng hai: clip còn lại về cảnh hợp nhất. Thiếu clip thì mượn clip hợp nhất của cảnh khác. */
  for (const r of rows) if (!out[r.i].length && !done.has(r.f.id)) put(r);
  for (const r of rows) if (!done.has(r.f.id)) put(r);
  out.forEach((l, i) => { if (l.length || !n) return; const r = rows.find(r => r.i === i); l.push({ id: r.f.id, why: "mượn vì thiếu clip", s: r.s, borrowed: true }); });
  const at = new Map(order.map((f, k) => [f.id, k]));
  for (const l of out) l.sort((a, b) => at.get(a.id) - at.get(b.id));
  return out;
}
/* Mỗi cảnh kịch bản thành một phần của phim; năng lượng dâng tới gần cuối rồi lắng. */
export function beatsFrom(scenes) {
  const n = scenes.length, seen = new Map();
  return scenes.map((s, i) => {
    const r = readScene(s, i), p = n > 1 ? i / (n - 1) : 0.5, want = {}, title = s.title || "Cảnh " + (i + 1), again = seen.get(title) || 0;
    seen.set(title, again + 1);
    if (r.people) want.face = 0.5;
    if (r.size === 3) want.wide = 0.6;
    if (r.size === 0) want.detail = 0.6;
    if (r.size === 1) want.face = 0.8;
    if (r.move) want.action = 0.5;
    if (!Object.keys(want).length) want.beauty = 0.3;
    return { name: (again ? `${title} (${again + 1})` : title).slice(0, 40), idea: [s.place, s.summary].filter(Boolean).join(": ").slice(0, 160), share: Math.max(1, s.seconds || 3), energy: Math.min(1, Math.max(0.2, 0.45 + 0.45 * Math.sin(Math.PI * Math.min(1, p / 0.8) * 0.5) - (p > 0.8 ? (p - 0.8) * 2 : 0) + (r.move ? 0.1 : 0))), want, sid: s.id };
  });
}
