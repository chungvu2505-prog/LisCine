/* Ba khuôn dữ liệu của phần tự động dựng (JSON Schema 2020-12) và bộ kiểm. Mọi mốc giờ phải nằm trong tệp nguồn thật. Hàm thuần. */
const S = { type: "string" }, N = { type: "number", minimum: 0 }, P = { type: "number", minimum: 0, maximum: 1 }, list = items => ({ type: "array", items }), box = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required, additionalProperties: false });
const HEAD = (id, title) => ({ $schema: "https://json-schema.org/draft/2020-12/schema", $id: `https://chungvu2505-prog.github.io/LisCine/schemas/${id}.json`, title });
export const SegmentAnalysis = { ...HEAD("segment-analysis", "SegmentAnalysis"), ...box({
  version: { const: 1 }, files: list(box({ file_id: S, name: S, duration: N, segments: list(box({ id: { type: "string", pattern: "^C\\d+\\.\\d+$" }, from: N, to: N, label: { enum: ["KEEP", "CUT", "HIGHLIGHT"] }, confidence: P, reasons: { ...list(S), minItems: 1, maxItems: 3 }, score: P, shot: S, by: { enum: ["ai", "user"] } }, ["id", "from", "to", "label", "confidence", "reasons", "score", "by"])) }))
}) };
export const EditDecisionList = { ...HEAD("edit-decision-list", "EditDecisionList"), ...box({
  version: { const: 1 }, genre: S, duration: N, bpm: N, judge: box({ total: P, criteria: { type: "object", additionalProperties: P }, ruleset_id: S, rule_notes: list(box({ rule: S, at: N, text: S })), retention_estimate: list(P), versions_tried: N }), events: list(box({
    id: { type: "string", pattern: "^S\\d+$" }, file_id: S, file_name: S, source_in: N, source_out: N, record_in: N, record_out: N, speed: { type: "number", exclusiveMinimum: 0 }, role: S, reason: S, locked: { type: "boolean" }, by: { enum: ["ai", "user"] }
  }))
}, ["version", "genre", "duration", "events"]) };
export const CinemaScript = { ...HEAD("cinema-script", "CinemaScript"), ...box({
  version: { const: 1 }, title: S, genre: S, logline: S, cues: list(box({
    id: { type: "string", pattern: "^L\\d+$" }, role: S, shots: { ...list({ type: "string", pattern: "^S\\d+$" }), minItems: 1 }, start: N, end: N, text: S, teleprompter: S, emphasis: list(S), pause_before: N, pause_after: N, spoken_seconds: N, syllables: N, max_syllables: N, tone: S, size: S, angle: S, camera: S, by: { enum: ["ai", "user", ""] }
  }))
}) };
/* Bộ kiểm nhỏ, đủ cho các từ khóa dùng ở trên. Trả về danh sách lỗi, rỗng là đạt. */
export function validate(schema, v, at = "$") {
  const kind = Array.isArray(v) ? "array" : v === null ? "null" : typeof v, out = [];
  if ("const" in schema && v !== schema.const) return [`${at}: phải là ${schema.const}`];
  if (schema.enum && !schema.enum.includes(v)) return [`${at}: giá trị “${v}” không hợp lệ`];
  if (schema.type && kind !== schema.type || kind === "number" && !Number.isFinite(v)) return [`${at}: phải là ${schema.type}`];
  if (kind === "number") { if (v < schema.minimum) out.push(`${at}: nhỏ hơn ${schema.minimum}`); if (v > schema.maximum) out.push(`${at}: lớn hơn ${schema.maximum}`); if (v <= schema.exclusiveMinimum) out.push(`${at}: phải lớn hơn ${schema.exclusiveMinimum}`); }
  if (kind === "string" && schema.pattern && !new RegExp(schema.pattern, "u").test(v)) out.push(`${at}: sai dạng`);
  if (kind === "array") { if (v.length < schema.minItems || v.length > schema.maxItems) out.push(`${at}: sai số phần tử`); if (schema.items) v.forEach((x, i) => out.push(...validate(schema.items, x, `${at}[${i}]`))); }
  if (kind === "object") { for (const k of schema.required || []) if (!(k in v)) out.push(`${at}.${k}: thiếu`); for (const [k, x] of Object.entries(v)) { const s = schema.properties?.[k] ?? schema.additionalProperties; if (s === false) out.push(`${at}.${k}: thừa`); else if (s && typeof s === "object") out.push(...validate(s, x, `${at}.${k}`)); } }
  return out;
}
const SLACK = 0.06;
/* Kiểm nghĩa: giờ không chồng, không vượt tệp, mã câu trỏ tới cảnh có thật. */
export function checkSegments(a) { const e = validate(SegmentAnalysis, a); if (e.length) return e; for (const f of a.files) f.segments.forEach((s, i) => { if (s.to <= s.from) e.push(`${s.id}: cuối trước đầu`); if (s.to > f.duration + SLACK) e.push(`${s.id}: vượt quá độ dài tệp`); if (i && s.from < f.segments[i - 1].to - SLACK) e.push(`${s.id}: chồng lên đoạn trước`); }); return e; }
export function checkEDL(d, durations = {}) { const e = validate(EditDecisionList, d); if (e.length) return e; d.events.forEach((s, i) => { const span = s.record_out - s.record_in; if (span <= 0 || s.source_out < s.source_in) e.push(`${s.id}: độ dài không hợp lệ`); if (durations[s.file_id] !== undefined && s.source_out > durations[s.file_id] + SLACK) e.push(`${s.id}: lấy hình ngoài tệp nguồn`); if (Object.keys(durations).length && durations[s.file_id] === undefined) e.push(`${s.id}: tệp không tồn tại`); if (i && s.record_in < d.events[i - 1].record_out - SLACK) e.push(`${s.id}: chồng lên cảnh trước`); if (span > 0 && s.source_out > s.source_in && Math.abs((s.source_out - s.source_in) / s.speed - span) > 0.12) e.push(`${s.id}: tốc độ không khớp độ dài`); }); return e; }
export function checkCinema(c, d) { const e = validate(CinemaScript, c); if (e.length) return e; const shots = new Map(d.events.map(s => [s.id, s])); for (const l of c.cues) { const own = l.shots.map(id => shots.get(id)); if (own.some(s => !s)) { e.push(`${l.id}: trỏ tới cảnh không có`); continue; } if (Math.abs(own[0].record_in - l.start) > 0.12 || Math.abs(own.at(-1).record_out - l.end) > 0.12) e.push(`${l.id}: giờ không khớp bản dựng`); } return e; }
