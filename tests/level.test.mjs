import test from "node:test";
import assert from "node:assert/strict";
import { levelAt } from "../editor/level.js";
test("âm lượng nhạc: vào êm, ra êm, mức chung", () => {
  const c = { start: 2, duration: 10, volume: 0.5, fadeIn: 2, fadeOut: 4 };
  assert.deepEqual([2, 3, 4, 8, 10, 12].map(t => levelAt(c, t)), [0, 0.25, 0.5, 0.5, 0.25, 0]);
  assert.equal(levelAt({ start: 0, duration: 3 }, 0), 1);
});
