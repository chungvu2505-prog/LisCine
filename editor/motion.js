/* Keyframe: phóng, dời, xoay, độ mờ của một cảnh theo thời gian, nối bằng đường cong mềm. Hàm thuần. */
export const POSE = { zoom: 1, x: 0, y: 0, rot: 0, alpha: 1 };
export const LIMITS = { zoom: [0.2, 4], x: [-1, 1], y: [-1, 1], rot: [-180, 180], alpha: [0, 1] };
export const EASES = { flow: "Trôi liền mạch", ease: "Êm hai đầu", linear: "Đều" };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), PARTS = Object.keys(POSE), SAME = 0.05;
/* Đường cong bậc 5: vận tốc và gia tốc bằng 0 ở hai đầu nên không giật khi bắt đầu và kết thúc. */
export const smooth = q => { const x = clamp(q, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const into = (k, p) => p === "zoom" ? Math.log(Math.max(0.01, k.zoom ?? 1)) : k[p] ?? POSE[p], back = (v, p) => p === "zoom" ? Math.exp(v) : v;
/* Đường cong đi qua mọi keyframe, không vọt lố, đứng yên ở hai đầu (Fritsch–Carlson). */
function flow(keys, p, i, f) {
  const v = j => into(keys[j], p), slope = j => (v(j + 1) - v(j)) / Math.max(1e-6, keys[j + 1].t - keys[j].t);
  const tangent = j => { if (j <= 0 || j >= keys.length - 1) return 0; const a = slope(j - 1), b = slope(j); if (a * b <= 0) return 0; const h0 = keys[j].t - keys[j - 1].t, h1 = keys[j + 1].t - keys[j].t; return 3 * (h0 + h1) / ((2 * h1 + h0) / a + (h1 + 2 * h0) / b); };
  const h = keys[i + 1].t - keys[i].t, f2 = f * f, f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * v(i) + (f3 - 2 * f2 + f) * h * tangent(i) + (-2 * f3 + 3 * f2) * v(i + 1) + (f3 - f2) * h * tangent(i + 1);
}
export function poseAt(c, u) {
  const keys = c.keys;
  if (!keys?.length) return c.pose ? { ...POSE, ...c.pose } : POSE;
  if (u <= keys[0].t) return { ...POSE, ...keys[0] };
  if (u >= keys.at(-1).t) return { ...POSE, ...keys.at(-1) };
  let i = 0;
  while (u > keys[i + 1].t) i++;
  const f = (u - keys[i].t) / Math.max(1e-6, keys[i + 1].t - keys[i].t), out = {};
  for (const p of PARTS) { const a = into(keys[i], p), b = into(keys[i + 1], p); out[p] = back(c.ease === "linear" ? a + (b - a) * f : c.ease === "ease" ? a + (b - a) * smooth(f) : flow(keys, p, i, f), p); }
  out.alpha = clamp(out.alpha, 0, 1);
  return out;
}
const tidy = k => { const out = { t: Math.round(k.t * 1000) / 1000 }; for (const p of PARTS) out[p] = Math.round(clamp(Number(k[p] ?? POSE[p]), ...LIMITS[p]) * 1e4) / 1e4; return out; };
export const keyNear = (c, u, reach = SAME) => (c.keys || []).find(k => Math.abs(k.t - u) <= reach) || null;
/* Mọi hàm sửa đều trả về mảng mới để hoàn tác giữ đúng bản cũ. */
export function withKey(c, u, patch = {}) { const old = keyNear(c, u), k = tidy({ ...poseAt(c, old ? old.t : u), ...patch, t: old ? old.t : u }); return [...(c.keys || []).filter(x => x !== old), k].sort((a, b) => a.t - b.t); }
export const withoutKey = (c, u) => (c.keys || []).filter(k => k !== keyNear(c, u));
export const shiftKeys = (keys, by) => keys?.map(k => ({ ...k, t: Math.round((k.t + by) * 1000) / 1000 }));

/* Chuyển động dựng sẵn; d là độ dài cảnh. */
export const MOVES = {
  in: ["Đẩy vào chậm", d => [{ t: 0, zoom: 1 }, { t: d, zoom: 1.18 }]], out: ["Kéo ra chậm", d => [{ t: 0, zoom: 1.18 }, { t: d, zoom: 1 }]],
  left: ["Lia sang trái", d => [{ t: 0, zoom: 1.16, x: -0.065 }, { t: d, zoom: 1.16, x: 0.065 }]], right: ["Lia sang phải", d => [{ t: 0, zoom: 1.16, x: 0.065 }, { t: d, zoom: 1.16, x: -0.065 }]],
  up: ["Ngẩng lên", d => [{ t: 0, zoom: 1.16, y: -0.065 }, { t: d, zoom: 1.16, y: 0.065 }]], drift: ["Trôi nổi", d => [{ t: 0, zoom: 1.1, x: -0.02, y: 0.015, rot: -0.5 }, { t: d * 0.36, zoom: 1.13, x: 0.018, y: -0.012, rot: 0.4 }, { t: d * 0.7, zoom: 1.12, x: 0.008, y: 0.018, rot: -0.2 }, { t: d, zoom: 1.15, x: -0.02, y: -0.01, rot: 0.4 }]],
  focus: ["Nhấn vào giữa cảnh", d => [{ t: 0, zoom: 1.02 }, { t: d * 0.32, zoom: 1.04 }, { t: d * 0.62, zoom: 1.26 }, { t: d, zoom: 1.3 }]], appear: ["Hiện dần", d => [{ t: 0, zoom: 1.1, alpha: 0 }, { t: Math.min(1.1, d * 0.5), zoom: 1.03, alpha: 1 }, { t: d, zoom: 1, alpha: 1 }]]
};
export const makeMove = (id, d) => MOVES[id][1](d).map(tidy);
