/* Slow motion điện ảnh: tính chuyện làm chậm ngay từ lúc chọn cảnh, không đợi dựng xong mới kéo chậm.
   Mỗi file được "kéo giãn" thành thời gian trên phim: quay 60 hình mỗi giây, chiếu chậm một nửa thì 2 giây quay thành 4 giây phim,
   rung tay và tốc độ lia cũng giảm một nửa. Mọi bước chấm điểm, chọn đoạn, đặt nhát cắt sau đó làm trên thời gian phim. Hàm thuần. */
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)), r2 = v => Math.round(v * 100) / 100;
/* Chậm tới đâu thì hình vẫn đủ khung: 60 → 0,5×, 120 → 0,3×; quay 24–30 hình mỗi giây thì chỉ chậm vừa, kẻo giật. */
export const slowRate = fps => fps >= 48 ? clamp(30 / fps, 0.3, 0.6) : 0.7;
/* Thể loại vốn hợp quay chậm: để tốc độ "Tự động" thì máy tự dùng slow motion khi file quay đủ hình. */
export const SLOW_GENRES = new Set(["zen", "luxury"]);
/* Thể loại mà nhân vật chính là món đồ: vật nằm riêng trên nền mờ, vật đang được nâng trên tay là hình đắt. */
export const OBJECT_GENRES = new Set(["zen", "luxury", "food", "review", "demo"]);
export function stretch(file, rate) {
  if (!(rate > 0) || rate === 1) return file;
  const moments = file.moments.map(m => {
    const { bad, ...x } = m, out = { ...x, t: m.t / rate };
    for (const k of ["vx", "vy", "jit", "go"]) if (m[k] !== undefined) out[k] = r2(m[k] * rate);
    out.motion = m.motion * (0.35 + 0.65 * rate);
    if (m.steady !== undefined) out.steady = r2(1 / (1 + (1 / Math.max(0.02, m.steady) - 1) * rate ** 1.8));
    if (m.cam === "shake" && out.steady > 0.3) out.cam = "hand";
    if (m.cam === "whip") out.cam = Math.abs(m.vx || 0) >= Math.abs(m.vy || 0) ? (m.vx > 0 ? "left" : "right") : m.vy > 0 ? "up" : "down";
    /* Rung tới mức chiếu chậm lại vẫn còn thấy thì mới bỏ. */
    if (bad && !(["rung máy", "đầu cuối thừa"].includes(bad) && (out.steady ?? 0) > 0.3)) out.bad = bad;
    return out;
  });
  return { ...file, duration: file.duration / rate, moments, ...(file.marks && { marks: file.marks.map(p => ({ ...p, from: p.from / rate, to: p.to / rate })) }) };
}
/* Đồ vật là nhân vật: chỗ nét gom vào một vật, nền mờ, và có bàn tay nâng thì cảm xúc cao hơn khay hàng bày kín khung. holds: [{t, hand}] */
export function subject(file, holds = []) {
  /* Quay cận thì máy chỉ nhận ra tay ở vài khung; thấy hai lần trở lên là cả clip đang quay món đồ trên tay. */
  const seen = holds.filter(h => h.hand).length, held = seen >= Math.min(2, holds.length) && seen > 0;
  /* Thấy rõ bàn tay nhiều khung liền nhau là tay đang mở, món đồ phơi trọn; lúc thấy lúc không là ngón tay đang che hoặc đang xoay. */
  const show = t => { const l = holds.filter(h => Math.abs(h.t - t) <= 2.1); return l.length ? l.filter(h => h.hand).length / l.length : 0; };
  return { ...file, moments: file.moments.map(m => {
    const hold = held ? r2(0.4 + 0.6 * show(m.t)) : 0, focus = clamp((0.62 - (m.spread ?? 0.5)) / 0.35);
    return { ...m, ...(hold && { hold }), ...(m.feel === undefined && { feel: r2(clamp(0.55 * m.score + 0.32 * focus + 0.3 * hold)) }) };
  }) };
}
/* Phim đồ vật ngắn, quay chậm: mở bằng khung thấy không gian, để dành cảnh trên tay cho cao trào (55 đến 85% phim), khép bằng một hình lặng; cảnh chậm quá 3,2 giây thì món đồ bắt đầu trôi khỏi khung.
   plan: [{start, duration, see}]. Trả về điểm cộng 0–0,24. */
export function arcOf(plan) {
  if (plan.length < 4) return 0;
  const end = plan.at(-1).start + plan.at(-1).duration, first = plan[0].see, last = plan.at(-1).see, held = plan.filter(s => s.see?.hold > 0.3), peak = held.length ? Math.max(...held.map(s => { const p = (s.start + s.duration / 2) / end; return p > 0.5 && p < 0.86 ? s.see.hold * clamp(s.duration / 3) : 0; })) : 0.5;
  return 0.06 * (first && first.size >= 2 && !first.hold ? 1 : 0) + 0.1 * peak + (last ? clamp(plan.at(-1).duration / 3) * (0.05 * clamp(1 - last.motion) + 0.03 * (last.size >= 2 ? 1 : 0)) : 0) - 0.07 * plan.reduce((n, s) => n + Math.max(0, s.duration - 3.2), 0);
}
/* Phim chậm mở từ bóng tối và tắt dần về bóng tối. d: độ dài cảnh; first, last: cảnh đầu, cảnh cuối. Trả về keyframe độ mờ. */
export function fadeKeys(d, first, last) {
  const a = Math.min(0.9, d * 0.35), b = Math.min(0.9, d * 0.35), k = [...(first ? [{ t: 0, alpha: 0 }, { t: a, alpha: 1 }] : [{ t: 0, alpha: 1 }]), ...(last ? [{ t: d - b, alpha: 1 }, { t: d, alpha: 0 }] : [])];
  return first || last ? k.map(x => ({ t: Math.round(x.t * 1000) / 1000, zoom: 1, x: 0, y: 0, rot: 0, alpha: x.alpha })) : null;
}
