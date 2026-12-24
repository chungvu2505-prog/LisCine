/* Định dạng xuất, tốc độ bit, phụ đề. Hàm thuần. */
export const SIZES = { 480: "480P", 720: "720P", 1080: "1080P (Full HD)", 1440: "2K", 2160: "4K" };
export const QUALITY = { low: ["Thấp, file nhẹ", 0.5], normal: ["Được đề xuất", 1], high: ["Cao, nét nhất", 1.8] };
export const CODECS = { avc: ["H.264, mở được mọi nơi", 1], hevc: ["H.265 (HEVC), nhẹ hơn", 0.65], vp9: ["VP9", 0.7], av1: ["AV1", 0.55], vp8: ["VP8", 1.1] };
export const CONTAINERS = {
  mp4: { name: "MP4", type: "video/mp4", make: "Mp4OutputFormat", codecs: ["avc", "hevc"], sound: ["aac"] }, mov: { name: "MOV", type: "video/quicktime", make: "MovOutputFormat", codecs: ["avc", "hevc"], sound: ["aac"] },
  webm: { name: "WebM", type: "video/webm", make: "WebMOutputFormat", codecs: ["vp9", "av1", "vp8"], sound: ["opus", "vorbis"] }, mkv: { name: "MKV", type: "video/x-matroska", make: "MkvOutputFormat", codecs: ["avc", "hevc", "vp9", "av1"], sound: ["aac", "opus"] }
};
export const SOUNDS = { wav: ["WAV, giữ nguyên chất lượng", "audio/wav"], mp3: ["MP3, gọn nhẹ", "audio/mpeg"], m4a: ["M4A (AAC)", "audio/mp4"] };
export const CAPTIONS = { srt: ["SRT", "application/x-subrip"], vtt: ["VTT", "text/vtt"], txt: ["TXT, chỉ có chữ", "text/plain"] };
export const DEFAULTS = { video: true, size: "1080", quality: "normal", codec: "avc", box: "mp4", fps: "30", gif: false, gifSize: "320", gifFps: "12", audio: false, sound: "wav", captions: false, caption: "srt", still: false, stillType: "png", lut: false, lutSize: "33" };
/* 1080p 30 khung/giây H.264 mức đề xuất là 12 Mb/giây; cỡ và số khung khác suy ra từ đó. */
export const bitrateOf = ({ width, height, fps, codec, quality }) => Math.round(12e6 * (width * height / 2073600) ** 0.8 * (fps / 30) ** 0.6 * (CODECS[codec]?.[1] || 1) * (QUALITY[quality]?.[1] || 1) / 1e5) * 1e5;
export const megabytes = bytes => bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + " KB" : (bytes / 1048576).toFixed(bytes < 1e7 ? 1 : 0).replace(".", ",") + " MB";
export const lengthText = s => { const t = Math.round(s), m = Math.floor(t / 60); return m ? `${m} phút ${t % 60} giây` : `${t} giây`; };
const stamp = (t, dot) => { const ms = Math.max(0, Math.round(t * 1000)), p = (n, k = 2) => String(n).padStart(k, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${dot}${p(ms % 1000, 3)}`; };
export function captionText(clips, kind) {
  const list = clips.filter(c => c.kind === "text" && c.text?.trim()).sort((a, b) => a.start - b.start), body = c => c.text.trim().replace(/\n{2,}/g, "\n");
  if (kind === "txt") return list.map(body).join("\n") + "\n";
  const dot = kind === "vtt" ? "." : ",", rows = list.map((c, i) => `${i + 1}\n${stamp(c.start, dot)} --> ${stamp(c.start + c.duration, dot)}\n${body(c)}\n`);
  return (kind === "vtt" ? "WEBVTT\n\n" : "") + rows.join("\n");
}
/* Bỏ các giá trị lạ trong lựa chọn đã lưu. */
export function cleanChoice(raw) {
  const out = { ...DEFAULTS }, allow = { size: SIZES, quality: QUALITY, codec: CODECS, box: CONTAINERS, sound: SOUNDS, caption: CAPTIONS, lutSize: { 33: 1, 17: 1 } };
  for (const k of Object.keys(DEFAULTS)) { const v = raw?.[k]; if (typeof v === typeof DEFAULTS[k] && (!allow[k] || Object.hasOwn(allow[k], v))) out[k] = v; }
  return out;
}
