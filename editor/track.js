/* Bám theo người và đặt vật vào khung: từ 17 điểm cơ thể ra vị trí đầu, mặt, tay, thân, chân. Hàm thuần. */
export const PERSON = ["head", "face", "hand", "body", "feet"];
const SPOT = { center: [0.5, 0.5], full: [0.5, 0.5], top: [0.5, 0.2], bottom: [0.5, 0.8], left: [0.25, 0.5], right: [0.75, 0.5], tl: [0.24, 0.2], tr: [0.76, 0.2], bl: [0.24, 0.8], br: [0.76, 0.8] };
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) }), clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), r4 = v => Math.round(v * 1e4) / 1e4;
/* k: 17 điểm {x, y, v} theo phần của khung; aspect: rộng chia cao. Trả về [x, y, cỡ], cỡ tính theo chiều cao khung. */
export function spotsOf(k, aspect) {
  const ok = i => k[i]?.v > 0.3, out = {}, d = (a, b) => Math.hypot((a.x - b.x) * aspect, a.y - b.y), face = [0, 1, 2, 3, 4].filter(ok);
  const shoulder = ok(5) && ok(6) ? mid(k[5], k[6]) : ok(5) ? k[5] : ok(6) ? k[6] : null, hip = ok(11) && ok(12) ? mid(k[11], k[12]) : null;
  let head = 0;
  if (face.length >= 3 || face.length === 2 && face.some(i => k[i].v > 0.5)) {
    const ear = [3, 4].filter(ok), eyes = [1, 2].filter(ok), at = (l, a) => l.reduce((s, i) => s + k[i][a], 0) / l.length, side = ear.length === 1 && eyes.length;
    const c = side ? { x: at(ear, "x") * 0.5 + at(eyes, "x") * 0.5, y: at(ear, "y") * 0.5 + at(eyes, "y") * 0.5 } : { x: face.reduce((s, i) => s + k[i].x, 0) / face.length, y: face.reduce((s, i) => s + k[i].y, 0) / face.length }, ears = ok(3) && ok(4) ? d(k[3], k[4]) * 1.55 : 0, neck = shoulder ? Math.max(0, shoulder.y - c.y) * 1.25 : 0;
    head = clamp(Math.max(ears, neck, 0.04), 0.04, 0.8);
    /* Đầu nghiêng: lấy độ nghiêng từ hai mắt hoặc hai tai khi thấy đủ cả hai bên. */
    const pair = ear.length === 2 ? [k[4], k[3]] : eyes.length === 2 ? [k[2], k[1]] : null, dx = pair ? (pair[1].x - pair[0].x) * aspect : 0, tilt = pair && Math.abs(dx) > head * 0.24 ? clamp(Math.atan((pair[1].y - pair[0].y) / dx), -0.6, 0.6) : 0;
    out.face = [c.x, c.y, head, tilt];
    out.head = [c.x + Math.sin(tilt) * head * 0.62 / aspect, c.y - Math.cos(tilt) * head * 0.62, head, tilt];
  }
  if (shoulder) {
    const wide = ok(5) && ok(6) ? d(k[5], k[6]) : head * 1.6, tall = hip ? Math.max(0.1, (hip.y - shoulder.y) * 3.1) : Math.max(head * 5.5, wide * 2.6);
    out.body = [hip ? (shoulder.x + hip.x) / 2 : shoulder.x, hip ? (shoulder.y + hip.y) / 2 : Math.min(0.95, shoulder.y + head * 1.1), clamp(tall, 0.15, 2)];
    head ||= wide * 0.6;
  }
  const hand = [9, 10].filter(ok).sort((a, b) => k[b].v - k[a].v || k[a].y - k[b].y)[0];
  if (hand && (face.length > 2 || shoulder) && k[hand].v > 0.4) { const elbow = k[hand - 2], w = k[hand], reach = elbow?.v > 0.3 ? 0.28 : 0; out.hand = [w.x + (w.x - (elbow?.x ?? w.x)) * reach, w.y + (w.y - (elbow?.y ?? w.y)) * reach, clamp(head || 0.15, 0.05, 0.8), hand]; }
  const feet = [15, 16].filter(ok); if (feet.length) out.feet = [feet.reduce((s, i) => s + k[i].x, 0) / feet.length, feet.reduce((s, i) => s + k[i].y, 0) / feet.length + 0.02, clamp(head || 0.12, 0.05, 0.8)];
  return out;
}
/* list: kết quả spotsOf theo nhịp dt giây. Lấp chỗ mất dấu, làm mượt. Trả về null khi không thấy người đủ lâu. */
export function makeTrack(list, anchor, dt, cuts = []) {
  const seen = list.map(s => s?.[anchor] || (anchor === "feet" && s?.body ? [s.body[0], Math.min(0.97, s.body[1] + s.body[2] * 0.42), s.body[2] / 7] : null)), n = seen.filter(Boolean).length;
  if (n < Math.max(1, list.length * 0.2)) return null;
  const full = seen.map((v, i) => { if (v) return v; let a = i, b = i; while (a >= 0 && !seen[a]) a--; while (b < seen.length && !seen[b]) b++; if (a < 0) return seen[b]; if (b >= seen.length) return seen[a]; const q = (i - a) / (b - a); return [0, 1, 2, 3].map(k => (seen[a][k] || 0) + ((seen[b][k] || 0) - (seen[a][k] || 0)) * q); }).map(v => [v[0], v[1], v[2], ["head", "face"].includes(anchor) ? v[3] || 0 : 0]);
  /* Mỗi cảnh một nhóm riêng: không làm mượt vắt qua nhát cắt, để vật sang cảnh mới là đúng chỗ ngay. */
  const shot = list.map((_, i) => cuts.filter(t => i * dt >= t - 1e-6).length), same = (i, j) => shot[Math.max(0, Math.min(shot.length - 1, j))] === shot[i] ? Math.max(0, Math.min(shot.length - 1, j)) : i;
  /* Loại điểm nhảy vọt một nhịp rồi mới làm mượt, để vật không giật. */
  const med = (i, k) => { const l = [full[same(i, i - 1)][k], full[i][k], full[same(i, i + 1)][k]].sort((a, b) => a - b); return l[1]; }, calm = full.map((_, i) => [0, 1, 2, 3].map(k => med(i, k)));
  const wide = Math.max(1, 0.16 / dt), size = Math.max(1, 0.6 / dt), soft = (i, k, s) => { let a = 0, b = 0; const R = Math.ceil(s * 2.5); for (let j = Math.max(0, i - R); j <= Math.min(calm.length - 1, i + R); j++) { if (shot[j] !== shot[i]) continue; const g = Math.exp(-0.5 * ((j - i) / s) ** 2); a += g * calm[j][k]; b += g; } return a / b; };
  return { dt, ...(cuts.length && { cuts: cuts.map(r4) }), hit: r4(n / list.length), p: calm.map((_, i) => [r4(soft(i, 0, wide)), r4(soft(i, 1, wide)), r4(soft(i, 2, size)), ...(full.some(v => v[3]) ? [r4(soft(i, 3, wide * 1.5))] : [])]) };
}
export function trackAt(track, u) {
  const x = clamp(u / track.dt, 0, track.p.length - 1), i = Math.min(track.p.length - 1, Math.floor(x)), j = Math.min(track.p.length - 1, i + 1), cut = track.cuts?.find(t => t > i * track.dt + 1e-6 && t <= j * track.dt + 1e-6), f = cut === undefined ? x - i : u >= cut ? 1 : 0;
  return track.p[i].map((v, k) => v + (track.p[j][k] - v) * f);
}
/* Vị trí tại giây u của đoạn: {x, y} theo phần khung, near: cỡ người để vật to nhỏ theo người. */
export function placeAt(s, u) {
  const [x, y, near, tilt = 0] = s.track ? trackAt(s.track, u) : [...(s.at || SPOT[s.anchor] || SPOT.center), 0];
  return { x: x + (s.dx || 0), y: y + (s.dy || 0), near, tilt };
}
/* Chỗ trống để đặt chữ khi người dùng không nói rõ: tránh đầu và thân người. */
export function freeSpot(spots) {
  const seen = spots.filter(s => s?.face);
  if (!seen.length) return "center";
  const x = seen.reduce((a, s) => a + s.face[0], 0) / seen.length, y = seen.reduce((a, s) => a + s.face[1], 0) / seen.length, h = seen.reduce((a, s) => a + s.face[2], 0) / seen.length;
  return y - h > 0.3 ? "top" : "bottom";
}
/* Chữ nằm sau người: đặt ngang đỉnh đầu để người che một phần mà vẫn đọc được. */
export function behindSpot(spots) {
  const seen = spots.filter(s => s?.face), mean = i => seen.reduce((a, s) => a + s.face[i], 0) / seen.length;
  return seen.length ? [0.5, r4(clamp(mean(1) - mean(2) * 0.52, 0.13, 0.7))] : null;
}
/* Khói, lửa sau lưng: bốc lên từ sau hông và rộng hơn vai, không bị thân người che hết. */
export function backSpot(spots) {
  const seen = spots.filter(s => s?.body), mean = i => seen.reduce((a, s) => a + s.body[i], 0) / seen.length;
  return seen.length ? [r4(clamp(mean(0), 0.1, 0.9)), r4(clamp(mean(1) + mean(2) * 0.16, 0.5, 0.98))] : null;
}
/* Dấu của các cảnh nằm dưới đoạn; đổi cảnh thì dấu đổi và cần bám lại. */
export const underSign = (clips, start, end) => clips.filter(c => c.start < end - 0.01 && c.start + c.duration > start + 0.01).sort((a, b) => a.start - b.start).map(c => [c.fileId, (c.sourceIn || 0).toFixed(1), (c.start - start).toFixed(1), c.duration.toFixed(1), c.speed || 1, c.ramp?.type || "", c.fit || "", c.stab?.level || ""].join(":")).join("|");
