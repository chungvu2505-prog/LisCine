/* Phong cách cắt dùng lại được: phong cách có sẵn trong cuts.js, và phong cách học từ video mẫu của người dùng. Hàm thuần. */
import { STYLES } from "./story.js";
import { CUT_STYLES, cutStyle } from "./cuts.js";
const KEY = "liscine-recipes", clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), num = (v, lo, hi, d) => Number.isFinite(Number(v)) && v !== null && v !== "" ? clamp(Number(v), lo, hi) : d, str = (v, n) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "";
const SOFT = ["dissolve", "flash", "slide", "zoom", "black"], WANT = ["face", "gaze", "action", "beauty", "detail", "calm"], MOOD = ["cinematic", "energetic", "happy", "chill"], VALUES = ["temp", "tint", "contrast", "highlights", "shadows", "whites", "blacks", "saturation"];
/* Tệp nhập từ ngoài chỉ được giữ những trường hợp lệ, số nằm trong khoảng cho phép. */
export function cleanRecipe(r) {
  if (!r || typeof r !== "object" || !str(r.name, 60)) return null;
  const type = Object.hasOwn(STYLES, r.type) ? r.type : "marketing", base = STYLES[type], lo = num(r.shot?.[0], 0.3, 8, base.min), hi = num(r.shot?.[1], 0.4, 12, base.max), three = l => Array.isArray(l) && l.length === 3 && l.every(Number.isFinite), s = r.look?.stats;
  return {
    id: str(r.id, 40).replace(/[^\w-]/g, "") || "r" + Math.random().toString(36).slice(2, 9), name: str(r.name, 60), type, seconds: num(r.seconds, 5, 90, base.target), shot: [Math.min(lo, hi), Math.max(lo, hi, lo * 1.1)],
    arc: Array.isArray(r.arc) && r.arc.length > 3 ? r.arc.slice(0, 40).map(v => num(v, 0, 1, 0.5)) : base.arc, soft: (Array.isArray(r.soft) ? r.soft : []).filter(x => SOFT.includes(x)).slice(0, 5),
    ...Object.fromEntries(["rate", "vfx", "ramp", "sfx"].map(k => [k, Math.round(num(r[k], 0, 100, base[k]))])), mood: MOOD.includes(r.mood) ? r.mood : base.mood, bpm: Math.round(num(r.bpm, 50, 180, 92)), ...(Object.hasOwn(STYLES, r.text ?? "") && { text: r.text }),
    ...(cutStyle(r.cut) && { cut: r.cut }), summary: str(r.summary, 200), source: str(r.source, 240), shots: str(r.shots, 200), lines: (Array.isArray(r.lines) ? r.lines : []).map(x => str(x, 80)).filter(Boolean).slice(0, 6), roles: base.roles.map((d, i) => str(r.roles?.[i], 40) || d),
    want: base.roles.map((_, i) => Object.fromEntries(WANT.flatMap(k => { const v = num(r.want?.[i]?.[k], -1, 1, 0); return v ? [[k, v]] : []; }))),
    color: Object.fromEntries(VALUES.flatMap(k => { const v = num(r.color?.[k], -60, 60, 0); return v ? [[k, v]] : []; })), wheels: Object.fromEntries(["shadows", "mid", "high"].flatMap(k => three(r.wheels?.[k]) ? [[k, r.wheels[k].map(v => clamp(v, -0.5, 0.5))]] : [])),
    ...(three(s?.mean) && three(s?.std) && { look: { name: str(r.look.name, 80), stats: { mean: [clamp(s.mean[0], 0, 100), clamp(s.mean[1], -90, 90), clamp(s.mean[2], -90, 90)], std: s.std.map(v => clamp(v, 0, 60)) } } })
  };
}
export const readMine = () => { try { return (JSON.parse(localStorage.getItem(KEY)) || []).map(cleanRecipe).filter(Boolean); } catch { return []; } };
export function writeMine(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40))); return true; } catch { return false; } }
export const allRecipes = () => [...CUT_STYLES, ...readMine()];
export const findRecipe = id => id ? allRecipes().find(r => r.id === id) || null : null;
/* Biến một video mẫu đã học thành công thức dùng lại được cho tư liệu khác. */
export function recipeFromSample(learned, { name, type, look = null }) {
  const scenes = learned.scenes, d = scenes.map(s => s.duration).sort((a, b) => a - b), at = p => d[Math.round((d.length - 1) * p)], soft = scenes.slice(1).map(s => s.transition).filter(t => SOFT.includes(t)), rank = [...new Set(soft)].sort((a, b) => soft.filter(x => x === b).length - soft.filter(x => x === a).length);
  /* Cảnh càng ngắn và càng nhiều chuyển động thì chỗ đó càng căng. */
  const heat = s => clamp(0.6 * (1 - (s.duration - d[0]) / Math.max(0.01, d.at(-1) - d[0])) + 0.4 * (s.motion ?? 0.5), 0, 1), arc = Array.from({ length: 12 }, (_, i) => heat(scenes.findLast(s => s.start <= i / 11 * learned.duration + 1e-6) || scenes[0]));
  const bent = scenes.filter(s => s.ramp && !["none", "off"].includes(s.ramp)).length / scenes.length, fx = scenes.filter(s => s.fx && s.fx !== "none").length / scenes.length, avg = learned.duration / scenes.length, sure = learned.beat?.confidence > 0.12 && learned.beat.bpm;
  return cleanRecipe({ id: "m" + Date.now().toString(36), name, type, seconds: learned.duration, shot: [at(0.1), at(0.9)], arc, soft: rank, rate: Math.min(100, soft.length / Math.max(1, scenes.length - 1) * 100), vfx: 25 + fx * 50, ramp: bent * 130, sfx: STYLES[type].sfx, mood: avg > 3 ? "cinematic" : avg < 1.3 ? "energetic" : "chill", bpm: sure || (avg > 2 ? 84 : 108), look, cut: avg < 1.2 ? "hook" : avg > 2.6 ? "breath" : "action",
    summary: `${scenes.length} cảnh, trung bình ${avg.toFixed(1)} giây${soft.length ? "" : ", chỉ cắt thẳng"}.`, source: "Video mẫu " + learned.name });
}
/* Loại cảnh công thức cần mà tư liệu không có. */
export function missingShots(recipe, files) {
  const all = files.flatMap(f => f.moments.filter(m => !m.bad)), has = { face: m => (m.face?.v || 0) >= 0.45, gaze: m => m.kind === "gaze", action: m => m.kind === "action", beauty: m => m.kind === "beauty", detail: m => (m.face?.v || 0) < 0.45 }, name = { face: "cảnh có người", gaze: "ánh mắt nhìn ống kính", action: "tay đang làm", beauty: "cận sản phẩm nổi bật", detail: "cận chi tiết" };
  return Object.keys(has).filter(k => recipe.want.some(w => (w[k] || 0) >= 0.35) && !all.some(has[k])).map(k => name[k]);
}
/* Từ ngữ dễ làm quảng cáo bị từ chối hoặc bị coi là sai sự thật. */
const RISKY = ["đổi vận", "đổi đời", "chữa bệnh", "trị bệnh", "chữa khỏi", "trừ tà", "xua đuổi tà", "hết xui", "cam kết", "100%", "chắc chắn", "chiêu tài", "hút tài lộc", "mang lại tài lộc", "số 1", "tốt nhất"];
export const riskyWords = text => { const t = text.normalize("NFC").toLocaleLowerCase("vi"); return RISKY.filter(w => t.includes(w)); };
