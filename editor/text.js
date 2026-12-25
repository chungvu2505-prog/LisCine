/* Chữ trên video: phông Việt hóa, kiểu theo loại video, hiệu ứng xuất hiện. */
export const FONTS = {
  ui: ["Be Vietnam Pro · rõ ràng", '800 1px "Be Vietnam Pro"'], strong: ["Anton · quảng cáo mạnh", '400 1px "Anton"'], modern: ["Montserrat · hiện đại", '800 1px "Montserrat"'], narrow: ["Oswald · thể thao, tin tức", '600 1px "Oswald"'],
  film: ["Cormorant · điện ảnh", '600 1px "Cormorant Garamond"'], elegant: ["Playfair nghiêng · lãng mạn", 'italic 600 1px "Playfair Display"'], hand: ["Dancing Script · viết tay", '700 1px "Dancing Script"'], classic: ["EB Garamond · cổ điển", '500 1px "EB Garamond"']
};
export const ANIMS = { fade: "Hiện dần", pop: "Bật lên", slide: "Trượt lên", type: "Gõ từng chữ", none: "Không" };
/* Vai trò của dòng chữ × loại video → kiểu chữ. */
const KIT = {
  marketing: { hook: { font: "strong", size: 13, look: "outline", anim: "pop", position: "center", upper: true }, info: { font: "modern", size: 6.5, look: "box", anim: "slide", position: "bottom" }, cta: { font: "strong", size: 11, look: "box", anim: "pop", position: "center", upper: true, color: "#ffd84d" } },
  mv: { hook: { font: "elegant", size: 11, look: "plain", anim: "fade", position: "center" }, info: { font: "hand", size: 9, look: "plain", anim: "type", position: "bottom" }, cta: { font: "elegant", size: 9, look: "plain", anim: "fade", position: "center" } },
  film: { hook: { font: "film", size: 9.5, look: "plain", anim: "fade", position: "center", upper: true }, info: { font: "film", size: 6, look: "plain", anim: "fade", position: "bottom" }, cta: { font: "film", size: 8, look: "plain", anim: "fade", position: "center" } }
};
export const ROLES = ["hook", "info", "cta"];
export function textStyle(type, role, text) {
  if (role === "lower") return { font: "modern", size: 5.2, look: "box", anim: "slide", position: "lower", color: "#ffffff", text };
  const { upper, ...s } = (KIT[type] || KIT.film)[role] || KIT[type].info, long = text.length > 34;
  return { color: "#ffffff", ...s, size: long ? Math.min(s.size, 7) : s.size, text: upper && !long ? text.toLocaleUpperCase("vi") : text };
}
/* Chữ do người dùng nhập: dòng đầu là mở, dòng cuối là kết, còn lại rải đều. */
export function spreadLines(lines, slots) {
  const n = slots.length, end = slots.at(-1).start + slots.at(-1).duration;
  return lines.slice(0, 12).map((text, i) => {
    const role = i === 0 ? "hook" : i === lines.length - 1 && lines.length > 2 ? "cta" : "info", at = lines.length === 1 ? 0 : role === "cta" ? end : end * i / Math.max(1, lines.length - (lines.length > 2 ? 1 : 0));
    const slot = role === "cta" ? slots[n - 1] : slots.reduce((a, b) => Math.abs(b.start - at) < Math.abs(a.start - at) ? b : a), need = Math.max(1.4, text.split(/\s+/).length * 0.38);
    const start = role === "cta" ? Math.max(0, end - Math.max(need, slot.duration)) : slot.start;
    return { text, role, start, duration: role === "cta" ? end - start : Math.min(end - start, need + 0.4) };
  });
}
export const fontOf = (c, px) => (FONTS[c.font] || (c.look === "elegant" ? FONTS.classic : FONTS.ui))[1].replace("1px", px + "px");
