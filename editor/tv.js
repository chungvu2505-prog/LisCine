/* Đưa khung hình vào bộ mã hóa dưới dạng I420, BT.709, dải truyền hình. */
import { TV709, toI420 } from "./yuv.js";
let known = null;
export async function canTv() {
  if (known !== null) return known;
  try { const f = new VideoFrame(new Uint8Array(16 * 16 * 3 / 2), { format: "I420", codedWidth: 16, codedHeight: 16, timestamp: 0, colorSpace: TV709 }); known = f.format === "I420" && f.colorSpace.fullRange === false; f.close(); } catch { known = false; }
  return known;
}
export function tvSource(mb, canvas, options) {
  const source = new mb.VideoSampleSource(options), x = canvas.getContext("2d"); let box = null;
  source.addFrame = async (t, d) => {
    const w = canvas.width, h = canvas.height, need = w * h * 3 / 2;
    if (box?.length !== need) box = new Uint8Array(need);
    toI420(x.getImageData(0, 0, w, h).data, w, h, box);
    const sample = new mb.VideoSample(new VideoFrame(box, { format: "I420", codedWidth: w, codedHeight: h, timestamp: Math.round(t * 1e6), duration: Math.round(d * 1e6), colorSpace: TV709 }), { timestamp: t, duration: d });
    try { await source.add(sample); } finally { sample.close(); }
  };
  return source;
}
