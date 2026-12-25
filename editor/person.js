/* Tách người khỏi nền ngay trên máy (MediaPipe Selfie Segmentation), để đặt chữ, khói, vật 3D ra sau lưng người. Không gửi hình đi đâu. */
let ready = null;
async function load() {
  if (!window.SelfieSegmentation) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = new URL("../vendor/person/selfie_segmentation.js", import.meta.url).href; s.onload = ok; s.onerror = () => no(new Error("không tải được bộ tách người")); document.head.append(s); });
  const net = new window.SelfieSegmentation({ locateFile: f => new URL("../vendor/person/" + f, import.meta.url).href }), box = document.createElement("canvas"), x = box.getContext("2d");
  let take = null, queue = Promise.resolve();
  net.setOptions({ modelSelection: 0, selfieMode: false });
  net.onResults(r => take?.(r));
  await net.initialize();
  /* Trả về mặt nạ (canvas trong suốt, chỗ có người thì đặc). into: canvas nhận kết quả. */
  return (source, into) => queue = queue.catch(() => {}).then(async () => {
    const k = Math.min(1, 512 / Math.max(source.width, source.height)), w = Math.round(source.width * k), h = Math.round(source.height * k);
    if (box.width !== w || box.height !== h) { box.width = w; box.height = h; }
    x.drawImage(source, 0, 0, w, h);
    await new Promise((ok, no) => {
      const timer = setTimeout(() => no(new Error("tách người quá lâu")), 15000);
      take = r => { clearTimeout(timer); if (into.width !== w || into.height !== h) { into.width = w; into.height = h; } const o = into.getContext("2d"); o.globalCompositeOperation = "copy"; o.drawImage(r.segmentationMask, 0, 0, w, h); ok(); };
      net.send({ image: box }).catch(e => { clearTimeout(timer); no(e); });
    });
    return into;
  });
}
export function personCutter() { ready ||= load().catch(e => { console.warn("Không bật được tách người:", e.message); return null; }); return ready; }

/* Tìm bàn tay (MediaPipe Hands): hợp với cảnh quay cận sản phẩm trên tay, khi không thấy cả người. Trả về danh sách [x, y, cỡ] theo phần khung. */
let hands = null;
async function loadHands() {
  if (!window.Hands) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = new URL("../vendor/person/hands.js", import.meta.url).href; s.onload = ok; s.onerror = () => no(new Error("không tải được bộ tìm bàn tay")); document.head.append(s); });
  const net = new window.Hands({ locateFile: f => new URL("../vendor/person/" + f, import.meta.url).href }), box = document.createElement("canvas"), x = box.getContext("2d");
  let take = null;
  const tune = v => net.setOptions({ maxNumHands: 2, modelComplexity: 0, minDetectionConfidence: v, minTrackingConfidence: 0.45, selfieMode: false });
  tune(0.45);
  net.onResults(r => take?.(r));
  await net.initialize();
  const find = async source => {
    const k = Math.min(1, 512 / Math.max(source.width, source.height)), w = Math.round(source.width * k), h = Math.round(source.height * k);
    if (box.width !== w || box.height !== h) { box.width = w; box.height = h; }
    x.drawImage(source, 0, 0, w, h);
    const r = await new Promise((ok, no) => { const timer = setTimeout(() => no(new Error("tìm tay quá lâu")), 20000); take = r => { clearTimeout(timer); ok(r); }; net.send({ image: box }).catch(e => { clearTimeout(timer); no(e); }); });
    /* Điểm giữ vật: giữa lòng bàn tay và các đầu ngón. */
    return (r.multiHandLandmarks || []).map(p => { const mean = l => ["x", "y"].map(a => l.reduce((s, i) => s + p[i][a], 0) / l.length), palm = mean([0, 5, 9, 13, 17]), tips = mean([4, 8, 12]); return [palm[0] * 0.55 + tips[0] * 0.45, palm[1] * 0.55 + tips[1] * 0.45, Math.max(0.05, Math.min(0.8, Math.hypot((p[0].x - p[9].x) * w / h, p[0].y - p[9].y) * 1.9))]; });
  };
  /* Tay quay cận tràn khung, ngửa hoặc úp ngang: chừa lề rồi xoay thử từng hướng, chỉ trả lời có tay hay không. */
  const pad = document.createElement("canvas"), px = pad.getContext("2d");
  find.tune = tune;
  find.any = async source => {
    pad.width = pad.height = Math.round(Math.max(source.width, source.height) * 1.6);
    for (const turn of [2, 3, 1, 0]) { px.setTransform(1, 0, 0, 1, 0, 0); px.fillStyle = "#555"; px.fillRect(0, 0, pad.width, pad.height); px.translate(pad.width / 2, pad.height / 2); px.rotate(turn * Math.PI / 2); px.drawImage(source, -source.width / 2, -source.height / 2); if ((await find(pad)).length) return true; }
    return false;
  };
  return find;
}
export function handFinder() { hands ||= loadHands().catch(e => { console.warn("Không bật được tìm bàn tay:", e.message); return null; }); return hands; }
