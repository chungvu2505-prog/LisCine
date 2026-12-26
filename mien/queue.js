/* Phần tính toán của hàng chờ duyệt: hàm thuần, kiểm tra được mà không cần Buffer. */
export const SERVICE = { tiktok: "TikTok", youtube: "YouTube Shorts", facebook: "Facebook Reels", instagram: "Instagram Reels" };
export const STATUS = { review: "Chờ bạn duyệt", changes: "Claude đang sửa theo ý bạn", sending: "Đang gửi sang Buffer", waiting: "Đã duyệt, chờ Claude chuyển file", scheduled: "Đã hẹn giờ đăng", check: "Cần kiểm tra trong Buffer", dropped: "Đã bỏ" };
const two = n => String(n).padStart(2, "0");
/* Giờ địa phương kèm múi giờ, đúng dạng Buffer nhận. */
export function isoLocal(d) {
  const z = -d.getTimezoneOffset(), a = Math.abs(z);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:00${z < 0 ? "-" : "+"}${two(Math.floor(a / 60))}:${two(a % 60)}`;
}
export const inputLocal = d => isoLocal(d).slice(0, 16);
/* Gợi ý 20:30 tối gần nhất chưa có clip nào hẹn, cách bây giờ ít nhất một giờ. */
export function suggest(now, taken = []) {
  const d = new Date(now); d.setHours(20, 30, 0, 0);
  for (let i = 0; i < 60; i++) { if (d - now >= 36e5 && !taken.some(t => new Date(t).toDateString() === d.toDateString())) break; d.setDate(d.getDate() + 1); }
  return d;
}
export const serviceOf = c => String(c?.service || c?.type || "").toLowerCase();
export function readChannels(payload) {
  const l = Array.isArray(payload) ? payload : payload?.channels || payload?.edges?.map(e => e.node) || [];
  return l.map(c => ({ id: String(c.id || c.channelId || ""), service: serviceOf(c), name: String(c.displayName || c.name || c.descriptor || SERVICE[serviceOf(c)] || "Kênh"), off: !!(c.isDisconnected || c.isLocked) })).filter(c => c.id);
}
/* Lệnh hẹn đăng một kênh. ok: đúng những gì người dùng vừa bấm duyệt. */
export function postArgs(channel, ok, bufferId) {
  const s = channel.service, remind = !!ok.remind && s === "tiktok";
  const metadata = s === "tiktok" ? { tiktok: { isBrandOrganic: !!ok.promo } } : s === "youtube" ? { youtube: { type: "short", title: (ok.ytTitle || ok.text.split("\n")[0]).slice(0, 100), categoryId: "22", madeForKids: false } } : s === "facebook" ? { facebook: { type: "reel" } } : s === "instagram" ? { instagram: { type: "reel", shouldShareToFeed: true } } : undefined;
  return { channelId: channel.id, text: ok.text, assets: [{ video: { id: bufferId } }], mode: "customScheduled", dueAt: ok.dueAt, schedulingType: remind ? "notification" : "automatic", ...(metadata && { metadata }) };
}
export const idIn = p => { const x = p?.post || p?.asset || p; const v = x?.id || x?.postId || x?.assetId; return typeof v === "string" ? v : ""; };
/* Vì sao chưa duyệt được; rỗng là được. */
export function blocked({ text, dueAt, channels }, now) {
  if (!text.trim()) return "Caption đang trống.";
  if (!channels.length) return "Chọn ít nhất một kênh.";
  if (!(new Date(dueAt) - now > 5 * 6e4)) return "Giờ đăng phải sau lúc này ít nhất 5 phút.";
  return "";
}
/* Số liệu Buffer trả về có thể khác nhau tùy kênh: chỉ giữ thứ là số. */
const NAMES = { postCount: "Bài đã đăng", views: "Lượt xem", impressions: "Lượt hiển thị", reach: "Người tiếp cận", reactions: "Lượt thích", likes: "Lượt thích", comments: "Bình luận", shares: "Chia sẻ", saves: "Lượt lưu", engagementRate: "Tỉ lệ tương tác", clicks: "Lượt bấm" };
export function readMetrics(m) {
  const l = Array.isArray(m) ? m.map(x => [x.name || x.type || x.metric || x.key, x.value ?? x.total ?? x.sum, x.unit]) : Object.entries(m || {}).map(([k, v]) => [k, v?.value ?? v]);
  return l.filter(([k, v]) => k && Number.isFinite(v)).map(([k, v, u]) => { const key = String(k).replace(/[_ ]+(\w)/g, (_, c) => c.toUpperCase()); return { key, name: NAMES[key] || NAMES[key[0].toLowerCase() + key.slice(1)] || String(k), value: v, unit: u === "percentage" ? "%" : "" }; });
}
/* Clip trong kế hoạch của Claude thành một việc quay ở màn hình Hôm nay. */
export function jobFrom(plan, i, clip, base) {
  const s = clip.script || {}, long = clip.seconds >= 28, most = long ? 4 : 3, lines = Array.isArray(s.lines) ? s.lines.map(String).slice(0, most) : [], guide = {};
  while (lines.length < most) lines.push("");
  for (const [k, g] of Object.entries(clip.guide || {})) if (g?.how) guide[k] = { how: String(g.how), sec: String(g.sec || "") };
  return { ...base, id: `plan-${plan.id}-${i}`, title: String(clip.title || "Clip mới"), theme: "", seconds: long ? 30 : 20, guide, script: { hook: String(s.hook || clip.title || ""), lines, cta: String(s.cta || ""), caption: String(s.caption || ""), tags: (Array.isArray(s.tags) ? s.tags : []).map(String).slice(0, 8) } };
}
