/* Vẽ phác thảo khung hình từ cỡ cảnh, góc máy, chuyển động và ảnh hiện trường. Không cần AI tạo ảnh trả phí. */
export const SIZES = ["Đại toàn", "Toàn", "Trung", "Trung cận", "Cận", "Đặc tả"];
export const ANGLES = ["Ngang tầm mắt", "Cao nhìn xuống", "Thấp nhìn lên", "Qua vai", "Từ trên đỉnh"];
export const MOVES = ["Máy tĩnh", "Đẩy vào", "Kéo ra", "Lia ngang", "Lia dọc", "Chạy theo", "Cầm tay", "Flycam"];
const W = 640, H = 360;

export function drawSketch(shot, photo = null) {
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d"), size = Math.max(0, SIZES.indexOf(shot.size)), angle = shot.angle;
  let seed = (shot.seed || 1) * 7919 % 2147483647;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i++) rnd();
  const side = rnd() < 0.5 ? -1 : 1;
  x.fillStyle = "#1b1e26";
  x.fillRect(0, 0, W, H);
  const horizon = { "Cao nhìn xuống": 0.2, "Thấp nhìn lên": 0.8, "Từ trên đỉnh": -0.1 }[angle] ?? 0.46;
  if (photo) {
    /* Cắt ảnh hiện trường theo cỡ cảnh để thấy đúng bối cảnh thật trong khung. */
    const zoom = [1, 1.05, 1.25, 1.5, 1.9, 2.6][size], k = Math.max(W / photo.width, H / photo.height) * zoom, dw = photo.width * k, dh = photo.height * k;
    x.save();
    x.filter = "grayscale(1) contrast(1.25) brightness(.62)";
    x.translate(W / 2, H / 2);
    if (angle === "Thấp nhìn lên" || angle === "Cao nhìn xuống") x.rotate(side * 0.02);
    x.drawImage(photo, -dw / 2 + side * (dw - W) * 0.3 * rnd(), -dh / 2 + (horizon - 0.46) * -(dh - H) * 0.8, dw, dh);
    x.restore();
    x.fillStyle = "#0e0f1255";
    x.fillRect(0, 0, W, H);
  } else {
    x.strokeStyle = "#4a5163";
    x.lineWidth = 1.5;
    const hy = H * horizon, vx = W * (0.5 + side * 0.12);
    x.beginPath();
    x.moveTo(0, hy); x.lineTo(W, hy);
    for (let i = -4; i <= 4; i++) { x.moveTo(vx, hy); x.lineTo(W / 2 + i * W * 0.32, H + 40); }
    x.stroke();
  }
  const people = Math.min(4, Math.max(0, shot.people ?? 1)), stroke = "#f1f3f5";
  x.lineCap = x.lineJoin = "round";
  const figure = (cx, foot, h, back) => {
    const head = h * 0.075, top = foot - h, tilt = angle === "Từ trên đỉnh";
    x.fillStyle = back ? "#0e0f12e0" : "#2b2f3ae8";
    x.strokeStyle = back ? "#6b7280" : stroke;
    x.lineWidth = Math.max(2, h * 0.007);
    x.beginPath();
    if (tilt) { x.ellipse(cx, foot - h * 0.3, h * 0.17, h * 0.1, 0, 0, 7); x.moveTo(cx + head * 1.2, foot - h * 0.3); x.arc(cx, foot - h * 0.3, head * 1.2, 0, 7); }
    else {
      x.ellipse(cx, top + head * 1.25, head * 0.85, head * 1.15, 0, 0, 7);
      const neck = top + head * 2.5, hip = top + h * 0.52, w = h * 0.125;
      x.moveTo(cx - w, neck + head * 0.5);
      x.quadraticCurveTo(cx, neck - head * 0.4, cx + w, neck + head * 0.5);
      x.lineTo(cx + w * 1.15, hip); x.lineTo(cx + w * 0.75, foot); x.lineTo(cx + w * 0.12, foot); x.lineTo(cx, hip + h * 0.06); x.lineTo(cx - w * 0.12, foot); x.lineTo(cx - w * 0.75, foot); x.lineTo(cx - w * 1.15, hip);
      x.closePath();
    }
    x.fill();
    x.stroke();
  };
  const tall = [0.3, 0.72, 1.35, 1.95, 2.9, 4.6][size] * H, base = size < 2 ? H * [0.82, 0.93][size] : H * [0, 0, 0.12, 0.14, 0.1, 0.02][size] + tall, gap = Math.min(W * 0.5, tall * 0.34);
  if (size === 5 && !people) { x.strokeStyle = stroke; x.fillStyle = "#2b2f3ae8"; x.lineWidth = 4; const s = 150; x.beginPath(); x.roundRect(W / 2 - s * 0.7, H / 2 - s * 0.5, s * 1.4, s, 14); x.fill(); x.stroke(); }
  for (let i = 0; i < people; i++) figure(W / 2 + (i - (people - 1) / 2) * gap + (people === 1 ? side * W * 0.1 : 0) + (rnd() - 0.5) * 12, base + (size < 2 ? (rnd() - 0.5) * 14 : 0), tall * (0.94 + rnd() * 0.1), false);
  if (angle === "Qua vai") figure(W / 2 - side * W * 0.36, H * 2.1, H * 2.3, true);
  if (size < 4) { x.strokeStyle = "#ffffff22"; x.lineWidth = 1; x.beginPath(); for (const k of [1, 2]) { x.moveTo(W * k / 3, 0); x.lineTo(W * k / 3, H); x.moveTo(0, H * k / 3); x.lineTo(W, H * k / 3); } x.stroke(); }
  arrows(x, shot.move, side);
  return c;
}
function arrows(x, move, side) {
  const arrow = (x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1); x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); for (const d of [-0.5, 0.5]) { x.moveTo(x2, y2); x.lineTo(x2 - 18 * Math.cos(a + d), y2 - 18 * Math.sin(a + d)); } x.stroke(); };
  x.strokeStyle = "#f59e0b";
  x.lineWidth = 5;
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]], at = (sx, sy, k) => [W / 2 + sx * W * k, H / 2 + sy * H * k];
  if (move === "Đẩy vào") for (const [a, b] of corners) arrow(...at(a, b, 0.46), ...at(a, b, 0.34));
  if (move === "Kéo ra") for (const [a, b] of corners) arrow(...at(a, b, 0.34), ...at(a, b, 0.46));
  if (move === "Lia ngang") arrow(W / 2 - side * 130, H - 26, W / 2 + side * 130, H - 26);
  if (move === "Lia dọc") arrow(W - 30, H / 2 + 80, W - 30, H / 2 - 80);
  if (move === "Chạy theo") { arrow(W / 2 - side * 170, H - 26, W / 2 - side * 20, H - 26); arrow(W / 2 + side * 20, H - 26, W / 2 + side * 170, H - 26); }
  if (move === "Flycam") { arrow(40, H - 30, 90, 60); arrow(W - 90, 60, W - 40, H - 30); }
  if (move === "Cầm tay") { x.beginPath(); for (let i = 0; i <= 60; i++) x.lineTo(W / 2 - 120 + i * 4, H - 26 + Math.sin(i * 0.9) * 9); x.stroke(); }
}
