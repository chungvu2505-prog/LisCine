/* Ghi AudioBuffer thành tệp WAV. */
export function toWav(buffer) {
  const ch = buffer.numberOfChannels, n = buffer.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const text = (at, s) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  text(0, "RIFF"); out.setUint32(4, 36 + n * ch * 2, true); text(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buffer.sampleRate, true); out.setUint32(28, buffer.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); text(36, "data"); out.setUint32(40, n * ch * 2, true);
  const channels = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  for (let i = 0, p = 44; i < n; i++) for (let c = 0; c < ch; c++, p += 2) out.setInt16(p, Math.max(-1, Math.min(1, channels[c][i])) * 32767, true);
  return new Blob([out.buffer], { type: "audio/wav" });
}
