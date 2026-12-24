/* Hiểu yêu cầu 3D và VFX bằng tiếng Việt ngay trên máy: vật gì, chất liệu, màu, ở đâu, lúc nào, chuyển động ra sao. Hàm thuần. */
export const SHAPES = {
  ring: ["Nhẫn", "nhẫn|chiếc nhẫn"], bracelet: ["Vòng chuỗi hạt", "vòng tay|vòng trầm|chuỗi hạt|vòng hạt|tràng hạt|chuỗi vòng|vòng đeo tay|lắc tay|vòng cổ|dây chuyền"], gem: ["Đá quý", "kim cương|đá quý|viên đá|viên ngọc|ngọc quý|pha lê|hột xoàn"], heart: ["Trái tim", "trái tim|quả tim|hình tim|tim bay|tim"], star: ["Ngôi sao", "ngôi sao|hình sao|sao 3d"], coin: ["Đồng xu", "đồng xu|đồng tiền|xu vàng|tiền vàng"],
  crown: ["Vương miện", "vương miện|mũ miện"], gift: ["Hộp quà", "hộp quà|gói quà|món quà"], arrow: ["Mũi tên", "mũi tên|dấu mũi tên"], balloon: ["Bóng bay", "bóng bay|bong bóng bay|khinh khí cầu"], lotus: ["Hoa sen", "hoa sen|bông sen|đóa sen"], planet: ["Hành tinh", "hành tinh|quả cầu có vành|sao thổ"], sphere: ["Quả cầu", "quả cầu|hình cầu|viên bi|quả bóng"], cube: ["Khối hộp", "khối lập phương|hình khối|khối vuông|hình lập phương|khối hộp"],
  made: ["Vật AI ghép", "vật ai ghép"], card: ["Ảnh 3D", "logo|tấm ảnh|bức ảnh|ảnh 3d"], glb: ["File 3D", "file 3d|mô hình 3d|model 3d"]
};
export const EFFECTS3 = {
  fire: ["Lửa", "ngọn lửa|lửa|bốc cháy|rực cháy|cháy"], smoke: ["Khói", "làn khói|khói hương|khói trầm|khói"], fog: ["Sương mù", "sương mù|màn sương|sương khói|sương"], sparks: ["Tia lửa", "tia lửa|tàn lửa|đốm lửa|hoa lửa|tóe lửa"], dust: ["Bụi sáng", "bụi vàng|bụi sáng|bụi bay|hạt bụi|hạt sáng|bụi tiên|kim tuyến|bụi"], bokeh: ["Đốm sáng mờ", "bokeh|đốm sáng|đốm mờ"],
  snow: ["Tuyết", "tuyết rơi|bông tuyết|tuyết"], rain: ["Mưa", "cơn mưa|mưa rơi|mưa rào|mưa"], lightning: ["Sấm sét", "tia sét|sấm sét|sét đánh|tia chớp|sấm chớp|sét|tia điện|dòng điện"], rays: ["Tia nắng", "tia nắng|tia sáng|luồng sáng|ánh nắng|nắng chiếu|ánh sáng chiếu|ánh sáng thần thánh"], flare: ["Lóa ống kính", "lóa sáng|lóa ống kính|lens flare|chớp lóa|ánh lóe|lóe sáng"], sparkle: ["Lấp lánh", "lấp lánh|long lanh|lung linh|ánh kim"],
  halo: ["Vòng hào quang", "vòng hào quang|vầng hào quang|hào quang|vòng sáng|vòng thánh"], aura: ["Viền sáng quanh người", "viền sáng|phát sáng quanh người|người phát sáng|toả sáng quanh người|tỏa sáng quanh người|hào quang quanh người|aura"], energy: ["Năng lượng xoáy", "năng lượng|luồng khí|xoáy sáng|lốc xoáy|chưởng|nội công|sức mạnh"], shockwave: ["Sóng xung kích", "sóng xung kích|vụ nổ|bùng nổ|phát nổ|nổ tung|nổ"], portal: ["Cổng không gian", "cổng không gian|cổng thần kỳ|cổng dịch chuyển|cánh cổng|portal"],
  petals: ["Cánh hoa", "cánh hoa|hoa rơi|hoa đào|hoa mai|hoa anh đào|hoa hồng rơi"], leaves: ["Lá rơi", "lá rơi|lá vàng rơi|lá thu|lá bay|chiếc lá|lá mùa thu"], confetti: ["Pháo giấy", "pháo giấy|giấy màu|confetti|hoa giấy"], fireflies: ["Đom đóm", "đom đóm"], bubbles: ["Bong bóng", "bong bóng xà phòng|bọt nước|bong bóng"], hearts: ["Tim bay", "tim bay|thả tim|mưa tim|nhiều trái tim|trái tim bay"], fireworks: ["Pháo hoa", "pháo hoa|pháo bông"], stars: ["Sao trời", "bầu trời sao|sao trời|dải ngân hà|thiên hà|vũ trụ|muôn vàn sao|sao băng"]
};
export const MATERIALS = { gold: ["Vàng", "bằng vàng|mạ vàng|vàng kim|vàng thật|vàng ròng|vàng 24k|dát vàng"], silver: ["Bạc", "bằng bạc|bạc|ánh bạc"], rosegold: ["Vàng hồng", "vàng hồng|rose gold"], chrome: ["Kim loại bóng", "kim loại|chrome|inox|thép|crôm"], glass: ["Thủy tinh", "thủy tinh|bằng kính|trong suốt|pha lê"], wood: ["Gỗ", "bằng gỗ|gỗ trầm|gỗ|trầm hương|trầm"], jade: ["Ngọc bích", "ngọc bích|cẩm thạch|bằng ngọc"], pearl: ["Ngọc trai", "ngọc trai"], neon: ["Đèn neon", "neon|phát sáng|dạ quang"], stone: ["Đá", "bằng đá|đá cẩm thạch"], plastic: ["Nhựa bóng", "nhựa|hoạt hình|dễ thương"] };
export const COLORS = { "vàng gold": "#f5b83d", "vàng": "#ffcf33", "đỏ": "#ff3b30", "xanh dương": "#2f8bff", "xanh da trời": "#5cc3ff", "xanh nước biển": "#1769ff", "xanh lam": "#2f8bff", "xanh lá": "#35c95a", "xanh lục": "#35c95a", "xanh ngọc": "#23d5c0", "xanh": "#2f8bff", "tím": "#a24bff", "hồng": "#ff6fae", "cam": "#ff8a1f", "trắng": "#ffffff", "đen": "#15161a", "nâu": "#8a5a33", "bạc": "#d8dde6", "xám": "#8f96a3" };
export const MOTIONS = { spin: ["Xoay tròn", "tự xoay|xoay tròn|xoay chậm|xoay nhanh|xoay|quay tròn|quay"], orbit: ["Bay quanh", "bay quanh|bay vòng quanh|xoay quanh|lượn quanh|quay quanh|chạy quanh"], float: ["Lơ lửng", "lơ lửng|bồng bềnh|trôi nhẹ|lắc lư|đung đưa"], rise: ["Bay lên", "bay lên|dâng lên|trồi lên|nổi lên|mọc lên"], drop: ["Rơi xuống", "rơi xuống|thả xuống|đáp xuống"], zoom: ["Lao tới", "lao tới|bay tới|phóng tới|lao ra|bay ra|phóng to dần|hiện ra"], bounce: ["Nảy lên", "nảy|nhún nhảy|tưng tưng|nhảy"], still: ["Đứng yên", "đứng yên|cố định|không xoay"] };
export const ANCHORS = { head: ["Trên đầu người", "trên đầu|đỉnh đầu|đội đầu|quanh đầu"], face: ["Khuôn mặt", "khuôn mặt|gương mặt|trên mặt|trước mặt|đôi mắt|ở mắt"], hand: ["Bàn tay", "trên bàn tay|bàn tay|quanh tay|cánh tay|trên tay|trong tay|lòng bàn tay|từ tay|ở tay|đầu ngón tay|cổ tay|cầm trên tay|cầm"], body: ["Quanh người", "quanh người|xung quanh người|quanh cô ấy|quanh anh ấy|quanh tôi|quanh nhân vật|toàn thân|ngang người|trên người|cơ thể|cạnh người"], feet: ["Dưới chân", "dưới chân|bàn chân|gót chân"],
  tl: ["Góc trên trái", "góc trên bên trái|góc trên trái|góc trái trên|phía trên bên trái|trên cùng bên trái"], tr: ["Góc trên phải", "góc trên bên phải|góc trên phải|góc phải trên|phía trên bên phải|trên cùng bên phải"], bl: ["Góc dưới trái", "góc dưới bên trái|góc dưới trái|góc trái dưới|phía dưới bên trái"], br: ["Góc dưới phải", "góc dưới bên phải|góc dưới phải|góc phải dưới|phía dưới bên phải"], left: ["Bên trái", "bên trái|phía bên trái|sang trái"], right: ["Bên phải", "bên phải|phía bên phải|sang phải"], top: ["Phía trên", "phía trên|bên trên|ở trên|trên cao|trên cùng|trên trời|bầu trời"], bottom: ["Phía dưới", "phía dưới|bên dưới|ở dưới|dưới cùng|mặt đất|dưới đất|trên bàn|mặt bàn|dưới sàn"], center: ["Chính giữa", "chính giữa|ở giữa|giữa màn hình|giữa khung hình|trung tâm|giữa"], full: ["Khắp khung hình", "khắp khung hình|khắp màn hình|khắp nơi|toàn màn hình|toàn cảnh|cả khung hình|phủ kín"] };
export const FONTS3 = { dam: "Đậm, hiện đại", sang: "Sang trọng", mem: "Viết tay mềm" };
export const nameOf = i => i.type === "text" ? `Chữ “${i.text}”` : i.type === "object" ? i.shape === "made" && i.label || SHAPES[i.shape]?.[0] || "Vật 3D" : EFFECTS3[i.fx]?.[0] || "VFX";
/* Cả câu nói tới không khí mà không nêu vật cụ thể: ghép sẵn những gì người làm phim hay dùng. */
const MOODS = [
  ["phép thuật|ma thuật|huyền ảo|cổ tích|thần tiên|kỳ ảo|huyền bí|thần bí", ["energy:hand:#b77bff", "sparkle:body", "fireflies"]], ["sang trọng|quý phái|cao cấp|đẳng cấp|luxury|xa xỉ", ["dust::#ffd27a", "rays::#ffe2a8", "sparkle"]], ["giáng sinh|noel|mùa đông|christmas", ["snow", "bokeh::#ffcf7a", "sparkle:top"]], ["tết|mùa xuân|năm mới", ["petals::#ff9ab8", "dust::#ffd27a", "fireworks:top"]],
  ["siêu anh hùng|siêu nhân|biến hình|vận công|cao thủ|võ lâm", ["aura::#5cc3ff", "energy:body:#5cc3ff", "lightning:body"]], ["chiến tranh|chiến trường|hành động gay cấn|cháy nổ|bom", ["shockwave:center", "fire:bottom", "smoke", "sparks"]], ["lãng mạn|tình yêu|ngày cưới|đám cưới|valentine|người yêu", ["petals::#ff9ab8", "hearts::#ff6fae", "bokeh::#ffc0d5"]], ["buồn|cô đơn|chia tay|u buồn|tâm trạng", ["rain", "fog"]],
  ["sinh nhật|ăn mừng|chúc mừng|bữa tiệc|tiệc|lễ hội", ["confetti", "balloon:top", "sparkle"]], ["mùa thu", ["leaves", "rays::#ffcf8a"]], ["kinh dị|ma quái|rùng rợn|đáng sợ", ["fog::#8fa3b5", "lightning:top"]], ["thiền|thanh tịnh|tâm linh|an yên|chữa lành|phật", ["smoke:bottom:#e8e2d6", "rays::#ffe2a8", "dust::#ffd27a"]], ["thiên thần|thánh thiện", ["halo:head:#ffe28a", "rays", "dust"]], ["giới thiệu sản phẩm|quảng cáo sản phẩm|khoe sản phẩm|làm nổi bật sản phẩm", ["rays", "dust::#ffd27a", "sparkle:center"]], ["ấn tượng|hoành tráng|chất chơi|ngầu|xịn", ["rays", "sparks", "smoke:bottom"]], ["điện ảnh", ["dust", "rays::#ffe2c0", "fog"]]
];
const bare = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
const EDGE = "(?<![\\p{L}\\p{N}])", END = "(?![\\p{L}\\p{N}])";
/* Gõ không dấu thì so không dấu; gõ có dấu thì so đúng dấu, để "lá" không lẫn "la", "vàng" không lẫn "váng". */
function scanner(text) {
  const plain = bare(text) === text;
  return words => new RegExp(EDGE + "(?:" + words.split("|").sort((a, b) => b.length - a.length).map(w => plain ? bare(w) : w).join("|") + ")" + END, "gu");
}
const first = (map, seg, scan, key = v => v[1]) => { let best = null; for (const [k, v] of Object.entries(map)) { const m = scan(key(v, k)).exec(seg); if (m && (!best || m[0].length > best.len || m[0].length === best.len && m.index < best.at)) best = { k, at: m.index, len: m[0].length }; } return best; };
const BIG = "khổng lồ|to đùng|rất to|thật to|to lên|to hơn|lớn hơn|phóng to|to|lớn|cỡ lớn", SMALL = "tí hon|nhỏ xíu|rất nhỏ|nhỏ lại|nhỏ hơn|thu nhỏ|bé hơn|nhỏ|bé", MORE = "dày đặc|dữ dội|mạnh hơn|mãnh liệt|nhiều hơn|rất nhiều|thật nhiều|nhiều|mạnh|đậm hơn|đậm|rực rỡ|hoành tráng|dày", LESS = "ít thôi|ít hơn|nhẹ nhàng|nhẹ hơn|mờ hơn|lác đác|thoang thoảng|mỏng|nhẹ|ít|bớt|dịu", SLOW = "chậm rãi|chậm lại|chậm hơn|từ từ|chầm chậm|chậm", FAST = "nhanh hơn|vèo vèo|thật nhanh|nhanh|gấp", BEHIND = "phía sau người|sau lưng|đằng sau|phía sau|ở sau|sau người|sau nhân vật|ra sau|bị người che|nằm sau", FRONT = "phía trước|đằng trước|trước người|ra trước|lên trước";
const STOPS = "màu|bằng|kiểu|chất liệu|3d|bay|xoay|quay|ở|phía|trong|từ|lúc|vào|hiện|rơi|nảy|lơ|đứng|to|nhỏ|lớn|sau|trước|trên|dưới|bên|góc|và|với|cùng|có|phát|chạy|rồi|thật|suốt|mạ|dát|viết|neon|lao|nằm|cho|khắp|giữa|chậm|nhanh";

/* Thời gian: trả về {from, to} theo giây của phim, hoặc null. where: {scenes: [{start, duration}], end, now}. */
export function readTime(text, { scenes = [], end = 0, now = 0 } = {}) {
  const n = "(\\d+(?:[.,]\\d+)?)", num = v => Number(v.replace(",", ".")), t = text;
  let m = t.match(new RegExp(`(?:từ\\s+)?giây\\s*(?:thứ\\s*)?${n}\\s*(?:đến|tới|-|–)\\s*(?:giây\\s*(?:thứ\\s*)?)?${n}`, "u")) || t.match(new RegExp(`${n}\\s*(?:s|giây)?\\s*(?:đến|tới|-|–)\\s*${n}\\s*(?:s|giây)`, "u"));
  if (m) return { from: num(m[1]), to: Math.max(num(m[2]), num(m[1]) + 0.3), text: m[0] };
  const long = t.match(new RegExp(`(?:trong|kéo dài|dài)\\s*(?:khoảng\\s*)?${n}\\s*(?:s|giây)`, "u")), at = t.match(new RegExp(`(?:ở|tại|lúc|từ|vào)?\\s*giây\\s*(?:thứ\\s*)?${n}`, "u"));
  if (at) { const a = num(at[1]); return { from: a, to: Math.min(end || a + 3, a + (long ? num(long[1]) : 3)), text: at[0] + (long ? " " + long[0] : "") }; }
  if (/(?:cả|suốt|toàn bộ|hết)\s+(?:phim|video|clip)|từ đầu (?:đến|tới) cuối/u.test(t)) return { from: 0, to: end, whole: true, text: t.match(/(?:cả|suốt|toàn bộ|hết)\s+(?:phim|video|clip)|từ đầu (?:đến|tới) cuối/u)[0] };
  m = t.match(/(?:cảnh|clip)\s*(?:số\s*|thứ\s*)?(\d+)/u);
  if (m && scenes[Number(m[1]) - 1]) { const s = scenes[Number(m[1]) - 1]; return { from: s.start, to: s.start + s.duration, text: m[0] }; }
  if (/(?:cảnh|đoạn) cuối|cuối (?:phim|video|clip)/u.test(t)) { const s = scenes.at(-1) || { start: Math.max(0, end - 3), duration: 3 }; return { from: s.start, to: s.start + s.duration, text: t.match(/(?:cảnh|đoạn) cuối|cuối (?:phim|video|clip)/u)[0] }; }
  if (/(?:cảnh|đoạn) đầu|(?:mở đầu|đầu) (?:phim|video|clip)/u.test(t)) { const s = scenes[0] || { start: 0, duration: 3 }; return { from: s.start, to: s.start + s.duration, text: t.match(/(?:cảnh|đoạn) đầu|(?:mở đầu|đầu) (?:phim|video|clip)/u)[0] }; }
  if (long) return { from: now, to: Math.min(end || now + num(long[1]), now + num(long[1])), text: long[0] };
  return null;
}
/* Thuộc tính trong một đoạn câu. Chỉ trả về những gì người dùng thật sự nói. */
function traits(seg, scan, item = null) {
  const o = {}, has = w => scan(w).test(seg);
  const mat = first(MATERIALS, seg, scan);
  if (mat) o.material = mat.k;
  const near = scan("màu").exec(seg), tail = near ? seg.slice(near.index + 3, near.index + 22) : seg, col = first(COLORS, near ? tail : seg.replace(scan(mat ? MATERIALS[mat.k][1] : "\u0001"), " "), scan, (v, k) => k);
  if (col) o.color = COLORS[col.k];
  if (!near && col?.k === "vàng" && item && item !== "vfx" && !mat) { o.material = "gold"; delete o.color; }
  const mo = first(MOTIONS, seg, scan); if (mo) o.motion = mo.k;
  const an = first(ANCHORS, seg, scan); if (an) o.anchor = an.k;
  if (has(BEHIND)) o.behind = true; else if (has(FRONT)) o.behind = false;
  if (has("khổng lồ|to đùng|rất to|thật to")) o.size = 0.85; else if (has(BIG)) o.size = 0.62; else if (has(SMALL)) o.size = 0.2;
  if (has(MORE)) o.amount = 0.9; else if (has(LESS)) o.amount = 0.28;
  if (has(SLOW)) o.speed = 0.5; else if (has(FAST)) o.speed = 1.9;
  if (has("không bóng|bỏ bóng")) o.shadow = false;
  if (has("sang trọng|thanh lịch|cổ điển")) o.font = "sang"; else if (has("viết tay|mềm mại|bay bướm")) o.font = "mem";
  return o;
}
export const DEFAULTS3 = { object: { size: 0.4, motion: "spin", speed: 1, amount: 0.6, material: "gold" }, text: { size: 0.5, motion: "float", speed: 1, amount: 0.6, material: "gold", font: "dam" }, vfx: { size: 0.5, motion: "still", speed: 1, amount: 0.6 } };
const HOME = { fire: "bottom", smoke: "bottom", halo: "head", energy: "body", lightning: "top", portal: "center", shockwave: "center", flare: "tr", fireworks: "top", aura: "body", sparkle: "center" };
const MAT0 = { bracelet: "wood", gem: "glass", heart: "plastic", balloon: "plastic", gift: "plastic", lotus: "plastic", planet: "stone", arrow: "neon", cube: "chrome", sphere: "chrome", card: "plastic", glb: "" }, COL0 = { heart: "#ff3b5c", balloon: "#ff4d6d", gift: "#e63946", lotus: "#ff9ac1", planet: "#e0a765", arrow: "#ffcf33", gem: "#cfeaff" };
export function finish(item) {
  const d = { ...DEFAULTS3[item.type], ...Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined)) };
  if (item.type === "object") { if (!item.material && item.shape in MAT0) d.material = MAT0[item.shape]; if (!item.color && COL0[item.shape] && !item.material) d.color = COL0[item.shape]; if (!item.motion && ["heart", "balloon", "lotus", "arrow", "card"].includes(item.shape)) d.motion = "float"; if (!item.size && ["head", "hand", "face"].includes(item.anchor)) d.size = item.shape === "crown" ? 0.3 : 0.22; if (item.shape === "crown") { d.anchor ||= "head"; if (!item.motion && d.anchor === "head") d.motion = "still"; } }
  if (item.type === "vfx") d.anchor ||= HOME[item.fx] || "full";
  d.anchor ||= "center";
  return d;
}
const quoted = /["“”'‘’«»]([^"“”'‘’«»]{1,80})["“”'‘’«»]/gu;
/* Đọc cả câu. ctx: {scenes, end, now, items (đang có), selected}. Trả về {items, edits, time, miss, mood, ask}. */
export function understand(raw, ctx = {}) {
  const source = String(raw || "").normalize("NFC").replace(/\s+/g, " ").trim(), low = source.toLowerCase();
  if (!low) return { items: [], edits: [], time: null, miss: [], mood: "" };
  const scan = scanner(low), found = [], taken = Array.from(low, () => false), hold = (a, n) => { for (let i = a; i < a + n; i++) taken[i] = true; }, free = (a, n) => !taken.slice(a, a + n).some(Boolean);
  const time = readTime(low, ctx);
  /* Chữ trong ngoặc kép giữ nguyên, không bị đọc thành hiệu ứng. */
  for (const m of low.matchAll(quoted)) { found.push({ at: m.index, len: m[0].length, item: { type: "text", text: source.slice(m.index + 1, m.index + m[0].length - 1).trim() } }); hold(m.index, m[0].length); }
  const list = [...Object.entries(EFFECTS3).map(([k, v]) => ({ item: { type: "vfx", fx: k }, words: v[1] })), ...Object.entries(SHAPES).map(([k, v]) => ({ item: { type: "object", shape: k }, words: v[1] }))], hits = [];
  if (!found.length) {
    const say = scan("dòng chữ|chữ 3d|chữ|tiêu đề|text").exec(low);
    if (say && !/^\s*(?:to|nhỏ|lớn|màu|sang|ra|lên|xuống|chậm|nhanh|đậm)(?![\p{L}])/u.test(low.slice(say.index + say[0].length))) {
      const from = say.index + say[0].length, rest = low.slice(from).replace(/^\s*(?:3d|là|:|ghi|nội dung)\s*/u, x => " ".repeat(x.length)), own = source.slice(from), stop = [...rest.matchAll(new RegExp("\\s(?:" + STOPS + ")(?![\\p{L}])|[,.;\\n]", "gu"))].find(m => own[m.index + 1] === undefined || own.slice(m.index, m.index + m[0].length) === m[0] ), text = source.slice(from, from + (stop ? stop.index : rest.length)).replace(/^\s*(?:3d|là|:|ghi|nội dung)\s*/iu, "").trim();
      if (text) { found.push({ at: say.index, len: from - say.index + (stop ? stop.index : rest.length), item: { type: "text", text } }); hold(say.index, from - say.index + (stop ? stop.index : rest.length)); }
    }
  }
  for (const x of list) for (const m of low.matchAll(scan(x.words))) hits.push({ at: m.index, len: m[0].length, item: x.item, word: m[0] });
  hits.sort((a, b) => b.len - a.len || a.at - b.at);
  for (const h of hits) if (free(h.at, h.len)) { hold(h.at, h.len); const twin = found.find(f => (f.item.fx || f.item.shape) && f.item.fx === h.item.fx && f.item.shape === h.item.shape); if (!twin) found.push({ ...h, item: { ...h.item } }); }
  found.sort((a, b) => a.at - b.at);
  const drop = scan("bỏ|xóa|xoá|gỡ|tắt|không cần|đừng có").exec(low), change = scan("đổi|chỉnh|sửa|làm cho|cho nó|nó|chuyển|thành|tăng|giảm|hơn|lại|dời|đưa|di chuyển").test(low), make = scan("thêm|tạo|làm|chèn|vẽ|cho thêm|muốn có").test(low), have = ctx.items || [];
  /* Sửa cái đang có: "to hơn", "bỏ khói", "đổi màu vàng", "đổi chữ thành …". */
  if (have.length && (drop || change && !make || !found.length)) {
    const same = i => found.some(f => f.item.type === i.type && (f.item.type === "text" || f.item.fx === i.fx && f.item.shape === i.shape)), named = have.filter(same), all = scan("tất cả|hết|mọi thứ|toàn bộ").test(low), about = named.length ? named : all ? have : ctx.selected ? have.filter(i => i.id === ctx.selected) : have.slice(-1);
    const set = traits(low.replace(quoted, " "), scan, about[0]?.type), next = found.find(f => f.item.type === "text" && /thành|đổi/u.test(low))?.item.text;
    const step = (words, k, f) => { if (scan(words).test(low)) set[k] = i => Math.max(0.08, Math.min(k === "speed" ? 3 : 1, (i[k] ?? 0.5) * f)); };
    step("to hơn|to lên|lớn hơn|phóng to|tăng cỡ", "size", 1.35); step("nhỏ hơn|nhỏ lại|bé hơn|thu nhỏ|giảm cỡ", "size", 0.72); step("mạnh hơn|nhiều hơn|đậm hơn|dày hơn|tăng thêm", "amount", 1.5); step("nhẹ hơn|ít hơn|mờ hơn|bớt|giảm bớt", "amount", 0.6); step("nhanh hơn|nhanh lên", "speed", 1.6); step("chậm hơn|chậm lại", "speed", 0.6);
    if (next && about.some(i => i.type === "text")) set.text = next;
    if (about.length && (drop || Object.keys(set).length || time) && (named.length || !found.length || next)) {
      const swap = !drop && found.filter(f => !have.some(i => i.type === f.item.type && i.fx === f.item.fx && i.shape === f.item.shape) && f.item.type !== "text");
      if (!swap.length) return { items: [], edits: about.map(i => ({ id: i.id, ...(drop ? { drop: true } : { set: Object.fromEntries(Object.entries(set).map(([k, v]) => [k, typeof v === "function" ? v(i) : v])) }) })), time, miss: [], mood: "" };
    }
  }
  if (drop && found.length) { const gone = found.filter(f => f.at > drop.index).slice(0, 1); found.splice(0, found.length, ...found.filter(f => !gone.includes(f))); }
  let mood = "";
  const items = found.map((f, i) => { const seg = low.slice(i ? f.at : 0, found[i + 1]?.at ?? low.length).replace(f.item.type === "text" ? low.slice(f.at, f.at + f.len) : f.word || "\u0001", " "); return { ...f.item, ...traits(seg, scan, f.item.type) }; });
  /* "khói và lửa sau lưng": vị trí nói một lần ở cuối thì áp cho cả nhóm liền trước. */
  for (let i = items.length - 2; i >= 0; i--) { const link = low.slice(found[i].at + found[i].len, found[i + 1].at); if (/^\s*(?:và|với|cùng|,|\+|&|cùng với)\s*$/u.test(link)) for (const k of ["anchor", "behind"]) if (items[i][k] === undefined && items[i + 1][k] !== undefined) items[i][k] = items[i + 1][k]; }
  const moods = MOODS.filter(([w]) => scan(w).test(low.replace(quoted, " ")));
  if (!items.some(i => i.type !== "text") && moods.length) {
    const all = traits(low.replace(quoted, " "), scan);
    mood = moods[0][0].split("|")[0];
    for (const x of moods[0][1]) { const [k, anchor, color] = x.split(":"); items.push({ ...(k in EFFECTS3 ? { type: "vfx", fx: k } : { type: "object", shape: k }), ...(anchor && { anchor }), ...(color && { color }), ...(all.amount && { amount: all.amount }), ...(all.behind !== undefined && { behind: all.behind }) }); }
  }
  /* Những chữ có nghĩa mà máy không nhận ra thì nói thật, không làm bừa. */
  let left = low.replace(quoted, " ");
  for (const f of found) if (f.item.type === "text") left = left.replace(low.slice(f.at, f.at + f.len), " ");
  if (time) left = left.replace(time.text, " ");
  for (const m of [SHAPES, EFFECTS3, MATERIALS, MOTIONS, ANCHORS]) for (const v of Object.values(m)) left = left.replace(scan(v[1]), " ");
  left = left.replace(scan(Object.keys(COLORS).join("|")), " ").replace(scan([BIG, SMALL, MORE, LESS, SLOW, FAST, BEHIND, FRONT].join("|")), " ").replace(scan(MOODS.map(m => m[0]).join("|")), " ");
  const dull = new Set("tôi mình em anh muốn cần hãy làm cho thêm tạo có một cái chiếc con những các và với cùng của là ra vào lên xuống ở tại trên dưới trong ngoài phía bên góc từ đến tới giây phút video clip cảnh phim hình 3d vfx hiệu ứng fx kiểu như thật rất hơi chút nhé nha đi ạ giúp chèn vẽ người nhân vật màu bằng chất liệu để khi lúc này kia đó được không nào hết cả suốt đang sẽ thì mà rồi nữa bay rơi hiện chạy phát sáng quanh xung đằng sau trước giữa đẹp ai tự động nhận diện theo yêu cầu cô ấy ông bà bé tay hương chiếu bốc tỏa phun tung số thứ đầu cuối đoạn đặt đưa gắn dùng nền phần lại hơn đổi thành chỉnh nó chữ dòng tiêu đề text logo ảnh ghi nội dung dạng hạt viên bông tia làn khung màn không khí cảm giác tông toả tỏa thả nhỏ to nhiều".split(" ").flatMap(w => [w, bare(w)]));
  const miss = [...new Set(left.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1 && !/^\d+$/.test(w) && !dull.has(w)))].slice(0, 8);
  return { items: items.map(finish), edits: [], time, miss, mood };
}
/* Tóm tắt lại bằng lời để người dùng kiểm tra máy hiểu đúng chưa. */
export function describe3(i) {
  const c = Object.keys(COLORS).find(k => COLORS[k] === i.color);
  return [nameOf(i), i.type !== "vfx" && MATERIALS[i.material] && MATERIALS[i.material][0].toLowerCase(), c && "màu " + c, ANCHORS[i.anchor] && ANCHORS[i.anchor][0].toLowerCase(), i.behind && "nằm sau người", i.type !== "vfx" && MOTIONS[i.motion] && MOTIONS[i.motion][0].toLowerCase()].filter(Boolean).join(", ");
}
const clamp = (v, lo, hi, d) => v !== null && v !== "" && Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d;
/* Lọc dữ liệu từ AI: chỉ nhận những gì máy vẽ được. */
export const PARTS3 = ["sphere", "box", "cone", "cylinder", "torus", "capsule"];
/* Vật do AI ghép từ khối cơ bản: vị trí trong khoảng -1 đến 1, góc theo độ. */
export function cleanParts(list) {
  const three = (v, lo, hi, d) => [0, 1, 2].map(k => clamp(Array.isArray(v) ? v[k] : undefined, lo, hi, d));
  return (Array.isArray(list) ? list : []).filter(p => PARTS3.includes(p?.s)).slice(0, 80).map(p => ({ s: p.s, p: three(p.p, -1.5, 1.5, 0), r: three(p.r, -360, 360, 0), k: three(p.k, 0.01, 2, 0.2), c: /^#[0-9a-f]{6}$/i.test(p.c || "") ? p.c.toLowerCase() : "#cccccc", ...(p.m in MATERIALS && { m: p.m }) }));
}
export function cleanItem(x) {
  if (!x || !["text", "object", "vfx"].includes(x.type)) return null;
  const o = { type: x.type };
  if (x.type === "text") { o.text = String(x.text || "").replace(/\s+/g, " ").trim().slice(0, 60); if (!o.text) return null; if (x.font in FONTS3) o.font = x.font; }
  if (x.type === "object") { 
    if (x.shape === "made") { o.parts = cleanParts(x.parts); if (o.parts.length < 2) return null; o.label = String(x.label || "Vật AI ghép").slice(0, 30); }
    else if (!(x.shape in SHAPES) || ["glb", "card"].includes(x.shape)) return null;
    o.shape = x.shape;
  }
  if (x.type === "vfx") { if (!(x.fx in EFFECTS3)) return null; o.fx = x.fx; }
  if (x.material in MATERIALS) o.material = x.material;
  if (/^#[0-9a-f]{6}$/i.test(x.color || "")) o.color = x.color.toLowerCase();
  if (x.anchor in ANCHORS) o.anchor = x.anchor;
  if (x.motion in MOTIONS) o.motion = x.motion;
  if (x.size) o.size = clamp(x.size, 0.08, 1); if (x.amount) o.amount = clamp(x.amount, 0.08, 1); if (x.speed) o.speed = clamp(x.speed, 0.2, 3);
  if (Number(x.x) > 0 && Number(x.y) > 0) { o.at = [clamp(x.x, 0, 1), clamp(x.y, 0, 1)]; }
  if (typeof x.behind === "boolean") o.behind = x.behind;
  return finish(o);
}
