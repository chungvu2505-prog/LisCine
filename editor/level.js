/* Âm lượng và vào ra êm của một đoạn tiếng tại giây t trên phim. Hàm thuần. */
export function levelAt(c, t) {
  const u = t - c.start, left = c.duration - u, a = c.fadeIn ? Math.min(1, Math.max(0, u / c.fadeIn)) : 1, b = c.fadeOut ? Math.min(1, Math.max(0, left / c.fadeOut)) : 1;
  return Math.max(0, Math.min(1, (c.volume ?? 1) * a * b));
}
