/* Nhận diện người và khuôn mặt ngay trên máy bằng MoveNet. Không gửi hình đi đâu; máy không chạy được thì bỏ qua. */
import { readPose } from "./scenes.js";
const SIZE = 192;
let ready = null;
async function load() {
  const tf = await import("../vendor/tfjs.esm.js");
  if (!await tf.setBackend("webgl").catch(() => false)) throw new Error("Máy không có WebGL");
  await tf.ready();
  const model = await tf.loadGraphModel(new URL("../vendor/movenet/movenet-lightning.json", import.meta.url).href), box = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE }), x = box.getContext("2d", { willReadFrequently: true });
  return async (source, raw = false) => {
    const k = SIZE / Math.max(source.width, source.height), w = source.width * k, h = source.height * k, left = (SIZE - w) / 2, top = (SIZE - h) / 2;
    x.fillRect(0, 0, SIZE, SIZE);
    x.drawImage(source, left, top, w, h);
    const input = tf.tidy(() => tf.cast(tf.expandDims(tf.browser.fromPixels(box), 0), "int32")), out = model.execute(input);
    try { const d = await out.data(); if (raw) return Array.from({ length: 17 }, (_, i) => ({ x: (d[i * 3 + 1] * SIZE - left) / w, y: (d[i * 3] * SIZE - top) / h, v: d[i * 3 + 2] })); return readPose(d, { left: left / SIZE, top: top / SIZE, w: w / SIZE, h: h / SIZE }); } finally { tf.dispose([input, out]); }
  };
}
/* Trả về hàm xem một khung, hoặc null khi máy không dùng được. */
export function peopleFinder() {
  ready ||= load().catch(e => { console.warn("Không bật được nhận diện người:", e.message); ready = null; return null; });
  return ready;
}
