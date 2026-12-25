/* Tốc độ tự động cho từng cảnh: nhìn chuyển động, nét mặt, cú máy rồi quyết định nhanh, chậm hay uốn cong. Hàm thuần. */
import { makeRamp, RAMPS } from "./ramp.js";
import { slowLimit } from "./director.js";
import { slowRate } from "./slowmo.js";

export const SPEEDS = { auto: "Tự động nhanh, chậm", none: "Giữ tốc độ gốc", fast: "Nhanh đều 1,5×", slow: "Slow motion cả phim", ...Object.fromEntries(Object.entries(RAMPS).filter(([k]) => !["none", "slow", "custom"].includes(k)).map(([k, v]) => [k, "Uốn cong: " + v[0].toLowerCase()])) };
const lift = (ramp, floor) => ({ type: ramp.type, points: ramp.points.map(x => Math.round(Math.max(floor, x) * 100) / 100) });
/* v: kết quả look() của đoạn đang dùng. room: file còn dài gấp mấy lần cảnh. heard: tiếng gốc của cảnh đang bật. */
export function paceOf(v, { duration, fps = 0, room = 1, heard = false, amount = 60, energetic = true }) {
  if (heard) return { ramp: null, speed: 1, why: "đang dùng tiếng gốc nên giữ nguyên tốc độ" };
  const floor = slowLimit(fps), strong = 35 + amount * 0.65, peak = v?.peak;
  if (!v || !amount) return { ramp: null, speed: 1, why: "giữ nguyên" };
  if (peak && v.motion > 0.35 && duration > 0.9) return { ramp: lift(makeRamp(energetic ? "hero" : "bullet", strong), floor), speed: 1, focus: peak.t, why: "có đỉnh hành động: lướt nhanh, chậm lại đúng khoảnh khắc đó" };
  if (v.moving && v.lands && room > 1.4 && duration > 0.9) return { ramp: lift(makeRamp("in", strong * 0.7), floor), speed: 1, why: "cú máy dài: đi nhanh rồi chậm lại ở đích" };
  if (v.face > 0.4 || v.gaze > 0.2) { const speed = Math.max(floor, 0.8); return { ramp: null, speed, why: speed < 1 ? "nét mặt: chậm nhẹ để người xem kịp cảm" : "nét mặt: giữ nguyên vì file quay ít khung mỗi giây" }; }
  if (v.motion < 0.22 && room > 1.3) return { ramp: null, speed: 1.35, why: "cảnh ít chuyển động: tua nhanh nhẹ cho đỡ lê thê" };
  if (v.motion > 0.6) { const speed = Math.max(floor, 0.7); return { ramp: null, speed, why: speed < 1 ? "chuyển động mạnh: làm chậm cho rõ" : "giữ nguyên vì file quay ít khung mỗi giây" }; }
  return { ramp: null, speed: 1, why: "nhịp đang vừa, giữ nguyên" };
}
/* Lựa chọn của người dùng → tốc độ cho một cảnh. */
export function speedFor(mode, v, o) {
  if (mode === "auto") return paceOf(v, o);
  if (mode === "fast" || mode === "slow") return { ramp: null, speed: mode === "fast" ? 1.5 : slowRate(o.fps), why: SPEEDS[mode].toLowerCase() };
  return RAMPS[mode]?.[1] ? { ramp: makeRamp(mode, 35 + (o.amount ?? 60) * 0.65), speed: 1, focus: v?.peak?.t, why: SPEEDS[mode].toLowerCase() } : { ramp: null, speed: 1, why: "tốc độ gốc" };
}
