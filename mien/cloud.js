/* Phòng làm việc chung với Claude: báo cáo, kế hoạch, duyệt bài và số liệu.
   Chỉ có khi trang mở trong Claude. Không bài nào được hẹn đăng nếu người dùng chưa bấm Duyệt ở đây. */
import { $, esc, toast } from "../editor/ui.js";
import { SERVICE, STATUS, blocked, idIn, inputLocal, isoLocal, postArgs, readChannels, readMetrics, suggest } from "./queue.js";
const BUFFER = "Buffer", ORG = "6b2eb3f21fe0fd79cf7e81e0", MB = 1048576;
let db = null, mcp = null, assets = null, downloads = null, host = null, posts = [], plans = [], reports = [], channels = null, channelError = "", numbers = null, open = "", sending = false, drafts = {};
export const cloud = { on: false, get waiting() { return posts.filter(p => p.status === "review").length + plans.filter(p => p.status === "review").length; }, get report() { return reports[0] || null; }, get plans() { return plans; } };
export const inClaude = () => typeof globalThis.claude?.use === "function";
const rows = s => s.docs.map(d => ({ ...d.data(), id: d.id })), num = v => Number(v).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
const when = v => { const d = new Date(v); return Number.isNaN(+d) ? "" : d.toLocaleString("vi-VN", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }); };
const why = e => ({ needs_reauth: "Buffer cần đăng nhập lại trong phần kết nối của Claude.", server_not_connected: "Claude chưa nối với Buffer trên tài khoản này.", consent_required: "Bạn chưa cho trang này dùng Buffer.", rate_limited: "Buffer đang bận, chờ một phút rồi thử lại." })[e?.code] || e?.message || "Buffer chưa trả lời.";
const put = (path, data) => db.doc(path).update(data);

/* api: { onChange, today } do app.js đưa vào */
export async function connect(api) {
  if (!inClaude()) return false;
  host = api;
  const got = name => Promise.race([globalThis.claude.use(name).catch(() => null), new Promise(r => setTimeout(() => r(null), 60000))]);
  [db, mcp, assets, downloads] = await Promise.all(["db", "mcp", "assets", "downloads"].map(got));
  if (!db) return false;
  cloud.on = true;
  const live = (name, set) => db.collection(name).onSnapshot(s => { set(rows(s)); host.onChange(name); }, () => toast("Chưa tải được dữ liệu chung. Mở lại trang giúp mình."));
  live("posts", l => { posts = l.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); });
  live("plans", l => { plans = l.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); });
  live("reports", l => { reports = l.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 14); });
  return true;
}
export const saveFile = async (blob, name) => { if (!downloads) return false; try { await downloads.save({ filename: name, data: blob }); } catch (e) { if (e?.code !== "declined") toast(e?.code === "host_unavailable" ? "App này chưa lưu được file. Mở trang bằng trình duyệt để lưu." : "Chưa lưu được, thử lại giúp mình."); } return true; };
/* Clip vừa dựng: cất lên trang rồi vào hàng chờ duyệt. */
export async function queueFilm({ file, ext, title, text, job }) {
  if (!assets) throw new Error("Trang này chưa cất được video. Hãy mở trong Claude.");
  if (file.size > 32 * MB) throw new Error("Clip nặng quá 32 MB. Dựng ngắn lại rồi thử.");
  const a = await assets.upload(new File([file], `clip.${ext}`, { type: file.type.split(";")[0] })), id = `clip-${Date.now()}`;
  await db.doc("posts/" + id).set({ title, text, ytTitle: title.slice(0, 100), asset: a.id, size: file.size, status: "review", by: "app", job, createdAt: Date.now() });
  open = id;
}
export const saveStats = j => cloud.on && db.doc("stats/" + j.id).set({ title: j.title, hook: j.hook, posted: j.posted || 0, ...j.stats, updatedAt: Date.now() }).catch(() => {});

/* ---------- Buffer ---------- */
async function call(tool, input) { const r = await mcp.callTool(BUFFER, tool, { organizationId: ORG, ...input }); return r.payload; }
export async function loadChannels(force) {
  if (channels && !force) return;
  channelError = "";
  if (!mcp) { channels = []; channelError = "Trang chưa dùng được Buffer ở đây."; return; }
  try { channels = readChannels(await call("list_channels", {})); } catch (e) { channels = []; channelError = why(e); }
}
async function loadNumbers() {
  numbers = { busy: true };
  await loadChannels(true);
  if (channelError) { numbers = { error: channelError }; return; }
  if (!channels.length) { numbers = { none: true }; return; }
  const end = new Date(), start = new Date(end - 30 * 864e5);
  try {
    const [sum, list] = await Promise.all([call("get_aggregated_post_metrics", { startDateTime: isoLocal(start), endDateTime: isoLocal(end) }), call("list_posts", { status: ["sent"], includeMetrics: true, first: 20, sort: [{ field: "dueAt", direction: "desc" }] })]);
    numbers = { sum: readMetrics(sum?.metrics), at: sum?.metricsUpdatedAt, posts: (list?.edges || []).map(e => e.node || e) };
  } catch (e) { numbers = { error: why(e) }; }
}
/* Gửi đúng nội dung vừa duyệt. Kênh nào xong thì ghi lại ngay để không bao giờ đăng hai lần. */
async function approve(p, ok) {
  if (sending) return;
  sending = true;
  try {
    await put("posts/" + p.id, { status: "sending", approved: ok, text: ok.text, ytTitle: ok.ytTitle, approvedAt: Date.now(), sentTo: {} });
    let bufferId = p.bufferId || "";
    if (!bufferId) bufferId = await toBuffer(p);
    if (!bufferId) { await put("posts/" + p.id, { status: "waiting" }); toast("Đã duyệt. Claude sẽ chuyển file sang Buffer rồi hẹn giờ."); return; }
    const sentTo = {}; let bad = "";
    for (const c of ok.channels) {
      try { sentTo[c.id] = idIn(await call("create_post", postArgs(c, ok, bufferId))) || "ok"; }
      catch (e) { bad += `${c.name}: ${why(e)} `; }
      await put("posts/" + p.id, { bufferId, sentTo: { ...sentTo } });
    }
    await put("posts/" + p.id, { status: bad ? "check" : "scheduled", problem: bad.trim() });
    toast(bad ? "Có kênh chưa hẹn được, xem ghi chú trên bài." : "Đã hẹn giờ đăng.");
  } catch (e) { toast(why(e)); await put("posts/" + p.id, { status: "check", problem: why(e) }).catch(() => {}); }
  finally { sending = false; host.onChange("posts"); }
}
async function toBuffer(p) {
  try {
    if (!(await mcp.listTools()).fileArgs || p.size > 21.9 * MB) return "";
    const data = await (await fetch("/_blob/" + p.asset)).blob(), payload = await call("upload_client_file", { file: { $file: { data, name: "mien-gems.mp4", type: "video/mp4" } } }), id = idIn(payload);
    if (!/^[a-f\d]{24}$/.test(id)) return "";
    for (let i = 0; i < 20; i++) { const l = await call("list_assets", { ids: [id] }), a = (Array.isArray(l) ? l : l?.assets || [])[0]; if (!a || a.status === "ready") return id; if (a.status === "failed") return ""; await new Promise(r => setTimeout(r, 3000)); }
    return "";
  } catch (e) { console.warn(e); return ""; }
}

/* ---------- Báo cáo ở màn hình Hôm nay ---------- */
export function reportHtml() {
  const r = cloud.report;
  if (!cloud.on) return "";
  const n = cloud.waiting, go = n ? `<button type="button" class="go" data-goto="hub">Có ${n} việc chờ bạn duyệt</button>` : "";
  if (!r) return go && `<div class="brief">${go}</div>`;
  const l = Array.isArray(r.lines) ? r.lines : [];
  return `<div class="brief"><p class="note">Claude báo cáo, ${esc(when(r.createdAt))}</p><h2>${esc(r.title || "Báo cáo")}</h2>${l.map(x => `<p>${esc(x)}</p>`).join("")}${go}</div>`;
}
/* ---------- Duyệt ---------- */
const film = p => /^[\w-]+$/.test(p.asset || "") ? `<video class="film" controls playsinline preload="metadata" src="/_blob/${p.asset}"></video>` : "";
function form(p) {
  const d = drafts[p.id] ||= { text: p.text || "", ytTitle: p.ytTitle || p.title || "", at: inputLocal(suggest(Date.now(), posts.filter(x => x.approved?.dueAt).map(x => x.approved.dueAt))), off: {}, remind: false, promo: true, note: "" };
  const list = (channels || []).filter(c => SERVICE[c.service] && !c.off), has = s => list.some(c => c.service === s && !d.off[c.id]);
  return `<div class="stage"><div>${film(p)}</div><div class="fill">${p.why ? `<p>${esc(p.why)}</p>` : ""}
    <label class="field"><span>Caption</span><textarea rows="6" maxlength="2000" id="hubText">${esc(d.text)}</textarea></label>
    ${has("youtube") ? `<label class="field"><span>Tiêu đề trên YouTube</span><input type="text" maxlength="100" id="hubYt" value="${esc(d.ytTitle)}"></label>` : ""}
    <label class="field"><span>Giờ đăng</span><input type="datetime-local" id="hubAt" value="${esc(d.at)}"></label>
    ${channels === null ? '<p class="note">Đang hỏi Buffer có những kênh nào…</p>' : list.length ? `<div>${list.map(c => `<label class="check"><input type="checkbox" data-ch="${esc(c.id)}"${d.off[c.id] ? "" : " checked"}><span>${SERVICE[c.service]}, ${esc(c.name)}</span></label>`).join("")}${has("tiktok") ? `<label class="check"><input type="checkbox" id="hubRemind"${d.remind ? " checked" : ""}><span>TikTok: chỉ nhắc tôi, tôi tự đăng để gắn nhạc trend</span></label><label class="check"><input type="checkbox" id="hubPromo"${d.promo ? " checked" : ""}><span>TikTok: khai là clip quảng bá cho tiệm của mình</span></label>` : ""}</div>` : `<p class="warn">${esc(channelError || "Buffer chưa có kênh nào nên chưa hẹn đăng được.")}</p><div class="row"><a class="quiet link" href="https://publish.buffer.com/channels" target="_blank" rel="noopener">Nối kênh ở Buffer</a><button type="button" class="quiet" id="hubAgain">Tôi nối rồi, kiểm tra lại</button></div>`}
    <button type="button" class="go big" id="hubOk"${list.length && !sending ? "" : " disabled"}>Duyệt và hẹn đăng</button>
    <details><summary>Chưa ưng</summary><div><label class="field"><span>Cần sửa gì?</span><textarea rows="3" maxlength="600" id="hubNote" placeholder="Câu mở nhạt quá, đổi cảnh đầu.">${esc(d.note)}</textarea></label><div class="row"><button type="button" class="go" id="hubFix">Gửi Claude sửa</button><button type="button" class="quiet" id="hubDrop">Bỏ bài này</button></div></div></details></div></div>`;
}
const planCard = p => `<article class="card"><p class="note">Kế hoạch, ${esc(STATUS[p.status] || "Đã duyệt")}</p><h2>${esc(p.title || "Kế hoạch tuần")}</h2>${p.why ? `<p>${esc(p.why)}</p>` : ""}${(p.clips || []).map((c, i) => `<div class="clipplan"><h3>${esc(c.day ? c.day + ": " : "")}${esc(c.title || "Clip " + (i + 1))}</h3><div class="tale"><p>${esc(c.script?.hook || "")}</p>${(c.script?.lines || []).map(l => `<p>${esc(l)}</p>`).join("")}<p><span>${esc(c.script?.cta || "")}</span></p></div>${c.shots ? `<p class="note">${esc(c.shots)}</p>` : ""}</div>`).join("")}${p.status === "review" ? `<button type="button" class="go big" data-plan="${esc(p.id)}">Duyệt kế hoạch này</button><details><summary>Chưa ưng</summary><div><label class="field"><span>Cần đổi gì?</span><textarea rows="3" maxlength="600" data-plan-note="${esc(p.id)}"></textarea></label><button type="button" class="go" data-plan-fix="${esc(p.id)}">Gửi Claude sửa</button></div></details>` : p.note ? `<p class="note">Bạn dặn: ${esc(p.note)}</p>` : ""}</article>`;
export function drawHub() {
  const el = $("hub"), todo = posts.filter(p => p.status === "review"), rest = posts.filter(p => p.status !== "review" && p.status !== "dropped"), plan = plans.filter(p => p.status === "review" || p.status === "changes");
  if (!todo.some(p => p.id === open)) open = todo[0]?.id || "";
  if (channels === null && todo.length) loadChannels().then(() => host.onChange("channels"));
  el.innerHTML = `<h1 class="top">${todo.length || plan.some(p => p.status === "review") ? "Chờ bạn duyệt" : "Không còn gì chờ duyệt"}</h1>
    ${todo.map(p => p.id === open ? `<article class="card" data-post="${esc(p.id)}"><h2>${esc(p.title || "Clip")}</h2>${form(p)}</article>` : `<button type="button" class="card pickup" data-open-post="${esc(p.id)}"><b>${esc(p.title || "Clip")}</b><span class="note">Chạm để xem</span></button>`).join("")}
    ${plan.map(planCard).join("")}
    ${!todo.length && !plan.length ? '<p class="note">Dựng xong một clip thì bấm “Đưa sang Duyệt”. Kế hoạch của Claude cũng hiện ở đây.</p>' : ""}
    ${rest.length ? `<div><h2>Đã xử lý</h2><ul class="days">${rest.slice(0, 20).map(p => `<li class="done"><span><b>${esc(p.title || "Clip")}</b><span class="note">${esc(STATUS[p.status] || "")}${p.approved?.dueAt && p.status !== "changes" ? ", " + esc(when(p.approved.dueAt)) : ""}</span>${p.problem && p.status === "check" ? `<span class="warn">${esc(p.problem)}</span>` : ""}${p.note && p.status === "changes" ? `<span class="note">Bạn dặn: ${esc(p.note)}</span>` : ""}</span>${p.status === "waiting" ? `<button type="button" class="quiet" data-undo="${esc(p.id)}">Rút lại</button>` : p.status === "scheduled" || p.status === "check" ? '<a class="quiet link" href="https://publish.buffer.com" target="_blank" rel="noopener">Mở Buffer</a>' : ""}</li>`).join("")}</ul></div>` : ""}`;
  for (const b of el.querySelectorAll("[data-open-post]")) b.addEventListener("click", () => { open = b.dataset.openPost; drawHub(); });
  for (const b of el.querySelectorAll("[data-undo]")) b.addEventListener("click", () => put("posts/" + b.dataset.undo, { status: "review", approved: null }).catch(e => toast(why(e))));
  for (const b of el.querySelectorAll("[data-plan]")) b.addEventListener("click", async () => { b.disabled = true; try { await put("plans/" + b.dataset.plan, { status: "approved", approvedAt: Date.now() }); toast("Đã duyệt. Việc quay nằm ở Hôm nay."); } catch (e) { b.disabled = false; toast(why(e)); } });
  for (const b of el.querySelectorAll("[data-plan-fix]")) b.addEventListener("click", () => { const note = el.querySelector(`[data-plan-note="${b.dataset.planFix}"]`).value.trim(); if (!note) return toast("Ghi một câu để Claude biết cần đổi gì."); put("plans/" + b.dataset.planFix, { status: "changes", note }).then(() => toast("Đã ghi lại. Claude sửa ở lần làm việc kế tiếp.")).catch(e => toast(why(e))); });
  const p = todo.find(x => x.id === open);
  if (!p) return;
  const d = drafts[p.id], on = (id, ev, fn) => $(id)?.addEventListener(ev, fn);
  on("hubText", "input", e => { d.text = e.target.value; });
  on("hubYt", "input", e => { d.ytTitle = e.target.value; });
  on("hubAt", "change", e => { d.at = e.target.value; });
  on("hubNote", "input", e => { d.note = e.target.value; });
  on("hubRemind", "change", e => { d.remind = e.target.checked; });
  on("hubPromo", "change", e => { d.promo = e.target.checked; });
  on("hubAgain", "click", async e => { e.target.disabled = true; await loadChannels(true); drawHub(); });
  for (const c of el.querySelectorAll("[data-ch]")) c.addEventListener("change", () => { d.off[c.dataset.ch] = !c.checked; drawHub(); });
  on("hubOk", "click", () => {
    const at = new Date(d.at), ok = { text: d.text.trim(), ytTitle: d.ytTitle.trim(), dueAt: Number.isNaN(+at) ? "" : isoLocal(at), remind: d.remind, promo: d.promo, channels: channels.filter(c => SERVICE[c.service] && !c.off && !d.off[c.id]).map(({ id, service, name }) => ({ id, service, name })) }, no = blocked(ok, Date.now());
    if (no) return toast(no);
    $("hubOk").disabled = true;
    approve(p, ok);
  });
  on("hubFix", "click", () => { if (!d.note.trim()) return toast("Ghi một câu để Claude biết cần sửa gì."); put("posts/" + p.id, { status: "changes", note: d.note.trim() }).then(() => toast("Đã ghi lại. Claude sửa ở lần làm việc kế tiếp.")).catch(e => toast(why(e))); });
  on("hubDrop", "click", () => put("posts/" + p.id, { status: "dropped" }).catch(e => toast(why(e))));
}
/* Đang gõ dở thì không vẽ lại, kẻo mất chỗ con trỏ. */
export const typing = () => /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName || "") && $("hub").contains(document.activeElement);
/* ---------- Số liệu ---------- */
export function drawStats(jobs) {
  const el = $("stats"), n = numbers, mine = jobs.filter(j => j.stats?.views > 0).sort((a, b) => b.stats.views - a.stats.views), most = mine[0]?.stats.views || 1;
  if (!n) { loadNumbers().then(() => host.onChange("numbers")); }
  const body = !n || n.busy ? '<p class="note">Đang hỏi Buffer…</p>' : n.error ? `<p class="warn">${esc(n.error)}</p>` : n.none ? '<p>Buffer chưa có kênh nào nên chưa có số liệu tự động.</p><div class="row"><a class="quiet link" href="https://publish.buffer.com/channels" target="_blank" rel="noopener">Nối kênh ở Buffer</a></div>' : `${n.sum.length ? `<dl class="figures">${n.sum.map(m => `<div><dt>${esc(m.name)}</dt><dd>${num(m.value)}${m.unit}</dd></div>`).join("")}</dl>` : '<p>Chưa có bài nào đăng qua Buffer trong 30 ngày.</p>'}${n.at ? `<p class="note">Buffer cập nhật ${esc(when(n.at))}, có thể chậm một ngày.</p>` : ""}${n.posts.length ? `<ul class="days">${n.posts.map(p => `<li class="done"><span><b>${esc(String(p.text || "Bài đăng").split("\n")[0].slice(0, 80))}</b><span class="note">${esc(when(p.sentAt || p.dueAt))}</span><span>${readMetrics(p.metrics).slice(0, 5).map(m => `${esc(m.name)} ${num(m.value)}${m.unit}`).join(", ") || "Chưa có số"}</span></span></li>`).join("")}</ul>` : ""}`;
  el.innerHTML = `<h1 class="top">Số liệu</h1><div class="card"><h2>30 ngày qua, từ Buffer</h2>${body}<button type="button" class="quiet" id="statsAgain">Tải lại</button></div>
    <div class="card"><h2>Bạn tự nhập</h2>${mine.length ? mine.map(j => `<div class="bar"><span>${esc(j.title)}</span><b>${num(j.stats.views)} lượt xem</b><i style="width:${Math.max(2, j.stats.views / most * 100)}%"></i></div>`).join("") : '<p class="note">Clip đăng ngoài Buffer thì nhập số ở Hôm nay, mục Lịch đăng và số liệu.</p>'}</div>
    ${reports.length ? `<div><h2>Báo cáo của Claude</h2>${reports.map((r, i) => `<details${i ? "" : " open"}><summary>${esc(r.title || "Báo cáo")}, ${esc(when(r.createdAt))}</summary><div>${(r.lines || []).map(x => `<p>${esc(x)}</p>`).join("")}</div></details>`).join("")}</div>` : '<p class="note">Báo cáo của Claude sẽ nằm ở đây.</p>'}`;
  $("statsAgain").addEventListener("click", () => { numbers = null; drawStats(jobs); });
}
