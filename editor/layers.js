/* Các lớp trên dòng thời gian: chữ, màu, hiệu ứng, hình, nhạc, tiếng động. Lớp màu và lớp hiệu ứng phủ lên mọi hình bên dưới, xếp chồng được. Hàm thuần. */
import { EFFECTS } from "./plan.js";
import { newGrade, suggested, zeroWheels } from "./color.js";

export const isAdjust = c => ["color", "fx", "scene"].includes(c.kind);
export const LAYERS = { text: ["Chữ", "text"], color: ["Màu", "palette"], fx: ["Hiệu ứng", "wand"], scene: ["3D & VFX", "cube"], video: ["Hình", "film"], over: ["Hình phủ", "film"], music: ["Nhạc", "note"], voice: ["Giọng đọc", "mic"], sfx: ["Tiếng động", "sound"] };
const RANK = { text: 0, color: 1, fx: 2, scene: 3, video: 4, audio: 5 };
/* Loại lớp theo cách người dùng nhìn: hình chính khác hình phủ, nhạc khác tiếng động. */
export const layerOf = (track, tracks) => track.kind === "audio" ? track.id === "s1" ? "sfx" : track.id === "o1" ? "voice" : "music" : track.kind === "video" ? track === tracks.find(t => t.kind === "video") ? "video" : "over" : track.kind;
/* Thứ tự từ trên xuống. Trong cùng một loại, lớp thêm sau nằm trên. */
export function stackOrder(tracks) {
  const at = t => tracks.indexOf(t);
  return [...tracks].sort((a, b) => RANK[a.kind] - RANK[b.kind] || (a.kind === "audio" ? (a.id === "s1") - (b.id === "s1") || (b.id === "o1") - (a.id === "o1") || at(a) - at(b) : at(b) - at(a)));
}
/* Lớp cùng loại đầu tiên còn trống trong khoảng thời gian cần đặt. */
export function roomFor(tracks, clips, kind, start, duration) {
  const end = start + duration;
  return tracks.find(t => t.kind === kind && !t.locked && !["s1", "o1"].includes(t.id) && clips.every(c => c.trackId !== t.id || c.start >= end - 1e-3 || c.start + c.duration <= start + 1e-3)) || null;
}

const { none, ...basic } = EFFECTS;
export const LAYER_FX = { ...basic, vignette: "Tối bốn góc", glow: "Tỏa sáng mơ", bars: "Viền đen điện ảnh", leak: "Vệt nắng", flicker: "Chớp sáng nhẹ", old: "Phim cũ", soft: "Nhòe mềm", dip: "Tối dần rồi sáng" };

/* Vị trí hình phủ: phần của khung, tính từ tâm. */
export const PLACES = { full: ["Kín khung", { zoom: 1, x: 0, y: 0 }], tr: ["Góc trên phải", { zoom: 0.36, x: 0.29, y: -0.29 }], tl: ["Góc trên trái", { zoom: 0.36, x: -0.29, y: -0.29 }], br: ["Góc dưới phải", { zoom: 0.36, x: 0.29, y: 0.29 }], bl: ["Góc dưới trái", { zoom: 0.36, x: -0.29, y: 0.29 }], left: ["Nửa trái", { zoom: 0.5, x: -0.25, y: 0 }], right: ["Nửa phải", { zoom: 0.5, x: 0.25, y: 0 }], top: ["Nửa trên", { zoom: 0.5, x: 0, y: -0.25 }], bottom: ["Nửa dưới", { zoom: 0.5, x: 0, y: 0.25 }], mid: ["Giữa, cỡ vừa", { zoom: 0.7, x: 0, y: 0 }] };
export const placeOf = c => { const p = { zoom: 1, x: 0, y: 0, ...c.pose }; return Object.keys(PLACES).find(k => Object.entries(PLACES[k][1]).every(([n, v]) => Math.abs(p[n] - v) < 0.005)) || ""; };

/* Tông màu dựng sẵn cho lớp màu, dùng cùng thang với thanh trượt ở mục Màu. */
export const TONES = {
  warm: ["Phim ấm", { temp: 14, contrast: 10, highlights: -14, blacks: 8, saturation: 4 }, { shadows: [-0.1, -0.12, 0], high: [0.16, 0.06, 0] }],
  cold: ["Phim lạnh", { temp: -16, contrast: 12, shadows: -6, saturation: -14 }, { shadows: [-0.14, -0.2, -0.03], mid: [-0.05, -0.05, 0] }],
  teal: ["Xanh ngọc và cam", { contrast: 14, saturation: 10, highlights: -8 }, { shadows: [-0.34, -0.14, -0.02], high: [0.28, 0.12, 0] }],
  retro: ["Hoài cổ", { temp: 18, tint: 4, contrast: -14, blacks: 26, whites: -14, saturation: -18 }, { shadows: [0.04, -0.12, 0.04], high: [0.14, 0.1, 0] }],
  clear: ["Trong trẻo", { exposure: 0.12, contrast: -6, shadows: 16, highlights: -10, saturation: 8, temp: -4 }, {}],
  dusk: ["Hoàng hôn", { temp: 30, tint: 8, contrast: 8, highlights: -18, saturation: 12 }, { mid: [0.12, 0.02, 0], shadows: [0.02, -0.16, 0] }],
  noir: ["Đen trắng", { contrast: 24, saturation: -100, blacks: -8 }, {}]
};
/* Màu của một lớp màu: tông dựng sẵn, hoặc chép từ mẫu (look) dựa trên màu thật của hình bên dưới (px). */
export function layerGrade({ tone = "", look = null, px = null, match = 75 }) {
  const g = { ...newGrade(null, look), px };
  if (look) g.match = g.aiMatch = match;
  if (TONES[tone]) { const [, v, w] = TONES[tone]; g.base = { v: { ...v }, wheels: structuredClone(w) }; g.v = suggested(g); g.wheels = { ...zeroWheels(), ...structuredClone(w) }; }
  return g;
}
/* Đổi tông theo mạch phim: mở lạnh, thân phim, cao trào ấm. Chỗ đổi màu trùng nhát cắt gần nhất. */
export function toneActs(cuts, length) {
  const near = p => cuts.length ? cuts.reduce((a, b) => Math.abs(b - p * length) < Math.abs(a - p * length) ? b : a) : p * length, a = near(0.3), b = near(0.68), marks = [...new Set([0, a, b, length])].sort((x, y) => x - y);
  return marks.slice(0, -1).map((start, i) => ({ start, duration: marks[i + 1] - start, tone: ["cold", "teal", "dusk"][i] })).filter(x => x.duration > 0.2);
}
/* Hiệu ứng cho bản dựng có sẵn: cảnh nhanh thì nhấn nhịp, cảnh tĩnh thì phóng chậm, chừa khoảng nghỉ. */
export function planFx(shots, { amount = 50, energetic = false, turn = 0, length = 0 } = {}) {
  if (!amount) return [];
  const out = [];
  shots.forEach((s, i) => {
    const m = s.motion ?? 0.4;
    if ((i + turn) % 3 === 2) return;
    const type = energetic && m > 0.5 && s.duration < 2 ? (i + turn) % 2 ? "pulse" : "rgb" : m < 0.35 && s.duration > 1 ? (i + turn) % 2 ? "out" : "zoom" : s.wow > 0.6 ? "glow" : "";
    if (type) out.push({ start: s.start, duration: s.duration, type, amount: type === "rgb" || type === "glow" ? Math.round(amount * 0.7) : amount });
  });
  const mood = energetic ? "" : ["vignette", "grain", "leak"][turn % 3];
  return { shots: out, whole: mood && length ? { start: 0, duration: length, type: mood, amount: Math.round(amount * 0.8) } : null };
}
