/* Đổi khung RGB sang I420 theo BT.709, dải truyền hình (16–235). Trình duyệt tự đổi thì có máy ra dải đầy đủ (yuvj420p), lên TikTok hay bị lệch màu. */
export function toI420(rgba, w, h, out = new Uint8Array(w * h * 3 / 2)) {
  const p = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h), size = w * h, half = w >> 1;
  /* Số nguyên nhân 65536: nhanh hơn số thực và làm tròn giống nhau trên mọi máy. */
  for (let i = 0; i < size; i++) { const v = p[i]; out[i] = (11966 * (v & 255) + 40254 * (v >> 8 & 255) + 4064 * (v >> 16 & 255) + 1081344) >> 16; }
  for (let y = 0, u = size, q = size + size / 4; y < h; y += 2) for (let x = 0, i = y * w; x < half; x++, i += 2, u++, q++) {
    const a = p[i], b = p[i + 1], c = p[i + w], d = p[i + w + 1], R = (a & 255) + (b & 255) + (c & 255) + (d & 255), G = (a >> 8 & 255) + (b >> 8 & 255) + (c >> 8 & 255) + (d >> 8 & 255), B = (a >> 16 & 255) + (b >> 16 & 255) + (c >> 16 & 255) + (d >> 16 & 255);
    out[u] = (-6596 * R - 22189 * G + 28785 * B + 33685504) >> 18;
    out[q] = (28785 * R - 26145 * G - 2640 * B + 33685504) >> 18;
  }
  return out;
}
export const TV709 = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false };
