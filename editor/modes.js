/* Ba chế độ dựng: clip ngắn, điện ảnh, YouTube dài. Mỗi chế độ là một bộ mặc định; người dùng vẫn đổi được từng mục. Hàm thuần. */
const beat = (name, idea, share, energy, want) => ({ name, idea, share, energy, want });
export const MODES = {
  short: { name: "Clip ngắn Viral", note: "TikTok, Reels, Shorts", group: "short", aspect: "9:16", aspects: ["9:16"], fps: "30", mbps: 9, limit: [8, 10], lufs: -14, range: [-15.5, -12.5], peak: -1, length: "15", type: "short", shot: [1, 2.5] },
  cinema: { name: "Điện ảnh", note: "Phim ngắn, TVC", group: "pro", aspect: "16:9", aspects: ["16:9", "2.39:1"], fps: "24", mbps: 16, limit: [12, 20], lufs: -17, range: [-18, -16], peak: -1, length: "", type: "film", shot: [3, 6] },
  long: { name: "YouTube dài", note: "Review, thương hiệu", group: "pro", aspect: "16:9", aspects: ["16:9"], fps: "30", mbps: 12, limit: [10, 15], lufs: -15, range: [-16, -14], peak: -1, length: "", type: "review", shot: [2.5, 5], beats: [
    beat("Intro", "Vào thẳng người hoặc sản phẩm, nói ngay video này về gì", 0.12, 0.7, { face: 0.35, beauty: 0.3, gaze: 0.2 }), beat("Bối cảnh", "Nơi chốn, câu chuyện ngắn", 0.2, 0.4, { wide: 0.35, move: 0.15 }), beat("Thân bài", "Từng ý một, xen hình minh họa", 0.34, 0.5, { detail: 0.3, action: 0.25 }), beat("Điểm đáng nhớ", "Hình thuyết phục nhất", 0.22, 0.75, { beauty: 0.35, action: 0.2, face: 0.1 }), beat("Kêu gọi", "Một việc người xem nên làm tiếp", 0.12, 0.3, { face: 0.3, calm: 0.2 })] }
};
export const modeOf = id => Object.hasOwn(MODES, id || "") ? MODES[id] : null;
/* Tốc độ bit ở 1080p theo chế độ, đổi theo cỡ khung, số khung và bộ mã hóa rồi giữ trong khoảng của chế độ. */
export function modeBits(mode, { width, height, fps, codecShare = 1, quality = 1 }) {
  const area = (width * height / 2073600) ** 0.8, at = Math.max(mode.limit[0], Math.min(mode.limit[1], mode.mbps * quality * (fps / Number(mode.fps)) ** 0.6));
  return Math.round(at * area * codecShare * 10) * 1e5;
}
/* Bốn chặng của clip ngắn. Bản 15 giây: 2,2 | 8,3 | 2,5 | 2 giây; bản dài hơn thì hook và kết giữ ngắn, phần giữa nhiều cảnh hơn. */
export const VIRAL = [
  beat("Hook", "Hình đắt nhất, sáng rõ ngay khung đầu", 0.15, 0.95, { action: 0.35, face: 0.3, beauty: 0.35, gaze: 0.2 }),
  beat("Khám phá", "Đổi góc nhìn liên tục, mỗi hình một điều mới", 0.55, 0.55, { detail: 0.25, wide: 0.12, action: 0.15, face: 0.1 }),
  beat("Điểm nhấn", "Cảnh đắt thứ hai rơi đúng phách mạnh", 0.17, 1, { beauty: 0.4, action: 0.3, face: 0.15 }),
  beat("Kết", "Tên thương hiệu và một lời kêu gọi, hoặc nối lại đầu clip", 0.13, 0.35, { calm: 0.25, beauty: 0.2 })
];
export function viralSlots(target, pace = 1) {
  const hook = Math.min(2.2, target * 0.15), end = Math.min(2.6, Math.max(1.6, target * 0.13)), peak = Math.min(5, target * 0.17), rest = target - hook - end - peak, out = [];
  const lay = (k, total, one) => { const n = Math.max(1, Math.round(total / one)), raw = Array.from({ length: n }, (_, i) => n < 2 ? 1 : 1 + 0.16 * Math.sin(i * 1.9 + 0.7)), sum = raw.reduce((a, b) => a + b, 0); raw.forEach((w, i) => { const at = out.length ? out.at(-1).start + out.at(-1).duration : 0; out.push({ start: at, duration: total * w / sum, beat: k, role: VIRAL[k].name, energy: Math.min(1, VIRAL[k].energy + (n > 1 ? 0.12 * (i / (n - 1) - 0.5) : 0)), want: VIRAL[k].want, first: !i, last: i === n - 1 }); }); };
  lay(0, hook, 3); lay(1, rest, 1.7 * pace); lay(2, peak, 2.5); lay(3, end, 3);
  return out;
}
/* Chuyển cảnh nổi bật chỉ ở hai chỗ sang chặng: Hook → Khám phá, Khám phá → Điểm nhấn. */
export function viralTurns(plan, calm) {
  return plan.map((s, i) => i && s.role !== plan[i - 1].role ? s.role === VIRAL[1].name ? calm ? "light" : "whip" : s.role === VIRAL[2].name ? calm ? "dissolve" : "zoom" : "none" : "none");
}
