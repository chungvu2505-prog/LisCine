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
  muteOff: svg('<path d="M4 9v6h4l5 4V5L8 9H4ZM16 9a4 4 0 0 1 0 6"/>'), muteOn: svg('<path d="M4 9v6h4l5 4V5L8 9H4ZM16 9l5 6M21 9l-5 6"/>')
};
let toastTimer = 0;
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
export function download(blob, name) {
  const a = document.createElement("a"), url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const fileName = s => (s || "LisCine").replace(/[^\p{L}\p{N} ._-]/gu, "").trim().slice(0, 60) || "LisCine";
