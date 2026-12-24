/* Thành phần giao diện dùng chung. */
export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const uid = () => crypto.randomUUID ? crypto.randomUUID() : "id-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const optionList = (map, value) => Object.entries(map).map(([k, v]) => `<option value="${esc(k)}"${k === value ? " selected" : ""}>${esc(v)}</option>`).join("");

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  lockOn: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'), lockOff: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'),
  hideOff: svg('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>'), hideOn: svg('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12ZM4 20 20 4"/>'),
  muteOff: svg('<path d="M4 9v6h4l5 4V5L8 9H4ZM16 9a4 4 0 0 1 0 6"/>'), muteOn: svg('<path d="M4 9v6h4l5 4V5L8 9H4ZM16 9l5 6M21 9l-5 6"/>'),
  arrow: svg('<path d="M6 3l13 9.5-6 1.2L9.8 20Z"/>'), blade: svg('<circle cx="6" cy="6.5" r="2.7"/><circle cx="6" cy="17.5" r="2.7"/><path d="M8.3 8 20 17M8.3 16 20 7"/>'), sweep: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke-dasharray="3.2 2.8"/><path d="m8.5 12 2.6 2.6 4.6-5"/>'),
  undo: svg('<path d="M8 4 4 8l4 4M4 8h10a5.5 5.5 0 0 1 0 11H8"/>'), redo: svg('<path d="m16 4 4 4-4 4M20 8H10a5.5 5.5 0 0 0 0 11h6"/>'),
  split: svg('<path d="M4 5h4.5v14H4M20 5h-4.5v14H20M12 3v18"/>'), cutLeft: svg('<path d="M10 5H5v14h5" stroke-dasharray="2 2.6"/><path d="M20 5h-5v14h5M12.5 3v18"/>'), cutRight: svg('<path d="M14 5h5v14h-5" stroke-dasharray="2 2.6"/><path d="M4 5h5v14H4M11.5 3v18"/>'),
  trash: svg('<path d="M4 6.5h16M9 6.5V4h6v2.5M6.5 6.5 7.5 20h9l1-13.5M10.5 10.5v5.5M13.5 10.5v5.5"/>'), ripple: svg('<path d="M3 6h5v12H3M21 6h-5v12h5M10 9l4 6M14 9l-4 6"/>'), copy: svg('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>'), flag: svg('<path d="M6 4h12v10.5L12 20l-6-5.5Z"/>'),
  text: svg('<path d="M5 8V5h14v3M12 5v14M9 19h6"/>'), sound: svg('<path d="M3.5 10v4M7.7 6.5v11M12 3.5v17M16.3 7.5v9M20.5 10v4"/>'), layer: svg('<path d="m12 4 9 4.8-9 4.8-9-4.8ZM3 13.2 9 16.4M18 17.5h-6M15 14.5v6"/>'),
  magnet: svg('<path d="M5 4h4.5v8a2.5 2.5 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0ZM5 8h4.5M14.5 8H19"/>'), snap: svg('<path d="M12 3v18M3 12h5.5M6 9l3 3-3 3M21 12h-5.5M18 9l-3 3 3 3"/>'), link: svg('<path d="M10 8H7a4 4 0 0 0 0 8h3M14 8h3a4 4 0 0 1 0 8h-3M8.5 12h7"/>'),
  diamond: svg('<path d="m12 4 8 8-8 8-8-8ZM12 9v6M9 12h6"/>'), note: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  cube: svg('<path d="M12 3.5 19.5 7.6v8.8L12 20.5l-7.5-4.1V7.6ZM12 12l7.5-4.4M12 12v8.5M12 12 4.5 7.6"/>'),
  hand: svg('<path d="M8 12V6.2a1.4 1.4 0 0 1 2.8 0V11V4.9a1.4 1.4 0 0 1 2.8 0V11V6.2a1.4 1.4 0 0 1 2.8 0V13V9.4a1.3 1.3 0 0 1 2.6 0V15a5.5 5.5 0 0 1-5.5 5.5h-1.2a5 5 0 0 1-4-2L5 13.8a1.4 1.4 0 0 1 2.2-1.7L8 13"/>'),
  wand: svg('<path d="M4 20 14.5 9.5M13 4v3M19 10h-3M17.8 5.2 15.6 7.4M18 14.5v2M9 4.5v2"/>'), speed: svg('<path d="M4.5 17.5a8.5 8.5 0 1 1 15 0M12 14l4-5"/><circle cx="12" cy="14.5" r="1.4"/>'),
  film: svg('<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M8 5v14M16 5v14M3.5 9.7H8M3.5 14.3H8M16 9.7h4.5M16 14.3h4.5"/>'), script: svg('<path d="M6 3.5h9l3.5 3.5v13.5H6ZM9 10h6M9 13.5h6M9 17h3.5"/>'), palette: svg('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.6 0 2-1 1.6-2.1-.5-1.5.4-2.4 1.9-2.4H18a2.6 2.6 0 0 0 2.5-2.8c-.3-5.3-4-9.7-8.5-9.7Z"/><circle cx="8" cy="11" r=".9"/><circle cx="11" cy="7.6" r=".9"/><circle cx="15.4" cy="8.4" r=".9"/>'),
  full: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'), spark: svg('<path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5L10 14l-6.5-2L10 10Z"/>'), share: svg('<path d="M12 15V3.5M7.8 7.5 12 3.5l4.2 4M5 12v8h14v-8"/>'), one: svg('<rect x="4" y="5.5" width="16" height="13" rx="2"/>'), side: svg('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M12 5.5v13"/>'), wipe: svg('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M12 3v18M9 10l-2.3 2L9 14M15 10l2.3 2-2.3 2"/>'),
  scope: svg('<path d="M4 4v16h16M7.5 15l3-6 3 4 3.5-7"/>'), tune: svg('<path d="M4 7h9M17.5 7H20M4 12h2.5M11 12h9M4 17h9M17.5 17H20"/><circle cx="15.2" cy="7" r="2.1"/><circle cx="8.7" cy="12" r="2.1"/><circle cx="15.2" cy="17" r="2.1"/>'), gauge: svg('<path d="M4 17a8.5 8.5 0 1 1 16 0M12 15l3.8-5"/><circle cx="12" cy="15.8" r="1.4"/>'), scan: svg('<path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M4 12h16"/>'), star: svg('<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.700l5.6-.7Z"/>'),
  beat: svg('<path d="M8.5 4h7L18 20H6ZM12 15l4.5-8M8 15h8"/>'), file: svg('<path d="M6 3.500h8l4 4v13H6ZM14 3.500v4h4"/>'), inbox: svg('<path d="M12 4v10M8 10.500l4 4 4-4M4.5 15v5h15v-5"/>'), save: svg('<path d="M7 4h10v16l-5-3.500L7 20Z"/>'), swap: svg('<path d="M5 8.500h13M15 5l3.5 3.500L15 12M19 15.500H6M9 12l-3.5 3.500L9 19"/>'), dice: svg('<rect x="4.5" y="4.5" width="15" height="15" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>'),
  back: svg('<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.400M4.5 4v4.500H9"/>'), fxOff: svg('<path d="M12 5l1.5 4.500L18 11l-4.5 1.500L12 17l-1.5-4.500L6 11l4.5-1.500ZM4 4l16 16"/>'), mic: svg('<rect x="9" y="3.5" width="6" height="10.5" rx="3"/><path d="M5.5 11.500a6.5 6.5 0 0 0 13 0M12 18v3"/>'), up: svg('<path d="M7 10.500V20H4v-9.5ZM7 11l4-7c1.7 0 2.4 1.2 2 2.800L12.3 10H18a2 2 0 0 1 2 2.400l-1.2 6A2 2 0 0 1 16.8 20H7"/>'), down: svg('<path d="M17 13.500V4h3v9.5ZM17 13l-4 7c-1.7 0-2.4-1.2-2-2.800l.7-3.200H6a2 2 0 0 1-2-2.400l1.2-6A2 2 0 0 1 7.2 4H17"/>'), book: svg('<path d="M12 6.500C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.500V5c-3-.5-6 0-8 1.500ZM12 6.500v13"/>'), pen: svg('<path d="m5 19 1-4L16.5 4.500l3 3L9 18ZM14 7l3 3"/>'),
  steady: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/><path d="M3.5 9V5a1.5 1.5 0 0 1 1.5-1.5h4M20.5 15v4a1.5 1.5 0 0 1-1.5 1.5h-4M9.5 12h5M12 9.5v5"/>'),
  fit: svg('<path d="M3 5v14M21 5v14M6.5 12h11M9.5 9l-3 3 3 3M14.5 9l3 3-3 3"/>'), minus: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.7 10.5h5.6"/>'), plus: svg('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M7.7 10.5h5.6M10.5 7.7v5.6"/>')
};
let toastTimer = 0;
/* Ô bấm có biểu tượng và một chữ ngắn bên dưới; tên đầy đủ nằm ở nhãn trợ năng và chú thích. */
export const tile = (id, icon, short, full, more = "") => `<button type="button" class="tile" id="${id}" title="${esc(full)}" aria-label="${esc(full)}"${more}>${ICONS[icon]}<span>${esc(short)}</span></button>`;
/* Thanh Áp dụng ở cuối mọi bảng: chọn phạm vi, Hủy để trả lại như lúc mở, Áp dụng để đưa vào clip. */
export function applyBar({ id, scopes = null, scope = "", label = "Áp dụng", onScope = () => {}, onApply, onCancel = null }) {
  const bar = el(`<div class="apply" id="${id}">${scopes ? `<div class="seg scope" role="group" aria-label="Áp dụng vào">${Object.entries(scopes).map(([k, v]) => `<button type="button" data-scope="${k}" aria-pressed="${k === scope}">${esc(v)}</button>`).join("")}</div>` : ""}<div class="apply-row">${onCancel ? '<button type="button" class="btn" data-cancel>Hủy</button>' : ""}<button type="button" class="go" data-apply>${esc(label)}</button></div></div>`);
  let now = scope;
  for (const b of bar.querySelectorAll("[data-scope]")) b.addEventListener("click", () => { now = b.dataset.scope; for (const x of bar.querySelectorAll("[data-scope]")) x.setAttribute("aria-pressed", String(x === b)); onScope(now); });
  bar.querySelector("[data-cancel]")?.addEventListener("click", onCancel);
  bar.querySelector("[data-apply]").addEventListener("click", () => onApply(now));
  return bar;
}
export const flip = (id, icon, short, full, on = false) => `<label class="tile flip" title="${esc(full)}"><input type="checkbox" id="${id}" aria-label="${esc(full)}"${on ? " checked" : ""}>${ICONS[icon]}<span>${esc(short)}</span></label>`;
export function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
}
/* Thanh trượt: kéo mượt, bấm đúp vào số để gõ tay, chấm cam khi khác gợi ý AI, nút ↺ để quay về. */
export function slider({ id, label, min, max, step = 1, unit = "", base = 0, value = base, plus = false, onStart = () => {}, onInput = () => {}, onEnd = () => {} }) {
  const digits = String(step).includes(".") ? String(step).split(".")[1].length : 0;
  const box = el(`<div class="sl"><div class="sl-head"><label for="${id}">${esc(label)}</label><span class="dot" title="Đã chỉnh tay" hidden></span><button type="button" class="sl-reset" aria-label="Khôi phục ${esc(label)} về mặc định AI" title="Về mặc định AI" hidden>↺</button><button type="button" class="sl-value mono" aria-label="${esc(label)}: bấm đúp để gõ số"></button></div><input type="range" id="${id}" min="${min}" max="${max}" step="${step}"></div>`);
  const range = box.querySelector("input"), out = box.querySelector(".sl-value"), dot = box.querySelector(".dot"), reset = box.querySelector(".sl-reset");
  let current = value, origin = base, live = false, lastTap = 0;
  function paint() {
    range.value = current;
    out.textContent = (plus && current > 0 ? "+" : "") + Number(current).toFixed(digits) + unit;
    dot.hidden = reset.hidden = Math.abs(current - origin) < 1e-6;
    range.style.setProperty("--fill", (current - min) / (max - min) * 100 + "%");
  }
  const change = v => { const next = Math.min(max, Math.max(min, Math.round(v / step) * step)); if (!Number.isFinite(next)) return; if (!live) { live = true; onStart(); } current = Number(next.toFixed(6)); paint(); onInput(current); };
  const finish = () => { if (live) { live = false; onEnd(current); } };
  range.addEventListener("input", () => change(Number(range.value)));
  range.addEventListener("change", finish);
  reset.addEventListener("click", () => { change(origin); finish(); });
  function type() {
    const input = el(`<input class="sl-type mono" type="text" inputmode="decimal" aria-label="${esc(label)}">`);
    input.value = Number(current).toFixed(digits);
    out.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const close = keep => { if (done) return; done = true; input.replaceWith(out); if (keep) { const v = parseFloat(input.value.replace(",", ".").replace("−", "-")); if (Number.isFinite(v)) { change(v); finish(); } } };
    input.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") close(true); if (e.key === "Escape") close(false); });
    input.addEventListener("blur", () => close(true));
  }
  out.addEventListener("click", e => { const now = e.timeStamp; if (now - lastTap < 450 || e.detail === 0) type(); lastTap = now; });
  paint();
  return { el: box, set(v, b = origin) { if (live) return; current = v; origin = b; paint(); }, get value() { return current; }, enable(on) { range.disabled = out.disabled = !on; box.classList.toggle("off", !on); } };
}
/* Giữ và kéo một phần tử bằng chuột hoặc ngón tay. */
export function trackPointer(target, e, onMove, onEnd = () => {}) {
  target.setPointerCapture(e.pointerId);
  const finish = cancelled => ev => { target.removeEventListener("pointermove", onMove); target.removeEventListener("pointerup", up); target.removeEventListener("pointercancel", cancel); onEnd(ev, cancelled); };
  const up = finish(false), cancel = finish(true);
  target.addEventListener("pointermove", onMove);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", cancel);
}
export function dropZone(target, onFiles) {
  target.addEventListener("dragover", e => { e.preventDefault(); target.classList.add("over"); });
  target.addEventListener("dragleave", () => target.classList.remove("over"));
  target.addEventListener("drop", e => { e.preventDefault(); e.stopPropagation(); target.classList.remove("over"); if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]); });
}
export function pickFiles(accept, multiple, onFiles) {
  const input = $("filePicker");
  input.accept = accept;
  input.multiple = multiple;
  input.value = "";
  input.onchange = () => { const files = [...input.files]; input.value = ""; if (files.length) onFiles(files); };
  input.click();
}
/* iPad, iPhone: Safari không cho trang web ghi thẳng vào máy, phải qua bảng Chia sẻ (có “Lưu vào Tệp”, “Lưu video”). */
export const onApple = /iP(ad|hone|od)/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1;
export function dropFile(blob, name) {
  const a = document.createElement("a"), url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 600000);
}
const canShare = files => { try { return !!navigator.canShare?.({ files }); } catch { return false; } };
/* Trả về "shared", "cancelled" hoặc "unable". */
export async function shareFiles(files) {
  if (!canShare(files)) return "unable";
  try { await navigator.share({ files }); return "shared"; } catch (e) { return e.name === "AbortError" ? "cancelled" : "unable"; }
}
/* Lưu một tệp về máy theo cách hợp với thiết bị. */
export async function download(blob, name) {
  if (onApple) { const done = await shareFiles([new File([blob], name, { type: blob.type || "application/octet-stream" })]); if (done !== "unable") return; }
  dropFile(blob, name);
}
/* Máy tính dùng Chrome, Edge: chọn đúng thư mục và tên tệp. */
export const canPick = typeof window !== "undefined" && "showSaveFilePicker" in window;
export async function saveAs(blob, name) {
  let handle;
  try { handle = await window.showSaveFilePicker({ suggestedName: name }); } catch (e) { if (e.name === "AbortError") return false; dropFile(blob, name); return true; }
  const out = await handle.createWritable();
  await out.write(blob);
  await out.close();
  return true;
}
export const fileName = s => (s || "LisCine").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60) || "LisCine";
